/* TACTIQ ANALYST – 🎯 follow a player from one click (3.4).
   Manual tracking used to mean a click on the player every few frames. Now one click is enough: the AI engine
   follows that player from there (engine/worker.js → follow) and fills in his track while you watch, until he is
   lost, two team-mates overlap and it is not clear which is which, the camera cuts, he leaves the picture or your
   next own keyframe is reached. You check where it stopped and click him again. The click itself is moved onto the
   player's feet. Every point it adds can be dragged, deleted or replaced like any other. */
'use strict';
const FOL = { on: null };

const followAvailable = () => !!(api.aiFollow && hasVideo() && videoInfo && (videoInfo.playPath || videoInfo.path));
// the setting is on unless switched off (projects from before 3.4 have no value yet)
const followWanted = tk => TR.settings.follow !== false && followAvailable() && !!tk && tk.kind !== 'ball';

const FOLLOW_SAY = {
  lost: (n, t) => `Lost ${n} at ${t} – find him and click him again to go on`,
  unsure: (n, t) => `Two players of the same kit overlap at ${t} – click ${n} to go on`,
  cut: (n, t) => `Camera cut at ${t} – click ${n} in the new shot`,
  out: (n, t) => `${n} left the picture at ${t}`,
  keyframe: (n, t) => `Reached your next keyframe of ${n} at ${t}`,
  limit: (n, t) => `Followed ${n} up to ${t} – click him again to go on`,
  end: (n, t) => `Followed ${n} to the end of the video (${t})`,
  stopped: (n, t) => `Stopped following ${n} at ${t}`,
  noframes: () => 'The video could not be read here',
  noplayer: () => 'No player right where you clicked – the point is set. Click on his feet to have him followed.'
};

// points from the engine into the track: your own keyframes are never overwritten; the clicked frame keeps your
// keyframe but is moved onto the player's feet
function addFollowPoints(tk, pts, t0) {
  const fd = frameDur();
  let changed = 0;
  for (const p of pts) {
    const t = qt(p.t), i = tk.points.findIndex(q => Math.abs(q.t - t) < fd * 0.51);
    if (Math.abs(t - t0) < fd * 0.51 || (p === pts[0] && Math.abs(t - t0) < fd * 1.6 && tk.points.some(q => q.src === 'manual' && Math.abs(q.t - t0) < fd * 0.51))) {
      // the clicked picture (or, if the video could only be read from the next one, that one): your keyframe is moved onto his feet
      const j = tk.points.findIndex(q => q.src === 'manual' && Math.abs(q.t - t0) < fd * 0.51);
      if (j >= 0) { tk.points[j].x = p.x; tk.points[j].y = p.y; tk.points[j].snapped = true; changed++; }
      continue;
    }
    const pt = { t, x: p.x, y: p.y, src: 'follow', vis: 'v', conf: p.conf };
    if (p.check) pt.check = 1;
    if (i >= 0) {
      const old = tk.points[i];
      if (old.src === 'manual') continue;
      // an AI point that is replaced is kept aside (✎ → restore AI brings it back), as with a correction by hand
      if (old.src === 'ai' && !old.orig) old.orig = { x: old.x, y: old.y, conf: old.conf, vis: old.vis };
      Object.assign(old, pt); if (!p.check) delete old.check;
    }
    else tk.points.push(pt);
    changed++;
  }
  if (changed) { tk.points.sort((a, b) => a.t - b.t); markDirty(); }
  return changed;
}
// the camera movement measured while following lets the in-between positions and the pitch calibration follow
// the camera there too (only where no camera movement is known yet)
function addFollowCamera(cam) {
  if (!cam || cam.length < 3) return;
  const a = cam[0][0], b = cam[cam.length - 1][0], ca = camAt(a), cb = camAt(b);
  if (ca && cb && ca.seg === cb.seg) return;
  const id = 'fol' + Date.now().toString(36), by = new Map();
  cam.forEach(p => { const k = id + ':' + (p[3] || 0); if (!by.has(k)) by.set(k, []); by.get(k).push(p[4] > 0 && p[4] !== 1 ? [p[0], p[1], p[2], p[4]] : [p[0], p[1], p[2]]); });
  if (!TR.camera) TR.camera = [];
  by.forEach((pts, k) => { if (pts.length > 1) TR.camera.push({ id: k, pts }); });
}

