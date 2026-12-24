// Shared helpers of "TACTIQ ANALYST – the complete guide": the spoken form of a line, the state a chapter needs
// (project, squad, tags, calibration, tracking) and small steps used by many chapters.
'use strict';
const path = require('path'), fs = require('fs');

// a line: what is said and shown as the caption (en), and what happens on screen meanwhile (act)
const L = (en, act, o = {}) => Object.assign({ en, act }, o);
const F = s => Math.round(s * 25);   // seconds → frames

// the words the voice says (the caption keeps the written form)
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function spoken(t) {
  return String(t).replace(/<[^>]+>/g, ' ')
    .replace(/TACTIQ ANALYST/g, 'Tactic Analyst').replace(/\bSportscode\b/g, 'Sports code')
    .replace(/\b2D\b/g, 'two D').replace(/\b3D\b/g, 'three D')
    .replace(/\bAI\b/g, 'A.I.').replace(/\bKPIs\b/g, 'K.P.I.s').replace(/\bKPI\b/g, 'K.P.I.')
    .replace(/\bPDF\b/g, 'P.D.F.').replace(/\bCSV\b/g, 'C.S.V.').replace(/\bXML\b/g, 'X.M.L.').replace(/\bJSON\b/g, 'Jason')
    .replace(/\bMP4\b/g, 'M.P. four').replace(/\bF(\d{1,2})\b/g, (m, n) => 'F ' + (NUM[+n] || n))
    .replace(/\bCtrl\+/g, 'Control ').replace(/\bCtrl\b/g, 'Control').replace(/\bShift\+/g, 'Shift ').replace(/\bAlt\+/g, 'Alt ').replace(/\bEsc\b/g, 'Escape')
    .replace(/\b720p\b/g, 'seven twenty P').replace(/\b1080p\b/g, 'ten eighty P')
    .replace(/(\d)\s*GB\b/g, '$1 gigabytes').replace(/(\d)\s*MB\b/g, '$1 megabytes')
    .replace(/\bUSB\b/g, 'U.S.B.').replace(/\bDVR\b/g, 'D.V.R.').replace(/\bTV\b/g, 'T.V.').replace(/\bGPS\b/g, 'G.P.S.').replace(/\bHDMI\b/g, 'H.D.M.I.')
    .replace(/\bPC\b/g, 'P.C.').replace(/\bPCs\b/g, 'P.C.s').replace(/\bREC\b/g, 'rec').replace(/\bOK\b/g, 'O.K.').replace(/\bID\b/g, 'I.D.').replace(/\bURL\b/g, 'U.R.L.')
    .replace(/\b1st\b/g, 'first').replace(/\b2nd\b/g, 'second').replace(/\bXI\b/g, 'eleven')
    .replace(/(\d+(?:\.\d+)?)\s?%/g, '$1 percent').replace(/(\d+(?:\.\d+)?) s\b/g, '$1 seconds').replace(/(\d+(?:\.\d+)?) m\b/g, '$1 metres')
    .replace(/\be\.g\./g, 'for example').replace(/&/g, 'and').replace(/\bvs\.?\b/g, 'versus').replace(/ v /g, ' versus ')
    .replace(/→/g, ', then ').replace(/[–—]/g, ',').replace(/·/g, ',').replace(/…/g, '.').replace(/[“”"]/g, '').replace(/\s*\/\s*/g, ' or ')
    .replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

// ---------------------------------------------------------------- the state a chapter needs
const SQUAD = { 1: 'Simón', 2: 'Carvajal', 3: 'Cucurella', 4: 'Le Normand', 5: 'Laporte', 6: 'Rodri', 7: 'Yamal', 8: 'Ruiz', 9: 'Morata', 10: 'Pedri', 11: 'Williams' };
async function ensureProject(c) {
  const ok = await c.ev(() => !!(project.file && hasVideo() && /Spain/.test(project.info.name || '')));
  if (ok) return;
  await c.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); });
  const dir = path.join(c.OUT, 'projects-setup'); fs.mkdirSync(dir, { recursive: true });
  if (!(await c.makeProject({ video: c.CLIP, dir, name: 'Spain v England' }))) throw new Error('no project');
  await c.ev(() => { if (typeof hideDashboard === 'function') hideDashboard(); });
}
async function teams(c) {
  await c.ev(N => {
    const g = config.general; g.homeName = 'Spain'; g.awayName = 'England'; g.homeColor = '#ff4d5a'; g.awayColor = '#3ea6ff';
    config.players.forEach(p => { if (p.team === 'Home' && N[p.num] && !p.name) { p.name = N[p.num]; p.say = autoSay(p); } });
    saveConfig(); VOC = buildVocab(config);
    if (project.info) { project.info.home = 'Spain'; project.info.away = 'England'; }
    renderAll();
  }, SQUAD);
}
// the calibration and the AI tracking made once by ../tutorial-v4/prep.js (the AI on 9 s of the clip)
async function ensureTracking(c, o = {}) {
  await ensureProject(c);
  const n = await c.ev(() => TR.tracks.length && TR.cals.length ? TR.tracks.length : 0);
  if (n && !o.force) return;
  const data = JSON.parse(fs.readFileSync(c.CACHE, 'utf8')), H = JSON.parse(fs.readFileSync(c.CAL, 'utf8')).H;
  await c.ev(({ data, H }) => {
    const sw = t => data.spainHome ? t : t === 'Home' ? 'Away' : t === 'Away' ? 'Home' : t;
    const tracks = JSON.parse(JSON.stringify(data.tracks)); tracks.forEach(tk => { tk.team = sw(tk.team); });
    TR.tracks = tracks; TR.camera = data.camera; TR.shots = data.shots; TR.cuts = data.cuts;
    if (data.cals && data.cals.length) TR.cals = JSON.parse(JSON.stringify(data.cals));
    else { const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]]; TR.cals = [{ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 }]; }
    TR.settings.overlay = false;
    let best = null, bd = 1e9; TR.tracks.forEach(tk => { if (tk.kind !== 'player') return; const p = annPos(tk, 3); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - 97, p.m[1] - 35); if (d < bd) { bd = d; best = tk; } });
    if (best && annPos(best, 3).m[0] > 90) best.label = 'GK';
    window.__full = { tracks: TR.tracks.slice() };
    dataChanged && dataChanged(); renderAll(); paintTracking(true);
  }, { data, H });
}
// the calibration alone (no tracks)
async function calibrateQuick(c) {
  const H = JSON.parse(fs.readFileSync(c.CAL, 'utf8')).H;
  await c.ev(H => { const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
    TR.cals = [{ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 }];
    dataChanged && dataChanged(); renderAll(); }, H);
}
// close everything that may be open, the video paused at t
async function reset(c, o = {}) {
  await c.ev(async ([t, o]) => {
    if (typeof BRD !== 'undefined' && BRD.on) { try { brdFinish(); } catch (e) { /* closed */ } }
    if (typeof V3 !== 'undefined' && V3.open) v3Close();
    $('#pitch2d').classList.add('hidden');
    if (typeof CH !== 'undefined' && CH.on) chooseEnd();
    if (typeof Ann !== 'undefined' && Ann.on) annClose();
    $('#annPop') && $('#annPop').classList.add('hidden');
    if ($('#drawBar') && !$('#drawBar').classList.contains('hidden') && $('#drawClose')) $('#drawClose').click();
    if (Dlg.isOpen()) $('#dlgX').click();
    if (!$('#settings').classList.contains('hidden')) $('#setCancel').click();
    document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open'));
    if (typeof TR !== 'undefined' && TR.mode) { const b = $('#tkToggle'); if (b && /ON/.test(b.textContent)) b.click(); }
    if (o.anns !== true && typeof TR !== 'undefined') { TR.anns = []; if (typeof Ann !== 'undefined') Ann.sel = null; typeof annChanged === 'function' && annChanged(); }
    if (typeof hasVideo === 'function' && hasVideo()) {
      video.pause(); video.playbackRate = 1; $('#selSpeed').value = '1';
      if (t != null) await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 3000); });
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    $('#toast') && ($('#toast').style.visibility = '');
    const mn = document.querySelector('main'); if (mn && mn.style.getPropertyValue('--sideW')) { mn.style.removeProperty('--sideW'); try { localStorage.removeItem('vt_sideW'); } catch (e) { /* none */ } window.dispatchEvent(new Event('resize')); }
    typeof paintTracking === 'function' && paintTracking(true); renderAll();
  }, [o.t === undefined ? 3 : o.t, o]);
  c.crop('full'); await c.wait(400);
}
// tags for the chapters that need some (typed commands, quickly, not filmed)
const TAGS = [[2, 'four pass successful'], [5.5, 'eight pass successful'], [9, 'ten line breaking pass successful'], [13.5, 'nine shot on target'], [18, 'six tackle won'], [24, 'eight pass unsuccessful'], [30, 'eleven cross successful']];
async function ensureTags(c, n = 5) {
  if ((await c.ev(() => events.length)) >= n) return;
  for (const [t, s] of TAGS) { await c.seek(t); await c.ev(s => { const i = $('#cmdInput'); i.value = s; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, s); await c.wait(250); }
  await c.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); renderAll(); });
}

