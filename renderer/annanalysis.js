/* TACTIQ ANALYST – 4.2: analysis graphics worked out from where the players are (after the tools of KlipDraw,
   Coach Paint, Once Sport, Viz Libero and the "pitch control" pictures of data analysts):
   · 👁 vision cone (reworked) and 👀 scanning – where a player looks and his checks over the shoulders, counted
   · 🔀 pass options – lanes from the man on the ball to his team-mates: open, tight or cut out by an opponent
   · 🔥 pressure – the opponents closing him down, their distance, how hot it is
   · 🌓 cover shadow – the area a presser hides from the ball, and who it cuts off
   · 🧩 space control – every player's cell of the pitch (Voronoi) in his team's colour, the share of each team
   · 🥅 shot angle and 🧱 free kick – the angle to the posts, the distance, the part of the goal that is blocked
   · ▦ pitch grid – thirds, five lanes (half-spaces), the 18 zones
   · ⏱ timer and ☄ ball trail
   They are drawn with the same plates, glass and light as the other graphics (annpaint.js / annrender.js). */
'use strict';
const AN_OPEN = '#35e07a', AN_TIGHT = '#ffb020', AN_CUT = '#ff4d4d';
const AN_STATE_COL = { open: AN_OPEN, tight: AN_TIGHT, cut: AN_CUT };
const AN_BALL_JUMP = 1.8;   // metres in 0.04 s (45 m/s) – faster than any shot: the tracking jumped

/* ---------------------------------------------------------------- options (⚙) of the new kinds */
Object.assign(ANN_OPTS, {
  scan: [
    { k: 'n', label: 'Checks', type: 'sel', def: 2, choices: [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6']] },
    { k: 'reach', label: 'How far round', type: 'sel', def: 120, choices: [[90, '90° – to the side'], [120, '120° – over the shoulder'], [150, '150° – behind him']] },
    { k: 'first', label: 'First check', type: 'sel', def: 'left', choices: [['left', 'over the left shoulder'], ['right', 'over the right shoulder']] },
    { k: 'len', label: 'How far he looks', type: 'sel', def: 14, choices: [[9, '9 m'], [14, '14 m'], [20, '20 m']] },
    { k: 'counter', label: 'Count the checks', type: 'bool', def: true }
  ],
  passes: [
    { k: 'max', label: 'Team-mates up to', type: 'sel', def: 40, choices: [[25, '25 m'], [40, '40 m'], [60, '60 m']] },
    { k: 'show', label: 'Lanes', type: 'sel', def: 'all', choices: [['all', 'all – open, tight, cut out'], ['open', 'open and tight only'], ['best', 'only the best one']] },
    { k: 'best', label: 'The best option pulses', type: 'bool', def: true },
    { k: 'labels', label: 'Distances in metres', type: 'bool', def: true },
    { k: 'count', label: 'Count over his head', type: 'bool', def: true }
  ],
  pressure: [
    { k: 'radius', label: 'Opponents within', type: 'sel', def: 10, choices: [[6, '6 m'], [10, '10 m'], [15, '15 m']] },
    { k: 'circle', label: 'Circle of that size', type: 'bool', def: true },
    { k: 'labels', label: 'Distances in metres', type: 'bool', def: true },
    { k: 'callout', label: 'Box over his head', type: 'bool', def: true }
  ],
  cover: [
    { k: 'len', label: 'Shadow length', type: 'sel', def: 15, choices: [[10, '10 m'], [15, '15 m'], [22, '22 m']] },
    { k: 'cut', label: 'Mark who it cuts off', type: 'bool', def: true },
    { k: 'line', label: 'Line from the ball', type: 'bool', def: true }
  ],
  space: [
    { k: 'reach', label: 'Each player’s space', type: 'sel', def: 14, choices: [[0, 'up to the next player (whole pitch)'], [10, 'within 10 m'], [14, 'within 14 m'], [20, 'within 20 m']] },
    { k: 'teams', label: 'Teams', type: 'sel', def: 'both', choices: [['both', 'both'], ['Home', 'home team only'], ['Away', 'away team only']] },
    { k: 'share', label: 'Share of each team (bar)', type: 'bool', def: true },
    { k: 'edges', label: 'Cell edges', type: 'bool', def: true }
  ],
  shot: [
    { k: 'block', label: 'Part of the goal blocked', type: 'bool', def: true },
    { k: 'labels', label: 'Distance, angle, % open', type: 'bool', def: true }
  ],
  freekick: [
    { k: 'wall', label: 'Wall', type: 'sel', def: 4, choices: [[0, 'no wall'], [2, '2 players'], [3, '3 players'], [4, '4 players'], [5, '5 players'], [6, '6 players']] },
    { k: 'circle', label: '9.15 m circle', type: 'bool', def: true },
    { k: 'angle', label: 'Angle to the posts', type: 'bool', def: true },
    { k: 'labels', label: 'Distance to goal', type: 'bool', def: true }
  ],
  pitch: [
    { k: 'grid', label: 'Grid', type: 'sel', def: 'both', choices: [['thirds', 'thirds'], ['lanes', 'five lanes (half-spaces)'], ['both', 'thirds × lanes (15 zones)'], ['zones18', '18 zones (6 × 3)']] },
    { k: 'hi', label: 'Lit up', type: 'sel', def: 'halfspaces', choices: [['none', 'nothing'], ['halfspaces', 'the half-spaces'], ['wings', 'the wings'], ['centre', 'the centre lane'], ['final', 'the final third'], ['middle', 'the middle third'], ['zone14', 'zone 14']] },
    { k: 'labels', label: 'Names on the grass', type: 'bool', def: true },
    { k: 'team', label: 'Seen from', type: 'sel', def: 'Home', field: true, choices: [['Home', 'the home team attacking'], ['Away', 'the away team attacking']] }
  ],
  timer: [
    { k: 'target', label: 'Target', type: 'sel', def: 5, choices: [[0, 'none – just count'], [3, '3 s'], [5, '5 s (counter-press)'], [6, '6 s'], [8, '8 s'], [10, '10 s']] },
    { k: 'dir', label: 'Counting', type: 'sel', def: 'up', choices: [['up', 'up from 0'], ['down', 'down to 0']] },
    { k: 'size', label: 'Size', type: 'sel', def: 1, choices: [[0.75, 'small'], [1, 'normal'], [1.3, 'big']] }
  ],
  balltrail: [
    { k: 'len', label: 'Trail', type: 'sel', def: 2, choices: [[1, 'the last 1 s'], [2, 'the last 2 s'], [4, 'the last 4 s'], [0, 'from the start of the annotation']] },
    { k: 'dots', label: 'Dots every 0.2 s', type: 'bool', def: true }
  ]
});

/* ---------------------------------------------------------------- geometry */
const anD = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1]);
const anLerp = (A, B, k) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k];
const anPolar = (P, an, r) => [P[0] + Math.cos(an) * r, P[1] + Math.sin(an) * r];
const anUnit = (A, B) => { const d = anD(A, B) || 1; return [(B[0] - A[0]) / d, (B[1] - A[1]) / d]; };
// a fan on the grass from P (or from radius r0) out to r, between the angles a0 and a1
function anWedge(P, a0, a1, r, r0 = 0, n = 20) {
  const out = [];
  if (r0 <= 0) out.push(P);
  for (let i = 0; i <= n; i++) out.push(anPolar(P, a0 + (a1 - a0) * i / n, r));
  if (r0 > 0) for (let i = n; i >= 0; i--) out.push(anPolar(P, a0 + (a1 - a0) * i / n, r0));
  return out;
}
const anArc = (P, a0, a1, r, n = 20) => Array.from({ length: n + 1 }, (_, i) => anPolar(P, a0 + (a1 - a0) * i / n, r));
// is a point inside a polygon?
function anInside(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
// a convex polygon cut to the half-plane n·x ≤ c
function anClip(C, nx, ny, c) {
  const out = [], n = C.length;
  for (let i = 0; i < n; i++) {
    const A = C[i], B = C[(i + 1) % n], da = nx * A[0] + ny * A[1] - c, db = nx * B[0] + ny * B[1] - c;
    if (da <= 0) out.push(A);
    if ((da <= 0) !== (db <= 0)) { const k = da / (da - db); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
  }
  return out.length >= 3 ? out : null;
}
// a convex polygon cut to another convex polygon (its centre on the inside)
function anClipConvex(C, K) {
  const cx = K.reduce((s, q) => s + q[0], 0) / K.length, cy = K.reduce((s, q) => s + q[1], 0) / K.length;
  for (let i = 0; i < K.length && C; i++) {
    const a = K[i], b = K[(i + 1) % K.length]; let nx = b[1] - a[1], ny = a[0] - b[0], c = nx * a[0] + ny * a[1];
    if (nx * cx + ny * cy > c) { nx = -nx; ny = -ny; c = -c; }
    C = anClip(C, nx, ny, c);
  }
  return C;
}
// the players of both teams on the pitch at t: { tk, team, m (ground point), gk }
function anPlayers(S, t = S.t) {
  const out = [];
  TR.tracks.forEach(tk => {
    if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) return;
    const p = annPos(tk, t); if (!p || (S.G.real && !p.m)) return;
    const m = apGround(S, tk, t); if (!m) return;
    out.push({ tk, team: tk.team, m, gk: typeof isKeeper === 'function' && isKeeper(tk) });
  });
  return out;
}
// the goal a team attacks at t: its goal line x, the middle, the posts and which way is forward (+1 / −1)
function anGoal(team, t) {
  const { L, W } = pitchDims(), own = annOwnGoal(team, t), x = own === 0 ? L : 0;
  return { x, c: [x, W / 2], p1: [x, W / 2 - 3.66], p2: [x, W / 2 + 3.66], dir: own === 0 ? 1 : -1 };
}
// the nearest opponent to a pass from A to B: how far from the line he stands and where he would cut it
function anLaneClear(A, B, opps) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1; let clear = Infinity, at = null;
  opps.forEach(o => {
    const u = ((o.m[0] - A[0]) * dx + (o.m[1] - A[1]) * dy) / L2; if (u < 0.04 || u > 1.02) return;
    const X = [A[0] + dx * u, A[1] + dy * u], d = anD(X, o.m);
    if (d < clear) { clear = d; at = X; }
  });
  return { clear, at };
}
// the plates of a dashed straight line from A to B (quads, for one gSlab)
function anDashPolys(A, B, w, dash, gap) {
  const L = anD(A, B), u = anUnit(A, B), out = [];
  for (let d = 0; d < L - 0.05; d += dash + gap) { const e = Math.min(L, d + dash), Q = gBand([[A[0] + u[0] * d, A[1] + u[1] * d], [A[0] + u[0] * e, A[1] + u[1] * e]], w); if (Q) out.push(Q); }
  return out;
}
// a dashed plate line (all its dashes one plate: one shadow, one fill – quicker than a plate per dash)
function anDashPlate(g, A, B, w, col, dash, gap) {
  const polys = anDashPolys(A, B, w, dash, gap); if (!polys.length) return;
  const m = anLerp(A, B, 0.5); gSlab(g, polys, col, { toward: gToward(g.G, m[0], m[1]), th: clamp(w * 0.2, 0.03, 0.1), blur: w * 0.5 });
}
// a small label in another colour (the colour block of the pill)
function anPill(S, x, y, text, col, raw) { return apPill(S, x, y, text, { col, raw }); }
// over a player's head (pixels)
function anHead(S, P, up = 1.25) { const b = apBody(S, P); return b ? { x: b.x, y: b.y - b.body - S.fs * up, b } : null; }

