/* TACTIQ ANALYST – dynamic annotations (3.1, redrawn and made interactive in 3.2).
   Telestration that is tied to the tracking data, so it moves with the players and stays on the grass while the
   camera pans:  🔦 spotlight · 🏷 name tag · ➜ run arrow · ↔ distance (live metres) · 〰 line through players · ▭ zone
   · 📏 offside line · 🛡 back line (both found automatically from a team's players, every frame).
   Each annotation lives from t0 to t1 (fades in and out) and is drawn on the video, on the 2D pitch, in the 3D view
   (annotate3d.js) and burnt into an MP4 with 🎬. Click one to select it: recolour, longer / shorter, delete, and
   drag a zone to move it or its corners to resize it.
   Stored in TR.anns: { id, type, tracks:[ids], team, t0, t1, color, text, zone:[x0,y0,x1,y1], fill, opt:{…style},
   pt / pts: points on the pitch { m:[X,Y] } or in the picture { i:[x,y], t } }
   3.5 (after LiveTag.Pro): players are picked from boxes the AI puts on everyone (pick.js) – a player who is not
   tracked yet is followed on the spot; players stand in front of what lies on the grass; new kinds (annfx.js). */
'use strict';

const ANN_TYPES = {
  spot: { name: 'Spotlight', icon: '🔦', picks: 1, hint: 'Click a player on the video – the spotlight follows them.' },
  label: { name: 'Name tag', icon: '🏷', picks: 1, hint: 'Click a player – a tag with the name follows them.' },
  run: { name: 'Run', icon: '➜', picks: 1, hint: 'Click a player – the arrow shows the run they make in the next seconds.' },
  link: { name: 'Distance', icon: '↔', picks: 2, hint: 'Click two players – the line shows their distance live, in metres.' },
  chain: { name: 'Line', icon: '〰', picks: 99, hint: 'Click the players of the line one after another, then Enter (or ✓).' },
  zone: { name: 'Zone', icon: '▭', picks: 0, hint: 'Drag a zone on the pitch – it stays on the grass when the camera moves. Shapes: ▭ ○ △ ◇ ⬡ ⬠ ✎ under the tools.' },
  offside: { name: 'Offside line', icon: '📏', picks: 1, hint: 'Click any player of the DEFENDING team – the line follows their second-last player (needs the pitch calibration).' },
  backline: { name: 'Back line', icon: '🛡', picks: 1, hint: 'Click any player of a team – its last line (the 4 deepest outfield players) is connected automatically, with its height.' },
  // 3.5
  ring: { name: 'Ring', icon: '◎', picks: 1, hint: 'Click a player – a ring on the grass and a marker over his head follow him (⚙ shape, colours, name / number).' },
  glow: { name: 'Highlight', icon: '🖍', picks: 1, hint: 'Click a player – his outline glows while he moves.' },
  lens: { name: 'Magnifier', icon: '🔍', picks: 1, hint: 'Click a player – a magnifying glass next to him shows him close up while he moves.' },
  speed: { name: 'Speed', icon: '⚡', picks: 1, hint: 'Click a player – his running speed, live, and his top speed (needs the pitch calibration).' },
  ghost: { name: 'Ghost', icon: '👻', picks: 1, where: 'Now click where he should be – a see-through copy of him stands there.', hint: 'Click a player, then where he should be: a see-through copy of him and an arrow show the right position.' },
  vision: { name: 'Vision', icon: '👁', picks: 1, where: 'Now click where he looks – a spot on the pitch or another player.', hint: 'Click a player, then where he looks (a spot or another player): a cone of vision from his eyes – at a team-mate, it reaches his eyes.' },
  arrow: { name: 'Arrow', icon: '↗', picks: 0, drag: true, hint: 'Drag on the pitch from where to where – a pass, a run, a movement. Then ⚙: curved, dashed, wavy, in the air.' },
  zoom: { name: 'Zoom', icon: '🎥', picks: 1, hint: 'Click a player – the picture zooms in on him and follows him, then zooms out again (⚙ how close). Shown while you are not drawing.' },
  // 3.6
  shape: { name: 'Team shape', icon: '⬚', picks: 1, hint: 'Click any player of a team – its outfield block is shaded, with its length and width in metres (needs the pitch calibration).' },
  caption: { name: 'Caption', icon: '🅃', picks: 0, hint: 'Click on the video – a caption bar (lower third) with your text; “Title | smaller line” gives two lines.' },
  // 4.0 (board.js): a tactic board at this moment of the video
  board: { name: 'Tactic board', icon: '📋', picks: 0, hint: 'A tactic board at this moment – 📋 Board opens it.' },
  // 4.2 (annanalysis.js): analysis graphics worked out from where the players are
  scan: { name: 'Scanning', icon: '👀', picks: 1, where: 'Now click where he faces – a spot or a player (the ball). He checks over his shoulders from there.', hint: 'Click a player, then where he faces: his head checks over both shoulders sweep round him, counted (⚙ how many, how far round).' },
  passes: { name: 'Pass options', icon: '🔀', picks: 1, hint: 'Click the player on the ball – lanes to his team-mates: green open, amber tight, red cut out by an opponent; the best one pulses (needs the pitch calibration).' },
  pressure: { name: 'Pressure', icon: '🔥', picks: 1, hint: 'Click a player (on the ball) – the opponents pressing him within 10 m, their distance and how hot it is (needs the pitch calibration).' },
  cover: { name: 'Cover shadow', icon: '🌓', picks: 1, where: 'Now click the player on the ball (or where the ball is) – the shadow falls behind the presser.', hint: 'Click the pressing player, then the player on the ball: the cover shadow behind the presser and who it cuts off (needs the pitch calibration).' },
  space: { name: 'Space control', icon: '🧩', picks: 0, click: true, hint: 'Click on the pitch – every tracked player’s space (Voronoi cells) in his team’s colour, and each team’s share (needs the pitch calibration).' },
  shot: { name: 'Shot angle', icon: '🥅', picks: 1, hint: 'Click the player shooting – his angle to the posts, the distance, and how much of the goal the defenders block (needs the pitch calibration).' },
  freekick: { name: 'Free kick', icon: '🧱', picks: 0, click: true, hint: 'Click where the ball lies – the 9.15 m circle, the wall, the angle and distance to goal (needs the pitch calibration).' },
  pitch: { name: 'Pitch grid', icon: '▦', picks: 0, click: true, hint: 'Click on the pitch (on a player: seen from his team) – thirds, five lanes with the half-spaces, or the 18 zones (⚙ grid, what is lit, names).' },
  timer: { name: 'Timer', icon: '⏱', picks: 0, click: true, hint: 'Click where the clock goes – it counts the seconds of the annotation, with a target (⚙: 5 s counter-press, 3 s, 6 s, 10 s …).' },
  // 5.0 (annstops.js): the video stops here, or plays slowly
  stop: { name: 'Freeze', icon: '⏸', picks: 0, now: true, hint: 'The video stops at this moment; the graphics that begin here build up one after another, then it goes on.' },
  slow: { name: 'Slow motion', icon: '🐌', picks: 0, now: true, hint: 'From here the video plays at half speed – go to where it ends and press “end here ⇥”.' },
  balltrail: { name: 'Ball trail', icon: '☄', picks: 0, click: true, hint: 'Click on the video – the ball leaves a glowing trail of where it went (needs the ball tracked: Ball tab or 🤖).' }
};
const Ann = { on: false, tool: null, color: '#ffd23b', picks: [], drag: null, raf: 0, exporting: null, sel: null, hover: null, hits: [], edit: null, cursor: null, stage: null, fix: null, zshape: 'rect', zpts: null };
const ANN_SHOW = [];   // run when the palette opens
const annView = $('#annView');
const FADE = 0.35;
const ANN_TEAM_TYPES = new Set(['offside', 'backline', 'shape']);
const ANN_FX_TYPES = new Set(['ring', 'glow', 'lens', 'speed', 'ghost', 'vision', 'arrow', 'zoom', 'shape', 'caption',   // 3.5 / 3.6 (annfx.js)
  'scan', 'passes', 'pressure', 'cover', 'space', 'shot', 'freekick', 'pitch', 'timer', 'balltrail']);                       // 4.2 (annanalysis.js)
// 4.2: the kinds worked out in metres (they need the pitch calibration), and the ones made by one click
const ANN_NEEDS_CAL = new Set(['passes', 'pressure', 'cover', 'space', 'shot', 'freekick', 'pitch']);

/* ---------------------------------------------------------------- timing */
// While the video stands still (making or checking annotations) they are shown complete; while it plays, in a
// 3D replay and in the saved video they fade in, draw themselves and fade out.
const annStill = () => !Ann.exporting && !STOP.cur && hasVideo() && video.paused && !(typeof V3 !== 'undefined' && V3.open && V3.mode === 'replay');
// now, in whole milliseconds – never later than the picture on the screen (rounded up, a graphic made on a paused picture
// began a hair after it and was not to be seen until the video went on)
const annNow = () => Math.floor(video.currentTime * 1000 + 1e-3) / 1000;
function annAlpha(a, t) {
  if (annStill()) return t < a.t0 - 0.0015 || t > a.t1 + 0.0015 ? 0 : ANN_GONE.has(a.id) ? clamp(annLeft(a, t) / 0.3 + 0.12, 0, 1) : 1;
  // 5.0: in shown time (annstops.js) – while the picture stands at a ⏸ stop the graphics go on coming in
  if (t < a.t0 - STOP_NEAR || t > a.t1 + 1e-6) return 0;
  const age = annAge(a, t), left = annLeft(a, t); if (age < -1e-6 || left < -1e-6) return 0;
  return clamp(Math.min(age / FADE + 0.15, left / FADE + 0.15, 1), 0, 1);
}
const annActive = t => (TR.anns || []).filter(a => annAlpha(a, t) > 0);
// clock for the moving effects: video time while playing / exporting (frame-exact), wall clock while paused
const annClock = t => Ann.exporting || !hasVideo() || !video.paused ? t : performance.now() / 1000;
const annTrack = id => TR.tracks.find(x => x.id === id);
// the icon of an annotation (a zone shows its shape)
const annIcon = a => a.type === 'zone' ? ANN_ZSHAPES[annZShape(a)].icon : ANN_TYPES[a.type].icon;
const annTeamName = a => a.team ? teamName(a.team) : '?';
const ANN_NAMES42 = { stop: 'Freeze', slow: 'Slow motion', space: 'Space control', freekick: 'Free kick', pitch: 'Pitch grid', timer: 'Timer', balltrail: 'Ball trail' };
const annName = a => ANN_NAMES42[a.type] ? (a.text ? String(a.text).split('|')[0].trim() : ANN_NAMES42[a.type]) : a.type === 'board' ? (a.board && a.board.name || 'Tactic board') : a.type === 'zone' ? (a.text || (annZShape(a) === 'rect' ? 'Zone' : ANN_ZSHAPES[annZShape(a)].name + ' zone')) : a.type === 'arrow' ? (a.text || 'Arrow') : a.type === 'caption' ? String(a.text || 'Caption').split('|')[0].trim() : ANN_TEAM_TYPES.has(a.type) ? `${ANN_TYPES[a.type].name} – ${annTeamName(a)}` : a.tracks.map(id => { const tk = annTrack(id); return tk ? trackLabel(tk) : '?'; }).join(' – ');

