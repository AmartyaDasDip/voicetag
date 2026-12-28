/* TACTIQ ANALYST – player rings (5.0, after the rings of RT Software's Tactic, looked at closely).
   A ring is a stack of flat, opaque bands lying on the grass: crisp edges with a thin dark hairline, clear grass
   between them, a soft shadow under everything, no glow. The bands are cut into pieces and turn slowly, against each
   other. They come in one after another – the band draws itself round, the pieces fly in from outside and settle, a
   light runs round, one ripple goes out – and leave the same way. A faint glass cylinder can stand on the ring.
   Sizes are shares of the ring's radius R (metres on the grass); everything is drawn in perspective (annrender.js). */
'use strict';

/* ---------------------------------------------------------------- the designs
   bands: r0–r1 (share of R), c: colour (a = the colour, b = second colour, w = white, k = near black, d / l = darker /
   lighter colour), n pieces with a gap (degrees), spin (degrees a second), caps: dark ends on the pieces, al: opacity,
   in: how it comes in (sweep = draws itself round · fly = pieces from outside · grow = from the middle), at: when
   (0–1 of the entrance). disc: a light disc inside [radius, opacity] */
const AP_RINGS = {
  holo: { name: '◎ Pro', disc: [0.5, 0.2], bands: [
    { r0: 0.89, r1: 1.0, c: 'w', n: 3, gap: 26, spin: 26, caps: 7, in: 'fly', at: [0.25, 0.9] },
    { r0: 0.62, r1: 0.83, c: 'a', in: 'sweep', at: [0, 0.6], main: true },
    { r0: 0.52, r1: 0.565, c: 'w', n: 2, gap: 70, spin: -44, in: 'grow', at: [0.4, 0.85] }] },
  duo: { name: '◎ Twin – two colours, cut', bands: [
    { r0: 0.76, r1: 1.0, c: 'a', n: 4, gap: 9, spin: 18, in: 'fly', at: [0, 0.65], main: true },
    { r0: 0.58, r1: 0.735, c: 'b', n: 4, gap: 11, spin: 18, in: 'grow', at: [0.3, 0.85] }] },
  chip: { name: '◎ Chip – tiles', disc: [0.3, 0.9], bands: [
    { r0: 0.83, r1: 1.0, c: 'w', tiles: 28, spin: 12, in: 'sweep', at: [0.2, 0.85] },
    { r0: 0.5, r1: 0.76, c: 'a', in: 'sweep', at: [0, 0.6], main: true },
    { r0: 0, r1: 0.3, c: 'a', in: 'grow', at: [0.35, 0.8] }] },
  arcs: { name: '◖◗ Arcs', bands: [
    { r0: 0, r1: 0.66, c: 'a', al: 0.88, in: 'grow', at: [0, 0.55], main: true },
    { r0: 0.84, r1: 1.0, c: 'k', n: 2, gap: 52, spin: 30, in: 'fly', at: [0.2, 0.85] }] },
  target: { name: '◉ Target – fine rings', wave: true, bands: [
    { r0: 0.88, r1: 1.0, c: 'k', in: 'grow', at: [0.3, 0.9] },
    { r0: 0.7, r1: 0.86, c: 'a', in: 'grow', at: [0.22, 0.8], main: true },
    { r0: 0.55, r1: 0.68, c: 'k', in: 'grow', at: [0.14, 0.7] },
    { r0: 0.36, r1: 0.53, c: 'a', in: 'grow', at: [0.07, 0.6] },
    { r0: 0.22, r1: 0.34, c: 'k', in: 'grow', at: [0.03, 0.5] },
    { r0: 0, r1: 0.2, c: 'a', in: 'grow', at: [0, 0.4] }] },
  dash: { name: '◌ Dashes – running round', disc: [0.72, 0.16], bands: [
    { r0: 0.82, r1: 1.0, c: 'a', n: 12, gap: 11, spin: 34, in: 'fly', at: [0.1, 0.8], main: true },
    { r0: 0.71, r1: 0.755, c: 'w', in: 'sweep', at: [0, 0.6] }] },
  radar: { name: '◔ Radar – a beam going round', disc: [0.93, 0.18], beam: 150, bands: [
    { r0: 0.93, r1: 1.0, c: 'a', in: 'sweep', at: [0, 0.6], main: true },
    { r0: 0.6, r1: 0.625, c: 'l', al: 0.75, in: 'grow', at: [0.2, 0.7] },
    { r0: 0.3, r1: 0.325, c: 'l', al: 0.75, in: 'grow', at: [0.15, 0.6] }] },
  way: { name: '➤ Direction – points where he runs', way: true, bands: [
    { r0: 0.68, r1: 0.9, c: 'a', in: 'sweep', at: [0, 0.6], main: true },
    { r0: 0.58, r1: 0.63, c: 'w', in: 'grow', at: [0.3, 0.8] }] },
  sonar: { name: '◠ Sonar – waves going out', disc: [0.5, 0.75], sonar: true, bands: [
    { r0: 0.58, r1: 0.72, c: 'w', in: 'sweep', at: [0, 0.6], main: true }] },
  classic: { name: '○ Classic – one ring', bands: [
    { r0: 0.8, r1: 0.965, c: 'a', in: 'sweep', at: [0, 0.65], main: true },
    { r0: 0.965, r1: 1.0, c: 'w', in: 'sweep', at: [0.1, 0.75] }] },
  disc: { name: '● Disc', disc: [0.86, 0.5], bands: [
    { r0: 0.86, r1: 1.0, c: 'a', in: 'sweep', at: [0, 0.6], main: true }] }
};
const AP_RING_STYLES = Object.keys(AP_RINGS).map(k => [k, AP_RINGS[k].name]);
// the second colour when none is set: dark blue with light colours (yellow, white, cyan), white with the others
const apSecond = col => luma(col) > 0.6 ? '#1a37a8' : '#ffffff';
const AP_RING_WHOLE = { k: 1, clk: 0, alpha: 1, ripple: null, flare: null };