/* ---------------------------------------------------------------- shared pieces on the grass */
// 4.2: a cone of light – glass strongest at the eye, a lighter beam down its middle, plate edges fading out, a soft
// rim, distance arcs and (o.pulse = clock) a light running out from the eye. 4.4.3 (o.eye): drawn at the height of his
// eyes, it opens just in front of his face, so that his head stays seen
function apCone(g, S, P, dir, half, len, col, o = {}) {
  if (len <= 0.2 || half <= 0.005) return null;
  const a0 = o.alpha != null ? o.alpha : 1, n = clamp(Math.round(half * 46), 10, 48), C = anWedge(P, dir - half, dir + half, len, 0, n);
  const e = o.eye ? clamp(1.2 / len, 0.04, 0.3) : 0, rg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], len);
  if (e) { rg.addColorStop(0, hexA(col, 0)); rg.addColorStop(e, hexA(col, 0.62 * a0)); }
  else rg.addColorStop(0, hexA(col, 0.66 * a0));
  rg.addColorStop(Math.max(0.32, e + 0.05), hexA(col, 0.42 * a0)); rg.addColorStop(0.72, hexA(col, 0.2 * a0)); rg.addColorStop(1, hexA(col, 0.05 * a0));
  gPath(g, C); g.fillStyle = rg; g.fill();
  if (o.core !== false) {
    const K = anWedge(P, dir - half * 0.3, dir + half * 0.3, len * 0.97, 0, 12), cg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], len);
    if (e) { cg.addColorStop(0, hexA(lite(col, 0.7), 0)); cg.addColorStop(e, hexA(lite(col, 0.7), 0.32 * a0)); }
    else cg.addColorStop(0, hexA(lite(col, 0.7), 0.34 * a0));
    cg.addColorStop(Math.max(0.55, e + 0.05), hexA(lite(col, 0.6), 0.1 * a0)); cg.addColorStop(1, hexA(lite(col, 0.6), 0));
    gPath(g, K); g.fillStyle = cg; g.fill();
  }
  if (o.arcs) { const st = len > 24 ? 10 : 5; for (let r = st; r < len - 1.8; r += st) gRibbon(g, anArc(P, dir - half, dir + half, r, 18), 0.07, lite(col, 0.45), { light: true, halo: 0.05, shadow: false, alpha: 0.5 * a0, glow: false }); }
  if (o.pulse != null) {
    const ph = (o.pulse * 0.42) % 1, r = len * (0.08 + 0.92 * ph);
    gRibbon(g, anArc(P, dir - half * 0.98, dir + half * 0.98, r, 18), 0.32, lite(col, 0.5), { light: true, halo: 0.12, shadow: false, alpha: 0.55 * (1 - ph) * a0, glow: false });
  }
  if (o.rim !== false) gRibbon(g, anArc(P, dir - half, dir + half, len, 26), 0.12, col, { light: true, halo: 0.1, shadow: false, alpha: 0.6 * a0 });
  const e1 = anPolar(P, dir - half, len), e2 = anPolar(P, dir + half, len), r0 = e ? Math.min(0.8, len * 0.3) : 0;
  gRibbon(g, [anPolar(P, dir - half, r0), e1], 0.13, col, { grad: [e1, P], halo: 0.1, alpha: a0 });
  gRibbon(g, [anPolar(P, dir + half, r0), e2], 0.13, col, { grad: [e2, P], halo: 0.1, alpha: a0 });
  return C;
}
// a notch on a player ring pointing where he looks (a small plate triangle outside the ring)
function apNotch(g, P, dir, R, col) {
  if (R <= 0.05) return;
  const u = [Math.cos(dir), Math.sin(dir)], n = [-u[1], u[0]];
  const tip = [P[0] + u[0] * R * 1.75, P[1] + u[1] * R * 1.75], b = [P[0] + u[0] * R * 1.12, P[1] + u[1] * R * 1.12];
  gSlab(g, [[tip, [b[0] + n[0] * R * 0.42, b[1] + n[1] * R * 0.42], [b[0] - n[0] * R * 0.42, b[1] - n[1] * R * 0.42]]], col, { toward: gToward(g.G, b[0], b[1]), th: 0.04, blur: 0.2 });
}
// the blind side behind a player: a dark fan with fine stripes and its name painted on it
function apBlindSide(g, S, P, dir, k, col) {
  const half = 58 * Math.PI / 180, len = 9.5 * k; if (len < 0.5) return;
  const back = dir + Math.PI, F = anWedge(P, back - half, back + half, len, 1.15, 30);
  const rg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], len);
  rg.addColorStop(0, 'rgba(5,8,14,0.58)'); rg.addColorStop(0.6, 'rgba(5,8,14,0.34)'); rg.addColorStop(1, 'rgba(5,8,14,0.04)');
  gPath(g, F); g.fillStyle = rg; g.fill();
  // fine diagonal stripes in the colour, fading out with the fan
  g.save(); gPath(g, F); g.clip();
  const ha = back + Math.PI / 4, u = [Math.cos(ha), Math.sin(ha)], n = [-u[1], u[0]];
  for (let s = -len; s <= len; s += 0.9) {
    const c = [P[0] + n[0] * s, P[1] + n[1] * s], A = [c[0] - u[0] * len, c[1] - u[1] * len], B = [c[0] + u[0] * len, c[1] + u[1] * len];
    gPath(g, gBand([A, B], 0.16), true); g.fillStyle = hexA(col, 0.16); g.fill();
  }
  g.restore();
  apLoopEdge(g, anArc(P, back - half, back + half, len, 24).concat(anArc(P, back + half, back - half, 1.15, 6)), 0.09, lite(col, 0.3), 1, { dashed: true, flat: true });
  const m = anPolar(P, back, len * 0.6);
  if (k >= 1) gText(g, g.G || S.G, m[0], m[1], 'BLIND SIDE', 1.25, '#ffffff', { font: AR_FONT_COND, outline: 'rgba(0,0,0,0.5)' });
}

/* ---------------------------------------------------------------- 👁 vision 2.0 */
function apVisionP(S) {
  const { a, t, col, G, tk } = S, P = apGround(S, tk); if (!P) return;
  const q = annVisionTarget(a, t, annGeo(t)); if (!q) return;
  const Q = a.tracks[1] ? apGround(S, annTrack(a.tracks[1])) : (G.real ? q.m : gpt(G, q)); if (!Q) return;
  const kO = ease.out(annIn(a, t, 0.6)), kW = ease.inOut(annIn(a, t, 0.55, 0.12));
  const half = (annOpt(a, 'angle') || 36) / 2 * Math.PI / 180, d0 = anD(P, Q) || 1;
  const full = annOpt(a, 'len') || Math.max(6, d0 * 1.04), len = full * kO, dir = Math.atan2(Q[1] - P[1], Q[0] - P[0]);
  const hw = half * (0.2 + 0.8 * kW), side = annOpt(a, 'side') !== false, blind = annOpt(a, 'blind');
  const sh = Math.min(Math.PI * 0.6, half * 3.2), ext = [P, anPolar(P, dir - sh, full), anPolar(P, dir + sh, full), anPolar(P, dir, full)].concat(blind ? [anPolar(P, dir + Math.PI, 9)] : []);
  let C = null;
  // on the grass: his ring, with a notch where he looks, and the ring of the team-mate he looks at
  apGroundLayer(S, gBounds(a.tracks[1] ? [P, Q] : [P], 2.5), g => {
    const pop = apPop(S);
    apRing(g, P, 0.85, 'classic', col, '#ffffff', 0, 'circle', apRingAn(S, 0, { ripple: false })); apNotch(g, P, dir, 0.85 * pop, col);
    if (a.tracks[1]) { const r2 = apRingAn(S, 0.5, { dur: 0.45, ripple: false }); if (r2) apRing(g, Q, 0.85, 'duo', col, null, 0, 'circle', r2); }
  });
  // 4.4.3: what he sees starts at his eyes – the cone, his side vision and his blind side at the height of his eyes
  // (looking at a team-mate, the cone reaches that player's eyes: eye contact)
  const E = apEyeLayer(S, gBounds(ext, 2), g => {
    if (blind) apBlindSide(g, S, P, dir, kO, col);
    // side vision: a wide, faint fan round the cone, shorter
    if (side) {
      const s2 = sh * (0.2 + 0.8 * kW), sl = len * 0.6, F = anWedge(P, dir - s2, dir + s2, sl, 0.35, 36), fg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], sl);
      fg.addColorStop(0, hexA(col, 0)); fg.addColorStop(clamp(1.2 / sl, 0.04, 0.4), hexA(col, 0.2)); fg.addColorStop(0.55, hexA(col, 0.08)); fg.addColorStop(1, hexA(col, 0));
      gPath(g, F); g.fillStyle = fg; g.fill();
    }
    C = apCone(g, S, P, dir, hw, len, col, { arcs: annOpt(a, 'arcs') !== false && kO >= 1, pulse: annOpt(a, 'pulse') !== false && kO >= 1 ? S.clk : null, eye: true });
  });
  const EG = E && E.G || G;
  if (C) apHitIn(S, EG, C);
  if (a.text && kO >= 1) { const M = anPolar(P, dir, len * 0.55), m = g2s(EG, M[0], M[1]); if (m) apHitRect(S, apPill(S, m[0], m[1], a.text)); }
}