/* ---------------------------------------------------------------- geometry: image ↔ pitch */
// a calibration for time t with its inverse (pitch → image); null without calibration
function annGeo(t) {
  const c = calAt(t); if (!c) return null;
  if (!c._Hi) { try { Object.defineProperty(c, '_Hi', { value: inv3(c.H), enumerable: false }); } catch (e) { return { c, Hi: inv3(c.H) }; } }
  return c._Hi ? { c, Hi: c._Hi } : null;
}
function annImg(g, X, Y) {
  const r = applyH(g.Hi, X, Y); if (!r) return null;
  const s = applyH(g.Hi, 52.5, 34);
  if (s && Math.sign(r[2]) !== Math.sign(s[2])) return null;    // behind the camera
  return [r[0], r[1]];
}
// where a track is now: image point (0-1) and pitch point (metres, or null)
function annPos(tk, t) {
  if (!tk) return null;
  const q = posAt(tk, t); if (!q || q.kind === 'status' || q.x == null) return null;
  return { x: q.x, y: q.y, m: toPitch(t, q.x, q.y), est: isEstimate(q) };
}
// pixels per metre on the grass at an image point (for sizes in perspective); a fixed share of the picture without calibration
function annScale(g, p, W, H) {
  if (!g || !p.m) return W / 95;
  const a = annImg(g, p.m[0], p.m[1]), b = annImg(g, p.m[0] + 1, p.m[1]), c = annImg(g, p.m[0], p.m[1] + 1);
  if (!a || !b || !c) return W / 95;
  return clamp(Math.max(Math.hypot((b[0] - a[0]) * W, (b[1] - a[1]) * H), Math.hypot((c[0] - a[0]) * W, (c[1] - a[1]) * H)), W / 400, W / 25);
}
const polyPath = (ctx, P, open) => { ctx.beginPath(); P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (!open) ctx.closePath(); };
const hexA = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const v = m ? parseInt(m[1], 16) : 0xffd23b; return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`; };
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// a label pill with a soft shadow; returns its box (for clicking)
function annPill(ctx, x, y, text, col, fs, dark = true) {
  ctx.save();
  ctx.font = `700 ${fs}px Inter, "Segoe UI", Arial, sans-serif`;
  const w = ctx.measureText(text).width + fs * 1.0, h = fs * 1.5;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, h / 2);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = fs * 0.6; ctx.shadowOffsetY = fs * 0.12;
  ctx.fillStyle = dark ? 'rgba(10,14,20,.88)' : col; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(1.5, fs * 0.1); ctx.strokeStyle = col; ctx.stroke();
  ctx.fillStyle = dark ? col : '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + fs * 0.04);
  ctx.restore();
  return { x: x - w / 2, y: y - h / 2, w, h };
}
function annArrowHead(ctx, x1, y1, x2, y2, size, col) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath(); ctx.moveTo(x2 + Math.cos(a) * size * 0.35, y2 + Math.sin(a) * size * 0.35);
  ctx.lineTo(x2 - size * Math.cos(a - 0.5), y2 - size * Math.sin(a - 0.5)); ctx.lineTo(x2 - size * 0.55 * Math.cos(a), y2 - size * 0.55 * Math.sin(a));
  ctx.lineTo(x2 - size * Math.cos(a + 0.5), y2 - size * Math.sin(a + 0.5)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}
const fmtM = d => (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m';
// the run of a player from t0 to t1 on the pitch (metres) – or in the picture when there is no calibration
function annRunPath(a) {
  const tk = annTrack(a.tracks[0]); if (!tk) return null;
  const step = 0.1, pts = [];
  for (let s = a.t0; s <= a.t1 + 1e-6; s += step) { const p = annPos(tk, s); if (p) pts.push({ s, m: p.m, x: p.x, y: p.y }); }
  if (pts.length < 2) return null;
  // the tracked feet wobble from frame to frame: a smooth line (half-second average) reads like a drawn arrow
  const avg = (k, f) => { let n = 0, v = 0; for (let j = Math.max(0, k - 3); j <= Math.min(pts.length - 1, k + 3); j++) { const x = f(pts[j]); if (x != null) { v += x; n++; } } return n ? v / n : null; };
  return pts.map((q, k) => ({ s: q.s, x: avg(k, o => o.x), y: avg(k, o => o.y), m: q.m ? [avg(k, o => o.m && o.m[0]), avg(k, o => o.m && o.m[1])] : null }));
}
/* ---------------------------------------------------------------- team lines (offside line, back line) */
// which goal a team defends at time t: where its goalkeeper is, otherwise from both teams' average positions
function annOwnGoal(team, t) {
  const { L } = pitchDims(), other = team === 'Home' ? 'Away' : 'Home';
  const gkOf = tm => TR.tracks.find(tk => tk.kind === 'player' && tk.team === tm && isKeeper(tk) && annPos(tk, t) && annPos(tk, t).m);
  const gk = gkOf(team);
  if (gk) return annPos(gk, t).m[0] < L / 2 ? 0 : L;
  // 4.2.1: the other team's goalkeeper tells it too (the two teams never defend the same goal)
  const og = gkOf(other);
  if (og) return annPos(og, t).m[0] < L / 2 ? L : 0;
  const m = typeof teamSideMeans === 'function' ? teamSideMeans(t - 8, t + 8) : {};
  if (m[team] != null && m[other] != null) return m[team] < m[other] ? 0 : L;
  if (m[team] != null) return m[team] < L / 2 ? 0 : L;
  return 0;
}
// the players of a team on the pitch at t, deepest (nearest their own goal) first
function annTeamDepth(team, t) {
  const goal = annOwnGoal(team, t), out = [];
  TR.tracks.forEach(tk => {
    if (tk.kind !== 'player' || tk.team !== team) return;
    const p = annPos(tk, t); if (!p || !p.m) return;
    out.push({ tk, p, gk: isKeeper(tk), depth: Math.abs(p.m[0] - goal) });
  });
  return { goal, list: out.sort((a, b) => a.depth - b.depth) };
}
// offside line: x of the second-last player of the defending team (the goalkeeper counts), never past halfway
function annOffside(a, t) {
  const { L } = pitchDims(), d = annTeamDepth(a.team, t);
  if (!d.list.length) return null;
  const hasGk = d.list.some(o => o.gk), k = hasGk ? 1 : 0, o = d.list[Math.min(k, d.list.length - 1)];
  let x = o.p.m[0];
  x = d.goal === 0 ? Math.min(x, L / 2) : Math.max(x, L / 2);
  return { x, by: o.tk, goal: d.goal, approx: !hasGk };
}
// back line: the 4 deepest outfield players, ordered across the pitch; height = distance of the line from its own goal
function annBackLine(a, t) {
  const d = annTeamDepth(a.team, t), four = d.list.filter(o => !o.gk).slice(0, 4);
  if (four.length < 2) return null;
  four.sort((u, v) => u.p.m[1] - v.p.m[1]);
  const height = four.reduce((s, o) => s + o.depth, 0) / four.length;
  return { nodes: four, height, goal: d.goal };
}

/* ---------------------------------------------------------------- drawing on the video */
// 3.6: the broadcast look (annpaint.js) laid in by the ground renderer (annrender.js). opts.hits (only for the live
// overlay): clickable areas of each annotation, for selecting and editing. opts.frame: the picture under the
// annotations (the video, or a frame of it) – players are keyed in front of what lies on the grass with it, and the
// highlight / magnifier / ghost show him
const ANN_PAINT = { zone: 'apZoneP', run: 'apRunP', link: 'apLinksP', chain: 'apLinksP', offside: 'apOffsideP', backline: 'apBackP',
  spot: 'apSpotP', label: 'apTagP', zoom: 'annZoomNone', ring: 'apRingP', glow: 'apGlowP', lens: 'apLensP', speed: 'apSpeedP', ghost: 'apGhostP', vision: 'apVisionP', arrow: 'apArrowP',
  shape: 'apShapeP', caption: 'apCaptionP', board: 'apBoardP', stop: 'apStopP', slow: 'apStopP',
  scan: 'apScanP', passes: 'apPassesP', pressure: 'apPressureP', cover: 'apCoverP', space: 'apSpaceP', shot: 'apShotP', freekick: 'apFreeKickP', pitch: 'apPitchP', timer: 'apTimerP', balltrail: 'apBallTrailP' };
const ANN_NEEDS_PLAYER = new Set(['spot', 'label', 'ring', 'glow', 'lens', 'speed', 'ghost', 'vision', 'scan', 'passes', 'pressure', 'cover', 'shot']);
// the order things are laid on the picture (lowest first): grids and cells under everything, labels and clocks on top
const ANN_ORDER = { pitch: -0.6, space: -0.4, zone: 0, shape: 0.5, offside: 1, cover: 1.2, freekick: 1.3, shot: 1.4, vision: 1.5, scan: 1.55, passes: 1.8, pressure: 1.9, chain: 2, backline: 2, link: 3,
  arrow: 3.5, run: 4, balltrail: 4.2, ghost: 4.5, ring: 4.8, spot: 5, speed: 5.5, glow: 5.8, label: 6, lens: 7, caption: 8, timer: 8.5 };
function annZoomNone() { /* the zoom is the whole picture (annDrawZoomed) */ }
function drawAnnotations(ctx, W, H, t, opts = {}) {
  // opts.layer: only what lies in the picture ('pic') or only what stands on the screen ('screen': scoreboard, boards …)
  const list = opts.layer ? annActive(t).filter(a => ANN_SCREEN.has(a.type) === (opts.layer === 'screen')) : annActive(t); if (!list.length) return 0;
  // 🎥 zoom (3.5): the picture and everything on it, closer – drawn as a whole on top of the video
  const zoom = !opts.noZoom && opts.frame && frameW(opts.frame) ? annZoomAt(list, t, W, H) : null;
  if (zoom) return annDrawZoomed(ctx, W, H, t, opts, zoom);
  const R = arBegin(W, H, t, opts.frame);
  const clk = opts.clk != null ? opts.clk : annClock(t), fs = Math.max(11, Math.round(H * 0.026)), lw = Math.max(2, W * 0.0028);
  const order = ANN_ORDER;
  const sel = [];
  list.slice().sort((a, b) => (order[a.type] || 0) - (order[b.type] || 0)).forEach(a => {
    const al = annAlpha(a, t), col = a.color || '#ffd23b', hit = opts.hits ? { id: a.id, shapes: [] } : null;
    [R.tx, R.kx].forEach(c => { c.save(); c.globalAlpha = al; c.lineCap = 'round'; c.lineJoin = 'round'; });
    try {
      const S = { R, G: R.G, ctx: R.tx, a, t, clk, col, fs, lw, hit, frame: R.frame, W, H, al };
      const fn = window[ANN_PAINT[a.type]];
      if (ANN_NEEDS_PLAYER.has(a.type)) { const tk = annTrack(a.tracks[0]); if (tk && annPos(tk, t)) { S.tk = tk; fn(S); } }
      else if (fn) fn(S);
    } catch (e) { if (!annDrawAnnotationsWarned) { annDrawAnnotationsWarned = true; console.error('annotation', a.type, e); } }
    [R.tx, R.kx].forEach(c => c.restore());
    if (hit && hit.shapes.length) opts.hits.push(hit);
    if (opts.sel === a.id && hit) sel.push(hit);
  });
  arFinish(R, ctx);
  sel.forEach(h => annSelOutline(ctx, h, W, lw));
  return list.length;
}
let annDrawAnnotationsWarned = false;
// the white dashed outline of the selected annotation, with handles on a zone
function annSelOutline(ctx, hit, W, lw) {
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, lw * 0.8); ctx.setLineDash([lw * 3, lw * 2]); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 4;
  hit.shapes.forEach(s => {
    if (s.k === 'poly') { polyPath(ctx, s.P, s.open); ctx.stroke(); }
    else if (s.k === 'circle') { ctx.beginPath(); ctx.arc(s.x, s.y, s.r + lw * 2, 0, Math.PI * 2); ctx.stroke(); }
    else if (s.k === 'rect') { ctx.strokeRect(s.x - 3, s.y - 3, s.w + 6, s.h + 6); }
  });
  ctx.setLineDash([]);
  // handles: white discs with a dark rim (corners, sides or points of a zone)
  (hit.handles || []).forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, lw * 2.3, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = Math.max(1.2, lw * 0.6); ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.stroke(); });
  ctx.restore();
}
function annZoneCorners(a) { const [x0, y0, x1, y1] = a.zone; return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }

/* ---------------------------------------------------------------- 3.7: zone shapes (as in LiveTag) */
// A zone is a rectangle, circle / oval, diamond or hexagon in a box (zone: pitch metres, img: picture 0–1), or a
// triangle, polygon or free outline through points (poly: metres, ipoly: picture) – on the grass, in perspective.
const ANN_ZSHAPES = {
  rect: { icon: '▭', name: 'Rectangle', hint: 'Drag from one corner of the zone to the opposite corner – it lies on the grass and stays there when the camera moves.' },
  rounded: { icon: '▢', name: 'Rounded box', hint: 'Drag from one corner of the box to the opposite corner – a rectangle with round corners.' },
  ellipse: { icon: '○', name: 'Circle', hint: 'Press in the middle of the circle and drag out to its edge (its radius, in metres). Select it and drag its handles to make it oval.' },
  tri: { icon: '△', name: 'Triangle', hint: 'Click the three corners of the triangle on the pitch.' },
  diamond: { icon: '◇', name: 'Diamond', hint: 'Drag from one corner of the diamond’s box to the opposite corner.' },
  hex: { icon: '⬡', name: 'Hexagon', hint: 'Drag from one corner of the hexagon’s box to the opposite corner.' },
  poly: { icon: '⬠', name: 'Polygon', hint: 'Click the corners one after another – Enter, a double-click or a click on the first corner finishes it; Backspace takes the last corner back, Esc starts again.' },
  free: { icon: '✎', name: 'Free shape', hint: 'Draw the outline with the mouse: press, draw round the area, let go.' }
};
const annZShape = a => ANN_ZSHAPES[a.shape] ? a.shape : (a.poly || a.ipoly) ? 'poly' : 'rect';
const annZoneImg = a => !(a.zone || a.poly);
// the outline of a zone in its own coordinates (n points round a circle / oval)
function annZoneOutline(a, n = 96) {
  const sh = annZShape(a), pts = a.poly || a.ipoly;
  if (pts) return pts.length >= 3 ? { P: pts.map(p => [p[0], p[1]]), img: !a.poly, sh } : null;
  const b = a.zone || a.img; if (!b) return null;
  const [x0, y0, x1, y1] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  let P;
  if (sh === 'ellipse') { P = []; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; P.push([cx + Math.cos(an) * rx, cy + Math.sin(an) * ry]); } }
  else if (sh === 'diamond') P = [[cx, y0], [x1, cy], [cx, y1], [x0, cy]];
  else if (sh === 'rounded') {
    // 4.2: round corners, a third of the shorter side
    const r = Math.min(rx, ry) * 0.66, m = 8; P = [];
    [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]].forEach(([qx, qy, a0]) => { for (let i = 0; i <= m; i++) { const an = a0 + i / m * Math.PI / 2; P.push([qx + Math.cos(an) * r, qy + Math.sin(an) * r]); } });
  }
  else if (sh === 'hex') P = [[x0, cy], [x0 + rx * 0.5, y0], [x1 - rx * 0.5, y0], [x1, cy], [x1 - rx * 0.5, y1], [x0 + rx * 0.5, y1]];
  else P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return { P, img: !a.zone, sh };
}
// the handles of a selected zone and what dragging each one changes: the corners of a rectangle, the four sides of a
// circle / diamond / hexagon box, the corners of a triangle or polygon (a free shape is only moved)
function annZoneHandles(a) {
  const sh = annZShape(a), pts = a.poly || a.ipoly;
  if (pts) return sh === 'free' ? [] : pts.map((p, i) => ({ p, v: i }));
  const b = a.zone || a.img; if (!b) return [];
  const [x0, y0, x1, y1] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (sh === 'rect' || sh === 'rounded') return [{ p: [x0, y0], xi: 0, yi: 1 }, { p: [x1, y0], xi: 2, yi: 1 }, { p: [x1, y1], xi: 2, yi: 3 }, { p: [x0, y1], xi: 0, yi: 3 }];
  return [{ p: [x1, cy], xi: 2 }, { p: [cx, y1], yi: 3 }, { p: [x0, cy], xi: 0 }, { p: [cx, y0], yi: 1 }];
}
// the middle of an outline: the centre of its area (the mean of its points when it has none)
function annPolyCentre(P) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const f = P[j][0] * P[i][1] - P[i][0] * P[j][1]; A += f; cx += (P[j][0] + P[i][0]) * f; cy += (P[j][1] + P[i][1]) * f; }
  if (Math.abs(A) < 1e-9) return [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
  return [cx / (3 * A), cy / (3 * A)];
}
const annPolyArea = P => { let A = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) A += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(A) / 2; };
// fewer points on a drawn outline (Douglas–Peucker; eps in its own units). A closed outline (it ends where it began)
// is cut at its point farthest from the start, and both halves are simplified
function annSimplify(P, eps) {
  if (P.length < 4) return P.slice();
  const f = P[0], l = P[P.length - 1];
  if (Math.hypot(l[0] - f[0], l[1] - f[1]) < eps * 4) {
    let far = 1, fd = 0; P.forEach((q, i) => { const d = Math.hypot(q[0] - f[0], q[1] - f[1]); if (d > fd) { fd = d; far = i; } });
    const a = annSimplify(P.slice(0, far + 1), eps), b = annSimplify(P.slice(far), eps);
    const out = a.concat(b.slice(1));
    const e = out[out.length - 1]; if (out.length > 3 && Math.hypot(e[0] - f[0], e[1] - f[1]) < eps * 4) out.pop();
    return out;
  }
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [i, j] = st.pop(), A = P[i], B = P[j], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1e-9;
    let best = -1, bd = 0;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((P[k][0] - A[0]) * dy - (P[k][1] - A[1]) * dx) / l; if (d > bd) { bd = d; best = k; } }
    if (best > 0 && bd > eps) { keep[best] = 1; st.push([i, best], [best, j]); }
  }
  return P.filter((_, i) => keep[i]);
}
// the fields of a new zone from the points given: pitch metres, or picture coordinates (img) without a calibration
function annZoneFields(sh, pts, img) {
  const r = v => Math.round(v * (img ? 1000 : 10)) / (img ? 1000 : 10);
  if (sh === 'tri' || sh === 'poly' || sh === 'free') { const P = pts.map(p => [r(p[0]), r(p[1])]); return img ? { shape: sh, ipoly: P } : { shape: sh, poly: P }; }
  let box;
  if (sh === 'ellipse') {
    const [c, e] = pts;
    // round in the picture without a calibration, round on the grass (in metres) with one
    if (img) { const ar = (annView.width / annView.height) || 16 / 9, d = Math.hypot((e[0] - c[0]) * ar, e[1] - c[1]); box = [c[0] - d / ar, c[1] - d, c[0] + d / ar, c[1] + d]; }
    else { const d = Math.hypot(e[0] - c[0], e[1] - c[1]); box = [c[0] - d, c[1] - d, c[0] + d, c[1] + d]; }
  } else { const [p, q] = pts; box = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; }
  box = box.map(r);
  return img ? { shape: sh, img: box } : { shape: sh, zone: box };
}
// is a new zone big enough to be one? (metres, or picture units)
function annZoneOK(f) {
  const Z = annZoneOutline(f); if (!Z) return false;
  const A = annPolyArea(Z.P);
  return Z.img ? A > 0.0004 : A > 1.5;
}
// the shape buttons under the tools
function annShapeBtns() {
  $$('#annBar [data-zshape]').forEach(b => b.classList.toggle('on', Ann.tool === 'zone' && b.dataset.zshape === Ann.zshape));
  const zb = $('#annBar [data-ann="zone"] span'); if (zb) zb.textContent = ANN_ZSHAPES[Ann.zshape].icon;
}
function annSetZoneShape(sh) {
  if (!ANN_ZSHAPES[sh]) return;
  Ann.zshape = sh; Ann.zpts = null; Ann.drag = null; Ann.cursorPt = null;
  if (typeof A3 !== 'undefined') { A3.zpts = null; A3.zoneDrag = null; if (typeof V3 !== 'undefined') V3.dirty = true; }
  if (Ann.tool !== 'zone') annSetTool('zone'); else { annShapeBtns(); $('#annHint').textContent = ANN_ZSHAPES[sh].hint; paintAnnotations(); }
}

/* ---------------------------------------------------------------- the 2D pitch (SVG, metres) */
function annSvg(t) {
  const list = annActive(t); if (!list.length) return '';
  const clk = annClock(t), { L, W } = pitchDims(); let s = '';
  // 3.7: bands with a dark rim (as on the video), rings on the players, the metres in bold with a dark edge
  const lines = (pts, col, dash, labels, rings = true) => {
    let rim = '', band = '', txt = '', ring = '';
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k], B = pts[k + 1], d = Math.hypot(A[0] - B[0], A[1] - B[1]), c = `x1="${A[0].toFixed(2)}" y1="${A[1].toFixed(2)}" x2="${B[0].toFixed(2)}" y2="${B[1].toFixed(2)}"`;
      rim += `<line ${c} stroke="${col}" stroke-opacity=".22" stroke-width="1.7" stroke-linecap="round"/>`;
      band += `<line ${c} stroke="${col}" stroke-width=".6" stroke-linecap="round" ${dash ? 'stroke-dasharray="1.3 .8"' : ''}/><line ${c} stroke="#ffffff" stroke-opacity=".75" stroke-width=".16" stroke-linecap="round" ${dash ? 'stroke-dasharray="1.3 .8"' : ''}/>`;
      if (labels) txt += `<text x="${((A[0] + B[0]) / 2).toFixed(2)}" y="${((A[1] + B[1]) / 2 - 1).toFixed(2)}" font-size="2.2" text-anchor="middle" fill="#fff" font-weight="700" stroke="#000" stroke-width=".45" paint-order="stroke">${fmtM(d)}</text>`;
    }
    if (rings) pts.forEach(m => { ring += `<circle cx="${m[0].toFixed(2)}" cy="${m[1].toFixed(2)}" r="2.6" fill="${col}" fill-opacity=".14"/><circle cx="${m[0].toFixed(2)}" cy="${m[1].toFixed(2)}" r="2.4" fill="none" stroke="${col}" stroke-width=".42"/>`; });
    return rim + band + ring + txt;
  };
  list.forEach(a => {
    const al = annAlpha(a, t).toFixed(2), col = esc(a.color || '#ffd23b');
    if (ANN_FX_TYPES.has(a.type)) { s += annSvgFx(a, t, al, col); return; }
    if (a.type === 'zone' && (a.zone || a.poly)) {
      // 3.7: any shape, striped / gridded / flat like on the video, a dark rim under the coloured edge
      const Z = annZoneOutline(a); if (!Z || Z.img) return;
      const pts = Z.P.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' '), C = annPolyCentre(Z.P), area = annOpt(a, 'area'), edge = annOpt(a, 'edge'), pid = 'zp' + String(a.id).replace(/[^\w-]/g, '');
      const pat = area === 'hatch' || area === 'grid' ? `<defs><pattern id="${pid}" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width=".55" height="1.6" fill="${col}" fill-opacity=".75"/>${area === 'grid' ? '<rect width="1.6" height=".18" fill="' + col + '" fill-opacity=".75"/>' : ''}</pattern></defs>` : '';
      s += `<g opacity="${al}">${pat}<polygon points="${pts}" fill="${col}" fill-opacity="${area === 'flat' ? 0.38 : area === 'none' ? 0 : 0.14}"/>${pat ? `<polygon points="${pts}" fill="url(#${pid})"/>` : ''}`
        + (edge !== 'none' ? `<polygon points="${pts}" fill="none" stroke="${col}" stroke-opacity=".25" stroke-width="1.4" stroke-linejoin="round"/><polygon points="${pts}" fill="none" stroke="${col}" stroke-width=".45" stroke-linejoin="round" ${edge === 'dashed' ? 'stroke-dasharray="1.6 1"' : ''}/>` : '')
        + (a.text ? `<text x="${C[0].toFixed(2)}" y="${(C[1] + 0.85).toFixed(2)}" font-size="2.5" text-anchor="middle" fill="#fff" font-weight="700" stroke="#000" stroke-width=".4" paint-order="stroke">${esc(a.text)}</text>` : '') + '</g>';
      return;
    }
    if (a.type === 'offside') {
      const o = annOffside(a, t); if (!o) return;
      s += `<g opacity="${al}"><rect x="${(o.x - 0.35).toFixed(2)}" y="0" width=".7" height="${W}" fill="${col}" fill-opacity=".35"/><line x1="${o.x.toFixed(2)}" y1="0" x2="${o.x.toFixed(2)}" y2="${W}" stroke="${col}" stroke-width=".35"/><text x="${o.x.toFixed(2)}" y="${(W - 1).toFixed(2)}" font-size="1.9" text-anchor="middle" fill="${col}" font-weight="700" stroke="#000" stroke-width=".3" paint-order="stroke">offside</text></g>`;
      return;
    }
    if (a.type === 'backline') {
      const b = annBackLine(a, t); if (!b) return;
      const pts = b.nodes.map(o => o.p.m);
      s += `<g opacity="${al}">${lines(pts, col, false, true)}</g>`;
      return;
    }
    if (a.type === 'run') {
      const p = annRunPath(a); if (!p) return; const m = p.filter(q => q.m).map(q => q.m); if (m.length < 2) return;
      const e = m[m.length - 1], b = m[Math.max(0, m.length - 4)], ang = Math.atan2(e[1] - b[1], e[0] - b[0]);
      const hd = [[e[0] + Math.cos(ang) * 1.2, e[1] + Math.sin(ang) * 1.2], [e[0] + Math.cos(ang + 2.5) * 1.6, e[1] + Math.sin(ang + 2.5) * 1.6], [e[0] + Math.cos(ang - 2.5) * 1.6, e[1] + Math.sin(ang - 2.5) * 1.6]];
      s += `<g opacity="${al}"><path d="M${m.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join('L')}" fill="none" stroke="${col}" stroke-width=".55" stroke-linecap="round"/><path d="M${hd.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join('L')}Z" fill="${col}"/></g>`;
      return;
    }
    const ms = a.tracks.map(id => { const p = annPos(annTrack(id), t); return p && p.m ? p.m : null; });
    if (a.type === 'spot' || a.type === 'label') {
      const m = ms[0]; if (!m) return;
      const ph = (clk * 0.9) % 1;
      s += `<g opacity="${al}">${a.type === 'spot' ? `<circle cx="${m[0].toFixed(2)}" cy="${m[1].toFixed(2)}" r="3.2" fill="${col}" fill-opacity=".28" stroke="${col}" stroke-width=".45"/><circle cx="${m[0].toFixed(2)}" cy="${m[1].toFixed(2)}" r="${(3.2 + ph * 3).toFixed(2)}" fill="none" stroke="${col}" stroke-opacity="${(1 - ph).toFixed(2)}" stroke-width=".3"/>` : ''}
        ${a.type === 'label' || a.text ? `<text x="${m[0].toFixed(2)}" y="${(m[1] - 3.4).toFixed(2)}" font-size="2.1" text-anchor="middle" fill="${col}" font-weight="700" stroke="#000" stroke-width=".35" paint-order="stroke">${esc(a.text || trackLabel(annTrack(a.tracks[0])))}</text>` : ''}</g>`;
      return;
    }
    const pts = ms.filter(Boolean); if (pts.length < 2) return;
    const fill = a.type === 'chain' && a.fill && pts.length >= 3 ? `<polygon points="${pts.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ')}" fill="${col}" fill-opacity=".15"/>` : '';
    s += `<g opacity="${al}">${fill}${lines(pts, col, a.type === 'link', a.type === 'link' || pts.length <= 6)}</g>`;
  });
  return s;
}

/* ---------------------------------------------------------------- the live overlay on the video */
function annPlace() {
  const r = frameRect(), c = annView;
  c.style.left = r.left + 'px'; c.style.top = r.top + 'px'; c.style.width = r.w + 'px'; c.style.height = r.h + 'px';
  const w = Math.round(r.w * devicePixelRatio), h = Math.round(r.h * devicePixelRatio);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
}
function paintAnnotations() {
  if (!hasVideo()) { annView.classList.add('hidden'); return; }
  const t = typeof shownTime === 'function' ? shownTime() : video.currentTime, any = Ann.on || annActive(t).length;
  annView.classList.toggle('hidden', !any);
  if (!any) return;
  // palette open but tracking mode on and no tool chosen: the clicks belong to the tracking layer underneath
  annView.classList.toggle('live', Ann.on && !(typeof TR !== 'undefined' && TR.on && !Ann.tool && !Ann.fix));
  annPlace();
  const ctx = annView.getContext('2d'), W = annView.width, H = annView.height; ctx.clearRect(0, 0, W, H);
  Ann.hits = [];
  Ann.zoomed = video.readyState >= 2 ? annZoomAt(annActive(t), t, W, H) : null;
  drawAnnotations(ctx, W, H, t, { hits: Ann.hits, sel: Ann.sel, frame: video.readyState >= 2 ? video : null });
  if (!Ann.on) return;
  ctx.save(); const z = Ann.zoomed; if (z) ctx.setTransform(W / z.cw, 0, 0, H / z.ch, -z.x0 * W / z.cw, -z.y0 * H / z.ch);   // what the hand is drawing lies on the zoomed picture too
  try { paintAuthoring(ctx, W, H, t); } finally { ctx.restore(); }
}
// what is being made: the player under the mouse, the players picked, the shape or line that is drawn
function paintAuthoring(ctx, W, H, t) {
  const fs = Math.max(11, Math.round(H * 0.022));
  // 3.5: where the players of the selected annotation run (check the tracking), the boxes on everyone
  const selA = Ann.sel && annById(Ann.sel), fixA = Ann.fix && annById(Ann.fix.id);
  if (fixA || (selA && !Ann.tool && video.paused)) { const a = fixA || selA; annTrails(ctx, W, H, t, Ann.fix && Ann.fix.tk ? [Ann.fix.tk] : a.tracks || [], [a.t0, a.t1]); }
  const show = typeof Show !== 'undefined' && Show.on; if (!show && typeof pickWanted === 'function' && pickWanted()) drawPickBoxes(ctx, W, H, { picked: Ann.picks.concat(Ann.stage ? Ann.stage.tracks : []) });
  // authoring: the player under the mouse, the players picked so far and the zone being dragged
  const ring = (id, label, dashed) => { const p = annPos(annTrack(id), t); if (!p) return; ctx.save(); ctx.strokeStyle = Ann.color; ctx.lineWidth = 3; if (dashed) ctx.setLineDash([5, 4]); ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 4; ctx.beginPath(); ctx.arc(p.x * W, p.y * H - W * 0.006, Math.max(14, W / 70), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); if (label) annPill(ctx, p.x * W, p.y * H - Math.max(30, W / 36), label, Ann.color, fs, !dashed); };
  if (!show && Ann.tool && Ann.tool !== 'zone' && Ann.hover && !Ann.picks.includes(Ann.hover)) { const tk = annTrack(Ann.hover); if (tk) ring(Ann.hover, (ANN_TEAM_TYPES.has(Ann.tool) ? teamName(tk.team) + ' · ' : '') + trackLabel(tk), false); }
  Ann.picks.forEach((id, i) => ring(id, String(i + 1), true));
  if (Ann.stage) Ann.stage.tracks.forEach(id => ring(id, '✓', true));
  // the spot being chosen (ghost / vision): a line from the player to the mouse
  if (Ann.stage && Ann.stage.where && Ann.cursorPt) { const p = annPos(annTrack(Ann.stage.tracks[0]), t); if (p) { ctx.save(); ctx.strokeStyle = Ann.color; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(p.x * W, p.y * H); ctx.lineTo(Ann.cursorPt[0] * W, Ann.cursorPt[1] * H); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(Ann.cursorPt[0] * W, Ann.cursorPt[1] * H, Math.max(8, W / 140), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } }
  // 5.0: an arrow and the pen show what they will be while they are drawn
  if (Ann.drag && (Ann.drag.type === 'arrow' || Ann.drag.type === 'pen')) { const d = Ann.drag, r = annView.getBoundingClientRect(), P = d.path ? swSmooth(d.path.map(q => [q[0] * r.width, q[1] * r.height])).map(q => [q[0] / r.width, q[1] / r.height]) : [[d.x0, d.y0], [d.x1, d.y1]]; if (Math.hypot((d.x1 - d.x0) * r.width, (d.y1 - d.y0) * r.height) > 6 || (d.path && d.path.length > 4)) annDrawTemp(ctx, W, H, t, [{ type: d.type, pts: P.map(q => annStorePoint(q[0], q[1], t)), opt: d.type === 'pen' ? { end: 'line' } : undefined }]); }
  else if (Ann.tool === 'zone' && (Ann.drag || (Ann.zpts && Ann.zpts.length))) annZonePreview(ctx, W, H, t);
  if (show) showPaint(ctx, W, H, t);
}
// 5.0: graphics that are only on the screen (a preview, the ring under the mouse): drawn as the real ones, never stored
function annDrawTemp(ctx, W, H, t, list, al = 1) {
  const keep = TR.anns; list.forEach((a, i) => { a.id = 'tmp' + i; ANN_BORN.set(a.id, -1e9); });
  try { TR.anns = list.map(a => Object.assign({ tracks: [], text: '', color: Ann.color, t0: t, t1: t }, a)); ctx.save(); ctx.globalAlpha = al; drawAnnotations(ctx, W, H, t, { frame: video.readyState >= 2 ? video : null, noZoom: true }); ctx.restore(); } finally { TR.anns = keep; }
}
// the run of players over a time span, moved into this picture's camera position: past dim, still to come bright,
// guessed stretches dashed, small dots every half second (3.5: to check and fix the tracking)
function annTrails(ctx, W, H, t, ids, span) {
  const ct = TR.camera && TR.camera.length ? camAt(t) : null, lw = Math.max(1.5, W / 900);
  ids.forEach(id => {
    const tk = annTrack(id); if (!tk) return;
    const col = trackColor(tk), pts = [];
    for (let s = span[0]; s <= span[1] + 1e-6; s += 0.08) {
      const q = posAt(tk, s); if (!q || q.kind === 'status' || q.x == null) { pts.push(null); continue; }
      let x = q.x, y = q.y;
      if (ct) { const cs = camAt(s); if (cs && cs.seg === ct.seg) [x, y] = camMove(x, y, cs, ct); else { pts.push(null); continue; } }
      pts.push({ s, x: x * W, y: y * H, est: isEstimate(q), check: !!q.check });
    }
    ctx.save(); ctx.lineCap = 'round';
    for (let k = 1; k < pts.length; k++) {
      const A = pts[k - 1], B = pts[k]; if (!A || !B) continue;
      ctx.globalAlpha = B.s <= t ? 0.45 : 0.95; ctx.setLineDash(A.est || B.est ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineWidth = lw * 3.2; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke(); ctx.lineWidth = lw * 1.6; ctx.strokeStyle = col; ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    pts.forEach(q => { if (!q || Math.abs(q.s / 0.5 - Math.round(q.s / 0.5)) > 0.08) return; ctx.beginPath(); ctx.arc(q.x, q.y, lw * (q.check ? 3.2 : 2), 0, Math.PI * 2); ctx.fillStyle = q.check ? '#f5b041' : col; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#000'; ctx.stroke(); });
    ctx.restore();
  });
}
// keep the effects moving while the video is paused
function annLoop() {
  Ann.raf = 0;
  if (!hasVideo() || !video.paused || Ann.exporting || STOP.cur) return;
  if (!Ann.on && !annActive(video.currentTime).length) return;
  paintAnnotations();
  if (!$('#pitch2d').classList.contains('hidden')) render2D(true);
  Ann.raf = requestAnimationFrame(() => setTimeout(annLoop, 33));
}
function annKick() { if (!Ann.raf) Ann.raf = requestAnimationFrame(annLoop); }

/* ---------------------------------------------------------------- authoring */
// 5.0: the tools stand on four pages (player, pitch, analysis, TV)
function annPage(id) { $$('#annBar .apage').forEach(p => p.classList.toggle('hidden', p.dataset.apage !== id)); $$('#annBar [data-apg]').forEach(b => b.classList.toggle('on', b.dataset.apg === id)); try { localStorage.setItem('tq_annpage', id); } catch (e) { /* ignore */ } }
function annToolPage(tool) { const b = $(`#annBar .apage [data-ann="${tool}"]`), p = b && b.closest('.apage'); if (p && p.classList.contains('hidden')) annPage(p.dataset.apage); }
$$('#annBar [data-apg]').forEach(b => b.addEventListener('click', () => annPage(b.dataset.apg)));
try { const v = localStorage.getItem('tq_annpage'); if (v && $(`#annBar [data-apage="${v}"]`)) annPage(v); } catch (e) { /* the first page */ }
function annSetTool(tool) {
  if (tool) annToolPage(tool);
  // 5.0: ⏸ and 🐌 are made at once, at this moment
  if (tool && ANN_TYPES[tool] && ANN_TYPES[tool].now) { if (tool === 'stop') annAddStop(); else if (tool === 'slow') annAddSlow(); else { if (Ann.tool) annSetTool(null); swAdd(tool); } return; }
  Ann.tool = Ann.tool === tool ? null : tool; Ann.picks = []; Ann.drag = null; Ann.stage = null; Ann.fix = null; Ann.cursorPt = null; Ann.zpts = null;
  if (typeof A3 !== 'undefined') { A3.zpts = null; A3.zoneDrag = null; }
  if (Ann.tool) annSelect(null);
  $$('#annBar [data-ann]').forEach(b => b.classList.toggle('on', b.dataset.ann === Ann.tool));
  annShapeBtns();
  $('#annDone').classList.toggle('hidden', Ann.tool !== 'chain');
  annView.classList.toggle('edit', !!Ann.tool);
  $('#annHint').textContent = Ann.tool === 'zone' ? ANN_ZSHAPES[Ann.zshape].hint : Ann.tool ? ANN_TYPES[Ann.tool].hint + (ANN_TYPES[Ann.tool].picks > 0 ? ' A player without a track (dashed box) is tracked from here when you click him.' : '') : 'Choose what to add, then click the players on the video (or in the 3D view) – or say / type it: “spotlight 9”, “highlight 4”, “distance 9 and 4”, “offside line away”. Click an annotation to select it: colour, ⚙ style, 🎯 fix tracking, longer / shorter, delete – drag a zone or its corners.';
  if (Ann.tool && hasVideo()) video.pause();
  if (typeof pickRefresh === 'function') pickRefresh(true);
  paintAnnotations(); if (typeof V3 !== 'undefined') V3.dirty = true;
}
function annOpen() {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return; }
  if (!TR.tracks.some(tk => tk.kind === 'player' && tk.points.length)) toast('No tracked players yet – choose a tool and click a player’s box: he is tracked from there (🤖 Auto-detect tracks everyone). Zones work anyway.', 'info', 5000);
  if (typeof Draw !== 'undefined' && Draw.editing) Draw.close();
  if (!Ann.on && typeof Voice !== 'undefined') setTimeout(() => Voice.refreshVocabulary(), 0);   // + the words of the new kinds
  Ann.on = true; $('#annBar').classList.remove('hidden'); $('#annInfo').classList.remove('hidden'); $('#btnAnn').classList.add('on'); annView.classList.add('live');
  annSetTool(null); annCount(); paintAnnotations(); annKick();
  if (typeof paintTracking === 'function') paintTracking(true);
  ANN_SHOW.forEach(f => f());
}
function annClose() { if (Ann.on && typeof Voice !== 'undefined') setTimeout(() => Voice.refreshVocabulary(), 0); Ann.on = false; Ann.tool = null; Ann.picks = []; Ann.drag = null; Ann.hover = null; Ann.stage = null; Ann.fix = null; annSelect(null); $('#annBar').classList.add('hidden'); $('#annInfo').classList.add('hidden'); $('#annPop').classList.add('hidden'); $('#btnAnn').classList.remove('on'); annView.classList.remove('edit', 'live'); paintAnnotations(); if (typeof paintTracking === 'function') paintTracking(true); }
function annCount() { $('#annN').textContent = (TR.anns || []).length; }
function annEnd(t0) {
  const v = $('#annDur').value;
  if ($('#annDurOut').classList.contains('on') && clipIO.out != null && clipIO.out > t0 + 0.3) return clipIO.out;
  return Math.min(video.duration || t0 + 4, t0 + (Number(v) || 4));
}
// 5.1: any number of seconds, remembered
const annSec = (v, d) => { v = Number(v); return v > 0 ? clamp(Math.round(v * 10) / 10, 0.5, 600) : d; };
$('#annDur').onchange = e => { e.target.value = annSec(e.target.value, 4); $('#annDurOut').classList.remove('on'); try { localStorage.setItem('tq_anndur', e.target.value); } catch (err) { /* ignore */ } };
$('#annDur').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); };
$('#annDurOut').onclick = e => { const b = e.currentTarget; b.classList.toggle('on'); b.blur(); if (b.classList.contains('on') && clipIO.out == null) toast('Set the Out point of the clip first (O) – until then a graphic stays ' + $('#annDur').value + ' s', 'info', 3200); };
try { const v = localStorage.getItem('tq_anndur'); if (v) $('#annDur').value = annSec(v, 4); } catch (e) { /* default */ }
function annChanged() { markDirty(); autosave(); annCount(); paintAnnotations(); if (typeof render2D === 'function') render2D(true); if (typeof V3 !== 'undefined') V3.dirty = true; annKick(); annSelBar(); }
function annAdd(a) {
  if (!(typeof Show !== 'undefined' && Show.on)) checkpoint();
  TR.anns = TR.anns || [];
  const t0 = annNow();
  const x = Object.assign({ id: uid(), t0, t1: Math.round(annEnd(t0) * 1000) / 1000, color: Ann.color, text: '' }, a);
  const show = typeof Show !== 'undefined' && Show.on; if (show) showAdded(x);   // 🎤 made in the show: for the moment
  TR.anns.push(x); ANN_BORN.set(x.id, x.type === 'pen' ? -1e9 : performance.now());   // what the hand has just drawn is there already
  if (show) { paintAnnotations(); annKick(); return x; }
  annChanged();
  toast(`${annIcon(x)} ${ANN_TYPES[x.type].name} added: ${annName(x)} · ${fmtTime(x.t0)}–${fmtTime(x.t1)}`, 'ok', 2500);
  return x;
}
// a player was picked (on the video or in the 3D view)
async function annPickTrack(tk) {
  if (!Ann.on || !Ann.tool || Ann.tool === 'zone' || !tk) return false;
  const T = ANN_TYPES[Ann.tool];
  if (ANN_TEAM_TYPES.has(Ann.tool)) {
    if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) { toast('Click a player of one of the two teams', 'bad', 2000); return true; }
    if ((Ann.tool === 'offside' || Ann.tool === 'shape' || ANN_NEEDS_CAL.has(Ann.tool)) && !TR.cals.some(c => c.type !== 'none')) { toast(`The ${ANN_TYPES[Ann.tool].name.toLowerCase()} needs the pitch calibration`, 'bad', 3000); return true; }
    annAdd({ type: Ann.tool, tracks: [tk.id], team: tk.team, text: '' });
    return true;
  }
  // 4.2: the analysis graphics are worked out in metres, from a player of one of the teams
  if (ANN_NEEDS_CAL.has(Ann.tool) && !TR.cals.some(c => c.type !== 'none')) { toast(`${T.icon} ${T.name} needs the pitch calibration`, 'bad', 3200); return true; }
  if (ANN_TEAM_PICK.has(Ann.tool) && !Ann.picks.length && (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away'))) { toast('Click a player of one of the two teams', 'bad', 2000); return true; }
  if (T.click) { annClickAddAt(Ann.tool, null, tk, null); return true; }
  if (Ann.picks.includes(tk.id)) { Ann.picks = Ann.picks.filter(id => id !== tk.id); paintAnnotations(); return true; }
  Ann.picks.push(tk.id); paintAnnotations(); if (typeof V3 !== 'undefined') V3.dirty = true;
  annEnsureFollow(tk);
  if (Ann.picks.length >= T.picks) {
    const tracks = Ann.picks.slice(); Ann.picks = [];
    // ghost / vision: now the spot (or the player he looks at)
    if (T.where) { Ann.stage = { tracks, where: true }; $('#annHint').textContent = T.where; paintAnnotations(); return true; }
    let text = '';
    if (Ann.tool === 'label' && !(typeof Show !== 'undefined' && Show.on)) { text = await Dlg.ask('Name tag', 'Text on the tag (leave as it is for the player’s name):', trackLabel(tk)); if (text == null) { paintAnnotations(); return true; } if (text === trackLabel(tk)) text = ''; }
    annAdd({ type: Ann.tool, tracks, text });
  } else $('#annHint').textContent = `${T.hint}  (${Ann.picks.length} picked)`;
  return true;
}
// 3.5: a player picked for a drawing is followed from here when his track does not reach to its end yet
function annEnsureFollow(tk, dur) {
  if (typeof pickEnsureFollowed !== 'function' || !tk || tk.kind === 'ball') return false;
  const t0 = video.currentTime;
  return pickEnsureFollowed(tk, t0, dur != null ? dur : annEnd(t0) - t0, 'ann');
}
// the player under the mouse: his AI box first (a player without a track gets one), otherwise the nearest marker
function annPlayerAt(e, create = true) {
  const m = annMouse(e), t = video.currentTime;
  const bi = typeof pickBoxAt === 'function' ? pickBoxAt(m.x, m.y) : -1;
  if (bi >= 0) {
    const b = pickBoxes()[bi]; let tk = pickTrackOf(b, t);
    if (!tk && create) {
      checkpoint(); tk = pickNewTrack(b, t); autosave(); if (typeof renderTrackTab === 'function') renderTrackTab();
      toast(`👥 ${trackLabel(tk)} (${teamName(tk.team)}) is tracked from here – a new track`, 'ok', 2400);
    }
    if (tk) return tk;
  }
  return annHit(e).tk;
}
// the second click of a ghost (where he should be), a vision cone / scan (where he looks: a spot or a player) or a
// cover shadow (the player on the ball, or where the ball is)
async function annWhereClick(e) {
  const st = Ann.stage, m = annMouse(e), t = video.currentTime, type = Ann.tool;
  let target = null;
  if (ANN_WHERE_PLAYER.has(type)) { const tk2 = annPlayerAt(e, true); if (tk2 && tk2.id !== st.tracks[0]) target = tk2; }
  Ann.stage = null; Ann.cursorPt = null;
  if (target) { annEnsureFollow(target); annAdd({ type, tracks: [st.tracks[0], target.id], text: '' }); }
  else annAdd({ type, tracks: st.tracks.slice(), pt: annStorePoint(m.x, m.y, t), text: '' });
  $('#annHint').textContent = ANN_TYPES[type].hint;
}
// 4.2: kinds whose second click can be a player, kinds that start from a player of one of the teams
const ANN_WHERE_PLAYER = new Set(['vision', 'scan', 'cover']);
const ANN_TEAM_PICK = new Set(['passes', 'pressure', 'shot', 'cover']);
const annFreeClick = tool => tool === 'zone' || tool === 'arrow' || tool === 'pen' || tool === 'caption' || !!(ANN_TYPES[tool] && ANN_TYPES[tool].click);
// 4.2: the kinds made with one click – space control, free kick (where the ball lies), pitch grid (seen from the team
// of the player clicked), timer (where the clock goes), ball trail. m: pitch metres of the click (or null), tk: the
// player clicked (or null), pic: the click in the picture (0–1, or null)
async function annClickAddAt(type, m, tk, pic) {
  const T = ANN_TYPES[type], t = video.currentTime, { L, W } = pitchDims();
  if (ANN_NEEDS_CAL.has(type) && !annGeo(t)) { toast(`${T.icon} ${T.name} needs the pitch calibration`, 'bad', 3200); return null; }
  if (type === 'freekick') {
    if (!m && tk) { const p = annPos(tk, t); m = p && p.m; }
    if (!m || m[0] < -2 || m[0] > L + 2 || m[1] < -2 || m[1] > W + 2) { toast('Click where the ball lies, on the pitch', 'bad', 2200); return null; }
    return annAdd({ type, tracks: [], pt: { m: [Math.round(m[0] * 100) / 100, Math.round(m[1] * 100) / 100] }, text: '' });
  }
  if (type === 'gtext') return swAddText(m, pic || [0.5, 0.6], t);
  if (type === 'balltrail' && !(typeof ballTrack === 'function' && ballTrack())) { toast('No ball track yet – track the ball first (Ball tab, or 🤖 Auto-detect)', 'bad', 3500); return null; }
  if (type === 'timer') {
    const text = await Dlg.ask('Timer', 'Text under the clock (optional) – e.g. “Counter-press”, “Ball won back”:', '');
    if (text == null) { paintAnnotations(); return null; }
    const q = pic || [0.86, 0.15];
    return annAdd({ type, tracks: [], pos: [Math.round(clamp(q[0], 0.04, 0.96) * 1000) / 1000, Math.round(clamp(q[1], 0.06, 0.94) * 1000) / 1000], text: text.trim().slice(0, 40) });
  }
  const team = tk && tk.kind === 'player' && (tk.team === 'Home' || tk.team === 'Away') ? tk.team : null;
  if (type === 'pitch') return annAdd({ type, tracks: [], team: team || 'Home', text: '' });
  return annAdd({ type, tracks: [], text: '' });
}
function annClickAdd(e) {
  const h = annMouse(e), t = video.currentTime, type = Ann.tool;
  const tk = type === 'pitch' || type === 'freekick' ? annHit(e).tk : null;
  return annClickAddAt(type, toPitch(t, h.x, h.y), type === 'freekick' ? null : tk, [h.x, h.y]);
}
/* 🎯 fix tracking (3.5): the selected annotation's player is somewhere else – click where he really is; he is set
   there and followed again from that picture to the end of the annotation */
function annFixStart(a, tkId) {
  if (!a || !(a.tracks || []).length) return;
  const one = tkId || (a.tracks.length === 1 ? a.tracks[0] : null);
  Ann.fix = { id: a.id, tk: one }; Ann.tool = null; Ann.picks = []; Ann.stage = null;
  $$('#annBar [data-ann]').forEach(b => b.classList.remove('on'));
  if (hasVideo()) video.pause();
  annView.classList.add('edit');
  annFixHint();
  if (typeof pickRefresh === 'function') pickRefresh(true);
  paintAnnotations();
}
function annFixHint() {
  const f = Ann.fix; if (!f) return;
  const tk = f.tk && annTrack(f.tk);
  $('#annHint').textContent = tk ? `🎯 Go to the picture where ${trackLabel(tk)} is wrong and click him where he really is (his box) – he is followed again from there to the end of the annotation. The line shows where he runs. Esc = cancel.`
    : '🎯 Click the player whose tracking is wrong (his marker or box). Esc = cancel.';
}
function annFixClick(e) {
  const f = Ann.fix, a = annById(f.id); if (!a) { Ann.fix = null; annSetTool(null); return; }
  const m = annMouse(e), t = video.currentTime;
  if (!f.tk) {
    const bi = typeof pickBoxAt === 'function' ? pickBoxAt(m.x, m.y) : -1, inBox = bi >= 0 ? pickTrackOf(pickBoxes()[bi], t) : null;
    const tk = inBox && a.tracks.includes(inBox.id) ? inBox : annHit(e).tk;
    if (tk && a.tracks.includes(tk.id)) { f.tk = tk.id; annFixHint(); paintAnnotations(); }
    else toast('Click one of the players of this annotation', 'bad', 2000);
    return;
  }
  const tk = annTrack(f.tk); if (!tk) { Ann.fix = null; annSetTool(null); return; }
  const bi = typeof pickBoxAt === 'function' ? pickBoxAt(m.x, m.y) : -1;
  let x = m.x, y = m.y;
  if (bi >= 0) [x, y] = pickFeet(pickBoxes()[bi]);
  checkpoint();
  setPoint(tk, t, { x, y, src: 'manual', vis: 'v' });
  autosave(); if (typeof paintTracking === 'function') paintTracking(true);
  Ann.fix = null; annView.classList.remove('edit');
  const end = Math.max(a.t1, t + 0.5);
  if (followWanted(tk) && end > t + 0.1) queueFollow(tk, t, x, y, { maxSec: end - t + 0.4, stay: true, why: 'fix' });
  toast(`🎯 ${trackLabel(tk)} set here at ${fmtTime(t)}${followWanted(tk) ? ' – followed again up to ' + fmtTime(end) : ''}`, 'ok', 2800);
  $('#annHint').textContent = ANN_TYPES[a.type].hint;
  annChanged();
}
// the progress of the players being followed for the drawings (shown under the palette)
function annFollowShow() {
  const el = $('#annFol'); if (!el) return;
  const r = typeof FOL !== 'undefined' ? FOL.on : null, wait = typeof FQ !== 'undefined' ? FQ.list.length : 0;
  const on = Ann.on && (!!(r && r.why) || wait > 0);
  el.classList.toggle('hidden', !on);
  if (on) el.innerHTML = r && r.why ? `🎯 tracking <b>${esc(trackLabel(r.tk))}</b> · ${Math.max(0, r.last - r.t0).toFixed(1)} of ${r.maxSec.toFixed(1)} s${wait ? ` · ${wait} more waiting` : ''} <button class="small" id="annFolStop">Stop</button>` : `🎯 ${wait} player${wait > 1 ? 's' : ''} waiting to be tracked…`;
  paintAnnotations();
}
// 3.6: a caption bar (lower third): "Title | smaller line"
async function annAddCaption() {
  const text = await Dlg.ask('Caption', 'Text of the caption bar – “Title | smaller line” gives two lines:', 'Build-up | Through the middle');
  if (text == null || !text.trim()) { paintAnnotations(); return null; }
  return annAdd({ type: 'caption', tracks: [], text: text.trim() });
}
// a new zone: its fields ({ shape, zone | img | poly | ipoly }), or a box (pitch metres, or picture coordinates)
async function annAddZone(f, img) {
  if (Array.isArray(f)) f = img ? { shape: 'rect', img: f } : { shape: 'rect', zone: f };
  if (!annZoneOK(f)) { toast('That zone is too small – draw it bigger', 'bad', 2000); paintAnnotations(); return null; }
  const text = typeof Show !== 'undefined' && Show.on ? '' : await Dlg.ask('Zone', 'Text in the zone (optional), e.g. “Space”, “Overload” or a number:', '');
  if (text == null) { paintAnnotations(); return null; }
  return annAdd(Object.assign({ type: 'zone', tracks: [], text: text.trim() }, f));
}
// a zone from points in the picture (0–1): on the grass in metres with a calibration, in the picture without
function annZoneFromPic(pic, sh) {
  const t = video.currentTime, calib = !!annGeo(t);
  if (calib) {
    const m = pic.map(([x, y]) => toPitch(t, x, y)), { L, W } = pitchDims();
    // on the grass: a point in the stands lands far outside the pitch (or nowhere)
    if (!m.every(q => q && q[0] > -15 && q[0] < L + 15 && q[1] > -15 && q[1] < W + 15)) { toast('Draw the zone on the pitch (part of it was off the grass)', 'bad', 2500); paintAnnotations(); return null; }
    return annAddZone(annZoneFields(sh, sh === 'free' ? annSimplify(m, 0.3) : m, false));
  }
  return annAddZone(annZoneFields(sh, sh === 'free' ? annSimplify(pic, 0.003) : pic, true));
}
// the corners clicked so far (triangle, polygon) make the zone
function annZoneFinishPts() {
  const P = (Ann.zpts || []).filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 0.002);
  Ann.zpts = null; Ann.cursorPt = null;
  if (P.length < 3) { toast('A zone needs at least three corners', 'bad', 2000); paintAnnotations(); return null; }
  return annZoneFromPic(P, Ann.zshape === 'tri' ? 'tri' : 'poly');
}
// mouse down with the zone tool: corners are clicked (triangle, polygon) or the shape is dragged
function annZoneDown(e) {
  const h = annMouse(e), sh = Ann.zshape;
  if (sh === 'tri' || sh === 'poly') {
    const P = Ann.zpts || (Ann.zpts = []);
    const near0 = P.length >= 3 && Math.hypot((h.x - P[0][0]) * h.r.width, (h.y - P[0][1]) * h.r.height) < 12;
    if (sh === 'poly' && (near0 || (e.detail >= 2 && P.length >= 3))) { annZoneFinishPts(); return; }
    P.push([h.x, h.y]); Ann.cursorPt = [h.x, h.y];
    if (sh === 'tri' && P.length === 3) { annZoneFinishPts(); return; }
    $('#annHint').textContent = `${ANN_ZSHAPES[sh].hint} · ${P.length} corner${P.length > 1 ? 's' : ''}`;
    paintAnnotations(); return;
  }
  Ann.drag = { x0: h.x, y0: h.y, x1: h.x, y1: h.y, type: 'zone', shape: sh, path: sh === 'free' ? [[h.x, h.y]] : null };
}
// let go after dragging a zone
function annZoneDragEnd(d) {
  const r = annView.getBoundingClientRect();
  if (d.shape === 'free') {
    if (!d.path || d.path.length < 6) { toast('Draw the outline: press, draw round the area, let go', 'info', 2200); paintAnnotations(); return null; }
    return annZoneFromPic(d.path, 'free');
  }
  if (Math.hypot((d.x1 - d.x0) * r.width, (d.y1 - d.y0) * r.height) < 10) { toast(ANN_ZSHAPES[d.shape].hint, 'info', 2500); paintAnnotations(); return null; }
  return annZoneFromPic([[d.x0, d.y0], [d.x1, d.y1]], d.shape);
}
// the zone being drawn: its real shape on the grass (in perspective), the corners clicked so far, the outline drawn
function annZonePreview(ctx, W, H, t) {
  const d = Ann.drag && Ann.drag.type === 'zone' ? Ann.drag : null, col = Ann.color, lw = Math.max(2, W / 640);
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = hexA(col, 0.16); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 4;
  const dot = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = lw; };
  if (d && d.shape === 'free') {
    ctx.setLineDash([lw * 3, lw * 2]); ctx.beginPath(); d.path.forEach(([x, y], i) => i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)); ctx.stroke();
  } else if (d) {
    const calib = !!annGeo(t), pic = [[d.x0, d.y0], [d.x1, d.y1]], pts = calib ? pic.map(([x, y]) => toPitch(t, x, y)) : pic;
    if (pts.every(Boolean)) {
      const Z = annZoneOutline(annZoneFields(d.shape, pts, !calib));
      const G = calib ? annGround(t, W, H) : null, S = Z && Z.P.map(p => G ? g2s(G, p[0], p[1]) : [p[0] * W, p[1] * H]);
      if (S && S.every(Boolean)) {
        ctx.beginPath(); S.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
        ctx.setLineDash([lw * 4, lw * 2.5]); ctx.stroke(); ctx.setLineDash([]);
        if (d.shape === 'ellipse') { ctx.beginPath(); ctx.moveTo(d.x0 * W, d.y0 * H); ctx.lineTo(d.x1 * W, d.y1 * H); ctx.stroke(); dot(d.x0 * W, d.y0 * H, lw * 2.2, col); }
        if (calib) {
          // the size while dragging: radius of a circle, width × depth of a box
          const tx = d.shape === 'ellipse' ? fmtM(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])) : `${fmtM(Math.abs(pts[1][0] - pts[0][0]))} × ${fmtM(Math.abs(pts[1][1] - pts[0][1]))}`;
          annPill(ctx, d.x1 * W, d.y1 * H - Math.max(26, H / 26), tx, col, Math.max(11, Math.round(H * 0.022)), true);
        }
      }
    }
  } else if (Ann.zpts && Ann.zpts.length) {
    // corners on the grass are joined by straight lines in the picture too
    const P = Ann.zpts.map(([x, y]) => [x * W, y * H]), c = Ann.cursorPt ? [Ann.cursorPt[0] * W, Ann.cursorPt[1] * H] : null;
    if (P.length >= 2) { ctx.beginPath(); P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (c) ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); }
    ctx.beginPath(); P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    if (c) { ctx.setLineDash([lw * 3, lw * 2]); ctx.beginPath(); ctx.moveTo(P[P.length - 1][0], P[P.length - 1][1]); ctx.lineTo(c[0], c[1]); if (P.length >= 2) ctx.lineTo(P[0][0], P[0][1]); ctx.stroke(); ctx.setLineDash([]); }
    const closing = Ann.zshape === 'poly' && P.length >= 3 && c && Math.hypot(c[0] - P[0][0], c[1] - P[0][1]) < 12 * W / (annView.getBoundingClientRect().width || W);
    P.forEach(([x, y], i) => dot(x, y, lw * (i === 0 && closing ? 3.6 : 2.2), i === 0 && closing ? '#ffffff' : col));
  }
  ctx.restore();
}
function annPitchBox(xs, ys) { const { L, W } = pitchDims(); return [clamp(Math.min(...xs), -3, L + 3), clamp(Math.min(...ys), -3, W + 3), clamp(Math.max(...xs), -3, L + 3), clamp(Math.max(...ys), -3, W + 3)].map(v => Math.round(v * 10) / 10); }
// where the mouse is on the picture (0–1; px, py: on the canvas). When the picture is zoomed (🔍 in the show) x and y are
// the place on the picture itself, not on the screen (raw: on the screen)
function annMouse(e, raw) {
  const r = annView.getBoundingClientRect(), z = raw ? null : Ann.zoomed, W = annView.width, H = annView.height; let x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
  if (z) { x = (z.x0 + x * z.cw) / W; y = (z.y0 + y * z.ch) / H; }
  return { x, y, px: (e.clientX - r.left) * W / r.width, py: (e.clientY - r.top) * H / r.height, r };
}
function annHit(e) {
  const m = annMouse(e), r = m.r, t = video.currentTime;
  let best = null;
  TR.tracks.forEach(tk => {
    if (tk.kind === 'ball' || !trackDrawn(tk)) return;
    const p = annPos(tk, t); if (!p) return;
    // the feet point, or anywhere on the body above it (up to 6 % of the picture height)
    const px = (m.x - p.x) * r.width, py = (m.y - p.y) * r.height, d = Math.hypot(px, py > 0 ? py : Math.max(0, -py - r.height * 0.06));
    if (d < Math.max(22, r.width / 45) && (!best || d < best.d)) best = { tk, d };
  });
  return { x: m.x, y: m.y, tk: best && best.tk };
}
// which annotation is under the mouse (topmost first), from the shapes recorded while drawing
function annHitAnn(e, only) {
  const m = annMouse(e), h = annHitTest(Ann.hits, m.px, m.py, Math.max(8, annView.width / 160), only);
  return h ? { h, m } : null;
}
// the topmost annotation whose drawn shapes (pixels of the picture they were drawn in) contain x, y
function annHitTest(hits, x, y, tol, only) {
  const inPoly = (P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const segD = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1) : 0; return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy); };
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i]; if (only && h.id !== only) continue;
    for (const s of h.shapes) {
      if (s.k === 'rect' && x >= s.x - 3 && x <= s.x + s.w + 3 && y >= s.y - 3 && y <= s.y + s.h + 3) return h;
      if (s.k === 'poly' && s.line) { for (let k = 1; k < s.P.length; k++) if (segD(s.P[k - 1], s.P[k]) < tol) return h; }
      else if (s.k === 'poly' && inPoly(s.P)) return h;
      if (s.k === 'circle' && Math.hypot(x - s.x, y - s.y) < s.r + tol) return h;
    }
  }
  return null;
}
const annById = id => (TR.anns || []).find(a => a.id === id);