// opts (3.5): maxSec – how far; stay – do not jump to where it stopped (annotations: you stay at the picture you
// are drawing on); why – 'ann' / 'fix' (the annotation shows the progress)
async function startFollow(tk, t, x, y, opts = {}) {
  // a new click while following: the running one is stopped first (and its points kept)
  if (FOL.on) { const prev = FOL.on.promise; await stopFollow(true); try { await prev; } catch (e) { /* ended */ } }
  const fd = frameDur();
  const next = tk.points.find(p => p.t > t + fd * 0.6 && p.src === 'manual');
  const maxSec = opts.maxSec || Number(TR.settings.followMax) || 30;
  const run = FOL.on = { tk, t0: t, last: t, n: 0, started: Date.now(), vt: video.currentTime, maxSec, why: opts.why || '' }, no = workNo;
  const show = () => { paintTracking(true); renderTrackBar(); if (run.why && typeof annFollowShow === 'function') annFollowShow(); };
  show();
  api.onAiFollow(m => {
    if (FOL.on !== run || no !== workNo) return;
    if (m.type === 'fpoints') { run.n += addFollowPoints(tk, m.points, t); run.last = m.points[m.points.length - 1].t; show(); }
    else if (m.type === 'fprogress') { run.last = Math.max(run.last, m.t); show(); }
  });
  let r;
  try {
    run.promise = api.aiFollow({ video: videoInfo.playPath || videoInfo.path, t, x, y, stopAt: next ? next.t : null, maxSec, stride: 2 });
    r = await run.promise;
  } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
  if (FOL.on === run) FOL.on = null;
  if (run.why && typeof annFollowShow === 'function') annFollowShow();
  if (no !== workNo) { renderTrackBar(); return r; }      // another match is open now
  if (!r || r.ok === false) { toast('🎯 Follow did not work: ' + ((r && r.error) || 'unknown error'), 'bad', 4000); renderTrackBar(); return r; }
  // the final points are smoothed (camera movement taken out) – they replace the ones shown while it ran
  addFollowPoints(tk, r.points || [], t);
  addFollowCamera(r.camera);
  if (typeof logCorrection === 'function' && tk.ai && r.points && r.points.length > 1) logCorrection(tk, t, 'follow', (r.points.length - 1) + ' points');
  autosave(); paintTracking(true); renderTrackTab(); render2D(true);
  const say = FOLLOW_SAY[r.reason] || FOLLOW_SAY.stopped, end = r.last != null ? r.last : t;
  const good = ['keyframe', 'end', 'limit'].includes(r.reason);
  if (opts.stay) {
    // drawing: only a problem is worth a message (the player could not be followed as long as the annotation lasts)
    if (!good && r.reason !== 'stopped') toast('🎯 ' + say(trackLabel(tk), fmtTime(end)) + (opts.why === 'ann' ? ' – the annotation shows him up to there (select it → 🎯 fix tracking)' : ''), 'info', 5500);
  } else {
    toast('🎯 ' + say(trackLabel(tk), fmtTime(end)), good ? 'ok' : 'info', good ? 3000 : 5000);
    // show where it stopped (unless you moved on yourself meanwhile): check it, and click him again to go on
    if (r.reason !== 'noplayer' && r.reason !== 'stopped' && Math.abs(video.currentTime - run.vt) < 0.02 && end > t) { video.pause(); video.currentTime = end + fd * 0.1; }
  }
  renderTrackBar();
  if (typeof paintAnnotations === 'function') paintAnnotations();
  return r;
}
// 3.5: players picked one after another for a drawing are followed one after another (the engine follows one at a time)
const FQ = { list: [], running: false };
function queueFollow(tk, t, x, y, opts) {
  if (FQ.list.some(j => j.tk === tk && Math.abs(j.t - t) < 0.05) || (FOL.on && FOL.on.tk === tk && Math.abs(FOL.on.t0 - t) < 0.05)) return;
  FQ.list.push({ tk, t, x, y, opts: opts || {} });
  if (!FQ.running) runFollowQueue();
}
async function runFollowQueue() {
  FQ.running = true;
  try {
    while (FQ.list.length) {
      while (FOL.on) { try { await FOL.on.promise; } catch (e) { /* ended */ } await new Promise(r => setTimeout(r, 50)); }
      const j = FQ.list.shift();
      if (!TR.tracks.includes(j.tk)) continue;          // deleted (or undone) meanwhile
      await startFollow(j.tk, j.t, j.x, j.y, j.opts);
    }
  } finally { FQ.running = false; if (typeof annFollowShow === 'function') annFollowShow(); }
}
const followBusyFor = tk => (FOL.on && FOL.on.tk === tk) || FQ.list.some(j => j.tk === tk);
async function stopFollow(quiet) {
  if (!quiet) FQ.list = [];       // Esc / Stop: the waiting ones too
  if (!FOL.on) return;
  try { await api.aiFollowCancel(); } catch (e) { /* engine gone */ }
  if (!quiet) toast('🎯 Stopping…', 'info', 1200);
}
function followBarText() {
  const r = FOL.on; if (!r) return '';
  const s = Math.max(0, r.last - r.t0);
  return `<span class="small" style="color:var(--accent)">🎯 following ${esc(trackLabel(r.tk))} · ${s.toFixed(1)} s done <button class="small" id="folStop">Stop (Esc)</button></span>`;
}
HOOKS.key.push(e => {
  if (FOL.on && e.key === 'Escape') { e.preventDefault(); stopFollow(); return true; }
  return false;
});
document.addEventListener('click', e => { if (e.target && e.target.id === 'folStop') stopFollow(); });