/* ---------------------------------------------------------------- 👀 scanning: checks over the shoulders */
// when each check happens in the annotation: n checks spread over its time, each about a second (out, look, back)
function anScanPlan(a, n) {
  const D = Math.max(0.6, a.t1 - a.t0), lead = Math.min(0.6, D * 0.15), use = Math.max(0.5, D - lead - 0.3);
  const d = Math.min(1.05, use / Math.max(1, n) * 0.95), gap = n > 1 ? Math.max(0, (use - d) / (n - 1)) : 0;
  return Array.from({ length: n }, (_, i) => ({ s: a.t0 + lead + (n > 1 ? i * gap : (use - d) / 2), d }));
}
// how far round his head is during a check (0 → 1 → 0): a quick turn, a look, back to the front
const anScanEnv = u => u < 0 || u > 1 ? 0 : u < 0.3 ? ease.out(u / 0.3) : u < 0.6 ? 1 : 1 - ease.inOut((u - 0.6) / 0.4);
function apScanP(S) {
  const { a, t, col, G, tk } = S, P = apGround(S, tk); if (!P) return;
  const q = annVisionTarget(a, t, annGeo(t));
  const Q = a.tracks[1] ? apGround(S, annTrack(a.tracks[1])) : q ? (G.real ? q.m : gpt(G, q)) : null;
  const face = Q && anD(P, Q) > 0.3 ? Math.atan2(Q[1] - P[1], Q[0] - P[0]) : 0;
  const n = Math.max(1, Math.round(annOpt(a, 'n') || 2)), reach = (annOpt(a, 'reach') || 120) * Math.PI / 180, L0 = annOpt(a, 'len') || 14;
  // his left is −90° from where he faces (the pitch y runs towards the camera)
  const first = annOpt(a, 'first') === 'right' ? 1 : -1, side = i => first * (i % 2 ? -1 : 1);
  const still = annStill(), kIn = ease.out(annIn(a, t, 0.5)), half = 16 * Math.PI / 180;
  // the checks done and the one going on: from the annotation's time, or (paused) a calm loop of one check each way
  let off = 0, done = 0, peaks = [];
  if (still) {
    const ph = (S.clk % 3.4) / 3.4, u1 = ph / 0.42, u2 = (ph - 0.5) / 0.42;
    off = anScanEnv(u1) * side(0) * reach + anScanEnv(u2) * side(1) * reach; done = n;
    peaks = Array.from({ length: Math.min(n, 2) }, (_, i) => ({ i, age: 0 }));
  } else {
    anScanPlan(a, n).forEach((p, i) => {
      const u = (t - p.s) / p.d; if (u >= 0 && u <= 1) off = side(i) * reach * anScanEnv(u);
      if (u >= 0.3) { done = i + 1; peaks.push({ i, age: t - (p.s + p.d * 0.3) }); }
    });
  }
  const look = face + off, R = 2.5, kR = apPop(S), r0 = 0.4, e = clamp(1.2 / L0, 0.04, 0.3);
  // on the grass: the dial round him, the turn of his head on each check, his ring with a notch where he looks now
  apGroundLayer(S, gBounds([P], R * 1.8), g => {
    // the dial round him: a dark disc, a fine ring with ticks every 15° (longer every 90°) and the way he faces
    const dg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], R * 1.15 * kR);
    dg.addColorStop(0, 'rgba(6,10,16,0.34)'); dg.addColorStop(0.8, 'rgba(6,10,16,0.16)'); dg.addColorStop(1, 'rgba(6,10,16,0)');
    g.beginPath(); g.arc(P[0], P[1], R * 1.15 * kR, 0, Math.PI * 2); g.fillStyle = dg; g.fill();
    if (kR > 0.05) {
      apBand(g, P, R * kR - 0.06, R * kR + 0.06, 'circle', 0, hexA(lite(col, 0.4), 0.85), { edge: false });
      g.beginPath();
      for (let k = 0; k < 24; k++) { const an = face + k * Math.PI / 12, l = k % 6 === 0 ? 0.5 : 0.26, A = anPolar(P, an, R * kR + 0.12), B = anPolar(P, an, R * kR + 0.12 + l); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); }
      g.lineWidth = 0.07; g.strokeStyle = hexA(lite(col, 0.5), 0.7); g.stroke();
    }
    // a curved arrow on the dial for each check: the turn of his head
    peaks.forEach(({ i }) => {
      const s = side(i), arc = anArc(P, face + s * 0.25, face + s * (reach - 0.12), R * 1.32, 22);
      gRibbon(g, arc, 0.2, col, { th: 0.03 });
      const tip = arc[arc.length - 1], pre = arc[arc.length - 3];
      gHead(g, anPolar(P, face + s * reach, R * 1.32), [tip[0] - pre[0], tip[1] - pre[1]], 0.75, 0.75, col);
    });
    apRing(g, P, 0.85, 'classic', col, '#ffffff', 0, 'circle', apRingAn(S, 0, { ripple: false })); apNotch(g, P, look, 0.85 * kR, col);
  });
  // 4.4.3: what he sees starts at his eyes – at the height of his eyes: a fan for what he saw on each check (fading
  // slowly), the sweep of his head turning, where he faces (faint while his head is turned away) and where he looks now
  let C = null;
  const E = apEyeLayer(S, gBounds([P, anPolar(P, face - reach - half, L0), anPolar(P, face + reach + half, L0), anPolar(P, face, L0)], 2), g => {
    peaks.forEach(({ i, age }) => {
      const an = face + side(i) * reach, al = still ? 0.85 : Math.max(0.5, Math.exp(-age / 2.6)), L = L0 * 0.9;
      const F = anWedge(P, an - half, an + half, L, r0, 16), fg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], L);
      fg.addColorStop(0, hexA(col, 0)); fg.addColorStop(e, hexA(col, 0.5 * al)); fg.addColorStop(Math.max(0.45, e + 0.05), hexA(col, 0.26 * al)); fg.addColorStop(1, hexA(col, 0.02));
      gPath(g, F); g.fillStyle = fg; g.fill();
      const e1 = anPolar(P, an - half, L), e2 = anPolar(P, an + half, L);
      gRibbon(g, [anPolar(P, an - half, 0.8), e1], 0.1, lite(col, 0.3), { light: true, grad: [e1, P], halo: 0.08, shadow: false, alpha: 0.9 * al });
      gRibbon(g, [anPolar(P, an + half, 0.8), e2], 0.1, lite(col, 0.3), { light: true, grad: [e2, P], halo: 0.08, shadow: false, alpha: 0.9 * al });
      gRibbon(g, anArc(P, an - half, an + half, L, 12), 0.1, col, { light: true, halo: 0.06, shadow: false, alpha: 0.55 * al });
    });
    // the sweep of the head turning: a radar fan from the front to where he looks now
    if (Math.abs(off) > 0.02) {
      const K = 12, L = L0 * 0.82; for (let k = 0; k < K; k++) {
        const b0 = face + off * k / K, b1 = face + off * (k + 1) / K, F = anWedge(P, Math.min(b0, b1), Math.max(b0, b1), L, r0, 4);
        const fg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], L), al = 0.02 + 0.2 * Math.pow((k + 1) / K, 2);
        fg.addColorStop(0, hexA(col, 0)); fg.addColorStop(e, hexA(col, al)); fg.addColorStop(1, hexA(col, 0)); gPath(g, F); g.fillStyle = fg; g.fill();
      }
    }
    if (Math.abs(off) > 0.02) apCone(g, S, P, face, half, L0 * kIn, col, { arcs: false, rim: false, core: false, alpha: 0.3, eye: true });
    C = apCone(g, S, P, look, half, L0 * kIn, col, { arcs: false, alpha: Math.abs(off) > 0.02 ? 1 : 0.85, eye: true });
  });
  apHitGround(S, apShapePts(P, R * 1.4, 'circle', 0, 20));
  if (C) apHitIn(S, E && E.G, C);
  // the count over his head
  if (annOpt(a, 'counter') !== false) {
    const h = anHead(S, P, 1.3); if (!h) return;
    const tx = (a.text ? a.text + ' · ' : '') + (still ? `${n} scan${n > 1 ? 's' : ''}` : done ? `scan ${done}` : 'scanning…');
    apHitRect(S, apPill(S, h.x, h.y, tx));
  } else if (a.text) { const h = anHead(S, P, 1.3); if (h) apHitRect(S, apPill(S, h.x, h.y, a.text)); }
}

/* ---------------------------------------------------------------- 🔀 pass options */
// the lanes from the player on the ball to his team-mates: open (no opponent within ~3 m of the line, nobody on the
// receiver), tight, or cut out (an opponent stands in the lane); the best open one goes forward the most
function anPassLanes(S, P, tk) {
  const { a, t } = S, team = tk.team, all = anPlayers(S), opps = all.filter(o => o.team !== team), goal = anGoal(team, t);
  const max = annOpt(a, 'max') || 40;
  return all.filter(o => o.team === team && o.tk.id !== tk.id).map(o => {
    const d = anD(P, o.m); if (d < 2.5 || d > max) return null;
    const c = anLaneClear(P, o.m, opps), mark = opps.reduce((m, q) => Math.min(m, anD(q.m, o.m)), 99);
    const state = c.clear < 1.3 ? 'cut' : c.clear < 2.8 || mark < 2 ? 'tight' : 'open';
    const gain = (o.m[0] - P[0]) * goal.dir;
    return { o, d, clear: c.clear, at: c.at, mark, state, score: state === 'open' ? gain + Math.min(c.clear, 8) * 1.5 + Math.min(mark, 8) - d * 0.15 : -1e9 };
  }).filter(Boolean);
}
function apPassesP(S) {
  const { a, t, col, G, tk } = S; if (!G.real) return;
  const P = apGround(S, tk); if (!P) return;
  let lanes = anPassLanes(S, P, tk);
  const best = annOpt(a, 'best') !== false || annOpt(a, 'show') === 'best' ? lanes.filter(l => l.state === 'open').sort((x, y) => y.score - x.score)[0] || null : null;
  const show = annOpt(a, 'show') || 'all', labels = annOpt(a, 'labels') !== false;
  if (show === 'open') lanes = lanes.filter(l => l.state !== 'cut');
  if (show === 'best') lanes = best ? [best] : [];
  lanes.sort((x, y) => x.d - y.d);
  const ph = (S.clk * 0.8) % 1, say = [];
  // the boxes first (they lie in the layer on top anyway): the numbers on the grass keep off them
  const kT = annIn(a, t, 0.3, 0.5), bi = best ? lanes.indexOf(best) : -1;
  // the best option's label once its lane has reached him
  if (kT > 0 && best && annOpt(a, 'best') !== false && annIn(a, t, 0.42, 0.12 + Math.max(0, bi) * 0.07) >= 1) { const h = anHead(S, best.o.m, 1.1); if (h) apHitRect(S, anPill(S, h.x, h.y, 'best option', AN_OPEN)); }
  if (kT > 0 && (annOpt(a, 'count') !== false || a.text)) {
    const all = anPassLanes(S, P, tk), n = st => all.filter(l => l.state === st).length, h = anHead(S, P, 1.3);
    const parts = [[n('open'), 'open'], [n('tight'), 'tight'], [n('cut'), 'cut out']].filter(x => x[0]).map(x => x.join(' '));
    if (h) apHitRect(S, apPill(S, h.x, h.y, (a.text ? a.text + (annOpt(a, 'count') !== false ? ' · ' : '') : '') + (annOpt(a, 'count') !== false ? (parts.join(' · ') || 'no team-mate in range') : '')));
  }
  apGroundLayer(S, gBounds([P].concat(lanes.map(l => l.o.m)), 4), g => {
    lanes.forEach((l, i) => {
      const k = ease.inOut(annIn(a, t, 0.42, 0.12 + i * 0.07)); if (k <= 0) return;
      const u = anUnit(P, l.o.m), c = AN_STATE_COL[l.state], A = [P[0] + u[0] * 1.3, P[1] + u[1] * 1.3], B0 = [l.o.m[0] - u[0] * 1.2, l.o.m[1] - u[1] * 1.2];
      if (anD(A, B0) < 0.8) return;
      const B = anLerp(A, B0, k), isBest = l === best;
      if (l.state === 'cut') {
        // the pass runs into the opponent: thin and dashed up to him, a cross where it is cut
        const X = l.at || anLerp(A, B0, 0.5), kx = Math.min(1, anD(A, B) / Math.max(0.1, anD(A, X)));
        anDashPlate(g, A, anLerp(A, X, kx), 0.2, c, 0.8, 0.55);
        if (kx >= 1) { const s = 0.75 * ease.back(annIn(a, t, 0.3, 0.3 + i * 0.07)), n2 = [-u[1], u[0]], d1 = [u[0] + n2[0], u[1] + n2[1]], d2 = [u[0] - n2[0], u[1] - n2[1]];
          gRibbon(g, [[X[0] - d1[0] * s, X[1] - d1[1] * s], [X[0] + d1[0] * s, X[1] + d1[1] * s]], 0.26, c, { th: 0.04 });
          gRibbon(g, [[X[0] - d2[0] * s, X[1] - d2[1] * s], [X[0] + d2[0] * s, X[1] + d2[1] * s]], 0.26, c, { th: 0.04 }); }
      } else if (l.state === 'tight') {
        anDashPlate(g, A, B, 0.4, c, 1.3, 0.7);
        if (k >= 1) gHead(g, B0, u, 1.4, 1.5, c);
      } else apPlateArrow(g, S, [A, B], isBest ? 0.74 : 0.56, c, { wid: 0.8, headL: isBest ? 2 : 1.7, headW: isBest ? 2.3 : 1.9, head: k > 0.55, taper: l.d * 0.4 });
      // the receiver's ring and, for the best option, a pulse running out of it
      const kr = apRingAn(S, 0.3 + i * 0.07, { dur: 0.4, ripple: false });
      if (kr) apRing(g, l.o.m, l.state === 'cut' ? 0.7 : 0.85, 'classic', c, null, 0, 'circle', kr);
      if (isBest && k >= 1) { const r = 1.1 + ph * 2.2; apBand(g, l.o.m, r, r + 0.16, 'circle', 0, hexA(lite(c, 0.4), 0.75 * (1 - ph)), { edge: false }); apGlowDraw(g, gg => apBand(gg, l.o.m, r - 0.1, r + 0.26, 'circle', 0, hexA(c, 1 - ph), { edge: false })); }
      if (labels && l.state !== 'cut' && l.d > 8 && k >= 1) say.push({ l, A, B: B0, u, rank: isBest ? -1 : l.d });
    });
    // the distances last, the best option's first: where two passes run side by side each number finds its own place
    say.sort((x, y) => x.rank - y.rank).forEach(({ l, A, B, u }) => { const m = anLerp(A, B, 0.5); gSay(g, G, a.id + ':' + l.o.tk.id, gBeside(A, B, 1.5, apToward(S, m[0], m[1]), [0.55, 0.68, 0.42, 0.8, 0.3]), fmtMs(l.d), 1.5, '#ffffff', { dir: u, outline: 'rgba(8,12,18,0.55)' }); });
    apRing(g, P, 1.05, 'holo', col, null, apRot(S, 22), 'circle', apRingAn(S));
  });
  lanes.forEach(l => apHitGround(S, [P, l.o.m], true));
  apHitGround(S, apShapePts(P, 1.4, 'circle', 0, 16));
}