/* ---------------------------------------------------------------- selecting and editing */
function annSelect(id) {
  Ann.sel = id && annById(id) ? id : null;
  annSelBar(); paintAnnotations(); if (typeof V3 !== 'undefined') V3.dirty = true;
}
function annSelBar() {
  const box = $('#annSel'); if (!box) return;
  const a = Ann.sel ? annById(Ann.sel) : null;
  box.classList.toggle('hidden', !a);
  if (!a) return;
  const isStop = a.type === 'stop', isSlow = a.type === 'slow';
  box.innerHTML = `<span class="chip" style="background:${esc(isStop ? '#ff4757' : isSlow ? '#3ef0ff' : a.color)}"></span><b>${annIcon(a)} ${esc(annName(a))}</b><span class="muted">${isStop ? `at ${fmtTime(a.t0)} · <b>${+a.hold || 4} s</b>` : `${fmtTime(a.t0)}–${fmtTime(a.t1)}${isSlow ? ` · <b>${Math.round((+a.rate || 0.5) * 100)}%</b>` : ''}`}</span>
    <label class="small" title="How long it lasts – any number of seconds">lasts <input id="annSelSec" type="number" min="0.5" max="600" step="any" value="${Math.round((isStop ? +a.hold || 4 : a.t1 - a.t0) * 10) / 10}" style="width:52px"> s</label>
    ${isStop ? '<button class="small" id="annSelPlay" title="Play from two seconds before">▶ show it</button>' : ''}
    <button class="small" id="annSelStart" title="${isStop ? 'Stop at the current moment instead' : 'Let it start at the current moment'}">${isStop ? 'stop here' : '⇤ start here'}</button>${isStop ? '' : '<button class="small" id="annSelEnd" title="Let it end at the current moment">end here ⇥</button>'}
    <button class="small" id="annSelShort" title="Shorter (−1 s)">−1 s</button><button class="small" id="annSelLong" title="Longer (+1 s)">+1 s</button>
    ${a.type === 'board' ? `<button class="small primary" id="annSelBoard" title="Open this tactic board">📋 Open board</button>` : ''}
    ${a.type !== 'run' && a.type !== 'board' && !isStop && !isSlow ? `<button class="small" id="annSelText" title="Text">✎ text</button>` : ''}
    ${ANN_OPTS[a.type] ? `<button class="small" id="annSelStyle" title="Style: shape, lines, rings, wall, zoom …">⚙ style</button>` : ''}
    ${(a.tracks || []).length && !ANN_TEAM_TYPES.has(a.type) ? `<button class="small" id="annSelFix" title="The player is followed wrongly: click where he really is – he is followed again from there (the line shows where he runs)">🎯 fix tracking</button>` : ''}
    <button class="small danger" id="annSelDel" title="Delete (Delete key)">🗑</button><button class="small" id="annSelX" title="Deselect (Esc)">✕</button>
    ${isStop || isSlow ? '' : '<span class="muted small">· click a colour to recolour it</span>'}`;
  const len = d => { checkpoint(); if (isStop) a.hold = clamp((+a.hold || 4) + d, 0.5, 600); else a.t1 = Math.max(a.t0 + 0.5, Math.round((a.t1 + d) * 1000) / 1000); annChanged(); };
  const sec = box.querySelector('#annSelSec');
  sec.onchange = () => { const v = annSec(sec.value, 0); if (!v) { annSelBar(); return; } checkpoint(); if (isStop) a.hold = v; else a.t1 = Math.round(Math.min(video.duration || 1e9, a.t0 + v) * 1000) / 1000; annChanged(); };
  sec.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') sec.blur(); };
  box.querySelector('#annSelShort').onclick = () => len(-1);
  const now = annNow;
  const pb = box.querySelector('#annSelPlay'); if (pb) pb.onclick = () => { TR.settings.stops = true; annStopsBtn(); video.currentTime = Math.max(0, a.t0 - 2); video.play(); };
  box.querySelector('#annSelStart').onclick = () => { const t = now(); if (isStop) { checkpoint(); a.t0 = t; a.t1 = Math.min(video.duration || t + 1, t + 0.2); annChanged(); return; } if (t >= a.t1 - 0.3) { toast('The start must be before the end (' + fmtTime(a.t1) + ')', 'bad'); return; } checkpoint(); a.t0 = t; annChanged(); };
  const eb = box.querySelector('#annSelEnd'); if (eb) eb.onclick = () => { const t = now(); if (t <= a.t0 + 0.3) { toast('The end must be after the start (' + fmtTime(a.t0) + ')', 'bad'); return; } checkpoint(); a.t1 = t; annChanged(); };
  box.querySelector('#annSelLong').onclick = () => len(1);
  box.querySelector('#annSelDel').onclick = () => annDelete(a.id);
  box.querySelector('#annSelX').onclick = () => annSelect(null);
  const sb = box.querySelector('#annSelStyle'); if (sb) sb.onclick = () => { const pop = $('#annPop'); if (!pop.classList.contains('hidden') && pop.dataset.for === a.id + 'style') { pop.classList.add('hidden'); return; } annStylePop(a); pop.dataset.for = a.id + 'style'; };
  const fb = box.querySelector('#annSelFix'); if (fb) fb.onclick = () => annFixStart(a);
  const ob = box.querySelector('#annSelBoard'); if (ob) ob.onclick = () => { if (typeof brdOpen === 'function') brdOpen(a); };
  const tb = box.querySelector('#annSelText'); if (tb) tb.onclick = async () => { const v = await Dlg.ask('Text', 'Text shown with this annotation (empty = default):', a.text || ''); if (v == null) return; checkpoint(); a.text = v.trim(); annChanged(); };
}
function annDelete(id) {
  checkpoint(); TR.anns = (TR.anns || []).filter(a => a.id !== id); if (Ann.sel === id) Ann.sel = null; annChanged();
  toast('Annotation deleted (Ctrl+Z brings it back)', 'info', 2000);
}
function annSetColour(col) {
  Ann.color = col; $$('#annBar [data-acolor]').forEach(x => x.classList.toggle('on', x.dataset.acolor === col));
  const a = Ann.sel && annById(Ann.sel);
  if (a && a.color !== col) { checkpoint(); a.color = col; annChanged(); }
  paintAnnotations();
}
// the handle of the selected zone under the mouse (index), or -1
const annHandleTol = () => Math.max(10, annView.width / 110);
const annHandleAt = (h, m) => h ? (h.handles || []).findIndex(([x, y]) => Math.hypot(x - m.px, y - m.py) < annHandleTol()) : -1;
// dragging a selected zone: inside = move it, a handle = change that corner or side (metres, or picture units)
function annZoneDragStart(a, h, m) {
  const t = video.currentTime, img = annZoneImg(a);
  if (!img && !annGeo(t)) return null;
  const p0 = img ? [m.x, m.y] : toPitch(t, m.x, m.y); if (!p0) return null;
  const hi = annHandleAt(h, m), role = hi >= 0 && h.roles ? h.roles[hi] : null;
  return { a, role, p0, z0: (a.zone || a.img || []).slice(), q0: (a.poly || a.ipoly || []).map(q => q.slice()), img, moved: false };
}
function annZoneDragMove(e) {
  const d = Ann.edit, m = annMouse(e), t = video.currentTime;
  const p = d.img ? [m.x, m.y] : toPitch(t, m.x, m.y); if (!p) return;
  if (!d.moved) { checkpoint(); d.moved = true; }
  const dx = p[0] - d.p0[0], dy = p[1] - d.p0[1], rd = v => Math.round(v * (d.img ? 1000 : 10)) / (d.img ? 1000 : 10);
  if (d.q0.length) {
    let q = d.q0.map(v => v.slice());
    if (d.role && d.role.v != null) q[d.role.v] = [p[0], p[1]]; else q = q.map(([x, y]) => [x + dx, y + dy]);
    q = q.map(v => v.map(rd)); if (d.img) d.a.ipoly = q; else d.a.poly = q;
  } else {
    const z = d.z0.slice();
    if (!d.role) { z[0] += dx; z[2] += dx; z[1] += dy; z[3] += dy; }
    else { if (d.role.xi != null) z[d.role.xi] = p[0]; if (d.role.yi != null) z[d.role.yi] = p[1]; }
    const nz = [Math.min(z[0], z[2]), Math.min(z[1], z[3]), Math.max(z[0], z[2]), Math.max(z[1], z[3])].map(rd);
    if (d.img) d.a.img = nz; else d.a.zone = nz;
  }
  paintAnnotations(); if (typeof render2D === 'function') render2D(true); if (typeof V3 !== 'undefined') V3.dirty = true;
}

