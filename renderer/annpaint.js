/* TACTIQ ANALYST – how every annotation looks (3.6, broadcast style after RT Software's Tactic).
   Flat, solid colours with a thin dark edge and a soft shadow, sizes in metres on the grass, players in front (see
   annrender.js for how the ground is laid into the picture). Things come in with an ease (rings pop up, lines draw
   themselves, labels open from their pointer) and go out with a fade.
   Each painter gets S: { R (render job), G (ground mapping), ctx (top layer, pixels), a, t, clk, col, fs, lw, hit, frame, W, H, al }. */
'use strict';

/* ---------------------------------------------------------------- shared */
// a track's ground point, a little smoothed (tracked feet wobble from frame to frame)
function apGround(S, tk, t = S.t) {
  if (!tk) return null;
  let x = 0, y = 0, n = 0;
  for (const d of [-0.08, 0, 0.08]) { const p = gpt(S.G, annPos(tk, t + d)); if (p) { x += p[0]; y += p[1]; n++; } }
  if (!n) return null;
  return [x / n, y / n];
}
const apScreen = (S, P) => P ? g2s(S.G, P[0], P[1]) : null;
const apGroundLayer = (S, bounds, draw, opt = {}) => arGround(S.R, bounds, draw, Object.assign({ alpha: S.al }, opt));
// 4.4.3: what a player sees is painted at the height of his eyes (annrender.js arEye); returns the context used
const apEyeLayer = (S, bounds, draw) => arEye(S.R, bounds, draw);
// the keyed layer itself (pixels) – for upright things standing on the grass; the players in front are cut out of it
const apKeyed = S => { S.R.keyAll = true; return S.R.top ? S.R.tx : S.R.kx; };
const apHitGround = (S, pts, line) => { if (!S.hit) return; const P = gHit(S.G, pts); if (P && P.length > 1) S.hit.shapes.push(line ? { k: 'poly', P, open: true, line: true } : { k: 'poly', P }); };
// the same for an area on another plane (G: e.g. the plane at eye height)
const apHitIn = (S, G, pts) => { if (!S.hit) return; const P = gHit(G || S.G, pts); if (P && P.length > 1) S.hit.shapes.push({ k: 'poly', P }); };
const apHitRect = (S, b) => { if (S.hit && b) S.hit.shapes.push(Object.assign({ k: 'rect' }, b)); };
// the ground direction towards the camera at a point (for slab sides and text offsets)
const apToward = (S, X, Y) => { const f = gFrame(S.G, X, Y); return f ? [-f.up[0], -f.up[1]] : [0, 1]; };
// a circle (or shape) outline in ground points
function apShapePts(c, r, shape = 'circle', rot = 0, n = 64) {
  if (shape === 'circle') return Array.from({ length: n }, (_, k) => { const a = rot + k / n * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
  return annShapePts(c, r, shape, rot);
}
// a ring band between radii r0 < r1 (closed shapes: outer path + inner path reversed, filled even-odd)
function apBand(g, c, r0, r1, shape, rot, col, o = {}) {
  const O = apShapePts(c, r1, shape, rot), I = apShapePts(c, r0, shape, rot);
  g.beginPath(); O.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  I.slice().reverse().forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
  if (o.shadow) { g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = Math.max(1, 0.18 / g.px); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill('evenodd'); g.restore(); }
  g.fillStyle = col; g.fill('evenodd');
  if (o.edge !== false) { g.lineWidth = Math.max(g.px, 0.03); g.strokeStyle = o.edgeCol || 'rgba(0,0,0,0.5)'; g.stroke(); }
}
// arcs of a band (segments with gaps, turning with rot) – the "holo" ring of RT
function apArcs(g, c, r0, r1, n, gapDeg, rot, col, o = {}) {
  const gap = gapDeg * Math.PI / 180, seg = Math.PI * 2 / n;
  g.beginPath();
  for (let k = 0; k < n; k++) {
    const a0 = rot + k * seg + gap / 2, a1 = rot + (k + 1) * seg - gap / 2;
    g.moveTo(c[0] + Math.cos(a0) * r1, c[1] + Math.sin(a0) * r1); g.arc(c[0], c[1], r1, a0, a1); g.arc(c[0], c[1], r0, a1, a0, true); g.closePath();
  }
  if (o.shadow) { g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = Math.max(1, 0.18 / g.px); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill(); g.restore(); }
  g.fillStyle = col; g.fill();
  if (o.edge !== false) { g.lineWidth = Math.max(g.px, 0.03); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke(); }
}
// a player ring of a style (ground units, centre c, radius R) – used by Ring and the rings at the ends of lines
// the second colour when none is set: blue with light colours (yellow, white, cyan), white with the others
const apSecond = col => luma(col) > 0.6 ? '#1d3fbf' : '#ffffff';
// 4.1: player rings as glossy plates on the grass (after RT's Tactic "Player Circle 3D"): a soft disc of the colour
// inside, a thick band with its side face and sheen, a thin second-colour ring inside it and – for holo – a turning
// ring of segments outside. Styles: holo, duo, target, disc, classic
function apArcPolys(c, r0, r1, n, gapDeg, rot) {
  const gap = gapDeg * Math.PI / 180, seg = Math.PI * 2 / n, out = [];
  for (let k = 0; k < n; k++) {
    const a0 = rot + k * seg + gap / 2, a1 = rot + (k + 1) * seg - gap / 2, m = 10, P = [];
    for (let j = 0; j <= m; j++) { const an = a0 + (a1 - a0) * j / m; P.push([c[0] + Math.cos(an) * r1, c[1] + Math.sin(an) * r1]); }
    for (let j = m; j >= 0; j--) { const an = a0 + (a1 - a0) * j / m; P.push([c[0] + Math.cos(an) * r0, c[1] + Math.sin(an) * r0]); }
    out.push(P);
  }
  return out;
}
function apRing(g, c, R, style, col, col2, rot = 0, shape = 'circle', an = null) {
  // 4.4.5: rings of light on the grass (as on TV): no plastic slab and no black edge – a thin, bright rim with a fine
  // white core, light pooling inside towards the rim, a soft glow around, a faint shadow only to lift it off the grass.
  // 4.4.6: an (apRingAn / apRingK) animates it: the rim draws itself round from the side nearest the camera behind a
  // bright head, settles from a little larger, sends one ripple out; a light runs round the rim and the glow breathes
  if (shape !== 'circle' && (style === 'holo' || style === 'target')) style = 'duo';
  const A = an || AP_RING_WHOLE;
  if (!(A.alpha > 0) || !(R > 0)) return;
  R *= A.scale || 1;
  const circ = shape === 'circle', sweep = circ ? clamp(A.sweep, 0, 1) : 1, TAU = Math.PI * 2;
  if (circ && sweep <= 0.002) return;
  const c2 = col2 || apSecond(col), hot = lite(col, 0.18);
  const tw = gToward(g.G, c[0], c[1]), st = Math.atan2(tw[1], tw[0]);   // where the rim starts: nearest the camera
  const loop = (r, sh = shape) => apShapePts(c, r, sh, sh === 'circle' ? 0 : rot);
  const arcBand = (gg, r0, r1, s0, s1) => { gg.beginPath(); gg.moveTo(c[0] + Math.cos(s0) * r1, c[1] + Math.sin(s0) * r1); gg.arc(c[0], c[1], r1, s0, s1); gg.arc(c[0], c[1], r0, s1, s0, true); gg.closePath(); };
  // a band, whole – or, while it draws itself, as far round as it has come; returns the fill rule
  const band = (gg, r0, r1, sh, whole) => {
    if (whole || sweep >= 1 || !circ) { gg.beginPath(); [loop(r1, sh), loop(Math.max(0, r0), sh).reverse()].forEach(P => { P.forEach(([x, y], i) => i ? gg.lineTo(x, y) : gg.moveTo(x, y)); gg.closePath(); }); return 'evenodd'; }
    arcBand(gg, Math.max(0, r0), r1, st, st + sweep * TAU); return 'nonzero';
  };
  g.save(); g.globalAlpha = g.globalAlpha * A.alpha * (circ ? 1 : ease.out(A.sweep));   // shapes fade in instead
  const pool = (r, a = 0.3) => {
    a *= A.pool == null ? 1 : A.pool; if (a <= 0.003) return;
    const rg = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], r);
    rg.addColorStop(0, hexA(lite(col, 0.5), 0)); rg.addColorStop(0.55, hexA(lite(col, 0.5), a * 0.18)); rg.addColorStop(0.9, hexA(lite(col, 0.35), a * 0.7)); rg.addColorStop(1, hexA(lite(col, 0.35), a));
    g.beginPath(); loop(r).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = rg; g.fill();
  };
  // the light running round the rim: a soft white highlight about 80° long
  const sheenOn = (r0, r1, th) => {
    const n = 12, span = 0.7;
    for (let k = 0; k < n; k++) {
      const s0 = th - span + 2 * span * k / n, s1 = s0 + 2 * span / n, w = 1 - Math.abs((s0 + s1) / 2 - th) / span;
      arcBand(g, r0, r1, s0, s1); g.fillStyle = `rgba(255,255,255,${(0.7 * w * w).toFixed(3)})`; g.fill();
    }
    apGlowDraw(g, gg => { arcBand(gg, r0 - (r1 - r0), r1 + (r1 - r0), th - span * 0.45, th + span * 0.45); gg.fillStyle = 'rgba(255,255,255,0.45)'; gg.fill(); });
  };
  // the head of the rim while it draws itself: white-hot, with a short fading tail and a bloom
  const headOn = (r0, r1, th) => {
    const n = 8, len = 0.55, d = (r1 - r0) * 0.3;
    for (let k = 0; k < n; k++) { const s0 = th - len + len * k / n, w = (k + 1) / n; arcBand(g, r0 - d, r1 + d, s0, s0 + len / n); g.fillStyle = `rgba(255,255,255,${(0.95 * w * w).toFixed(3)})`; g.fill(); }
    apGlowDraw(g, gg => { gg.beginPath(); gg.arc(c[0] + Math.cos(th) * (r0 + r1) / 2, c[1] + Math.sin(th) * (r0 + r1) / 2, Math.max((r1 - r0) * 2.6, 0.12), 0, TAU); gg.closePath(); gg.fillStyle = 'rgba(255,255,255,0.95)'; gg.fill(); });
  };
  const rim = (r0, r1, cl = hot, o = {}) => {
    g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = clamp(0.12 / g.px, 1, 8); let rule = band(g, r0, r1, o.sh); g.fillStyle = hexA(cl, o.a || 0.96); g.fill(rule); g.restore();
    if (o.core !== false) { const m = (r0 + r1) / 2, w = Math.max(g.px * 0.7, (r1 - r0) * 0.22); rule = band(g, m - w / 2, m + w / 2, o.sh); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill(rule); }
    const gw = (r1 - r0) * 1.4, br = A.breathe == null ? 1 : A.breathe;
    apGlowDraw(g, gg => { const r = band(gg, r0 - gw, r1 + gw, o.sh); gg.fillStyle = hexA(cl, 0.8 * br); gg.fill(r); });
    if (circ && o.lead !== false) { if (sweep < 1) headOn(r0, r1, st + sweep * TAU); else if (A.sheen != null) sheenOn(r0, r1, st + A.sheen); }
  };
  // the turning arcs outside (halo): they open out once the rim is round
  const arcs = (r0, r1, n, gapDeg, cl, a) => {
    const k = clamp((sweep - 0.55) / 0.45, 0, 1); if (k <= 0) return;
    const gap = gapDeg * Math.PI / 180, seg = TAU / n, o = (1 - ease.out(k)) * (r1 - r0) * -1.5;
    for (let i = 0; i < n; i++) { const a0 = rot + i * seg + gap / 2; arcBand(g, r0 + o, r1 + o, a0, a0 + seg - gap); g.fillStyle = hexA(cl, a * k); g.fill(); }
  };
  // a ripple: a thin ring running out from it and fading
  const ripple = () => {
    if (A.ripple == null || !circ) return;
    const p = clamp(A.ripple, 0, 1), r = R * (1 + 0.85 * ease.out(p)), w = R * 0.035 * (1 - 0.55 * p), al = 0.75 * Math.pow(1 - p, 1.6); if (al < 0.01) return;
    let rule = band(g, r - w, r + w, 'circle', true); g.fillStyle = hexA(lite(col, 0.4), al); g.fill(rule);
    apGlowDraw(g, gg => { const q = band(gg, r - w * 3, r + w * 3, 'circle', true); gg.fillStyle = hexA(col, al * 0.8); gg.fill(q); });
  };
  if (style === 'holo') {
    // 4.4.7: a broadcast player ring – a broad glassy band of the colour, clearer inwards and full at its bright outer
    // edge, a fine inner line, a faint disc inside, a soft glow; short ticks turning slowly outside
    const pk = A.pool == null ? 1 : A.pool;
    if (pk > 0) {
      const rg = g.createRadialGradient(c[0], c[1], R * 0.66, c[0], c[1], R);
      rg.addColorStop(0, hexA(col, 0.12 * pk)); rg.addColorStop(0.55, hexA(col, 0.42 * pk)); rg.addColorStop(1, hexA(lite(col, 0.1), 0.78 * pk));
      const q = band(g, R * 0.68, R * 0.97, shape); g.fillStyle = rg; g.fill(q);
      g.beginPath(); loop(R * 0.68).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = hexA(col, 0.1 * pk); g.fill();
      const q2 = band(g, R * 0.665, R * 0.685, shape); g.fillStyle = hexA(lite(col, 0.6), 0.7 * pk); g.fill(q2);
    }
    rim(R * 0.95, R * 1.0, lite(col, 0.35));
    arcs(R * 1.07, R * 1.11, 12, 18, lite(col, 0.3), 0.7);
  } else if (style === 'duo') {
    pool(R * 0.88, 0.3); rim(R * 0.88, R * 0.96); rim(R * 1.02, R * 1.06, c2, { core: false, a: 0.9, lead: false });
  } else if (style === 'target') {
    pool(R * 0.92, 0.28); rim(R * 0.92, R * 1.0);
    if (sweep >= 1) { const q = band(g, R * 0.5, R * 0.54, 'circle'); g.fillStyle = hexA(lite(col, 0.5), 0.6 * (A.pool == null ? 1 : A.pool)); g.fill(q); }
  } else if (style === 'disc') {
    pool(R, 0.55); rim(R * 0.94, R * 1.0);
  } else {   // classic: one fine rim
    pool(R * 0.93, 0.24); rim(R * 0.93, R * 1.0);
  }
  ripple();
  g.restore();
}
const AP_RING_WHOLE = { sweep: 1, scale: 1, pool: 1, alpha: 1, ripple: null, sheen: null, breathe: 1 };
// a ring's entrance from a progress 0–1 (for rings that come in with something else)
function apRingK(k) {
  k = clamp(k, 0, 1);
  return { sweep: ease.inOut(clamp(k / 0.85, 0, 1)), scale: 1 + 0.14 * (1 - ease.out(k)), pool: ease.out(clamp((k - 0.3) / 0.7, 0, 1)), alpha: 1, ripple: null, sheen: null, breathe: 1 };
}
// 4.4.6: a ring's life from the time: comes in over `dur` s (after `delay`), one ripple, then the light running round
// it and its glow breathing; a pulse every `pulse` s if asked; a little smaller as it fades out. Null: not yet.
function apRingAn(S, delay = 0, o = {}) {
  const { a, t } = S, dur = o.dur || 0.55, u = annAge(a, t) - delay, clk = S.clk || 0;
  if (u < 0) return null;
  const an = apRingK(u / dur);
  if (!annStill()) an.scale *= 0.9 + 0.1 * ease.out(clamp((a.t1 - t) / 0.45, 0, 1));
  if (delay > 0) an.alpha = ease.out(clamp(u / 0.22, 0, 1));
  const r0 = dur * 0.6; if (o.ripple !== false && u > r0 && u < r0 + 0.9) an.ripple = (u - r0) / 0.9;
  else if (o.pulse && u > dur + 0.9) an.ripple = (clk % o.pulse) / o.pulse;
  if (o.sheen !== false) an.sheen = clk * 2.4;   // one lap in about 2.6 s
  an.breathe = 0.82 + 0.18 * Math.sin(clk * 3.2);
  return an;
}
const apRot = (S, vel) => (S.clk * vel) * Math.PI / 180;
// the pop-in of a ring (and of the things that come with it)
// 4.4.6: no bounce – it settles from a little smaller (rings themselves come in with apRingAn)
const apPop = (S, delay = 0) => { const k = annIn(S.a, S.t, 0.42, delay); return k <= 0 ? 0 : 0.82 + 0.18 * ease.out(k); };