/* ---------------------------------------------------------------- 🔥 pressure */
const anHeatCol = d => d < 3 ? '#ff3b30' : d < 6 ? '#ff8a1a' : '#ffd23b';
function apPressureP(S) {
  const { a, t, G, tk } = S; if (!G.real) return;
  const P = apGround(S, tk); if (!P) return;
  const R0 = annOpt(a, 'radius') || 10, labels = annOpt(a, 'labels') !== false;
  const near = anPlayers(S).filter(o => o.team !== tk.team).map(o => ({ o, d: anD(o.m, P) })).filter(x => x.d <= R0).sort((x, y) => x.d - y.d);
  const heat = near.reduce((s, x) => s + Math.pow(clamp((R0 - x.d) / R0, 0, 1), 1.4), 0);
  const hc = !near.length ? AN_OPEN : heat > 1.5 || near[0].d < 2.2 ? '#ff3b30' : heat > 0.75 ? '#ff8a1a' : '#ffd23b';
  const kIn = ease.out(annIn(a, t, 0.55)), ph = (S.clk * 0.9) % 1;
  apGroundLayer(S, gBounds([P], R0 + 2), g => {
    // the heat on the grass round him, a pulse running out, the circle of the radius
    const rh = (2.4 + Math.min(heat, 3) * 0.9) * kIn;
    if (rh > 0.1) { const rg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], rh); rg.addColorStop(0, hexA(hc, 0.7)); rg.addColorStop(0.4, hexA(hc, 0.36)); rg.addColorStop(1, hexA(hc, 0)); g.beginPath(); g.arc(P[0], P[1], rh, 0, Math.PI * 2); g.fillStyle = rg; g.fill(); apGlowDraw(g, gg => { gg.beginPath(); gg.arc(P[0], P[1], rh * 0.6, 0, Math.PI * 2); gg.fillStyle = hexA(hc, 0.5); gg.fill(); }); }
    if (kIn >= 1 && near.length) { const r = 1.3 + ph * (R0 * 0.55); apBand(g, P, r, r + 0.14, 'circle', 0, hexA(lite(hc, 0.35), 0.6 * (1 - ph)), { edge: false }); }
    if (annOpt(a, 'circle') !== false) apLoopEdge(g, apShapePts(P, R0, 'circle', 0, 96), 0.13, lite(hc, 0.25), kIn, { dashed: true });
    // the pressing players: a hot plate arrow from each one to him, wider and redder the closer he is
    near.forEach((x, i) => {
      const k = ease.inOut(annIn(a, t, 0.4, 0.15 + i * 0.08)); if (k <= 0) return;
      const c = anHeatCol(x.d), u = anUnit(x.o.m, P), A = [x.o.m[0] + u[0] * 0.95, x.o.m[1] + u[1] * 0.95], B0 = [P[0] - u[0] * 1.3, P[1] - u[1] * 1.3];
      { const an = apRingAn(S, 0.1 + i * 0.08, { dur: 0.4, ripple: false }); if (an) apRing(g, x.o.m, 0.75, 'classic', c, null, 0, 'circle', an); }
      if (anD(A, B0) > 0.25) apPlateArrow(g, S, [A, anLerp(A, B0, k)], 0.36 + 0.4 * clamp((R0 - x.d) / R0, 0, 1), c, { wid: 0.7, headL: 1.25, headW: 1.45, head: k > 0.5, taper: x.d * 0.5 });
      if (labels && k >= 1 && x.d > 2.6) {
        const m = anLerp(A, B0, 0.42); gSay(g, G, a.id + ':' + x.o.tk.id, gBeside(A, B0, 1.3, apToward(S, m[0], m[1]), [0.42, 0.28, 0.56, 0.16]), fmtMs(x.d), 1.35, '#ffffff', { dir: u, outline: 'rgba(8,12,18,0.55)' });
      }
    });
    apRing(g, P, 1.05, 'duo', hc, '#ffffff', 0, 'circle', apRingAn(S));
  });
  apHitGround(S, apShapePts(P, Math.max(1.5, R0 * 0.35), 'circle', 0, 20));
  if (annOpt(a, 'callout') !== false && annIn(a, t, 0.3, 0.4) > 0) {
    const h = anHead(S, P, 1.3); if (!h) return;
    const tx = (a.text ? a.text + ' · ' : '') + (near.length ? `pressure · ${near.length} · ${near[0].d.toFixed(1)} m` : 'no pressure');
    apHitRect(S, anPill(S, h.x, h.y, tx.toUpperCase().replace(/(\d) M$/, '$1 m'), hc, true));
  }
}