/* ---------------------------------------------------------------- mouse on the video */
annView.addEventListener('mousedown', async e => {
  if (!Ann.on || e.button !== 0) return;
  e.preventDefault();
  if (Ann.fix) { annFixClick(e); return; }
  if (Ann.stage && Ann.stage.where) { annWhereClick(e); return; }
  if (Ann.tool === 'zone') { annZoneDown(e); return; }
  if (Ann.tool === 'arrow' || Ann.tool === 'pen') { const h = annMouse(e); Ann.drag = { x0: h.x, y0: h.y, x1: h.x, y1: h.y, type: Ann.tool }; if (Ann.tool === 'pen') Ann.drag.path = [[h.x, h.y]]; return; }
  if (Ann.tool === 'caption') { annAddCaption(); return; }
  if (Ann.tool && ANN_TYPES[Ann.tool].click) { annClickAdd(e); return; }
  if (Ann.tool) {
    const tk = annPlayerAt(e, !ANN_TEAM_TYPES.has(Ann.tool));
    if (!tk) { toast(typeof pickBoxes === 'function' && pickBoxes().length ? 'Click a player – his box or his marker' : 'Click a tracked player (their marker on the video)', 'bad', 1800); return; }
    annPickTrack(tk); return;
  }
  // no tool: the corner handles of the selected zone first (they sit on its edge), then select / drag an annotation
  if (Ann.sel) {
    const a = annById(Ann.sel), h = Ann.hits.find(x => x.id === Ann.sel), m = annMouse(e);
    if (a && a.type === 'zone' && annHandleAt(h, m) >= 0) { Ann.edit = annZoneDragStart(a, h, m); return; }
  }
  let hit = annHitAnn(e);
  // zones often overlap: a press inside the selected one keeps it (and drags it)
  if (Ann.sel && hit && hit.h.id !== Ann.sel) { const own = annHitAnn(e, Ann.sel); if (own) hit = own; }
  if (!hit) { annSelect(null); return; }
  if (Ann.sel !== hit.h.id) annSelect(hit.h.id);
  const a = annById(hit.h.id);
  if (a && a.type === 'zone') Ann.edit = annZoneDragStart(a, hit.h, hit.m);
});
annView.addEventListener('mousemove', e => {
  if (!Ann.on || Ann.drag || Ann.edit) return;
  let cur = 'default';
  if (Ann.stage && Ann.stage.where) { const m = annMouse(e); Ann.cursorPt = [m.x, m.y]; if (typeof pickHover === 'function' && ANN_WHERE_PLAYER.has(Ann.tool)) pickHover(e, annView); paintAnnotations(); cur = 'crosshair'; }
  else if (Ann.fix || (Ann.tool && !annFreeClick(Ann.tool))) {
    const boxHov = typeof pickHover === 'function' && pickBoxes().length ? pickHover(e, annView) : false;
    const b = PK.hover >= 0 ? pickBoxes()[PK.hover] : null, btk = b ? pickTrackOf(b) : null;
    const h = btk ? { tk: btk } : annHit(e), id = h.tk ? h.tk.id : null;
    if (id !== Ann.hover || boxHov) { Ann.hover = id; paintAnnotations(); }
    cur = id || b ? 'pointer' : 'crosshair';
  }
  else if (Ann.tool === 'zone') { if (Ann.zpts && Ann.zpts.length) { const m = annMouse(e); Ann.cursorPt = [m.x, m.y]; paintAnnotations(); } cur = 'crosshair'; }
  else if (Ann.tool && annFreeClick(Ann.tool)) cur = 'crosshair';
  else if (Ann.sel && (() => { const a = annById(Ann.sel), h = Ann.hits.find(x => x.id === Ann.sel); return a && a.type === 'zone' && annHandleAt(h, annMouse(e)) >= 0; })()) cur = 'grab';
  else { const hit = annHitAnn(e); if (hit) { const a = annById(hit.h.id), corner = a && a.type === 'zone' && Ann.sel === a.id && annHandleAt(hit.h, hit.m) >= 0; cur = corner ? 'grab' : a && a.type === 'zone' && Ann.sel === a.id ? 'move' : 'pointer'; } }
  if (Ann.cursor !== cur) { annView.style.cursor = cur; Ann.cursor = cur; }
});
annView.addEventListener('mouseleave', () => { if (Ann.hover) { Ann.hover = null; paintAnnotations(); } });
window.addEventListener('mousemove', e => {
  if (Ann.edit) { annZoneDragMove(e); return; }
  if (!Ann.drag) return;
  const r = annView.getBoundingClientRect();
  Ann.drag.x1 = clamp((e.clientX - r.left) / r.width, 0, 1); Ann.drag.y1 = clamp((e.clientY - r.top) / r.height, 0, 1);
  const pa = Ann.drag.path; if (pa) { const l = pa[pa.length - 1]; if (Math.hypot((Ann.drag.x1 - l[0]) * r.width, (Ann.drag.y1 - l[1]) * r.height) > 4) pa.push([Ann.drag.x1, Ann.drag.y1]); }
  paintAnnotations();
});
window.addEventListener('mouseup', async () => {
  if (Ann.edit) { const d = Ann.edit; Ann.edit = null; if (d.moved) annChanged(); return; }
  if (!Ann.drag) return;
  const d = Ann.drag; Ann.drag = null;
  if (d.type === 'arrow') {
    const r = annView.getBoundingClientRect();
    if (Math.hypot((d.x1 - d.x0) * r.width, (d.y1 - d.y0) * r.height) < 12) { toast('Drag from where to where (press, move, let go)', 'info', 1800); paintAnnotations(); return; }
    const t = video.currentTime;
    annAdd({ type: 'arrow', tracks: [], pts: [annStorePoint(d.x0, d.y0, t), annStorePoint(d.x1, d.y1, t)], text: '' });
    return;
  }
  if (d.type === 'pen') {
    const r = annView.getBoundingClientRect(), px = d.path.map(q => [q[0] * r.width, q[1] * r.height]); if (swLength(px) < 16) { toast('Hold the mouse down and draw', 'info', 1800); paintAnnotations(); return; }
    const t = video.currentTime; annAdd({ type: 'pen', tracks: [], pts: swSmooth(px).map(q => annStorePoint(q[0] / r.width, q[1] / r.height, t)), text: '' }); return;
  }
  if (d.type === 'zone') await annZoneDragEnd(d);
});
function annFinishChain() {
  if (Ann.tool !== 'chain') return;
  if (Ann.picks.length < 2) { toast('Pick at least two players for a line', 'bad'); return; }
  const tracks = Ann.picks.slice(); Ann.picks = [];
  annAdd({ type: 'chain', tracks, fill: tracks.length >= 3 && ((typeof Show !== 'undefined' && Show.on) || confirm('Shade the area between these ' + tracks.length + ' players?\n\nOK = line with shaded area\nCancel = just the line')) });
  $('#annHint').textContent = ANN_TYPES.chain.hint;
}
// step through the annotations like slides (for a team talk): jump to the next / previous one, paused, selected
function annStep(dir) {
  const list = (TR.anns || []).slice().sort((a, b) => a.t0 - b.t0); if (!list.length) { toast('No annotations yet', 'info'); return; }
  const cur = Ann.sel ? list.findIndex(a => a.id === Ann.sel) : -1, now = video.currentTime;
  let k;
  if (cur >= 0) k = cur + dir;                                   // from the selected one to its neighbour
  else if (dir > 0) k = list.findIndex(a => a.t0 >= now - 0.05);  // from the current moment
  else { k = -1; list.forEach((a, i) => { if (a.t0 < now - 0.05) k = i; }); }
  if (k < 0 || k >= list.length) { toast(dir > 0 ? 'That was the last annotation' : 'That was the first annotation', 'info', 1500); return; }
  const next = list[k];
  video.pause(); video.currentTime = Math.min(next.t1, next.t0 + 0.6); annSelect(next.id);
  toast(`${annIcon(next)} ${k + 1} / ${list.length}: ${annName(next)}`, 'info', 1800);
}
function annListPop() {
  const pop = $('#annPop');
  if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
  const list = (TR.anns || []).slice().sort((a, b) => a.t0 - b.t0);
  pop.innerHTML = list.length ? list.map(a => `<div class="arow ${a.id === Ann.sel ? 'on' : ''}"><span class="chip" style="background:${esc(a.color)}"></span><span>${annIcon(a)}</span>
      <span class="grow" title="${esc(annName(a))}">${esc(annName(a))}</span><span class="muted">${fmtTime(a.t0)}–${fmtTime(a.t1)}</span>
      <button class="small" data-ajump="${a.id}" title="Go there and select it">▶</button><button class="small" data-alen="${a.id}" title="Longer (+1 s)">+</button><button class="small" data-ashort="${a.id}" title="Shorter (−1 s)">−</button><button class="small danger" data-adel="${a.id}" title="Delete">✕</button></div>`).join('')
    : '<p class="small muted" style="margin:4px">No annotations yet.</p>';
  const br = $('#annBar').getBoundingClientRect();
  pop.style.left = Math.round(br.right + 8) + 'px'; pop.style.top = Math.round(Math.max(8, Math.min(br.top, window.innerHeight - 320))) + 'px';
  pop.classList.remove('hidden');
  // the palette was moved to the right: the list opens on its left side
  const pw = pop.getBoundingClientRect().width; if (br.right + 8 + pw > window.innerWidth - 4) pop.style.left = Math.round(Math.max(4, br.left - 8 - pw)) + 'px';
  const find = id => (TR.anns || []).find(a => a.id === id);
  pop.querySelectorAll('[data-ajump]').forEach(b => b.onclick = () => { const a = find(b.dataset.ajump); if (!a) return; if (a.type === 'board' && typeof brdOpen === 'function') { pop.classList.add('hidden'); video.pause(); video.currentTime = a.t0; brdOpen(a); return; } video.pause(); video.currentTime = Math.min(a.t1, a.t0 + 0.6); annSelect(a.id); });
  const len = (id, d) => { const a = find(id); if (!a) return; checkpoint(); a.t1 = Math.max(a.t0 + 0.5, Math.round((a.t1 + d) * 1000) / 1000); annChanged(); pop.classList.add('hidden'); annListPop(); };
  pop.querySelectorAll('[data-alen]').forEach(b => b.onclick = () => len(b.dataset.alen, 1));
  pop.querySelectorAll('[data-ashort]').forEach(b => b.onclick = () => len(b.dataset.ashort, -1));
  pop.querySelectorAll('[data-adel]').forEach(b => b.onclick = () => { annDelete(b.dataset.adel); pop.classList.add('hidden'); annListPop(); });
}

