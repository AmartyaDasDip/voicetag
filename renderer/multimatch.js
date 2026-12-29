/* TACTIQ ANALYST – 5.2: 🎞 several matches together. Every match stays a project of its own with its own video; here the
   tags of the ticked matches stand in one list: totals per tag and match, every clip of e.g. Build-up from all of them
   one after another (the player changes the video by itself), saved as one video with a Sportscode XML that fits it, as an
   Excel file, or as a new project: one video with only those moments and all their tags on it. */
'use strict';
const TOG = { on: false, team: '', codes: new Set(), player: '', label: '', only: '', off: new Set(), list: [], all: [], idx: -1, src: '', playing: false, wait: false, job: false, media: {}, run: 0, loop: false };
const togEl = (() => { const d = document.createElement('div'); d.id = 'mm'; d.className = 'hidden'; document.body.appendChild(d); return d; })();
const togNorm = s => String(s || '').trim().toLowerCase();
function togClock(m, t) { const keep = match; match = Object.assign(EMPTY_MATCH(), m || {}); try { return matchClock(t); } finally { match = keep; } }
// a match as it is now: the open project with what is not saved yet, the others from their files
function togData(path) {
  if (project && project.file === path) return { match, config, events, video: { path: videoInfo.path, name: videoInfo.name }, live: true };
  return Season.data[path];
}
function togTeam(cfg, key) { const g = (cfg && cfg.general) || {}; return key === 'Away' ? g.awayName || 'Away' : key === 'Home' || !key ? g.homeName || 'Home' : key; }
function togMatches() {
  return Season.list.filter(x => Season.sel.has(x.path)).map(x => {
    const p = togData(x.path); if (!p || p.missing || !p.events) return null;
    const home = togTeam(p.config, 'Home'), away = togTeam(p.config, 'Away'), date = (p.match && p.match.info && p.match.info.date) || x.date || '';
    return { path: x.path, p, home, away, date, title: `${home} v ${away}` };
  }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
}
function togCollect() {
  const M = TOG.matches = togMatches(), out = [];
  // two matches of the same two teams: told apart by the date (or a number)
  const seen = {}; M.forEach(m => { seen[m.title] = (seen[m.title] || 0) + 1; }); const no = {};
  M.forEach(m => { const t = m.title; if (seen[t] > 1) { no[t] = (no[t] || 0) + 1; m.title = t + ' · ' + (m.date || no[t]); } });
  M.forEach(m => normaliseEvents(m.p.events).forEach(e => out.push({ e, m, key: m.path + '|' + e.id, code: String(e.code || '').trim(), team: togTeam(m.p.config, e.team), start: e.start, end: e.end })));
  out.sort((a, b) => M.indexOf(a.m) - M.indexOf(b.m) || a.start - b.start);
  TOG.all = out;
}
const togPlayerKey = r => r.e.playerId ? r.team + '|' + (r.e.num ?? '') + '|' + (r.e.name || r.e.pos || '') : '';
function togBase(r) {   // everything but the tag and the match
  return (!TOG.team || r.team === TOG.team) && (!TOG.player || togPlayerKey(r) === TOG.player) && (!TOG.label || Object.entries(r.e.labels || {}).some(([g, v]) => g + '|' + v === TOG.label) || r.e.outcome === TOG.label);
}
function togFilter() { TOG.list = TOG.all.filter(r => togBase(r) && (!TOG.codes.size || TOG.codes.has(togNorm(r.code))) && (!TOG.only || r.m.path === TOG.only)); }
const togChosen = () => TOG.list.filter(r => !TOG.off.has(r.key));
const togText = r => [r.e.playerId ? playerLabel(r.e) : '', r.code, r.e.outcome].filter(Boolean).join(' – ');
function togTotals() {   // the tags in the order they are used most, per match
  const T = new Map();
  TOG.all.filter(togBase).forEach(r => { const k = togNorm(r.code); let o = T.get(k); if (!o) T.set(k, o = { k, name: r.code, n: 0, sec: 0, phase: false, by: {}, pos: 0, neg: 0, color: ((r.m.p.config.codes || []).find(c => togNorm(c.name) === k) || {}).color || '#8b97a5' }); o.n++; o.sec += Math.max(0, r.end - r.start); if (r.e.type === 'duration') o.phase = true; if (r.e.success === 1) o.pos++; if (r.e.success === 0) o.neg++; o.by[r.m.path] = (o.by[r.m.path] || 0) + 1; });
  return [...T.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/* ---------------------------------------------------------------- the window */
async function togOpen() {
  await loadSeasonData(); togCollect();
  if (!TOG.matches.length) { toast('Tick the matches in the Season tab first (saved projects are listed there)', 'bad', 3500); return; }
  if (hasVideo()) video.pause(); if (typeof PL !== 'undefined' && PL.active) plStop();
  Object.assign(TOG, { on: true, idx: -1, src: '', playing: false, only: '', team: '', player: '', label: '', media: {} }); TOG.codes.clear(); TOG.off.clear();
  togEl.classList.remove('hidden');
  togEl.innerHTML = `<div class="mmhead"><b>🎞 Matches together</b><span id="togSub" class="muted small"></span><div class="spacer"></div><button id="togX" title="Back (Esc)">✕ Close</button></div>
    <div class="mmmain"><div class="mmleft"><div class="mmscreen"><video id="togV" playsinline></video><div id="togMsg" class="hidden"></div><div id="togCap"></div></div>
      <div class="mmctl"><button data-mm="prev" title="Previous clip (P)">⏮</button><button data-mm="play" class="primary" title="Play / pause (Space)">▶</button><button data-mm="next" title="Next clip (N)">⏭</button><input type="range" id="togSeek" min="0" max="1000" value="0" title="Where in the clip"><span id="togTime" class="small"></span>
        <select id="togRate" class="small" title="Speed">${[0.25, 0.5, 0.75, 1, 1.5, 2].map(v => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${v}×</option>`).join('')}</select><button data-mm="loop" class="small" title="Play this clip again and again">🔁</button><button data-mm="goto" class="small" title="Open this match at this tag">Open match</button></div>
      <div class="mmsave"><button data-mm="video" class="primary" title="The ticked clips of all matches one after another in one MP4, with an XML timeline (Sportscode) that fits it">🎬 Save as one video + XML</button><button data-mm="project" title="A new project: one video with these moments, all their tags on it – for Stats, Matrix, graphics">📁 Make one project</button><button data-mm="excel" title="The totals per match and every tag">⬇ Excel</button><label class="small"><input type="checkbox" id="togCapOn" checked> captions in the video</label></div>
      <div id="togProg" class="hidden"><div class="bar"><i id="togBar"></i></div><span id="togPT" class="small"></span><button class="small" data-mm="cancel">Cancel</button></div></div>
    <div class="mmright"><div class="toolbar"><select id="togTeam"></select><select id="togPlayer"></select><select id="togLabel"></select><button class="small" data-mm="reset" title="Show every tag again">↺ All</button></div>
      <div id="togTab"></div><div class="mmlh"><label class="small"><input type="checkbox" id="togAll" checked> <b id="togN"></b></label></div><div id="togList"></div></div></div>`;
  const v = TOG.v = $('#togV');
  v.addEventListener('timeupdate', togTick); v.addEventListener('play', togBtn); v.addEventListener('pause', togBtn); v.addEventListener('ended', togTick);
  togRender();
}
function togClose() { if (!TOG.on) return; if (TOG.job) { toast('A video is being saved – wait or press Cancel', 'info', 2500); return; } TOG.on = false; TOG.run++; TOG.v.pause(); TOG.v.removeAttribute('src'); TOG.v.load(); togEl.classList.add('hidden'); togEl.innerHTML = ''; }
function togRender() {
  togFilter();
  const opt = (v, t, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`, M = TOG.matches;
  $('#togSub').textContent = `${M.length} match${M.length === 1 ? '' : 'es'} · ${TOG.all.length} tags`;
  const inAll = [...new Set(M.flatMap(m => [m.home, m.away]))].map(t => [t, M.filter(m => m.home === t || m.away === t).length]).sort((a, b) => b[1] - a[1]);
  $('#togTeam').innerHTML = opt('', 'Both teams', TOG.team) + inAll.map(([t, n]) => opt(t, `${t} (${n} match${n === 1 ? '' : 'es'})`, TOG.team)).join('');
  const pl = new Map(); TOG.all.forEach(r => { const k = togPlayerKey(r); if (k && (!TOG.team || r.team === TOG.team)) pl.set(k, r); }); if (TOG.player && !pl.has(TOG.player)) { TOG.player = ''; togFilter(); }
  $('#togPlayer').innerHTML = opt('', 'Any player', TOG.player) + [...pl].sort((a, b) => a[1].team.localeCompare(b[1].team) || (Number(a[1].e.num) || 999) - (Number(b[1].e.num) || 999)).map(([k, r]) => opt(k, playerLabel(r.e) + (r.e.name && r.e.pos ? ' ' + r.e.name : '') + ' – ' + r.team, TOG.player)).join('');
  const outs = [...new Set(TOG.all.map(r => r.e.outcome).filter(Boolean))], labs = [...new Set(TOG.all.flatMap(r => Object.entries(r.e.labels || {}).map(([g, l]) => g + '|' + l)))];
  $('#togLabel').innerHTML = opt('', 'Any outcome / label', TOG.label) + outs.map(o => opt(o, o, TOG.label)).join('') + labs.map(o => opt(o, o.replace('|', ': '), TOG.label)).join('');
  const T = togTotals();
  $('#togTab').innerHTML = `<table class="sum"><thead><tr><th>Tag</th>${M.map(m => `<th title="${esc(m.title + (m.date ? ' · ' + m.date : ''))}"><span class="mmth">${esc(m.title)}</span></th>`).join('')}<th>Total</th><th title="Average per match">Avg</th></tr></thead><tbody>${T.map(o => `<tr class="${TOG.codes.has(o.k) ? 'on' : ''}" data-code="${esc(o.k)}"><td><span class="dot" style="background:${esc(o.color)}"></span> ${esc(o.name)}</td>${M.map(m => `<td data-m="${esc(m.path)}" class="${TOG.only === m.path && TOG.codes.has(o.k) ? 'sel' : ''}">${o.by[m.path] || '·'}</td>`).join('')}<td title="Together ${fmtDur(o.sec)}"><b>${o.n}</b></td><td class="muted">${Math.round(o.n / M.length * 10) / 10}</td></tr>`).join('') || '<tr><td class="muted">No tags</td></tr>'}</tbody></table>`;
  togList();
}
const TOG_ROWS = 600;
function togList() {
  const L = TOG.list, ch = togChosen(), sec = ch.reduce((s, r) => s + r.end - r.start, 0); let last = '';
  $('#togN').textContent = `${ch.length} clip${ch.length === 1 ? '' : 's'} · ${fmtDur(sec)}`; $('#togAll').checked = ch.length === L.length && L.length > 0;
  $('#togList').innerHTML = L.slice(0, TOG_ROWS).map((r, i) => { const h = r.m.path !== last ? `<div class="mmm">${esc(r.m.title)}${r.m.date ? ` <span class="muted">${esc(r.m.date)}</span>` : ''} <span class="muted">· ${L.filter(x => x.m === r.m).length}</span></div>` : ''; last = r.m.path; const lb = Object.values(r.e.labels || {}).join(', ');
    return h + `<div class="mmr ${TOG.idx === i ? 'on' : ''}" data-i="${i}"><input type="checkbox" ${TOG.off.has(r.key) ? '' : 'checked'}><span class="mmt">${esc(togClock(r.m.p.match, r.e.t) || fmtTime(r.e.t))}</span><span class="dot" style="background:${esc(((r.m.p.config.codes || []).find(c => c.id === r.e.codeId) || {}).color || '#8b97a5')}"></span><span class="mmx">${esc(togText(r))}${lb ? ` <i>${esc(lb)}</i>` : ''}</span><span class="muted small">${esc(r.team)} · ${fmtDur(r.end - r.start)}</span></div>`; }).join('') + (L.length > TOG_ROWS ? `<p class="muted small">… and ${L.length - TOG_ROWS} more (all of them play and are saved)</p>` : '') || '<p class="muted small">No clips. Click a tag in the table.</p>';
}

/* ---------------------------------------------------------------- the videos and playing */
const togVidMap = () => { try { return JSON.parse(localStorage.getItem('tq_season_video') || '{}'); } catch (e) { return {}; } };
// the file of a match: as saved, found again earlier, or in the project's videos folder; the converted copy when there is one
async function togMedia(m, ask) {
  if (TOG.media[m.path]) return TOG.media[m.path];
  const v = m.p.video || {}, name = v.name || String(v.path || '').split(/[\\/]/).pop(), dir = m.path.replace(/[\\/][^\\/]+$/, '');
  for (const f of [togVidMap()[m.path], v.path, name && dir + '/videos/' + name].filter(Boolean)) { const r = await api.registerMedia(f).catch(() => null); if (r) return (TOG.media[m.path] = (await api.cachedConversion(r.path).catch(() => null)) || r.path); }
  if (!ask) return null;
  if (!confirm(`The video of “${m.title}” was not found${v.path ? ' at:\n' + v.path : ''}.\n\nPress OK to find it now.`)) return null;
  const r = await api.openVideo(); if (!r) return null;
  const map = togVidMap(); map[m.path] = r.path; try { localStorage.setItem('tq_season_video', JSON.stringify(map)); } catch (e) { /* ignore */ }
  return (TOG.media[m.path] = (await api.cachedConversion(r.path).catch(() => null)) || r.path);
}
function togMsg(t) { const b = $('#togMsg'); if (!b) return; b.textContent = t || ''; b.classList.toggle('hidden', !t); }
async function togGo(i, ask = true) {
  const r = TOG.list[i]; if (!r) { TOG.v.pause(); return; }
  const run = ++TOG.run; TOG.idx = i; TOG.wait = true; togMark();
  $('#togCap').innerHTML = `<b>${esc(r.m.title)}</b> <span>${esc(togClock(r.m.p.match, r.e.t) || fmtTime(r.e.t))}</span> ${esc(togText(r))}`;
  const f = await togMedia(r.m, ask); if (run !== TOG.run || !TOG.on) return;
  if (!f) { TOG.v.pause(); togMsg(`The video of “${r.m.title}” was not found. Click the clip again to look for it.`); TOG.wait = false; return; }
  const rate = Number($('#togRate').value) || 1;
  if (TOG.src !== f) {
    TOG.v.pause(); togMsg('Loading ' + r.m.title + ' …');
    const ok = await new Promise(res => { const v = TOG.v, done = x => { v.removeEventListener('loadeddata', y); v.removeEventListener('error', n); clearTimeout(tm); res(x); }, y = () => done(v.videoWidth > 0), n = () => done(false), tm = setTimeout(n, 20000); v.addEventListener('loadeddata', y); v.addEventListener('error', n); v.src = api.mediaUrl(f); v.load(); });
    if (run !== TOG.run || !TOG.on) return;
    if (!ok) { TOG.src = ''; TOG.wait = false; togMsg(`The video of “${r.m.title}” cannot be played as it is. Open this match once (“Open match”) – it is converted there, then it plays here too.`); return; }
    TOG.src = f;
  }
  togMsg(''); TOG.v.playbackRate = rate; TOG.v.currentTime = Math.max(0, r.start);
  await new Promise(res => { if (!TOG.v.seeking) { res(); return; } const t = setTimeout(res, 4000); TOG.v.addEventListener('seeked', () => { clearTimeout(t); res(); }, { once: true }); });
  if (run !== TOG.run || !TOG.on) return; TOG.wait = false; TOG.v.play().catch(() => {});
}
function togStep(d) { let i = TOG.idx; do i += d; while (TOG.list[i] && TOG.off.has(TOG.list[i].key)); if (TOG.list[i]) togGo(i); else if (d > 0) TOG.v.pause(); }
function togPlay() { if (TOG.idx < 0) { togStep(1); return; } const r = TOG.list[TOG.idx]; if (!TOG.src || !r) { togGo(Math.max(0, TOG.idx)); return; } if (TOG.v.paused) { if (TOG.v.currentTime >= r.end - 0.05) togGo(TOG.idx); else TOG.v.play().catch(() => {}); } else TOG.v.pause(); }
function togMark() { togEl.querySelectorAll('.mmr.on').forEach(x => x.classList.remove('on')); const el = togEl.querySelector(`.mmr[data-i="${TOG.idx}"]`); if (el) { el.classList.add('on'); el.scrollIntoView({ block: 'nearest' }); } }
function togBtn() { const b = togEl.querySelector('[data-mm="play"]'); if (b) b.textContent = TOG.v.paused ? '▶' : '⏸'; }
function togTick() {
  const r = TOG.list[TOG.idx]; if (!TOG.on || !r || TOG.wait) return; const t = TOG.v.currentTime, s = $('#togSeek');
  if (document.activeElement !== s) s.value = String(Math.round(clamp((t - r.start) / Math.max(0.1, r.end - r.start), 0, 1) * 1000)); $('#togTime').textContent = fmtTime(Math.max(0, t - r.start)) + ' / ' + fmtTime(r.end - r.start);
  if ((t >= r.end || TOG.v.ended) && (!TOG.v.paused || TOG.v.ended)) { if (TOG.loop) togGo(TOG.idx); else togStep(1); }
}

/* ---------------------------------------------------------------- saving */
function togCaption(r) {
  const W = 1920, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), fs = 30, x = 64, h = fs * 2.3, y = H - h - 48, pad = 24, col = ((r.m.p.config.codes || []).find(k => k.id === r.e.codeId) || {}).color || '#3ea6ff';
  const parts = [[r.m.title.toUpperCase(), 1], [togClock(r.m.p.match, r.e.t) || fmtTime(r.e.t), 1.1], [togText(r).toUpperCase(), 1.15]], ws = parts.map(p => swWidth(ctx, p[0], fs * p[1], { weight: 700, space: 0.02 }) + pad * 2);
  const k = Math.min(1, (W - 2 * x) / ws.reduce((a, b) => a + b, 0)); ctx.translate(x, y + h); ctx.scale(k, k); ctx.translate(-x, -(y + h)); const w = ws.reduce((a, b) => a + b, 0);
  swGlass(ctx, x, y, w, h, 5, 24); let px = x; parts.forEach((p, i) => { if (i) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(px, y + h * 0.24, 2, h * 0.52); } swText(ctx, p[0], px + pad, y + h * 0.53, fs * p[1], { weight: 700, space: 0.02, color: '#ffffff' }); px += ws[i]; });
  ctx.fillStyle = col; ctx.fillRect(x, y + h - 5, w, 5); return c.toDataURL('image/png');
}
function togXml(rows) {   // rows: { r, s, e } – where the clip stands in the joined video
  const cols = new Map(); let out = '<?xml version="1.0" encoding="utf-8"?>\n<file>\n  <ALL_INSTANCES>\n';
  rows.forEach(({ r, s, e }, i) => {
    if (!cols.has(r.code)) cols.set(r.code, ((r.m.p.config.codes || []).find(c => c.id === r.e.codeId) || {}).color || PALETTE[cols.size % PALETTE.length]);
    const lb = [['Match', r.m.title], ['Date', r.m.date], ['Match time', togClock(r.m.p.match, r.e.t)], ['Team', r.team], ['Player', r.e.playerId ? playerLabel(r.e) : ''], ['Player name', r.e.name], ['Outcome', r.e.outcome], ['Note', r.e.note], ...Object.entries(r.e.labels || {})];
    out += `    <instance>\n      <ID>${i + 1}</ID>\n      <start>${s.toFixed(2)}</start>\n      <end>${e.toFixed(2)}</end>\n      <code>${xmlEsc(r.code)}</code>\n` + lb.filter(l => l[1] !== '' && l[1] != null).map(l => `      <label>\n        <group>${xmlEsc(l[0])}</group>\n        <text>${xmlEsc(l[1])}</text>\n      </label>\n`).join('') + '    </instance>\n';
  });
  out += '  </ALL_INSTANCES>\n  <ROWS>\n'; cols.forEach((c, k) => { const [r, g, b] = hexToRGB16(c); out += `    <row>\n      <code>${xmlEsc(k)}</code>\n      <R>${r}</R>\n      <G>${g}</G>\n      <B>${b}</B>\n    </row>\n`; });
  return out + '  </ROWS>\n</file>\n';
}
const togName = () => { const L = togChosen(), c = [...new Set(L.map(r => r.code))], t = togCommon(); return [t, c.length <= 3 ? c.join(' + ') : 'all tags', TOG.matches.filter(m => L.some(r => r.m === m)).length + ' matches'].filter(Boolean).join(' – ').replace(/[\\/:*?"<>|]/g, '-'); };
// the team these matches are about: the chosen one, or the only one that plays in all of them
function togCommon() { if (TOG.team) return TOG.team; const M = TOG.matches, T = M.length > 1 ? [...new Set([M[0].home, M[0].away])].filter(t => M.every(m => m.home === t || m.away === t)) : []; return T.length === 1 ? T[0] : ''; }
async function togReady(L) {   // every video there, before a long job begins
  if (!L.length) { toast('No clips ticked', 'bad'); return false; } if (!api.isDesktop || !api.exportMulti) { alert('Saving a video only works in the installed desktop app.'); return false; }
  if (TOG.job || PL.job || Ann.exporting || (typeof V3 !== 'undefined' && V3.exporting)) { toast('Another video is being saved – wait until it is finished', 'bad', 3000); return false; }
  TOG.v.pause(); for (const m of new Set(L.map(r => r.m))) if (!(await togMedia(m, true))) { toast(`Without the video of “${m.title}” its clips cannot be saved – untick them or find the video`, 'bad', 4500); return false; } return true;
}
function togBusy(on, text) { TOG.job = on; $('#togProg').classList.toggle('hidden', !on); $('#togBar').style.width = '0%'; $('#togPT').textContent = text || ''; togEl.querySelectorAll('.mmsave button').forEach(b => { b.disabled = on; }); }
async function togSaveVideo() {
  const L = togChosen(); if (!(await togReady(L))) return; const caps = $('#togCapOn').checked;
  togBusy(true, 'Preparing…');
  try {
    const r = await api.exportMulti({ defaultName: inProj('clips', togName() + '.mp4'), clips: L.map(x => ({ src: TOG.media[x.m.path], start: x.start, end: x.end, caption: caps ? togCaption(x) : null })) });
    if (!r.ok) { if (!r.canceled) alert('The video could not be saved:\n\n' + r.error); return; }
    const xml = r.path.replace(/\.[^.\\/]+$/, '') + '.xml'; await api.writeText({ file: xml, text: togXml(L.map((x, i) => ({ r: x, s: r.starts[i], e: r.starts[i] + r.durs[i] }))) });
    toast('✓ One video from ' + new Set(L.map(x => x.m)).size + ' matches saved, with its XML timeline beside it', 'ok', 4000); api.showInFolder(r.path);
  } catch (e) { alert('The video could not be saved:\n\n' + (e && e.message || e)); } finally { togBusy(false); }
}
// one project out of the ticked clips. Moments that overlap (a pass inside a build-up) are in the video once
async function togMakeProject() {
  const L = togChosen(); if (!(await togReady(L))) return;
  const parent = await api.chooseDirectory('Where should the folder of the new project be created?'); if (!parent) return;
  togBusy(true, 'Preparing…'); let file = '';
  try {
    const parts = []; TOG.matches.forEach(m => L.filter(r => r.m === m).sort((a, b) => a.start - b.start).forEach(r => { const q = parts[parts.length - 1]; if (q && q.m === m && r.start <= q.end + 0.5) q.end = Math.max(q.end, r.end); else parts.push({ m, start: Math.max(0, r.start), end: r.end }); }));
    const P = await api.createProject({ parentDir: parent, name: togName() }), vfile = P.dir + '/videos/' + togName() + '.mp4';
    const r = await api.exportMulti({ target: vfile, clips: parts.map(p => ({ src: TOG.media[p.m.path], start: p.start, end: p.end })) });
    if (!r.ok) { if (r.error !== 'Export cancelled') alert('The video could not be made:\n\n' + r.error); else toast('Cancelled', 'info'); return; }
    parts.forEach((p, i) => { p.at = r.starts[i]; p.len = r.durs[i]; });
    const proj = togProject(L, parts, r); file = P.file; await api.writeProject({ file, text: JSON.stringify(proj) });
    const evs = proj.events; await api.writeText({ file: P.dir + '/reports/' + togName() + '.xml', text: togXml(L.map((x, i) => ({ r: x, s: evs[i].start, e: evs[i].end }))) });
  } catch (e) { file = ''; alert('The project could not be made:\n\n' + (e && e.message || e)); } finally { togBusy(false); }
  if (file && confirm('The project is ready: one video with these moments from all matches, all their tags on it.\n\nOpen it now?')) { togClose(); await openProjectFile(file); }
}
function togProject(L, parts, r) {
  const main = togCommon(), cfg = JSON.parse(JSON.stringify(L[0].m.p.config)), side = x => !main ? x.e.team || 'Home' : x.e.team === 'Neutral' ? 'Neutral' : x.team === main ? 'Home' : 'Away';
  if (main) { cfg.general.homeName = main; cfg.general.awayName = 'Opponents'; } cfg.players = [];
  const find = (list, name, make) => list.find(o => togNorm(o.name) === togNorm(name)) || (list.push(make()), list[list.length - 1]), players = new Map(), r2 = v => Math.round(v * 100) / 100;
  // which match a tag is from is a label of its own: the Matrix, the Playlist and Stats can split by it
  let mg = cfg.labelGroups.find(g => g.name === 'Match'); if (!mg) cfg.labelGroups.push(mg = { id: 'g' + uid().slice(0, 6), name: 'Match', labels: [] });
  const evs = L.map((x, i) => {
    const e = JSON.parse(JSON.stringify(x.e)), src = x.m.p.config, q = parts.find(p => p.m === x.m && x.start >= p.start - 0.01 && x.end <= p.end + 0.01) || parts.find(p => p.m === x.m && x.start >= p.start - 0.01 && x.start < p.end), sh = t => r2(clamp(q.at + t - q.start, q.at, q.at + q.len));
    const code = find(cfg.codes, x.code, () => { const o = JSON.parse(JSON.stringify((src.codes || []).find(c => c.id === e.codeId) || { name: x.code, type: e.type, color: PALETTE[cfg.codes.length % PALETTE.length], say: x.code.toLowerCase(), outcomes: [], def: '', endLoc: false, lead: 0, lag: 0 })); if (!o.id || cfg.codes.some(c => c.id === o.id)) o.id = uid(); if (cfg.codes.some(c => c.hotkey && c.hotkey === o.hotkey)) o.hotkey = ''; return o; });
    e.codeId = code.id; e.code = code.name; e.id = i + 1; e.team = side(x);
    if (e.outcome) { const so = (src.outcomes || []).find(o => o.id === e.outcomeId), o = find(cfg.outcomes, e.outcome, () => Object.assign({ type: 'neu', say: togNorm(e.outcome), hotkey: '' }, so, { id: uid(), name: e.outcome, hotkey: '' })); e.outcomeId = o.id; }
    if (e.playerId) { const k = e.team + '|' + (e.num ?? '') + '|' + (e.name || e.pos || '') + (e.team === 'Away' ? '|' + x.team : ''); if (!players.has(k)) { const p = Object.assign({ say: '', hotkey: '' }, (src.players || []).find(p => p.id === e.playerId), { id: uid(), team: e.team, num: e.num, name: e.name, pos: e.pos, hotkey: '' }); players.set(k, p.id); cfg.players.push(p); } e.playerId = players.get(k); }
    e.labels = Object.assign({}, e.labels, { Match: x.m.title }); Object.entries(e.labels).forEach(([g, l]) => { const G = find(cfg.labelGroups, g, () => ({ id: 'g' + uid().slice(0, 6), name: g, labels: [] })); find(G.labels, l, () => ({ id: 'l' + uid().slice(0, 6), name: l, say: togNorm(l), hotkey: '' })); });
    const ck = togClock(x.m.p.match, x.e.t); if (ck) e.note = [e.note, 'Match time ' + ck].filter(Boolean).join(' · ');
    e.t = sh(e.t); e.start = sh(e.start); e.end = sh(e.end); if (e.drawings) e.drawings = e.drawings.filter(d => d.t >= x.start && d.t <= x.end).map(d => Object.assign(d, { t: sh(d.t) })); return e;
  });
  delete cfg.cw;   // the code window is laid out anew from these codes
  const home = cfg.general.homeName, away = cfg.general.awayName, m = EMPTY_MATCH(); m.info.opponent = away; m.info.notes = TOG.matches.filter(q => L.some(x => x.m === q)).map(q => q.title + (q.date ? ' ' + q.date : '')).join('; ');
  return { app: 'VoiceTag', product: 'TACTIQ ANALYST', version: 4, appVersion: APP_VERSION, savedAt: new Date().toISOString(), project: { info: Object.assign(EMPTY_PROJECT().info, { name: togName(), home, away, homeColor: cfg.general.homeColor, awayColor: cfg.general.awayColor, matchType: 'Other', notes: 'Made from: ' + m.info.notes, together: true }) },
    video: { path: r.path, name: r.path.split(/[\\/]/).pop(), size: 0 }, match: m, config: cfg, events: evs, nextId: evs.length + 1, curTeam: 'Home', open: {}, tracking: null, clips: [] };
}
async function togExcel() {
  const M = TOG.matches, T = togTotals().filter(o => !TOG.codes.size || TOG.codes.has(o.k)), L = togChosen(), g = [...new Set(L.flatMap(r => Object.keys(r.e.labels || {})))], r1 = v => Math.round(v * 10) / 10;
  if (!L.length) { toast('No clips ticked', 'bad'); return; }
  const sheets = [{ name: 'Totals', rows: [['Tag', ...M.map(m => m.title + (m.date ? ' ' + m.date : '')), 'Total', 'Average per match', 'Successful', 'Unsuccessful', 'Success %', 'Clip time (s)'], ...T.map(o => [o.name, ...M.map(m => o.by[m.path] || 0), o.n, r1(o.n / M.length), o.pos || '', o.neg || '', o.pos + o.neg ? r1(o.pos / (o.pos + o.neg) * 100) : '', r1(o.sec)])], widths: [24, ...M.map(() => 26), 9, 17, 12, 13, 11, 13] },
    { name: 'All tags', rows: [['Match', 'Date', 'Match time', 'Video time', 'Tag', 'Team', 'Number', 'Player', 'Position', 'Outcome', 'Clip start (s)', 'Clip end (s)', 'Duration (s)', ...g, 'Note'], ...L.map(r => [r.m.title, r.m.date, togClock(r.m.p.match, r.e.t), fmtTime(r.e.t), r.code, r.team, numOrBlank(r.e.num), r.e.name || '', r.e.pos || '', r.e.outcome || '', r.start, r.end, r1(r.end - r.start), ...g.map(k => (r.e.labels || {})[k] || ''), r.e.note || ''])], widths: [28, 12, 11, 11, 20, 18, 9, 20, 18, 14, 13, 12, 12, ...g.map(() => 16), 30] }];
  const p = await api.saveFile({ defaultName: inProj('reports', togName() + '.xlsx'), filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }], data: buildXlsx(sheets), encoding: 'binary' }); if (p) toast('Excel file saved', 'ok');
}

/* ---------------------------------------------------------------- clicks and keys */
togEl.addEventListener('click', e => {
  if (e.target.id === 'togX') { togClose(); return; }
  const b = e.target.closest('[data-mm]');
  if (b) { const a = b.dataset.mm; b.blur(); if (a === 'play') togPlay(); else if (a === 'prev') togStep(-1); else if (a === 'next') togStep(1); else if (a === 'video') togSaveVideo(); else if (a === 'project') togMakeProject(); else if (a === 'excel') togExcel(); else if (a === 'cancel') api.cancelExport(); else if (a === 'loop') { TOG.loop = !TOG.loop; b.classList.toggle('on', TOG.loop); }
    else if (a === 'reset') { TOG.team = TOG.player = TOG.label = TOG.only = ''; TOG.codes.clear(); togPick(); } else if (a === 'goto') { const r = TOG.list[TOG.idx]; if (!r) { toast('Click a clip first', 'info'); return; } if (TOG.job) return; togClose(); openProjectFromSeason(r.m.path, r.e.id); } return; }
  const tr = e.target.closest('#togTab tr[data-code]');
  if (tr) { const k = tr.dataset.code, td = e.target.closest('td[data-m]'); if (td) { const same = TOG.only === td.dataset.m && TOG.codes.size === 1 && TOG.codes.has(k); TOG.codes.clear(); TOG.codes.add(k); TOG.only = same ? '' : td.dataset.m; } else { if (TOG.only) { TOG.only = ''; TOG.codes.clear(); TOG.codes.add(k); } else if (TOG.codes.has(k)) TOG.codes.delete(k); else TOG.codes.add(k); } togPick(); return; }
  const row = e.target.closest('.mmr'); if (row && e.target.type !== 'checkbox') togGo(Number(row.dataset.i));
});
function togPick() { TOG.run++; TOG.wait = false; TOG.v.pause(); TOG.idx = -1; togMsg(''); $('#togCap').textContent = ''; togRender(); }
togEl.addEventListener('change', e => {
  const t = e.target, row = t.closest('.mmr');
  if (row) { const r = TOG.list[Number(row.dataset.i)]; if (t.checked) TOG.off.delete(r.key); else TOG.off.add(r.key); togList(); return; }
  if (t.id === 'togAll') { TOG.list.forEach(r => t.checked ? TOG.off.delete(r.key) : TOG.off.add(r.key)); togList(); }
  else if (t.id === 'togTeam' || t.id === 'togPlayer' || t.id === 'togLabel') { TOG[t.id.slice(2).toLowerCase()] = t.value; togPick(); } else if (t.id === 'togRate') TOG.v.playbackRate = Number(t.value) || 1; if (t.blur) t.blur();
});
togEl.addEventListener('input', e => { const r = TOG.list[TOG.idx]; if (e.target.id === 'togSeek' && r && TOG.src) TOG.v.currentTime = r.start + (r.end - r.start) * Math.min(0.995, Number(e.target.value) / 1000); });
// the keys belong to this window while it is open (no tag is made in the match behind it)
document.addEventListener('keydown', e => {
  if (!TOG.on || Dlg.isOpen()) return; e.stopImmediatePropagation(); const tag = (e.target.tagName || '').toLowerCase(), r = TOG.list[TOG.idx];
  if (e.key === 'Escape') { e.preventDefault(); togClose(); return; } if (tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); togPlay(); } else if (/^n$/i.test(e.key) || e.key === 'ArrowDown') { e.preventDefault(); togStep(1); } else if (/^p$/i.test(e.key) || e.key === 'ArrowUp') { e.preventDefault(); togStep(-1); }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && r && TOG.src) { e.preventDefault(); TOG.v.currentTime = clamp(TOG.v.currentTime + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.04 : 1), r.start, Math.max(r.start, r.end - 0.1)); }
}, true);
if (api.onExportProgress) api.onExportProgress(p => { if (!TOG.job) return; $('#togBar').style.width = p.percent + '%'; $('#togPT').textContent = p.stage === 'joining' ? 'Joining…' : `Clip ${Math.min(p.index + 1, p.count)} of ${p.count} – ${p.percent}%`; });