// ---------------------------------------------------------------- the camera
// closer on something (a selector or a box [x, y, w, h]), at most twice as close (the pictures are taken at twice the size)
async function zoomTo(c, what, o = {}) {
  let b = typeof what === 'string' ? await c.box(what) : what;
  if (!b) { c.log('  zoom: no ' + what); return; }
  const pad = o.pad == null ? 14 : o.pad; b = [b[0] - pad, b[1] - pad, b[2] + 2 * pad, b[3] + 2 * pad];
  const minW = c.W / (o.max || 2);
  if (b[2] < minW) { b = [b[0] - (minW - b[2]) / 2, b[1], minW, b[3]]; }
  if (b[3] < minW * c.VH / c.W) { const mh = minW * c.VH / c.W; b = [b[0], b[1] - (mh - b[3]) / 2, b[2], mh]; }
  await c.zoom(b, o.n || 12);
}
const zoomFull = (c, n) => c.zoom('full', n || 12);
// twice as close on the right-hand panel (the tabs), at the height of an element in it
async function zoomRight(c, focus, n) {
  const r = await c.box('#right'); if (!r) return;
  const w = Math.max(r[2] + 16, c.W / 2), h = w * c.VH / c.W;
  let cy = r[1] + h / 2; if (focus) { const f = await c.box(focus); if (f) cy = f[1] + Math.min(f[3], h) / 2; }
  const x = Math.max(0, Math.min(c.W - w, r[0] - 8)), y = Math.max(0, Math.min(c.VH - h, cy - h / 2));
  await c.zoom([x, y, w, h], n || 12);
}
const zoomDlg = (c, o) => zoomTo(c, '#dlg .box', o);