/* ---------------------------------------------------------------- MP4 with the annotations burnt in */
// The annotations are drawn frame by frame (exactly, from the tracking data) on a transparent picture; ffmpeg lays
// them over the original video – no slow frame-by-frame seeking in the player.
async function annExport() {
  if (!api.v3dBegin) { toast('Saving the video works in the installed desktop app', 'bad'); return; }
  if (Ann.exporting || (typeof PL !== 'undefined' && PL.job) || (typeof V3 !== 'undefined' && V3.exporting)) { toast('Another video is being saved – wait until it is finished', 'bad', 3000); return; }
  const anns = (TR.anns || []).filter(a => !(a.t0 <= 0.01 && a.t1 >= (video.duration || 0) - 0.5));   // not the ones for the whole video (scoreboard)
  let t0, t1;
  if (clipIO.in != null && clipIO.out != null && clipIO.out > clipIO.in) { t0 = clipIO.in; t1 = clipIO.out; }
  else if (anns.length) { t0 = Math.max(0, Math.min(...anns.map(a => a.t0)) - 1); t1 = Math.min(video.duration || 1e9, Math.max(...anns.map(a => a.t1)) + 1); }
  else { toast('Add an annotation (or set clip IN and OUT) first', 'bad'); return; }
  let opt = null;
  const r = await Dlg.open('🎬 Video with annotations', `<p>From <b>${fmtTime(t0)}</b> to <b>${fmtTime(t1)}</b> (${(t1 - t0).toFixed(1)} s)${clipIO.in != null && clipIO.out != null ? ' – the clip IN–OUT marks' : ' – around your annotations (set clip IN / OUT to choose)'}.</p>
    <label class="blk"><input type="checkbox" id="aeTags"> Also show the tracking markers of all players</label>
    <label class="blk"><input type="checkbox" id="aeSound" checked> Keep the sound</label>
    ${annPieces(t0, t1).plain ? '' : '<label class="blk"><input type="checkbox" id="aeStops" checked> ⏸ With the stops and the slow motion</label>'}
    <label class="blk">Size <select id="aeSize"><option value="1080">1080p</option><option value="720" selected>720p (faster)</option></select></label>`,
  [{ label: 'Cancel' }, { label: 'Save MP4', primary: true, value: 'go', onClick: () => { opt = { tags: $('#aeTags').checked, sound: $('#aeSound').checked, size: Number($('#aeSize').value), stops: !$('#aeStops') || $('#aeStops').checked }; } }]);
  if (r !== 'go' || !opt) return null;
  return annRender(t0, t1, opt);
}
async function annRender(t0, t1, opt) {
  const vw = video.videoWidth || 1920, vh = video.videoHeight || 1080, hh = Math.min(opt.size || 720, vh), ww = Math.round(vw * hh / vh / 2) * 2;
  const fps = clamp(Math.round(1 / frameDur()), 10, 60);
  const base = `${(project.info && project.info.name) || 'match'} annotated ${fmtTime(t0).replace(':', '-')}-${fmtTime(t1).replace(':', '-')}.mp4`.replace(/[\\/:*?"<>|]/g, '');
  // 5.0: with ⏸ stops and 🐌 slow motion the saved video is longer than the piece of the match: pieces (annstops.js)
  const all = annPieces(t0, t1), P = opt.stops === false || all.plain ? { list: [{ v0: t0, v1: t1, rate: 1, at: 0 }], total: t1 - t0, plain: true } : all;
  const b = await api.v3dBegin({ defaultName: project.dir ? project.dir + '/clips/' + base : base, fps, w: ww, h: hh, title: 'Save video with annotations',
    under: { path: videoInfo.playPath || videoInfo.path, t0, dur: t1 - t0, sound: !!opt.sound, pieces: P.plain ? null : P.list, total: P.total } });
  if (!b || !b.ok) { if (b && b.error) toast('Could not start the video: ' + b.error, 'bad', 5000); return null; }
  video.pause();
  const c = document.createElement('canvas'); c.width = ww; c.height = hh;
  const ctx = c.getContext('2d'), n = Math.max(1, Math.round(P.total * fps));
  const job = Ann.exporting = { cancel: false }, clockBack = annClockSave();
  const bar = document.createElement('div'); bar.className = 'exportbox'; bar.style.cssText = 'position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);z-index:20;min-width:280px;text-align:center';
  bar.innerHTML = '<b>🎬 Saving the video with annotations…</b><div class="aibar"><div style="width:0%"></div></div><div class="small muted" id="aeTxt"></div><button class="small danger">Cancel</button>';
  $('#videoWrap').appendChild(bar); bar.querySelector('button').onclick = () => { job.cancel = true; };
  const realNow = video.currentTime;
  let res = null, frames = null;
  try {
    frames = await annFrameSource(t0, t1, fps, ww, hh);
    for (let k = 0; k < n && !job.cancel; k++) {
      const t = annPieceSet(P, k / fps);
      ctx.clearRect(0, 0, ww, hh);
      if (opt.tags) drawTrackingOverlay(ctx, ww, hh, true, t);
      drawAnnotations(ctx, ww, hh, t, { frame: await frames.frame(Math.max(0, Math.round((t - t0) * fps))), clk: k / fps });
      const blob = await new Promise(rs => c.toBlob(rs, 'image/png'));
      if (!(await api.v3dFrame(new Uint8Array(await blob.arrayBuffer())))) { job.cancel = true; break; }
      if (k % 4 === 0) { bar.querySelector('.aibar div').style.width = Math.round(k / n * 100) + '%'; bar.querySelector('#aeTxt').textContent = `${k} / ${n} frames`; }
    }
    res = await api.v3dEnd({ cancel: job.cancel });
  } catch (e) { await api.v3dEnd({ cancel: true }); res = { ok: false, error: String(e && e.message || e) }; }
  if (frames) await frames.close();
  Ann.exporting = null; clockBack(); bar.remove(); video.currentTime = realNow;
  if (res && res.ok) toast('🎬 Saved: ' + res.file.split(/[\\/]/).pop(), 'ok', 4500);
  else if (res && res.cancelled) toast('Video cancelled', 'bad');
  else toast('Saving failed: ' + (res && res.error || 'unknown error'), 'bad', 6000);
  return res;
}

/* ---------------------------------------------------------------- annotations of tracks that change (3.3) */
// annotations that follow players whose track was deleted are removed with it (undo brings both back); returns how many
function annPrune() {
  if (!(TR.anns || []).length) return 0;
  const ids = new Set(TR.tracks.map(tk => tk.id)), n0 = TR.anns.length;
  TR.anns = TR.anns.filter(a => ANN_TEAM_TYPES.has(a.type) || a.type === 'zone' || (a.tracks || []).every(id => ids.has(id)));
  const n = n0 - TR.anns.length;
  if (n) { if (Ann.sel && !annById(Ann.sel)) Ann.sel = null; annCount(); annSelBar(); paintAnnotations(); if (typeof V3 !== 'undefined') V3.dirty = true; }
  return n;
}
const annPruneNote = n => n ? ` · ${n} annotation${n > 1 ? 's' : ''} of removed tracks removed too` : '';
// a track joined into another one, or split at t: the annotations follow the player
function annRetarget(fromId, toId, fromT = -Infinity) {
  (TR.anns || []).forEach(a => { if (a.t0 >= fromT - 0.01 && (a.tracks || []).includes(fromId)) a.tracks = a.tracks.map(id => id === fromId ? toId : id); });
}

/* ---------------------------------------------------------------- voice and typed commands (3.3) */
// "spotlight nine", "spotlight away ten", "highlight four", "ring seven", "magnify nine", "zoom in on nine", "speed eleven",
// "name tag seven", "run arrow eleven", "distance nine and four",
// "offside line away", "back line home", "next annotation", "previous annotation", "delete annotation"
const ANN_SAY = [
  { re: /^(?:spotlight|spot light)\s+(.+)$/, type: 'spot' },
  { re: /^(?:highlight|glow)\s+(.+)$/, type: 'glow' },
  { re: /^ring\s+(.+)$/, type: 'ring' },
  { re: /^(?:magnify|magnifier)(?: on)?\s+(.+)$/, type: 'lens' },
  { re: /^zoom(?: in)?(?: on)?\s+(.+)$/, type: 'zoom' },
  { re: /^speed(?: of)?\s+(.+)$/, type: 'speed' },
  { re: /^(?:name tag|nametag)\s+(.+)$/, type: 'label' },
  { re: /^run(?: arrow)?\s+(.+)$/, type: 'run' },
  { re: /^distance(?: between)?\s+(.+?)\s+(?:and|to|with)\s+(.+)$/, type: 'link' },
  { re: /^offside line\s+(.+)$/, type: 'offside' },
  { re: /^(?:back line|backline|defensive line|back four)\s+(.+)$/, type: 'backline' },
  // 4.2
  { re: /^(?:pressure|pressing)(?: on)?\s+(.+)$/, type: 'pressure' },
  { re: /^(?:passing options|passing lanes|pass options)(?: for| of)?\s+(.+)$/, type: 'passes' },
  { re: /^(?:shot angle|shooting angle)(?: of| for)?\s+(.+)$/, type: 'shot' },
  // 5.0
  { re: /^(?:player card|card)(?: for| of)?\s+(.+)$/, type: 'card' },
  { re: /^trail(?: of)?\s+(.+)$/, type: 'trail' },
  { re: /^heat ?map(?: of)?\s+(.+)$/, type: 'heat' },
  { re: /^packing\s+(.+?)\s+(?:and|to)\s+(.+)$/, type: 'packing' },
  { re: /^units\s+(.+)$/, type: 'units' },
  { re: /^marking\s+(.+)$/, type: 'marking' }
];
const annNorm = s => String(s || '').toLowerCase().replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
// "home …", "away …", "opposition …" or a team's own name in front of the words → [team, rest]
function annTeamPrefix(s) {
  const pre = [['home', 'Home'], ['us', 'Home'], ['away', 'Away'], ['opposition', 'Away'], ['them', 'Away'], ['opponents', 'Away'],
    [annNorm(teamName('Home')), 'Home'], [annNorm(teamName('Away')), 'Away']].filter(x => x[0]).sort((a, b) => b[0].length - a[0].length);
  for (const [w, team] of pre) { if (s === w) return [team, '']; if (s.startsWith(w + ' ')) return [team, s.slice(w.length + 1).trim()]; }
  return [null, s];
}
// a tracked player from spoken words: "nine", "away ten", "home number four", "this" (the selected track)
function annTrackFromText(text, t = video.currentTime) {
  const here = tk => !!(tk && tk.kind !== 'ball' && trackDrawn(tk) && annPos(tk, t));
  const s0 = annNorm(text);
  if (/^(this|that|selected|him|this one|this player|the selected player)$/.test(s0)) { const tk = selTrack(); return here(tk) ? { tk } : { err: 'Select a player first (Track tab, or click one in tracking mode)' }; }
  const [team, s] = annTeamPrefix(s0);
  if (!s) return { err: 'Say which player, e.g. “spotlight nine”' };
  const teams = team ? [team] : ['Home', 'Away'];
  let named = null;
  for (const tm of teams) {   // a squad player of that team with a track at this moment
    const p = playerFromText(s, tm); if (!p || p.team !== tm) continue;
    named = named || p;
    const tk = TR.tracks.find(k => k.playerId === p.id && here(k)); if (tk) return { tk };
  }
  // tracks without a squad player: by their label ("Home 9", "H9") or shirt number
  const num = wordsToNum(s);
  // the exact label first ("h1"), then the number at the end of a label ("one" → H1, A1 …)
  const exact = TR.tracks.filter(k => here(k) && (!team || k.team === team) && !k.playerId && annNorm(trackLabel(k)) === s);
  const byLabel = exact.length ? exact : TR.tracks.filter(k => here(k) && (!team || k.team === team) && !k.playerId && (num && new RegExp('(^|\\D)' + num + '$').test(String(k.label || ''))));
  if (byLabel.length === 1) return { tk: byLabel[0] };
  if (byLabel.length > 1) return { err: `More than one track matches “${text}” – say the team (home / away)` };
  return { err: named ? `${playerLabel(named)} has no track at ${fmtTime(t)}` : `No tracked player matches “${text}”` };
}
// 3.8: several players in one breath – "nine four seven", "home nine and away four", "twenty one and six"
function annPlayersFromText(text, t) {
  const TEAM = new Set(['home', 'away', 'us', 'them', 'opposition', 'opponents', annNorm(teamName('Home')), annNorm(teamName('Away'))].filter(Boolean));
  const TENS = new Set(['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);
  const toks = annNorm(text).replace(/\b(and|between|with|to|around|round|players|player|number)\b/g, ' ').split(/[\s,]+/).filter(Boolean);
  const out = []; let pre = '';
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    if (TEAM.has(w)) { pre = w; continue; }
    let ref = w;
    if (TENS.has(w) && toks[i + 1] && NUM_WORDS[toks[i + 1]] != null && NUM_WORDS[toks[i + 1]] < 10) ref = w + ' ' + toks[++i];
    let r = annTrackFromText((pre ? pre + ' ' : '') + ref, t);
    // a name of two words ("de jong")
    if (!r.tk && toks[i + 1] && !TEAM.has(toks[i + 1])) { const r2 = annTrackFromText((pre ? pre + ' ' : '') + ref + ' ' + toks[i + 1], t); if (r2.tk) { r = r2; i++; } }
    if (!r.tk) return { err: r.err || `No tracked player matches “${ref}”` };
    if (!out.includes(r.tk)) out.push(r.tk);
    pre = '';
  }
  return { tks: out };
}
// where players stand at t: pitch metres with a calibration, picture coordinates without (and which of the two)
function annSpotsOf(tks, t) {
  const P = tks.map(tk => annPos(tk, t));
  if (P.every(p => p && p.m)) return { pts: P.map(p => p.m.slice()), img: false };
  if (P.every(p => p && Number.isFinite(p.x))) return { pts: P.map(p => [p.x, p.y]), img: true };
  return null;
}
// 3.8: zones, shapes, arrows and captions said (palette open) or typed:
// "circle around nine", "circle nine twelve metres", "triangle nine four seven", "zone between nine four seven and eleven",
// "team shape home", "arrow nine to four", typed "caption Build-up | Through the middle"
function annSayMore(s, raw, t, goTo) {
  let m;
  const done = a => { annSelect(a.id); return { ok: true, msg: `${annIcon(a)} ${ANN_TYPES[a.type].name}: ${annName(a)}` }; };
  if ((m = /^\s*caption\s+(.+)$/i.exec(String(raw || '')))) {
    if (!Ann.on) annOpen();
    goTo(); return done(annAdd({ type: 'caption', tracks: [], text: m[1].trim().slice(0, 80) }));
  }
  // 5.0: the stops and the TV graphics
  if (/^(freeze|freeze here|slow motion|scoreboard|match stats|line up)$/.test(s)) {
    if (!Ann.on) annOpen();
    goTo(); const a = s.startsWith('freeze') ? annAddStop() : s === 'slow motion' ? annAddSlow() : swAdd({ scoreboard: 'score', 'match stats': 'stats', 'line up': 'lineup' }[s]);
    return a ? { ok: true, msg: `${annIcon(a)} ${annName(a)}` } : { ok: false, msg: 'Not added' };
  }
  // 4.2: space control (Voronoi cells) and the pitch grid of thirds and lanes
  if (/^(space control|pitch grid)$/.test(s)) {
    if (!TR.cals.some(c => c.type !== 'none')) return { ok: false, msg: `${s === 'space control' ? 'Space control' : 'The pitch grid'} needs the pitch calibration` };
    if (!Ann.on) annOpen();
    goTo(); return done(annAdd({ type: s === 'space control' ? 'space' : 'pitch', tracks: [], team: s === 'pitch grid' ? 'Home' : undefined, text: '' }));
  }
  if ((m = /^team shape\s+(.+)$/.exec(s))) {
    const [team] = annTeamPrefix(m[1]);
    if (!team) return { ok: false, msg: 'Say which team: “team shape home” or “… away”' };
    if (!TR.cals.some(c => c.type !== 'none')) return { ok: false, msg: 'The team shape needs the pitch calibration' };
    if (!Ann.on) annOpen();
    goTo(); return done(annAdd({ type: 'shape', tracks: [], team, text: '' }));
  }
  if ((m = /^arrow(?: from)?\s+(.+?)\s+(?:to|towards)\s+(.+)$/.exec(s))) {
    const A = annTrackFromText(m[1], t), B = annTrackFromText(m[2], t);
    if (A.err || B.err) return { ok: false, msg: A.err || B.err };
    if (A.tk === B.tk) return { ok: false, msg: 'Two different players, please' };
    const sp = annSpotsOf([A.tk, B.tk], t); if (!sp) return { ok: false, msg: 'Both players need a position here' };
    if (!Ann.on) annOpen();
    goTo();
    const pts = sp.img ? sp.pts.map(p => ({ i: p, t })) : sp.pts.map(p => ({ m: p.map(v => Math.round(v * 100) / 100) }));
    return done(annAdd({ type: 'arrow', tracks: [], pts, text: '' }));
  }
  if ((m = /^circle(?: zone)?(?: around| round| on)?\s+(.+)$/.exec(s))) {
    // an optional radius at the end: "… ten metres"
    let who = m[1], r = 8;
    const rm = /^(.*?)\s+((?:twenty|thirty|forty)(?: \w+)?|\w+)\s+(?:metres|meters|metre|meter|m)$/.exec(who);
    if (rm) { const n = Number(wordsToNum(rm[2])); if (n > 0 && n <= 60) { r = n; who = rm[1]; } }
    const P = annTrackFromText(who, t); if (P.err) return { ok: false, msg: P.err };
    const sp = annSpotsOf([P.tk], t); if (!sp) return { ok: false, msg: 'That player has no position here' };
    const c = sp.pts[0], f = sp.img ? annZoneFields('ellipse', [c, [c[0], c[1] + 0.09 * r / 8]], true) : annZoneFields('ellipse', [c, [c[0] + r, c[1]]], false);
    if (!Ann.on) annOpen();
    goTo(); const a = annAdd(Object.assign({ type: 'zone', tracks: [], text: '' }, f)); return a ? done(a) : { ok: false, msg: 'No zone' };
  }
  if ((m = /^(triangle|polygon|zone between|zone)\s+(.+)$/.exec(s))) {
    const tri = m[1] === 'triangle', got = annPlayersFromText(m[2], t);
    if (got.err) return { ok: false, msg: got.err };
    const n = got.tks.length;
    if (tri ? n !== 3 : n < 3) return { ok: false, msg: tri ? 'Say three players, e.g. “triangle nine four seven”' : 'Say at least three players, e.g. “zone between nine four seven and eleven”' };
    const sp = annSpotsOf(got.tks, t); if (!sp) return { ok: false, msg: 'Every player needs a position here' };
    // round the players in order (a clean outline whatever order they were said in)
    const c = sp.pts.reduce((q, p) => [q[0] + p[0] / n, q[1] + p[1] / n], [0, 0]), pts = sp.pts.slice().sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]));
    const f = annZoneFields(tri ? 'tri' : 'poly', pts, sp.img);
    if (!annZoneOK(f)) return { ok: false, msg: 'Those players stand almost in a line – no zone' };
    if (!Ann.on) annOpen();
    goTo(); return done(annAdd(Object.assign({ type: 'zone', tracks: [], text: '' }, f)));
  }
  return null;
}
// returns null when the words are not an annotation command, otherwise { ok, msg }. at = when the words began
function annCommand(text, at) {
  const s = annNorm(text);
  if (!s || !hasVideo()) return null;
  const t = Number.isFinite(at) ? clamp(at, 0, video.duration || at) : video.currentTime;
  const goTo = () => { video.pause(); if (Math.abs(video.currentTime - t) > 0.02) video.currentTime = t; };
  if (/^(next|previous|last) annotation$/.test(s)) {
    if (!(TR.anns || []).length) return { ok: false, msg: 'No annotations yet' };
    if (!Ann.on) annOpen();
    annStep(s.startsWith('next') ? 1 : -1); return { ok: true, msg: 'Annotation ' + (s.startsWith('next') ? 'forward' : 'back') };
  }
  if (Ann.on && /^(delete|remove) (the |this )?annotation$/.test(s)) {
    if (!Ann.sel) return { ok: false, msg: 'No annotation selected' };
    annDelete(Ann.sel); return { ok: true, msg: 'Annotation deleted' };
  }
  // 3.8: zones, shapes, arrows, captions (with the palette closed, a code word of your code window still tags)
  if (/^(circle|triangle|polygon|zone|team shape|arrow|caption|space control|pitch grid|freeze|slow motion|scoreboard|match stats|line up)\b/.test(s)) {
    if (!Ann.on && !/^caption\b/.test(s)) { const first = s.split(' ')[0]; if (VOC.codes.some(k => k.words && k.words[0] === first)) return null; }
    const r = annSayMore(s, text, t, goTo); if (r) return r;
  }
  let hit = null;
  for (const c of ANN_SAY) { const m = c.re.exec(s); if (m) { hit = { c, m }; break; } }
  if (!hit) return null;
  // with the palette closed, words that are a code in your code window keep tagging ("run nine" can be a tag)
  if (!Ann.on) { const first = s.split(' ')[0]; if (VOC.codes.some(k => k.words && k.words[0] === first)) return null; }
  const type = hit.c.type, T = ANN_TYPES[type];
  if (ANN_TEAM_TYPES.has(type)) {
    const [team] = annTeamPrefix(hit.m[1]);
    if (!team) return { ok: false, msg: `Say which team: “${T.name.toLowerCase()} home” or “… away”` };
    if ((type === 'offside' || ANN_NEEDS_CAL.has(type)) && !TR.cals.some(c => c.type !== 'none')) return { ok: false, msg: `${T.name} needs the pitch calibration` };
    if (!Ann.on) annOpen();
    goTo();
    const a = annAdd({ type, tracks: [], team, text: '' });
    return { ok: true, msg: `${T.icon} ${annName(a)}` };
  }
  if (ANN_NEEDS_CAL.has(type) && !TR.cals.some(c => c.type !== 'none')) return { ok: false, msg: `${T.name} needs the pitch calibration` };
  const picks = (type === 'link' || type === 'packing' ? [hit.m[1], hit.m[2]] : [hit.m[1]]).map(w => annTrackFromText(w, t));
  const bad = picks.find(x => x.err); if (bad) return { ok: false, msg: bad.err };
  if ((type === 'link' || type === 'packing') && picks[0].tk === picks[1].tk) return { ok: false, msg: 'Two different players, please' };
  if (!Ann.on) annOpen();
  goTo();
  picks.forEach(x => annEnsureFollow(x.tk));
  const a = annAdd({ type, tracks: picks.map(x => x.tk.id), text: '' });
  annSelect(a.id);
  return { ok: true, msg: `${T.icon} ${T.name}: ${annName(a)}` };
}
// 3.5: the words of the new kinds are only listened for while the palette is open – every extra word the
// recogniser may hear changes what it makes of the tagging words (a test phrase “… pass …” was heard as “finished”)
const ANN_GRAMMAR_OPEN = ['glow', 'ring', 'magnify', 'magnifier', 'zoom', 'in', 'on', 'speed', 'of',
  'circle', 'around', 'round', 'triangle', 'polygon', 'zone', 'team', 'shape', 'from', 'towards', 'metres', 'meters',   // 3.8
  'pressure', 'pressing', 'passing', 'options', 'lanes', 'shot', 'shooting', 'angle', 'for', 'space', 'control', 'grid',   // 4.2
  'card', 'trail', 'heat', 'map', 'packing', 'units', 'marking', 'freeze', 'here', 'slow', 'motion', 'scoreboard', 'match', 'stats', 'up'];   // 5.0
