'use strict';
/* =====================================================================
   VoiceTag app: video, tagging, voice, code window, events, timeline
   ===================================================================== */
const HOOKS = { render: [], afterTag: [], tick: [], key: [] };

/* ---------------------------------------------------------------- ERROR LOG
   Errors in the window go to the log file (Help → Troubleshooting); at most 60 lines a minute. */
const AppLog = {
  n: 0, t0: Date.now(),
  send(level, msg) {
    if (Date.now() - this.t0 > 60000) { this.t0 = Date.now(); this.n = 0; }
    if (++this.n > 60) return;
    try { if (window.api && window.api.log) window.api.log(level, String(msg).slice(0, 3000)); } catch (e) { /* ignore */ }
  }
};
window.addEventListener('error', e => AppLog.send('error', `${e.message} @ ${String(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}${e.error && e.error.stack ? ' | ' + e.error.stack.split('\n').slice(1, 5).join(' | ') : ''}`));
window.addEventListener('unhandledrejection', e => AppLog.send('error', 'unhandled promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
{ const ce = console.error.bind(console); console.error = (...a) => { ce(...a); AppLog.send('error', a.map(x => x && x.stack ? x.stack : typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })() : String(x)).join(' ')); }; }

/* ---------------------------------------------------------------- STATE */
let events = [];
let nextId = 1;
let seq = 0;
let open = {};               // running phase codes: codeId -> {t, seq, player, outcome, labels, source, heard}
let target = { kind: null, id: null, seq: 0 };
let undoStack = [];
let voiceLog = [];
let sessionKey = 'vt_session_default';
let videoInfo = { path: '', name: '', size: 0, playPath: '' };
let lastNewId = null;
let lastPlayerId = '';
let curTeam = 'Home';           // team for new tags without a player (Home / Away / Neutral)
let videoMeta = null;           // resolution, fps, codecs of the open video
const frameDur = () => 1 / ((videoMeta && videoMeta.fps) || 25);

/* ---------------------------------------------------------------- DATA REVISION + MEMO
   Every change to tags, tracks or calibrations bumps Memo.rev; heavy results (possession, team shape, timelines …)
   are kept until the next change, so a full 90-minute match stays quick to work with. */
const Memo = {
  rev: 1, m: new Map(),
  get(key, fn) { const e = this.m.get(key); if (e && e.rev === this.rev) return e.v; const v = fn(); this.m.set(key, { rev: this.rev, v }); if (this.m.size > 300) this.m.clear(); return v; }
};
function dataChanged() { Memo.rev++; }

/* ---------------------------------------------------------------- TRACK JSON CACHE
   One JSON text per track, reused while the track is unchanged. Undo snapshots, crash copies and project saves
   of a match with AI tracking (1–2 million points) would otherwise copy ~100 MB every time. */
const TrackJson = {
  cache: new WeakMap(),
  fp(tk) {                                                    // cheap fingerprint of everything in a track
    const p = tk.points; let s = 0, u = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      s += q.t + (q.x || 0) * 7.13 + (q.y || 0) * 13.7 + (q.conf || 0) * 0.0191;
      u += (q.vis === 'v' ? 1 : q.vis === 'o' ? 3 : q.vis === 'out' ? 5 : 7) * (i % 13 + 1) + (q.src === 'ai' ? 0.5 : 0.25) + (q.orig ? 11 : 0);
    }
    const meta = {}; for (const k in tk) if (k !== 'points') meta[k] = tk[k];
    return JSON.stringify(meta) + '|' + p.length + '|' + s + '|' + u;
  },
  json(tk) {
    const fp = this.fp(tk), c = this.cache.get(tk);
    if (c && c.fp === fp) return c.json;
    const json = JSON.stringify(tk); this.cache.set(tk, { fp, json }); return json;
  },
  sig() { return typeof TR === 'undefined' ? '' : TR.tracks.map(tk => { this.json(tk); return this.cache.get(tk).fp; }).join('\n'); },
  all() { return typeof TR === 'undefined' ? '[]' : '[' + TR.tracks.map(tk => this.json(tk)).join(',') + ']'; },
  parse(json) { const tk = JSON.parse(json); this.cache.set(tk, { fp: this.fp(tk), json }); return tk; }
};
const CamJson = { arr: null, n: -1, json: '[]', get() { const c = typeof TR !== 'undefined' ? TR.camera || [] : []; const n = c.reduce((a, s) => a + s.pts.length, 0) + c.length * 1e6; if (c !== this.arr || n !== this.n) { this.arr = c; this.n = n; this.json = JSON.stringify(c); } return this.json; } };

/* ---------------------------------------------------------------- UNDO / REDO (session snapshots; unchanged tracks are shared) */
const History = {
  past: [], future: [], max: 60, hold: 0,
  snap() {
    const T = typeof TR !== 'undefined';
    return { light: JSON.stringify({ events, nextId, match, open, curTeam, cals: T ? TR.cals : [], trlog: T ? TR.log || [] : [], shots: T ? TR.shots || [] : [], cuts: T ? TR.cuts || [] : [], anns: T ? TR.anns || [] : [], clips: typeof clips !== 'undefined' ? clips : [] }),
      tracks: T ? TR.tracks.map(tk => TrackJson.json(tk)) : [], camera: CamJson.get() };
  },
  // 4.3: hold > 0 – one undo step for several changes (a code window button with its links)
  checkpoint() { if (this.hold > 0) { markDirty(); return; } this.past.push(this.snap()); if (this.past.length > this.max) this.past.shift(); this.future = []; markDirty(); },
  restore(sn) {
    const o = JSON.parse(sn.light);
    events = o.events; nextId = o.nextId; match = o.match; open = o.open || {}; curTeam = o.curTeam || curTeam;
    if (typeof TR !== 'undefined') {
      // tracks whose text is unchanged keep their current object (no re-parsing of a million points)
      const cur = new Map(); TR.tracks.forEach(tk => cur.set(TrackJson.json(tk), tk));
      TR.tracks = sn.tracks.map(j => cur.get(j) || TrackJson.parse(j));
      TR.cals = o.cals || []; TR.log = o.trlog || []; TR.shots = o.shots || TR.shots || []; TR.cuts = o.cuts || TR.cuts || []; TR.anns = o.anns || [];
      if (sn.camera !== CamJson.get()) TR.camera = JSON.parse(sn.camera);
    }
    if (typeof clips !== 'undefined') clips = o.clips || [];
    locAsk = null; markDirty(); renderAll(); autosave();
  },
  undo() { if (!this.past.length) { toast('Nothing to undo', 'info'); return; } this.future.push(this.snap()); this.restore(this.past.pop()); toast('↶ Undo', 'info', 900); },
  redo() { if (!this.future.length) { toast('Nothing to redo', 'info'); return; } this.past.push(this.snap()); this.restore(this.future.pop()); toast('↷ Redo', 'info', 900); },
  clear() { this.past = []; this.future = []; dataChanged(); }
};
const checkpoint = () => History.checkpoint();
// dirty: something is not in the project file yet; dirtyRev counts the changes, so a change made while the file is being
// written is not taken for saved (5.0)
let dirty = false, dirtyRev = 0;
function markDirty() { dirtyRev++; dataChanged(); if (dirty) return; dirty = true; if (typeof updateProjectTitle === 'function' && typeof project !== 'undefined') updateProjectTitle(); }
// 5.0: counts the sessions (another video, another project): a long job – AI, shot scan, following a player – that was
// started in one of them never writes into the next one
let workNo = 0;
let locAsk = null;            // {id, stage:'start'|'end'} while waiting for a pitch click
function EMPTY_MATCH() { return { info: { date: '', opponent: '', competition: '', venue: 'Home', notes: '' }, kickoffs: {}, ends: {}, squad: {}, subs: [] }; }
let match = EMPTY_MATCH();
const live = { on: false, running: false, base: 0, startedAt: 0 };

/* ---------------------------------------------------------------- TIME */
const video = $('#video');
// 5.0: play() answers with a promise that is turned down when the video is paused at once (⏸ right after ▶, a jump) –
// nothing went wrong, so it must not end up in the error log
if (typeof video.play === 'function') { const play0 = video.play.bind(video); video.play = () => { const p = play0(); if (p && p.catch) p.catch(e => { if (e && e.name !== 'AbortError') console.warn('play:', e.message); }); return p; }; }
const hasVideo = () => !!video.getAttribute('src');
// 4.4: while a live capture records, the clock is the recording time (livecap.js)
const capOn = () => typeof CAP !== 'undefined' && CAP.on;
const capActive = () => typeof CAP !== 'undefined' && (CAP.on || CAP.finishing);
function liveTime() { if (capOn()) return capTime(); return live.base + (live.running ? (performance.now() - live.startedAt) / 1000 : 0); }
function curT() { return live.on && !hasVideo() ? liveTime() : (video.currentTime || 0); }
function videoSnap() {
  if (live.on && !hasVideo()) return { t: liveTime(), playing: live.running, rate: 1 };
  return { t: video.currentTime || 0, playing: !!(hasVideo() && !video.paused), rate: video.playbackRate || 1 };
}
const PERIODS = ['1', '2', 'ET1', 'ET2'];
const PERIOD_BASE = { '1': 0, '2': 45, ET1: 90, ET2: 105 };
const PERIOD_LEN = { '1': 45, '2': 45, ET1: 15, ET2: 15 };
const PERIOD_NAME = { '1': '1st', '2': '2nd', ET1: 'ET1', ET2: 'ET2' };
function periodOf(t) {
  let best = null;
  PERIODS.forEach(p => { const k = match.kickoffs[p]; if (k != null && k <= t + 0.001 && (best === null || k >= match.kickoffs[best])) best = p; });
  return best;
}
function evPeriod(ev) { return periodOf(ev.t) || ev.period || ''; }
// "23:14" or "45+02:10"
function matchClock(t) {
  const p = periodOf(t);
  if (!p) return '';
  // 5.0: the clock stops at the marked end of the period (at half-time it ran on to 45+15:00)
  const e = (match.ends || {})[p], t1 = e != null && e > match.kickoffs[p] ? Math.min(t, e) : t;
  const el = t1 - match.kickoffs[p], nominal = PERIOD_LEN[p] * 60, base = PERIOD_BASE[p] * 60;
  if (el <= nominal) return fmtTime(base + el);
  return fmtTime(base + nominal).replace(/:00$/, '') + '+' + fmtTime(el - nominal);
}
function matchMinute(t) {
  const p = periodOf(t);
  if (!p) return '';
  const el = t - match.kickoffs[p];
  const m = Math.floor(el / 60) + 1;
  return m > PERIOD_LEN[p] ? (PERIOD_BASE[p] + PERIOD_LEN[p]) + '+' + (m - PERIOD_LEN[p]) : String(PERIOD_BASE[p] + m);
}
function updateLiveClockUI() {
  const el = $('#liveClock');
  const show = live.on && !hasVideo() && !capActive();
  el.classList.toggle('hidden', !show);
  if (show) el.innerHTML = `${fmtTime(liveTime())}<small>${live.running ? 'LIVE – clock running (Space = pause)' : 'Clock paused – press Space or ▶ to start'}</small>`;
  $('#btnLive').classList.toggle('on', live.on);
}

/* ---------------------------------------------------------------- VIDEO LOADING */
let checkingVideo = false;
function canPlayCurrent(timeoutMs = 12000) {
  return new Promise(resolve => {
    let done = false;
    const finish = ok => { if (done) return; done = true; clearTimeout(tm); video.removeEventListener('loadedmetadata', onMeta); video.removeEventListener('error', onErr); resolve(ok); };
    const onMeta = () => finish(video.videoWidth > 0);
    const onErr = () => finish(false);
    const tm = setTimeout(() => finish(video.readyState >= 1 && video.videoWidth > 0), timeoutMs);
    if (video.readyState >= 1) return finish(video.videoWidth > 0);
    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('error', onErr);
  });
}
async function loadVideo(info, keepTags) {
  if (!info) return;
  if (!api.isDesktop || !info.path) { setVideo(info, '', keepTags); return; }
  const cached = await api.cachedConversion(info.path);
  if (cached) { setVideo(info, cached, keepTags); return; }
  checkingVideo = true;
  setVideo(info, '', keepTags);
  const ok = await canPlayCurrent();
  checkingVideo = false;
  if (ok) return;
  video.removeAttribute('src'); video.load();
  $('#convBox').classList.remove('hidden');
  $('#convBar').style.width = '0%';
  $('#convText').textContent = 'Starting…';
  const r = await api.convertVideo(info.path);
  $('#convBox').classList.add('hidden');
  if (r.ok) {
    video.src = api.mediaUrl(r.path);
    videoInfo.playPath = r.path;
    $('#drop').classList.add('hidden');
    toast('Video ready' + (r.remuxed ? ' (quick re-wrap, no quality loss)' : ' (converted to MP4)'), 'ok', 3000);
  } else {
    $('#drop').classList.remove('hidden');   // nothing plays: another file can be chosen at once
    if (r.error === 'cancelled') toast('Conversion cancelled', 'info');
    else alert('This video could not be opened:\n\n' + r.error);
  }
}
api.onConvertProgress(p => {
  $('#convBar').style.width = (p.percent || 0) + '%';
  $('#convText').textContent = p.duration ? `${p.percent}%  –  ${fmtTime(p.seconds || 0)} of ${fmtTime(p.duration)} converted` : 'Converting…';
});
$('#convCancel').onclick = () => api.cancelConvert();

async function setVideo(info, playPath, keepTags) {
  if (!info) return;
  autosaveNow();
  video.src = info.url || api.mediaUrl(playPath || info.path);
  videoInfo = { path: info.path || '', name: info.name, size: info.size, playPath: playPath || '' };
  videoMeta = null;
  if (api.probeVideo && info.path) api.probeVideo(info.path).then(m => { videoMeta = m; if (m && m.warning) toast('⚠ ' + m.warning, 'bad', 6000); updateTime(); }).catch(() => {});
  document.title = info.name + ' – ' + APP_NAME;
  $('#drop').classList.add('hidden');
  if (keepTags) { renderAll(); return; }   // live session or project: keep the tags already loaded
  workNo++;
  sessionKey = 'vt_session_' + (info.path || info.name) + '_' + info.size;
  events = []; undoStack = []; nextId = 1; open = {}; target = { kind: null, id: null, seq: 0 }; match = EMPTY_MATCH(); History.clear();
  if (typeof TR !== 'undefined') { TR.tracks = []; TR.cals = []; TR.log = []; TR.camera = []; TR.shots = []; TR.cuts = []; TR.anns = []; }
  if (typeof clips !== 'undefined') clips = [];
  try {
    const saved = JSON.parse(localStorage.getItem(sessionKey) || 'null');
    if (saved && saved.events && saved.events.length &&
        confirm('Found ' + saved.events.length + ' saved tags for "' + info.name + '".\n\nOK = restore them\nCancel = start a fresh session')) {
      events = saved.events; nextId = saved.nextId || (Math.max(0, ...events.map(e => e.id)) + 1);
      if (saved.match) match = Object.assign(EMPTY_MATCH(), saved.match);
      await sessionExtra(saved, sessionKey);
      if (typeof TR !== 'undefined' && (saved.tracks || saved.cals)) { TR.tracks = saved.tracks || []; TR.cals = saved.cals || []; TR.log = saved.trlog || []; TR.camera = saved.camera || []; TR.shots = saved.shots || []; TR.cuts = saved.cuts || []; TR.anns = saved.anns || []; }
      if (saved.clips && typeof clips !== 'undefined') clips = saved.clips;
    }
  } catch (e) { /* ignore */ }
  renderAll();
  toast('Loaded ' + info.name, 'info');
}
async function openVideo() {
  if (capActive()) { capBusy('open another video'); return; }
  const r = await api.openVideo();
  if (r) await videoChosen(r);
}
// 5.0: a video was chosen (📂 or dropped on the player). With a project open it is asked what the video is: before,
// the tags were cleared while the project stayed open, and the next save wrote the empty session into its file
async function videoChosen(r) {
  if (project.file) {
    if (!videoInfo.path) { await loadVideo(r, true); markDirty(); renderAll(); return; }   // the project's first video
    const how = await askVideoUse(r);
    if (!how) return;
    if (how === 'keep') { await loadVideo(r, true); markDirty(); renderAll(); toast('This is the video of the project now – the tags stayed', 'ok', 3500); return; }
    if (how === 'new') { await openProjectForm('new', { video: r }); return; }
    if (aiStays('open the other match') || !(await leaveProject())) return;
    await loadVideo(r, false); return;
  }
  const keep = live.on && events.length && confirm('Keep the ' + events.length + ' live tags with this video?\n(Then use 📋 Match → Sync to line them up.)');
  if (!keep && hasVideo() && aiStays('open the other video')) return;
  if (keep) { live.on = false; live.running = false; updateLiveClockUI(); }
  await loadVideo(r, keep);
}
async function askVideoUse(r) {
  let pick = null; const n = events.length;
  await Dlg.open('📂 Open a video', `<p>The project <b>${esc(project.info.name)}</b> is open${n ? ` with <b>${n}</b> tag${n === 1 ? '' : 's'}` : ''}. What is <b>${esc(r.name)}</b>?</p>
    <div class="lcmode">
      <button class="bigbtn" data-vu="keep"><b>🔁 The same match</b><span>It becomes the video of this project. Every tag, track and clip stays at its time – for a better copy or a file that was moved.</span></button>
      <button class="bigbtn" data-vu="new"><b>✚ Another match – new project</b><span>This project is saved and closed, then a new one is made for this video.</span></button>
      <button class="bigbtn" data-vu="quick"><b>⚡ Another match – quick session</b><span>This project is saved and closed; the video opens without a project.</span></button>
    </div>`, [{ label: 'Cancel' }], { focus: false, onOpen: b => b.querySelectorAll('[data-vu]').forEach(x => { x.onclick = () => { pick = x.dataset.vu; $('#dlgX').click(); }; }) });
  return pick;
}
$('#btnLoad').onclick = openVideo;
const wrapEl = $('#videoWrap');
wrapEl.addEventListener('dragover', e => { e.preventDefault(); $('#drop').classList.add('over'); });
wrapEl.addEventListener('dragleave', () => $('#drop').classList.remove('over'));
wrapEl.addEventListener('drop', async e => {
  e.preventDefault(); $('#drop').classList.remove('over');
  if (capActive()) { capBusy('open another video'); return; }
  const f = [...e.dataTransfer.files][0];
  if (!f) return;
  if (api.isDesktop) { const r = await api.registerMedia(api.pathForFile(f)); if (r) await videoChosen(r); }
  else setVideo({ path: '', name: f.name, size: f.size, url: URL.createObjectURL(f) });
});
video.addEventListener('error', () => { if (!checkingVideo && hasVideo()) toast('This video could not be played.', 'bad', 5000); });