/* ---------------------------------------------------------------- one ring
   g: the ground context, c its middle and R its radius (ground units), an: the moment of its life (apRingAn); null = whole, still */
function apRing(g, c, R, style, col, col2, rot = 0, shape = 'circle', an = null) {
  const A = an || AP_RING_WHOLE, k = A.k; if (!(A.alpha > 0) || !(R > 0) || !(k > 0.002)) return;
  const spec = AP_RINGS[style] || AP_RINGS.classic, TAU = Math.PI * 2, clk = A.clk || 0;
  const b = col2 || apSecond(col), pick = { a: col, b, w: col2 && style !== 'duo' ? col2 : '#ffffff', k: '#0b1017', d: shade(col, -0.45), l: lite(col, 0.45) };
  const tw = gToward(g.G, c[0], c[1]), near = Math.atan2(tw[1], tw[0]);   // the side nearest the camera
  const px = g.px, hair = Math.max(px * 0.8, R * 0.016), small = R / px < 13;    // small: a few pixels wide on the screen
  g.save(); g.globalAlpha = g.globalAlpha * A.alpha;
  if (shape !== 'circle') { apRingShape(g, c, R, pick, rot, shape, k); g.restore(); return; }
  const piece = (r0, r1, s0, s1) => { g.moveTo(c[0] + Math.cos(s0) * r1, c[1] + Math.sin(s0) * r1); g.arc(c[0], c[1], r1, s0, s1); if (r0 > 0.001) g.arc(c[0], c[1], r0, s1, s0, true); else g.lineTo(c[0], c[1]); g.closePath(); };
  const whole = (r0, r1) => { g.moveTo(c[0] + r1, c[1]); g.arc(c[0], c[1], r1, 0, TAU); g.closePath(); if (r0 > 0.001) { g.moveTo(c[0] + r0, c[1]); g.arc(c[0], c[1], r0, TAU, 0, true); g.closePath(); } };
  // the shadow on the grass: soft, a little towards the camera
  const kS = ease.out(clamp(k / 0.5, 0, 1)), sx = c[0] + tw[0] * R * 0.09, sy = c[1] + tw[1] * R * 0.09, sr = R * (0.6 + 0.6 * kS);
  { const sg = g.createRadialGradient(sx, sy, 0, sx, sy, sr), sa = v => `rgba(0,0,0,${(v * kS).toFixed(3)})`; sg.addColorStop(0, sa(0.04)); sg.addColorStop(0.45, sa(0.08)); sg.addColorStop(0.72, sa(0.38)); sg.addColorStop(0.85, sa(0.3)); sg.addColorStop(1, sa(0));
    g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.closePath(); g.fillStyle = sg; g.fill(); }
  // the light disc inside, clearer towards the middle
  if (spec.disc) {
    const [r, a] = spec.disc, rd = r * R * ease.out(clamp(k / 0.6, 0, 1)), dg = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], rd);
    dg.addColorStop(0, hexA(lite(col, 0.25), a * 0.55)); dg.addColorStop(0.7, hexA(lite(col, 0.25), a * 0.8)); dg.addColorStop(1, hexA(lite(col, 0.35), a));
    if (rd > 0) { g.beginPath(); g.arc(c[0], c[1], rd, 0, TAU); g.closePath(); g.fillStyle = dg; g.fill(); }
  }
  // the radar's beam: a sector fading behind its front edge
  if (spec.beam && k > 0.4) {
    const th = near + clk * spec.beam * Math.PI / 180, n = 14, span = 1.25, a = clamp((k - 0.4) / 0.6, 0, 1);
    for (let i = 0; i < n; i++) { const s0 = th - span + span * i / n, w = (i + 1) / n; g.beginPath(); piece(0, R * 0.93, s0, s0 + span / n + 0.01); g.fillStyle = hexA(lite(col, 0.3), 0.62 * w * w * a); g.fill(); }
    g.beginPath(); piece(0, R * 0.93, th - 0.03, th); g.fillStyle = `rgba(255,255,255,${(0.9 * a).toFixed(3)})`; g.fill();
  }
  spec.bands.forEach((B, bi) => {
    const u = clamp((k - B.at[0]) / (B.at[1] - B.at[0]), 0, 1); if (u <= 0) return;
    const e = ease.out(u), al = (B.al || 1) * (B.in === 'sweep' ? 1 : clamp(u * 2.2, 0, 1));
    let sc = 1, tn = rot + (B.spin || 0) * clk * Math.PI / 180, sweep = 1;
    if (B.in === 'fly') { sc = 1 + (1 - ease.back(u)) * 0.55; tn -= (1 - e) * 2.4 * (B.spin < 0 ? -1 : 1); }
    else if (B.in === 'grow') sc = 0.35 + 0.65 * ease.back(u);
    else sweep = ease.inOut(u);
    const r0 = B.r0 * R * sc, r1 = B.r1 * R * sc;
    let cl = pick[B.c] || col;
    if (spec.wave && B.c === 'a') cl = lite(cl, 0.55 * Math.pow(Math.max(0, Math.cos(clk * 3.4 - (spec.bands.length - bi) * 0.55)), 3));   // the light running outwards
    const start = near + tn, fills = [];
    if (B.tiles && !small) {
      // tiles on a dark band
      const n = B.tiles, seg = TAU / n, gap = 0.055 / (B.r1 * 1.0);
      g.beginPath(); if (sweep >= 1) whole(r0, r1); else piece(r0, r1, start, start + sweep * TAU); g.fillStyle = hexA(pick.k, al); g.fill(sweep >= 1 ? 'evenodd' : 'nonzero');
      g.beginPath(); for (let i = 0; i < n * sweep; i++) piece(r0 + hair * 1.1, r1 - hair * 1.1, start + i * seg + gap / 2, start + Math.min((i + 1) * seg - gap / 2, sweep * TAU)); fills.push(null);
      g.fillStyle = hexA(cl, al); g.fill();
      return;
    }
    const edge = () => { if (small || (B.r1 - B.r0) * R / px < 3.4) return; g.lineWidth = hair; g.strokeStyle = `rgba(6,10,16,${(0.72 * al).toFixed(3)})`; g.stroke(); };
    if (B.n && !(small && B.gap < 14)) {
      const seg = TAU / B.n, gap = B.gap * Math.PI / 180;
      g.beginPath(); for (let i = 0; i < B.n; i++) piece(r0, r1, start + i * seg + gap / 2, start + (i + 1) * seg - gap / 2);
      g.fillStyle = hexA(cl, al); g.fill(); edge();
      // dark ends on the pieces
      if (B.caps && !small) { const cp = B.caps * Math.PI / 180; g.beginPath(); for (let i = 0; i < B.n; i++) { const s0 = start + i * seg + gap / 2, s1 = start + (i + 1) * seg - gap / 2; piece(r0, r1, s0, s0 + cp); piece(r0, r1, s1 - cp, s1); } g.fillStyle = hexA(pick.a, al); g.fill(); }
    } else if (sweep < 1) {
      const s1 = start + sweep * TAU; g.beginPath(); piece(r0, r1, start, s1); g.fillStyle = hexA(cl, al); g.fill(); edge();
      // its head while it draws itself: white, with a short tail
      const hl = Math.min(0.5, sweep * TAU), n = 6; for (let i = 0; i < n; i++) { const w = (i + 1) / n; g.beginPath(); piece(r0, r1, s1 - hl + hl * i / n, s1 - hl + hl * (i + 1) / n + 0.01); g.fillStyle = `rgba(255,255,255,${(0.9 * w * w).toFixed(3)})`; g.fill(); }
    } else { g.beginPath(); whole(r0, r1); g.fillStyle = hexA(cl, al); g.fill('evenodd'); edge(); }
    if (small || (B.r1 - B.r0) * R / px < 3.2) return;
    // its shine: the far side a little lighter, the near side a little darker along the inner edge
    if (sweep >= 1) {
      const w = (r1 - r0), far = near + Math.PI;
      g.beginPath(); piece(r1 - w * 0.42, r1 - w * 0.12, far - 0.95, far + 0.95); g.fillStyle = `rgba(255,255,255,${(0.26 * al * e).toFixed(3)})`; if (!B.n) g.fill();
      if (B.main && A.flare != null && k >= 1) {
        // the light running round
        const th = near + A.flare, span = 0.62, n = 10; for (let i = 0; i < n; i++) { const s0 = th - span + 2 * span * i / n, m = 1 - Math.abs(-span + 2 * span * (i + 0.5) / n) / span; g.beginPath(); piece(r0, r1, s0, s0 + 2 * span / n + 0.008); g.fillStyle = `rgba(255,255,255,${(0.6 * m * m).toFixed(3)})`; g.fill(); }
      }
    }
  });
  // direction: a pointer on the rim that turns with his run (faint while he stands)
  if (spec.way && A.dir != null) {
    const u = ease.back(clamp((k - 0.45) / 0.5, 0, 1)), d = A.dir, q = (r, s) => [c[0] + Math.cos(d + s) * r * R, c[1] + Math.sin(d + s) * r * R], w = clamp((A.speed || 0) / 1.6, 0.25, 1);
    if (u > 0) {
      const P = [q(0.96 + 0.42 * u, 0), q(0.98, 0.42), q(1.04, 0), q(0.98, -0.42)];
      g.save(); g.globalAlpha *= w * clamp(u, 0, 1); gPath(g, P); g.fillStyle = pick.w; g.fill(); g.lineWidth = hair * 1.2; g.strokeStyle = 'rgba(6,10,16,0.8)'; g.stroke(); g.restore();
    }
  }
  const wave = (p, a) => { const r = R * (0.95 + 0.8 * ease.out(p)), w = R * 0.05 * (1 - 0.6 * p), al = a * Math.pow(1 - p, 1.5); if (al < 0.02) return; g.beginPath(); whole(r - w, r + w); g.fillStyle = hexA(lite(col, 0.55), al); g.fill('evenodd'); };
  if (A.ripple != null) wave(clamp(A.ripple, 0, 1), 0.85);
  if (spec.sonar && k >= 1) [0, 0.5].forEach(o => { const p = (clk * 0.55 + o) % 1, r = R * (0.55 + 0.75 * p), w = R * 0.045, al = 0.9 * Math.pow(1 - p, 1.3); g.beginPath(); whole(r - w, r + w); g.fillStyle = hexA(col, al); g.fill('evenodd'); });
  g.restore();
}
// the other shapes (square, diamond, triangle, hexagon): two bands of the shape
function apRingShape(g, c, R, pick, rot, shape, k) {
  const sc = 0.6 + 0.4 * ease.back(k), px = g.px, loop = r => apShapePts(c, r * R * sc, shape, rot), al = clamp(k * 2, 0, 1), tw = gToward(g.G, c[0], c[1]);
  const band = (r0, r1, st, dx = 0) => { g.beginPath(); [loop(r1), loop(r0).reverse()].forEach(P => { P.forEach(([x, y], i) => i ? g.lineTo(x + tw[0] * dx, y + tw[1] * dx) : g.moveTo(x + tw[0] * dx, y + tw[1] * dx)); g.closePath(); }); g.fillStyle = st; g.fill('evenodd'); };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = clamp(0.2 / px, 1, 14); band(0.78, 1.0, `rgba(0,0,0,${0.35 * al})`, 0.05); g.restore();
  band(0.78, 1.0, hexA(pick.a, al)); g.lineWidth = Math.max(px * 0.8, R * 0.016); g.strokeStyle = 'rgba(6,10,16,0.7)'; g.stroke();
  band(0.6, 0.72, hexA(pick.b, al)); g.stroke();
}