const ANN_GRAMMAR = ['spotlight', 'highlight', 'name', 'tag', 'run', 'arrow', 'distance', 'between', 'and', 'to', 'offside', 'line', 'back', 'four', 'defensive',
  'home', 'away', 'opposition', 'next', 'previous', 'last', 'annotation', 'delete', 'remove', 'this', 'that', 'selected'];

/* ---------------------------------------------------------------- annotation layers for the clip / playlist export (3.3) */
// the part of s–e in which any annotation is visible, or null
function annSpan(s, e) {
  const on = (TR.anns || []).filter(a => a.t1 > s + 0.02 && a.t0 < e - 0.02);
  if (!on.length) return null;
  return [Math.max(s, Math.min(...on.map(a => a.t0))), Math.min(e, Math.max(...on.map(a => a.t1)))];
}
// draws the annotations from t0 to t1 frame by frame on a transparent picture → a temp video layer the export lays over
// the clip ({ path, t0, t1 }); null when cancelled
// P (5.0): the pieces of a clip with stops / slow motion – the layer is then as long as the clip that is seen
async function annOverlayFile(t0, t1, w, h, onFrame, job, P) {
  if (!P) P = { list: [{ v0: t0, v1: t1, rate: 1, at: 0 }], total: t1 - t0, plain: true };
  const fps = clamp(Math.round(1 / frameDur()), 10, 60), n = Math.max(1, Math.round(P.total * fps));
  const b = await api.v3dBegin({ overlay: true, fps, w, h });
  if (!b || !b.ok) throw new Error((b && b.error) || 'the annotation layer could not be started');
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'), was = Ann.exporting, clockBack = annClockSave();
  Ann.exporting = job || { cancel: false };
  const frames = await annFrameSource(t0, t1, fps, w, h);
  try {
    for (let k = 0; k < n; k++) {
      if (job && job.cancel) { await api.v3dEnd({ cancel: true }); return null; }
      ctx.clearRect(0, 0, w, h);
      const t = annPieceSet(P, k / fps);
      drawAnnotations(ctx, w, h, t, { frame: await frames.frame(Math.max(0, Math.round((t - t0) * fps))), clk: k / fps });
      if (STOP.piece && STOP.piece.draw && typeof drawShapes === 'function') drawShapes(ctx, STOP.piece.draw.shapes, w, h);
      const blob = await new Promise(rs => c.toBlob(rs, 'image/png'));
      if (!(await api.v3dFrame(new Uint8Array(await blob.arrayBuffer())))) break;
      if (onFrame && (k % 3 === 0 || k === n - 1)) onFrame(k + 1, n);
    }
  } catch (e) { await api.v3dEnd({ cancel: true }); throw e; } finally { Ann.exporting = was; clockBack(); await frames.close(); }
  const r = await api.v3dEnd({});
  if (!r || !r.ok) throw new Error((r && r.error) || 'the annotation layer failed');
  return { path: r.file, t0, t1: P.plain ? t0 + n / fps : t1, total: n / fps, shown: !P.plain };
}