function togglePlay() {
  if (typeof CARD !== 'undefined' && CARD.done) { cardStop(); return; }   // 5.0: on with the clip at once, without the rest of its title card
  if (capOn()) { capSpace(); return; }
  if (live.on && !hasVideo()) {
    if (live.running) { live.base = liveTime(); live.running = false; } else { live.startedAt = performance.now(); live.running = true; }
    updateLiveClockUI(); return;
  }
  if (!hasVideo()) return;
  video.paused ? video.play() : video.pause();
}
function seek(d) {
  if (capOn()) { capSeek(d); return; }
  if (live.on && !hasVideo()) { live.base = Math.max(0, liveTime() + d); live.startedAt = performance.now(); updateLiveClockUI(); return; }
  if (!hasVideo()) return;
  video.currentTime = clamp(video.currentTime + d, 0, video.duration || 1e9);
}
$('#btnPlay').onclick = togglePlay;
$('#btnBack5').onclick = () => seek(-5);
$('#btnFwd5').onclick = () => seek(5);
video.addEventListener('click', togglePlay);
$('#selSpeed').onchange = e => { video.playbackRate = Number(e.target.value); };
video.addEventListener('ratechange', () => { $('#selSpeed').value = String(video.playbackRate); });
video.addEventListener('play', () => $('#btnPlay').textContent = '⏸ Pause');
video.addEventListener('pause', () => $('#btnPlay').textContent = '▶ Play');
video.addEventListener('loadedmetadata', () => { renderTimeline(); });
// 4.4: 🔴 Live → record a camera / stream while tagging (livecap.js), or the clock only
$('#btnLive').onclick = () => { if (capActive()) { if (typeof capPanelFocus === 'function') capPanelFocus(); return; } if (live.on) liveClockToggle(false); else liveMenu(); };
function liveClockToggle(on) {
  if (on && hasVideo()) { alert('The clock-only live mode is for tagging without a video (e.g. from the touchline).\nClose the video first, or just tag the video normally.'); return; }
  if (on === live.on) return;
  live.on = !live.on;
  if (live.on) { live.base = live.base || 0; live.running = false; $('#drop').classList.add('hidden'); toast('Live mode: press Space / ▶ to start the clock', 'info', 3500); }
  else { live.running = false; if (!hasVideo()) $('#drop').classList.remove('hidden'); }
  updateLiveClockUI(); renderAll();
};

/* ---------------------------------------------------------------- MATCH CLOCK BUTTONS */
$('#btnKickoff').onclick = async () => {
  let p = $('#selPeriod').value; const t = curT(), was = match.kickoffs[p];
  // 5.0: the 1st half's kick-off is not moved by accident at the start of the 2nd half (the period was not switched)
  if (was != null && Math.abs(t - was) > 90) {
    const next = PERIODS[PERIODS.indexOf(p) + 1], free = next && match.kickoffs[next] == null;
    const r = await Dlg.open('⏱ Kick-off', `<p>The ${esc(PERIOD_NAME[p])} half already has its kick-off at <b>${fmtTime(Math.max(0, was))}</b>. What is the kick-off at <b>${fmtTime(t)}</b>?</p>`,
      [{ label: 'Cancel' }, { label: `Move the ${PERIOD_NAME[p]} half’s kick-off here`, value: 'move', primary: !free }, ...(free ? [{ label: `Kick-off of the ${PERIOD_NAME[next]} half`, value: 'next', primary: true }] : [])]);
    if (r !== 'move' && r !== 'next') return;
    if (r === 'next') { p = next; $('#selPeriod').value = next; }
  }
  checkpoint();
  match.kickoffs[p] = Math.round(t * 100) / 100;
  toast(`Kick-off ${PERIOD_NAME[p]} half marked at ${fmtTime(t)}`, 'info');
  autosave(); renderAll();
};
$('#btnEndPeriod').onclick = () => {
  const p = $('#selPeriod').value, t = curT();
  if (match.kickoffs[p] == null) { alert('Mark the kick-off of this period first.'); return; }
  checkpoint();
  match.ends[p] = Math.round(t * 100) / 100;
  toast(`End of ${PERIOD_NAME[p]} marked (${matchClock(t)})`, 'info');
  const next = PERIODS[PERIODS.indexOf(p) + 1];
  if (next && p !== '2') $('#selPeriod').value = next;
  if (p === '1') $('#selPeriod').value = '2';
  autosave(); renderAll();
};

/* ---------------------------------------------------------------- TOAST / BEEP */
let toastTimer = null;
function toast(msg, kind = 'ok', ms = 2200) {
  if (kind === 'bad') AppLog.send('warn', 'message shown: ' + msg);
  const el = $('#toast');
  el.textContent = msg; el.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.className = '', ms);
}
let actx = null;
function beep(ok) {
  if (!config.general.beep) return;
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = ok ? 880 : 220; g.gain.value = 0.05;
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.08);
  } catch (e) { /* ignore */ }
}

/* ---------------------------------------------------------------- TAGGING CORE */
const outcomeSuccess = o => !o ? null : o.type === 'pos' ? 1 : o.type === 'neg' ? 0 : null;
function timeFromSnap(snap, offset) {
  let t = snap.t;
  if (snap.playing) t -= (Number(offset) || 0) * snap.rate;
  return Math.max(0, Math.round(t * 100) / 100);
}
function setPlayer(ev, p) {
  if (!p) return;
  Object.assign(ev, { playerId: p.id, team: p.team || 'Home', num: p.num, name: p.name || '', pos: p.pos || '' });
  lastPlayerId = p.id;
}
function clearPlayer(ev) { Object.assign(ev, { playerId: '', num: '', name: '', pos: '' }); }
function setOutcome(ev, o) { ev.outcomeId = o ? o.id : ''; ev.outcome = o ? o.name : ''; ev.success = outcomeSuccess(o); }
function setLabel(ev, group, label) { ev.labels = ev.labels || {}; ev.labels[group.name] = label.name; }
function resolvePlayer(p) { return p === SAME_PLAYER ? (VOC.playersById[lastPlayerId] || null) : p; }
function makeInstance(code, t, start, end, opts) {
  if (!opts.noCheckpoint) checkpoint();
  const ev = {
    id: nextId++, codeId: code.id, code: code.name, type: code.type,
    t, start: Math.max(0, Math.round(start * 100) / 100), end: Math.round(end * 100) / 100,
    period: periodOf(t) || $('#selPeriod').value,
    playerId: '', team: opts.team || curTeam, num: '', name: '', pos: '',
    outcomeId: '', outcome: '', success: null, labels: {}, note: '',
    source: opts.source || 'button', heard: opts.heard || ''
  };
  setPlayer(ev, resolvePlayer(opts.player));
  setOutcome(ev, opts.outcome || (code.def ? VOC.outcomesById[code.def] : null));
  (opts.labels || []).forEach(l => setLabel(ev, l.group, l.label));
  events.push(ev);
  seq++; target = { kind: 'event', id: ev.id, seq };
  lastNewId = ev.id;
  undoStack.push({ type: 'add', id: ev.id });
  if (config.general.askLocation && ev.type !== 'duration') locAsk = { id: ev.id, stage: 'start' };
  HOOKS.afterTag.forEach(f => f(ev));
  return ev;
}
function tagInstant(code, t, opts = {}) {
  const ev = makeInstance(code, t, t - (Number(code.lead) || 0), t + (Number(code.lag) || 0), opts);
  renderAll(); autosave(); flashCode(code.id);
  return ev;
}
function toggleDuration(code, t, opts = {}, mode = 'toggle') {
  const running = open[code.id];
  if (running && mode !== 'start') {
    checkpoint();                       // before the phase is closed, so Undo puts it back to "running"
    delete open[code.id];
    const start = Math.min(running.t, t), end = Math.max(running.t, t);
    const ev = makeInstance(code, start, start - (Number(code.lead) || 0), end + (Number(code.lag) || 0), {
      noCheckpoint: true, source: running.source, heard: running.heard, team: running.team,
      player: opts.player || running.player, outcome: opts.outcome || running.outcome,
      labels: (running.labels || []).concat(opts.labels || [])
    });
    undoStack = undoStack.filter(u => !(u.type === 'open' && u.codeId === code.id));
    renderAll(); autosave();
    return { ev, action: 'stopped' };
  }
  if (!running && mode === 'stop') return { action: 'not-running' };
  if (running && mode === 'start') return { action: 'already' };
  checkpoint();
  seq++;
  open[code.id] = { t, seq, team: opts.team || curTeam, player: resolvePlayer(opts.player) || null, outcome: opts.outcome || null, labels: opts.labels || [], source: opts.source || 'button', heard: opts.heard || '' };
  target = { kind: 'open', id: code.id, seq };
  undoStack.push({ type: 'open', codeId: code.id });
  renderAll(); autosave();   // 5.0: a running phase is in the crash copy too
  return { action: 'started' };
}
function pressCode(code, source = 'button') {
  const t = timeFromSnap(videoSnap(), config.general.hotkeyOffset);
  if (code.type === 'duration') {
    const r = toggleDuration(code, t, { source });
    toast((r.action === 'started' ? '⏺ ' : '⏹ ') + code.name + (r.action === 'started' ? ' started' : ' – ' + fmtDur(r.ev.end - r.ev.start)), 'info', 1500);
  } else {
    const ev = tagInstant(code, t, { source });
    toast('✓ ' + eventText(ev), 'ok', 1400);
  }
  beep(true);
}
function currentTarget() {
  if (target.kind === 'open' && open[target.id]) return { kind: 'open', ref: open[target.id], code: VOC.codesById[target.id] };
  if (target.kind === 'event') { const ev = events.find(e => e.id === target.id); if (ev) return { kind: 'event', ref: ev }; }
  return null;
}
function selectEvent(id) { seq++; target = { kind: 'event', id, seq }; }
function applyLabel(item, quiet) {
  const tg = currentTarget();
  if (!tg) { toast('Tag a code first – labels are added to the latest tag', 'bad'); return false; }
  checkpoint();
  if (tg.kind === 'open') {
    const o = tg.ref;
    if (item.kind === 'player') o.player = item.v;
    else if (item.kind === 'outcome') o.outcome = item.v;
    else { o.labels = (o.labels || []).filter(l => l.group.id !== item.v.group.id); o.labels.push(item.v); }
  } else {
    const ev = tg.ref;
    if (item.kind === 'player') setPlayer(ev, item.v);
    else if (item.kind === 'outcome') setOutcome(ev, item.v);
    else setLabel(ev, item.v.group, item.v.label);
    autosave();
  }
  renderAll();
  if (!quiet) toast('+ ' + labelItemText(item) + '  →  ' + targetText(), 'info', 1400);
  return true;
}
function labelItemText(item) { return item.kind === 'player' ? playerLabel(item.v) : item.kind === 'outcome' ? item.v.name : item.v.label.name; }
function eventText(ev) {
  const parts = [ev.code];
  if (ev.playerId) parts.unshift(playerLabel(ev));
  if (ev.outcome) parts.push(ev.outcome);
  const extra = Object.values(ev.labels || {});
  return parts.join(' – ') + (extra.length ? ' (' + extra.join(', ') + ')' : '');
}
function targetText() {
  const tg = currentTarget();
  if (!tg) return '—';
  if (tg.kind === 'open') return tg.code.name + ' (running)';
  return fmtTime(tg.ref.t) + ' ' + eventText(tg.ref);
}
function undo() { History.undo(); }
function redo() { History.redo(); }
function undoOld() {
  while (undoStack.length) {
    const u = undoStack.pop();
    if (u.type === 'open' && open[u.codeId]) { delete open[u.codeId]; renderAll(); toast('Cancelled running ' + (VOC.codesById[u.codeId] || {}).name, 'info'); return; }
    if (u.type === 'add') {
      const i = events.findIndex(e => e.id === u.id);
      if (i >= 0) { const [ev] = events.splice(i, 1); if (locAsk && locAsk.id === ev.id) locAsk = null; renderAll(); autosave(); toast('Removed: ' + eventText(ev), 'info'); return; }
    }
  }
  toast('Nothing to undo', 'info');
}
$('#btnUndo').onclick = undo;
$('#btnClear').onclick = () => {
  if (!events.length) return;
  if (confirm('Delete ALL ' + events.length + ' tags? (You can undo this with Ctrl+Z.)')) { checkpoint(); events = []; open = {}; locAsk = null; renderAll(); autosave(); }
};