/* ---------------------------------------------------------------- callouts (boxes with a pointer, top layer) */
// 4.0: a broadcast name tag beside the head – a number block in the colour (when the player has a number), the name
// in capitals, a smaller second line, dark glass (or light), a thin leader with a dot down to the head.
// It opens from the leader (a wipe), the text comes in after. Returns its box (pixels).
function apCallout(S, sx, sy, body, line1, line2, o = {}) {
  const { ctx, fs, W, a, t } = S, k = ease.out(annIn(a, t, 0.4, o.delay || 0));
  if (k <= 0) return null;
  const light = (o.style || annOpt(a, 'callout') || 'dark') === 'light', col = o.barCol || S.col;
  let l2 = line2 || '', num = o.num || '';
  const m = /^#(\w{1,3})\s*(?:·\s*)?(.*)$/.exec(l2); if (m && !num) { num = m[1]; l2 = m[2]; }
  const t1 = String(line1 || '').toUpperCase(), t2 = String(l2 || '').toUpperCase();
  const f1 = Math.round(fs * (o.big || 1.25)), f2 = Math.round(fs * 0.78), pad = fs * 0.66;
  ctx.save();
  ctx.font = `700 ${f1}px ${AR_FONT_COND}`; const w1 = ctx.measureText(t1).width + t1.length * f1 * 0.03;
  ctx.font = `600 ${f2}px ${AR_FONT_COND}`; const w2 = t2 ? ctx.measureText(t2).width + t2.length * f2 * 0.06 : 0;
  const bh = Math.round(f1 * 1.18 + (t2 ? f2 * 1.25 : 0) + pad * 0.55), nb = num ? bh * 0.92 : fs * 0.28;
  const bw = nb + pad + Math.max(w1, w2) + pad;
  // beside the head, on the side with room
  const right = sx + body * 0.45 + bw < W - 8, gap = body * 0.42;
  const bx = right ? sx + body * 0.38 : sx - body * 0.38 - bw, by = Math.max(4, sy - body - gap - bh);
  const tipX = sx, tipY = sy - body * 1.06;
  const aw = bw * k, ax = right ? bx : bx + bw - aw;
  // the leader: a thin line from the corner of the tag to a dot over his head
  const lx = right ? bx + Math.min(nb * 0.5, bw * 0.2) : bx + bw - Math.min(nb * 0.5, bw * 0.2), ly = by + bh;
  {
    const ww = Math.max(4, fs * 0.55) * (light ? 1 : 0.9), ex = lx + (tipX - lx) * k, ey = ly + (tipY - ly) * k;
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = fs * 0.35; ctx.shadowOffsetY = fs * 0.06;
    ctx.beginPath(); ctx.moveTo(lx - ww / 2, ly - 1); ctx.lineTo(lx + ww / 2, ly - 1); ctx.lineTo(ex, ey); ctx.closePath();
    const wg = ctx.createLinearGradient(0, ly, 0, ey); wg.addColorStop(0, light ? '#dde3ea' : 'rgba(12,16,24,0.95)'); wg.addColorStop(1, light ? 'rgba(221,227,234,0.85)' : hexA(lite(col, 0.2), 0.95));
    ctx.fillStyle = wg; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  }
  // the tag
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = fs * 0.7; ctx.shadowOffsetY = fs * 0.12;
  roundRect(ctx, ax, by, aw, bh, fs * 0.16);
  if (light) { const lg = ctx.createLinearGradient(0, by, 0, by + bh); lg.addColorStop(0, '#ffffff'); lg.addColorStop(1, '#dde3ea'); ctx.fillStyle = lg; }
  else { const lg = ctx.createLinearGradient(0, by, 0, by + bh); lg.addColorStop(0, 'rgba(28,36,50,0.95)'); lg.addColorStop(1, 'rgba(9,12,18,0.95)'); ctx.fillStyle = lg; }
  ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  ctx.save(); roundRect(ctx, ax, by, aw, bh, fs * 0.16); ctx.clip();
  // the colour block with the number (or a colour bar), a fine light line along the top
  const nx = right ? bx : bx + bw - nb;
  ctx.fillStyle = col; ctx.fillRect(nx, by, nb, bh);
  if (num) { const hg = ctx.createLinearGradient(0, by, 0, by + bh); hg.addColorStop(0, 'rgba(255,255,255,0.22)'); hg.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = hg; ctx.fillRect(nx, by, nb, bh); }
  ctx.fillStyle = light ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)'; ctx.fillRect(ax, by, aw, Math.max(1, fs * 0.06));
  if (o.bar) { ctx.fillStyle = col; ctx.fillRect(ax, by + bh - fs * 0.16, aw * clamp(o.bar, 0, 1), fs * 0.16); }
  const ta = clamp((k - 0.45) / 0.55, 0, 1);
  ctx.globalAlpha *= ta; ctx.textBaseline = 'middle';
  if (num) { ctx.font = `700 ${Math.round(bh * 0.6)}px ${AR_FONT_COND}`; ctx.textAlign = 'center'; ctx.fillStyle = luma(col) > 0.62 ? '#0d1320' : '#ffffff'; ctx.fillText(num, nx + nb / 2, by + bh / 2 + bh * 0.03); }
  const tx = (right ? bx + nb : bx) + pad, ty = by + pad * 0.3 + f1 * 0.62;
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = (f1 * 0.03).toFixed(1) + 'px';
  ctx.font = `700 ${f1}px ${AR_FONT_COND}`; ctx.fillStyle = o.col1 || (light ? '#0d1320' : '#ffffff'); ctx.fillText(t1, tx, ty);
  if (t2) { if ('letterSpacing' in ctx) ctx.letterSpacing = (f2 * 0.06).toFixed(1) + 'px'; ctx.font = `600 ${f2}px ${AR_FONT_COND}`; ctx.fillStyle = light ? '#4b5563' : hexA(lite(col, 0.55), 0.95); ctx.fillText(t2, tx, ty + f1 * 0.62 + f2 * 0.62); }
  ctx.restore(); ctx.restore();
  return { x: Math.min(bx, tipX - 4), y: by, w: bw + Math.abs(tipX - (right ? bx : bx + bw)) * 0, h: tipY - by };
}
// the name of a track for a callout (squad name if known) and a second line (position or team)
function apNames(tk) {
  const p = tk && tk.playerId && VOC.playersById[tk.playerId];
  const n1 = p ? (p.name || playerLabel(p)) : trackLabel(tk);
  const n2 = p ? [p.num !== '' && p.num != null ? '#' + p.num : '', p.pos || ''].filter(Boolean).join(' · ') : (tk && tk.kind === 'player' ? teamName(tk.team) : '');
  return [n1, n2 || (tk && tk.kind === 'player' ? teamName(tk.team) : '')];
}
// screen position and body height (pixels) of a ground point
function apBody(S, P) { const s = apScreen(S, P); if (!s) return null; const u = gUpScale(S.G, P[0], P[1]) || S.W / 95; return { x: s[0], y: s[1], body: u * 1.85 }; }