/* ---------------------------------------------------------------- 🌓 cover shadow */
function apCoverP(S) {
  const { a, t, col, G, tk } = S; if (!G.real) return;
  const P = apGround(S, tk); if (!P) return;
  const q = annVisionTarget(a, t, annGeo(t));
  const B = a.tracks[1] ? apGround(S, annTrack(a.tracks[1])) : q && q.m; if (!B) return;
  const d = anD(B, P); if (d < 0.8) return;
  const u = anUnit(B, P), n = [-u[1], u[0]], L0 = annOpt(a, 'len') || 15, k = ease.out(annIn(a, t, 0.65, 0.15)), len = L0 * k;
  // a real shadow: the ball is the light, the presser about two metres wide (spread capped when the ball is very close)
  const w0 = 1.1, w1 = Math.min(w0 * (d + len) / d, w0 + len * 0.6);
  const E = [P[0] + u[0] * len, P[1] + u[1] * len];
  const poly = [[P[0] + n[0] * w0, P[1] + n[1] * w0], [E[0] + n[0] * w1, E[1] + n[1] * w1], [E[0] - n[0] * w1, E[1] - n[1] * w1], [P[0] - n[0] * w0, P[1] - n[1] * w0]];
  const cut = annOpt(a, 'cut') !== false && len > 1 ? anPlayers(S).filter(o => o.team !== tk.team && o.tk.id !== a.tracks[1] && anInside(poly, o.m[0], o.m[1])) : [];
  apGroundLayer(S, gBounds(poly.concat([B]), 3), g => {
    if (len > 0.5) {
      // the soft edge of the shadow (a wider, fainter one round it), the shadow, fine stripes of the colour across it
      const wP = w0 + 0.4, wE = w1 + 1.3, wide = [[P[0] + n[0] * wP, P[1] + n[1] * wP], [E[0] + n[0] * wE, E[1] + n[1] * wE], [E[0] - n[0] * wE, E[1] - n[1] * wE], [P[0] - n[0] * wP, P[1] - n[1] * wP]];
      const lw = g.createLinearGradient(P[0], P[1], E[0], E[1]); lw.addColorStop(0, 'rgba(4,7,13,0.24)'); lw.addColorStop(1, 'rgba(4,7,13,0)');
      gPath(g, wide); g.fillStyle = lw; g.fill();
      const lg = g.createLinearGradient(P[0], P[1], E[0], E[1]);
      lg.addColorStop(0, 'rgba(4,7,13,0.52)'); lg.addColorStop(0.55, 'rgba(4,7,13,0.3)'); lg.addColorStop(1, 'rgba(4,7,13,0.03)');
      gPath(g, poly); g.fillStyle = lg; g.fill();
      g.save(); gPath(g, poly); g.clip();
      const ha = Math.atan2(u[1], u[0]) + Math.PI / 4, hu = [Math.cos(ha), Math.sin(ha)], hn = [-hu[1], hu[0]], M = anLerp(P, E, 0.5), Rr = len + w1;
      g.beginPath();
      for (let q = -Rr; q <= Rr; q += 1.05) { const c = [M[0] + hn[0] * q, M[1] + hn[1] * q], Q = gBand([[c[0] - hu[0] * Rr, c[1] - hu[1] * Rr], [c[0] + hu[0] * Rr, c[1] + hu[1] * Rr]], 0.18); Q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
      const sg = g.createLinearGradient(P[0], P[1], E[0], E[1]); sg.addColorStop(0, hexA(col, 0.55)); sg.addColorStop(0.6, hexA(col, 0.22)); sg.addColorStop(1, hexA(col, 0)); g.fillStyle = sg; g.fill();
      g.restore();
      gRibbon(g, [poly[0], poly[1]], 0.1, col, { grad: [poly[1], poly[0]], halo: 0.06 });
      gRibbon(g, [poly[3], poly[2]], 0.1, col, { grad: [poly[2], poly[3]], halo: 0.06 });
    }
    // the line of the pass he blocks, from the ball to him
    if (annOpt(a, 'line') !== false && d > 2.6) { const A = [B[0] + u[0] * 1.05, B[1] + u[1] * 1.05], Z = [P[0] - u[0] * 1.15, P[1] - u[1] * 1.15]; anDashPlate(g, A, anLerp(A, Z, ease.inOut(annIn(a, t, 0.4))), 0.14, '#ffffff', 0.7, 0.45); }
    const pop = apPop(S);
    apRing(g, P, 0.95, 'duo', col, null, 0, 'circle', apRingAn(S));
    if (a.tracks[1]) apRing(g, B, 0.85, 'classic', '#ffffff', null, 0, 'circle', apRingAn(S, 0.1, { ripple: false }));
    else { g.beginPath(); g.arc(B[0], B[1], 0.42 * pop, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 0.06; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke(); }
    // the players it cuts off: a red ring with a bar through it
    cut.forEach((o, i) => {
      const kk = apRingAn(S, 0.6 + i * 0.1, { dur: 0.4, ripple: false }); if (!kk) return;
      apRing(g, o.m, 0.8, 'classic', AN_CUT, null, 0, 'circle', kk);
      const s = 0.62 * kk; gRibbon(g, [[o.m[0] - s, o.m[1] + s], [o.m[0] + s, o.m[1] - s]], 0.18, AN_CUT, { th: 0.03 });
    });
  });
  apHitGround(S, poly);
  if (annIn(a, t, 0.3, 0.7) > 0) {
    const m = apScreen(S, [P[0] + u[0] * len * 0.55, P[1] + u[1] * len * 0.55]);
    if (m) apHitRect(S, apPill(S, m[0], m[1], (a.text || 'cover shadow') + (cut.length ? ` · ${cut.length} cut off` : '')));
  }
}

/* ---------------------------------------------------------------- 🧩 space control (Voronoi cells) */
function anSpaceCells(S, ps, R) {
  const { L, W } = pitchDims();
  return ps.map((o, i) => {
    let C = [[0, 0], [L, 0], [L, W], [0, W]];
    for (let j = 0; j < ps.length && C; j++) {
      if (j === i) continue; const q = ps[j].m;
      if (Math.abs(q[0] - o.m[0]) < 1e-6 && Math.abs(q[1] - o.m[1]) < 1e-6) continue;
      C = anClip(C, q[0] - o.m[0], q[1] - o.m[1], (q[0] * q[0] + q[1] * q[1] - o.m[0] * o.m[0] - o.m[1] * o.m[1]) / 2);
    }
    if (C && R > 0) C = anClipConvex(C, apShapePts(o.m, R, 'circle', 0, 48));
    return C && C.length >= 3 ? { o, C, A: annPolyArea(C) } : null;
  }).filter(Boolean);
}
// the edges of a cell that border a player of the other team (the front line between the teams)
function anFrontier(c, ps) {
  const out = [], n = c.C.length;
  for (let i = 0; i < n; i++) {
    const A = c.C[i], B = c.C[(i + 1) % n], M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], dO = anD(M, c.o.m);
    if (anD(A, B) < 0.05) continue;
    let best = null, bd = 1e9; ps.forEach(o => { if (o === c.o) return; const d = anD(M, o.m); if (d < bd) { bd = d; best = o; } });
    if (best && Math.abs(bd - dO) < 0.05 && best.team !== c.o.team) out.push([A, B]);
  }
  return out;
}
// a bar at the top of the picture: each team's share (colour, name, %)
function apShareBar(S, l, r) {
  const { ctx, W, fs } = S, f = Math.round(fs * 1.02), h = Math.round(fs * 1.9), y = Math.round(fs * 1.1), k = ease.out(annIn(S.a, S.t, 0.45, 0.4)); if (k <= 0) return null;
  ctx.save(); ctx.font = `700 ${f}px ${AR_FONT_COND}`;
  const tl = `${String(l.name).toUpperCase()}  ${Math.round(l.p * 100)}%`, tr = `${Math.round(r.p * 100)}%  ${String(r.name).toUpperCase()}`;
  const wl = ctx.measureText(tl).width + fs * 1.4, wr = ctx.measureText(tr).width + fs * 1.4, mid = ctx.measureText('SPACE').width + fs * 1.6, w = (wl + wr + mid) * k, x = W / 2 - w / 2;
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = fs * 0.6; ctx.shadowOffsetY = fs * 0.1;
  roundRect(ctx, x, y, w, h, fs * 0.16); const lg = ctx.createLinearGradient(0, y, 0, y + h); lg.addColorStop(0, 'rgba(28,36,50,0.95)'); lg.addColorStop(1, 'rgba(9,12,18,0.95)'); ctx.fillStyle = lg; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  ctx.save(); roundRect(ctx, x, y, w, h, fs * 0.16); ctx.clip();
  // the two shares as coloured blocks, split in proportion under the names
  const bw = w - mid * k, sl = bw * clamp(l.p / Math.max(1e-6, l.p + r.p), 0, 1);
  ctx.fillStyle = hexA(l.col, 0.9); ctx.fillRect(x, y + h - fs * 0.22, sl, fs * 0.22); ctx.fillStyle = hexA(r.col, 0.9); ctx.fillRect(x + sl + mid * k, y + h - fs * 0.22, bw - sl, fs * 0.22);
  ctx.fillStyle = l.col; ctx.fillRect(x, y, fs * 0.3, h); ctx.fillStyle = r.col; ctx.fillRect(x + w - fs * 0.3, y, fs * 0.3, h);
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x, y, w, Math.max(1, fs * 0.06));
  ctx.globalAlpha *= clamp((k - 0.5) * 2, 0, 1); ctx.textBaseline = 'middle'; if ('letterSpacing' in ctx) ctx.letterSpacing = (f * 0.04).toFixed(1) + 'px';
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.fillText(tl, x + fs * 0.8, y + h * 0.46);
  ctx.textAlign = 'right'; ctx.fillText(tr, x + w - fs * 0.8, y + h * 0.46);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23b'; ctx.font = `600 ${Math.round(f * 0.8)}px ${AR_FONT_COND}`; ctx.fillText('SPACE', x + wl * k + mid * k / 2, y + h * 0.46);
  ctx.restore(); ctx.restore();
  return { x, y, w, h };
}
function apSpaceP(S) {
  const { a, t, G } = S; if (!G.real) return;
  const ps = anPlayers(S); if (ps.length < 2) return;
  const reach = Number(annOpt(a, 'reach')) || 0, teams = annOpt(a, 'teams') || 'both', kIn = ease.out(annIn(a, t, 0.9));
  const R = reach > 0 ? reach * kIn : kIn >= 1 ? 0 : 70 * kIn;
  const cells = anSpaceCells(S, ps, R), shown = cells.filter(c => teams === 'both' || c.o.team === teams), edges = annOpt(a, 'edges') !== false;
  const { L, W } = pitchDims();
  const front = edges ? shown.filter(c => teams !== 'both' || c.o.team === 'Home').map(c => anFrontier(c, ps)).reduce((x, y) => x.concat(y), []) : [];
  apGroundLayer(S, [-1, -1, L + 1, W + 1], g => {
    shown.forEach(c => {
      const tc = teamColor(c.o.team), far = c.C.reduce((m, q) => Math.max(m, anD(q, c.o.m)), 1);
      const rg = g.createRadialGradient(c.o.m[0], c.o.m[1], 0, c.o.m[0], c.o.m[1], far);
      rg.addColorStop(0, hexA(tc, 0.07)); rg.addColorStop(0.6, hexA(tc, 0.16)); rg.addColorStop(1, hexA(tc, 0.3));
      gPath(g, c.C); g.fillStyle = rg; g.fill();
      if (edges) { gPath(g, c.C); g.lineWidth = 0.4; g.strokeStyle = hexA(tc, 0.14); g.stroke(); gPath(g, c.C); g.lineWidth = 0.09; g.strokeStyle = hexA(lite(tc, 0.25), 0.7); g.stroke(); }
    });
    // the front line between the two teams: where a cell of one team meets a cell of the other
    if (front.length && kIn >= 1) { const segs = front.map(([A, B]) => gBand([A, B], 0.2)).filter(Boolean); if (segs.length) gSlab(g, segs, '#ffffff', { toward: gToward(G, L / 2, W / 2), th: 0.03, blur: 0.25, alpha: 0.92 }); }
    { const an = apRingAn(S, 0, { ripple: false, sheen: false }); if (an) ps.filter(o => teams === 'both' || o.team === teams).forEach(o => apRing(g, o.m, 0.62, 'classic', teamColor(o.team), null, 0, 'circle', an)); }
  });
  shown.forEach(c => apHitGround(S, c.C));
  if (annOpt(a, 'share') !== false) {
    const A = tm => cells.filter(c => c.o.team === tm).reduce((s, c) => s + c.A, 0), aH = A('Home'), aA = A('Away'), tot = aH + aA || 1;
    apHitRect(S, apShareBar(S, { name: teamName('Home'), p: aH / tot, col: teamColor('Home') }, { name: teamName('Away'), p: aA / tot, col: teamColor('Away') }));
  }
}