/* ---------------------------------------------------------------- COMMANDS (voice + typed) */
function runControl(cmd) {
  if (cmd === 'undo') undo();
  else if ((cmd === 'pause' || cmd === 'play') && capOn()) capVoice(cmd);
  else if (cmd === 'pause') { if (hasVideo()) video.pause(); else if (live.running) togglePlay(); toast('Paused', 'info'); }
  else if (cmd === 'play') { if (hasVideo()) video.play(); else if (live.on && !live.running) togglePlay(); toast('Playing', 'info'); }
  else if (cmd === 'rewind') { seek(-5); toast('Back 5 s', 'info'); }
}
function handleParsed(parsed, snapFor, source) {
  const heard = parsed.text;
  if (typeof trackIdentityCommand === 'function' && trackIdentityCommand(heard)) { logVoice(heard, 'Track identity', 'ok'); return; }
  const ac = typeof annCommand === 'function' ? annCommand(heard, hasVideo() ? timeFromSnap(snapFor(0), source === 'voice' ? config.general.offset : 0) : null) : null;
  if (ac) { logVoice(heard, ac.msg, ac.ok ? 'ok' : 'bad'); toast(ac.ok ? '✓ ' + ac.msg : ac.msg, ac.ok ? 'ok' : 'bad', ac.ok ? 1800 : 3000); beep(ac.ok); return; }
  if (parsed.control) { logVoice(heard, 'Command: ' + parsed.control, 'ok'); runControl(parsed.control); return; }
  // a fragment with words the engine could not make out ("right [unk]") must not change an earlier tag
  if (parsed.labelsOnly && source === 'voice' && (/\[unk\]/.test(heard) || parsed.score < 0.8)) {
    logVoice(heard, 'Unclear – ignored (nothing changed)', 'warn'); beep(false); return;
  }
  if (parsed.labelsOnly) {
    const ok = parsed.labelsOnly.map(it => applyLabel(it, true)).every(Boolean);
    const txt = parsed.labelsOnly.map(labelItemText).join(', ');
    logVoice(heard, ok ? 'Added ' + txt + ' to ' + targetText() : 'No tag to add labels to', ok ? 'ok' : 'bad');
    if (ok) toast('+ ' + txt + '  →  ' + targetText(), 'info', 1800);
    beep(ok);
    return;
  }
  if (!parsed.cmds.length) {
    logVoice(heard, 'Not understood', 'bad');
    toast('Didn’t catch: “' + heard + '”', 'bad', 3000);
    beep(false);
    return;
  }
  const msgs = [];
  parsed.cmds.forEach(c => {
    const t = timeFromSnap(snapFor(c.tokStart), source === 'voice' ? config.general.offset : 0);
    if (!c.code) {   // a custom phrase without a code only adds player/outcome/labels to the latest tag
      const items = [];
      if (c.player) items.push({ kind: 'player', v: resolvePlayer(c.player) });
      if (c.outcome) items.push({ kind: 'outcome', v: c.outcome });
      c.labels.forEach(l => items.push({ kind: 'label', v: l }));
      const ok = items.filter(x => x.v).map(it => applyLabel(it, true)).every(Boolean);
      msgs.push(ok ? '+ ' + items.map(labelItemText).join(', ') : 'nothing to add to');
      return;
    }
    const opts = { player: c.player, outcome: c.outcome, labels: c.labels, source, heard };
    if (c.code.type === 'duration') {
      if (!c.outcomeSaid) opts.outcome = null;
      const r = toggleDuration(c.code, t, opts, c.mode);
      msgs.push(r.action === 'started' ? '⏺ ' + c.code.name + ' started' : r.action === 'stopped' ? '⏹ ' + c.code.name + ' ' + fmtDur(r.ev.end - r.ev.start)
        : r.action === 'already' ? c.code.name + ' already running' : c.code.name + ' was not running');
      if (r.action === 'started' && typeof cwAfterCode === 'function') cwAfterCode(c.code, t, msgs);
    } else {
      msgs.push(eventText(tagInstant(c.code, t, opts)));
      if (typeof cwAfterCode === 'function') cwAfterCode(c.code, t, msgs);
    }
  });
  if (parsed.trailingControl) msgs.push('then ' + parsed.trailingControl);
  const extra = parsed.leftover.length ? '  (ignored: “' + parsed.leftover.join(' ') + '”)' : '';
  logVoice(heard, msgs.join('  |  ') + extra, parsed.leftover.length ? 'warn' : 'ok');
  toast('✓ ' + msgs.join('  |  '), 'ok');
  beep(true);
  if (parsed.trailingControl) runControl(parsed.trailingControl);
}
function runTyped() {
  const txt = $('#cmdInput').value.trim();
  if (!txt) return;
  const snap = { t: curT(), playing: false, rate: 1 };
  handleParsed(parseUtterance(txt), () => snap, 'typed');
  $('#cmdInput').value = '';
}
$('#btnType').onclick = runTyped;
$('#cmdInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runTyped(); } if (e.key === 'Escape') e.target.blur(); });

/* ---------------------------------------------------------------- OFFLINE VOICE (Vosk) */
const Voice = {
  model: null, rec: null, ctx: null, stream: null, src: null, node: null,
  fed: 0, sr: 48000, snaps: [], on: false, busy: false, held: false,
  async start() {
    if (this.on || this.busy) return;
    if (!window.Vosk) { alert('The voice engine is missing from this build.'); return; }
    this.busy = true; setMicUI('loading');
    try {
      if (!this.model) {
        const info = await api.modelInfo();
        if (!info.available) throw new Error('The voice model was not found in this installation.');
        $('#micState').textContent = 'loading voice model… (first time can take ~20 s)';
        this.model = await Vosk.createModel(info.url);
      }
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      this.ctx = new AudioContext();
      this.sr = this.ctx.sampleRate;
      this.newRecognizer();
      this.src = this.ctx.createMediaStreamSource(this.stream);
      this.node = this.ctx.createScriptProcessor(4096, 1, 1);
      this.node.onaudioprocess = e => {
        if (!this.rec) return;
        if (config.general.ptt && !this.held) return;     // push-to-talk: only listen while the key is held
        this.snaps.push({ a: this.fed / this.sr, s: videoSnap() });
        if (this.snaps.length > 3000) this.snaps.splice(0, 1500);
        this.fed += e.inputBuffer.length;
        try { this.rec.acceptWaveform(e.inputBuffer); } catch (err) { /* ignore */ }
      };
      this.src.connect(this.node); this.node.connect(this.ctx.destination);
      this.on = true; setMicUI('on');
    } catch (err) {
      console.error(err);
      this.cleanup(); setMicUI('off');
      alert('Could not start voice tagging:\n\n' + (err && err.message ? err.message : err) +
        (err && err.name === 'NotAllowedError' ? '\n\nCheck Windows Settings → Privacy → Microphone → "Let desktop apps access your microphone".' : ''));
    } finally { this.busy = false; }
  },
  newRecognizer() {
    if (this.rec) { try { this.rec.remove(); } catch (e) { /* ignore */ } }
    this.fed = 0; this.snaps = [];
    const g = config.general.useGrammar ? JSON.stringify(grammarWords()) : undefined;
    this.rec = g ? new this.model.KaldiRecognizer(this.sr, g) : new this.model.KaldiRecognizer(this.sr);
    this.rec.setWords(true);
    this.rec.on('result', m => onVoiceResult(m.result));
    this.rec.on('partialresult', m => { const p = (m.result.partial || '').replace(/\[unk\]/g, '').trim(); if (p) setHeard(p, true); });
  },
  setHeld(v) {
    if (this.held === v) return;
    this.held = v;
    if (!v && this.rec) { try { this.rec.retrieveFinalResult(); } catch (e) { /* ignore */ } }
    setMicUI(this.on ? 'on' : 'off');
  },
  snapAt(sec) {
    let best = null;
    for (let k = this.snaps.length - 1; k >= 0; k--) if (this.snaps[k].a <= sec) { best = this.snaps[k]; break; }
    if (!best) return videoSnap();
    const s = best.s;
    return { t: s.t + (s.playing ? (sec - best.a) * s.rate : 0), playing: s.playing, rate: s.rate };
  },
  cleanup() {
    try { this.node && this.node.disconnect(); } catch (e) { /* ignore */ }
    try { this.src && this.src.disconnect(); } catch (e) { /* ignore */ }
    try { this.stream && this.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ }
    try { this.ctx && this.ctx.close(); } catch (e) { /* ignore */ }
    try { this.rec && this.rec.remove(); } catch (e) { /* ignore */ }
    this.node = this.src = this.stream = this.ctx = this.rec = null;
  },
  stop() { this.cleanup(); this.on = false; setMicUI('off'); },
  refreshVocabulary() { if (this.on && this.model) this.newRecognizer(); }
};
function onVoiceResult(result) {
  const text = (result.text || '').trim();
  const words = result.result || [];
  if (!text || !text.replace(/\[unk\]/g, '').trim()) return;
  const parsed = parseUtterance(text);
  setHeard(text.replace(/\[unk\]/g, '…'), false);
  handleParsed(parsed, idx => {
    const w = words[Math.min(idx, words.length - 1)];
    return w ? Voice.snapAt(w.start) : videoSnap();
  }, 'voice');
}
function setMicUI(state) {
  const b = $('#btnMic');
  const ptt = config.general.ptt;
  b.classList.toggle('on', state === 'on' && (!ptt || Voice.held));
  b.classList.toggle('loading', state === 'loading');
  b.innerHTML = state === 'on' ? (ptt ? (Voice.held ? '🔴 Listening…' : '🎤 Voice: hold ' + pttKeyName()) : '🔴 Voice: listening') + ' <kbd>F9</kbd>'
    : state === 'loading' ? '⏳ Voice: starting…' : '🎤 Voice: off <kbd>F9</kbd>';
  $('#micState').textContent = state === 'on' ? (ptt ? (Voice.held ? 'listening (push-to-talk)' : 'push-to-talk ready') : 'voice on (offline)') : state === 'loading' ? 'starting…' : 'voice off';
}
const PTT_KEYS = { ControlRight: 'Right Ctrl', ShiftRight: 'Right Shift', AltRight: 'Right Alt', Backquote: '` key', Insert: 'Insert', F2: 'F2', F4: 'F4', Pause: 'Pause' };
const pttKeyName = () => PTT_KEYS[config.general.pttKey] || config.general.pttKey;
function toggleMic() { Voice.on ? Voice.stop() : Voice.start(); }
$('#btnMic').onclick = toggleMic;
function setHeard(txt, interim) { const el = $('#heardText'); el.textContent = txt || '—'; el.className = interim ? 'interim' : ''; }
function logVoice(heard, result, kind) {
  voiceLog.unshift({ at: fmtTime(curT()), heard, result, kind });
  if (voiceLog.length > 300) voiceLog.pop();
  renderLog();
}
function renderLog() {
  $('#logList').innerHTML = voiceLog.length ? voiceLog.map(l =>
    `<div class="logrow"><span class="muted">${l.at}</span> &nbsp;<span class="h">“${esc(l.heard)}”</span><br><span class="${l.kind}">→ ${esc(l.result)}</span></div>`
  ).join('') : '<div class="muted empty">Nothing heard yet.</div>';
}
$('#btnClearLog').onclick = () => { voiceLog = []; renderLog(); };

/* ---------------------------------------------------------------- PITCH (shared drawing helpers) */
// Pitch is 105 x 68. Locations are stored as 0-100 (x: own goal → opponent goal, y: top → bottom).
const pitchLines = () => '<rect class="grass" x="0" y="0" width="105" height="68"/>' + pitchMarks();
function pitchMarks() {   // the lines alone: drawn once more over a heat map
  return `<g class="ln"><rect x="0.5" y="0.5" width="104" height="67"/><line x1="52.5" y1="0.5" x2="52.5" y2="67.5"/><circle cx="52.5" cy="34" r="9.15"/>
  <rect x="0.5" y="13.84" width="16.5" height="40.32"/><rect x="88" y="13.84" width="16.5" height="40.32"/>
  <rect x="0.5" y="24.84" width="5.5" height="18.32"/><rect x="99" y="24.84" width="5.5" height="18.32"/>
  <path d="M17 26.7 A9.15 9.15 0 0 1 17 41.3"/><path d="M88 26.7 A9.15 9.15 0 0 0 88 41.3"/>
  <line x1="35" y1="0.5" x2="35" y2="67.5" stroke-dasharray="1 1" opacity=".4"/><line x1="70" y1="0.5" x2="70" y2="67.5" stroke-dasharray="1 1" opacity=".4"/></g>
  <circle cx="52.5" cy="34" r=".5" fill="#fff"/><circle cx="11" cy="34" r=".4" fill="#fff"/><circle cx="94" cy="34" r=".4" fill="#fff"/>`;
}
const PX = x => (x / 100 * 105).toFixed(2), PY = y => (y / 100 * 68).toFixed(2);
function arrowDefs() {
  return `<defs>${['#3ea6ff', '#2ecc71', '#ff5a5f', '#f5b041', '#ffffff', '#cccccc'].map((c, i) => `<marker id="ah${i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('')}</defs>`;
}
const ARROW_IDX = { '#3ea6ff': 0, '#2ecc71': 1, '#ff5a5f': 2, '#f5b041': 3, '#ffffff': 4, '#cccccc': 5 };
function renderPitchInput() {
  const tg = currentTarget();
  const ev = tg && tg.kind === 'event' ? tg.ref : null;
  let marks = '';
  if (ev && ev.x != null) {
    marks += `<circle cx="${PX(ev.x)}" cy="${PY(ev.y)}" r="1.6" fill="#ffd23b" stroke="#000" stroke-width=".3"/>`;
    if (ev.x2 != null) marks += `<line x1="${PX(ev.x)}" y1="${PY(ev.y)}" x2="${PX(ev.x2)}" y2="${PY(ev.y2)}" stroke="#ffffff" stroke-width=".6" marker-end="url(#ah4)"/>`;
  }
  $('#pitchIn').innerHTML = `<svg class="pitchsvg" viewBox="0 0 105 68">${arrowDefs()}${pitchLines()}${marks}</svg>
    <div class="small muted" style="margin-top:2px">→ attacking direction of ${esc(config.general.homeName)}</div>`;
  const hint = $('#pitchHint');
  const waiting = locAsk && events.some(e => e.id === locAsk.id);
  hint.classList.toggle('ask', !!waiting);
  hint.textContent = waiting ? (locAsk.stage === 'end' ? '📍 Now click where it ended (or keep tagging to skip)' : '📍 Click where it happened (or keep tagging to skip)')
    : '📍 Click the pitch to set the location of the selected tag (Shift+click = end point)';
}
function autoZone(ev) {
  if (!config.general.autoZone || ev.x == null) return;
  const zone = config.labelGroups.find(g => g.id === 'zone'), side = config.labelGroups.find(g => g.id === 'side');
  const pick = (g, ids, v) => { if (!g) return; const l = g.labels.find(x => x.id === ids[v < 33.34 ? 0 : v < 66.67 ? 1 : 2]); if (l) setLabel(ev, g, l); };
  pick(zone, ['z1', 'z2', 'z3'], ev.x);
  pick(side, ['s1', 's2', 's3'], ev.y);
}
$('#pitchIn').addEventListener('click', e => {
  const svg = e.target.closest('svg'); if (!svg) return;
  const r = svg.getBoundingClientRect();
  const x = clamp((e.clientX - r.left) / r.width * 100, 0, 100), y = clamp((e.clientY - r.top) / r.height * 100, 0, 100);
  let ev = null, stage = e.shiftKey ? 'end' : 'start';
  if (locAsk && events.some(x => x.id === locAsk.id)) { ev = events.find(x => x.id === locAsk.id); stage = e.shiftKey ? 'end' : locAsk.stage; }
  else { const tg = currentTarget(); if (tg && tg.kind === 'event') ev = tg.ref; }
  if (!ev) { toast('Tag something first, then click its location', 'bad'); return; }
  checkpoint();
  const rx = Math.round(x * 10) / 10, ry = Math.round(y * 10) / 10;
  if (stage === 'end') { ev.x2 = rx; ev.y2 = ry; if (ev.x == null) { ev.x = rx; ev.y = ry; } locAsk = null; }
  else {
    ev.x = rx; ev.y = ry; autoZone(ev);
    const code = VOC.codesById[ev.codeId];
    locAsk = code && code.endLoc ? { id: ev.id, stage: 'end' } : null;
  }
  autosave(); renderAll();
});

/* ---------------------------------------------------------------- CODE WINDOW */
function renderCodeWindow() {
  // 4.3: a code window (codehost.js) draws the Code tab; the classic lists below only when it is chosen
  if (typeof cwRenderDocked === 'function' && cwRenderDocked()) { $('#targetInfo').textContent = targetText(); renderPitchInput(); return; }
  const tg = currentTarget();
  const cur = { player: '', outcome: '', labels: {} };
  if (tg && tg.kind === 'event') { cur.player = tg.ref.playerId; cur.outcome = tg.ref.outcomeId; cur.labels = tg.ref.labels || {}; }
  if (tg && tg.kind === 'open') {
    cur.player = tg.ref.player ? tg.ref.player.id : ''; cur.outcome = tg.ref.outcome ? tg.ref.outcome.id : '';
    (tg.ref.labels || []).forEach(l => cur.labels[l.group.name] = l.label.name);
  }
  const hk = k => k ? `<span class="hk">${esc(String(k).toUpperCase())}</span>` : '';
  const codeBtn = c => `<button class="cbtn ${open[c.id] ? 'running' : ''}" style="--c:${esc(c.color)}" data-code="${esc(c.id)}">${esc(c.name)}${hk(c.hotkey)}<span class="ty" data-timer="${esc(c.id)}">${c.type === 'duration' ? (open[c.id] ? '● ' + fmtDur(Math.max(0, curT() - open[c.id].t)) : '⏱ start / stop') : ''}</span></button>`;
  const teamBtn = t => `<button class="lbtn ${curTeam === t ? 'on' : ''}" data-team="${t}">${esc(teamName(t))}</button>`;
  let html = `<div class="cwsec"><h4>Team for new tags</h4><div class="lgrid">${TEAMS.map(teamBtn).join('')}<span class="muted small" style="align-self:center">&nbsp;(a player’s own team always wins)</span></div></div>`;
  const cats = [];
  config.codes.forEach(c => { const k = c.category || (c.type === 'duration' ? 'Phases' : 'Events'); if (!cats.includes(k)) cats.push(k); });
  cats.forEach(k => {
    const list = config.codes.filter(c => (c.category || (c.type === 'duration' ? 'Phases' : 'Events')) === k);
    html += `<div class="cwsec"><h4>${esc(k)}</h4><div class="cwgrid">${list.map(codeBtn).join('')}</div></div>`;
  });
  const lbtn = (kind, id, text, key, on) => `<button class="lbtn ${on ? 'on' : ''}" data-lkind="${kind}" data-lid="${esc(id)}">${esc(text)}${key ? `<span class="hk">${esc(String(key).toUpperCase())}</span>` : ''}</button>`;
  const onPitch = typeof playersOnPitch === 'function' ? playersOnPitch(curT()) : null;
  const home = config.players.filter(p => p.team !== 'Away' && match.squad[p.id] !== 'out'), away = config.players.filter(p => p.team === 'Away' && match.squad[p.id] !== 'out');
  const pbtn = p => lbtn('player', p.id, playerLabel(p) + (onPitch && onPitch.has(p.id) === false && match.squad[p.id] ? ' ·bench' : ''), p.hotkey, cur.player === p.id);
  html += `<div class="cwsec"><h4>Player – ${esc(config.general.homeName)}</h4><div class="lgrid">${home.map(pbtn).join('')}</div></div>`;
  if (away.length) html += `<div class="cwsec"><h4>Player – ${esc(config.general.awayName)}</h4><div class="lgrid">${away.map(pbtn).join('')}</div></div>`;
  html += `<div class="cwsec"><h4>Outcome</h4><div class="lgrid">${config.outcomes.map(o => lbtn('outcome', o.id, o.name, o.hotkey, cur.outcome === o.id)).join('')}</div></div>`;
  config.labelGroups.forEach(g => {
    html += `<div class="cwsec"><h4>${esc(g.name)}</h4><div class="lgrid">${g.labels.map(l => lbtn('label', g.id + '|' + l.id, l.name, l.hotkey, cur.labels[g.name] === l.name)).join('')}</div></div>`;
  });
  $('#codeWindow').innerHTML = html;
  if (typeof cwClassicBar === 'function') cwClassicBar();
  $('#targetInfo').textContent = targetText();
  renderPitchInput();
}
function renderCodeWindowTimers() {
  Object.keys(open).forEach(id => {
    const el = document.querySelector(`[data-timer="${CSS.escape(id)}"]`);
    if (el) el.textContent = '● ' + fmtDur(Math.max(0, curT() - open[id].t));
  });
}
function flashCode(id) {
  const b = document.querySelector(`.cbtn[data-code="${CSS.escape(id)}"]`);
  if (b) { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 250); }
}
function labelItemFromIds(kind, id) {
  if (kind === 'player') return VOC.playersById[id] ? { kind, v: VOC.playersById[id] } : null;
  if (kind === 'outcome') return VOC.outcomesById[id] ? { kind, v: VOC.outcomesById[id] } : null;
  const [gid, lid] = id.split('|');
  const g = config.labelGroups.find(x => x.id === gid), l = g && g.labels.find(x => x.id === lid);
  return l ? { kind: 'label', v: { group: g, label: l } } : null;
}
$('#codeWindow').addEventListener('click', e => {
  const cb = e.target.closest('[data-code]');
  if (cb) { const c = VOC.codesById[cb.dataset.code]; if (c) pressCode(c, 'button'); return; }
  const tb = e.target.closest('[data-team]');
  if (tb) {
    curTeam = tb.dataset.team;
    const tg = currentTarget();
    if (tg && tg.kind === 'open' && !tg.ref.player) tg.ref.team = curTeam;   // a running phase takes the team chosen while it runs
    toast('New tags: ' + teamName(curTeam) + ' (change an existing tag with ✎ in Events)', 'info', 1800);
    renderAll(); return;
  }
  const lb = e.target.closest('[data-lkind]');
  if (lb) { const it = labelItemFromIds(lb.dataset.lkind, lb.dataset.lid); if (it) applyLabel(it); }
});