/* ---------------------------------------------------------------- ◎ ring */
function apRingP(S) {
  const { a, col, tk } = S, P = apGround(S, tk); if (!P) return;
  const R = 1.1 * (annOpt(a, 'size') || 1), style = annOpt(a, 'style'), shape = annOpt(a, 'shape') || 'circle';
  const an = apRingAn(S, 0, { pulse: style === 'target' ? 1.8 : 0, sheen: annOpt(a, 'spin') !== false }); if (!an) return;
  const rot = apRot(S, style === 'holo' || style === 'duo' ? (annOpt(a, 'spin') ? 22 : 0) : 0);
  apGroundLayer(S, gBounds([P], R * 2.1), g => apRing(g, P, R, style, col, annOpt(a, 'col2'), rot, shape, an));
  apHitGround(S, apShapePts(P, R * 1.2, 'circle', 0, 24));
  const b = apBody(S, P); if (!b) return;
  const ptr = annOpt(a, 'pointer');
  if (ptr === 'name') { const [n1, n2] = apNames(tk); apHitRect(S, apCallout(S, b.x, b.y, b.body, a.text || n1, n2, { delay: 0.15 })); }
  else if (ptr === 'arrow') {
    const { ctx, fs, clk } = S, s = fs * 0.62, y = b.y - b.body - fs * 0.45 - (0.5 + 0.5 * Math.sin(clk * 2.2)) * fs * 0.16;
    ctx.save(); ctx.beginPath(); ctx.moveTo(b.x - s, y - s * 1.15); ctx.lineTo(b.x + s, y - s * 1.15); ctx.lineTo(b.x, y); ctx.closePath();
    ctx.fillStyle = col; ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = fs * 0.35; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(1.5, fs * 0.08); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke(); ctx.restore();
    apHitRect(S, { x: b.x - s, y: y - s * 1.2, w: 2 * s, h: s * 1.2 });
  } else if (ptr === 'number') {
    const { ctx, fs } = S, r = fs * 0.92, cy = b.y - b.body - r - fs * 0.25, n = trackShort(tk);
    ctx.save(); ctx.beginPath(); ctx.arc(b.x, cy, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(30,34,40,0.94)'; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = fs * 0.5; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(2, fs * 0.14); ctx.strokeStyle = col; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(fs * 1.05)}px ${AR_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, b.x, cy + fs * 0.04); ctx.restore();
    apHitRect(S, { x: b.x - r, y: cy - r, w: 2 * r, h: 2 * r });
  }
}

/* ---------------------------------------------------------------- 🔦 spotlight: a column of light standing on the player */
// 4.4.6: a cone of light standing on the player – wide at the grass, narrowing as it rises, with a rounded top and
// no corners anywhere (soft at its sides, it fades out on its way up); a white core; on the grass a pool of pale light
// inside a rim that draws itself round like a ring. Keyed, so the player stands inside it. It rises as it comes in.
function apSpotP(S) {
  const { a, col, tk } = S, P = apGround(S, tk); if (!P) return;
  const u = annAge(a, S.t); if (u < 0) return;
  const k = ease.out(clamp(u / 0.75, 0, 1));
  const R = 0.8 * (annOpt(a, 'size') || 1), lt = lite(col, 0.75);
  const an = apRingAn(S, 0, { dur: 0.6 });
  apGroundLayer(S, gBounds([P], R * 2.6), g => {
    const rg = g.createRadialGradient(P[0], P[1], 0, P[0], P[1], R * 1.6);
    rg.addColorStop(0, hexA(lt, 0.4 * k)); rg.addColorStop(0.58, hexA(lt, 0.26 * k)); rg.addColorStop(0.64, hexA(lt, 0.1 * k)); rg.addColorStop(1, hexA(lt, 0));
    g.beginPath(); g.arc(P[0], P[1], R * 1.6, 0, Math.PI * 2); g.fillStyle = rg; g.fill();
    if (an) apRing(g, P, R, 'classic', lite(col, 0.3), null, 0, 'circle', an);
  });
  const bd = apBody(S, P);
  if (annOpt(a, 'dim') !== false && bd) S.R.dims.push({ x: bd.x, y: bd.y - bd.body * 0.55, rx: bd.body * 3.2, ry: bd.body * 2.2, a: clamp(S.al * k, 0, 1) });   // a wide, soft vignette, not a halo
  if (!annOpt(a, 'beam') || !bd) { apHitGround(S, apShapePts(P, R * 1.4, 'circle', 0, 24)); return; }
  const base = apShapePts(P, R, 'circle', 0, 72).map(q => apScreen(S, q)); if (base.some(q => !q)) return;
  let li = 0, ri = 0, bi = 0; base.forEach((q, i) => { if (q[0] < base[li][0]) li = i; if (q[0] > base[ri][0]) ri = i; if (q[1] > base[bi][1]) bi = i; });
  // the near half of the foot ellipse: from the right end to the left end through its lowest point
  const n = base.length, near = [], step = ((bi - ri + n) % n) <= ((li - ri + n) % n) ? 1 : -1;
  for (let i = ri, g2 = 0; g2 <= n; i = (i + step + n) % n, g2++) { near.push(base[i]); if (i === li) break; }
  const xL = base[li][0], xR = base[ri][0], yF = (base[li][1] + base[ri][1]) / 2, mid = (xL + xR) / 2, hw0 = Math.max(1.5, (xR - xL) / 2);
  // its height: about four times the player's, growing as it comes in; half as wide at the top, then a round top
  // 4.4.7: from the grass all the way to the top of the picture
  const Hc = (yF + hw0 * 2 + 4) * ease.inOut(clamp(u / 0.85, 0, 1)); if (Hc < 2) return;
  const hw = s => hw0 * (1 - 0.3 * Math.pow(s, 1.1)), hT = hw(1), yT = yF - Hc;
  const outline = sc => {   // the cone (sc: its width, 1 = all of it), as a list of points: up the left, over the top, down the right
    const L = [], Rr = [];
    for (let i = 0; i <= 24; i++) { const s2 = i / 24, y = yF - s2 * Hc; L.push([mid - hw(s2) * sc, y]); Rr.push([mid + hw(s2) * sc, y]); }
    const top = []; for (let i = 1; i < 16; i++) { const an2 = Math.PI - Math.PI * i / 16; top.push([mid + Math.cos(an2) * hT * sc, yT - Math.sin(an2) * hT * sc * 1.25]); }
    return L.concat(top, Rr.reverse());
  };
  const W = S.R.W, H = S.R.H, pad = Math.ceil(hw0 * 0.3 + 4);
  const x0 = Math.max(0, Math.floor(xL - pad)), y0 = Math.max(0, Math.floor(yT - hT * 1.4 - pad)), x1 = Math.min(W, Math.ceil(xR + pad)), y1 = Math.min(H, Math.ceil(base[bi][1] + pad));
  if (x1 <= x0 || y1 <= y0) return;
  const C = afxLayer('apSpotCol', W, H), cx = C.getContext('2d');
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.clearRect(x0, y0, x1 - x0, y1 - y0);
  const fillPts = (Q, st) => { cx.beginPath(); Q.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.closePath(); cx.fillStyle = st; cx.fill(); };
  // the cone and its core, soft all round: nested layers of light, thinner towards the middle (no blur filter – fast)
  [1.12, 1.0, 0.88, 0.76, 0.64, 0.52].forEach(sc => fillPts(outline(sc), hexA(lt, 0.075)));
  [0.46, 0.36, 0.26].forEach(sc => fillPts(outline(sc), 'rgba(255,255,255,0.11)'));
  // fading on its way up
  cx.globalCompositeOperation = 'destination-in';
  const vg = cx.createLinearGradient(0, yF, 0, yT - hT * 1.25);
  vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.2, 'rgba(0,0,0,0.88)'); vg.addColorStop(0.6, 'rgba(0,0,0,0.6)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
  cx.fillStyle = vg; cx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // nothing below the grass line in front of him (the pool's rim is the edge there)
  cx.globalCompositeOperation = 'destination-out';
  cx.beginPath(); cx.moveTo(x0 - 1, y1 + 1); cx.lineTo(x0 - 1, yF); near.slice().reverse().forEach(([x, y]) => cx.lineTo(x, y)); cx.lineTo(x1 + 1, yF); cx.lineTo(x1 + 1, y1 + 1); cx.closePath(); cx.fillStyle = '#000'; cx.fill();
  cx.globalCompositeOperation = 'source-over';
  const kx = apKeyed(S); kx.save(); kx.globalAlpha = S.al; kx.drawImage(C, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0); kx.restore();
  if (S.hit) S.hit.shapes.push({ k: 'poly', P: outline(1).concat(near.slice(1, -1)) });
  if (a.text && bd) apHitRect(S, apCallout(S, bd.x, bd.y, bd.body, a.text, '', { delay: 0.25 }));
}
function apHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = []; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/* ---------------------------------------------------------------- 🏷 name tag: a broadcast callout */
function apTagP(S) {
  const { a, tk } = S, P = apGround(S, tk); if (!P) return;
  const b = apBody(S, P); if (!b) return;
  const [n1, n2] = apNames(tk);
  apHitRect(S, apCallout(S, b.x, b.y, b.body, a.text || n1, a.text ? '' : n2));
}

/* ---------------------------------------------------------------- ➜ run: the path he runs, a band on the grass */
function apRunP(S) {
  const { a, t, col, G } = S, path = annRunPath(a); if (!path) return;
  const pts = path.map(q => q.m && G.real ? q.m : gpt(G, { x: q.x, y: q.y })).filter(Boolean); if (pts.length < 2) return;
  const n = pts.length, done = clamp(Math.round((t - a.t0) / Math.max(0.01, a.t1 - a.t0) * (n - 1)), 0, n - 1);
  const grow = ease.inOut(annIn(a, t, Math.min(1.2, (a.t1 - a.t0) * 0.4)));
  const vis = pts.slice(0, Math.max(2, Math.ceil(n * grow)));
  const w = 0.75 * (annOpt(a, 'width') || 1);
  apGroundLayer(S, gBounds(vis, 2.5), g => {
    // the part he has run already stays, lighter; the part still to come is a solid arrow
    if (done > 0) { g.save(); g.globalAlpha *= 0.5; gRibbon(g, vis.slice(0, Math.min(done + 1, vis.length)), w * 0.85, col, { taper: 1.2, th: 0.04 }); g.restore(); }
    const rest = vis.slice(Math.min(done, vis.length - 2));
    apPlateArrow(g, S, rest, w, col, { head: vis.length === n || grow >= 1, taper: done ? 0 : 1.6, wid: annOpt(a, 'width') || 1 });
  });
  apHitGround(S, vis, true);
}

/* ---------------------------------------------------------------- ↔ 〰 lines between players: bands on the grass */
function apLinksP(S) {
  const { a } = S;
  const nodes = a.tracks.map(id => apGround(S, annTrack(id))).filter(Boolean);
  if (nodes.length < 2) return;
  apChain(S, nodes, a.type === 'chain' && a.fill, a.type === 'link' ? 'link' : 'chain');
}
// rings at the players, bands between their rings, the area between them, the gaps painted on the grass
function apChain(S, nodes, fill, kind, extra) {
  const { a, t, col, G } = S, R = 0.95;
  const grow = ease.inOut(annIn(a, t, 0.35 + 0.15 * nodes.length, 0.1));
  const w = (kind === 'link' ? 0.5 : 0.62) * (annOpt(a, 'width') || 1), band = annOpt(a, 'band') !== false;
  const style = annOpt(a, 'rings'), labels = annOpt(a, 'labels') !== false;
  const metres = G.real;
  // the segments, shortened to the edges of the rings, growing one after another
  const segs = []; let L = 0;
  for (let i = 0; i + 1 < nodes.length; i++) { const A = nodes[i], B = nodes[i + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]); segs.push({ A, B, d, L0: L }); L += d; }
  const shown = L * grow;
  apGroundLayer(S, gBounds(nodes, 4.5), g => {
    if (fill && nodes.length >= 3) apArea(g, S, nodes, annOpt(a, 'area') || 'hatch', grow);
    if (band) segs.forEach(sg => {
      const k = clamp((shown - sg.L0) / (sg.d || 1), 0, 1); if (k <= 0 || sg.d < 0.1) return;
      const ux = (sg.B[0] - sg.A[0]) / sg.d, uy = (sg.B[1] - sg.A[1]) / sg.d, r0 = style === 'none' ? 0 : R * 1.05;
      if (sg.d <= r0 * 2) return;
      const s0 = [sg.A[0] + ux * r0, sg.A[1] + uy * r0], e = [sg.A[0] + ux * (r0 + (sg.d - 2 * r0) * k), sg.A[1] + uy * (r0 + (sg.d - 2 * r0) * k)];
      gRibbon(g, [s0, e], w, col, { slab: annOpt(a, 'slab') !== false, toward: apToward(S, (s0[0] + e[0]) / 2, (s0[1] + e[1]) / 2) });
    });
    else segs.forEach(sg => { const k = clamp((shown - sg.L0) / (sg.d || 1), 0, 1); if (k <= 0) return; gRibbon(g, [sg.A, [sg.A[0] + (sg.B[0] - sg.A[0]) * k, sg.A[1] + (sg.B[1] - sg.A[1]) * k]], 0.14, col, { shadow: false }); });
    if (style !== 'none') nodes.forEach((c, i) => { const an = apRingAn(S, i * 0.06, { ripple: false }); if (an) apRing(g, c, R, style || 'duo', col, annOpt(a, 'col2'), 0, 'circle', an); });
    // the gaps in metres, painted beside each band on the camera's side
    if (labels && metres && grow >= 1 && (kind === 'link' || nodes.length <= 7)) segs.forEach(sg => {
      const mx = (sg.A[0] + sg.B[0]) / 2, my = (sg.A[1] + sg.B[1]) / 2, tw = apToward(S, mx, my);
      let nx = -(sg.B[1] - sg.A[1]) / (sg.d || 1), ny = (sg.B[0] - sg.A[0]) / (sg.d || 1); if (nx * tw[0] + ny * tw[1] < 0) { nx = -nx; ny = -ny; }
      const size = kind === 'link' ? 2.3 : 2.0, off = w / 2 + size * 0.85;
      gText(g, G, mx + nx * off, my + ny * off, fmtMs(sg.d), size, annOpt(a, 'textCol') || '#ffffff', { dir: [sg.B[0] - sg.A[0], sg.B[1] - sg.A[1]], outline: 'rgba(8,12,18,0.55)' });
    });
    if (extra) extra(g);
  });
  segs.forEach(sg => apHitGround(S, [sg.A, sg.B], true));
  nodes.forEach(c => apHitGround(S, apShapePts(c, R * 1.2, 'circle', 0, 16)));
}
const fmtMs = d => (d < 100 ? d.toFixed(1) : Math.round(d)) + 'm';
// the area of a polygon (ground points): stripes, a grid or a flat fill, and its outline
function apArea(g, S, P, kind, k = 1, o = {}) {
  const { col } = S;
  g.save(); g.globalAlpha *= clamp(k * 1.4 - 0.2, 0, 1);
  if (kind === 'glass' || kind === 'dots') {
    // 4.0: glass – nearly clear in the middle, the colour gathering towards the edge (a light sweep crosses it as it appears)
    const C = annPolyCentre(P), r = Math.max(...P.map(q => Math.hypot(q[0] - C[0], q[1] - C[1]))) || 1;
    const rg = g.createRadialGradient(C[0], C[1], 0, C[0], C[1], r); rg.addColorStop(0, hexA(col, 0.13)); rg.addColorStop(0.62, hexA(col, 0.24)); rg.addColorStop(1, hexA(col, 0.46));
    gPath(g, P); g.fillStyle = rg; g.fill();
    if (kind === 'dots' || k < 1) {
      g.save(); gPath(g, P); g.clip();
      const b = gBounds(P);
      if (kind === 'dots') { g.beginPath(); const st = 2.2; for (let x = Math.floor(b[0] / st) * st; x <= b[2]; x += st) for (let y = Math.floor(b[1] / st) * st; y <= b[3]; y += st) { g.moveTo(x + 0.11, y); g.arc(x, y, 0.11, 0, Math.PI * 2); } g.fillStyle = hexA(lite(col), 0.55); g.fill(); }
      if (k < 1) { const sx = b[0] + (b[2] - b[0] + 8) * k - 4; const lg = g.createLinearGradient(sx - 3, 0, sx + 1, 0); lg.addColorStop(0, hexA(lite(col), 0)); lg.addColorStop(0.8, hexA(lite(col), 0.5)); lg.addColorStop(1, hexA(lite(col), 0)); g.fillStyle = lg; g.fillRect(sx - 3, b[1] - 1, 4, b[3] - b[1] + 2); }
      g.restore();
    }
    if (o.outline !== false) { gPath(g, P); g.lineWidth = o.edgeW || 0.12; g.strokeStyle = hexA(lite(col, 0.3), 0.9); g.lineJoin = 'round'; g.stroke(); }
    g.restore();
    return;
  }
  gPath(g, P); g.fillStyle = hexA(col, kind === 'flat' ? 0.38 : 0.12); g.fill();
  if (kind === 'hatch' || kind === 'grid') {
    // stripes (or grid lines) as thin strips of grass – exact widths in perspective
    g.save(); gPath(g, P); g.clip();
    const b = gBounds(P), d = Math.hypot(b[2] - b[0], b[3] - b[1]) * 0.55 + 1, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const step = kind === 'hatch' ? 1.5 : 1.25, sw = kind === 'hatch' ? 0.55 : 0.09;
    g.fillStyle = kind === 'hatch' ? hexA(col, 0.85) : hexA(col, 0.95);
    const dirs = kind === 'hatch' ? [Math.PI / 4] : [Math.PI / 4, -Math.PI / 4];
    g.beginPath();
    dirs.forEach(an => {
      const ux = Math.cos(an), uy = Math.sin(an), nx = -uy, ny = ux;
      for (let s = -d; s <= d; s += step) {
        const a0 = [cx + nx * s - ux * d, cy + ny * s - uy * d], a1 = [cx + nx * s + ux * d, cy + ny * s + uy * d];
        g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(a1[0] + nx * sw, a1[1] + ny * sw); g.lineTo(a0[0] + nx * sw, a0[1] + ny * sw); g.closePath();
      }
    });
    g.fill();
    g.restore();
  }
  if (o.outline !== false) { gPath(g, P); g.lineWidth = o.edgeW || 0.16; g.strokeStyle = o.edgeCol || shade(col, 0.15); g.lineJoin = 'round'; g.stroke(); }
  g.restore();
}

