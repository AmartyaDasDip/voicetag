'use strict';
/* =====================================================================
   Projects: dashboard, project folders, save / autosave / backups,
   recent projects, system check.
   A project is a folder:  project.tactiq + videos/ clips/ tracking_data/
   calibration/ reports/ screenshots/ backups/
   ===================================================================== */
// savedSig: the work as it is in the project file (app.js workSig) – null: not known yet, the first copy after opening is it
function EMPTY_PROJECT() {
  return { file: '', dir: '', savedSig: null, info: { name: '', home: config.general.homeName, away: config.general.awayName, homeColor: config.general.homeColor || '#3ea6ff', awayColor: config.general.awayColor || '#ff5a5f',
    date: '', competition: '', venue: 'Home', matchType: 'League', season: '', duration: 90, periods: 2, videoSource: '', analyst: '', notes: '', pitchL: 105, pitchW: 68 } };
}
let project = EMPTY_PROJECT();
let lastBackupAt = 0;
let sysInfo = null;

function syncProjectToApp() {
  const i = project.info;
  config.general.homeName = i.home || 'Home'; config.general.awayName = i.away || 'Opposition';
  config.general.homeColor = i.homeColor || '#3ea6ff'; config.general.awayColor = i.awayColor || '#ff5a5f';
  config.general.pitchL = Number(i.pitchL) || 105; config.general.pitchW = Number(i.pitchW) || 68;
  saveConfig();
  match.info.date = i.date || match.info.date; match.info.competition = i.competition || match.info.competition;
  match.info.venue = i.venue || match.info.venue;
  match.info.opponent = (i.venue === 'Away' ? i.home : i.away) || match.info.opponent;
  updateProjectTitle();
}
function updateProjectTitle() {
  const t = $('#projTitle');
  t.textContent = project.info.name ? '📁 ' + project.info.name : 'Quick session (not saved as a project)';
  t.classList.toggle('dirty', !!dirty && !!project.file);
  document.title = (project.info.name || videoInfo.name || 'Quick session') + ' – TACTIQ ANALYST';
}
HOOKS.render.push(tab => { if (!tab) updateProjectTitle(); });

/* ---------------------------------------------------------------- RECENT PROJECTS */
function recentList() { try { return JSON.parse(localStorage.getItem('tq_recent') || '[]'); } catch (e) { return []; } }
function rememberRecent() {
  if (!project.file) return;
  const i = project.info;
  const list = recentList().filter(r => r.file !== project.file);
  list.unshift({ file: project.file, name: i.name, home: i.home, away: i.away, date: i.date, competition: i.competition, tags: events.length, opened: new Date().toISOString() });
  try { localStorage.setItem('tq_recent', JSON.stringify(list.slice(0, 40))); } catch (e) { /* ignore */ }
}