/* ---------------------------------------------------------------- EVENTS TABLE */
const sortedEvents = () => events.slice().sort((a, b) => a.t - b.t || a.id - b.id);
function playerOptions(includeBlank) {
  return (includeBlank ? '<option value="">—</option>' : '') + config.players.map(p => `<option value="${p.id}">${esc((p.team === 'Away' ? '(opp) ' : '') + playerLabel(p))}</option>`).join('');
}
function renderFilters() {
  const keep = (sel, html) => { if (!sel) return; const v = sel.value; sel.innerHTML = html; sel.value = v; if (sel.value !== v) sel.value = ''; };
  const pOpts = playerOptions(false);
  keep($('#fCode'), '<option value="">All codes</option>' + config.codes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join(''));
  keep($('#fPlayer'), '<option value="">All players</option>' + pOpts);
  keep($('#plPlayer'), '<option value="">Any player</option>' + pOpts);
  keep($('#plOutcome'), '<option value="">Any outcome</option>' + config.outcomes.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join(''));
  keep($('#plLabel'), '<option value="">Any label</option>' + config.labelGroups.map(g => g.labels.map(l => `<option value="${esc(g.name + '|' + l.name)}">${esc(g.name + ': ' + l.name)}</option>`).join('')).join(''));
  keep($('#mapPlayer'), '<option value="">All players</option>' + pOpts);
  keep($('#mapCode'), '<option value="">All codes</option>' + config.codes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join(''));
  const sumTeam = $('#sumTeam'); if (sumTeam) { sumTeam.options[0].textContent = config.general.homeName; sumTeam.options[1].textContent = config.general.awayName; }
  const mapTeam = $('#mapTeam'); if (mapTeam) { mapTeam.options[0].textContent = config.general.homeName; mapTeam.options[1].textContent = config.general.awayName; }
}
// the tag list only builds the rows in view (a full match has thousands of tags, each row has three drop-downs)
const EVT = { list: [], from: -1, to: -1, rowH: 34, raf: 0, pOpts: '', cOpts: '' };
function renderEvents() {
  const fc = $('#fCode').value, fp = $('#fPlayer').value;
  EVT.list = sortedEvents().filter(e => (!fc || e.codeId === fc) && (!fp || e.playerId === fp));
  $('#evCount').textContent = events.length ? '(' + events.length + ')' : '';
  $('#evEmpty').classList.toggle('hidden', events.length > 0);
  $('#evEmpty').innerHTML = 'No tags yet. Click a code button, press its key, type a command, or turn on Voice and say e.g. <code>right back pass</code>.';
  if ($('#tab-events').classList.contains('hidden')) { EVT.from = EVT.to = -1; return; }   // built when the tab is shown
  EVT.pOpts = playerOptions(true);
  EVT.cOpts = config.codes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  let scrollTo = -1;
  if (lastNewId) { scrollTo = EVT.list.findIndex(e => e.id === lastNewId); }
  if (scrollTo >= 0 && EVT.list.length > EVT_ALL) { const pane = $('#tab-events'), tb = $('#evTable tbody'); const off = tb.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop; pane.scrollTop = Math.max(0, off + scrollTo * EVT.rowH - pane.clientHeight / 2); }
  renderEventRows(true);
  if (lastNewId) { const tr = $('#evTable tbody').querySelector(`tr[data-id="${lastNewId}"]`); if (tr && EVT.list.length <= EVT_ALL) tr.scrollIntoView({ block: 'nearest' }); lastNewId = null; }
}
const EVT_ALL = 150;   // up to this many tags every row is built
function evRowHtml(e) {
  const pOpts = EVT.pOpts, cOpts = EVT.cOpts;
    const code = VOC.codesById[e.codeId];
    const outs = code ? code.outcomes : [];
    let oOpts = '<option value="">—</option>' + config.outcomes.filter(o => outs.includes(o.id) || o.id === e.outcomeId).map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('');
    if (e.outcomeId && !VOC.outcomesById[e.outcomeId]) oOpts += `<option value="${esc(e.outcomeId)}">${esc(e.outcome)}</option>`;
    const pSel = (e.playerId && !VOC.playersById[e.playerId] ? `<option value="${esc(e.playerId)}">${esc(playerLabel(e))}</option>` : '') + pOpts;
    const cSel = (!code ? `<option value="${esc(e.codeId)}">${esc(e.code)}</option>` : '') + cOpts;
    const cls = e.success === 1 ? 'ok' : e.success === 0 ? 'bad' : '';
    const sel = target.kind === 'event' && target.id === e.id;
    const labels = Object.entries(e.labels || {}).map(([g, l]) => g + ': ' + l).join(', ');
    const nd = (e.drawings || []).length;
    return `<tr data-id="${e.id}" class="${e.id === lastNewId ? 'new' : ''} ${sel ? 'sel' : ''}" title="${esc([labels, e.note ? 'Note: ' + e.note : '', e.heard ? 'Heard: ' + e.heard : ''].filter(Boolean).join('\n'))}">
      <td><span class="tlink" data-seek="${e.start}"><span class="dot" style="background:${esc(code ? code.color : '#888')}"></span>${fmtTime(e.t)}</span></td>
      <td class="small">${esc(matchClock(e.t) || '')}</td>
      <td><select data-f="code">${cSel}</select></td>
      <td><select data-f="player">${pSel}</select></td>
      <td><select data-f="outcome" class="${cls}">${oOpts}</select></td>
      <td class="evicons"><span class="${e.x != null ? '' : 'off'}" data-loc="${e.id}" title="${e.x != null ? 'Location set – click to clear' : 'No location'}">📍</span><span class="${e.note ? '' : 'off'}" data-note="${e.id}" title="${esc(e.note || 'Add a note')}">📝</span><span class="${nd ? '' : 'off'}" data-dr="${e.id}" title="${nd ? nd + ' drawing(s) – click to remove' : 'No drawings'}">✏${nd ? nd : ''}</span></td>
      <td style="white-space:nowrap"><button class="small" data-edit="${e.id}" title="Edit all fields">✎</button><button class="small danger" data-del="${e.id}" title="Delete">✕</button></td></tr>`;
}
function renderEventRows(force) {
  const pane = $('#tab-events'), tb = $('#evTable tbody'), n = EVT.list.length;
  let from = 0, to = n;
  if (n > EVT_ALL) {
    const off = tb.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
    const v0 = pane.scrollTop - off, vh = pane.clientHeight || 800;
    from = Math.max(0, Math.floor(v0 / EVT.rowH) - 20); to = Math.min(n, Math.ceil((v0 + vh) / EVT.rowH) + 20); if (to <= from) to = Math.min(n, from + 60);
  }
  if (!force && from === EVT.from && to === EVT.to) return;
  EVT.from = from; EVT.to = to;
  const pad = h => h > 0 ? `<tr class="vspace"><td colspan="7" style="height:${h}px;padding:0;border:0"></td></tr>` : '';
  tb.innerHTML = pad(from * EVT.rowH) + EVT.list.slice(from, to).map(evRowHtml).join('') + pad((n - to) * EVT.rowH);
  const rows = tb.querySelectorAll('tr[data-id]');
  rows.forEach((tr, k) => {
    const e = EVT.list[from + k]; if (!e) return;
    tr.querySelector('[data-f=code]').value = e.codeId;
    tr.querySelector('[data-f=player]').value = e.playerId || '';
    tr.querySelector('[data-f=outcome]').value = e.outcomeId || '';
  });
  if (n > EVT_ALL && rows.length) { const h = rows[0].offsetHeight; if (h > 12 && Math.abs(h - EVT.rowH) > 1) { EVT.rowH = h; renderEventRows(true); } }
}
$('#tab-events').addEventListener('scroll', () => { if (EVT.list.length > EVT_ALL && !EVT.raf) EVT.raf = requestAnimationFrame(() => { EVT.raf = 0; renderEventRows(false); }); });
HOOKS.render.push(tab => { if (tab === 'events') renderEvents(); });
$('#evTable').addEventListener('click', async e => {
  const s = e.target.closest('[data-seek]');
  if (s) { if (hasVideo()) video.currentTime = Math.max(0, Number(s.dataset.seek)); else if (capOn()) { const tr = s.closest('tr'); capReplayTag(events.find(x => x.id === Number(tr && tr.dataset.id))); } }
  const d = e.target.closest('[data-del]');
  if (d) { checkpoint(); const id = Number(d.dataset.del); events = events.filter(x => x.id !== id); renderAll(); autosave(); return; }
  const ed = e.target.closest('[data-edit]');
  if (ed) { openEventEditor(Number(ed.dataset.edit)); return; }
  const n = e.target.closest('[data-note]');
  if (n) {
    const ev = events.find(x => x.id === Number(n.dataset.note)); if (!ev) return;
    const v = await Dlg.ask('Note for ' + eventText(ev), 'Coaching point / comment. It appears in reports and on exported title cards.', ev.note || '', true);
    if (v !== null) { checkpoint(); ev.note = v.trim(); autosave(); renderAll(); }
    return;
  }
  const lc = e.target.closest('[data-loc]');
  if (lc) { const ev = events.find(x => x.id === Number(lc.dataset.loc)); if (ev && ev.x != null && confirm('Clear the location of this tag?')) { checkpoint(); delete ev.x; delete ev.y; delete ev.x2; delete ev.y2; autosave(); renderAll(); } else if (ev) { selectEvent(ev.id); locAsk = { id: ev.id, stage: 'start' }; renderAll(); $$('#rightTabs button')[0].click(); } return; }
  const dr = e.target.closest('[data-dr]');
  if (dr) { const ev = events.find(x => x.id === Number(dr.dataset.dr)); if (ev && (ev.drawings || []).length && confirm('Remove the drawings from this tag?')) { checkpoint(); ev.drawings = []; autosave(); renderAll(); } return; }
  const tr = e.target.closest('tr[data-id]');
  if (tr && !e.target.closest('select')) { selectEvent(Number(tr.dataset.id)); renderEvents(); renderCodeWindow(); renderTimeline(); }
});
$('#evTable').addEventListener('change', e => {
  const tr = e.target.closest('tr[data-id]'); if (!tr) return;
  const ev = events.find(x => x.id === Number(tr.dataset.id)); if (!ev) return;
  const f = e.target.dataset.f, v = e.target.value;
  checkpoint();
  if (f === 'player') { if (!v) clearPlayer(ev); else setPlayer(ev, VOC.playersById[v]); }
  if (f === 'outcome') setOutcome(ev, VOC.outcomesById[v] || null);
  if (f === 'code') {
    const c = VOC.codesById[v];
    if (c) { ev.codeId = c.id; ev.code = c.name; ev.type = c.type; if (ev.outcomeId && !c.outcomes.includes(ev.outcomeId)) setOutcome(ev, c.def ? VOC.outcomesById[c.def] : null); }
  }
  renderAll(); autosave();
});
$('#fCode').onchange = renderEvents;
$('#fPlayer').onchange = renderEvents;

