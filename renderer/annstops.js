/* TACTIQ ANALYST – stops and slow motion (5.0): the video explains itself, as on TV.
   ⏸ Freeze: at this moment the picture stands still for some seconds; the graphics that begin here build up one after
   another, then the match goes on with them.  🐌 Slow motion: a stretch of the video plays at half speed (or another).
   Both live in TR.anns like the graphics: { type: 'stop', t0, hold: seconds, opt: { order, wait } } and
   { type: 'slow', t0, t1, rate }. They work while the video plays here (Space or ▶ goes on), in the playlist, in 🎬 and
   in exported clips.
   “Shown time”: the time as it passes for somebody watching – the video's time plus the stops, slow stretches longer.
   Everything that moves with its age (entrances, exits, fades) is counted in it: annShown, annShownStart, annShownEnd. */
'use strict';
const STOP = { cur: null, from: null, passed: new Set(), prev: null, w0: 0, own: false, rate0: null, tab: null };
const stopsOn = () => TR.settings.stops !== false;
const STOP_NEAR = 0.3;   // graphics that begin this near to a stop build up while the picture stands

/* ---------------------------------------------------------------- the table of stops and slow stretches */
function stopTable() {
  const L = TR.anns || []; let sig = L.length;
  for (let i = 0; i < L.length; i++) { const a = L[i]; sig += (a.t0 * 3.1 + (a.t1 || 0) * 0.7 + (a.hold || 0) * 11.3 + (a.rate || 0) * 17.9) * (i % 7 + 1) + (a.type === 'stop' ? 101 : a.type === 'slow' ? 211 : 0) + (a.opt && a.opt.order === 'all' ? 0.37 : 0); }
  if (STOP.tab && STOP.tab.arr === L && STOP.tab.sig === sig) return STOP.tab;
  const stops = L.filter(a => a.type === 'stop').map(a => ({ id: a.id, T: a.t0, hold: Math.max(0.5, Number(a.hold) || 4), all: !!(a.opt && a.opt.order === 'all'), wait: !!(a.opt && a.opt.wait) })).sort((x, y) => x.T - y.T);
  const slows = L.filter(a => a.type === 'slow' && a.t1 > a.t0).map(a => ({ id: a.id, t0: a.t0, t1: a.t1, r: clamp(Number(a.rate) || 0.5, 0.1, 1) })).sort((x, y) => x.t0 - y.t0);
  const start = new Map();
  stops.forEach(s => {
    const mine = L.filter(a => !STOP_NONE.has(a.type) && Math.abs(a.t0 - s.T) <= STOP_NEAR && a.t1 > s.T && !start.has(a.id));
    const step = s.all ? 0 : clamp((s.hold - 1.4) / Math.max(1, mine.length), 0.2, 1.1);
    mine.forEach((a, i) => start.set(a.id, { s, d: 0.12 + i * step }));
  });
  return STOP.tab = { arr: L, sig, stops, slows, start };
}
const STOP_NONE = new Set(['stop', 'slow', 'zoom', 'board']);
// how much of a stop has been shown, seen from video time t
function stopShare(s, t) {
  if (STOP.cur && STOP.cur.id === s.id) return Math.min(STOP.cur.u, s.hold);
  if (STOP.passed.has(s.id)) return s.hold;
  // a saved video goes through its stops one after another; those before its beginning are over
  if (Ann.exporting) return s.T < (STOP.from != null ? STOP.from : t - STOP_NEAR) - 1e-4 ? s.hold : 0;
  return t > s.T + STOP_NEAR ? s.hold : 0;              // jumped to a place behind it
}
const slowShare = (w, t) => t <= w.t0 ? 0 : (Math.min(t, w.t1) - w.t0) * (1 / w.r - 1);
// the time as somebody watching has seen it pass
function annShown(t) {
  if (!stopsOn() && !Ann.exporting) return t;
  const T = stopTable(); if (!T.stops.length && !T.slows.length) return t;
  let s = t; for (const x of T.stops) if (x.T <= t + STOP_NEAR) s += stopShare(x, t); for (const w of T.slows) s += slowShare(w, t);
  return s;
}
function annShownStart(a) {
  if (!stopsOn() && !Ann.exporting) return a.t0;
  const T = stopTable(); if (!T.stops.length && !T.slows.length) return a.t0;
  const at = T.start.get(a.id), t = at ? at.s.T : a.t0;
  let s = t + (at ? at.d : 0); for (const x of T.stops) if (x.T < t - 1e-4) s += x.hold; for (const w of T.slows) s += slowShare(w, t);
  return s;
}
function annShownEnd(a) {
  if (!stopsOn() && !Ann.exporting) return a.t1;
  const T = stopTable(); if (!T.stops.length && !T.slows.length) return a.t1;
  let s = a.t1; for (const x of T.stops) if (x.T < a.t1 - 1e-4) s += x.hold; for (const w of T.slows) s += slowShare(w, a.t1);
  return s;
}