/* ---------------------------------------------------------------- its life */
// a ring at a share k of its entrance (for rings that come in with something else)
function apRingK(k) { return { k: clamp(k, 0, 1), clk: 0, alpha: 1, ripple: null, flare: null }; }
// the ring of an annotation now: in over `dur` s after `delay`, one ripple, then turning with a light going round; out
// the way it came. pulse: a ripple every so many seconds. Null: it has not begun
function apRingAn(S, delay = 0, o = {}) {
  const { a, t } = S, dur = o.dur || 0.8, u = annAge(a, t) - delay, clk = S.clk || 0;
  if (u < 0) return null;
  const out = clamp(annLeft(a, t) / 0.34, 0, 1), k = Math.min(clamp(u / dur, 0, 1), out);
  const an = { k, clk: o.spin === false ? 0 : clk, alpha: 1, ripple: null, flare: null };
  const r0 = dur * 0.55; if (o.ripple !== false && out >= 1 && u > r0 && u < r0 + 0.8) an.ripple = (u - r0) / 0.8;
  else if (o.pulse && u > dur + 0.8) an.ripple = (clk % o.pulse) / o.pulse;
  if (o.sheen !== false) an.flare = clk * 1.9;   // once round in about 3.3 s
  return an;
}
// where a player runs: the direction on the ground (radians) and his speed, over about a second
function apHeading(S, tk) {
  const at = d => { let x = 0, y = 0, n = 0; for (const e of [-0.12, 0, 0.12]) { const p = gpt(S.G, annPos(tk, S.t + d + e)); if (p) { x += p[0]; y += p[1]; n++; } } return n ? [x / n, y / n] : null; };
  const A = at(-0.4) || at(0), B = at(0.4) || at(0); if (!A || !B) return null;
  const d = Math.hypot(B[0] - A[0], B[1] - A[1]); return { dir: d > 0.02 ? Math.atan2(B[1] - A[1], B[0] - A[0]) : null, speed: d / 0.8 };
}
// the glass cylinder standing on a ring (RT's “holo”): nearly clear, lighter towards its two sides, gone at the top.
// Painted on the keyed layer – the player stands in front of it. h in metres, k 0–1: how far it has risen
function apGlass(S, P, R, col, h, k) {
  if (k <= 0.01) return;
  const base = apShapePts(P, R, 'circle', 0, 40).map(q => apScreen(S, q)); if (base.some(q => !q)) return;
  const up = (gUpScale(S.G, P[0], P[1]) || S.W / 95) * h * k; if (up < 4) return;
  let li = 0, ri = 0; base.forEach((q, i) => { if (q[0] < base[li][0]) li = i; if (q[0] > base[ri][0]) ri = i; });
  const xL = base[li][0], xR = base[ri][0], cx = (xL + xR) / 2, rx = (xR - xL) / 2, cy = (base[li][1] + base[ri][1]) / 2, ry = Math.max(...base.map(q => q[1])) - cy;
  const kx = apKeyed(S), lt = lite(col, 0.8), W = S.R.W, H = S.R.H, x0 = Math.max(0, Math.floor(xL - 2)), y0 = Math.max(0, Math.floor(cy - ry - up - 2)), x1 = Math.min(W, Math.ceil(xR + 2)), y1 = Math.min(H, Math.ceil(cy + ry + 2));
  if (x1 - x0 < 3 || y1 - y0 < 3) return;
  const C = afxLayer('apGlass', W, H), q = C.getContext('2d');
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.clearRect(x0, y0, x1 - x0, y1 - y0);
  // the wall: from the near half of the foot up; bright at its two sides, a soft reflection left of the middle
  const hg = q.createLinearGradient(xL, 0, xR, 0);
  [[0, 0.75], [0.03, 0.5], [0.1, 0.2], [0.24, 0.12], [0.3, 0.3], [0.36, 0.12], [0.6, 0.08], [0.9, 0.2], [0.97, 0.5], [1, 0.75]].forEach(([o, a]) => hg.addColorStop(o, hexA(lt, a)));
  q.beginPath(); q.moveTo(xL, cy - up); q.lineTo(xL, cy); q.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true); q.lineTo(xR, cy - up); q.ellipse(cx, cy - up, rx, ry, 0, 0, Math.PI, true); q.closePath(); q.fillStyle = hg; q.fill();
  // gone towards the top
  q.globalCompositeOperation = 'destination-in';
  const vg = q.createLinearGradient(0, cy + ry, 0, cy - up - ry); vg.addColorStop(0, 'rgba(0,0,0,0.75)'); vg.addColorStop(0.35, 'rgba(0,0,0,0.6)'); vg.addColorStop(0.8, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  q.fillStyle = vg; q.fillRect(x0, y0, x1 - x0, y1 - y0); q.globalCompositeOperation = 'source-over';
  kx.save(); kx.globalAlpha = S.al; kx.drawImage(C, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  kx.restore();
}
