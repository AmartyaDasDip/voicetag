/* TACTIQ ANALYST – 👥 every player on the picture (3.5, after LiveTag.Pro's dynamic drawing).
   When the video stands still and you are about to pick players – an annotation tool, “🎯 fix tracking” or the
   tracking mode – the AI looks at the picture on the screen and puts a thin box on every person on the pitch.
   Click a box: a player who is tracked already is taken as he is; a player who is not tracked yet gets a new track
   and is followed (🎯) from this picture on for as long as the annotation lasts – so nobody has to be tracked
   before he can be drawn on. In tracking mode a box is where the click lands on his feet. */
'use strict';
const PK = { key: null, t: null, boxes: [], busy: null, hover: -1, err: null, timer: 0, seq: 0, warned: false };

const pickAvailable = () => !!(api.aiDetect && hasVideo() && video.videoWidth);
// the tools that pick players (not a zone or a free arrow)
// (a ghost's second click is a spot on the grass; a vision cone's can be a player)
const annPicksPlayers = () => typeof Ann !== 'undefined' && Ann.on && (Ann.fix || (Ann.tool && ANN_TYPES[Ann.tool] && ANN_TYPES[Ann.tool].picks > 0 && !(Ann.stage && Ann.stage.where && Ann.tool !== 'vision')));
function pickWanted() {
  if (!pickAvailable() || !video.paused || (typeof Ann !== 'undefined' && Ann.exporting)) return false;
  if (typeof CH !== 'undefined' && CH.on) return true;      // 4.0: choosing players to track
  if (annPicksPlayers()) return TR.settings.boxes !== false;
  return !!(TR.on && TR.settings.boxes !== false);
}
const pickKey = () => (videoInfo && (videoInfo.playPath || videoInfo.path) || '') + '@' + qt(video.currentTime);
// the boxes of the picture on the screen ([] while they are being looked for or for another picture)
const pickBoxes = () => PK.key === pickKey() ? PK.boxes : [];

/* ---------------------------------------------------------------- looking at the picture */
function pickRefresh(soon) {
  clearTimeout(PK.timer);
  if (!pickWanted()) { if (PK.hover >= 0) PK.hover = -1; return; }
  if (PK.key === pickKey() || (PK.busy && PK.busy.key === pickKey())) return;
  PK.timer = setTimeout(pickLook, soon ? 30 : 180);
}
async function pickLook() {
  if (!pickWanted()) return;
  const key = pickKey(); if (PK.key === key || (PK.busy && PK.busy.key === key)) return;
  const vw = video.videoWidth, vh = video.videoHeight, w = Math.min(vw, 1920) & ~1, h = Math.round(w * vh / vw / 2) * 2;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(video, 0, 0, w, h);
  const job = PK.busy = { key, seq: ++PK.seq };
  pickPaint();
  let r;
  try { r = await api.aiDetect({ pixels: ctx.getImageData(0, 0, w, h).data, w, h }); }
  catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
  if (PK.busy === job) PK.busy = null;
  if (!r || r.ok === false) {
    PK.err = (r && r.error) || 'unknown error';
    if (!PK.warned) { PK.warned = true; toast('👥 The players could not be found on this picture: ' + PK.err + ' – click the players’ markers instead', 'bad', 5000); }
    pickPaint(); return;
  }
  PK.err = null; PK.key = key; PK.t = qt(video.currentTime); PK.boxes = r.boxes || []; PK.hover = -1; PK.ms = r.ms;
  pickPaint();
  if (key !== pickKey()) pickRefresh(true);   // the picture changed meanwhile
}
function pickPaint() {
  if (typeof CH !== 'undefined' && CH.on) choosePaint();
  if (typeof paintAnnotations === 'function') paintAnnotations();
  if (TR.on) paintTracking(true);
}