/* ---------------------------------------------------------------- while the video plays here */
function stopBegin(s) {
  STOP.cur = { id: s.id, u: 0 }; STOP.w0 = performance.now();
  STOP.own = true; video.pause();
  if (Math.abs(video.currentTime - s.T) > frameDur() * 0.6) video.currentTime = s.T + frameDur() * 0.1;
  stopBar(0, s);
}
// on with the video (go: false – the picture stays where it is, e.g. after a jump)
function stopEnd(go = true) {
  if (!STOP.cur) return;
  STOP.passed.add(STOP.cur.id); STOP.cur = null; stopBar(null);
  if (go && hasVideo()) { STOP.own = true; STOP.prev = null; video.play(); } else paintAnnotations();
}
// a thin line under the picture shows how long it still stands
function stopBar(u, s) {
  let b = $('#stopBar');
  if (u == null) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'stopBar'; b.innerHTML = '<i></i><span></span>'; $('#videoWrap').appendChild(b); }
  b.firstChild.style.width = s.wait ? '100%' : Math.round(clamp(u / s.hold, 0, 1) * 1000) / 10 + '%';
  const tx = s.wait ? '⏸ Space goes on' : ''; if (b.lastChild.textContent !== tx) b.lastChild.textContent = tx;
}
function stopTick() {
  if (!hasVideo() || Ann.exporting || (typeof V3 !== 'undefined' && V3.exporting)) return;
  if (STOP.cur) {
    const s = stopTable().stops.find(x => x.id === STOP.cur.id);
    if (!s) { STOP.cur = null; stopBar(null); return; }
    STOP.cur.u = (performance.now() - STOP.w0) / 1000;
    if (!s.wait && STOP.cur.u >= s.hold) { stopEnd(true); return; }
    if (s.wait) STOP.cur.u = Math.min(STOP.cur.u, s.hold);
    stopBar(STOP.cur.u, s); paintAnnotations();
    if (!$('#pitch2d').classList.contains('hidden')) render2D(true);
    return;
  }
  const t = video.currentTime;
  if (video.paused || video.seeking || !stopsOn()) { STOP.prev = null; slowRate(null); return; }
  const T = stopTable(), p = STOP.prev; STOP.prev = t;
  if (p != null && t > p && t - p < 1.5) { const s = T.stops.find(x => x.T > p - 1e-6 && x.T <= t + 1e-6 && !STOP.passed.has(x.id)); if (s) { slowRate(null); stopBegin(s); return; } }
  slowRate(T.slows.find(w => t >= w.t0 - 1e-3 && t < w.t1) || null);
}
// the playing speed inside a slow stretch: the speed chosen by the user times the slow motion
function slowRate(w) {
  if (w) { if (STOP.rate0 == null) STOP.rate0 = video.playbackRate || 1; const r = clamp(STOP.rate0 * w.r, 0.0625, 16); if (Math.abs(video.playbackRate - r) > 1e-3) video.playbackRate = r; }
  else if (STOP.rate0 != null) { video.playbackRate = STOP.rate0; STOP.rate0 = null; }
}
HOOKS.tick.push(stopTick);
video.addEventListener('play', () => {
  if (STOP.own && !STOP.cur) { STOP.own = false; return; }           // our own “on with the video”
  if (STOP.cur) { STOP.passed.add(STOP.cur.id); STOP.cur = null; stopBar(null); STOP.prev = null; return; }   // ▶ / Space while it stands
  if (!stopsOn() || Ann.exporting) return;
  // started right at a stop: it is shown first
  const t = video.currentTime, T = stopTable();
  T.stops.forEach(s => { if (s.T > t - 0.08) STOP.passed.delete(s.id); });
  const s = T.stops.find(x => Math.abs(x.T - t) < 0.08 && !STOP.passed.has(x.id));
  if (s) setTimeout(() => { if (!video.paused && !STOP.cur) stopBegin(s); }, 0);
});
video.addEventListener('pause', () => { if (STOP.own && STOP.cur) STOP.own = false; });
video.addEventListener('seeking', () => {
  const s = STOP.cur && stopTable().stops.find(x => x.id === STOP.cur.id);
  if (s && Math.abs(video.currentTime - s.T) > 0.15) { STOP.cur = null; stopBar(null); }
  const t = video.currentTime; stopTable().stops.forEach(x => { if (x.T > t - 0.02 && !(STOP.cur && STOP.cur.id === x.id)) STOP.passed.delete(x.id); });
  STOP.prev = null;
});