/* ---------------------------------------------------------------- ▭ zone – any shape (3.7, as in LiveTag) */
function apZoneP(S) {
  const { a, G, col, t } = S;
  const Z = annZoneOutline(a); if (!Z) return;
  const toG = p => Z.img ? gpt(G, { x: p[0], y: p[1] }) : (G.real ? p : null);
  const P = Z.P.map(toG); if (P.some(q => !q)) return;
  const curvy = Z.sh === 'ellipse' || Z.sh === 'free' || Z.sh === 'rounded';
  // it builds itself: the edge runs round, the inside fades in, then the text and the sizes pop up
  const kE = ease.inOut(annIn(a, t, 0.55)), kF = ease.out(annIn(a, t, 0.5, 0.25)), kT = annIn(a, t, 0.4, 0.5), kTb = ease.back(kT);
  const area = annOpt(a, 'area'), edge = annOpt(a, 'edge'), sizes = annOpt(a, 'lengths') && G.real && !Z.img;
  const flatText = !!a.text && apFlatOK(G, P), C = annPolyCentre(P);
  apGroundLayer(S, gBounds(P, 4), g => {
    if (area !== 'none') apArea(g, S, P, area, kF, { outline: false });
    if (edge !== 'none') apLoopEdge(g, P, edge === 'dashed' ? 0.22 : 0.26, col, kE, { dashed: edge === 'dashed', round: !curvy });
    if (sizes && kT > 0) apZoneSizes(g, S, Z, P, kT);
    // 4.0: bright corner marks on a rectangle (the broadcast "frame")
    if (Z.sh === 'rect' && edge !== 'none' && kE >= 1) P.forEach((q, i) => {
      const A = P[(i + P.length - 1) % P.length], B = P[(i + 1) % P.length], la = Math.hypot(A[0] - q[0], A[1] - q[1]) || 1, lb = Math.hypot(B[0] - q[0], B[1] - q[1]) || 1, m = Math.min(1.6, la / 3, lb / 3);
      gRibbon(g, [[q[0] + (A[0] - q[0]) / la * m, q[1] + (A[1] - q[1]) / la * m], q, [q[0] + (B[0] - q[0]) / lb * m, q[1] + (B[1] - q[1]) / lb * m]], 0.3, '#ffffff', { halo: 0.1 });
    });
    if (flatText && kT > 0) {
      const b = gBounds(P), side = Math.min(b[2] - b[0], b[3] - b[1]), num = /^\d+$/.test(a.text), size = clamp(side * (num ? 0.42 : 0.26), 1.2, num ? 7 : 4.5);
      gText(g, G, C[0], C[1], a.text.length > 16 ? a.text.slice(0, 16) : a.text, size * kTb, '#ffffff', { font: num ? AR_FONT_PAINT : AR_FONT_COND, weight: 700 });
    }
  });
  if (annOpt(a, 'wall')) apWalls(S, P, 1.3, col, kE, { posts: !curvy });
  if (a.text && !flatText && kT > 0 && /^\d{1,2}$/.test(a.text.trim())) {
    const c = apScreen(S, C); if (c) { S.R.keyAll = true; const kx = apKeyed(S); kx.save(); kx.globalAlpha *= clamp(kT * 1.4, 0, 1); apHitRect(S, apStanding(S, c[0], c[1] + S.fs * 0.9, a.text.trim(), kTb)); kx.restore(); }
  } else if (a.text && !flatText && kT > 0) {
    // the name of the zone in a tag just above its far edge
    const sp = P.map(q => apScreen(S, q)).filter(Boolean);
    if (sp.length) { const top = Math.min(...sp.map(q => q[1])), xs = sp.map(q => q[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2; S.ctx.save(); S.ctx.globalAlpha *= clamp(kT * 1.5, 0, 1); apHitRect(S, apPill(S, cx, top - S.fs * 1.25, a.text)); S.ctx.restore(); }
  }
  if (annOpt(a, 'count') && typeof apZoneCount === 'function') apZoneCount(S, P, kT);
  if (annOpt(a, 'focus')) apGroundLayer(S, gBounds(P, 0.5), g => { gPath(g, P); g.fillStyle = '#ffffff'; g.fill(); }, { focus: 0.95 * S.al, alpha: 1 });
  const Hs = gHit(G, P);
  if (S.hit && Hs) {
    S.hit.shapes.push({ k: 'poly', P: Hs }); S.hit.zone = true;
    const hs = annZoneHandles(a).map(o => { const q = toG(o.p); return { o, s: q && g2s(G, q[0], q[1]) }; }).filter(x => x.s);
    S.hit.handles = hs.map(x => x.s); S.hit.roles = hs.map(x => x.o);
  }
}
// the edge of a closed outline on the grass: a solid (or dashed) band with a dark rim and a soft shadow, round
// corners (or, on a curve, pieces that simply overlap); k < 1 draws it part of the way round (it runs round as it appears)
function apLoopEdge(g, P, w, col, k = 1, o = {}) {
  const n = P.length; if (n < 2 || k <= 0) return;
  // round the outline from the middle of its first side (the start and the end then lie on a straight piece)
  const m0 = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], loop = [m0];
  for (let i = 1; i <= n; i++) loop.push(P[i % n]);
  loop.push(m0);
  const L = [0]; for (let i = 1; i < loop.length; i++) L.push(L[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]));
  const tot = L[L.length - 1], end = tot * clamp(k, 0, 1); if (end < 1e-3) return;
  const at = d => { let i = 1; while (i < L.length - 1 && L[i] < d) i++; const f = clamp((d - L[i - 1]) / ((L[i] - L[i - 1]) || 1), 0, 1); return [loop[i - 1][0] + (loop[i][0] - loop[i - 1][0]) * f, loop[i - 1][1] + (loop[i][1] - loop[i - 1][1]) * f]; };
  const sub = (d0, d1) => { const pts = [at(d0)]; for (let i = 1; i < L.length - 1; i++) if (L[i] > d0 && L[i] < d1) pts.push(loop[i]); pts.push(at(d1)); return pts; };
  const pieces = [];
  if (o.dashed) { const dl = Math.max(1.1, w * 6.5), gl = dl * 0.6; for (let d = 0; d < end; d += dl + gl) pieces.push(sub(d, Math.min(end, d + dl))); }
  else pieces.push(sub(0, end));
  // every straight bit as a quad (all turning the same way, so one fill makes their union), discs on the corners
  const orient = q => { let A = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) A += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return A < 0 ? q.reverse() : q; };
  const disc = (c, r) => orient(Array.from({ length: 14 }, (_, i) => [c[0] + Math.cos(i / 14 * Math.PI * 2) * r, c[1] + Math.sin(i / 14 * Math.PI * 2) * r]));
  const shapes = (hw, ext) => {
    const Q = [];
    pieces.forEach(pl => {
      for (let i = 1; i < pl.length; i++) {
        const A = pl[i - 1], B = pl[i]; let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy); if (l < 1e-6) continue; dx /= l; dy /= l;
        const nx = -dy * hw, ny = dx * hw;
        Q.push(orient([[A[0] - dx * ext + nx, A[1] - dy * ext + ny], [B[0] + dx * ext + nx, B[1] + dy * ext + ny], [B[0] + dx * ext - nx, B[1] + dy * ext - ny], [A[0] - dx * ext - nx, A[1] - dy * ext - ny]]));
        if (o.round && i < pl.length - 1) Q.push(disc(B, hw));
      }
    });
    return Q;
  };
  const fill = (Q, style) => { g.beginPath(); Q.forEach(q => { q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }); g.fillStyle = style; g.fill('nonzero'); };
  const ext = o.round ? 0 : w * 0.18;
  if (o.flat) {
    const rim = Math.max(g.px * 0.9, w * 0.09);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = clamp(w * 0.7 / g.px, 1, 22); fill(shapes(w / 2 + rim, ext), 'rgba(0,0,0,0.3)'); g.restore();
    fill(shapes(w / 2 + rim, ext + (o.round ? 0 : rim * 0.5)), shade(col, -0.62)); fill(shapes(w / 2, ext), col);
    return;
  }
  // 4.1: a plate band – contact shadow, side face on the camera's side, the colour, a light sheen inside
  const cP = P.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n], [0, 0]), tw = o.toward || gToward(g.G, cP[0], cP[1]), th = clamp(w * 0.3, 0.05, 0.12);
  const body = shapes(w / 2, ext), moved = (Q, d) => Q.map(q => q.map(([x, y]) => [x + tw[0] * d, y + tw[1] * d]));
  g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = clamp((w + 0.25) / g.px, 1.2, 20); g.shadowOffsetY = clamp(0.08 / g.px, 0.4, 4); fill(body, 'rgba(0,0,0,0.4)'); g.restore();
  fill(moved(body, th), shade(col, -0.52));
  fill(body, hexA(col, 0.97));
  if (w / g.px > 3) fill(moved(shapes(w * 0.16, ext * 0.5), -w * 0.12), hexA(lite(col, 0.6), 0.55));
}
// see-through walls standing on an outline (keyed: players in front), far ones first, with a light top edge and posts
// on the corners; a curved outline is one far and one near wall
function apWalls(S, P, height, col, k = 1, o = {}) {
  const { G } = S; if (!G.real || k <= 0) return;
  const kx = apKeyed(S), n = P.length, hh = height * k, edges = [];
  const piece = (A, B) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.max(1, Math.ceil(l / 1.5)), out = []; for (let j = 0; j <= m; j++) out.push([A[0] + (B[0] - A[0]) * j / m, A[1] + (B[1] - A[1]) * j / m]); return out; };
  if (o.posts) for (let i = 0; i < n; i++) edges.push(piece(P[i], P[(i + 1) % n]));
  else {
    const sc = P.map(p => g2s(G, p[0], p[1])); if (!sc.every(Boolean)) return;
    let li = 0, ri = 0; sc.forEach((q, i) => { if (q[0] < sc[li][0]) li = i; if (q[0] > sc[ri][0]) ri = i; });
    const chain = (i0, i1) => { const c = []; for (let i = i0, g = 0; g <= n; i = (i + 1) % n, g++) { c.push(P[i]); if (i === i1) break; } return c; };
    edges.push(chain(li, ri), chain(ri, li));
  }
  const faces = edges.map(pts => {
    const base = [], top = [];
    pts.forEach(p => { const s = g2s(G, p[0], p[1]), u = gUpScale(G, p[0], p[1]); if (s && u) { base.push(s); top.push([s[0], s[1] - u * hh]); } });
    return base.length >= 2 ? { base, top, d: base.reduce((m, q) => m + q[1], 0) / base.length } : null;
  }).filter(Boolean).sort((A, B) => A.d - B.d);
  kx.save(); kx.lineJoin = 'round'; kx.lineCap = 'round';
  faces.forEach(({ base, top }) => {
    const yA = Math.min(...top.map(q => q[1])), yB = Math.max(...base.map(q => q[1]));
    kx.beginPath(); base.forEach(([x, y], i) => i ? kx.lineTo(x, y) : kx.moveTo(x, y)); for (let i = top.length - 1; i >= 0; i--) kx.lineTo(top[i][0], top[i][1]); kx.closePath();
    // 4.0: a curtain of light – strong at the grass, fading upwards, a fine bright top edge
    const gr = kx.createLinearGradient(0, yA, 0, Math.max(yB, yA + 1)); gr.addColorStop(0, hexA(col, 0.02)); gr.addColorStop(0.55, hexA(col, 0.16)); gr.addColorStop(1, hexA(col, 0.5)); kx.fillStyle = gr; kx.fill();
    kx.lineWidth = Math.max(1.2, S.lw * 0.55); kx.strokeStyle = hexA(lite(col, 0.5), 0.75);
    kx.beginPath(); top.forEach(([x, y], i) => i ? kx.lineTo(x, y) : kx.moveTo(x, y)); kx.stroke();
    kx.lineWidth = Math.max(2, S.lw * 0.9); kx.strokeStyle = hexA(lite(col, 0.4), 0.95); kx.shadowColor = col; kx.shadowBlur = S.lw * 3;
    kx.beginPath(); base.forEach(([x, y], i) => i ? kx.lineTo(x, y) : kx.moveTo(x, y)); kx.stroke(); kx.shadowColor = 'transparent';
    if (o.posts) { const pg = kx.createLinearGradient(0, base[0][1], 0, top[0][1]); pg.addColorStop(0, hexA(lite(col, 0.5), 0.9)); pg.addColorStop(1, hexA(lite(col, 0.5), 0.1)); kx.strokeStyle = pg; kx.lineWidth = Math.max(1.2, S.lw * 0.5); kx.beginPath(); kx.moveTo(base[0][0], base[0][1]); kx.lineTo(top[0][0], top[0][1]); kx.stroke(); }
  });
  kx.restore();
}
// sizes painted on the grass: two sides of a rectangle, every side of a triangle / polygon, the radius of a circle
// (both radii of an oval), width and depth across a diamond / hexagon, the area of a free shape
function apZoneSizes(g, S, Z, P, k) {
  const { G } = S, sz = l => clamp(l * 0.1, 1.1, 2.1);
  g.save(); g.globalAlpha *= clamp(k, 0, 1);
  const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const side = (A, B) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < 2.5) return;
    let nx = -dy / l, ny = dx / l; const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
    if (inside(mx + nx * 0.6, my + ny * 0.6)) { nx = -nx; ny = -ny; }
    const h = sz(l); gText(g, G, mx + nx * (h * 0.7 + 0.55), my + ny * (h * 0.7 + 0.55), fmtMs(l), h, '#ffffff', { dir: [dx, dy] });
  };
  const dot = q => { g.beginPath(); g.arc(q[0], q[1], 0.3, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 0.08; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke(); };
  // a measured line with dots at its ends; its length is written beside it, away from the middle when the zone has a text
  const across = (A, B, at = 0.5) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < 1.5) return;
    gRibbon(g, [A, B], 0.13, '#ffffff', { shadow: false, edgeCol: 'rgba(0,0,0,0.5)' }); dot(A); dot(B);
    const mx = A[0] + dx * at, my = A[1] + dy * at, tw = apToward(S, mx, my); let nx = -dy / l, ny = dx / l; if (nx * tw[0] + ny * tw[1] < 0) { nx = -nx; ny = -ny; }
    const h = sz(l * 1.4); gText(g, G, mx + nx * (h * 0.75 + 0.3), my + ny * (h * 0.75 + 0.3), fmtMs(l), h, '#ffffff', { dir: [dx, dy] });
  };
  const b = gBounds(P), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, rx = (b[2] - b[0]) / 2, ry = (b[3] - b[1]) / 2, txt = !!S.a.text;
  if (Z.sh === 'rect' || Z.sh === 'rounded') {
    // the side nearest the camera and the side on the right of the picture
    const tw = apToward(S, cx, cy), yS = tw[1] > 0 ? b[3] : b[1];
    const r0 = g2s(G, b[0], cy), r1 = g2s(G, b[2], cy), xS = r0 && r1 && r0[0] > r1[0] ? b[0] : b[2];
    side([b[0], yS], [b[2], yS]); side([xS, b[1]], [xS, b[3]]);
  } else if (Z.sh === 'tri' || Z.sh === 'poly') { for (let i = 0; i < P.length; i++) side(P[i], P[(i + 1) % P.length]); }
  else if (Z.sh === 'ellipse') {
    const r1 = g2s(G, cx + rx, cy), r0 = g2s(G, cx - rx, cy), sx = r0 && r1 && r0[0] > r1[0] ? -1 : 1;
    across([cx, cy], [cx + sx * rx, cy], txt ? 0.68 : 0.5);
    if (Math.abs(rx - ry) > 0.3) { const tw = apToward(S, cx, cy); across([cx, cy], [cx, cy + (tw[1] > 0 ? ry : -ry)], txt ? 0.68 : 0.5); }
  } else if (Z.sh === 'diamond' || Z.sh === 'hex') { across([b[0], cy], [b[2], cy], txt ? 0.8 : 0.5); across([cx, b[1]], [cx, b[3]], txt ? 0.8 : 0.5); }
  else if (Z.sh === 'free') {
    // the area, between the middle (with its text) and the edge nearest the camera
    const C = annPolyCentre(P), tw = apToward(S, C[0], C[1]); let d = 0;
    for (let s2 = 0.5; s2 < 60; s2 += 0.5) { if (!inside(C[0] + tw[0] * s2, C[1] + tw[1] * s2)) break; d = s2; }
    const k2 = txt ? 0.66 : 0;
    gText(g, G, C[0] + tw[0] * d * k2, C[1] + tw[1] * d * k2, `${Math.round(annPolyArea(P))} m²`, sz(Math.sqrt(annPolyArea(P)) * 1.2), '#ffffff', {});
  }
  g.restore();
}