/* ---------------------------------------------------------------- boxes ↔ tracks */
const pickFeet = b => [b.x + b.w / 2, b.y + b.h];
// the track standing in a box at t (his feet in the lower part of the box), nearest to the box's feet
function pickTrackOf(b, t = video.currentTime) {
  let best = null; const [fx, fy] = pickFeet(b);
  TR.tracks.forEach(tk => {
    if (tk.kind === 'ball' || !trackDrawn(tk)) return;
    const p = posAt(tk, t); if (!p || p.kind === 'status' || p.x == null) return;
    if (p.x < b.x - b.w * 0.35 || p.x > b.x + b.w * 1.35 || p.y < b.y + b.h * 0.55 || p.y > b.y + b.h * 1.25) return;
    const d = Math.hypot((p.x - fx) / b.w, (p.y - fy) / b.h);
    if (!best || d < best.d) best = { tk, d };
  });
  return best && best.tk;
}
// the box under a point (0-1 of the picture): inside it, or just around it; the smallest one wins
function pickBoxAt(x, y) {
  let best = -1, area = Infinity;
  pickBoxes().forEach((b, i) => {
    const mx = Math.max(0.004, b.w * 0.15), my = Math.max(0.006, b.h * 0.08);
    if (x < b.x - mx || x > b.x + b.w + mx || y < b.y - my || y > b.y + b.h + my) return;
    if (b.w * b.h < area) { area = b.w * b.h; best = i; }
  });
  return best;
}
// a guess of the team from the shirt colour: the AI tracks' colours of each team, otherwise the kit colours
function pickTeamGuess(shirt, kit) {
  if (!shirt) return 'Home';
  // 5.0: kits measured against the grass, when the tracks of both teams have them
  if (kit && kit.f) {
    const mk = team => { const c = TR.tracks.filter(tk => tk.team === team && tk.kind === 'player' && tk.ai && tk.ai.kit && tk.ai.kit.f); if (c.length < 2) return null; const med = (sel, i) => { const v = c.map(tk => tk.ai.kit[sel]).filter(Boolean).map(x => x[i]).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; }, q = [0, 1, 2].map(i => med('q', i)); return { f: [0, 1, 2].map(i => med('f', i)), q: q[0] == null ? null : q }; };
    const h = mk('Home'), a = mk('Away'); if (h && a) { const dh = kitMeasure(kit, h), da = kitMeasure(kit, a); return Math.min(dh, da) > 60 ? 'Neutral' : da < dh ? 'Away' : 'Home'; }
  }
  const mean = team => { const c = TR.tracks.filter(tk => tk.team === team && tk.kind === 'player' && tk.ai && tk.ai.colour); if (!c.length) return null; return [0, 1, 2].map(i => c.reduce((s, tk) => s + tk.ai.colour[i], 0) / c.length); };
  const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : null; };
  const H = mean('Home') || hex(config.general.homeColor), A = mean('Away') || hex(config.general.awayColor);
  const d = c => c ? Math.hypot(c[0] - shirt[0], c[1] - shirt[1], c[2] - shirt[2]) : Infinity;
  const dh = d(H), da = d(A);
  if (Math.min(dh, da) > 125 && (mean('Home') || mean('Away'))) return 'Neutral';   // neither kit (a referee, a keeper)
  return da < dh ? 'Away' : 'Home';
}
function pickLabel(team) {
  const pre = team === 'Away' ? 'A' : team === 'Home' ? 'H' : 'X', used = new Set(TR.tracks.map(tk => tk.label));
  let n = TR.tracks.filter(tk => tk.team === team).length + 1;
  while (used.has(pre + n)) n++;
  return pre + n;
}
// a new track for the player in box b, with his feet as the first keyframe (the caller has made the undo step)
function pickNewTrack(b, t = video.currentTime) {
  const team = pickTeamGuess(b.shirt, b.kit);
  const tk = newTrack({ team, kind: team === 'Neutral' ? 'other' : 'player', label: pickLabel(team), picked: true });
  if (b.shirt && team === 'Neutral') tk.color = '#' + b.shirt.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const [x, y] = pickFeet(b);
  setPoint(tk, t, { x, y, src: 'manual', vis: 'v' });
  return tk;
}
// does a track know where the player is for the next `dur` seconds? (otherwise he is followed from t)
function pickCovers(tk, t, dur) {
  for (let s = t + 0.2; s <= t + dur + 1e-6; s += 0.2) { const p = posAt(tk, s); if (!p || p.kind === 'status' || p.x == null) return false; }
  return true;
}
// make sure the player is followed from t for dur seconds (queued after the players picked before him)
function pickEnsureFollowed(tk, t, dur, why) {
  if (!followWanted(tk) || pickCovers(tk, t, Math.min(dur, 30))) return false;
  const p = posAt(tk, t); if (!p || p.kind === 'status' || p.x == null) return false;
  queueFollow(tk, t, p.x, p.y, { maxSec: Math.max(1, dur + 0.4), stay: true, why: why || 'ann' });
  return true;
}