/* ---------------------------------------------------------------- TIMELINE (zoom + drag to edit) */
const TL_NAME = 120;
function tlDuration() {
  const d = hasVideo() ? (video.duration || 0) : 0;
  const maxT = Math.max(0, ...events.map(e => e.end), ...Object.values(open).map(o => o.t), live.on ? liveTime() : 0);
  return Math.max(d, maxT + 30, 60);
}
function tlPps() {
  const w = Math.max(100, $('#timeline').clientWidth - TL_NAME - 4);
  return w / tlDuration() * Number($('#tlZoom').value || 1);
}
function renderTimeline() {
  const D = tlDuration(), pps = tlPps();
  const rows = config.codes.filter(c => events.some(e => e.codeId === c.id) || open[c.id]);
  const unknown = [...new Set(events.filter(e => !VOC.codesById[e.codeId]).map(e => e.code))];
  $('#tlInner').style.width = (TL_NAME + D * pps + 4) + 'px';
  const anyRows = rows.length || unknown.length || (typeof clips !== 'undefined' && clips.length);
  $('#tlHead').style.display = anyRows ? '' : 'none';
  if (!anyRows) { $('#tlRows').innerHTML = '<div class="tlempty">Your tags will appear here, one row per code. Drag a selected bar’s edges to change its start / end.</div>'; updateTime(); return; }
  const selId = target.kind === 'event' ? target.id : null;
  const bar = e => `<div class="bar ${e.id === selId ? 'sel' : ''}" data-bar="${e.id}" style="left:${(e.start * pps).toFixed(1)}px;width:${Math.max(3, (e.end - e.start) * pps).toFixed(1)}px;background:var(--c)" title="${fmtTime(e.t)} ${esc(eventText(e))}"></div>`;
  let html = rows.map(c => {
    let b = events.filter(e => e.codeId === c.id).map(bar).join('');
    if (open[c.id]) b += `<div class="bar" style="left:${(open[c.id].t * pps).toFixed(1)}px;width:${Math.max(3, (curT() - open[c.id].t) * pps).toFixed(1)}px;background:var(--c);opacity:.45"></div>`;
    return `<div class="tlrow" style="--c:${esc(c.color)}"><div class="nm">${esc(c.name)}</div><div class="tr">${b}</div></div>`;
  }).join('');
  html += unknown.map(n => `<div class="tlrow" style="--c:#888"><div class="nm">${esc(n)}</div><div class="tr">${events.filter(e => e.code === n && !VOC.codesById[e.codeId]).map(bar).join('')}</div></div>`).join('');
  if (typeof clips !== 'undefined' && clips.length) html += `<div class="tlrow" style="--c:#ffffff"><div class="nm">✂ Clips</div><div class="tr">${clips.map(c => `<div class="bar" style="left:${(c.start * pps).toFixed(1)}px;width:${Math.max(3, (c.end - c.start) * pps).toFixed(1)}px;background:#cfd8e3;opacity:.7" title="${esc(c.name)}"></div>`).join('')}</div></div>`;
  const lines = [];
  PERIODS.forEach(p => { if (match.kickoffs[p] != null && match.kickoffs[p] >= 0) lines.push([match.kickoffs[p], '#2ecc71', PERIOD_NAME[p] + ' kick-off']); if (match.ends[p] != null) lines.push([match.ends[p], '#ff5a5f', PERIOD_NAME[p] + ' end']); });
  if (typeof clipIO !== 'undefined') { if (clipIO.in != null) lines.push([clipIO.in, '#ffd23b', 'Clip IN']); if (clipIO.out != null) lines.push([clipIO.out, '#ffd23b', 'Clip OUT']); }
  html += lines.map(([t, c, n]) => `<div class="tlmark" style="left:${(TL_NAME + t * pps).toFixed(1)}px;background:${c}" title="${esc(n)} ${fmtTime(t)}"></div>`).join('');
  $('#tlRows').innerHTML = html;
  updateTime();
}
function updateTime() {
  const t = curT();
  $('#timeDisp').textContent = fmtTime(t) + ' / ' + (hasVideo() ? fmtTime(video.duration || 0) : live.on ? 'LIVE' : '00:00') + (hasVideo() ? '  ·  f' + Math.round(t / frameDur()) : '');
  const mc = matchClock(t);
  $('#matchDisp').textContent = mc ? `Match ${mc} (${PERIOD_NAME[periodOf(t)]})` : 'Match —';
  $('#matchDisp').classList.toggle('on', !!mc);
  const head = $('#tlHead'), x = TL_NAME + t * tlPps();
  head.style.left = x + 'px';
  const tl = $('#timeline');
  if (Number($('#tlZoom').value) > 1 && !tlDrag && (x < tl.scrollLeft + TL_NAME || x > tl.scrollLeft + tl.clientWidth - 20)) tl.scrollLeft = Math.max(0, x - TL_NAME - 40);
  if (Object.keys(open).length) renderCodeWindowTimers();
  if (live.on) updateLiveClockUI();
}
video.addEventListener('timeupdate', updateTime);
window.addEventListener('resize', renderTimeline);
$('#tlZoom').addEventListener('input', renderTimeline);
let tlDrag = null;
$('#timeline').addEventListener('mousedown', e => {
  const tl = $('#timeline'), r = $('#tlInner').getBoundingClientRect();
  const b = e.target.closest('[data-bar]');
  if (b) {
    const ev = events.find(x => x.id === Number(b.dataset.bar)); if (!ev) return;
    const br = b.getBoundingClientRect(), ox = e.clientX - br.left;
    const wasSel = target.kind === 'event' && target.id === ev.id;
    const mode = wasSel && ox < 7 ? 'start' : wasSel && ox > br.width - 7 ? 'end' : 'move';
    tlDrag = { ev, mode, x0: e.clientX, s0: ev.start, e0: ev.end, t0: ev.t, moved: false, wasSel };
    selectEvent(ev.id);
    e.preventDefault();
    return;
  }
  if (e.target.closest('.nm')) return;
  const x = e.clientX - r.left - TL_NAME;
  if (x >= 0) { const t = x / tlPps(); if (hasVideo()) video.currentTime = clamp(t, 0, video.duration || t); else if (capOn()) capReplayFrom(t); else if (live.on) { live.base = t; live.startedAt = performance.now(); } updateTime(); }
  void tl;
});
document.addEventListener('mousemove', e => {
  if (!tlDrag) return;
  const dx = (e.clientX - tlDrag.x0) / tlPps();
  if (tlDrag.wasSel && Math.abs(e.clientX - tlDrag.x0) > 3 && !tlDrag.moved) { tlDrag.moved = true; checkpoint(); }
  if (!tlDrag.moved || !tlDrag.wasSel) return;   // 5.0: only a selected bar moves (a click with a shaky hand moved tags)
  const ev = tlDrag.ev;
  if (tlDrag.mode === 'start') ev.start = Math.round(clamp(tlDrag.s0 + dx, 0, ev.end - 0.2) * 100) / 100;
  else if (tlDrag.mode === 'end') ev.end = Math.round(Math.max(ev.start + 0.2, tlDrag.e0 + dx) * 100) / 100;
  else { const d = Math.max(-tlDrag.s0, dx); ev.start = Math.round((tlDrag.s0 + d) * 100) / 100; ev.end = Math.round((tlDrag.e0 + d) * 100) / 100; ev.t = Math.round((tlDrag.t0 + d) * 100) / 100; }
  const b = document.querySelector(`[data-bar="${ev.id}"]`), pps = tlPps();
  if (b) { b.style.left = (ev.start * pps) + 'px'; b.style.width = Math.max(3, (ev.end - ev.start) * pps) + 'px'; }
  if (hasVideo()) video.currentTime = tlDrag.mode === 'end' ? ev.end : ev.start;
});
document.addEventListener('mouseup', () => {
  if (!tlDrag) return;
  const d = tlDrag; tlDrag = null;
  if (d.moved) { autosave(); toast(`${d.ev.code}: ${fmtTime(d.ev.start)} → ${fmtTime(d.ev.end)} (${fmtDur(d.ev.end - d.ev.start)})`, 'info', 1500); }
  else if (hasVideo()) video.currentTime = d.ev.start;
  else if (capOn()) capReplayTag(d.ev);
  renderAll();
});