// is the camera looking down steeply enough for text lying on the grass to be read? (picture depth vs width there)
function apFlatOK(G, P) { const b = gBounds(P), f = gFrame(G, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2); return !!f && f.py / f.px > 0.55; }
// big white letters standing on the grass (keyed: players in front), with a dark shadow
function apStanding(S, x, y, text, k = 1) {
  const kx = apKeyed(S), num = /^\d+$/.test(text), f = Math.max(8, Math.round(S.fs * (num ? 3.2 : 1.9) * (0.6 + 0.4 * k)));
  kx.save(); kx.font = `700 ${f}px ${num ? AR_FONT_PAINT : AR_FONT_COND}`; kx.textAlign = 'center'; kx.textBaseline = 'alphabetic';
  const w = kx.measureText(text).width;
  // white letters with a thin dark rim and a soft shadow – crisp on light and dark grass
  kx.shadowColor = 'rgba(0,0,0,0.55)'; kx.shadowBlur = f * 0.14; kx.shadowOffsetX = f * 0.02; kx.shadowOffsetY = f * 0.06;
  kx.lineWidth = Math.max(2, f * 0.075); kx.strokeStyle = 'rgba(10,14,18,0.7)'; kx.lineJoin = 'round'; kx.strokeText(text, x, y);
  kx.shadowColor = 'transparent'; kx.fillStyle = '#ffffff'; kx.fillText(text, x, y);
  kx.restore();
  return { x: x - w / 2, y: y - f, w, h: f * 1.1 };
}