/* ---------------------------------------------------------------- the palette can be moved by its title */
(function annPaletteDrag() {
  const bar = $('#annBar'), title = bar.querySelector('.atitle'); let d = null;
  const place = (x, y) => { const wrap = $('#videoWrap').getBoundingClientRect(), r = bar.getBoundingClientRect(); x = clamp(x, 0, wrap.width - r.width); y = clamp(y, 0, wrap.height - r.height); bar.style.left = x + 'px'; bar.style.top = y + 'px'; bar.style.transform = 'none'; return [x, y]; };
  try { const p = JSON.parse(localStorage.getItem('tq_annbar') || 'null'); if (p) requestAnimationFrame(() => place(p[0], p[1])); } catch (e) { /* default place */ }
  title.title = 'Drag to move the palette (double-click: back to the left side)';
  title.addEventListener('mousedown', e => { if (e.target.closest('button')) return; const r = bar.getBoundingClientRect(), wrap = $('#videoWrap').getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top, wl: wrap.left, wt: wrap.top }; e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (d) place(e.clientX - d.wl - d.dx, e.clientY - d.wt - d.dy); });
  window.addEventListener('mouseup', () => { if (!d) return; d = null; try { localStorage.setItem('tq_annbar', JSON.stringify([parseFloat(bar.style.left), parseFloat(bar.style.top)])); } catch (e) { /* ignore */ } });
  title.addEventListener('dblclick', () => { bar.style.left = ''; bar.style.top = ''; bar.style.transform = ''; try { localStorage.removeItem('tq_annbar'); } catch (e) { /* ignore */ } });
  // a smaller window (or the side panel opening) must not leave the palette outside the video
  window.addEventListener('resize', () => { if (bar.style.left && !bar.classList.contains('hidden')) place(parseFloat(bar.style.left), parseFloat(bar.style.top)); });
  ANN_SHOW.push(() => { if (bar.style.left) requestAnimationFrame(() => place(parseFloat(bar.style.left), parseFloat(bar.style.top))); });
})();