/* ---------------------------------------------------------------- 🥅 shot angle (and the free kick) */
// a shot from B at a goal: the angle between the posts, the distance, and the parts of the goal mouth hidden by the
// blockers ({ m, w: half width in metres }) – measured along the goal line
function anShot(B, goal, blockers) {
  const ac = Math.atan2(goal.c[1] - B[1], goal.c[0] - B[0]), rel = an => { let d = an - ac; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const r1 = rel(Math.atan2(goal.p1[1] - B[1], goal.p1[0] - B[0])), r2 = rel(Math.atan2(goal.p2[1] - B[1], goal.p2[0] - B[0]));
  const lo = Math.min(r1, r2), hi = Math.max(r1, r2), dc = anD(B, goal.c);
  // where a ray at a relative angle meets the goal line (its y)
  const yAt = r => { const an = ac + r, c = Math.cos(an); if (Math.abs(c) < 1e-6) return null; return B[1] + (goal.x - B[0]) / c * Math.sin(an); };
  const ivs = [];
  blockers.forEach(b => {
    const d = anD(B, b.m); if (d < 0.6 || d > dc + 0.5) return;
    if ((goal.x - b.m[0]) * (goal.x - B[0]) <= 0) return;
    const w = Math.asin(clamp(b.w / d, 0, 0.99)), m = rel(Math.atan2(b.m[1] - B[1], b.m[0] - B[0]));
    const x0 = Math.max(lo, m - w), x1 = Math.min(hi, m + w); if (x1 > x0) ivs.push({ x0, x1, b, d });
  });
  // the blocked parts of the goal (in angle, joined), and their share of the goal mouth (in metres on the line)
  const sorted = ivs.slice().sort((p, q) => p.x0 - q.x0), uni = [];
  sorted.forEach(v => { const l = uni[uni.length - 1]; if (l && v.x0 <= l.x1) l.x1 = Math.max(l.x1, v.x1); else uni.push({ x0: v.x0, x1: v.x1 }); });
  const y0 = yAt(lo), y1 = yAt(hi), mouth = Math.abs((y1 || 0) - (y0 || 0)) || 7.32;
  const blocked = uni.reduce((s, v) => { const a = yAt(v.x0), b = yAt(v.x1); return s + (a != null && b != null ? Math.abs(b - a) : 0); }, 0);
  return { ac, lo, hi, dist: dc, angle: (hi - lo) * 180 / Math.PI, open: clamp(1 - blocked / mouth, 0, 1), ivs, uni, yAt };
}
// the shot on the grass: the triangle to the posts (glass, lit towards the goal), the shadows behind the blockers, the
// goal mouth in green (open) and red (blocked), the edges to the posts
function anShotDraw(g, S, B, goal, sh, col, k, o = {}) {
  const G = S.G, at = r => { const y = sh.yAt(r); return y == null ? null : [goal.x, y]; };
  const P1 = at(sh.lo), P2 = at(sh.hi); if (!P1 || !P2 || k <= 0) return [B, B, B];
  const Q1 = anLerp(B, P1, k), Q2 = anLerp(B, P2, k), tri = [B, Q1, Q2];
  const lg = g.createLinearGradient(B[0], B[1], goal.c[0], goal.c[1]);
  lg.addColorStop(0, hexA(col, 0.06)); lg.addColorStop(0.6, hexA(col, 0.2)); lg.addColorStop(1, hexA(col, 0.42));
  gPath(g, tri); g.fillStyle = lg; g.fill();
  if (o.block !== false && k >= 1) sh.ivs.forEach(v => {
    const A0 = anPolar(B, sh.ac + v.x0, v.d), A1 = anPolar(B, sh.ac + v.x1, v.d), E0 = at(v.x0), E1 = at(v.x1); if (!E0 || !E1) return;
    const sg = g.createLinearGradient(v.b.m[0], v.b.m[1], goal.c[0], goal.c[1]); sg.addColorStop(0, 'rgba(4,7,13,0.42)'); sg.addColorStop(1, 'rgba(4,7,13,0.16)');
    gPath(g, [A0, A1, E1, E0]); g.fillStyle = sg; g.fill();
  });
  gRibbon(g, [B, Q1], 0.12, col, { grad: [B, Q1], halo: 0.08 }); gRibbon(g, [B, Q2], 0.12, col, { grad: [B, Q2], halo: 0.08 });
  if (k >= 1) {
    // the goal mouth: open in green, blocked in red
    const cuts = [sh.lo].concat(...sh.uni.map(v => [v.x0, v.x1]), [sh.hi]);
    for (let i = 0; i + 1 < cuts.length; i++) { const A = at(cuts[i]), Z = at(cuts[i + 1]); if (!A || !Z || anD(A, Z) < 0.05) continue; gRibbon(g, [A, Z], 0.55, i % 2 ? AN_CUT : AN_OPEN, { th: 0.06 }); }
  }
  return tri;
}
function apShotP(S) {
  const { a, t, col, G, tk } = S; if (!G.real) return;
  const B = apGround(S, tk); if (!B) return;
  const goal = anGoal(tk.team, t), opp = anPlayers(S).filter(o => o.team !== tk.team).map(o => ({ m: o.m, w: o.gk ? 0.85 : 0.42 }));
  const sh = anShot(B, goal, annOpt(a, 'block') !== false ? opp : []), k = ease.inOut(annIn(a, t, 0.55));
  let tri = null;
  apGroundLayer(S, gBounds([B, goal.p1, goal.p2], 2), g => {
    tri = anShotDraw(g, S, B, goal, sh, col, k, { block: annOpt(a, 'block') !== false });
    if (annOpt(a, 'block') !== false && k >= 1) { const an = apRingAn(S, 0.55, { dur: 0.4, ripple: false }); if (an) sh.ivs.forEach(v => apRing(g, v.b.m, 0.75, 'classic', AN_CUT, null, 0, 'circle', an)); }
    apRing(g, B, 1.0, 'target', col, '#ffffff', 0, 'circle', apRingAn(S, 0, { pulse: 1.8 }));
  });
  if (tri) apHitGround(S, tri);
  if (annOpt(a, 'labels') !== false && k >= 1) {
    const h = anHead(S, B, 1.3); if (!h) return;
    const tx = `${a.text ? a.text + ' · ' : ''}${sh.dist.toFixed(1)} m · ${Math.round(sh.angle)}°` + (annOpt(a, 'block') !== false ? ` · ${Math.round(sh.open * 100)}% open` : '');
    apHitRect(S, apPill(S, h.x, h.y, tx.toUpperCase().replace(/ M ·/, ' m ·'), { raw: true }));
  }
}

/* ---------------------------------------------------------------- 🧱 free kick */
function apFreeKickP(S) {
  const { a, t, col, G } = S; if (!G.real || !a.pt || !a.pt.m) return;
  const B = a.pt.m, { L, W } = pitchDims(), gx = B[0] < L / 2 ? 0 : L;
  const goal = { x: gx, c: [gx, W / 2], p1: [gx, W / 2 - 3.66], p2: [gx, W / 2 + 3.66] };
  const n = Number(annOpt(a, 'wall')) || 0, kC = ease.inOut(annIn(a, t, 0.6)), kS = ease.inOut(annIn(a, t, 0.55, 0.25)), kW = ease.out(annIn(a, t, 0.5, 0.5));
  // the wall: 9.15 m from the ball, its outer end just outside the line to the near post, along the arc inwards
  const near = B[1] < W / 2 ? goal.p1 : goal.p2, an = Math.atan2(near[1] - B[1], near[0] - B[0]), ac = Math.atan2(goal.c[1] - B[1], goal.c[0] - B[0]);
  let dA = an - ac; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI;
  const out = Math.sign(dA) || 1, aOut = an + out * 0.4 / 9.15, aIn = aOut - out * n * 0.62 / 9.15;
  const wall = n ? anArc(B, aOut, aIn, 9.15, Math.max(2, n * 2)) : [];
  const blockers = wall.length ? anArc(B, aOut, aIn, 9.15, n * 3).map(m => ({ m, w: 0.36 })) : [];
  const sh = anShot(B, goal, blockers), dist = anD(B, goal.c);
  let tri = null;
  apGroundLayer(S, gBounds([B, goal.p1, goal.p2], 10.5), g => {
    if (annOpt(a, 'angle') !== false) tri = anShotDraw(g, S, B, goal, sh, col, kS, {});
    if (annOpt(a, 'circle') !== false) {
      apLoopEdge(g, apShapePts(B, 9.15, 'circle', 0, 120), 0.16, '#ffffff', kC, { dashed: true });
      if (kC >= 1) { const tw = apToward(S, B[0], B[1]), m = [B[0] + tw[0] * 9.15, B[1] + tw[1] * 9.15]; gText(g, G, m[0] + tw[0] * 1.4, m[1] + tw[1] * 1.4, '9.15 m', 1.35, '#ffffff', { outline: 'rgba(8,12,18,0.55)' }); }
    }
    if (wall.length && kW > 0) gRibbon(g, wall, 0.55, col, { th: 0.05 });
    apRing(g, B, 0.6, 'target', '#ffffff', col, 0, 'circle', apRingAn(S, 0, { pulse: 1.8 }));
  });
  // the wall standing (keyed: the real players stand in front of it)
  if (wall.length && kW > 0) {
    const base = [], top = []; wall.forEach(p => { const s = g2s(G, p[0], p[1]), u = gUpScale(G, p[0], p[1]); if (s && u) { base.push(s); top.push([s[0], s[1] - u * 1.85 * kW]); } });
    if (base.length >= 2) {
      const kx = apKeyed(S); kx.save();
      kx.beginPath(); base.forEach(([x, y], i) => i ? kx.lineTo(x, y) : kx.moveTo(x, y)); for (let i = top.length - 1; i >= 0; i--) kx.lineTo(top[i][0], top[i][1]); kx.closePath();
      const yA = Math.min(...top.map(q => q[1])), yB = Math.max(...base.map(q => q[1]));
      const wg = kx.createLinearGradient(0, yA, 0, Math.max(yB, yA + 1)); wg.addColorStop(0, hexA(col, 0.14)); wg.addColorStop(0.6, hexA(col, 0.32)); wg.addColorStop(1, hexA(col, 0.6)); kx.fillStyle = wg; kx.fill();
      kx.lineWidth = Math.max(1.4, S.lw * 0.6); kx.strokeStyle = 'rgba(255,255,255,0.9)'; kx.shadowColor = 'rgba(0,0,0,0.4)'; kx.shadowBlur = S.lw;
      kx.beginPath(); top.forEach(([x, y], i) => i ? kx.lineTo(x, y) : kx.moveTo(x, y)); kx.stroke();
      // the players of the wall: thin lines between them
      kx.lineWidth = Math.max(1, S.lw * 0.35); kx.strokeStyle = hexA(lite(col, 0.5), 0.6);
      for (let i = 1; i < n; i++) { const j = Math.round(i * (base.length - 1) / n); kx.beginPath(); kx.moveTo(base[j][0], base[j][1]); kx.lineTo(top[j][0], top[j][1]); kx.stroke(); }
      kx.lineWidth = Math.max(1.4, S.lw * 0.6); kx.strokeStyle = 'rgba(255,255,255,0.9)';
      [0, base.length - 1].forEach(i => { kx.beginPath(); kx.moveTo(base[i][0], base[i][1]); kx.lineTo(top[i][0], top[i][1]); kx.stroke(); });
      kx.restore();
      if (S.hit) S.hit.shapes.push({ k: 'poly', P: base.concat(top.slice().reverse()) });
    }
  }
  apHitGround(S, tri || apShapePts(B, 2, 'circle', 0, 16));
  apHitGround(S, apShapePts(B, 1.4, 'circle', 0, 16));
  if (annOpt(a, 'labels') !== false && kS >= 1) {
    const b = apBody(S, B); if (!b) return;
    const tx = `${(a.text || 'FREE KICK').toUpperCase()} · ${dist.toFixed(1)} m` + (annOpt(a, 'angle') !== false ? ` · ${Math.round(sh.angle)}°` + (n ? ` · ${Math.round(sh.open * 100)}% OPEN` : '') : '');
    apHitRect(S, apPill(S, b.x, b.y + S.fs * 1.6, tx, { raw: true }));
  }
}

/* ---------------------------------------------------------------- ▦ pitch grid: thirds, lanes, 18 zones */
function apPitchP(S) {
  const { a, t, col, G } = S; if (!G.real) return;
  const { L, W } = pitchDims(), team = a.team === 'Away' ? 'Away' : 'Home', own = annOwnGoal(team, t), fwd = own === 0 ? 1 : -1;
  const grid = annOpt(a, 'grid') || 'both', hi = annOpt(a, 'hi') || 'none', labels = annOpt(a, 'labels') !== false;
  const kL = ease.inOut(annIn(a, t, 0.8)), kF = ease.out(annIn(a, t, 0.6, 0.35)), kT = ease.out(annIn(a, t, 0.45, 0.65));
  const ys = [W / 2 - 20.16, W / 2 - 9.16, W / 2 + 9.16, W / 2 + 20.16], lane = [[0, ys[0]], [ys[0], ys[1]], [ys[1], ys[2]], [ys[2], ys[3]], [ys[3], W]];
  const third = [[0, L / 3], [L / 3, 2 * L / 3], [2 * L / 3, L]];
  const laneName = i => ['LEFT WING', 'LEFT HALF-SPACE', 'CENTRE', 'RIGHT HALF-SPACE', 'RIGHT WING'][fwd > 0 ? i : 4 - i];
  const thirdName = i => ['DEFENSIVE THIRD', 'MIDDLE THIRD', 'FINAL THIRD'][fwd > 0 ? i : 2 - i];
  const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // what is lit
  const lit = [];
  if (hi === 'halfspaces') lit.push(rect(0, L, ...lane[1]), rect(0, L, ...lane[3]));
  else if (hi === 'wings') lit.push(rect(0, L, ...lane[0]), rect(0, L, ...lane[4]));
  else if (hi === 'centre') lit.push(rect(0, L, ...lane[2]));
  else if (hi === 'final') lit.push(rect(...third[fwd > 0 ? 2 : 0], 0, W));
  else if (hi === 'middle') lit.push(rect(...third[1], 0, W));
  else if (hi === 'zone14') { const c = fwd > 0 ? [4 * L / 6, 5 * L / 6] : [L / 6, 2 * L / 6]; lit.push(rect(c[0], c[1], W / 3, 2 * W / 3)); }
  // where the camera looks (the names are written there)
  const cen = s2g(G, S.W * 0.5, S.H * 0.6) || [L / 2, W / 2], xc = clamp(cen[0], 6, L - 6), tw = apToward(S, L / 2, W / 2), yNear = tw[1] > 0 ? W - 2.6 : 2.6;
  apGroundLayer(S, [-1, -1, L + 1, W + 1], g => {
    lit.forEach(P => apArea(g, S, P, 'glass', kF, { outline: false }));
    // solid lines as plates; the dashes of all dashed lines as one plate (one shadow, one fill)
    const dashes = [], line = (A, B, dashed, w) => { const Z = anLerp(A, B, kL); if (anD(A, Z) < 0.2) return; if (dashed) dashes.push(...anDashPolys(A, Z, w, 2.2, 1.3)); else gRibbon(g, [A, Z], w, col, { th: 0.03 }); };
    if (grid === 'thirds' || grid === 'both') third.slice(1).forEach(([x]) => line([x, 0], [x, W], false, 0.24));
    if (grid === 'lanes' || grid === 'both') ys.forEach(y => line([fwd > 0 ? 0 : L, y], [fwd > 0 ? L : 0, y], true, 0.18));
    if (grid === 'zones18') { for (let i = 1; i < 6; i++) line([i * L / 6, 0], [i * L / 6, W], false, 0.2); [W / 3, 2 * W / 3].forEach(y => line([0, y], [L, y], true, 0.18)); }
    if (dashes.length) gSlab(g, dashes, col, { toward: gToward(G, L / 2, W / 2), th: 0.03, blur: 0.3 });
    if (labels && kT > 0) {
      g.save(); g.globalAlpha *= kT;
      if (grid === 'lanes' || grid === 'both') lane.forEach(([y0, y1], i) => gText(g, G, xc, (y0 + y1) / 2, laneName(i), i === 0 || i === 4 ? 1.9 : 1.6, '#ffffff', { dir: [1, 0], font: AR_FONT_COND, outline: 'rgba(8,12,18,0.5)' }));
      if (grid === 'thirds' || grid === 'both') third.forEach(([x0, x1], i) => gText(g, G, (x0 + x1) / 2, yNear, thirdName(i), 2.1, '#ffffff', { dir: [1, 0], font: AR_FONT_COND, outline: 'rgba(8,12,18,0.5)' }));
      if (grid === 'zones18') for (let c = 0; c < 6; c++) for (let r = 0; r < 3; r++) {
        // numbered from the team's own goal, from its left across the pitch
        const x = fwd > 0 ? (c + 0.5) * L / 6 : L - (c + 0.5) * L / 6, y = fwd > 0 ? (r + 0.5) * W / 3 : W - (r + 0.5) * W / 3;
        gText(g, G, x, y, String(c * 3 + r + 1), 4.2, 'rgba(255,255,255,0.72)', { font: AR_FONT_PAINT, outline: 'rgba(8,12,18,0.4)' });
      }
      g.restore();
    }
  });
  if (S.hit) { const P = gHit(G, [[0, 0], [L, 0], [L, W], [0, W]]); if (P) S.hit.shapes.push({ k: 'poly', P }); }
}

/* ---------------------------------------------------------------- ⏱ timer */
function apTimerP(S) {
  const { a, ctx, W, H, t, col } = S;
  const pos = a.pos || [0.86, 0.15], sz = Number(annOpt(a, 'size')) || 1, r = Math.round(H * 0.052 * sz), x = pos[0] * W, y = pos[1] * H;
  const k = ease.back(annIn(a, t, 0.45)); if (k <= 0.01) return;
  const target = Number(annOpt(a, 'target')) || 0, down = annOpt(a, 'dir') === 'down', span = target || Math.max(0.1, a.t1 - a.t0);
  const e = clamp(t - a.t0, 0, a.t1 - a.t0), val = down ? Math.max(0, span - e) : e, p = clamp(e / span, 0, 1), over = !!target && e >= target - 1e-6;
  const ring = over ? '#ff4d4d' : col, clk = S.clk || 0, flash = over ? 0.65 + 0.35 * Math.sin(clk * 9) : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  // dark glass disc with a fine light rim
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = r * 0.35; ctx.shadowOffsetY = r * 0.06;
  const dg = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.05); dg.addColorStop(0, 'rgba(36,46,64,0.97)'); dg.addColorStop(1, 'rgba(8,11,17,0.97)');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = dg; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  ctx.lineWidth = Math.max(1, r * 0.03); ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.stroke();
  // ticks: the seconds round the dial (light up as they pass)
  const nT = target ? Math.min(12, Math.max(3, Math.round(target))) * (target <= 6 ? 2 : 1) : 12;
  for (let i = 0; i < nT; i++) { const an = -Math.PI / 2 + i / nT * Math.PI * 2, on = i / nT <= p + 1e-6; ctx.beginPath(); ctx.moveTo(Math.cos(an) * r * 0.9, Math.sin(an) * r * 0.9); ctx.lineTo(Math.cos(an) * r * 0.97, Math.sin(an) * r * 0.97); ctx.lineWidth = Math.max(1, r * 0.035); ctx.strokeStyle = on ? hexA(ring, 0.9) : 'rgba(255,255,255,0.25)'; ctx.stroke(); }
  // the track and the progress, glowing
  const rr = r * 0.74, lw = r * 0.13;
  ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.stroke();
  if (p > 0.001) {
    ctx.save(); ctx.globalAlpha *= flash; ctx.shadowColor = ring; ctx.shadowBlur = r * 0.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, rr, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.lineWidth = lw; ctx.strokeStyle = ring; ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.beginPath(); ctx.arc(0, 0, rr, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.lineWidth = lw * 0.3; ctx.strokeStyle = hexA(lite(ring, 0.6), 0.75); ctx.stroke();
    const an = -Math.PI / 2 + p * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(an) * rr, Math.sin(an) * rr, lw * 0.42, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
  }
  // the seconds
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(r * 0.5)}px ${AR_FONT_NUM}`; ctx.fillStyle = over ? '#ff6b6b' : '#ffffff';
  ctx.fillText(val < 10 ? val.toFixed(1) : String(Math.floor(val)), 0, -r * 0.05);
  ctx.font = `700 ${Math.round(r * 0.19)}px ${AR_FONT_COND}`; ctx.fillStyle = 'rgba(255,255,255,0.55)';
  if ('letterSpacing' in ctx) ctx.letterSpacing = (r * 0.03).toFixed(1) + 'px';
  ctx.fillText(target ? `SEC · ${target}` : 'SEC', 0, r * 0.36);
  ctx.restore();
  let box = { x: x - r * k, y: y - r * k, w: 2 * r * k, h: 2 * r * k };
  if (a.text) { const b = apPill(Object.assign({}, S, { col: ring }), x, y + r * k + S.fs * 1.05, a.text); box = { x: Math.min(box.x, b.x), y: box.y, w: Math.max(box.w, b.w), h: b.y + b.h - box.y }; }
  apHitRect(S, box);
}

/* ---------------------------------------------------------------- ☄ ball trail */
function apBallTrailP(S) {
  const { a, t, col, G } = S, b = typeof ballTrack === 'function' ? ballTrack() : null; if (!b) return;
  const len = Number(annOpt(a, 'len')), s0 = len > 0 ? Math.max(a.t0 - 0.5, t - len) : a.t0, runs = [];
  let cur = [];
  for (let s = s0; s <= t + 1e-6; s += 0.04) {
    const q = annPos(b, s), p = q ? gpt(G, q) : null;
    // 4.2.1: a jump faster than a ball flies (a wrong find of the tracking) breaks the trail
    if (p && cur.length && anD(cur[cur.length - 1].p, p) > AN_BALL_JUMP) { runs.push(cur); cur = []; }
    if (p) cur.push({ s, p }); else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  const all = [].concat(...runs); if (!all.length) return;
  const head = all[all.length - 1], dots = annOpt(a, 'dots') !== false;
  apGroundLayer(S, gBounds(all.map(q => q.p), 2), g => {
    runs.forEach(run => {
      if (run.length < 2) return;
      const P = run.map(q => q.p); let Ln = 0; for (let i = 1; i < P.length; i++) Ln += anD(P[i - 1], P[i]);
      if (Ln < 0.2) return;
      gRibbon(g, P, 0.55, col, { light: true, taper: Ln, grad: [P[0], P[P.length - 1]], halo: 0.28 });
      gRibbon(g, P, 0.16, '#ffffff', { light: true, taper: Ln, grad: [P[0], P[P.length - 1]], halo: 0, shadow: false, alpha: 0.9 });
      if (dots) run.forEach(q => { if (Math.abs(q.s / 0.2 - Math.round(q.s / 0.2)) > 0.11) return; const age = clamp((t - q.s) / Math.max(0.5, t - s0), 0, 1); g.beginPath(); g.arc(q.p[0], q.p[1], 0.17, 0, Math.PI * 2); g.fillStyle = hexA('#ffffff', 0.85 * (1 - age)); g.fill(); });
    });
    if (Math.abs(head.s - t) < 0.08) {
      const ph = (S.clk * 1.2) % 1;
      apRing(g, head.p, 0.55, 'classic', col, null, 0);
      apBand(g, head.p, 0.6 + ph * 1.2, 0.72 + ph * 1.2, 'circle', 0, hexA(lite(col, 0.4), 0.7 * (1 - ph)), { edge: false });
      apGlowDraw(g, gg => { gg.beginPath(); gg.arc(head.p[0], head.p[1], 0.7, 0, Math.PI * 2); gg.fillStyle = col; gg.fill(); });
    }
  });
  apHitGround(S, all.map(q => q.p), true);
  if (a.text) { const s = apScreen(S, head.p); if (s) apHitRect(S, apPill(S, s[0], s[1] - S.fs * 2.2, a.text)); }
}

/* ---------------------------------------------------------------- ▭ zone: who is inside (3 v 2) */
// small rings in the team colours under the players inside a zone, and a score box over it: home v away
function apZoneCount(S, P, k) {
  if (!S.G.real || k <= 0) return;
  const inside = anPlayers(S).filter(o => anInside(P, o.m[0], o.m[1])), nH = inside.filter(o => o.team === 'Home').length, nA = inside.length - nH;
  apGroundLayer(S, gBounds(P, 2), g => inside.forEach(o => apRing(g, o.m, 0.7, 'classic', teamColor(o.team), null, 0, 'circle', apRingK(k))));
  const sp = P.map(q => apScreen(S, q)).filter(Boolean); if (!sp.length) return;
  const top = Math.min(...sp.map(q => q[1])), xs = sp.map(q => q[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  return apHitRect(S, apVersus(S, cx, top - S.fs * (S.a.text ? 3.1 : 1.35), nH, nA, k));
}
function apVersus(S, x, y, nH, nA, k = 1) {
  const { ctx, fs } = S, f = Math.round(fs * 1.25), cw = f * 1.25, vw = f * 0.95, h = f * 1.35, w = cw * 2 + vw, x0 = x - w / 2, y0 = y - h / 2;
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.4, 0, 1);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = fs * 0.6; ctx.shadowOffsetY = fs * 0.1;
  roundRect(ctx, x0, y0, w, h, fs * 0.18); const lg = ctx.createLinearGradient(0, y0, 0, y0 + h); lg.addColorStop(0, 'rgba(28,36,50,0.96)'); lg.addColorStop(1, 'rgba(9,12,18,0.96)'); ctx.fillStyle = lg; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  ctx.save(); roundRect(ctx, x0, y0, w, h, fs * 0.18); ctx.clip();
  const hc = teamColor('Home'), ac = teamColor('Away');
  ctx.fillStyle = hc; ctx.fillRect(x0, y0, cw, h); ctx.fillStyle = ac; ctx.fillRect(x0 + cw + vw, y0, cw, h);
  const sh = ctx.createLinearGradient(0, y0, 0, y0 + h); sh.addColorStop(0, 'rgba(255,255,255,0.22)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = sh; ctx.fillRect(x0, y0, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${f}px ${AR_FONT_COND}`;
  ctx.fillStyle = luma(hc) > 0.62 ? '#0d1320' : '#ffffff'; ctx.fillText(String(nH), x0 + cw / 2, y + f * 0.04);
  ctx.fillStyle = luma(ac) > 0.62 ? '#0d1320' : '#ffffff'; ctx.fillText(String(nA), x0 + cw + vw + cw / 2, y + f * 0.04);
  ctx.font = `600 ${Math.round(f * 0.62)}px ${AR_FONT_COND}`; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('V', x0 + cw + vw / 2, y + f * 0.04);
  ctx.restore(); ctx.restore();
  return { x: x0, y: y0, w, h };
}