/* ---------------------------------------------------------------- 📏 offside line: a wall of light and the space behind it */
function apOffsideP(S) {
  const { a, t, G, col } = S; if (!G.real) return;
  const o = annOffside(a, t); if (!o) return;
  const { L, W: PW } = pitchDims(), k = ease.inOut(annIn(a, t, 0.6));
  const goal = o.goal, x = o.x, y0 = 0, y1 = PW;
  // on the grass: the space between the line and the goal line, a light shade fading towards goal; the line itself
  apGroundLayer(S, [Math.min(x, goal) - 1, -1, Math.max(x, goal) + 1, PW + 1], g => {
    const lg = g.createLinearGradient(x, 0, goal, 0); lg.addColorStop(0, hexA(col, 0.38 * k)); lg.addColorStop(0.3, hexA(col, 0.16 * k)); lg.addColorStop(1, hexA(col, 0.03 * k));
    g.fillStyle = lg; g.fillRect(Math.min(x, goal), y0, Math.abs(goal - x), (y1 - y0));
    gRibbon(g, [[x, y0], [x, y0 + (y1 - y0) * k]], 0.3, '#ffffff', { edgeCol: hexA(shade(col, -0.4), 0.9) });
  });
  // the wall standing on the line (keyed)
  const n = 28, base = [], top = [];
  for (let i = 0; i <= n; i++) { const Y = y0 + (y1 - y0) * k * i / n, s = g2s(G, x, Y); if (!s) continue; const u = gUpScale(G, x, Y) || S.W / 95; base.push(s); top.push([s[0], s[1] - 2.3 * u]); }
  if (base.length >= 2) {
    const kx = apKeyed(S);
    kx.save(); kx.beginPath(); base.forEach(([px, py], i) => i ? kx.lineTo(px, py) : kx.moveTo(px, py)); for (let i = top.length - 1; i >= 0; i--) kx.lineTo(top[i][0], top[i][1]); kx.closePath();
    const yA = Math.min(...top.map(q => q[1])), yB = Math.max(...base.map(q => q[1]));
    const wg = kx.createLinearGradient(0, yA, 0, yB); wg.addColorStop(0, hexA(col, 0.12)); wg.addColorStop(0.55, hexA(col, 0.3)); wg.addColorStop(1, hexA(col, 0.58)); kx.fillStyle = wg; kx.fill();
    // a light scan running along the wall
    const ph = (S.clk * 0.35) % 1, si = Math.floor(ph * (base.length - 1));
    if (base[si] && top[si]) { const sg = kx.createLinearGradient(0, top[si][1], 0, base[si][1]); sg.addColorStop(0, hexA(lite(col), 0)); sg.addColorStop(1, hexA(lite(col), 0.55)); kx.strokeStyle = sg; kx.lineWidth = Math.max(2, S.lw * 1.2); kx.beginPath(); kx.moveTo(base[si][0], base[si][1]); kx.lineTo(top[si][0], top[si][1]); kx.stroke(); }
    kx.lineWidth = Math.max(1.6, S.lw * 0.7); kx.strokeStyle = 'rgba(255,255,255,0.92)'; kx.shadowColor = 'rgba(0,0,0,0.4)'; kx.shadowBlur = S.lw;
    kx.beginPath(); top.forEach(([px, py], i) => i ? kx.lineTo(px, py) : kx.moveTo(px, py)); kx.stroke();
    // the ends of the wall: white posts
    [0, top.length - 1].forEach(i => { kx.beginPath(); kx.moveTo(base[i][0], base[i][1]); kx.lineTo(top[i][0], top[i][1]); kx.stroke(); });
    kx.restore();
    if (S.hit) S.hit.shapes.push({ k: 'poly', P: base.concat(top.slice().reverse()) });
    if (a.text || o.approx) { const e = top[top.length - 1]; apHitRect(S, apPill(S, e[0], e[1] - S.fs, a.text || 'Offside line (no GK)')); }
  }
}
// a small label (pixels): dark glass, a colour block on the left, capitals
function apPill(S, x, y, text, o = {}) {
  const { ctx, fs } = S, col = o.col || S.col; ctx.save();
  const t = o.raw ? String(text) : String(text).toUpperCase(), f = Math.round(fs * 0.92);
  ctx.font = `700 ${f}px ${AR_FONT_COND}`; const cb = fs * 0.32, w = ctx.measureText(t).width + t.length * f * 0.04 + fs * 1.2 + cb, h = fs * 1.55;
  const x0 = x - w / 2, y0 = y - h / 2;
  roundRect(ctx, x0, y0, w, h, fs * 0.14);
  const lg = ctx.createLinearGradient(0, y0, 0, y0 + h); lg.addColorStop(0, 'rgba(28,36,50,0.95)'); lg.addColorStop(1, 'rgba(9,12,18,0.95)');
  ctx.fillStyle = lg; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = fs * 0.5; ctx.shadowOffsetY = fs * 0.08; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.save(); roundRect(ctx, x0, y0, w, h, fs * 0.14); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(x0, y0, cb, h); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x0, y0, w, Math.max(1, fs * 0.06)); ctx.restore();
  if ('letterSpacing' in ctx) ctx.letterSpacing = (f * 0.04).toFixed(1) + 'px';
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x + cb / 2, y + fs * 0.03);
  ctx.restore(); return { x: x0, y: y0, w, h };
}

/* ---------------------------------------------------------------- 🛡 back line: bands through the back four and its height */
function apBackP(S) {
  const { a, t, G } = S; if (!G.real) return;
  const b = annBackLine(a, t); if (!b) return;
  const nodes = b.nodes.map(o => apGround(S, o.tk) || o.p.m).filter(Boolean);
  apChain(S, nodes, false, 'chain', g => {
    if (annIn(a, t, 0.9) < 1) return;
    // the height of the line from its own goal, painted on the grass in front of the line (towards goal)
    const mid = nodes.reduce((s, q) => [s[0] + q[0] / nodes.length, s[1] + q[1] / nodes.length], [0, 0]);
    const dir = b.goal === 0 ? -1 : 1;
    gText(g, G, mid[0] + dir * 3.2, mid[1], `${Math.round(b.height)}m`, 2.2, '#ffffff', {});
  });
  if (a.text) { const s = apScreen(S, nodes[0]); if (s) apHitRect(S, apPill(S, s[0], s[1] - S.fs * 3, a.text)); }
}