/* ---------------------------------------------------------------- the same for a saved video: its pieces */
// the video from t0 to t1 as somebody watching sees it: [{ v0, v1, rate, at } | { hold, T, id, at }], at = when (seconds
// from the start of the saved video); total = how long it is
// draws: the ✏ drawings of a clip – the picture stands while each one is shown
function annPieces(t0, t1, draws) {
  const tab = stopTable(), T = { slows: tab.slows, stops: tab.stops.concat((draws || []).map(d => ({ id: 'd:' + (d.id || d.t), T: d.t, hold: d.dur || 3, draw: d }))).sort((a, b) => a.T - b.T) }, out = []; let at = 0;
  const cuts = [...new Set([t0, t1, ...T.stops.map(s => s.T), ...T.slows.flatMap(w => [w.t0, w.t1])].filter(x => x >= t0 && x <= t1))].sort((a, b) => a - b);
  const holdAt = x => T.stops.filter(s => Math.abs(s.T - x) < 1e-6 && s.T >= t0 - 1e-6 && s.T < t1 - 1e-6).forEach(s => { out.push(Object.assign({ hold: s.hold, T: s.T, id: s.id, at }, s.draw ? { draw: s.draw } : {})); at += s.hold; });
  holdAt(t0);
  for (let i = 1; i < cuts.length; i++) {
    const v0 = cuts[i - 1], v1 = cuts[i];
    if (v1 - v0 > 1e-4) {
      const w = T.slows.find(q => (v0 + v1) / 2 >= q.t0 && (v0 + v1) / 2 <= q.t1), rate = w ? w.r : 1, l = out[out.length - 1];
      if (l && l.rate === rate && Math.abs(l.v1 - v0) < 1e-6) l.v1 = v1; else out.push({ v0, v1, rate, at });
      at += (v1 - v0) / rate;
    }
    holdAt(v1);
  }
  return { list: out, total: at, plain: out.length === 1 && out[0].rate === 1 };
}
// the video time at `o` seconds of the saved video, and the stop it stands in; sets the clock of the graphics to it
function annPieceSet(P, o) {
  let p = P.list[0]; for (const x of P.list) if (x.at <= o + 1e-6) p = x;
  STOP.piece = p; STOP.from = P.list[0].hold ? P.list[0].T : P.list[0].v0;
  STOP.passed = new Set(P.list.filter(x => x.hold && x.at + x.hold <= o + 1e-6 && x !== p).map(x => x.id));
  if (p.hold) { STOP.cur = { id: p.id, u: clamp(o - p.at, 0, p.hold) }; return p.T; }
  STOP.cur = null; return Math.min(p.v1, p.v0 + (o - p.at) * p.rate);
}
// around saving a video: the clock of what plays on the screen is kept and put back
function annClockSave() { const was = { cur: STOP.cur, passed: STOP.passed, from: STOP.from }; return () => { STOP.cur = was.cur; STOP.passed = was.passed; STOP.from = was.from; }; }

/* ---------------------------------------------------------------- making them */
function annAddStop() {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return null; }
  video.pause();
  const t = Math.round(video.currentTime * 1000) / 1000, old = (TR.anns || []).find(a => a.type === 'stop' && Math.abs(a.t0 - t) < 0.25);
  if (old) { annSelect(old.id); toast('There is a stop here already – it is selected (how long: in the bar below)', 'info', 2600); return old; }
  const here = (TR.anns || []).filter(a => !STOP_NONE.has(a.type) && Math.abs(a.t0 - t) <= STOP_NEAR).length;
  const a = annAdd({ type: 'stop', tracks: [], hold: clamp(3 + here * 0.9, 4, 9), t1: Math.min((video.duration || t + 1), t + 0.2) });
  if (typeof annSetTool === 'function' && Ann.tool) annSetTool(null);
  annSelect(a.id);
  toast(`⏸ The video stops here for ${a.hold} s – what begins here builds up meanwhile. ▶ shows it`, 'ok', 3600);
  return a;
}
function annAddSlow() {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return null; }
  video.pause();
  const inOut = clipIO.in != null && clipIO.out != null && clipIO.out > clipIO.in && video.currentTime >= clipIO.in - 0.05 && video.currentTime <= clipIO.out;
  const t = Math.round((inOut ? clipIO.in : video.currentTime) * 1000) / 1000, e = inOut ? clipIO.out : Math.min(video.duration || t + 2, t + 2);
  const a = annAdd({ type: 'slow', tracks: [], rate: 0.5, t0: t, t1: Math.round(e * 1000) / 1000 });
  if (Ann.tool) annSetTool(null); annSelect(a.id);
  toast(`🐌 Slow motion ${fmtTime(a.t0)}–${fmtTime(a.t1)} – go to its end and press “end here ⇥”`, 'ok', 3600);
  return a;
}
// the marks in the corner of the picture while the palette is open: click one to change it
function apStopP(S) {
  if (S.R.top || Ann.exporting || !Ann.on || STOP.cur) return;
  const { a } = S, i = (TR.anns || []).filter(x => (x.type === 'stop' || x.type === 'slow') && annAlpha(x, S.t) > 0).indexOf(a);
  const tx = a.type === 'stop' ? `Freeze ${a.opt && a.opt.wait ? 'until ▶' : (+a.hold || 4) + ' s'}` : `Slow ${Math.round((+a.rate || 0.5) * 100)}%`;
  apHitRect(S, apPill(S, S.W / 2, S.H * 0.05 + Math.max(0, i) * S.fs * 1.9, tx, { col: a.type === 'stop' ? '#ff4757' : '#3ef0ff' }));
}