/* ---------------------------------------------------------------- drawing the boxes */
function drawPickBoxes(ctx, W, H, opt = {}) {
  const boxes = pickBoxes(), lw = Math.max(1, W / 1100);
  ctx.save();
  if (PK.busy && PK.busy.key === pickKey() && !boxes.length) {
    const fs = Math.max(11, Math.round(H * 0.02));
    ctx.font = `600 ${fs}px Inter, "Segoe UI", Arial, sans-serif`; ctx.fillStyle = 'rgba(0,0,0,.55)';
    const s = '👥 looking for the players…', w = ctx.measureText(s).width + fs;
    ctx.fillRect(W / 2 - w / 2, fs * 0.6, w, fs * 1.7); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, W / 2, fs * 1.45);
  }
  const picked = new Set(opt.picked || []);
  boxes.forEach((b, i) => {
    const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H, hov = i === PK.hover, tk = pickTrackOf(b);
    const on = tk && picked.has(tk.id);
    ctx.lineWidth = hov ? lw * 2.6 : lw * 1.4;
    ctx.strokeStyle = hov ? '#ff4fd8' : on ? '#ffd23b' : tk ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.6)';
    ctx.setLineDash(tk || hov ? [] : [lw * 4, lw * 3]);
    if (hov) { ctx.fillStyle = 'rgba(255,79,216,.12)'; ctx.fillRect(x, y, w, h); }
    ctx.strokeRect(x, y, w, h);
    // a tracked player's short name on the box; a not yet tracked one gets a small ＋
    if (tk || hov) {
      const fs = Math.max(9, Math.min(15, Math.round(h * 0.2))), s = tk ? trackShort(tk) : '＋';
      ctx.setLineDash([]); ctx.font = `700 ${fs}px Inter, "Segoe UI", Arial, sans-serif`;
      const tw = ctx.measureText(s).width + fs * 0.6;
      ctx.fillStyle = tk ? trackColor(tk) : '#ff4fd8'; ctx.fillRect(x, y - fs * 1.25, tw, fs * 1.25);
      ctx.fillStyle = tk && tk.kind === 'ref' ? '#f4d03f' : '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(s, x + fs * 0.3, y - fs * 0.6);
    }
  });
  ctx.restore();
}
// hover from a mouse event on an overlay canvas; returns true when it changed
function pickHover(e, el) {
  const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const i = pickBoxAt(x, y); if (i === PK.hover) return false;
  PK.hover = i; return true;
}

/* ---------------------------------------------------------------- tracking mode: a click on a box */
// returns true when the click was handled here
function pickTrackingClick(e, x, y) {
  const i = pickBoxAt(x, y); if (i < 0) return false;
  const b = pickBoxes()[i], had = pickTrackOf(b), sel = selTrack(), t = video.currentTime;
  if (sel && sel.kind === 'ball' && !e.shiftKey && !e.altKey) return false;   // the ball goes where you click
  if (had && (e.shiftKey || !sel)) { TR.sel = had.id; renderTrackTab(); paintTracking(true); return true; }
  if (!sel || e.altKey) {
    // nobody chosen (or Alt): this player gets his own new track and is followed from here
    checkpoint();
    const tk = pickNewTrack(b, t); TR.sel = tk.id;
    autosave(); paintTracking(true); renderTrackTab();
    toast(`👥 New track ${trackLabel(tk)} (${teamName(tk.team)}) – change the team in the Track tab if it is wrong`, 'ok', 3000);
    if (followWanted(tk)) { const [fx, fy] = pickFeet(b); startFollow(tk, t, fx, fy); }
    return true;
  }
  // the chosen player is here: his keyframe goes onto the feet in the box
  checkpoint();
  const [fx, fy] = pickFeet(b);
  setPoint(sel, t, { x: fx, y: fy, src: 'manual', vis: 'v' });
  autosave(); paintTracking(true); renderTrackTab();
  if (followWanted(sel)) startFollow(sel, t, fx, fy);
  else if (TR.settings.autoAdvance) setTimeout(() => advance(1), 60);
  return true;
}
trackView.addEventListener('mousemove', e => { if (TR.on && !TR.drag && pickBoxes().length && pickHover(e, trackView)) paintTracking(true); });
trackView.addEventListener('mouseleave', () => { if (PK.hover >= 0) { PK.hover = -1; pickPaint(); } });

/* ---------------------------------------------------------------- when to look */
video.addEventListener('pause', () => pickRefresh());
video.addEventListener('seeked', () => pickRefresh());
video.addEventListener('play', () => { clearTimeout(PK.timer); PK.hover = -1; });
HOOKS.render.push(() => pickRefresh());