/* ---------------------------------------------------------------- SAVE / OPEN */
async function writeProjectFile(silent) {
  const proj = projectObject(), text = projectText(proj), file = project.file, rev = dirtyRev, sig = workSig();
  const backup = Date.now() - lastBackupAt > 10 * 60 * 1000;
  await api.writeProject({ file, text, backup });
  if (project.file !== file) return;                 // another project was opened while this one was written
  if (backup) lastBackupAt = Date.now();
  project.savedSig = sig; if (rev === dirtyRev) dirty = false;   // changed while it was written: that part comes with the next save
  updateProjectTitle(); rememberRecent();
  if (typeof addToLibrary === 'function') addToLibrary(project.file, proj, text);
  if (!silent) toast('💾 Project saved', 'ok', 1500);
}
// work saved automatically after the last save of the project file (crash, power cut)
async function applyNewerRecovery(p, file, auto) {
  if (!api.recoveryRead) return false;
  const rec = await api.recoveryRead('vt_proj_' + file).catch(() => null); if (!rec) return false;
  let L; try { L = JSON.parse(rec.light); } catch (e) { return false; }
  const recAt = Date.parse(L.savedAt || 0), fileAt = Date.parse(p.savedAt || 0);
  // 5.0: the copy says whether everything in it is in the project file. Before, only the times were compared: every close
  // counted as newer work, and a tag made in the second after an automatic save was left out
  if (L.saved === true || !(recAt > fileAt)) return false;
  if (L.saved === undefined && (!(recAt > fileAt + 1500) || sameWork(p, L, rec))) return false;   // a copy made by 4.x
  const when = new Date(recAt).toLocaleString();
  if (!auto && !confirm(`This project has newer work that was not saved to the project file (saved automatically ${when}: ${(L.events || []).length} tags${L.trackCount ? ', ' + L.trackCount + ' tracks' : ''}).\n\nOK = use the newer work\nCancel = open the project file as it is`)) return false;
  p.events = L.events || p.events; p.nextId = L.nextId || p.nextId; if (L.match) p.match = L.match; if (L.clips) p.clips = L.clips; if (L.open) p.open = L.open;
  p.tracking = p.tracking || {};
  ['cals', 'shots', 'cuts', 'anns'].forEach(k => { if (L[k]) p.tracking[k] = L[k]; }); if (L.trlog) p.tracking.log = L.trlog;
  if (L.config) p.config = L.config; if (L.info) p.project = Object.assign({}, p.project, { info: L.info });
  if (rec.tracks) { try { const o = JSON.parse(rec.tracks); p.tracking.tracks = o.tracks; p.tracking.camera = o.camera; } catch (e) { /* tracks copy damaged: keep the file's */ } }
  AppLog.send('info', 'restored newer automatic copy of ' + file + ' from ' + L.savedAt);
  return new Date(recAt).toLocaleTimeString();
}
// is the copy the same work as the project file? (copies of 4.x do not say so)
function sameWork(p, L, rec) {
  const T = p.tracking || {}, J = JSON.stringify, same = (a, b, d) => J(a == null ? d : a) === J(b == null ? d : b);
  if (!same(p.events, L.events, []) || !same(p.match, L.match, {}) || !same(p.clips, L.clips, []) || !same(p.open, L.open, {})) return false;
  if (['cals', 'shots', 'cuts', 'anns'].some(k => !same(T[k], L[k], []))) return false;
  if ((T.tracks || []).length !== (L.trackCount || 0) || (T.tracks || []).reduce((a, tk) => a + tk.points.length, 0) !== (L.points || 0)) return false;
  return !rec.tracks || rec.tracks === '{"tracks":' + J(T.tracks || []) + ',"camera":' + J(T.camera || []) + '}';
}
// 5.0: leaving the open project for something else: what is not saved yet is saved first, then the session belongs to no
// project any more – the next save can never go into the old project's file. False: it could not be saved, nothing changed
const projectChanged = () => !!project.file && (dirty || (project.savedSig !== null && workSig() !== project.savedSig));
async function leaveProject() {
  if (projectChanged() && api.writeProject) {
    try { await writeProjectFile(true); }
    catch (e) { alert('Could not save the project “' + project.info.name + '”:\n' + fileTrouble(e) + '\n\nNothing was changed.'); return false; }
  }
  project = EMPTY_PROJECT(); dirty = false; lastBackupAt = 0; updateProjectTitle();
  return true;
}
// a session with nothing in it
function emptySession() {
  workNo++;
  events = []; undoStack = []; nextId = 1; open = {}; target = { kind: null, id: null, seq: 0 }; match = EMPTY_MATCH(); clips = [];
  Object.assign(TR, { tracks: [], cals: [], camera: [], log: [], shots: [], cuts: [], anns: [], sel: null });
  History.clear();
}
async function saveProject(saveAs) {
  if (!api.writeProject) {   // browser test mode: download a file
    const proj = projectObject();
    await saveText((project.info.name || 'match') + '.tactiq', JSON.stringify(proj), 'tactiq', 'TACTIQ project');
    dirty = false; updateProjectTitle(); return;
  }
  if (!project.file || saveAs) {
    const ok = await openProjectForm(project.file ? 'saveas' : 'save');
    if (!ok) return;
  }
  try { await writeProjectFile(false); } catch (err) { alert('Could not save the project:\n' + fileTrouble(err)); }
}
async function openProjectFile(file, opts = {}) {
  if (typeof capBusy === 'function' && capBusy('open another project')) return;
  if (aiStays('open the other project')) return;
  if (dirty && project.file && !confirm('Your current project has unsaved changes. Save them first?\n\nOK = save, Cancel = discard')) { /* discard */ }
  else if (dirty && project.file) await writeProjectFile(true);
  const r = await api.readProject(file);
  if (r.error) { alert('Could not open the project:\n' + r.error); return false; }
  try {
    const p = JSON.parse(r.text); r.text = null;
    if (p.app !== 'VoiceTag' || !Array.isArray(p.events)) throw new Error('This is not a TACTIQ ANALYST / VoiceTag project file.');
    const usedRec = await applyNewerRecovery(p, file, opts.useRecovery);
    // 5.0: the old project is left before the new one's tags come in: while a long video is being converted for the
    // new project, the save every minute could write the new tags into the old project's file
    project = EMPTY_PROJECT(); dirty = false; lastBackupAt = 0;
    await openProjectData(p, file, false);
    project = Object.assign(EMPTY_PROJECT(), { file, dir: file.replace(/[\\/][^\\/]+$/, '') });
    if (p.project && p.project.info) project.info = Object.assign(EMPTY_PROJECT().info, p.project.info);
    else project.info.name = file.split(/[\\/]/).slice(-2, -1)[0] || 'Match';
    syncProjectToApp(); dirty = !!usedRec; project.savedSig = usedRec ? '' : null; History.clear(); rememberRecent(); renderAll(); hideDashboard();
    if (usedRec) { updateProjectTitle(); toast('Restored the work saved automatically at ' + usedRec + ' – press Ctrl+S to keep it in the project file', 'ok', 6000); }
    return true;
  } catch (err) { alert('Could not open the project:\n' + err.message); return false; }
}
async function openProjectDialog() {
  if (typeof capBusy === 'function' && capBusy('open another project')) return;
  const f = await api.openTextFile({ filters: [{ name: 'TACTIQ / VoiceTag project', extensions: ['tactiq', 'vtproj', 'json'] }], skipText: '\\.tactiq$' });
  if (!f) return;
  if (/\.tactiq$/i.test(f.path) && api.readProject) { await openProjectFile(f.path); return; }
  if (f.text == null) return;
  try {
    const p = JSON.parse(f.text);
    if (p.app !== 'VoiceTag' || !Array.isArray(p.events)) throw new Error('This is not a TACTIQ ANALYST / VoiceTag project file.');
    if (aiStays('open the other project') || !(await leaveProject())) return;
    await openProjectData(p, f.path, true);
    project = EMPTY_PROJECT();
    if (p.project && p.project.info) project.info = Object.assign(project.info, p.project.info);
    project.info.name = project.info.name || (f.path.split(/[\\/]/).pop() || '').replace(/\.[^.]+$/, '');
    syncProjectToApp(); History.clear(); renderAll(); hideDashboard();
    toast('Opened. Use File → Save project to turn it into a project folder.', 'info', 4000);
  } catch (err) { alert('Could not open: ' + err.message); }
}
$('#btnSaveProj').onclick = () => saveProject(false);
$('#btnSaveAs').onclick = () => saveProject(true);
$('#btnOpenProj').onclick = openProjectDialog;
$('#btnNewProj').onclick = () => openProjectForm('new');
$('#btnBackups').onclick = async () => {
  if (!project.file || !api.listBackups) { alert('Backups exist for saved projects. Save this session as a project first.'); return; }
  const list = await api.listBackups(project.file);
  if (!list.length) { alert('No backups yet. A backup is made automatically every 10 minutes while you work.'); return; }
  let pick = null;
  await Dlg.open('⟲ Restore a backup', `<p class="small muted">Backups of <b>${esc(project.info.name)}</b> (newest first). Restoring replaces the current tags; your current state is backed up first.</p>
    <select id="bkSel" size="12" style="width:100%">${list.map((f, i) => `<option value="${esc(f)}" ${i === 0 ? 'selected' : ''}>${esc(f.split(/[\\/]/).pop().replace('project-', '').replace('.tactiq', '').replace('T', '  '))}</option>`).join('')}</select>`,
  [{ label: 'Cancel' }, { label: 'Restore', primary: true, value: 'ok', onClick: () => { pick = $('#bkSel').value; if (!pick) return false; } }]).then(async r => {
    if (r !== 'ok' || !pick) return;
    await writeProjectFile(true);
    const b = await api.readProject(pick);
    if (b.error) { alert(b.error); return; }
    const keepFile = project.file, keepDir = project.dir, p = JSON.parse(b.text);
    await openProjectData(p, keepFile, false);
    project.file = keepFile; project.dir = keepDir;
    if (p.project && p.project.info) project.info = Object.assign(EMPTY_PROJECT().info, p.project.info);
    syncProjectToApp(); markDirty(); renderAll(); toast('Backup restored – press Ctrl+S to keep it', 'ok', 4000);
  });
};
// autosave every minute while a project is open; when it does not work (drive full or unplugged) it says so (5.0)
const AutoSave = { on: false, toldAt: 0 };
async function autoSaveProject() {
  if (AutoSave.on || !dirty || !project.file || !api.writeProject || window.__loadingProject) return;
  AutoSave.on = true;
  try { await writeProjectFile(true); AutoSave.toldAt = 0; }
  catch (e) {
    AppLog.send('error', 'automatic save: ' + (e && e.message || e));
    if (Date.now() - AutoSave.toldAt > 5 * 60e3) { AutoSave.toldAt = Date.now(); toast('⚠ The project could not be saved automatically. ' + fileTrouble(e), 'bad', 9000); }
  } finally { AutoSave.on = false; }
}
setInterval(autoSaveProject, 60 * 1000);