/* ---------------------------------------------------------------- wiring */
$('#btnAnn').onclick = () => Ann.on ? annClose() : annOpen();
$('#annClose').onclick = annClose;
$('#annDone').onclick = annFinishChain;
$('#annList').onclick = annListPop;
$('#annExport').onclick = annExport;
document.addEventListener('click', e => { if (e.target && e.target.id === 'annFolStop') stopFollow(); });
$('#annKey').onclick = () => { TR.settings.annKey = TR.settings.annKey === false; markDirty(); annKeyBtn(); paintAnnotations(); };
function annKeyBtn() { const b = $('#annKey'); if (b) { b.classList.toggle('on', TR.settings.annKey !== false); b.title = TR.settings.annKey !== false ? 'Players in front of the lines, rings and zones on the grass: ON (click to turn off – e.g. when a team plays in green)' : 'Players in front of what lies on the grass: OFF (click to turn on)'; } }
ANN_SHOW.push(annKeyBtn);
function annStopsBtn() { const b = $('#annStops'); if (b) { const on = TR.settings.stops !== false; b.classList.toggle('on', on); b.title = 'Stops and slow motion while the video plays here: ' + (on ? 'ON' : 'OFF') + ' (🎬 asks when it saves)'; } }
ANN_SHOW.push(annStopsBtn);
$('#annStops').onclick = () => { TR.settings.stops = TR.settings.stops === false; markDirty(); annStopsBtn(); paintAnnotations(); };
$('#annPrev').onclick = () => annStep(-1);
$('#annNext').onclick = () => annStep(1);
$$('#annBar [data-ann]').forEach(b => b.onclick = () => annSetTool(b.dataset.ann));
$$('#annBar [data-zshape]').forEach(b => b.onclick = () => annSetZoneShape(b.dataset.zshape));
$$('#annBar [data-acolor]').forEach(b => b.onclick = () => annSetColour(b.dataset.acolor));
HOOKS.tick.push(() => { if (Ann.on || (TR.anns || []).length) paintAnnotations(); });
HOOKS.render.push(tab => { if (!tab || tab === 'resize') { annCount(); if (Ann.sel && !annById(Ann.sel)) Ann.sel = null; annSelBar(); paintAnnotations(); } });
HOOKS.key.push(e => {
  if (!Ann.on || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === 'Enter' && Ann.tool === 'chain') { e.preventDefault(); annFinishChain(); return true; }
  // corners clicked in 3D (3.8)
  if (Ann.tool === 'zone' && typeof A3 !== 'undefined' && A3.zpts && A3.zpts.length) {
    if (e.key === 'Enter') { e.preventDefault(); a3ZoneFinish(); return true; }
    if (e.key === 'Backspace') { e.preventDefault(); A3.zpts.pop(); if (!A3.zpts.length) A3.zpts = null; V3.dirty = true; return true; }
    if (e.key === 'Escape') { e.preventDefault(); A3.zpts = null; V3.dirty = true; return true; }
  }
  if (Ann.tool === 'zone' && Ann.zpts && Ann.zpts.length) {
    if (e.key === 'Enter') { e.preventDefault(); annZoneFinishPts(); return true; }
    if (e.key === 'Backspace') { e.preventDefault(); Ann.zpts.pop(); if (!Ann.zpts.length) Ann.zpts = null; paintAnnotations(); return true; }
    if (e.key === 'Escape') { e.preventDefault(); Ann.zpts = null; Ann.cursorPt = null; $('#annHint').textContent = ANN_ZSHAPES[Ann.zshape].hint; paintAnnotations(); return true; }
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && Ann.sel && !Ann.tool && !TR.on) { e.preventDefault(); annDelete(Ann.sel); return true; }
  if (e.key === 'Escape') { if (Ann.fix) { Ann.fix = null; annView.classList.remove('edit'); $('#annHint').textContent = ''; annSetTool(null); } else if (Ann.stage) { Ann.stage = null; Ann.cursorPt = null; $('#annHint').textContent = ANN_TYPES[Ann.tool].hint; paintAnnotations(); } else if (Ann.tool) annSetTool(null); else if (Ann.sel) annSelect(null); else annClose(); return true; }
  return false;
});
video.addEventListener('pause', annKick);
// 4.1: while the video plays the palette fades, so the graphics under it (a caption bar, a line on the left) can be
// seen; it comes back on the mouse and when the video stops
video.addEventListener('play', () => { $('#annBar').classList.add('dim'); $('#annInfo').classList.add('dim'); });
video.addEventListener('pause', () => { $('#annBar').classList.remove('dim'); $('#annInfo').classList.remove('dim'); });
video.addEventListener('seeked', () => { paintAnnotations(); annKick(); });
window.addEventListener('resize', () => paintAnnotations());