/* ---------------------------------------------------------------- HELP */
function renderHelp() {
  helpOld = false; helpBuilt = true;
  const pills = arr => arr.map(x => `<span class="pill">${esc(x)}</span>`).join('');
  $('#tab-help').innerHTML = `
    <p class="muted">TACTIQ ANALYST ${APP_VERSION} · <a href="#" id="lnkUpdates">check for a newer version</a></p>
    <div class="toolbar"><button class="small" id="hlpGuide">📘 User Guide (PDF)</button><button class="small" id="hlpDocs">📗 Documentation (PDF)</button></div>
    <h3>🎞 New in 5.2 – matches together</h3>
    <ul class="small">
      <li>Season tab: tick the matches, press <b>🎞 Matches together</b>. Totals per tag and match; click a tag and <kbd>Space</kbd> plays all its clips from every match, <kbd>N</kbd> / <kbd>P</kbd> next / previous. <b>🎬</b> saves them as one video with an XML timeline, <b>📁</b> makes one project out of them, <b>⬇ Excel</b> the totals and all tags.</li>
    </ul>
    <h3>⏱ New in 5.1 – your own seconds</h3>
    <ul class="small">
      <li><b>Tag timing</b>: right-click a tag button, or <b>⏱ Timing</b> above for all tags. <b>● Moment</b> (pass, shot): one click, the clip runs from some seconds before it to some seconds after it. <b>⏯ Continuous</b> (build-up, counter): one click on, the next one off; it can start some seconds before the first click, and ends at the second one.</li>
      <li><b>Graphics</b>: type how many seconds they stay – in the ✨ palette, on a selected graphic (“lasts”), in 🎤 Show mode (∞ = until cleared), for ⏸ Freeze.</li>
    </ul>
    <h3>✨ New in 5.0 – the show, new graphics, matrix, expected goals</h3>
    <ul class="small">
      <li><b>🎤 Show mode</b> (🎤 under the video, or <b>🎤 Present</b> in the Playlist tab): the picture over the whole screen and a dock of tools, like the presenter's touch screen on TV. One click on a player and his ring, spotlight, name, card or trail is there at once, animated, and follows him when the video goes on; drag for arrows, circles and the <b>✏ pen</b>, which writes on the grass in perspective; <b>🔴 laser</b> to point. Graphics made here are for the moment (they leave after some seconds, or with 🧹); at the end you are asked whether to keep them.
        Keys: <kbd>1</kbd>–<kbd>9</kbd> <kbd>0</kbd> tools · <kbd>Space</kbd> play · <kbd>←</kbd><kbd>→</kbd> a second, with <kbd>Shift</kbd> a picture · <kbd>N</kbd><kbd>P</kbd> clip · <kbd>Z</kbd> take back · <kbd>C</kbd> clear · <kbd>L</kbd> laser · <kbd>H</kbd> hide the dock · <kbd>Esc</kbd> out.</li>
      <li><b>⏸ Freeze and 🐌 Slow-mo</b> (✨ palette → 📺 TV): the video stops at a moment for some seconds while the graphics that begin there build up one after another, then it goes on – while you watch, in 🎬 and in exported clips.</li>
      <li><b>📺 TV graphics</b>: 🪪 <b>Card</b> (number, name and his numbers beside the player – or his speed, and the top speed and metres of this run), 🆚 <b>Score</b> (scoreboard with the match clock and a strip when a goal falls – from your Goal tags, or type 2-1 as its text), 📊 <b>Stats</b>, 👥 <b>Line-up</b> (from Match → squad), 🅰 <b>Text</b> painted on the grass, 💫 <b>Trail</b>, ✏ <b>Pen</b>. <b>📊 Analysis</b>: ☰ <b>Units</b> (lines, formation, gaps), 🤝 <b>Marking</b> (marked, loose, free), 📦 <b>Packing</b> (how many opponents a pass takes out), 🌡 <b>Heat</b> map on the grass.</li>
      <li><b>◎ Rings</b>: eleven new designs as in broadcast analysis (⚙): Pro, Twin, Chip, Arcs, Target, Dash, Radar, Direction, Sonar, Classic, Disc – they come in, turn slowly and leave; players stand in the middle of them.</li>
      <li><b>🎬 Title cards and sweeps</b> in the Playlist tab: animated titles before each clip, a sweep in the team colour from clip to clip, an opening title for the whole video – in the exported video and in 🎤 Present.</li>
      <li><b>🪄 What stands out</b>: the app looks at where the players stand and finds a free man, an overload, a run in behind, 1 v 1 on the wing, a gap between the lines, a high line, a press. 🪄 in the ✨ palette: here and now, one click draws it. <b>Matrix tab → 🪄 Moments</b>: the whole tracked video, as clips – with <i>Draw on all</i> they explain themselves.</li>
      <li><b>Matrix tab</b>: any two things of your tags against each other – players, codes, outcomes, labels, halves, minutes, thirds, lanes. Every number plays its clips; send them to the playlist, save them as clips, or take the table to Excel. <b>🔎 Sequences</b>: what followed what – “ball won → shot within 15 s” – how often, by whom, and every time as a clip.</li>
      <li><b>Stats tab</b>: <b>Momentum</b> (who was on top, minute by minute), <b>Expected goals</b> (an estimate from the place of each shot) and <b>👤 Player report</b> – a one-page PDF per player.</li>
      <li><b>🤖 Auto-detect knows the teams better</b>: kits are measured against the grass around the player, and a track that jumped to a player of the other team is cut and joined up again. Run it again on older projects to profit from it.</li>
    </ul>
    <h3>✨ New in 4.4 – live capture (record and tag a live match)</h3>
    <ul class="small">
      <li><b>🔴 Live → 📹 Record and tag</b> (or <b>🔴 Live match</b> on the start screen): records a <b>USB camera / capture card</b> (Elgato Cam Link, AVerMedia, Magewell … show up as a camera, their sound is picked automatically) or a <b>window or screen of this PC</b> – a browser or player app with the live stream, with the PC sound if you like. 720p (about 1.4 GB an hour) or 1080p, into the project's <i>videos</i> folder. Without a project the ✚ New project form comes first; with a video open, the live match gets a new project.</li>
      <li>Tag as always – voice, the code window (also on the second monitor), hotkeys, typed commands. Every tag is made at the <b>recording time</b> (● REC at the top left).</li>
      <li><b>Instant replay</b>: click a tag in the Events list or on the timeline – it plays from its start to its end, the live picture stays small in the corner, then it goes back to live by itself. The recording never stops for a replay, and new tags still go at the live time.</li>
      <li><b>Rewind like a DVR</b>: <b>←</b> / ⏪ goes back 5 s (again: 5 s more), <b>Space</b> pauses the picture (and plays on, behind live), <b>→</b> forward, a click on the timeline plays from there, <b>,</b> / <b>.</b> frame by frame, <b>Esc</b> or <b>● LIVE</b> = back to the live picture. Playing on until it catches up goes live again too.</li>
      <li><b>⏸ Pause</b> at half-time: nothing is recorded and the clock waits; <b>● Resume recording</b> for the 2nd half – the video has no gap.</li>
      <li><b>■ Stop &amp; finish</b>: the recording becomes the project's video (no quality loss, a few seconds) and every tag is already in place – no sync. If the app is closed while recording, the video recorded so far is kept and you are asked to finish it the next time.</li>
      <li>The clock-only live mode (no video, sync later) is still there: 🔴 Live → ⏱ Clock only.</li>
    </ul>
    <h3>✨ New in 4.3 – the code window</h3>
    <ul class="small">
      <li><b>A code window like Sportscode's</b> in the Code tab: your own layout of big buttons – codes (events and ⏱ phases), outcome / label / player buttons and the team for new tags – in frames with titles. It starts from the <b>football template + your codes</b>: Possession (In / Out of possession), Phases, Set pieces, every event by category, Outcome, your label groups and the home players. A running phase glows with its timer; the labels of the tag they go to are lit.</li>
      <li><b>Links</b> between buttons work when a button is pressed: <b>⟶ activation</b> (High press also starts Out of possession), <b>⟷ exclusive</b> (In possession stops Out of possession and the other way round), <b>⊣ deactivation</b> (Out of possession stops Build-up). The template comes with the usual football links. A press with all its links is one Ctrl+Z; labels still go to the button pressed. Hotkeys and voice / typed codes work the links too.</li>
      <li><b>✎ Edit</b> (Ctrl+E): drag buttons, resize them from the corner, snap to the grid, select several (drag across the empty space, Shift+click), align / spread / colour them, ＋ Code / ＋ Label (from your codes and labels, or make a new one right there), ＋ Text, ＋ Frame, the links (choose the kind, click one button, then the other), Ctrl+Z / Ctrl+Y, Ctrl+C / Ctrl+V, Ctrl+D, Delete. On the right: the properties of what is selected and its links.</li>
      <li><b>Several windows</b> (⋯): new, from the template, duplicate, rename, delete, ⬇ export / ⬆ import as a <i>.tqcw</i> file (its codes and labels come with it and are matched by name). “Classic” in the list shows the old button lists.</li>
      <li><b>⧉ Pop out</b>: the code window in its own window – it opens on the second monitor when there is one (where you left it next time). Only the buttons are there; the video, the timeline and everything else stay in the main window. The keys work over there as here (hotkeys, Space, arrows, Ctrl+Z), F11 fills the screen, ⇲ brings it back.</li>
      <li>The right panel is wider when you drag its left edge (double-click: the normal width) – the code window grows with it.</li>
    </ul>
    <h3>✨ New in 4.2</h3>
    <ul class="small">
      <li><b>📊 Analysis graphics</b> (a new group in the ✨ palette – most need the pitch calibration, all of them follow the tracked players):
        <b>👀 Scan</b> – click a player, then where he faces: his checks over both shoulders sweep round him on a dial and are counted (⚙ how many, how far round, which shoulder first);
        <b>🔀 Passes</b> – click the player on the ball: lanes to his team-mates, green open, amber tight, red cut out by an opponent (with a cross where it is cut), the best one forward pulses;
        <b>🔥 Pressure</b> – the opponents closing him down within 10 m, hotter and wider the closer they are, the heat round him and “pressure · 2 · 1.8 m” over his head;
        <b>🌓 Shadow</b> – click the presser, then the player on the ball: the cover shadow behind the presser and the players it cuts off;
        <b>🧩 Space</b> – every tracked player's space (Voronoi cells) in his team's colour, the front line between the teams in white and each team's share in a bar at the top;
        <b>🥅 Shot</b> – the shooter's angle to the posts, the distance and how much of the goal the defenders block (green open, red blocked, their shadows);
        <b>🧱 Free kick</b> – click where the ball lies: the 9.15 m circle, the wall standing (⚙ 2–6 players), the angle and distance to goal;
        <b>▦ Grid</b> – thirds, the five lanes with the half-spaces, or the 18 zones (zone 14), named on the grass from the attacking team's view;
        <b>⏱ Timer</b> – a clock that counts the seconds with a target (5 s counter-press, 3 s, 6 s …) and turns red after it;
        <b>☄ Ball trail</b> – the ball's path as a glowing comet trail (needs the ball tracked).</li>
      <li><b>👁 Vision</b> reworked: a glass cone with a lighter beam, side vision, distance arcs, a light running out from the eye and (⚙) the blind side behind him.</li>
      <li><b>Zones</b>: the shapes are now under the tools with their own title – ▭ rectangle, ▢ rounded box (new), ○ circle / oval, △ triangle, ◇ diamond (rhombus), ⬡ hexagon, ⬠ polygon, ✎ free; a drawn box zone can change shape in ⚙. New ⚙ “Players inside (3 v 2)”: the players of each team inside the zone are counted in a score box over it.</li>
      <li>Say or type: “pressure nine”, “passing options four”, “shot angle ten”, “space control”, “pitch grid”.</li>
      <li>4.2.1: the ball trail breaks where the tracked ball jumps; with one goalkeeper tracked both teams' directions follow from him.</li>
    </ul>
    <h3>✨ New in 4.1</h3>
    <ul class="small">
      <li><b>The graphics on the video as broadcast plates</b> (after RT's Tactic Pro): rings, lines, arrows and zone edges lie on the grass as thin glossy plates – a soft shadow, a visible edge, a sheen and a crisp outline; bigger rings with a turning ring of segments; chunky arrows with big heads; distances painted bigger; a zone's number stands big on the grass; a clearer offside wall.</li>
      <li><b>🔦 Spotlight</b>: a narrow column of light from the grass to the top of the picture (also in 3D and as ◎ Highlight on the tactic board).</li>
      <li>While the video plays the ✨ palette fades, so nothing it covers is hidden – it comes back under the mouse and when the video stops (4.1.1).</li>
    </ul>
    <h3>✨ New in 4.0</h3>
    <ul class="small">
      <li><b>📋 Tactic board</b> (📋 Board under the video, or in the ✨ palette): the picture turns into the 3D stadium and grows to the whole window – the camera flies out of the TV picture with the players standing where they were tracked (both teams in formation when nobody is tracked). Drag players and the ball; draw passes, runs, dribbles, zones (▭ ◯ ⬠), lines through players, distances, highlights and text. <b>＋ Step</b> makes the next step: whoever has an arrow moves to its end – the players run along their arrows and the ball follows the pass when you press ▶. 3D, 2D (from above), TV and goal views; right-drag turns, the wheel zooms. <b>◀ Back to video</b> (<kbd>Esc</kbd>) flies back into the picture. The board is kept at its moment of the video; with “stop the video here” the playing video stops there, plays the board and carries on. 🎬 MP4 saves the animation.</li>
      <li><b>🎯 Track chosen players (AI)</b> (Track tab, or “Only the players I choose” in 🤖 Auto-detect): click the 2–8 players you want on the picture, choose how long – the AI follows only them, all at once. A player who is lost stops on his own; click him again in tracking mode to go on.</li>
      <li><b>The new broadcast look</b>: the graphics on the video are made of light – rings with a soft pool and turning arcs, glowing lines and arrows that fade in from their tail, glass zones with corner marks, walls and the offside line of light, a spotlight that darkens the rest of the picture, name tags with the number block. The 3D view is a stadium at night: mowed pitch, LED boards, stands, floodlights, players as figures in their kits that run with the tracked speed, a score bug. The 2D pitch has player tokens and fading trails.</li>
    </ul>
    <h3>🛠 Troubleshooting</h3>
    <p class="small">If something goes wrong, the app writes it to a log file. A crash or power cut loses at most a few seconds of work: the next start offers to restore it.</p>
    <div class="toolbar"><button class="small" id="hlpLogs">📂 Open the log folder</button><button class="small" id="hlpDiag">📋 Copy diagnostic report</button><button class="small" id="hlpUpd">🔔 Check for a new version</button></div>
    <div id="hlpOut" class="small muted"></div>
    <h3>Keyboard</h3>
    <p class="small"><kbd>Space</kbd> play/pause · <kbd>←</kbd><kbd>→</kbd> 5 s (<kbd>Shift</kbd> 1 s) · <kbd>,</kbd><kbd>.</kbd> one frame · <kbd>F9</kbd> voice on/off · <kbd>F8</kbd> tracking mode ·
    <kbd>[</kbd> clip in · <kbd>]</kbd> clip out · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo · <kbd>Ctrl</kbd>+<kbd>Y</kbd> redo · <kbd>Ctrl</kbd>+<kbd>S</kbd> save · <kbd>/</kbd> type a command · letters = code buttons</p>
    <h3>Projects</h3><p>🏠 opens the dashboard. A project is a folder with the project file, backups (every 10 min), screenshots, clips, reports and tracking data. It saves itself every minute and when you close the app.</p>
    <h3>Manual tracking (Track tab)</h3>
    <ol><li>Add tracks: <b>+ Players from squad</b>, unknown players, the ball or a referee.</li>
    <li><b>Calibrate</b>: pause on a frame, 🎯 Calibrate, click 4–6+ known pitch points. Add a new calibration when the camera moves, and one per shot after a camera cut; ⛔ for close-ups / replays (or mark them in the 📺 shot list).</li>
    <li>Turn tracking on (<kbd>F8</kbd>), select a player (<kbd>Tab</kbd>), click their feet.
      <b>👥 boxes on the players</b> (3.5, on by default, Track tab): with the video paused the AI puts a box on everyone in the picture. Click a box to set the chosen player there (exactly on his feet); with no player chosen – or with <kbd>Alt</kbd> – the player in the box gets a new track and is followed. <kbd>Shift</kbd>+click a box of a tracked player chooses him.
      <b>🎯 click = follow him</b> (on by default, Track tab): the AI then follows that player from your click and fills in his track while you watch – until he is lost, two players of the same kit overlap and it is not clear which is which, the camera cuts, he leaves the picture or your next own keyframe is reached. The video then stops there: check it, and click him again to go on. Your click is moved onto his feet. <kbd>Esc</kbd> stops it. Followed points are light blue in the track timeline (orange = check this one, found again after a moment of doubt). Clicking the right player on an AI track that went wrong re-follows him from there (the AI points are kept aside – ✎ → restore AI).
      With 🎯 off, the video jumps forward by the step (e.g. 5 frames) after every click.</li>
    <li>Between keyframes positions are <i>interpolated</i> (dashed) only for short gaps – never across occluded / out-of-frame marks. Where the camera movement is known (🤖 Auto-detect, 📺 shot scan or 🎯 follow) the in-between positions move with the camera, so a player standing still stays on his spot during a pan or zoom.</li>
    <li>Right-click or <kbd>Delete</kbd> removes a keyframe, drag a marker to move it, <kbd>Enter</kbd>/<kbd>Backspace</kbd> step without clicking.</li></ol>
    <p>🗺 2D shows the tracked players on the pitch with trails; 🧊 3D shows them on a 3D pitch (see below). Maps → Tracking heatmap / Average positions. Export → Tracking CSV/JSON.</p>
    <h3>🤖 AI tracking (Track tab)</h3>
    <ol><li><b>Step 1 – the pitch:</b> calibrate the camera view first (🎯 Calibrate at this frame; in TV footage one calibration per wide shot). The AI then tracks only the people <b>inside the pitch</b>.</li>
    <li><b>🤖 Auto-detect players</b>: choose a range (from here for N seconds, the clip IN–OUT, or the whole video), the model (Fast for 8 GB PCs, Accurate for 16 GB) and how many frames to look at. It runs in the background – keep tagging.
      The tracker (3.4) takes the camera pan and zoom out of every player's movement, keeps a hidden player for two seconds and looks for him where he should be, tells players apart by shirt and shorts colour, and afterwards joins pieces of one player that a longer hide cut apart – fewer swaps and fewer broken tracks. <b>Look closer at far-away players</b> (about 3× slower) also shows the far half of the pitch to the AI at full resolution – for pictures where players are small.</li>
    <li>When it finishes, say which kit colour is which team. <b>Who is who</b> is decided for you: players (team kit, inside the pitch), the <b>goalkeepers</b> (a third kit that stays in a penalty area – they become players of the team defending that goal), the <b>referee</b> (shown as a black REF marker, never as a player), the <b>assistant referees</b> on the touchlines and everybody <b>outside the pitch</b> (coaches, substitutes, ball boys, cameramen) – these are left out, or kept as hidden tracks if you tick that option.
      Without a calibration this is not possible: the dialog says so – calibrate and press <b>↺ Re-import last run</b> (no need to analyse again).</li>
    <li>Check and fix: <b>⚠ Next unsure point</b> jumps to positions the AI was not sure about; click the right spot (tracking mode) to correct it.
      <b>✂ Split selected here</b> when a track jumps to another player, <b>⇄ Join selected with…</b> when one player got two tracks, ✎ to say which squad player a track is, or to change its type (player, referee, assistant referee, other person).</li>
    <li><b>🧭 Who is who</b> does the same sorting for AI tracks already in the project (e.g. imported with an older version, or after you calibrated later). Tracks you changed by hand are left alone. Ctrl+Z undoes it.</li>
    <li>Track tab ticks: <b>referee</b> draws the referee on the video, 2D and 3D; <b>officials &amp; others</b> also draws the assistant referees, staff and unsure people (grey diamonds).</li></ol>
    <p class="small muted">Works best on the wide main / tactical camera. Close-ups and replays give poor results – analyse the wide-camera parts.</p>
    <h3>⚽ Ball tracking (Track tab)</h3>
    <ol><li>In 🤖 Auto-detect choose <b>Ball: zoom in for a second look</b> (best) – the AI looks at the whole picture, then zooms in where the ball should be. Spare balls by the touchline and logos are ignored.</li>
    <li>The <b>ball timeline</b> shows where the ball was found (green), estimated between two sightings up to 1 s apart (orange) or is missing (dark red). The strip below it is the possession estimate. Click it to jump.</li>
    <li><b>⏭ Next ball gap</b> jumps to the next missing part. <b>🎯 Fix ball by clicking</b> selects the ball and slows the video to 0.5×: press Space and click the ball while it plays – every click adds a point.</li>
    <li><b>ball = tag location</b>: new tags get the ball’s pitch position automatically (needs a calibration).</li>
    <li>Stats tab → <b>Ball possession (estimate)</b>; Maps → <b>Ball heatmap</b>.</li></ol>
    <h3>↔ Calibration that follows the camera</h3>
    <ul><li>Every 🤖 Auto-detect run also measures how the camera pans and zooms (and notices camera cuts). A pitch calibration is then carried along with the camera, and between two calibrations both are carried and blended. (3.4: the camera movement no longer jumps on the repeating mowing stripes, a changing advertising board is not taken for a camera cut, and zoom is taken into account.)</li>
    <li>In practice: calibrate once every few seconds of a pan – on the Spain v England test, two calibrations 5 s apart gave about 1 m accuracy for the whole stretch, instead of only the moments you calibrated.</li>
    <li>When you calibrate a new moment, the landmarks are <b>placed for you</b> from the camera movement – drag the ones that are off and save.</li>
    <li>The Track tab shows the calibration at the current moment with its estimated error; carrying stops at camera cuts and when the error would exceed 4 m. Switch it off with “calibration follows the camera”.</li></ul>
    <h3>🧊 3D view</h3>
    <ol><li><b>🧊 3D</b> (under the video) shows the tracked players and the ball on a 3D pitch, following the video. It uses the same positions as the 2D view, so it needs tracking and a pitch calibration. <b>3.8:</b> the ✨ annotations in 3D look like on the video – everything on the grass (zones and their sizes, rings, bands with the metres, arrows, the offside shade, the team shape) is painted by the same painters, the metres turned towards the camera; walls, the spotlight column, passes in the air and the name callouts stand up, captions slide in over the 3D picture. On quality Light the grass picture is painted smaller.</li>
    <li>Cameras: <b>TV camera</b> (follows the play), <b>Tactical</b> (whole pitch), <b>Top-down</b>, <b>behind either goal</b>, <b>Player view</b> (through the eyes of the selected track), <b>Annotations</b> (frames the ✨ annotations of the moment) and <b>Free</b>: drag to turn, right-drag (or Shift-drag) to move, mouse wheel to zoom, double-click the grass to centre there. Point at a figure to see who it is; a click selects that player.</li>
    <li>Show or hide names, trails, the <b>team shape</b> (outline of the outfield players), the team’s <b>lines</b> (defence, midfield, attack) and <b>tags</b> (tags with a pitch location appear where they happened; a pass with an end point gets its line).</li>
    <li><b>🎬 Replay</b> plays a tag, the last N seconds or any from–to range in 3D, from any camera and at ¼× to 2× (Space = play/pause, Esc = back to the video), or saves it as an <b>MP4 video</b> (720p or 1080p) – in a project it goes to the clips folder. In the tag editor, <b>🧊 3D replay</b> does the same for that tag. 📷 saves a 1920 × 1080 picture.</li>
    <li>Faded players are estimated (between tracked points). Players that are not tracked, outside the picture or in close-ups are not shown. Heights, body turn and ball height are not measured – it is a visualisation, not a measurement. On an 8 GB PC choose quality <b>Light</b> if it is not smooth.</li></ol>
    <h3>✨ Animated annotations</h3>
    <ol><li><b>✨</b> (under the video) opens the annotation palette on the left of the video (drag its title to move it). Pause where an annotation should start, choose a tool and click the players on the video <b>or in the 3D view</b> – an annotation <b>follows the players</b> and stays on the grass while the camera pans.</li>
    <li><b>📺 The broadcast look (3.6, after RT Software's Tactic).</b> Everything that lies on the grass is drawn in true perspective through the pitch calibration and measured in metres: flat, solid colours with a thin dark edge and a soft shadow, sharp at any size, the players always in front. Distances are painted on the grass (“18.4 m”) – set taller as far as the camera squashes them, like the lettering on a road, and never one on another; where the camera looks across the grass too flatly for that, they stand up instead. Names and numbers use broadcast fonts (Michroma, Barlow – SIL Open Font License, see renderer/fonts). Without a calibration everything still follows the players, on a flat stand-in for the grass.</li>
    <li><b>👥 Nobody has to be tracked first (3.5).</b> With a tool chosen and the video paused, the AI puts a thin box on <b>every person on the pitch</b> in the picture (it looks at the picture on the screen, about half a second). A solid box = that player is tracked already; a dashed one = not yet. Click a dashed box and the player gets his own track there and is <b>followed (🎯) from this picture to the end of the annotation</b> – the progress shows under the palette (🎯 tracking …); you can go on drawing meanwhile, several players are followed one after the other. The team is guessed from the shirt colour (change it in the Track tab if it is wrong). Switch the boxes off in the Track tab (👥 boxes on the players).</li>
    <li><b>🎯 fix tracking</b> (selected annotation): when a player of the annotation is followed wrongly, the line of where he runs is shown (dim = already run, bright = still to come, dashed = guessed, orange dots = check here). Go to the picture where it goes wrong, press 🎯 fix tracking and click him where he really is (his box) – he is set there and followed again from that picture to the end of the annotation. With several players, click first which one.</li>
    <li><b>🧍 Players in front</b> (palette, on by default): what lies on the grass – rings, lines, zones, arrows, cones – is cut away where a player stands, so the players are in front of it, as on TV (it keeps the grass green and the rest). Turn it off when a team plays in green.</li>
    <li><b>🔦 Spotlight</b> – a beam of light on the player from the grass to the top of the picture, the rest of the picture a little darker (⚙ both can be switched off; in 3D a beam of light). <b>🏷 Tag</b> – a callout box with a pointer to him: his name in orange, the team (or your text) in grey (⚙ dark or light box). <b>➜ Run</b> – the run he makes next: a flat ribbon on the grass with a big head where it ends; what he has already run stays lighter. <b>↔ Distance</b> – two players: rings at both, a band from ring to ring and the distance painted on the grass, live. <b>〰 Line</b> – several players (a back line, a press, a unit), Enter to finish: rings, bands, every gap painted in metres, with or without the area between them (stripes, grid or flat). <b>▭ Zone</b> – a space on the pitch, named (a number such as “1” is painted big); ⚙ stripes, grid, flat or edge only, solid or dashed edge, a see-through wall on its edge, its sizes in metres, and <b>rest of the picture grey</b>: only the zone and what is in it keep their colour.</li>
    <li><b>Zone shapes (3.7, as in LiveTag)</b> – the row under the tools: <b>▭ rectangle</b> (drag corner to corner), <b>○ circle</b> (press in the middle, drag out to the edge – its radius in metres), <b>△ triangle</b> (click its three corners), <b>◇ diamond</b> and <b>⬡ hexagon</b> (drag across their box), <b>⬠ polygon</b> (click its corners; Enter, a double-click or a click on the first corner finishes, Backspace takes a corner back) and <b>✎ free</b> (draw the outline). While you draw, the shape is shown on the grass in perspective, with its size. Select a zone to change it: drag inside to move it, drag the round handles – the corners of a rectangle, triangle or polygon, the sides of a circle (it becomes oval), diamond or hexagon. ⚙ turns a box zone into another box shape. In 3D every shape can be drawn too (3.8): click the corners of a triangle or polygon on the grass (Enter or a click near the first corner finishes the polygon, Backspace takes one back, Esc starts again), draw a free outline, drag the other shapes.</li>
    <li><b>◎ Ring</b> – a ring on the grass under a player (⚙ eleven designs: Pro, Twin in two colours, Chip, Arcs, Target, Dashes, Radar, Direction – it points where he runs –, Sonar, Classic and Disc; a second colour; circle, square, diamond, triangle, hexagon; small / normal / big; turning or still; the glass round him; over his head nothing, a name box, his number or a ▼ marker). <b>🖍 Highlight</b> – the player's own outline in the colour with a soft glow, cut out of the picture while he moves (⚙ thin / normal / thick, colour him in, a ring at his feet; your text goes in a callout box). <b>🔍 Magnifier</b> – a round glass beside him shows him close up, following him (⚙ size, zoom, side, name). <b>⚡ Speed</b> – a callout with his running speed live, a bar and his top speed in this annotation (km/h, m/s or mph; needs the calibration; a reading faster than any footballer runs means the tracking jumped and is not shown). <b>👻 Ghost</b> – click the player, then where he should be: a see-through copy of him stands there, with an arrow from him. <b>👁 Vision</b> – click the player, then where he looks (a spot, or another player – the cone then follows both). <b>🎥 Zoom</b> – click a player: the whole picture zooms in on him (1.5–3×, ⚙), follows him and zooms out again – on the screen (not while a tool is chosen, so your clicks land right) and in saved videos. <b>↗ Arrow</b> – drag on the pitch from where to where: a pass, a run, a movement (⚙ solid, dashed, wavy for a dribble, double; curved left or right; on the grass or in the air like a pass; thin to thick; length in metres).</li>
    <li><b>〰 Line</b>, <b>↔ Distance</b> and <b>🛡 Back line</b> lie on the grass as bands between rings, the gaps painted in metres; ⚙ turns the band off, raises it (a little 3D edge), changes or removes the rings, turns the metres off and sets the width.</li>
    <li><b>📏 Offside line</b> – click any player of the defending team: the line follows their second-last player (the goalkeeper counts) every frame, never past halfway; a see-through wall stands on it and the space behind it is shaded, fading towards goal. <b>🛡 Back line</b> – click any player of a team: its 4 deepest outfield players are connected automatically, with the line’s distance from its own goal.</li>
    <li><b>⬚ Team shape</b> – click any player of a team: the block of its outfield players is shaded, framed, with double arrows and its length and width painted in metres (⚙ stripes, grid or flat; ring style; colour of the frame). <b>🅃 Caption</b> – click on the video and type the text: a TV caption bar (lower third) slides in at the bottom left – “Title | smaller line” adds a second, coloured bar under it.</li>
    <li>Choose the colour and how long a new one stays (2–10 s or to clip OUT). Paused, you see them complete; while the video plays they fade in, draw themselves and fade out.</li>
    <li><b>Click an annotation</b> (no tool chosen) to select it – on the video or in 3D: a colour button recolours it; <b>⚙ style</b> changes its look; <b>⇤ start here</b> / <b>end here ⇥</b> set its time to the current moment; −1 s / +1 s; ✎ text; 🎯 fix tracking; 🗑 or the Delete key removes it. Drag a selected zone to move it, or its corner squares to resize it. Esc deselects. Ctrl+Z undoes everything.</li>
    <li><b>⏮ ⏭</b> step through the annotations like slides (paused and selected) – handy in a team meeting. 📋 lists them all.</li>
    <li>They also appear on the <b>🗺 2D</b> pitch, in the <b>🧊 3D</b> view (also in 3D replays and their MP4) and in 📷 screenshots. In 3D the camera <b>Annotations – frames them</b> shows them all; click a figure to select that player, double-click the grass to centre the free camera there.</li>
    <li><b>Say or type them</b> (command box, or 🎤 voice): “spotlight nine”, “spotlight away ten”, “highlight four”, “ring seven”, “magnify nine”, “zoom in on nine”, “speed eleven” (these four by voice only while the palette is open), “name tag seven”, “run arrow eleven”, “distance nine and four”, “offside line away”, “back line home” (or the team’s name), “next annotation”, “previous annotation”, “delete annotation”. An annotation said while the video plays starts at the moment you began speaking. Players are found by the squad number given to their track (✎ in the Track tab, or “this is nine”); “spotlight this” uses the selected track. Words that are one of your codes (e.g. “run …”) keep tagging while the palette is closed. New in 3.8 (palette open, or typed): <b>“circle nine”</b> (a circle zone round him, 8 m – or “circle nine twelve metres”), <b>“triangle nine four seven”</b>, <b>“zone between nine four seven and eleven”</b> (or “polygon …”, three or more players), <b>“team shape home”</b>, <b>“arrow from nine to four”</b> and <b>“caption Build-up | Spain overload the left”</b> (typed, it keeps your capitals).</li>
    <li><b>🎬</b> in the palette saves the clip IN–OUT (or the time around your annotations) as an <b>MP4 with the annotations burnt in</b>, with sound, 720p or 1080p – optionally with all tracking markers.</li>
    <li>In the <b>🎞 Playlist</b> export, tick <b>✨ Annotations</b> to have them drawn into the highlight video or the separate clips (together with the captions and freeze-frame drawings). They are drawn first – the progress bar shows “Drawing the annotations” – then the clips are cut. Not with the Fast (approximate) cuts.</li>
    <li>Joining two tracks keeps their annotations; splitting a track moves the annotations from the split onwards to the new part; deleting a track (or re-importing the AI result over it) removes its annotations too – Ctrl+Z brings them back. In tracking mode the clicks on the video set tracking points even with the palette open (choose a tool to annotate).</li>
    <li>Distances, runs, zones, the offside line and the back line need a pitch calibration; without one, spotlights, tags and lines still follow the players on the video.</li></ol>
    <h3>📺 Broadcast / TV footage (Track tab)</h3>
    <ol><li><b>📺 Scan camera shots</b> finds every camera cut and sorts the shots: <b>wide</b> and <b>medium</b> (usable for 2D tracking), <b>close-up</b> and <b>other</b> (crowd, bench, graphics). About 1–3 minutes per 10 minutes of video.</li>
    <li>Mark <b>replays</b> in the shot list (a slow-motion replay from the main camera looks like a normal wide shot, so the app can’t always tell). If a cut was found by mistake, press <b>⤒ join</b>.</li>
    <li><b>🎯 Calibrate next shot</b> jumps to the next wide shot without a calibration and opens the calibration there. Every shot needs its own calibration – a calibration never continues across a cut, and close-ups, replays and other shots never get one.</li>
    <li>In 🤖 Auto-detect tick <b>Only wide / medium camera shots</b>: the AI skips everything else.</li>
    <li>Tracks always end at a cut. A track that starts after a cut is marked <span class="badge cut">after cut</span>; select it to see who it may be from before the cut (by pitch position) and join or name it yourself – nothing is joined automatically across a cut.</li>
    <li>The 2D view darkens the part of the pitch that is not in the picture. The Positions tab and the PDF report say how much of the pitch was visible and warn when players were at the edge of the picture (team width and length are then probably too small).</li></ol>
    <h3>✏ Correcting AI tracking (Track tab)</h3>
    <ul><li>Nothing the AI found is ever lost: a corrected point keeps the AI position (<b>show AI originals</b>, <b>↺ AI position here</b>, <b>↺ Restore AI track</b>), deleted AI points are kept aside, and <b>📝 Corrections</b> lists every change.</li>
    <li><b>Track timeline</b>: one row per track – green AI, orange unsure AI, blue by hand, magenta = corrected, grey = estimated, empty = missing. Click to select and jump.</li>
    <li><b>Who is …?</b> type a number or name, or say / type <i>“this is nine”</i> with a track selected.</li>
    <li><b>Continues as</b>: when a track stops, the likely continuation is suggested – click to join. <b>⏭ Next track end</b> walks through them; <b>🔗 Auto-link broken tracks</b> joins the clear cases at once.</li>
    <li><b>⇆ Swap with… from here</b> when two players crossed and the AI swapped them; <b>✂ Split</b>, <b>⇄ Join</b>, <b>⏭ Next gap</b>; <b>🧤 Find goalkeepers</b> (needs a calibration).</li></ul>
    <h3>📐 Positions tab (2D analytics)</h3>
    <ul><li>Choose the team and the moments: all, a half, in / out of possession (estimate), or during tags of a phase code (e.g. Build-up), whole video or clip IN–OUT.</li>
    <li><b>Team shape</b>: width, length, defensive line height, distance between the lines, area (compactness) – with a chart over time. <b>Average positions</b> and a confidence-weighted <b>heat map</b> (team or one player).</li>
    <li><b>Distance and speed</b>: distance, m/min, max speed, high-intensity metres and sprints per player, with a quality badge. Video-derived estimates, not GPS.</li>
    <li><b>Ball</b>: ball path and in which third the ball was. Everything is normalised so the team attacks to the right; set the direction yourself if “auto” gets it wrong.</li>
    <li>The box at the top always says how much data the figures rest on. Export → <b>Positional CSV</b>; the PDF report gets a positional section automatically.</li></ul>
    <h3>Ways to tag</h3>
    <ol>
      <li><b>Code window</b> – click a button or press its key. Event buttons make a clip around that moment. Phase buttons (Build-up…) start on the first press and stop on the second.</li>
      <li><b>Labels</b> – after a code, click a player / outcome / zone button (or its key). It goes to the latest tag. Click a row in Events (or a bar in the timeline) to choose another tag.</li>
      <li><b>Location</b> – after tagging, click the pitch where it happened (passes/crosses: click the start, then the end).</li>
      <li><b>Voice</b> (offline) – press <kbd>F9</kbd>. Say exactly what is written in Settings → <b>Voice commands</b>. Say <code>same player cross</code> to reuse the last player.</li>
      <li><b>Live</b> – no video? Press 🔴 Live, start the clock and tag from the touchline. Later open the video and use 📋 Match → Sync.</li>
    </ol>
    <h3>Match clock</h3><p>Choose the period, go to the kick-off in the video and press <b>⏱ Kick-off</b>. Press <b>⏹ End period</b> at half-time / full-time. Tags then show the match minute, and minutes played are calculated from the squad and substitutions (📋 Match).</p><p>The video starts after the kick-off (a clip, a recording started late)? Go to a moment where the clock on the screen has just changed, open 📋 Match and press <b>⏱ Clock = …</b> next to the period: type the time the screen shows (e.g. 25:42) and the kick-off is worked out from it, even when it lies before the video.</p>
    <h3>Timeline</h3><p>Zoom with 🔍. Click a bar to select it, then drag its edges to change start / end, or drag the middle to move it.</p>
    <h3>Players</h3><p>${pills(config.players.map(p => playerLabel(p) + ' → “' + (splitAliases(p.say)[0] || '') + '”'))}</p>
    <h3>Codes</h3>${config.codes.map(c => `<p><b>${esc(c.name)}</b> <span class="muted">${c.hotkey ? '[' + esc(c.hotkey.toUpperCase()) + '] ' : ''}say “${esc(splitAliases(c.say)[0] || c.name)}”${c.type === 'duration' ? ' (phase)' : c.outcomes.length ? ' → ' + c.outcomes.map(id => VOC.outcomesById[id]?.name).filter(Boolean).join(', ') : ''}</span></p>`).join('')}
    ${config.customPhrases.length ? '<h3>Your phrases</h3>' + config.customPhrases.map(cp => `<p><code>${esc(cp.phrase)}</code></p>`).join('') : ''}
    <h3>Voice controls</h3><p>${pills(['undo', 'pause', 'play', 'rewind'])}</p>
    <h3>Voice tips</h3>
    <ul>
      <li>The offline engine understands English words. Write commands with normal English words (numbers can be typed as 11 or eleven).</li>
      <li>Use a headset mic. Turn on push-to-talk (Settings → General) if people talk around you.</li>
      <li>Check the <b>Voice log</b>. If a word is often misheard, add the misheard word to that item’s “Say” box.</li>
    </ul>`;
  const l = $('#lnkUpdates'); if (l) l.onclick = e => { e.preventDefault(); checkForUpdate(true); };
  const hb = (id, fn) => { const x = $('#' + id); if (x) x.onclick = fn; };
  hb('hlpLogs', () => api.openLogFolder ? api.openLogFolder() : toast('Only in the desktop app', 'bad'));
  hb('hlpDiag', async () => {
    if (!api.diagnostics) { toast('Only in the desktop app', 'bad'); return; }
    const txt = await api.diagnostics();
    try { await navigator.clipboard.writeText(txt); toast('📋 Diagnostic report copied – paste it into a message', 'ok', 3500); } catch (e) { toast('Could not copy – shown below', 'bad'); }
    $('#hlpOut').innerHTML = `<pre style="white-space:pre-wrap;max-height:260px;overflow:auto">${esc(txt)}</pre>`;
  });
  hb('hlpUpd', () => checkForUpdate(true));
  const manual = async w => { if (!api.openManual) return toast('Only in the desktop app', 'bad'); const r = await api.openManual(w); if (r) toast(r === 'not found' ? 'The manual is not installed with this copy' : 'Could not open the PDF: ' + r, 'bad', 4000); };
  hb('hlpGuide', () => manual('guide')); hb('hlpDocs', () => manual('docs'));
}