/* ---------------------------------------------------------------- NEW PROJECT / PROJECT DETAILS FORM */
async function openProjectForm(mode, opts = {}) {   // mode: 'new' | 'edit' | 'save' | 'saveas'; opts.live: for a live capture, opts.fresh: start without the current tags
  if (mode !== 'edit' && typeof capBusy === 'function' && capBusy(mode === 'new' ? 'start another project' : 'save the project somewhere else')) return false;
  // 5.0: a new project while another one is open starts empty (its tags and video belong to the open project, which is
  // saved and closed); from a quick session the tags still move into the new project
  const leaving = mode === 'new' && !!project.file; if (leaving) opts = Object.assign({}, opts, { fresh: true });
  const openVid = !leaving && hasVideo() && !!videoInfo.path;
  const i = mode === 'new' ? EMPTY_PROJECT().info : Object.assign({}, project.info);
  if (mode === 'new') { i.home = config.general.homeName; i.away = ''; i.date = new Date().toISOString().slice(0, 10); if (opts.live) i.videoSource = 'Live capture'; }
  if (!i.name && mode !== 'new') i.name = [i.home, 'vs', i.away || match.info.opponent, i.date || match.info.date].filter(Boolean).join(' ');
  const needsFolder = mode !== 'edit';
  let dir = needsFolder && api.defaultProjectsDir ? await api.defaultProjectsDir() : '';
  let videoPick = (mode === 'new' && opts.video) || null, copyAsked = false;
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const html = `<div class="formgrid" style="max-width:none;grid-template-columns:150px 1fr 150px 1fr">
    <label>Project name</label><input id="pfName" value="${esc(i.name)}" placeholder="auto: Home vs Away date" style="grid-column:span 3">
    <label>Home team</label><input id="pfHome" value="${esc(i.home)}"><label>Colour</label><input type="color" id="pfHomeC" value="${esc(i.homeColor)}">
    <label>Away team</label><input id="pfAway" value="${esc(i.away)}"><label>Colour</label><input type="color" id="pfAwayC" value="${esc(i.awayColor)}">
    <label>Match date</label><input type="date" id="pfDate" value="${esc(i.date)}"><label>Season</label><input id="pfSeason" value="${esc(i.season)}" placeholder="2026/27">
    <label>Competition</label><input id="pfComp" value="${esc(i.competition)}"><label>Match type</label>${sel('pfType', ['League', 'Cup', 'Friendly', 'Tournament', 'Training', 'Other'], i.matchType)}
    <label>Venue</label>${sel('pfVenue', ['Home', 'Away', 'Neutral'], i.venue)}<label>Video source</label>${sel('pfSource', ['', 'Veo', 'Broadcast / TV', 'Tactical camera', 'Spectator', 'Smartphone', 'Professional camera', 'Drone', 'Live capture', 'Other'], i.videoSource)}
    <label>Match length (min)</label><input type="number" id="pfDur" value="${esc(i.duration)}" min="10" max="150"><label>Periods</label><input type="number" id="pfPer" value="${esc(i.periods)}" min="1" max="4">
    <label>Pitch length (m)</label><input type="number" id="pfPL" value="${esc(i.pitchL)}" min="40" max="130"><label>Pitch width (m)</label><input type="number" id="pfPW" value="${esc(i.pitchW)}" min="20" max="100">
    <label>Analyst</label><input id="pfAnalyst" value="${esc(i.analyst)}" style="grid-column:span 3">
    <label>Notes</label><textarea id="pfNotes" style="grid-column:span 3;min-height:60px">${esc(i.notes)}</textarea>
    ${needsFolder ? `<label>Save in</label><div style="grid-column:span 3;display:flex;gap:6px"><input id="pfDir" value="${esc(dir)}" readonly style="flex:1"><button class="small" id="pfDirBtn">Change…</button></div>` : ''}
    ${mode === 'new' && opts.live ? `<label>Match video</label><div style="grid-column:span 3" class="small">📹 recorded live – it goes into the project's <b>videos</b> folder</div>` : ''}
    ${mode === 'new' && !opts.live ? `<label>Match video</label><div style="grid-column:span 3;display:flex;gap:6px;align-items:center"><span id="pfVid" class="muted small" style="flex:1">${videoPick ? esc(videoPick.name) : openVid ? 'Use the open video: ' + esc(videoInfo.name) : 'none yet – you can add it later'}</span><button class="small" id="pfVidBtn">Choose video…</button><label class="small"><input type="checkbox" id="pfCopy"> copy video into the project folder</label></div>` : ''}
  </div>
  ${mode === 'new' && events.length && !opts.fresh ? `<p class="small warn">The ${events.length} tags of the current quick session will be moved into the new project.</p>` : ''}`;
  const title = mode === 'new' ? (opts.live ? '📹 New project for the live match' : '✚ New project') : mode === 'edit' ? '📁 Project details' : '💾 Save as a project folder';
  let ok = false;
  await Dlg.open(title, html, [{ label: 'Cancel' }, { label: mode === 'new' ? 'Create project' : mode === 'edit' ? 'Save details' : 'Save project', primary: true, value: 'ok', onClick: () => {
    const v = id => ($('#' + id) || {}).value;
    Object.assign(i, { name: v('pfName').trim(), home: v('pfHome').trim() || 'Home', away: v('pfAway').trim() || 'Opposition', homeColor: v('pfHomeC'), awayColor: v('pfAwayC'),
      date: v('pfDate'), season: v('pfSeason'), competition: v('pfComp'), matchType: v('pfType'), venue: v('pfVenue'), videoSource: v('pfSource'),
      duration: Number(v('pfDur')) || 90, periods: Number(v('pfPer')) || 2, pitchL: Number(v('pfPL')) || 105, pitchW: Number(v('pfPW')) || 68, analyst: v('pfAnalyst'), notes: v('pfNotes') });
    if (!i.name) i.name = [i.home, 'vs', i.away, i.date].filter(Boolean).join(' ');
    if (needsFolder && api.createProject && !dir) { alert('Choose where to save the project.'); return false; }
    copyAsked = !!($('#pfCopy') && $('#pfCopy').checked);
    ok = true;
  } }], { onOpen: b => {
    const db = b.querySelector('#pfDirBtn'); if (db) db.onclick = async () => { const d = await api.chooseDirectory('Where should the project folder be created?'); if (d) { dir = d; b.querySelector('#pfDir').value = d; } };
    const vb = b.querySelector('#pfVidBtn'); if (vb) vb.onclick = async () => { const r = await api.openVideo(); if (r) { videoPick = r; b.querySelector('#pfVid').textContent = r.name; } };
  } });
  if (!ok) return false;
  if (mode === 'edit') { checkpoint(); project.info = i; syncProjectToApp(); markDirty(); renderAll(); autosave(); return true; }
  if (mode === 'new') {
    if ((leaving || (opts.fresh && hasVideo())) && aiStays('start the new project')) return false;
    if (leaving && !(await leaveProject())) return false;
    if (!events.length || opts.fresh) emptySession();
    if (leaving) { capUnloadVideo(); $('#drop').classList.remove('hidden'); }
    History.clear();
  }
  project.info = i;
  if (api.createProject) {
    const r = await api.createProject({ parentDir: dir, name: i.name });
    project.file = r.file; project.dir = r.dir;
  }
  syncProjectToApp();
  if (mode === 'new' && videoPick) await loadVideo(videoPick, true);
  if (mode === 'new' && copyAsked && project.dir && videoInfo.path && api.copyIntoProject) {
    toast('Copying the video into the project folder…', 'info', 6000);
    try {
      const dest = await api.copyIntoProject({ src: videoInfo.path, projectDir: project.dir });
      videoInfo.path = dest;
    } catch (err) { alert('Could not copy the video: ' + fileTrouble(err)); }
  }
  sessionKey = 'vt_session_project_' + (project.file || project.info.name);
  markDirty(); renderAll(); hideDashboard();
  if (project.file) await writeProjectFile(true);
  toast(mode === 'new' ? 'Project created: ' + i.name : 'Saved as project: ' + i.name, 'ok', 3000);
  return true;
}
/* ---------------------------------------------------------------- DASHBOARD */
function renderDashboard() {
  const q = ($('#dSearch').value || '').toLowerCase();
  const list = recentList().filter(r => !q || [r.name, r.home, r.away, r.date, r.competition].join(' ').toLowerCase().includes(q));
  $('#dRecent').innerHTML = list.map(r => `<div class="reccard" data-rec="${esc(r.file)}"><div><div class="t">${esc(r.name || r.file.split(/[\\/]/).slice(-2, -1)[0])}</div>
    <div class="m">${esc([r.date, r.home && r.away ? r.home + ' vs ' + r.away : '', r.competition, (r.tags || 0) + ' tags'].filter(Boolean).join(' · '))}</div>
    <div class="m">${esc(r.file)}</div></div><button class="small danger x" data-recdel="${esc(r.file)}" title="Remove from list (the files stay)">✕</button></div>`).join('')
    || `<p class="muted">${q ? 'No project matches your search.' : 'No projects yet. Create your first project – or start a quick session to tag straight away.'}</p>`;
  $('#dashVer').textContent = 'Version ' + APP_VERSION + ' · video analysis, voice tagging, AI tracking & 2D analytics';
  // quick-session button: back to the open project / continue the last session without a project
  const ls = window.__lastSession, busy = events.length || (typeof TR !== 'undefined' && TR.tracks.length);
  $('#dQuick').textContent = project.file ? '↩ Back to ' + (project.info.name || 'project') : busy ? '↩ Back to the quick session' : '⚡ Quick session (no project)';
  const cont = $('#dCont');
  if (cont) { const show = !project.file && !busy && ls; cont.classList.toggle('hidden', !show); if (show) cont.textContent = `↻ Continue last session (${(ls.events || []).length} tags${ls.video && ls.video.name ? ', ' + ls.video.name : ''})`; }
  if (sysInfo) {
    const mode = sysInfo.ramGB >= 12 ? 'Standard' : 'Light';
    $('#sysInfo').innerHTML = `Windows ${esc(sysInfo.release)} · ${esc(sysInfo.arch)} · ${sysInfo.ramGB} GB RAM · ${sysInfo.cores} CPU threads<br>Performance mode: <b>${mode}</b>${mode === 'Light' ? ' (works fine – AI features will run slower)' : ''}`;
    if (sysInfo.platform === 'win32' && /^6\./.test(sysInfo.release)) $('#sysInfo').innerHTML += '<br><span class="bad">This Windows version is not supported (Windows 10 or 11 needed).</span>';
  }
}
function showDashboard() { renderDashboard(); $('#dash').classList.remove('hidden'); }
function hideDashboard() { $('#dash').classList.add('hidden'); }
$('#btnHome').onclick = showDashboard;
$('#dNew').onclick = () => openProjectForm('new');
$('#dOpen').onclick = openProjectDialog;
$('#dQuick').onclick = hideDashboard;
async function restoreQuickSession(s) {
  if (s && aiStays('open that session')) return;
  hideDashboard(); if (!s) return;
  workNo++;
  if (s.video && s.video.path && api.registerMedia) { const r = await api.registerMedia(s.video.path).catch(() => null); if (r) await loadVideo(r, true); else toast('The video of that session was not found: ' + s.video.name, 'bad', 4000); }
  events = s.events || []; nextId = s.nextId || (Math.max(0, ...events.map(e => e.id)) + 1); if (s.match) match = Object.assign(EMPTY_MATCH(), s.match); open = openPhases(s.open);
  if (typeof TR !== 'undefined') { TR.tracks = s.tracks || []; TR.cals = s.cals || []; TR.log = s.trlog || []; TR.camera = s.camera || []; TR.shots = s.shots || []; TR.cuts = s.cuts || []; TR.anns = (s.anns || []).filter(a => !a.live); }
  if (typeof clips !== 'undefined') clips = s.clips || [];
  if (s.key) sessionKey = s.key;
  History.clear(); renderAll(); autosave(); toast('Session restored', 'ok');
}
$('#dCont').onclick = async () => {
  const ls = window.__lastSession; window.__lastSession = null;
  await restoreQuickSession(await sessionExtra(ls, (ls && ls.key) || sessionKey));
};
/* ---------------------------------------------------------------- AFTER A CRASH: offer the automatically saved work */
async function offerCrashRecovery() {
  const list = (api.recoveryList ? await api.recoveryList().catch(() => []) : []).filter(r => Date.now() - Date.parse(r.savedAt) < 14 * 864e5 && (r.events || r.points));
  if (api.crashHandled) await api.crashHandled();
  const r = list[0];
  if (!r) { toast('TACTIQ ANALYST did not close properly last time – there was no unsaved work.', 'info', 4500); return false; }
  const what = r.projectFile ? `project “${esc(r.projectName || r.projectFile.split(/[\\/]/).pop())}”` : `quick session${r.video ? ' with ' + esc(r.video) : ''}`;
  const ans = await Dlg.open('⚠ TACTIQ ANALYST did not close properly', `<p>The app was closed unexpectedly last time – a crash, a power cut, or it was ended in Task Manager.</p>
    <p>Your work was saved automatically at <b>${esc(new Date(r.savedAt).toLocaleString())}</b>: ${what} – ${r.events} tags${r.points ? ' and tracking data' : ''}.</p>
    <p class="small muted">Details are in the log file (Help → Troubleshooting).</p>`, [{ label: 'Not now' }, { label: '↻ Restore my work', primary: true, value: 'yes' }]);
  if (ans !== 'yes') return false;
  if (r.projectFile) {
    if (api.pathExists && !(await api.pathExists(r.projectFile))) { alert('The project file was not found:\n' + r.projectFile); return false; }
    return openProjectFile(r.projectFile, { useRecovery: true });
  }
  const rec = await api.recoveryRead(r.key); if (!rec) return false;
  const s = JSON.parse(rec.light); if (rec.tracks) { try { const o = JSON.parse(rec.tracks); s.tracks = o.tracks; s.camera = o.camera; } catch (e) { /* damaged */ } }
  await restoreQuickSession(s);
  return true;
}
/* ---------------------------------------------------------------- NEW VERSION? (once a day, can be turned off in Settings) */
async function checkForUpdate(manual) {
  if (!api.checkUpdate) { if (manual) api.openExternal('https://github.com/AmartyaDasDip/voicetag/releases'); return null; }
  if (!manual) { if (config.general.updateCheck === false) return null; if (Date.now() - Number(localStorage.getItem('tq_updchk') || 0) < 20 * 3600e3) return null; }
  try { localStorage.setItem('tq_updchk', String(Date.now())); } catch (e) { /* ignore */ }
  const r = await api.checkUpdate().catch(e => ({ ok: false, error: e.message }));
  if (!r || !r.ok) { if (manual) toast('Could not check for a new version' + (r && r.error ? ' (' + r.error + ')' : '') + ' – is the PC online?', 'bad', 4500); return r; }
  if (r.newer && (manual || localStorage.getItem('tq_updskip') !== r.latest)) {
    $('#updTxt').textContent = `🔔 TACTIQ ANALYST ${r.latest} is available (you have ${r.current}).`;
    $('#updBar').classList.remove('hidden');
    $('#updGet').onclick = () => api.openExternal(r.page);
    $('#updX').onclick = () => { try { localStorage.setItem('tq_updskip', r.latest); } catch (e) { /* ignore */ } $('#updBar').classList.add('hidden'); };
  } else if (manual) toast(`You have the newest version (${r.current})`, 'ok', 3000);
  return r;
}
$('#dSettings').onclick = () => { hideDashboard(); openSettings(); };
$('#dSearch').oninput = renderDashboard;
$('#dRecent').addEventListener('click', async e => {
  const del = e.target.closest('[data-recdel]');
  if (del) { e.stopPropagation(); try { localStorage.setItem('tq_recent', JSON.stringify(recentList().filter(r => r.file !== del.dataset.recdel))); } catch (err) { /* ignore */ } renderDashboard(); return; }
  const c = e.target.closest('[data-rec]');
  if (!c) return;
  const f = c.dataset.rec;
  if (api.pathExists && !(await api.pathExists(f))) { if (confirm('This project was not found:\n' + f + '\n\nRemove it from the list?')) { localStorage.setItem('tq_recent', JSON.stringify(recentList().filter(r => r.file !== f))); renderDashboard(); } return; }
  openProjectFile(f);
});
window.addEventListener('DOMContentLoaded', async () => {
  if (api.systemInfo) { try { sysInfo = await api.systemInfo(); } catch (e) { /* ignore */ } }
  updateProjectTitle();
  setTimeout(() => checkForUpdate(false), 6000);
  const si = api.startupInfo ? await api.startupInfo().catch(() => null) : null;
  const f = api.pendingFile ? await api.pendingFile() : null;
  if (si && (si.crashed || si.rendererCrashes)) { showDashboard(); if (await offerCrashRecovery()) return; }
  if (f) { openProjectFile(f); return; }
  showDashboard();
});
if (api.onOpenFile) api.onOpenFile(f => openProjectFile(f));