/* ---------------------------------------------------------------- 🖍 highlight: his own outline, crisp */
function apGlowP(S) {
  const { a, ctx, col, frame, W, H, tk } = S, P = apGround(S, tk); if (!P) return;
  const k = ease.out(annIn(a, S.t, 0.35));
  if (annOpt(a, 'ring')) apGroundLayer(S, gBounds([P], 1.9), g => apRing(g, P, 0.95, 'classic', col, '#ffffff', 0, 'circle', apRingAn(S)));
  const b = apBody(S, P); if (!b) return;
  const cut = frame ? annCutout(frame, { x: b.x / W, y: b.y / H }, b.body, W, H) : null;
  if (cut) {
    const tint = annTinted(cut.c, col), o = Math.max(1.3, b.body * 0.02) * (annOpt(a, 'strength') || 1);
    ctx.save(); ctx.globalAlpha *= k;
    // a soft glow round him, a crisp line in the colour, then he himself on top (optionally a touch of colour)
    ctx.shadowColor = hexA(col, 0.9); ctx.shadowBlur = Math.max(6, b.body * 0.18); ctx.globalAlpha *= 0.75; ctx.drawImage(tint, cut.x, cut.y); ctx.globalAlpha /= 0.75; ctx.shadowColor = 'transparent';
    for (let i = 0; i < 16; i++) { const an = i / 16 * Math.PI * 2; ctx.drawImage(tint, cut.x + Math.cos(an) * o, cut.y + Math.sin(an) * o); }
    ctx.drawImage(cut.c, cut.x, cut.y);
    if (annOpt(a, 'tint')) { ctx.globalAlpha *= 0.18; ctx.globalCompositeOperation = 'source-atop'; ctx.drawImage(tint, cut.x, cut.y); }
    ctx.restore();
    apHitRect(S, { x: cut.x, y: cut.y, w: cut.w, h: cut.h });
  } else {
    // no picture (3D replay, a still without video): a clean outline where he stands
    ctx.save(); ctx.globalAlpha *= k; ctx.lineWidth = Math.max(2, S.lw); ctx.strokeStyle = col; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 4;
    ctx.beginPath(); ctx.ellipse(b.x, b.y - b.body * 0.5, b.body * 0.26, b.body * 0.56, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    apHitRect(S, { x: b.x - b.body * 0.3, y: b.y - b.body * 1.1, w: b.body * 0.6, h: b.body * 1.1 });
  }
  if (a.text) apHitRect(S, apCallout(S, b.x, b.y, b.body, a.text, '', { delay: 0.2 }));
}

/* ---------------------------------------------------------------- 🔍 magnifier */
function apLensP(S) {
  const { a, ctx, col, frame, W, H, fs, tk } = S, P = apGround(S, tk); if (!P) return;
  const b = apBody(S, P); if (!b) return;
  const k = ease.back(annIn(a, S.t, 0.45)); if (k <= 0) return;
  const R = H * 0.115 * (annOpt(a, 'size') || 1), r = R * k;
  const z = Number(annOpt(a, 'zoom')) || clamp(R * 1.55 / Math.max(8, b.body), 1.6, 7);
  let side = annOpt(a, 'side'), cx, cy;
  if (side === 'auto') { const dx = b.x + R * 2.2 > W - 4 ? -1 : 1; cx = b.x + dx * R * 2.05; cy = b.y - b.body * 0.55 - R * 0.45; }
  else { const dx = side.includes('e') ? 1 : -1, dy = side.includes('s') ? 1 : -1; cx = b.x + dx * (R * 1.45 + b.body * 0.15); cy = b.y - b.body * 0.55 + dy * (b.body * 0.45 + R * 1.15); }
  cx = clamp(cx, R + 4, W - R - 4); cy = clamp(cy, R + 4, H - R - 4);
  const fx = b.x, fy = b.y - b.body * 0.55, ang = Math.atan2(fy - cy, fx - cx);
  ctx.save();
  // the pointer: a thin white line to a small ring round him
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, fs * 0.1); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = fs * 0.3;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.lineTo(fx - Math.cos(ang) * b.body * 0.6, fy - Math.sin(ang) * b.body * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(fx, fy, b.body * 0.4, b.body * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
  // the glass: a drop shadow, the picture close up, a white rim with a dark edge
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#0b0f14'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = R * 0.18; ctx.shadowOffsetY = R * 0.04; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  if (frameW(frame)) { const sx = frameW(frame) / W, sy = frameH(frame) / H, sr = r / z; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(frame, (fx - sr) * sx, (fy - sr) * sy, 2 * sr * sx, 2 * sr * sy, cx - r, cy - r, 2 * r, 2 * r); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, fs * 0.22); ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r + Math.max(3, fs * 0.22) / 2 + 0.8, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - Math.max(3, fs * 0.22) / 2 - 0.6, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.strokeStyle = hexA(col, 0.9); ctx.stroke();
  ctx.restore();
  let box = null;
  if (annOpt(a, 'label') && k > 0.9) { const [n1] = apNames(tk); box = apPill(S, cx, cy + r + fs * 1.1, a.text || n1); }
  if (S.hit) { S.hit.shapes.push({ k: 'circle', x: cx, y: cy, r }); if (box) apHitRect(S, box); }
}

/* ---------------------------------------------------------------- ⚡ speed */
function apSpeedP(S) {
  const { a, t, col, G, tk } = S, P = apGround(S, tk); if (!P) return;
  apGroundLayer(S, gBounds([P], 1.8), g => apRing(g, P, 0.85, 'classic', col, '#ffffff', 0, 'circle', apRingAn(S)));
  const b = apBody(S, P); if (!b) return;
  const v = G.real ? annSpeedAt(tk, t) : null, unit = annOpt(a, 'unit');
  let top = 0;
  if (annOpt(a, 'max') && G.real) for (let s = a.t0 + 0.5; s <= Math.min(t, a.t1 - 0.5) + 1e-6; s += 0.2) { const u = annSpeedAt(tk, s); if (u != null) top = Math.max(top, u); }
  const txt = v == null ? (G.real ? '…' : 'needs calibration') : annSpeedTxt(v, unit);
  apHitRect(S, apCallout(S, b.x, b.y, b.body, txt, top > 0 ? 'top ' + annSpeedTxt(top, unit) : '', { col1: '#ffffff', bar: v != null ? v / 9.7 : 0, big: 1.25 }));
}

/* ---------------------------------------------------------------- 👻 ghost: where he should be */
function apGhostP(S) {
  const { a, t, col, G, ctx, frame, W, H, tk } = S, P = apGround(S, tk); if (!P) return;
  const q = annPointAt(a.pt, t, annGeo(t)); if (!q) return;
  const Q = G.real ? q.m : gpt(G, q); if (!Q) return;
  const k = ease.inOut(annIn(a, t, 0.6));
  const d = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, ux = (Q[0] - P[0]) / d, uy = (Q[1] - P[1]) / d;
  apGroundLayer(S, gBounds([P, Q], 2.5), g => {
    // dashed white bars on the grass from him to the spot, a dashed ring there
    if (annOpt(a, 'arrow')) {
      const r0 = 1.0, len = Math.max(0, (d - r0 - 1.3) * k);
      for (let s = 0; s < len; s += 1.9) { const e = Math.min(len, s + 1.15); gRibbon(g, [[P[0] + ux * (r0 + s), P[1] + uy * (r0 + s)], [P[0] + ux * (r0 + e), P[1] + uy * (r0 + e)]], 0.42, '#ffffff', { edgeCol: 'rgba(0,0,0,0.5)' }); }
      if (k >= 1) gHead(g, [Q[0] - ux * 1.05, Q[1] - uy * 1.05], [ux, uy], 1.1, 1.15, '#ffffff');
    }
    g.save(); g.setLineDash([0.55, 0.38]); g.beginPath(); g.arc(Q[0], Q[1], 1.0 * apPop(S), 0, Math.PI * 2); g.lineWidth = 0.16; g.strokeStyle = col; g.stroke(); g.restore();
    g.beginPath(); g.arc(Q[0], Q[1], 0.95 * apPop(S), 0, Math.PI * 2); g.fillStyle = hexA(col, 0.18); g.fill();
  });
  // the see-through copy of him, as big as a player there would be
  const bp = apBody(S, P), bq = apBody(S, Q); if (!bp || !bq) return;
  const cut = frameW(frame) ? annCutout(frame, { x: bp.x / W, y: bp.y / H }, bp.body, W, H, 'ghostsrc') : null;
  ctx.save(); ctx.globalAlpha *= 0.6 * k;
  if (cut) {
    const s = bq.body / Math.max(1, bp.body), w = cut.w * s, h = cut.h * s, gx = bq.x - w / 2, gy = bq.y - (bp.y - cut.y) * s;
    const src = annOpt(a, 'tint') ? (() => { const c = afxLayer('ghost', cut.w, cut.h), cx = c.getContext('2d'); cx.clearRect(0, 0, c.width, c.height); cx.drawImage(cut.c, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = hexA(col, 0.4); cx.fillRect(0, 0, c.width, c.height); cx.globalCompositeOperation = 'source-over'; return c; })() : cut.c;
    ctx.drawImage(src, gx, gy, w, h);
    apHitRect(S, { x: gx, y: gy, w, h });
  } else {
    ctx.fillStyle = hexA(col, 0.6); ctx.beginPath(); ctx.ellipse(bq.x, bq.y - bq.body * 0.5, bq.body * 0.2, bq.body * 0.48, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bq.x, bq.y - bq.body * 1.04, bq.body * 0.11, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (a.text && k >= 1) apHitRect(S, apPill(S, bq.x, bq.y - bq.body - S.fs * 1.4, a.text));
  apHitGround(S, apShapePts(Q, 1.1, 'circle', 0, 16));
}

/* 👁 vision: annanalysis.js (4.2) */

/* ---------------------------------------------------------------- ↗ arrow: flat and chunky on the grass, or a pass in the air */
function apArrowP(S) {
  const { a, t, col, G } = S;
  const ar = annArrowPts(a, t, annGeo(t)); if (!ar) return;
  const pts = ar.pts.map(q => ar.useM ? q.v : gpt(G, { x: q.v[0], y: q.v[1] })).filter(Boolean); if (pts.length < 2) return;
  const k = ease.inOut(annIn(a, t, 0.6)), n = pts.length, vis = pts.slice(0, Math.max(2, Math.ceil(n * k)));
  const wid = annOpt(a, 'width') || 1, lift = Number(annOpt(a, 'lift')) || 0, style = annOpt(a, 'style');
  const w = 0.78 * wid, headL = 2.2 * Math.sqrt(wid), headW = 2.4 * wid;
  // stop the band where the head begins
  const trim = (P, cut) => { let L = 0; const out = [P[P.length - 1]]; for (let i = P.length - 1; i > 0; i--) { const s = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (L + s >= cut) { const f = (cut - L) / s; return P.slice(0, i).concat([[P[i][0] + (P[i - 1][0] - P[i][0]) * f, P[i][1] + (P[i - 1][1] - P[i][1]) * f]]); } L += s; } return [P[0], P[0]]; };
  const e = vis[vis.length - 1], bb = vis[Math.max(0, vis.length - 3)], dir = [e[0] - bb[0], e[1] - bb[1]];
  if (lift <= 0) {
    apGroundLayer(S, gBounds(vis, headW + 1), g => {
      const body = trim(vis, headL * 0.8), tow = apToward(S, e[0], e[1]);
      if (style === 'dashed') { let acc = 0; for (let i = 1; i < body.length; i++) acc += Math.hypot(body[i][0] - body[i - 1][0], body[i][1] - body[i - 1][1]); apDashes(g, body, w, col, 1.5, 0.95); }
      else if (style === 'wavy') gRibbon(g, apWave(body, 0.7), w * 0.75, col, {});
      else if (style === 'double') { const [l1, l2] = apOffset(body, w * 0.62); gRibbon(g, l1, w * 0.42, col, {}); gRibbon(g, l2, w * 0.42, col, {}); }
      else { void tow; apPlateArrow(g, S, vis, w, col, { wid, headL, headW }); }
      if (style === 'dashed' || style === 'wavy' || style === 'double') gHead(g, e, dir, headL, headW, col);
      if (a.text || annOpt(a, 'meters')) { const m = vis[Math.floor(vis.length / 2)], d = ar.len; if (k >= 1 && (a.text || d)) { const tw = apToward(S, m[0], m[1]); gText(g, G, m[0] + tw[0] * 2, m[1] + tw[1] * 2, a.text || fmtMs(d), 1.5, '#ffffff', { dir }); } }
    });
    apHitGround(S, vis, true);
    return;
  }
  // in the air: a lit tube rising off the grass, its soft shadow on the grass under it, a ring where it lands
  apGroundLayer(S, gBounds(vis, 2), g => {
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = clamp(0.6 / g.px, 1, 16); gPath(g, gBand(vis, 0.42), true); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(); g.restore();
    if (k >= 1) { const q = vis[vis.length - 1]; apRing(g, q, 0.85, 'classic', col, null, 0); }
  });
  const air = vis.map((q, i) => { const s = apScreen(S, q), u = gUpScale(G, q[0], q[1]) || S.W / 95, f = i / (n - 1); return s ? [s[0], s[1] - 4 * lift * f * (1 - f) * u, u] : null; }).filter(Boolean);
  if (air.length < 2) return;
  const { ctx } = S; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // a band in the picture as wide as w metres there, tapering from the start; halo, colour, bright core
  const band = (scale) => { const L = [], Rr = []; air.forEach((q, i) => { const p0 = air[Math.max(0, i - 1)], p1 = air[Math.min(air.length - 1, i + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1, f = 0.35 + 0.65 * Math.min(1, i / (air.length * 0.6)), hw = w * 0.5 * q[2] * scale * f; L.push([q[0] - dy / l * hw, q[1] + dx / l * hw]); Rr.push([q[0] + dy / l * hw, q[1] - dx / l * hw]); }); return L.concat(Rr.reverse()); };
  const A0 = air[0], A1 = air[air.length - 1], lg = (a0, a1, c) => { const gr = ctx.createLinearGradient(A0[0], A0[1], A1[0], A1[1]); gr.addColorStop(0, hexA(c, a0)); gr.addColorStop(1, hexA(c, a1)); return gr; };
  const fillB = (B, st) => { ctx.beginPath(); B.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = st; ctx.fill(); };
  // the tube: a dark rim, the colour, a light top and a fine highlight (lit from above)
  const up = (B, d) => B.map(([x, y]) => [x, y - d]);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = S.fs * 0.5; ctx.shadowOffsetY = S.fs * 0.12; fillB(band(1.18), lg(0.2, 0.75, shade(col, -0.55))); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  fillB(band(0.95), lg(0.3, 1, col));
  const hgt = air.reduce((m, q) => Math.max(m, q[2]), 0) * w * 0.12;
  fillB(up(band(0.42), hgt), lg(0.1, 0.75, lite(col, 0.55)));
  const E = air[air.length - 1], Bq = air[Math.max(0, air.length - 3)], hl = headL * E[2] * 0.8;
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = S.fs * 0.4; ctx.shadowOffsetY = S.fs * 0.1; annArrowHead(ctx, Bq[0], Bq[1], E[0], E[1], hl * 1.08, shade(col, -0.55)); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  annArrowHead(ctx, Bq[0], Bq[1], E[0], E[1], hl, col);
  annArrowHead(ctx, Bq[0], Bq[1], E[0], E[1], hl * 0.45, lite(col, 0.5));
  ctx.restore();
  if (S.hit) S.hit.shapes.push({ k: 'poly', P: air.map(q => [q[0], q[1]]), open: true, line: true });
}
// 4.1: an arrow as one plate on the grass – the shaft narrowing towards its tail and fading there, a big swept
// head; contact shadow, side face, sheen along the far side, crisp outline
function apPlateArrow(g, S, vis, w, col, o = {}) {
  const wid = o.wid || 1, headL = o.headL || 2.2 * Math.sqrt(wid), headW = o.headW || 2.4 * wid;
  let len = 0; for (let i = 1; i < vis.length; i++) len += Math.hypot(vis[i][0] - vis[i - 1][0], vis[i][1] - vis[i - 1][1]);
  const head = o.head !== false && len > headL * 0.6, hl = Math.min(headL, len * 0.45);
  // the shaft stops where the head begins
  const trim = (P, cut) => { let L = 0; for (let i = P.length - 1; i > 0; i--) { const s2 = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (L + s2 >= cut) { const f = (cut - L) / s2; return P.slice(0, i).concat([[P[i][0] + (P[i - 1][0] - P[i][0]) * f, P[i][1] + (P[i - 1][1] - P[i][1]) * f]]); } L += s2; } return null; };
  const body = head ? trim(vis, hl) : vis; if (!body || body.length < 2) return;
  const tp = o.taper != null ? o.taper : len * 0.5, out = head ? gArrowOutline(body, w, hl, headW, tp, 0.5) : gBand(body, w, tp, 0.5);
  if (!out) return;
  const A = vis[0], Z = vis[vis.length - 1], fade = (a0, a1, c) => { const lg = g.createLinearGradient(A[0], A[1], Z[0], Z[1]); lg.addColorStop(0, hexA(c, a0)); lg.addColorStop(0.45, hexA(c, a1 * 0.92)); lg.addColorStop(1, hexA(c, a1)); return lg; };
  const m = vis[Math.floor(vis.length / 2)], tw = gToward(g.G, m[0], m[1]), side = gFarSide(g.G, body);
  const sheen = w / g.px > 4 ? [gBand(gShift(body, side * w * 0.2), w * 0.28, tp, 0.5)].filter(Boolean) : null;
  gSlab(g, [out], col, { toward: tw, th: clamp(w * 0.18, 0.05, 0.15), fill: fade(0.35, 0.97, col), side: fade(0.35, 1, shade(col, -0.52)), blur: w * 0.6, sheen, sheenFill: fade(0.05, 0.5, lite(col, 0.62)) });
}
function apDashes(g, P, w, col, dash, gap) {
  let acc = 0, on = true, cur = [P[0]];
  for (let i = 1; i < P.length; i++) {
    let a = P[i - 1]; const b = P[i]; let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (seg > 0) {
      const left = (on ? dash : gap) - acc;
      if (seg >= left) { const f = left / seg, m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; if (on) { cur.push(m); gRibbon(g, cur, w, col, {}); } cur = [m]; a = m; seg -= left; acc = 0; on = !on; }
      else { if (on) cur.push(b); acc += seg; seg = 0; }
    }
  }
  if (on && cur.length > 1) gRibbon(g, cur, w, col, {});
}
function apWave(P, amp) {
  const out = []; let d = 0;
  for (let k = 0; k < P.length; k++) { if (k) d += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); }
  const total = d; d = 0;
  const fine = []; for (let k = 1; k < P.length; k++) for (let j = 0; j < 6; j++) { const s = j / 6; fine.push([P[k - 1][0] + (P[k][0] - P[k - 1][0]) * s, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * s]); } fine.push(P[P.length - 1]);
  for (let k = 0; k < fine.length; k++) {
    if (k) d += Math.hypot(fine[k][0] - fine[k - 1][0], fine[k][1] - fine[k - 1][1]);
    const a = fine[Math.max(0, k - 1)], b = fine[Math.min(fine.length - 1, k + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]), fade = clamp(Math.min(d, total - d) / 1.5, 0, 1);
    const wv = Math.sin(d / 2.4 * Math.PI * 2) * amp * fade;
    out.push([fine[k][0] - Math.sin(an) * wv, fine[k][1] + Math.cos(an) * wv]);
  }
  return out;
}
function apOffset(P, d) {
  const L = [], Rr = [];
  P.forEach((q, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]); L.push([q[0] - Math.sin(an) * d, q[1] + Math.cos(an) * d]); Rr.push([q[0] + Math.sin(an) * d, q[1] - Math.cos(an) * d]); });
  return [L, Rr];
}

/* ---------------------------------------------------------------- ⬚ team shape: the block, its width and length */
function apShapeP(S) {
  const { a, t, G, col } = S; if (!G.real) return;
  const d = annTeamDepth(a.team, t), out = d.list.filter(o => !o.gk);
  if (out.length < 3) return;
  const pts = out.map(o => apGround(S, o.tk) || o.p.m).filter(Boolean), hull = apHull(pts);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = ease.inOut(annIn(a, t, 0.7));
  const frameCol = annOpt(a, 'col2') || '#ffd23b';
  // the measurements: length along the pitch on the camera's side (the far side when that is out of the picture),
  // width across it at the end that is in the picture
  const tw = apToward(S, (x0 + x1) / 2, (y0 + y1) / 2); let side = tw[1] > 0 ? 1 : -1;
  const inPic = (X, Y) => { const q = g2s(G, X, Y); return q && q[0] > 0 && q[0] < S.W && q[1] > 0 && q[1] < S.H * 0.96; };
  if (!inPic((x0 + x1) / 2, (side > 0 ? y1 : y0) + side * 6)) side = -side;
  const nearY = side > 0 ? y1 : y0;
  const xr = inPic(x1 + 6, (y0 + y1) / 2) || !inPic(x0 - 6, (y0 + y1) / 2) ? 1 : -1;
  apGroundLayer(S, [x0 - 6, y0 - 6, x1 + 6, y1 + 6], g => {
    apArea(g, S, hull, annOpt(a, 'area') || 'hatch', k, { edgeW: 0.12, edgeCol: shade(col, -0.2) });
    if (k >= 1) {
      g.lineWidth = 0.16; g.strokeStyle = frameCol; g.strokeRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
      const ay = nearY + side * 3.6;
      apDoubleArrow(g, [x0, ay], [x1, ay], frameCol);
      gText(g, G, (x0 + x1) / 2, ay + side * (side < 0 ? 5.5 : 3.3), fmtMs(x1 - x0), 2.2, '#ffffff', { dir: [1, 0], stand: side < 0 ? 'bottom' : 'top', outline: 'rgba(8,12,18,0.55)' });
      const rx = xr > 0 ? x1 + 3.6 : x0 - 3.6;
      apDoubleArrow(g, [rx, y0], [rx, y1], frameCol);
      gText(g, G, rx + xr * 3.2, (y0 + y1) / 2, fmtMs(y1 - y0), 1.9, '#ffffff', { dir: [0, 1] });
    }
    pts.forEach((c, i) => { const an = apRingAn(S, 0.1 + i * 0.06, { ripple: false }); if (an) apRing(g, c, 0.85, annOpt(a, 'rings') || 'duo', col, null, 0, 'circle', an); });
  });
  apHitGround(S, hull);
}
function apDoubleArrow(g, A, B, col) {
  const d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / d, uy = (B[1] - A[1]) / d, h = Math.min(1.8, d * 0.3);
  gRibbon(g, [[A[0] + ux * h * 0.8, A[1] + uy * h * 0.8], [B[0] - ux * h * 0.8, B[1] - uy * h * 0.8]], 0.45, col, {});
  gHead(g, B, [ux, uy], h, 1.5, col); gHead(g, A, [-ux, -uy], h, 1.5, col);
}

/* ---------------------------------------------------------------- 🅃 caption: a lower third */
function apCaptionP(S) {
  const { a, ctx, W, H, t, col } = S;
  const [l1, l2] = String(a.text || 'Caption').split('|').map(s => s.trim());
  const k = ease.out(annIn(a, t, 0.45)), f1 = Math.round(H * 0.042), f2 = Math.round(H * 0.024), pad = f1 * 0.45;
  ctx.save();
  ctx.font = `700 ${f1}px ${AR_FONT_COND}`; const w1 = ctx.measureText(l1.toUpperCase()).width + pad * 2;
  ctx.font = `600 ${f2}px ${AR_FONT_COND}`; const w2 = l2 ? ctx.measureText(l2.toUpperCase()).width + pad * 1.6 : 0;
  const x = W * 0.045, y = H * 0.8, h1 = f1 * 1.35, h2 = l2 ? f2 * 1.5 : 0;
  // the accent bar sits under the end of the title bar (as on TV), moved left when it is the longer one
  const x2 = x + Math.max(f1 * 0.6, w1 - w2);
  // it slides open from the left: the title bar first, then the accent bar under it
  const r1 = w1 * k, r2 = w2 * ease.out(annIn(a, t, 0.4, 0.15));
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = f1 * 0.4; ctx.shadowOffsetY = f1 * 0.08;
  const cg = ctx.createLinearGradient(0, y, 0, y + h1); cg.addColorStop(0, 'rgba(30,38,54,0.96)'); cg.addColorStop(1, 'rgba(10,13,20,0.96)');
  ctx.fillStyle = cg; ctx.fillRect(x, y, r1, h1); ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, y, r1, Math.max(1, f1 * 0.04));
  ctx.fillStyle = col; ctx.fillRect(x - f1 * 0.22, y, f1 * 0.22, h1);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  const accent = luma(col) > 0.85 ? '#d62b2b' : col;
  if (l2) { ctx.fillStyle = accent; ctx.fillRect(x2, y + h1, r2, h2); }
  ctx.shadowColor = 'transparent';
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, r1, h1); ctx.clip();
  ctx.font = `700 ${f1}px ${AR_FONT_COND}`; ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(l1.toUpperCase(), x + pad, y + h1 / 2 + f1 * 0.04); ctx.restore();
  if (l2 && r2 > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x2, y + h1, r2, h2); ctx.clip(); ctx.font = `600 ${f2}px ${AR_FONT_COND}`; ctx.fillStyle = luma(accent) > 0.7 ? '#111111' : '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(l2.toUpperCase(), x2 + pad * 0.8, y + h1 + h2 / 2 + f2 * 0.04); ctx.restore(); }
  ctx.restore();
  apHitRect(S, { x, y, w: Math.max(w1, x2 - x + w2), h: h1 + h2 });
}

/* ---------------------------------------------------------------- 📋 tactic board at this moment (4.0) */
// a small marker in the corner of the picture while the board's moment is on (the board itself: board.js)
function apBoardP(S) {
  if (S.R.top || S.G.view || (typeof Ann !== 'undefined' && Ann.exporting) || (typeof PL !== 'undefined' && PL.job)) return;
  const { a, ctx, H, t } = S, k = ease.out(annIn(a, t, 0.3)), f = Math.round(H * 0.024), pad = f * 0.6;
  const name = String((a.board && a.board.name) || 'Tactic board').toUpperCase();
  ctx.save();
  ctx.font = `700 ${f}px ${AR_FONT_COND}`; const w1 = ctx.measureText('TACTIC BOARD').width;
  ctx.font = `600 ${f}px ${AR_FONT_COND}`; const w2 = ctx.measureText(name).width;
  const x = H * 0.03, y = H * 0.03, h = f * 1.7, w = (w1 + w2 + pad * 4 + f * 0.3) * k;
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = f * 0.5;
  ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fillRect(x, y, w, h); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#3ef0ff'; ctx.fillRect(x, y, f * 0.3, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.textBaseline = 'middle';
  ctx.font = `700 ${f}px ${AR_FONT_COND}`; ctx.fillStyle = '#3ef0ff'; ctx.fillText('TACTIC BOARD', x + f * 0.3 + pad, y + h / 2 + 1);
  ctx.font = `600 ${f}px ${AR_FONT_COND}`; ctx.fillStyle = '#ffffff'; ctx.fillText(name, x + f * 0.3 + pad * 2 + w1, y + h / 2 + 1);
  ctx.restore(); ctx.restore();
  apHitRect(S, { x, y, w, h });
}