/* ---------------------------------------------------------------- RENDER ALL */
function renderAll() {
  renderFilters(); renderCodeWindow(); renderEvents(); renderTimeline();
  HOOKS.render.forEach(f => { try { f(); } catch (err) { console.error(err); } });
  // the help is a big page: built when it is looked at (and once at the start)
  helpOld = true; if (!helpBuilt || !$('#tab-help').classList.contains('hidden')) renderHelp();
  updateLiveClockUI();
}
let helpOld = true, helpBuilt = false;
HOOKS.render.push(tab => { if (tab === 'help' && helpOld) renderHelp(); });
$$('#rightTabs button').forEach(b => b.onclick = () => {
  $$('#rightTabs button').forEach(x => x.classList.toggle('active', x === b));
  $$('#right .tabpane').forEach(p => p.classList.toggle('hidden', p.id !== 'tab-' + b.dataset.tab));
  HOOKS.render.forEach(f => { try { f(b.dataset.tab); } catch (err) { console.error(err); } });
});
// header drop-down menus
$$('.menu .menubtn').forEach(b => b.onclick = e => { e.stopPropagation(); const m = b.parentElement; const was = m.classList.contains('open'); $$('.menu').forEach(x => x.classList.remove('open')); if (!was) m.classList.add('open'); });
document.addEventListener('click', () => $$('.menu').forEach(x => x.classList.remove('open')));