// ---------------------------------------------------------------- small steps
const tab = (c, name) => c.clickSel(`#rightTabs [data-tab="${name}"]`, { after: 6 });
// a highlight round several elements
async function hlU(c, sels, sec, label, o = {}) {
  const b = await c.ev(sels => { let a = null; sels.forEach(s => { const e = document.querySelector(s); if (!e) return; const r = e.getBoundingClientRect(); if (!r.width) return; a = a ? [Math.min(a[0], r.left), Math.min(a[1], r.top), Math.max(a[2], r.right), Math.max(a[3], r.bottom)] : [r.left, r.top, r.right, r.bottom]; }); return a && [a[0], a[1], a[2] - a[0], a[3] - a[1]]; }, sels);
  if (b) await c.hl(b, F(sec), label, o);
}
const hl = (c, sel, sec, label, o) => c.hl(sel, F(sec), label, o);
const click = (c, sel, after = 0.25, o = {}) => c.clickSel(sel, Object.assign({ after: F(after) }, o));
const hold = (c, sec) => c.hold(F(sec));
// scroll something into the middle of its box
const into = async (c, sel) => { await c.ev(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await c.wait(250); };
// type into a field as a person does (the field cleared first)
async function typeIn(c, sel, text, o = {}) {
  const p = await c.at(sel); if (!p) { c.log('  no ' + sel); return; }
  await c.clickAt(p[0], p[1]);
  if (!o.keep) await c.ev(s => { const e = document.querySelector(s); if (e) { e.focus(); e.select && e.select(); } }, sel);
  await c.type(text);
  await c.ev(s => { const e = document.querySelector(s); if (e) { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }, sel);
}
// the File / Export menu open, then an item (or just shown)
async function menu(c, which, item, o = {}) {
  const b = await c.ev(w => { const m = [...document.querySelectorAll('.menubtn')].find(x => new RegExp(w).test(x.textContent)); if (!m) return null; const r = m.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, which);
  if (!b) return;
  await c.clickAt(b[0], b[1]); await c.hold(F(o.show || 0.6));
  if (item) { const ok = await c.clickSel(item, { after: F(o.after || 0.4) }); if (!ok) await c.ev(() => document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open'))); }
}
const closeMenus = c => c.ev(() => { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); document.body.click(); });
// the dialog: type an answer and confirm
async function answer(c, text) {
  if (!(await c.waitFor(() => Dlg.isOpen(), 5000))) { c.log('  no dialog'); return; }
  await c.hold(6);
  if (text != null) { await c.ev(() => { const i = $('#dlg input, #dlg textarea'); if (i) { i.focus(); i.select(); } }); await c.type(text); await c.hold(4); }
  await c.clickSel('#dlgFoot .primary', { after: 6 });
}
const closeDlg = async c => { if (await c.ev(() => Dlg.isOpen())) await c.clickSel('#dlgX', { after: 4 }); };
// a typed command in the command box
async function cmd(c, text) {
  await c.clickSel('#cmdInput'); await c.ev(() => { $('#cmdInput').value = ''; });
  await c.type(text); await c.hold(6); await c.key('Enter', 'Enter', { after: 8 });
}
// voice as the app hears it (the words appear as they are heard, then the result is used)
async function hear(c, text) {
  await c.ev(() => { if (!Voice.on) { Voice.on = true; setMicUI('on'); } });
  const w = text.split(' ');
  for (let i = 1; i <= w.length; i++) { await c.ev(t => setHeard(t, true), w.slice(0, i).join(' ')); await c.hold(7); }
  await c.ev(t => onVoiceResult({ text: t, result: [] }), text); await c.hold(10);
}
const voiceOff = c => c.ev(() => { if (Voice.on) { Voice.on = false; setMicUI('off'); } });
// the tracked players of a team on the screen now: [{ id, sx, sy, X, Y }] from left to right
const players = (c, team) => c.ev(team => {
  const t = video.currentTime, r = [annView, trackView, video].map(e => e.getBoundingClientRect()).find(q => q.width);
  return TR.tracks.filter(k => k.kind === 'player' && (!team || k.team === team)).map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, sx: r.left + p.x * r.width, sy: r.top + p.y * r.height, X: p.m[0], Y: p.m[1], y: p.y } : null; })
    .filter(p => p && p.y > 0.12 && p.y < 0.92 && p.sx > r.left + 230 && p.sx < r.right - 20).sort((a, b) => a.sx - b.sx);
}, team);
// a point of the pitch (metres) on the screen now
const pitchXY = (c, m) => c.ev(m => { const t = video.currentTime, G = annGround(t, annView.width, annView.height), s = g2s(G, m[0], m[1]), r = annView.getBoundingClientRect(); return [r.left + s[0] * r.width / annView.width, r.top + s[1] * r.height / annView.height]; }, m);
async function clickPitch(c, m, after = 7) { const p = await pitchXY(c, m); await c.clickAt(p[0], p[1]); await c.wait(200); await c.hold(after); }
// a point of the picture (0–1 of its width / height)
async function clickPic(c, x, y, after = 4) { const p = await c.ev(([x, y]) => { const b = annView.getBoundingClientRect(); return [b.left + x * b.width, b.top + y * b.height]; }, [x, y]); await c.clickAt(p[0], p[1]); await c.wait(250); await c.hold(after); }
// the track nearest a spot on the pitch (metres) now; team 'Home' / 'Away'
const near = (c, m, f) => c.ev(([m, f]) => {
  const t = video.currentTime; let best = null, bd = 1e9;
  TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) return; if ((f === 'Home' || f === 'Away') && tk.team !== f) return; const p = annPos(tk, t); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - m[0], p.m[1] - m[1]); if (d < bd) { bd = d; best = tk; } });
  return best && best.id;
}, [m, f || null]);
// where a tracked player is on the screen (his box when the AI sees him)
const trackXY = (c, id) => c.ev(id => {
  const t = video.currentTime, tk = TR.tracks.find(k => k.id === id), r = annView.getBoundingClientRect();
  const b = typeof pickBoxes === 'function' ? pickBoxes().find(b => pickTrackOf(b, t) === tk) : null; if (b) return [r.left + (b.x + b.w / 2) * r.width, r.top + (b.y + b.h * 0.55) * r.height];
  const q = tk && annPos(tk, t); return q ? [r.left + q.x * r.width, r.top + (q.y - 0.012) * r.height] : null;
}, id);
async function clickTrack(c, id, after = 7) { if (!id) { c.log('  no player'); return; } const p = await trackXY(c, id); if (!p) { c.log('  player not on the screen ' + id); return; } await c.clickAt(p[0], p[1]); await c.wait(200); await c.hold(after); }
const palette = async c => { await c.ev(() => { if (!Ann.on) annOpen(); annSetTool(null); }); await c.wait(600); };
const tool = async (c, name) => { await c.clickSel(`#annBar [data-ann="${name}"]`); await c.wait(200); };
const zshape = async (c, name) => { await c.clickSel(`#annBar [data-zshape="${name}"]`); await c.wait(200); };
const boxes = async c => { await c.waitFor(() => pickBoxes().length > 10, 60000); await c.wait(300); await c.hold(4); };
// a picture (a PDF page, a file) shown over the app for a moment
async function showImage(c, file, title) {
  const b64 = fs.readFileSync(file).toString('base64'), ext = path.extname(file).slice(1).replace('jpg', 'jpeg');
  await c.ev(([b, ext, t]) => { const d = document.createElement('div'); d.id = 'tutImg'; d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:120px;z-index:2147483640;background:rgba(8,11,15,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px';
    d.innerHTML = (t ? `<div style="font:700 18px 'TQ Barlow';color:#3ef0ff;letter-spacing:2px">${t}</div>` : '') + `<img src="data:image/${ext};base64,${b}" style="max-width:92%;max-height:${t ? 820 : 860}px;box-shadow:0 10px 40px rgba(0,0,0,.6);border-radius:4px">`; document.body.appendChild(d); }, [b64, ext, title || '']);
}
const hideImage = c => c.ev(() => { document.querySelectorAll('#tutImg').forEach(d => d.remove()); });

const sideNormal = c => c.ev(() => { const mn = document.querySelector('main'); if (mn && mn.style.getPropertyValue('--sideW')) { mn.style.removeProperty('--sideW'); try { localStorage.removeItem('vt_sideW'); } catch (e) { /* none */ } window.dispatchEvent(new Event('resize')); } });
module.exports = { zoomRight, sideNormal, zoomTo, zoomFull, zoomDlg, L, F, spoken, SQUAD, ensureProject, teams, ensureTracking, calibrateQuick, reset, ensureTags, TAGS, tab, hl, hlU, click, hold, into, typeIn, menu, closeMenus, answer, closeDlg, cmd, hear, voiceOff, players, pitchXY, clickPitch, clickPic, near, trackXY, clickTrack, palette, tool, zshape, boxes, showImage, hideImage };