/* ---------------------------------------------------------------- the 2D pitch versions */
function annSvgPlus(a, t, al, col) {
  const f2 = v => v.toFixed(2), pts = P => P.map(q => f2(q[0]) + ',' + f2(q[1])).join(' ');
  const pm = id => { const p = annPos(annTrack(id), t); return p && p.m ? p.m : null; };
  const { L, W } = pitchDims(), S = { t, G: { real: true }, a };
  const ps = () => { const out = []; TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) return; const p = annPos(tk, t); if (p && p.m) out.push({ tk, team: tk.team, m: p.m, gk: isKeeper(tk) }); }); return out; };
  const line = (A, B, c, w = 0.45, dash = '') => `<line x1="${f2(A[0])}" y1="${f2(A[1])}" x2="${f2(B[0])}" y2="${f2(B[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
  const ring = (m, c, r = 1.5) => `<circle cx="${f2(m[0])}" cy="${f2(m[1])}" r="${r}" fill="${c}" fill-opacity=".18" stroke="${c}" stroke-width=".4"/>`;
  let s = '';
  if (a.type === 'scan') {
    const m = pm(a.tracks[0]); if (!m) return '';
    const q = a.tracks[1] ? pm(a.tracks[1]) : a.pt && a.pt.m, face = q ? Math.atan2(q[1] - m[1], q[0] - m[0]) : 0, reach = (annOpt(a, 'reach') || 120) * Math.PI / 180, len = (annOpt(a, 'len') || 14) * 0.8, h = 16 * Math.PI / 180;
    [face, face - reach, face + reach].forEach((an, i) => { s += `<polygon points="${pts(anWedge(m, an - h, an + h, len, 0, 8))}" fill="${col}" fill-opacity="${i ? 0.16 : 0.32}" stroke="${col}" stroke-width=".25"/>`; });
    s += `<circle cx="${f2(m[0])}" cy="${f2(m[1])}" r="2.5" fill="none" stroke="${col}" stroke-width=".3"/>`;
  } else if (a.type === 'passes') {
    const tk = annTrack(a.tracks[0]), m = pm(a.tracks[0]); if (!tk || !m) return '';
    const all = ps(), opps = all.filter(o => o.team !== tk.team);
    all.filter(o => o.team === tk.team && o.tk.id !== tk.id).forEach(o => {
      const d = anD(m, o.m); if (d < 2.5 || d > (annOpt(a, 'max') || 40)) return;
      const c = anLaneClear(m, o.m, opps), mark = opps.reduce((v, q) => Math.min(v, anD(q.m, o.m)), 99), st = c.clear < 1.3 ? 'cut' : c.clear < 2.8 || mark < 2 ? 'tight' : 'open';
      if (st === 'cut' && annOpt(a, 'show') !== 'all') return;
      s += line(m, st === 'cut' && c.at ? c.at : o.m, AN_STATE_COL[st], st === 'open' ? 0.55 : 0.4, st === 'open' ? '' : '1.2 .8') + ring(o.m, AN_STATE_COL[st], 1.3);
    });
    s += ring(m, col, 1.7);
  } else if (a.type === 'pressure') {
    const tk = annTrack(a.tracks[0]), m = pm(a.tracks[0]); if (!tk || !m) return '';
    const R0 = annOpt(a, 'radius') || 10;
    s += `<circle cx="${f2(m[0])}" cy="${f2(m[1])}" r="${R0}" fill="none" stroke="${col}" stroke-width=".3" stroke-dasharray="1.2 .8"/>`;
    ps().filter(o => o.team !== tk.team && anD(o.m, m) <= R0).forEach(o => { s += line(o.m, m, anHeatCol(anD(o.m, m)), 0.5) + ring(o.m, anHeatCol(anD(o.m, m)), 1.1); });
    s += ring(m, col, 1.6);
  } else if (a.type === 'cover') {
    const m = pm(a.tracks[0]), B = a.tracks[1] ? pm(a.tracks[1]) : a.pt && a.pt.m; if (!m || !B) return '';
    const d = anD(B, m); if (d < 0.8) return '';
    const u = anUnit(B, m), n = [-u[1], u[0]], len = annOpt(a, 'len') || 15, w1 = Math.min(1.1 * (d + len) / d, 1.1 + len * 0.6), E = [m[0] + u[0] * len, m[1] + u[1] * len];
    s += `<polygon points="${pts([[m[0] + n[0] * 1.1, m[1] + n[1] * 1.1], [E[0] + n[0] * w1, E[1] + n[1] * w1], [E[0] - n[0] * w1, E[1] - n[1] * w1], [m[0] - n[0] * 1.1, m[1] - n[1] * 1.1]])}" fill="#000" fill-opacity=".35" stroke="${col}" stroke-width=".25"/>` + line(B, m, '#ffffff', 0.25, '.8 .5') + ring(m, col, 1.5);
  } else if (a.type === 'space') {
    const all = ps(); if (all.length < 2) return '';
    const reach = Number(annOpt(a, 'reach')) || 0, teams = annOpt(a, 'teams') || 'both';
    anSpaceCells(S, all, reach).filter(c => teams === 'both' || c.o.team === teams).forEach(c => { const tc = teamColor(c.o.team); s += `<polygon points="${pts(c.C)}" fill="${tc}" fill-opacity=".22" stroke="${tc}" stroke-width=".25"/>`; });
  } else if (a.type === 'shot' || a.type === 'freekick') {
    const B = a.type === 'shot' ? pm(a.tracks[0]) : a.pt && a.pt.m; if (!B) return '';
    const tk = a.type === 'shot' ? annTrack(a.tracks[0]) : null, gx = tk ? anGoal(tk.team, t).x : B[0] < L / 2 ? 0 : L;
    s += `<polygon points="${pts([B, [gx, W / 2 - 3.66], [gx, W / 2 + 3.66]])}" fill="${col}" fill-opacity=".25" stroke="${col}" stroke-width=".3"/>` + ring(B, col, 1.2);
    if (a.type === 'freekick' && annOpt(a, 'circle') !== false) s += `<circle cx="${f2(B[0])}" cy="${f2(B[1])}" r="9.15" fill="none" stroke="#fff" stroke-width=".3" stroke-dasharray="1 .7"/>`;
  } else if (a.type === 'pitch') {
    const ys = [W / 2 - 20.16, W / 2 - 9.16, W / 2 + 9.16, W / 2 + 20.16], grid = annOpt(a, 'grid') || 'both';
    if (grid === 'thirds' || grid === 'both') [L / 3, 2 * L / 3].forEach(x => { s += line([x, 0], [x, W], col, 0.35); });
    if (grid === 'lanes' || grid === 'both') ys.forEach(y => { s += line([0, y], [L, y], col, 0.3, '1.6 1'); });
    if (grid === 'zones18') { for (let i = 1; i < 6; i++) s += line([i * L / 6, 0], [i * L / 6, W], col, 0.3); [W / 3, 2 * W / 3].forEach(y => { s += line([0, y], [L, y], col, 0.3, '1.6 1'); }); }
    if (annOpt(a, 'hi') === 'halfspaces') [[ys[0], ys[1]], [ys[2], ys[3]]].forEach(([y0, y1]) => { s += `<rect x="0" y="${f2(y0)}" width="${L}" height="${f2(y1 - y0)}" fill="${col}" fill-opacity=".12"/>`; });
  } else if (a.type === 'balltrail') {
    const b = typeof ballTrack === 'function' ? ballTrack() : null; if (!b) return '';
    const len = Number(annOpt(a, 'len')), runs = [[]];
    for (let q = len > 0 ? Math.max(a.t0 - 0.5, t - len) : a.t0; q <= t + 1e-6; q += 0.04) {
      const p = annPos(b, q), r = runs[runs.length - 1]; if (!p || !p.m) { if (r.length) runs.push([]); continue; }
      if (r.length && anD(r[r.length - 1], p.m) > AN_BALL_JUMP) runs.push([p.m]); else r.push(p.m);
    }
    runs.filter(P => P.length > 1).forEach(P => { s += `<polyline points="${pts(P)}" fill="none" stroke="${col}" stroke-width=".5" stroke-linecap="round"/>`; });
  }
  if (!s && typeof annSvgShow === 'function') return annSvgShow(a, t, al, col);
  return s ? `<g opacity="${al}">${s}</g>` : '';
}