/* ---------------------------------------------------------------- AUTOSAVE */
// what went wrong with a file, in words (5.0): "EPERM: operation not permitted, rename …" helps nobody
function fileTrouble(e) {
  const m = String(e && e.message || e).replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^(Error:\s*)+/, '');
  const say = /ENOSPC/.test(m) ? 'The drive is full.' : /EROFS/.test(m) ? 'This drive can only be read.'
    : /EPERM|EACCES|EBUSY/.test(m) ? 'Another program is holding the file (OneDrive, an antivirus …), or you may not write in this folder.'
      : /ENOENT|ENOTDIR|ENODEV|ENXIO|EIO|UNKNOWN:/.test(m) ? 'The folder was not found – is the drive unplugged, or was the project moved?' : '';
  return say ? say + '\n(' + m + ')' : m;
}
let autosaveTimer = null;
function autosaveSoon() { clearTimeout(autosaveTimer); autosaveTimer = setTimeout(autosaveNow, 400); }
// every change ends here: it is not in the project file yet (5.0 – the points of a player who was followed for a minute
// were left out of the file when the save every minute fell into that minute)
function autosave() { markDirty(); autosaveSoon(); }
// the work as text: the project file's content is compared with it (5.0)
function workCore() {
  const T = typeof TR !== 'undefined';
  return JSON.stringify({ events, nextId, match, open, cals: T ? TR.cals : [], trlog: T ? TR.log || [] : [], shots: T ? TR.shots || [] : [], cuts: T ? TR.cuts || [] : [], anns: T ? TR.anns || [] : [],
    clips: typeof clips !== 'undefined' ? clips : [], trackCount: T ? TR.tracks.length : 0, points: T ? TR.tracks.reduce((a, tk) => a + tk.points.length, 0) : 0 });
}
const workTracks = () => typeof TR !== 'undefined' ? TrackJson.sig() + '#' + CamJson.get().length : '';
const workSig = () => workCore() + '\n' + workTracks();
// crash copy: tags etc. on every change; tracking data (can be ~100 MB) only when it changed, at most every 8 s
const REC = { sig: {}, at: {}, size: {}, timer: null, saved: true };
function autosaveNow(flush) {
  if (window.__loadingProject) { autosaveSoon(); return; }
  try {
    const T = typeof TR !== 'undefined', hasTrack = T && TR.tracks.length;
    const projFile = typeof project !== 'undefined' && project.file ? project.file : null;
    const key = projFile ? 'vt_proj_' + projFile : sessionKey;
    const any = events.length || Object.keys(open).length || Object.keys(match.kickoffs).length || hasTrack || (typeof clips !== 'undefined' && clips.length);
    const core = workCore(), sig = workTracks();
    // 5.0: saved = everything here is in the project file too. The first copy after opening a project is what its file holds
    if (projFile) { const all = core + '\n' + sig; if (project.savedSig === null && !dirty) project.savedSig = all; REC.saved = !dirty && all === project.savedSig; }
    else REC.saved = !any;
    if (!any && !projFile) { localStorage.removeItem(key); if (api.recoveryClear) api.recoveryClear(key); return; }
    const points = T ? TR.tracks.reduce((a, tk) => a + tk.points.length, 0) : 0;
    const light = JSON.stringify(Object.assign({ key, video: videoInfo, savedAt: new Date().toISOString(), projectFile: projFile, projectName: projFile && project.info ? project.info.name : '' },
      projFile ? { saved: REC.saved, info: project.info, config } : {})).slice(0, -1) + ',' + core.slice(1);
    // quick sessions are also kept in the browser storage (dashboard: "Continue last session"); big tracking data only in the file
    if (!projFile) {
      const small = points < 30000;
      try { localStorage.setItem(key, light.slice(0, -1) + (small ? ',"tracks":' + TrackJson.all() + ',"camera":' + CamJson.get() + '}' : ',"tracksInFile":true}')); }
      catch (e) { try { localStorage.setItem(key, light.slice(0, -1) + ',"tracksInFile":true}'); } catch (e2) { /* storage full */ } }
    } else localStorage.removeItem(key);
    if (!api.recoveryWrite) return;
    const now = Date.now();
    let tracks = null;
    if (sig !== REC.sig[key]) {
      // small tracking data is written at once; big data (a match with AI tracking) at most every 8 s
      if (flush || (REC.size[key] || 0) < 3e6 || now - (REC.at[key] || 0) >= 8000) { tracks = '{"tracks":' + TrackJson.all() + ',"camera":' + CamJson.get() + '}'; REC.sig[key] = sig; REC.at[key] = now; REC.size[key] = tracks.length; }
      else { clearTimeout(REC.timer); REC.timer = setTimeout(() => autosaveNow(), 8100 - (now - REC.at[key])); }
    }
    if (flush && api.recoveryWriteSync) api.recoveryWriteSync({ key, light, tracks });
    else api.recoveryWrite({ key, light, tracks });
  } catch (e) { AppLog.send('error', 'autosave: ' + (e && e.message || e)); }
}
// tracking data of a quick session that was too big for the browser storage
async function sessionExtra(saved, key) {
  if (!saved || !saved.tracksInFile || !api.recoveryRead) return saved;
  const r = await api.recoveryRead(key).catch(() => null);
  if (r && r.tracks) { try { const o = JSON.parse(r.tracks); saved.tracks = o.tracks; saved.camera = o.camera; } catch (e) { /* damaged */ } }
  return saved;
}
window.addEventListener('beforeunload', () => autosaveNow(true));
// 5.0: closing the app saves the open project. Before, the work (and settings) of the last minute stayed in the crash
// copy, and the next start asked about "newer work" – even when everything had been saved
api.onClosing(async () => {
  autosaveNow(true);
  if (!api.closeReady) return;
  if (!project.file || REC.saved || !api.writeProject || window.__loadingProject) { api.closeReady('ready'); return; }
  api.closeReady('saving'); toast('💾 Saving the project…', 'info', 8000);
  try { await writeProjectFile(true); autosaveNow(true); api.closeReady('ready'); }
  catch (e) { api.closeReady(confirm(`The project could not be saved:\n${fileTrouble(e)}\n\nOK = close anyway (your work is kept in the automatic copy and offered at the next start)\nCancel = stay in the app`) ? 'ready' : 'stay'); }
});

/* ---------------------------------------------------------------- KEYBOARD */
const modalOpen = () => !$('#settings').classList.contains('hidden') || Dlg.isOpen() || (typeof Draw !== 'undefined' && Draw.editing);
document.addEventListener('keydown', e => {
  if (config.general.ptt && e.code === config.general.pttKey && Voice.on) { e.preventDefault(); Voice.setHeld(true); return; }
  const tag = (e.target.tagName || '').toLowerCase();
  if (!modalOpen() && !(tag === 'input' || tag === 'select' || tag === 'textarea')) { for (const f of HOOKS.key) if (f(e)) return; }
  if (e.key === (config.general.micKey || 'F9') && !modalOpen()) { e.preventDefault(); toggleMic(); return; }
  // Ctrl+S saves from anywhere (also while typing in the command bar or a dialog field)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 's' || e.key === 'S') && $('#settings').classList.contains('hidden')) { e.preventDefault(); $('#btnSaveProj').click(); return; }
  if (modalOpen()) { if (e.key === 'Escape') { if (!$('#settings').classList.contains('hidden')) closeSettings(); else if (Dlg.isOpen()) $('#dlgX').click(); else Draw.close(); } return; }
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (e.altKey) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); $('#btnSaveProj').click(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (e.key === ' ') { e.preventDefault(); togglePlay(); return; }
  if (e.key === 'ArrowLeft') { e.preventDefault(); seek(e.shiftKey ? -1 : -5); return; }
  if (e.key === 'ArrowRight') { e.preventDefault(); seek(e.shiftKey ? 1 : 5); return; }
  if (e.key === ',' || e.key === '.') { e.preventDefault(); stepFrame(e.key === ',' ? -1 : 1); return; }
  if (e.key === '/') { e.preventDefault(); $('#cmdInput').focus(); return; }
  if (e.key === 'Escape') { if (typeof PL !== 'undefined' && PL.active) plStop(); locAsk = null; renderCodeWindow(); return; }
  if (e.key.length !== 1) return;
  const k = e.key.toUpperCase();
  if (e.repeat) return;
  const h = VOC.hotkeys[k];
  if (!h) return;
  e.preventDefault();
  // 4.3: a code / label with a button on the code window is pressed as that button (with its links)
  if (typeof cwHotkey === 'function' && cwHotkey(h.kind, h.kind === 'code' ? h.item.id : h.kind === 'label' ? h.item.group.id + '|' + h.item.label.id : h.item.id)) return;
  if (h.kind === 'code') pressCode(h.item, 'key');
  else applyLabel({ kind: h.kind, v: h.item });
});
document.addEventListener('keyup', e => { if (config.general.ptt && e.code === config.general.pttKey) Voice.setHeld(false); });
window.addEventListener('blur', () => { if (Voice.held) Voice.setHeld(false); });
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('.menu')) b.blur(); });

/* ---------------------------------------------------------------- START */
window.addEventListener('DOMContentLoaded', () => {
  $('#appVer').textContent = 'v' + APP_VERSION;
  try {
    // the last session without a project is offered on the dashboard ("Continue…"), not loaded silently
    const saved = JSON.parse(localStorage.getItem(sessionKey) || 'null');
    if (saved && !saved.projectFile && ((saved.events && saved.events.length) || (saved.tracks && saved.tracks.length))) window.__lastSession = saved;
  } catch (e) { /* ignore */ }
  renderAll(); renderLog(); setMicUI('off');
  setInterval(() => {
    if (live.on && !hasVideo()) updateTime();
    if (Object.keys(open).length) { renderCodeWindowTimers(); if (!tlDrag) renderTimeline(); }
  }, 500);
  const tick = () => { HOOKS.tick.forEach(f => { try { f(); } catch (err) { console.error(err); } }); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

/* ---------------------------------------------------------------- PLAYER CONTROLS (0.1) */
function stepFrame(n) {
  if (capOn()) { capStep(n); return; }
  if (!hasVideo()) return;
  video.pause();
  const fd = frameDur(), cur = Math.round(video.currentTime / fd);
  video.currentTime = clamp((cur + n) * fd + fd * 0.1, 0, video.duration || 1e9);   // land inside the frame, not on its edge
}
$('#btnStop').onclick = () => { if (capOn()) { capToLive(); return; } if (hasVideo()) { video.pause(); video.currentTime = 0; } else if (live.on) { live.running = false; live.base = 0; updateLiveClockUI(); } };
$('#btnFrameBack').onclick = () => stepFrame(-1);
$('#btnFrameFwd').onclick = () => stepFrame(1);
$('#volRange').oninput = e => { video.volume = Number(e.target.value); video.muted = video.volume === 0; $('#btnMute').textContent = video.muted ? '🔇' : '🔊'; };
$('#btnMute').onclick = () => { video.muted = !video.muted; $('#btnMute').textContent = video.muted ? '🔇' : '🔊'; };
$('#btnFull').onclick = () => { const w = $('#videoWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen().catch(() => toast('Full screen is not available', 'bad')); };
document.addEventListener('fullscreenchange', () => setTimeout(() => { if (typeof Draw !== 'undefined' && (Draw.editing || Draw.showing)) Draw.place(); HOOKS.render.forEach(f => { try { f('resize'); } catch (e) { /* ignore */ } }); }, 200));
async function screenshot() {
  if (!hasVideo() || !video.videoWidth) { toast('Open a video first', 'bad'); return; }
  const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
  const ctx = c.getContext('2d'); ctx.drawImage(video, 0, 0);
  if (typeof Draw !== 'undefined' && Draw.showing) drawShapes(ctx, Draw.showing.shapes, c.width, c.height);
  if (typeof TR !== 'undefined' && TR.on) drawTrackingOverlay(ctx, c.width, c.height, true);
  if (typeof drawAnnotations === 'function') drawAnnotations(ctx, c.width, c.height, video.currentTime, { frame: video });
  const data = c.toDataURL('image/png');
  const name = (project.info.name || (videoInfo.name || 'match').replace(/\.[^.]+$/, '')) + ' ' + fmtTime(video.currentTime).replace(':', '-') + ' f' + Math.round(video.currentTime / frameDur()) + '.png';
  if (project.dir && api.writeBinary) { const f = await api.writeBinary({ file: project.dir + '/screenshots/' + name.replace(/[\\/:*?"<>|]/g, ''), base64: data.split(',')[1] }); toast('📷 Saved to screenshots: ' + name, 'ok'); return f; }
  const bin = Uint8Array.from(atob(data.split(',')[1]), ch => ch.charCodeAt(0));
  const p = await api.saveFile({ defaultName: name, filters: [{ name: 'PNG image', extensions: ['png'] }], data: bin, encoding: 'binary' });
  if (p) toast('📷 Screenshot saved', 'ok');
}
$('#btnShot').onclick = screenshot;
$('#btnVideoInfo').onclick = () => {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return; }
  const m = videoMeta || {};
  const row = (k, v) => `<tr><td class="muted">${k}</td><td>${esc(v)}</td></tr>`;
  Dlg.open('ℹ Video information', `<table class="sq">${row('File', videoInfo.name)}${row('Location', videoInfo.path || '(browser)')}
    ${row('Duration', fmtTime(m.duration || video.duration || 0))}${row('Resolution', (m.width || video.videoWidth) + ' × ' + (m.height || video.videoHeight))}
    ${row('Frame rate', m.fps ? m.fps + ' fps' : 'unknown (25 assumed for frame steps)')}${row('Video codec', m.vcodec || '?')}${row('Audio', m.acodec || 'none')}
    ${row('Rotation', (m.rotation || 0) + '°')}${row('Size', m.size ? (m.size / 1048576).toFixed(1) + ' MB' : '?')}
    ${row('Playing from', videoInfo.playPath ? 'converted MP4 copy' : 'original file')}${m.warning ? row('Warning', m.warning) : ''}</table>`);
};
