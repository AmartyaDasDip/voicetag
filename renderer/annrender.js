/* TACTIQ ANALYST – broadcast renderer of the annotations (3.6, after RT Software's Tactic).
   Everything that lies on the grass is described in pitch metres and drawn straight into the picture through the
   pitch calibration (a "ground context" that projects every point): exact perspective, widths in metres, vector-sharp
   edges at any size, no textures. Text and soft gradients on the grass use the local perspective at their position.
   Players are keyed in front with a soft edge: where a person stands (tracked players, the AI boxes of the picture)
   the graphics only show on the grass of the picture. Upright things that stand on the grass (walls, light columns)
   are keyed the same way; labels and boxes stay on top. A zone can turn the rest of the picture grey.
   Without the calibration a flat stand-in mapping is used (same look, no real perspective, no metres). */
'use strict';
const AR = { prof: null };

/* ---------------------------------------------------------------- easing */
const ease = {
  out: k => 1 - Math.pow(1 - clamp(k, 0, 1), 3),
  inOut: k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  back: k => { k = clamp(k, 0, 1); const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }
};
// how far an annotation has come in (0–1) after `s` seconds; complete when paused
// 5.0: the same clock for every graphic (annAge) – added while the video is paused, each one plays its entrance once;
// at its end it leaves the way it came (quicker), as graphics on TV do
const annIn = (a, t, s = 0.45, delay = 0) => Math.min(clamp((annAge(a, t) - delay) / s, 0, 1), clamp(annLeft(a, t) / 0.3, 0, 1));
// the same without the way out: numbers count up when a graphic comes in and never back (5.0)
const annUp = (a, t, s = 0.45, delay = 0) => clamp((annAge(a, t) - delay) / s, 0, 1);
// 4.4.6: seconds since an annotation began. With the video paused: since it was added – so a ring or a spotlight just
// added plays its entrance once, there and then – and otherwise long ago (shown whole)
const ANN_BORN = new Map();
const annAge = (a, t) => { if (!annStill()) return annShown(t) - annShownStart(a); const b = ANN_BORN.get(a.id); return b != null ? (performance.now() - b) / 1000 : 1e3; };
// seconds until it ends (long, while the picture stands still)
// 5.0: taken out in the show (🎤) while the picture stands still, it leaves the way it came
const ANN_GONE = new Map();
const annLeft = (a, t) => annStill() ? (ANN_GONE.has(a.id) ? 0.3 - (performance.now() - ANN_GONE.get(a.id)) / 1000 : 1e3) : annShownEnd(a) - annShown(t);

/* ---------------------------------------------------------------- the ground mapping of a moment */
// G: H (picture 0–1 → ground units), Hi (ground → picture 0–1), real = pitch calibration in metres; without it a
// flat stand-in: 95 units across the picture, depth squeezed to 0.38 (the look of the earlier versions)
function annGround(t, W, H) {
  const g = annGeo(t);
  if (g) {
    const m = applyH(g.c.H, 0.5, 0.5), Hi = g.Hi;
    const w = m ? Hi[6] * m[0] + Hi[7] * m[1] + Hi[8] : 1, sg = w < 0 ? -1 : 1;
    return { H: g.c.H, Hi, real: true, sg, wmin: Math.max(1e-12, Math.abs(w) * 0.04), W, Hh: H };
  }
  const ky = 95 * (H / W) / 0.38;
  return { H: [95, 0, 0, 0, ky, 0, 0, 0, 1], Hi: [1 / 95, 0, 0, 0, 1 / ky, 0, 0, 0, 1], real: false, sg: 1, wmin: 1e-12, W, Hh: H };
}
// a picture point (0–1) on the grass, in ground units (null above the horizon)
function gPic(G, x, y) { if (x == null || y == null) return null; const r = applyH(G.H, x, y); if (!r) return null; return gW(G, r[0], r[1]) >= G.wmin ? [r[0], r[1]] : null; }
// ground point of a track position (or of a picture point drawn without a calibration, now under one)
function gpt(G, p) { if (!p) return null; if (G.real && p.m) return p.m; return gPic(G, p.x, p.y); }
const gW = (G, X, Y) => G.sg * (G.Hi[6] * X + G.Hi[7] * Y + G.Hi[8]);
// ground point → picture pixels (null behind the camera / too near the horizon)
function g2s(G, X, Y) {
  const w = G.Hi[6] * X + G.Hi[7] * Y + G.Hi[8]; if (G.sg * w < G.wmin) return null;
  return [(G.Hi[0] * X + G.Hi[1] * Y + G.Hi[2]) / w * G.W, (G.Hi[3] * X + G.Hi[4] * Y + G.Hi[5]) / w * G.Hh];
}
// picture pixels → ground point (null above the horizon)
function s2g(G, x, y) { const r = applyH(G.H, x / G.W, y / G.Hh); if (!r) return null; return gW(G, r[0], r[1]) >= G.wmin ? [r[0], r[1]] : null; }
// the local picture mapping at a ground point: picture ≈ s + J·(dX, dY) (pixels per ground unit)
function gJac(G, X, Y) {
  const Hi = G.Hi, w = Hi[6] * X + Hi[7] * Y + Hi[8]; if (G.sg * w < G.wmin) return null;
  const u = (Hi[0] * X + Hi[1] * Y + Hi[2]) / w, v = (Hi[3] * X + Hi[4] * Y + Hi[5]) / w;
  return { s: [u * G.W, v * G.Hh], a: (Hi[0] - u * Hi[6]) / w * G.W, b: (Hi[3] - v * Hi[6]) / w * G.Hh, c: (Hi[1] - u * Hi[7]) / w * G.W, d: (Hi[4] - v * Hi[7]) / w * G.Hh };
}
// pixels per ground unit at a point (the larger of the two directions)
function gScale(G, X, Y) { const j = gJac(G, X, Y); return j ? Math.max(Math.hypot(j.a, j.b), Math.hypot(j.c, j.d)) : 0; }
// at a ground point: the ground directions of the picture's right and up, and pixels per ground unit along them
function gFrame(G, X, Y) {
  const a = g2s(G, X, Y); if (!a) return null;
  const rr = s2g(G, a[0] + 8, a[1]), uu = s2g(G, a[0], a[1] - 8); if (!rr || !uu) return null;
  const rx = rr[0] - X, ry = rr[1] - Y, rl = Math.hypot(rx, ry) || 1, ux = uu[0] - X, uy = uu[1] - Y, ul = Math.hypot(ux, uy) || 1;
  // 3.8: a top-down picture for the 3D view reads "right" and "away" from the 3D camera, not from the picture
  if (G.view) return { s: a, right: G.view.right, up: G.view.up, px: 8 / rl, py: 8 / ul };
  return { s: a, right: [rx / rl, ry / rl], up: [ux / ul, uy / ul], px: 8 / rl, py: 8 / ul };
}
// pixels per metre for things standing upright at a ground point (≈ the scale across the picture there)
function gUpScale(G, X, Y) { const f = gFrame(G, X, Y); return f ? f.px : null; }
// 4.4.3: the plane at eye height – what a player sees starts at his eyes, not at his feet. A level plane h metres over
// the grass, as a ground mapping of its own over `bounds` (ground units): every point of the grass is lifted straight up
// in the picture by h × the upright scale there (the scale that puts the labels over the players' heads), and nine
// lifted points give the plane its perspective. null when it cannot be worked out (things then stay on the grass).
const EYE_H = 1.7;
function gLift(G, bounds, h = EYE_H) {
  if (!G || G.top || G.view || typeof solveHomography !== 'function') return null;
  const [x0, y0, x1, y1] = bounds, img = [], grd = [];
  for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) {
    const X = x0 + (x1 - x0) * i / 2, Y = y0 + (y1 - y0) * j / 2, s = g2s(G, X, Y), u = s && gUpScale(G, X, Y);
    if (u) { img.push([s[0] / G.W, (s[1] - u * h) / G.Hh]); grd.push([X, Y]); }
  }
  if (img.length < 4) return null;
  const H = solveHomography(img, grd), Hi = H && inv3(H); if (!Hi) return null;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Hi[6] * cx + Hi[7] * cy + Hi[8]; if (!(Math.abs(w) > 1e-12)) return null;
  const L = Object.assign({}, G, { H, Hi, sg: w < 0 ? -1 : 1, wmin: Math.abs(w) * 0.04, lift: h });
  // it must put the lifted points where they were lifted to (a bad fit far off at the horizon: stay on the grass)
  const tol = Math.max(3, G.W * 0.004);
  for (let k = 0; k < img.length; k++) { const q = g2s(L, grd[k][0], grd[k][1]); if (!q || Math.hypot(q[0] - img[k][0] * G.W, q[1] - img[k][1] * G.Hh) > tol) return null; }
  return L;
}

/* ---------------------------------------------------------------- colours */
// any canvas colour → [r, g, b, a] (cached; the canvas does the parsing)
const AR_COLS = new Map();
function arRGBA(v) {
  let r = AR_COLS.get(v); if (r) return r;
  const c = afxLayer('arColParse', 1, 1).getContext('2d'); c.fillStyle = '#000'; c.fillStyle = v; const s = String(c.fillStyle);
  let m;
  if ((m = /^#([0-9a-f]{6})$/i.exec(s))) { const n = parseInt(m[1], 16); r = [n >> 16 & 255, n >> 8 & 255, n & 255, 1]; }
  else if ((m = /rgba?\(([^)]+)\)/i.exec(s))) { const p = m[1].split(',').map(Number); r = [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  else r = [0, 0, 0, 1];
  if (AR_COLS.size > 400) AR_COLS.clear(); AR_COLS.set(v, r); return r;
}
// the colour of a gradient (stops [[offset, colour]…]) at k (0–1, padded at both ends)
function arGradAt(stops, k) {
  if (!stops.length) return 'rgba(0,0,0,0)';
  const st = stops.slice().sort((a, b) => a[0] - b[0]); k = clamp(k, 0, 1);
  let i = 0; while (i < st.length - 1 && st[i + 1][0] < k) i++;
  const A = arRGBA(st[i][1]), B = arRGBA(st[Math.min(i + 1, st.length - 1)][1]), span = (st[Math.min(i + 1, st.length - 1)][0] - st[i][0]) || 1;
  const f = clamp((k - st[i][0]) / span, 0, 1), mix = j => A[j] + (B[j] - A[j]) * f;
  return `rgba(${Math.round(mix(0))},${Math.round(mix(1))},${Math.round(mix(2))},${+mix(3).toFixed(4)})`;
}

/* ---------------------------------------------------------------- a 2D context that draws on the grass */
// Painters draw in ground units with the usual canvas calls; every point goes through the calibration into the
// picture. Straight lines stay straight in a perspective picture, arcs are cut into short pieces, polygons are cut
// at the horizon. Widths and dashes given in ground units become pixels where they are drawn (shadow blurs are
// given in pixels); text and radial gradients use the local perspective at their position.
class GroundCtx {
  constructor(R, target) { this.R = R; this.G = R.G; this.c = target; this.M = [1, 0, 0, 1, 0, 0]; this.st = []; this.sub = []; this._fill = '#000'; this._stroke = '#000'; this._lw = 1; this._dash = []; this._doff = 0; this.px = 0.05; this.ppm = 20; }
  // -- state
  save() { this.st.push([this.M.slice(), this._fill, this._stroke, this._lw, this._dash, this._doff]); this.c.save(); }
  restore() { const s = this.st.pop(); if (s) [this.M, this._fill, this._stroke, this._lw, this._dash, this._doff] = s; this.c.restore(); }
  transform(a, b, c, d, e, f) { const M = this.M; this.M = [M[0] * a + M[2] * b, M[1] * a + M[3] * b, M[0] * c + M[2] * d, M[1] * c + M[3] * d, M[0] * e + M[2] * f + M[4], M[1] * e + M[3] * f + M[5]]; }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  setLineDash(d) { this._dash = (d || []).slice(); } getLineDash() { return this._dash.slice(); }
  set lineDashOffset(v) { this._doff = v; } get lineDashOffset() { return this._doff; }
  set fillStyle(v) { this._fill = v; } get fillStyle() { return this._fill; }
  set strokeStyle(v) { this._stroke = v; } get strokeStyle() { return this._stroke; }
  set lineWidth(v) { this._lw = v; } get lineWidth() { return this._lw; }
  set globalAlpha(v) { this.c.globalAlpha = v; } get globalAlpha() { return this.c.globalAlpha; }
  set globalCompositeOperation(v) { this.c.globalCompositeOperation = v; } get globalCompositeOperation() { return this.c.globalCompositeOperation; }
  set lineCap(v) { this.c.lineCap = v; } get lineCap() { return this.c.lineCap; }
  set lineJoin(v) { this.c.lineJoin = v; } get lineJoin() { return this.c.lineJoin; }
  set shadowColor(v) { this.c.shadowColor = v; } get shadowColor() { return this.c.shadowColor; }
  set shadowBlur(v) { this.c.shadowBlur = v; } get shadowBlur() { return this.c.shadowBlur; }
  set shadowOffsetX(v) { this.c.shadowOffsetX = v; } set shadowOffsetY(v) { this.c.shadowOffsetY = v; }
  set font(v) { this.c.font = v; } get font() { return this.c.font; }
  set textAlign(v) { this.c.textAlign = v; } set textBaseline(v) { this.c.textBaseline = v; }
  // -- paths (in ground units, through M)
  _p(x, y) { const M = this.M; return [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]; }
  beginPath() { this.sub = []; }
  moveTo(x, y) { this.sub.push({ pts: [this._p(x, y)], closed: false }); }
  lineTo(x, y) { if (!this.sub.length || this.sub[this.sub.length - 1].closed) this.moveTo(x, y); else this.sub[this.sub.length - 1].pts.push(this._p(x, y)); }
  closePath() { const s = this.sub[this.sub.length - 1]; if (s) s.closed = true; }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  arc(x, y, r, a0, a1, ccw = false) {
    let d = a1 - a0;
    if (ccw) { while (d > 0) d -= Math.PI * 2; if (d < -Math.PI * 2) d = -Math.PI * 2; }
    else { while (d < 0) d += Math.PI * 2; if (d > Math.PI * 2) d = Math.PI * 2; }
    const c = this._p(x, y), sc = gScale(this.G, c[0], c[1]) || this.ppm, rr = r * Math.hypot(this.M[0], this.M[1]);
    const n = clamp(Math.ceil(Math.abs(d) / (Math.PI * 2) * clamp(rr * sc * 0.9, 24, 160)), 3, 200);
    for (let k = 0; k <= n; k++) { const a = a0 + d * k / n; this.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  }
  // the picture polygons of the current path, cut at the horizon
  _screen(asFill) {
    const G = this.G, out = [];
    for (const s of this.sub) {
      if (s.pts.length < 2) continue;
      const closed = asFill || s.closed, behind = s.pts.some(q => gW(G, q[0], q[1]) < G.wmin * 1.05);
      if (!behind) { out.push({ pts: s.pts.map(p => g2s(G, p[0], p[1])), closed }); continue; }
      if (closed) { const P = clipPoly(s.pts, G); if (P) out.push({ pts: P.map(p => g2s(G, p[0], p[1])), closed: true }); }
      else clipLine(s.pts, G).forEach(q => out.push({ pts: q.map(p => g2s(G, p[0], p[1])), closed: false }));
    }
    return out.filter(s => s.pts.length > 1 && s.pts.every(Boolean));
  }
  _trace(S) { const c = this.c; c.beginPath(); for (const s of S) { s.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); if (s.closed) c.closePath(); } }
  _note(S, pad) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const s of S) for (const [x, y] of s.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } if (x1 >= x0) this.R.drawn.push([x0 - pad, y0 - pad, x1 + pad, y1 + pad]); }
  _centre() { let x = 0, y = 0, n = 0; for (const s of this.sub) for (const p of s.pts) { x += p[0]; y += p[1]; n++; } return n ? [x / n, y / n] : null; }
  // a style given in ground units → for the picture
  _style(v) {
    if (!v || typeof v === 'string' || !v.__g) return v;
    if (v.kind === 'lin') {
      const a = g2s(this.G, v.p[0], v.p[1]), b = g2s(this.G, v.p[2], v.p[3]); if (!a || !b) return v.stops.length ? v.stops[v.stops.length - 1][1] : '#000';
      const g = this.c.createLinearGradient(a[0], a[1], b[0], b[1]); v.stops.forEach(([o, c]) => g.addColorStop(o, c)); return g;
    }
    return v.stops.length ? v.stops[0][1] : '#000';
  }
  fill(rule) {
    const S = this._screen(true); if (!S.length) return;
    const st = this._fill;
    if (st && st.__g && st.kind === 'rad') { this._fillRadial(S, st, rule); this._note(S, this.c.shadowBlur || 0); return; }
    if (st && st.__g && st.kind === 'lin' && this.G.real) { this._fillLinear(S, st, rule); this._note(S, (this.c.shadowBlur || 0) + 2); return; }
    this._trace(S); this.c.fillStyle = this._style(st); this.c.fill(rule || 'nonzero'); this._note(S, (this.c.shadowBlur || 0) + 2);
  }
  _fillLinear(S, st, rule) {
    // a gradient across the grass in true perspective: the area is cut (inside the path) into strips across the
    // gradient, each in its own colour, added up in a scratch layer so that neighbouring strips join without a seam
    const c = this.c, G = this.G;
    // 5.0: something narrow along the gradient (an arrow, a ribbon, a trail): one gradient of the canvas along its axis, with
    // its stops where the perspective puts them – looks the same and takes a tenth of the time
    if (this._fillNarrow(S, st, rule)) return;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const s of S) for (const [x, y] of s.pts) { if (x < bx0) bx0 = x; if (y < by0) by0 = y; if (x > bx1) bx1 = x; if (y > by1) by1 = y; }
    bx0 = Math.max(0, Math.floor(bx0) - 2); by0 = Math.max(0, Math.floor(by0) - 2); bx1 = Math.min(this.R.W, Math.ceil(bx1) + 2); by1 = Math.min(this.R.H, Math.ceil(by1) + 2);
    const w = bx1 - bx0, h = by1 - by0; if (w < 1 || h < 1) return;
    const Lc = afxLayer('arLin', this.R.W, this.R.H), lx = Lc.getContext('2d');
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalAlpha = 1; lx.globalCompositeOperation = 'source-over'; lx.shadowColor = 'transparent'; lx.clearRect(bx0, by0, w, h);
    lx.save(); lx.beginPath(); for (const s of S) { s.pts.forEach(([x, y], i) => i ? lx.lineTo(x, y) : lx.moveTo(x, y)); if (s.closed) lx.closePath(); } lx.clip(rule || 'nonzero');
    lx.globalCompositeOperation = 'lighter';
    const ox = st.p[0], oy = st.p[1], dx = st.p[2] - ox, dy = st.p[3] - oy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    let s0 = Infinity, s1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const s of this.sub) for (const [X, Y] of s.pts) { const rx = X - ox, ry = Y - oy, a = rx * ux + ry * uy, b = -rx * uy + ry * ux; if (a < s0) s0 = a; if (a > s1) s1 = a; if (b < n0) n0 = b; if (b > n1) n1 = b; }
    const K = clamp(Math.round((s1 - s0) / len * 32), 6, 96);
    for (let i = 0; i < K; i++) {
      const a = s0 + (s1 - s0) * i / K, b = s0 + (s1 - s0) * (i + 1) / K;
      const q = [[a, n0], [b, n0], [b, n1], [a, n1]].map(([u, v]) => [ox + ux * u - uy * v, oy + uy * u + ux * v]);
      const P = clipPoly(q, G); if (!P) continue;
      const sp = P.map(p => g2s(G, p[0], p[1])); if (!sp.every(Boolean)) continue;
      lx.fillStyle = arGradAt(st.stops, (a + b) / 2 / len);
      lx.beginPath(); sp.forEach(([x, y], j) => j ? lx.lineTo(x, y) : lx.moveTo(x, y)); lx.closePath(); lx.fill();
    }
    lx.restore();
    c.drawImage(Lc, bx0, by0, w, h, bx0, by0, w, h);
  }
  _fillNarrow(S, st, rule) {
    const G = this.G, [ox, oy, x1, y1] = st.p, dx = x1 - ox, dy = y1 - oy, len = Math.hypot(dx, dy); if (!(len > 0)) return false;
    let n0 = Infinity, n1 = -Infinity; for (const s of this.sub) for (const [X, Y] of s.pts) { const b = (-(X - ox) * dy + (Y - oy) * dx) / len; if (b < n0) n0 = b; if (b > n1) n1 = b; } if (n1 - n0 > len * 0.35) return false;
    const A = g2s(G, ox, oy), B = g2s(G, x1, y1); if (!A || !B) return false; const vx = B[0] - A[0], vy = B[1] - A[1], L2 = vx * vx + vy * vy; if (L2 < 9) return false;
    const lg = this.c.createLinearGradient(A[0], A[1], B[0], B[1]), us = [...new Set(st.stops.map(q => q[0]).concat([0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1]))].sort((a, b) => a - b); let last = 0;
    for (const u of us) { const q = g2s(G, ox + dx * u, oy + dy * u); if (!q) return false; last = Math.max(last, clamp(((q[0] - A[0]) * vx + (q[1] - A[1]) * vy) / L2, 0, 1)); lg.addColorStop(last, arGradAt(st.stops, u)); }
    this._trace(S); this.c.fillStyle = lg; this.c.fill(rule || 'nonzero'); return true;
  }
  _fillRadial(S, st, rule) {
    // the path goes through the calibration as usual; the gradient takes the local perspective at its centre
    const cx = st.p[3], cy = st.p[4], j = gJac(this.G, cx, cy); if (!j) return;
    const c = this.c; c.save();
    this._trace(S); c.clip(rule || 'nonzero');
    c.transform(j.a, j.b, j.c, j.d, j.s[0] - j.a * cx - j.c * cy, j.s[1] - j.b * cx - j.d * cy);
    const g = c.createRadialGradient(st.p[0], st.p[1], st.p[2], cx, cy, st.p[5]); st.stops.forEach(([o, col]) => g.addColorStop(o, col));
    c.fillStyle = g; const r = st.p[5] * 1.05; c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    c.restore();
  }
  stroke() {
    const S = this._screen(false); if (!S.length) return;
    const c = this.c, cen = this._centre();
    c.strokeStyle = this._style(this._stroke);
    // a long line in perspective: its width taken where each piece is (dashed lines keep one width)
    const span = (() => { let m = 0; for (const s of this.sub) for (let i = 1; i < s.pts.length; i++) m += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); return m; })();
    if (span < 12 || this._dash.length || !cen) {
      const sc = cen ? (gScale(this.G, cen[0], cen[1]) || this.ppm) : this.ppm;
      c.lineWidth = Math.max(0.6, this._lw * sc); c.setLineDash(this._dash.map(v => v * sc)); c.lineDashOffset = this._doff * sc;
      this._trace(S); c.stroke(); c.setLineDash([]); this._note(S, c.lineWidth + (c.shadowBlur || 0));
      return;
    }
    // a long line is filled as a thin band on the grass: exact width everywhere, one fill (no overlapping pieces)
    const subs = this.sub.map(s => ({ pts: s.closed ? s.pts.concat([s.pts[0], s.pts[1] || s.pts[0]]) : s.pts }));
    const fillSt = this._stroke, M = this.M; this.M = [1, 0, 0, 1, 0, 0];
    this.beginPath();
    for (const s of subs) {
      // keep at least one picture pixel of width where the line is far away
      const P = s.pts; if (P.length < 2) continue;
      const B = gBand(P, this._lw); if (!B) continue;
      const mid = P[Math.floor(P.length / 2)], minW = 0.9 / (gScale(this.G, mid[0], mid[1]) || this.ppm);
      const B2 = this._lw >= minW ? B : gBand(P, minW);
      B2.forEach(([x, y], i) => i ? this.lineTo(x, y) : this.moveTo(x, y)); this.closePath();
    }
    const keepFill = this._fill; this._fill = fillSt; this.fill('nonzero'); this._fill = keepFill; this.M = M;
  }
  clip(rule) { this._trace(this._screen(true)); this.c.clip(rule || 'nonzero'); }
  fillRect(x, y, w, h) { this.beginPath(); this.rect(x, y, w, h); this.fill(); }
  strokeRect(x, y, w, h) { this.beginPath(); this.rect(x, y, w, h); this.stroke(); }
  createLinearGradient(x0, y0, x1, y1) { const a = this._p(x0, y0), b = this._p(x1, y1); return { __g: true, kind: 'lin', p: [a[0], a[1], b[0], b[1]], stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }; }
  createRadialGradient(x0, y0, r0, x1, y1, r1) { const a = this._p(x0, y0), b = this._p(x1, y1), k = Math.hypot(this.M[0], this.M[1]); return { __g: true, kind: 'rad', p: [a[0], a[1], r0 * k, b[0], b[1], r1 * k], stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }; }
  // text: in the local perspective of its position, in ground units (font sizes in metres)
  _textAt(x, y, fn) {
    const p = this._p(x, y), j = gJac(this.G, p[0], p[1]); if (!j) return;
    const c = this.c, M = this.M; c.save();
    // picture = s + J · (M · q − p)
    const a = j.a * M[0] + j.c * M[1], b = j.b * M[0] + j.d * M[1], cc = j.a * M[2] + j.c * M[3], d = j.b * M[2] + j.d * M[3];
    const e = j.a * (M[4] - p[0]) + j.c * (M[5] - p[1]) + j.s[0], f = j.b * (M[4] - p[0]) + j.d * (M[5] - p[1]) + j.s[1];
    c.transform(a, b, cc, d, e, f);
    fn(c); c.restore();
    const r = Math.max(Math.hypot(a, b), Math.hypot(cc, d)) * 8; this.R.drawn.push([j.s[0] - r, j.s[1] - r, j.s[0] + r, j.s[1] + r]);
  }
  fillText(t, x, y) { this._textAt(x, y, c => { c.fillStyle = this._style(this._fill); c.fillText(t, x, y); }); }
  strokeText(t, x, y) { this._textAt(x, y, c => { c.strokeStyle = this._style(this._stroke); c.lineWidth = this._lw; c.strokeText(t, x, y); }); }
  measureText(t) { return this.c.measureText(t); }
}
// a polygon (ground points) cut to the part in front of the camera (Sutherland–Hodgman on w ≥ wmin)
function clipPoly(P, G) {
  const out = [], n = P.length, lim = G.wmin * 1.05, wv = P.map(q => gW(G, q[0], q[1]));
  for (let i = 0; i < n; i++) {
    const A = P[i], B = P[(i + 1) % n], wa = wv[i], wb = wv[(i + 1) % n];
    if (wa >= lim) out.push(A);
    if ((wa >= lim) !== (wb >= lim)) { const k = (lim - wa) / (wb - wa); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
  }
  return out.length >= 3 ? out : null;
}
// a line (ground points) cut to the pieces in front of the camera
function clipLine(P, G) {
  const lim = G.wmin * 1.05, out = []; let cur = [];
  for (let i = 0; i < P.length; i++) {
    const w = gW(G, P[i][0], P[i][1]);
    if (i) {
      const A = P[i - 1], wa = gW(G, A[0], A[1]);
      if ((wa >= lim) !== (w >= lim)) { const k = (lim - wa) / (w - wa), X = [A[0] + (P[i][0] - A[0]) * k, A[1] + (P[i][1] - A[1]) * k]; cur.push(X); if (wa >= lim) { out.push(cur); cur = []; } else cur = [X]; }
    }
    if (w >= lim) cur.push(P[i]);
  }
  if (cur.length > 1) out.push(cur);
  return out.filter(s => s.length > 1);
}

/* ---------------------------------------------------------------- one rendering of the annotations */
function arBegin(W, H, t, frame) {
  const G = annGround(t, W, H);
  const K = afxLayer('arKeyed', W, H), T = afxLayer('arTop', W, H);
  const kx = K.getContext('2d'), tx = T.getContext('2d');
  [kx, tx].forEach(c => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); });
  const R = { W, H, t, G, frame: frame && frameW(frame) ? frame : null, K, T, kx, tx, drawn: [], keyAll: false, focus: null, dims: [] };
  R.g = new GroundCtx(R, kx);
  // 4.0: the light of the graphics – what is bright is painted again into a half-size layer that is blurred and
  // added over the picture (players stay in front of it, as of everything on the grass)
  const gw = Math.max(2, Math.ceil(W / 2)), gh = Math.max(2, Math.ceil(H / 2)), GL = afxLayer('arGlow', gw, gh), gx = GL.getContext('2d');
  gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalAlpha = 1; gx.globalCompositeOperation = 'source-over'; gx.filter = 'none'; gx.clearRect(0, 0, gw, gh);
  R.GL = GL; R.glowUsed = false;
  R.gg = new GroundCtx({ W: gw, H: gh, t, G: Object.assign({}, G, { W: G.W / 2, Hh: G.Hh / 2 }), drawn: [] }, gx);
  return R;
}
// 3.8: a top-down picture of part of the pitch for the 3D view (G maps metres to it). Only what lies on the grass is
// painted into it; callouts, walls, columns and standing letters go to a scrap layer (the 3D view builds those itself)
function arBeginTop(G, canvas, t) {
  const W = canvas.width, H = canvas.height, kx = canvas.getContext('2d');
  const T = afxLayer('arTopScrap', 4, 4), tx = T.getContext('2d');
  [kx, tx].forEach(c => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; });
  kx.clearRect(0, 0, W, H);
  const R = { W, H, t, G, frame: null, K: canvas, T, kx, tx, drawn: [], keyAll: false, focus: null, top: true, dims: [] };
  R.g = new GroundCtx(R, kx);
  return R;
}
// draw(g) paints in ground units onto the keyed layer (or, with opt.focus, the zone that stays in colour);
// bounds (ground units) set the scale for minimum line widths and blurs (g.px = one picture pixel there)
function arGround(R, bounds, draw, opt = {}) {
  const cx = (bounds[0] + bounds[2]) / 2, cy = (bounds[1] + bounds[3]) / 2;
  let g = R.g;
  if (opt.focus && R.top) return g;   // the 3D view has no picture to turn grey
  if (opt.focus) {
    const F = afxLayer('arFocusMask', R.W, R.H), fx = F.getContext('2d');
    if (!R.focus) { fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalAlpha = 1; fx.clearRect(0, 0, R.W, R.H); }
    R.focus = { c: F, strength: Math.max(R.focus ? R.focus.strength : 0, opt.focus) };
    g = new GroundCtx(R, fx);
  }
  const sc = gScale(R.G, cx, cy) || gScale(R.G, bounds[0], bounds[3]) || 20;
  g.ppm = sc; g.px = 1 / sc; g.M = [1, 0, 0, 1, 0, 0]; g.st = []; g.sub = [];
  g.glow = null;
  if (R.gg && !opt.focus && !R.top) { const gg = R.gg; gg.ppm = sc / 2; gg.px = 2 / sc; gg.M = [1, 0, 0, 1, 0, 0]; gg.st = []; gg.sub = []; g.glow = gg; }
  const tp = performance.now();
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  try { draw(g); } finally { g.restore(); }
  if (AR.prof) { AR.prof.paint += performance.now() - tp; AR.prof.n++; }
  return g;
}
// 4.4.3: draw(g) paints in ground units on the plane at eye height (gLift) – on the video into the top layer, over the
// players, as it starts at a player's eyes; in the 3D view into a picture of its own that is laid at eye height there.
// Returns the context it painted with (its G puts that plane into the picture) – on the grass if no plane can be had.
function arEye(R, bounds, draw) {
  let g;
  if (R.top) { if (!R.eye) return null; g = R.eye; R.eyeUsed = true; }
  else { const G = gLift(R.G, bounds); if (!G) return arGround(R, bounds, draw); g = new GroundCtx(Object.assign({}, R, { G }), R.tx); }
  const cx = (bounds[0] + bounds[2]) / 2, cy = (bounds[1] + bounds[3]) / 2, sc = gScale(g.G, cx, cy) || gScale(g.G, bounds[0], bounds[3]) || 20;
  g.ppm = sc; g.px = 1 / sc; g.M = [1, 0, 0, 1, 0, 0]; g.st = []; g.sub = []; g.glow = null;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  try { draw(g); } finally { g.restore(); }
  return g;
}

/* ---------------------------------------------------------------- the people in front */
// rectangles (picture pixels) around the people, from their feet and height
function arRects(R) {
  const asp = R.H / R.W;
  return (typeof annPeople === 'function' ? annPeople(R.t, R.W, R.H) : []).filter(p => p[2] > 0.004)
    .map(([x, y, h]) => [(x - h * 0.36 * asp) * R.W, (y - h * 1.1) * R.H, (x + h * 0.36 * asp) * R.W, (y + h * 0.07) * R.H]);
}
// 5.0: the ball too, where it is known (it is drawn over the graphics as the players are)
function arBallRect(R) {
  const tk = TR.tracks.find(k => k.kind === 'ball'), p = tk && typeof annPos === 'function' ? annPos(tk, R.t) : null; if (!p || !p.m || !R.G.real) return [];
  const r = clamp((gScale(R.G, p.m[0], p.m[1]) || 0) * 0.34, 3, R.W / 40), x = p.x * R.W, y = p.y * R.H; return [[x - r, y - r, x + r, y + r, 1]];
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// how much a pixel looks like grass (0–1), soft at the border so the cut-out edge is smooth
function arGrassy(r, g, b) {
  const p = g / (r > 1 ? r : 1), q = g / (b > 1 ? b : 1);
  if (p <= 1.02 || q <= 0.98 || g <= 23) return 0; if (p >= 1.17 && q >= 1.08 && g >= 48) return 1;   // the two clear cases, nearly all pixels
  return smooth(1.02, 1.17, p) * smooth(0.98, 1.08, q) * smooth(23, 48, g);
}
// 5.0: the white lines of the pitch are not people: with the calibration we know where they run. A mask of them (white on
// clear, half size), kept while the picture and its camera stay the same
const ARL = { key: '', c: null };
function arLineMask(R) {
  const G = R.G; if (!G.real || R.top || typeof pitchSegments !== 'function') return null;
  const w = Math.max(2, Math.ceil(R.W / 2)), h = Math.max(2, Math.ceil(R.H / 2)), key = w + 'x' + h + ':' + G.Hi.map(v => v.toPrecision(6)).join();
  if (ARL.key === key) return ARL.c;
  const c = afxLayer('arLines', w, h, true), x = c.getContext('2d', { willReadFrequently: true }), { L, W } = pitchDims();
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineCap = 'round';
  pitchSegments(L, W).forEach(([a, b]) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = d < 3 ? 1 : 8; let p0 = g2s(G, a[0], a[1]);
    for (let i = 1; i <= n; i++) {
      const X = a[0] + (b[0] - a[0]) * i / n, Y = a[1] + (b[1] - a[1]) * i / n, p1 = g2s(G, X, Y);
      if (p0 && p1 && Math.max(p0[0], p1[0]) > -50 && Math.min(p0[0], p1[0]) < R.W + 50) { x.lineWidth = clamp(gScale(G, X, Y) * 0.4 / 2, 2, 40); x.beginPath(); x.moveTo(p0[0] / 2, p0[1] / 2); x.lineTo(p1[0] / 2, p1[1] / 2); x.stroke(); }
      p0 = p1;
    }
  });
  ARL.key = key; ARL.c = c; return c;
}
// 5.0: people nobody follows – the referee, a player the detection missed, a video without any tracking: what is not
// grass on the pitch and as big as a person at that place (the calibration says how big that is). Looked for at a
// quarter of the size, only where something is painted; have: the rectangles that are cut anyway
function arBlobs(R, have) {
  const G = R.G; if (!G.real || R.top) return [];
  const w = 480, q = R.W / w, h = Math.max(2, Math.round(R.H / q)); let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const d of R.drawn) { x0 = Math.min(x0, d[0] / q); y0 = Math.min(y0, d[1] / q); x1 = Math.max(x1, d[2] / q); y1 = Math.max(y1, d[3] / q); }
  x0 = Math.max(0, Math.floor(x0) - 3); y0 = Math.max(0, Math.floor(y0) - 14); x1 = Math.min(w, Math.ceil(x1) + 3); y1 = Math.min(h, Math.ceil(y1) + 3); const W = x1 - x0, H = y1 - y0; if (W < 6 || H < 6) return [];
  const c = afxLayer('arBlob', w, h, true), cx = c.getContext('2d', { willReadFrequently: true }); cx.globalCompositeOperation = 'copy'; cx.drawImage(R.frame, 0, 0, w, h); cx.globalCompositeOperation = 'source-over';
  const lines = arLineMask(R), lk = lines ? lines.width / w : 0, d = cx.getImageData(x0, y0, W, H).data, M = new Uint8Array(W * H), ld = lines ? lines.getContext('2d', { willReadFrequently: true }).getImageData(Math.floor(x0 * lk), Math.floor(y0 * lk), Math.ceil(W * lk) + 1, Math.ceil(H * lk) + 1) : null;
  // the grass of every cell of 16 × 16; then for every pixel – 1: not grass · 3: much darker than the grass around it
  // (black clothes take its green on – or it is a shadow)
  const cell = 16, gw = Math.ceil(W / cell), gh = Math.ceil(H / cell), S = new Float32Array(gw * gh * 4), cellOf = i => { const x = i % W; return (((i - x) / W / cell | 0) * gw + (x / cell | 0)) * 4; };
  for (let i = 0, j = 0; i < M.length; i++, j += 4) { const gs = arGrassy(d[j], d[j + 1], d[j + 2]); if (gs < 0.4) M[i] = 1; else if (gs > 0.9) { const k = cellOf(i); S[k] += d[j]; S[k + 1] += d[j + 1]; S[k + 2] += d[j + 2]; S[k + 3]++; } }
  for (let k = 0; k < S.length; k += 4) { const n = S[k + 3]; if (n < 50) { S[k + 3] = 0; continue; } const r = S[k] / n, b = S[k + 2] / n, y = 0.299 * r + 0.587 * S[k + 1] / n + 0.114 * b; S[k] = r - y; S[k + 1] = y; S[k + 2] = b - y; }
  for (let i = 0, j = 0; i < M.length; i++, j += 4) {
    if (M[i]) continue; const k = cellOf(i), y = S[k + 1]; if (!S[k + 3]) continue; const v = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    if (v < y * 0.62) M[i] = 3; else if (Math.abs(v - y) + 0.5 * Math.hypot(d[j] - v - S[k], d[j + 2] - v - S[k + 2]) > Math.max(55, y) * 0.3) M[i] = 1;
  }
  if (ld) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (M[i] && ld.data[(Math.min(ld.height - 1, Math.round(y * lk)) * ld.width + Math.min(ld.width - 1, Math.round(x * lk))) * 4 + 3] > 40 && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 60) M[i] = 0; }
  for (const r of have) { const a = Math.max(0, Math.floor(r[0] / q) - x0), b = Math.min(W, Math.ceil(r[2] / q) - x0), e = Math.min(H, Math.ceil(r[3] / q) - y0); for (let y = Math.max(0, Math.floor(r[1] / q) - y0); y < e; y++) if (b > a) M.fill(0, y * W + a, y * W + b); }
  const out = [], st = [], { L, W: PW } = pitchDims();
  for (let i = 0; i < M.length; i++) {
    if (M[i] !== 1) continue;
    // the light parts first; when they are too small for a person, with the dark ones that hang on to them
    for (const dark of [false, true]) {
      let n = 0, a = W, b = 0, e = H, f = 0; const to = dark ? 4 : 2; st.push(i); M[i] = to;
      while (st.length) {
        const k = st.pop(), x = k % W, y = (k - x) / W; n++; if (x < a) a = x; if (x > b) b = x; if (y < e) e = y; if (y > f) f = y;
        for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { const m = v * W + u, c = M[m]; if (c === 1 || (dark && (c === 2 || c === 3))) { M[m] = to; st.push(m); } }
      }
      const bw = b - a + 1, bh = f - e + 1; if (n < 2) continue;
      const at = s2g(G, (x0 + (a + b + 1) / 2) * q, (y0 + f + 1) * q); if (!at || at[0] < -1.5 || at[0] > L + 1.5 || at[1] < -1.5 || at[1] > PW + 1.5) break;
      const tall = gScale(G, at[0], at[1]) * 1.8 / q; if (bh > tall * 1.7 || bw > tall * 1.7) break; if (bh < 2 || bh < tall * (dark ? 0.3 : 0.6) || bw < tall * 0.12 || n < bw * bh * 0.16) continue;
      // often only a shirt is found: the rectangle goes on to his head and his feet (what is grass in it stays painted)
      const m = Math.max(1.5, tall * 0.22), up = Math.max(m, bh < tall * 0.75 ? tall * 0.4 : 0), dn = Math.max(m, bh < tall * 0.75 ? tall * 0.75 : 0), r = [(x0 + a - m) * q, (y0 + e - up) * q, (x0 + b + 1 + m) * q, (y0 + f + 1 + dn) * q, 1];
      if (!out.some(o => r[0] > o[0] - 9 && r[2] < o[2] + 9 && r[1] > o[1] - 9 && r[3] < o[3] + 9)) out.push(r); break;
    }
    if (out.length > 40) break;
  }
  return out;
}
// 5.0: how much of a person each pixel is (0–1). d: the pixels of a piece of the picture around him (w × h) · mid, feet:
// where he stands in it · c0, c1: how far from there his dark clothes may reach (full … none).
// The grass around him is the measure: the colour of a shirt runs into the grass beside it (a video keeps its colours only
// at half the size), so a pixel as bright as the grass with a little of the shirt's colour is grass. And black kits, dark
// hair and socks take on the green of the grass: what is much darker than the grass beside him, in the middle, is him –
// row by row, against the darker side, as a shadow may lie there
function arPerson(d, w, h, mid, feet, bh, c0, c1) {
  const out = new Float32Array(w * h), lum = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let gy = 0, gr = 0, gb = 0, gn = 0, all = 0; for (let i = 0; i < d.length; i += 12) { all++; if (arGrassy(d[i], d[i + 1], d[i + 2]) > 0.9) { gn++; gr += d[i]; gy += d[i + 1]; gb += d[i + 2]; } }
  const ref = gn > all * 0.1 && gn > 12; if (ref) { gr /= gn; gb /= gn; gy = 0.299 * gr + 0.587 * gy / gn + 0.114 * gb; gr -= gy; gb -= gy; }
  const gk = Math.max(55, gy), T0 = gk * 0.14, T1 = gk * 0.6, xa = Math.max(2, Math.round(w * 0.2)); let last = gy;
  for (let y = 0; y < h; y++) {
    let dk = 0;
    if (ref && y < feet + bh * 0.03) {
      let a = 0, an = 0, b = 0, bn = 0;
      for (let x = 0; x < xa; x++) { let i = (y * w + x) * 4; if (arGrassy(d[i], d[i + 1], d[i + 2]) > 0.8) { a += lum(i); an++; } i = (y * w + w - 1 - x) * 4; if (arGrassy(d[i], d[i + 1], d[i + 2]) > 0.8) { b += lum(i); bn++; } }
      const A = an > 1 ? a / an : 0, B = bn > 1 ? b / bn : 0; last = A && B ? Math.min(A, B) : A || B || last; dk = last * (1 - smooth(feet - bh * 0.03, feet + bh * 0.03, y + 0.5));
    }
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; let k = 1 - smooth(0.25, 0.75, arGrassy(d[i], d[i + 1], d[i + 2]));
      if (ref) {
        const v = lum(i); if (k > 0.01) k *= smooth(T0, T1, Math.abs(v - gy) + 0.5 * Math.hypot(d[i] - v - gr, d[i + 2] - v - gb));
        if (v < dk * 0.74) k = Math.max(k, smooth(0.74, 0.58, v / dk) * (1 - smooth(c0, c1, Math.abs(x + 0.5 - mid))));
      }
      out[y * w + x] = k;
    }
  }
  return out;
}
// cut the people out of the keyed layer, with a soft edge – only where something is drawn under them
function arKey(R) {
  if (!R.frame || !annKeyOn() || !R.drawn.length) return 0;
  const all = arRects(R), near = r => R.keyAll || R.drawn.some(d => d[0] < r[2] && d[2] > r[0] && d[1] < r[3] && d[3] > r[1]);
  const rects = all.concat(arBallRect(R), arBlobs(R, all)).filter(near);
  if (!rects.length) return 0;
  const fw = frameW(R.frame), fh = frameH(R.frame), sx = fw / R.W, sy = fh / R.H, lines = arLineMask(R);
  let n = 0;
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(R.W, Math.ceil(r[2])), y1 = Math.min(R.H, Math.ceil(r[3]));
    const w = x1 - x0, h = y1 - y0; if (w < 3 || h < 3) continue;
    const c = afxLayer('arKeyPiece', w, h, true), cx = c.getContext('2d', { willReadFrequently: true });
    cx.globalCompositeOperation = 'copy'; cx.drawImage(R.frame, x0 * sx, y0 * sy, w * sx, h * sy, 0, 0, w, h); cx.globalCompositeOperation = 'source-over';
    const id = cx.getImageData(0, 0, w, h), d = id.data, free = r[4] === 1;
    // the person's area: full in the middle, fading out at the sides and the top (a box is never exact)
    const fx = (r[2] - r[0]) * 0.18, fy = (r[3] - r[1]) * 0.05, wxs = new Float32Array(w);
    for (let x = 0; x < w; x++) { const X = x0 + x + 0.5; wxs[x] = smooth(r[0] - fx, r[0] + fx * 0.35, X) * (1 - smooth(r[2] - fx * 0.35, r[2] + fx, X)); }
    // a line of the pitch beside or in front of his feet (where he himself stands, in the middle, everything white stays his)
    const lw = Math.ceil(w / 2) + 1, lh = Math.ceil(h / 2) + 1, ld = lines ? lines.getContext('2d', { willReadFrequently: true }).getImageData(Math.floor(x0 / 2), Math.floor(y0 / 2), lw, lh).data : null;
    const bh = (r[3] - r[1]) / 1.17, feet = r[1] + bh * 1.1, midX = (r[0] + r[2]) / 2, own = Math.max(3, bh * 0.13), K = arPerson(d, w, h, midX - x0, feet - y0, bh, bh * (free ? 0.24 : 0.17), bh * (free ? 0.36 : 0.27));
    for (let y = 0; y < h; y++) {
      const Y = y0 + y + 0.5, wy = smooth(r[1] - fy, r[1] + fy, Y) * (1 - smooth(r[3] - fy, r[3] + fy * 0.6, Y));
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4; let cut = wxs[x] * wy * K[y * w + x];
        if (ld && cut > 0.02 && (free || Y > feet - bh * 0.02 || Math.abs(x0 + x + 0.5 - midX) > own)) {
          const la = ld[((y >> 1) * lw + (x >> 1)) * 4 + 3];
          if (la > 20) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); cut *= 1 - la / 255 * smooth(90, 130, mn) * (1 - smooth(0.42, 0.6, (mx - mn) / Math.max(1, mx))); }
        }
        d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = Math.round(cut * 255);
      }
    }
    cx.putImageData(id, 0, 0);
    // a touch of softness on the edge of the cut-out (the video's edges are soft too)
    const m = afxLayer('arKeyMask', w + 2, h + 2), mx = m.getContext('2d'); mx.clearRect(0, 0, w + 2, h + 2);
    mx.filter = 'blur(0.6px)'; mx.drawImage(c, 1, 1); mx.filter = 'none';
    R.kx.save(); R.kx.setTransform(1, 0, 0, 1, 0, 0); R.kx.globalAlpha = 1; R.kx.globalCompositeOperation = 'destination-out'; R.kx.drawImage(m, x0 - 1, y0 - 1); R.kx.restore();
    n++;
  }
  return n;
}

/* ---------------------------------------------------------------- composing it all into the picture */
function arFinish(R, ctx) {
  const tc = performance.now();
  // a zone that stays in colour: the rest of the picture in grey
  if (R.focus && R.frame) {
    const F = afxLayer('arFocus', R.W, R.H), fx = F.getContext('2d');
    fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, R.W, R.H); fx.globalCompositeOperation = 'source-over';
    fx.globalAlpha = R.focus.strength; fx.filter = 'grayscale(1) brightness(0.9) contrast(0.95)'; fx.drawImage(R.frame, 0, 0, R.W, R.H); fx.filter = 'none'; fx.globalAlpha = 1;
    fx.globalCompositeOperation = 'destination-out'; fx.drawImage(R.focus.c, 0, 0); fx.globalCompositeOperation = 'source-over';
    ctx.drawImage(F, 0, 0);
  }
  // 4.0: a spotlight darkens the rest of the picture (soft, oval round the player)
  if (R.dims.length && !R.top) {
    const D = afxLayer('arDim', R.W, R.H), dx = D.getContext('2d'), a = Math.max(...R.dims.map(d => d.a));
    dx.setTransform(1, 0, 0, 1, 0, 0); dx.globalCompositeOperation = 'source-over'; dx.globalAlpha = 1; dx.clearRect(0, 0, R.W, R.H);
    dx.fillStyle = `rgba(4,8,14,${(0.4 * a).toFixed(3)})`; dx.fillRect(0, 0, R.W, R.H);
    dx.globalCompositeOperation = 'destination-out';
    R.dims.forEach(d => { dx.save(); dx.translate(d.x, d.y); dx.scale(1, d.ry / d.rx); const rg = dx.createRadialGradient(0, 0, d.rx * 0.12, 0, 0, d.rx); rg.addColorStop(0, `rgba(0,0,0,${d.a})`); rg.addColorStop(0.5, `rgba(0,0,0,${(d.a * 0.6).toFixed(3)})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); dx.fillStyle = rg; dx.beginPath(); dx.arc(0, 0, d.rx, 0, Math.PI * 2); dx.fill(); dx.restore(); });
    dx.globalCompositeOperation = 'source-over';
    ctx.drawImage(D, 0, 0);
  }
  if (R.glowUsed && R.GL) {
    // 5.0: blurred at a quarter of the picture's size – it is soft anyway, and on a PC without a graphics card this took
    // longer than everything else in the picture
    const bw = Math.max(2, R.GL.width >> 1), bh = Math.max(2, R.GL.height >> 1), Q = afxLayer('arGlowQ', bw, bh), qx = Q.getContext('2d'), B = afxLayer('arGlowB', bw, bh), bx = B.getContext('2d'), r = Math.max(1, R.W / 600);
    for (const c of [qx, bx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.filter = 'none'; c.clearRect(0, 0, bw, bh); }
    qx.imageSmoothingQuality = 'high'; qx.drawImage(R.GL, 0, 0, bw, bh);
    bx.filter = `blur(${r.toFixed(1)}px)`; bx.globalAlpha = 0.7; bx.drawImage(Q, 0, 0); bx.filter = `blur(${(r * 3).toFixed(1)}px)`; bx.globalAlpha = 0.5; bx.drawImage(Q, 0, 0); bx.filter = 'none'; bx.globalAlpha = 1;
    R.kx.save(); R.kx.setTransform(1, 0, 0, 1, 0, 0); R.kx.globalAlpha = 1; R.kx.globalCompositeOperation = 'lighter'; R.kx.imageSmoothingEnabled = true; R.kx.imageSmoothingQuality = 'high'; R.kx.drawImage(B, 0, 0, R.W, R.H); R.kx.restore();
  }
  try { arKey(R); } catch (e) { /* without keying */ }
  ctx.drawImage(R.K, 0, 0);
  ctx.drawImage(R.T, 0, 0);
  if (AR.prof) AR.prof.compose += performance.now() - tc;
}

/* ---------------------------------------------------------------- drawing helpers in ground units */
const AR_FONT_NUM = '"TQ Michroma", "Segoe UI", Arial, sans-serif';
const AR_FONT = '"TQ Barlow", "Segoe UI", Arial, sans-serif';
const AR_FONT_COND = '"TQ Barlow Condensed", "Arial Narrow", "Segoe UI", sans-serif';
// letters painted on the grass (distances, numbers): bold, normal width – they stay readable when the grass is seen flat
const AR_FONT_PAINT = AR_FONT;
const shade = (hex, k) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const v = m ? parseInt(m[1], 16) : 0xffd23b; const f = c => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255); return '#' + [v >> 16 & 255, v >> 8 & 255, v & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join(''); };
const luma = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const v = m ? parseInt(m[1], 16) : 0; return ((v >> 16 & 255) * 0.299 + (v >> 8 & 255) * 0.587 + (v & 255) * 0.114) / 255; };
// a band along a polyline (ground points), width w, as a closed outline; taper = length over which the start narrows
function gBand(pts, w, taper = 0, minK = 0.12) {
  const n = pts.length; if (n < 2) return null;
  const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const hw = w / 2 * (taper > 0 ? clamp(minK + (1 - minK) * L[i] / taper, minK, 1) : 1);
    left.push([pts[i][0] - dy * hw, pts[i][1] + dx * hw]); right.push([pts[i][0] + dy * hw, pts[i][1] - dx * hw]);
  }
  return left.concat(right.reverse());
}
const gPath = (g, P, close = true) => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (close) g.closePath(); };
const lite = (col, k = 0.62) => shade(col, k);
// the ground direction towards the camera at a point (a plate's side face shows on that side)
function gToward(G, X, Y) { const f = gFrame(G, X, Y); return f ? [-f.up[0], -f.up[1]] : [0, 1]; }
// 4.1: the broadcast plate – everything lying on the grass is a thin glossy plate (after RT's Tactic): a soft contact
// shadow, a darker side face on the camera's side (its thickness), the coloured top, a light sheen on its far part,
// a crisp dark outline. polys: closed outlines (ground points; holes as extra outlines with rule 'evenodd');
// fill: colour or gradient of the top; o.th: thickness (m); o.sheen: outlines of the light part; o.dark: side colour
function gSlab(g, polys, col, o = {}) {
  if (!polys.length || polys.some(P => !P || P.length < 3)) return;
  const tw = o.toward || [0, 1], th = o.th != null ? o.th : 0.1, rule = o.rule || 'nonzero', a = o.alpha != null ? o.alpha : 0.97;
  const trace = (list, dx = 0, dy = 0) => { g.beginPath(); list.forEach(P => { P.forEach(([x, y], i) => i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)); g.closePath(); }); };
  if (o.shadow !== false) {
    g.save(); g.shadowColor = `rgba(0,0,0,${o.shadowA || 0.6})`; g.shadowBlur = clamp((o.blur || 0.32) / g.px, 1.2, 22); g.shadowOffsetY = clamp(0.08 / g.px, 0.4, 4);
    trace(polys); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fill(rule); g.restore();
  }
  if (th > 0) { trace(polys, tw[0] * th, tw[1] * th); g.fillStyle = o.side || hexA(o.dark || shade(col, -0.52), Math.min(1, a + 0.02)); g.fill(rule); }
  trace(polys); g.fillStyle = o.fill || hexA(col, a); g.fill(rule);
  if (o.sheen && o.sheen.length) { trace(o.sheen); g.fillStyle = o.sheenFill || hexA(lite(col, 0.6), o.sheenA != null ? o.sheenA : 0.5); g.fill(o.sheenRule || 'nonzero'); }
  if (o.edge !== false) { trace(polys); g.lineWidth = Math.max(g.px * 0.85, o.edgeW || 0.035); g.strokeStyle = o.edgeCol || 'rgba(0,0,0,0.5)'; g.stroke(); }
}
// a polyline moved sideways (ground units, + = left of its direction)
function gShift(pts, d) {
  return pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * d, q[1] + (b[0] - a[0]) / l * d]; });
}
// which side of a polyline is away from the camera (+1 left, −1 right)
function gFarSide(G, pts) { const m = pts[Math.floor(pts.length / 2)], i = Math.max(1, Math.floor(pts.length / 2)), a = pts[i - 1], b = pts[i] || a, tw = gToward(G, m[0], m[1]), nx = -(b[1] - a[1]), ny = b[0] - a[0]; return nx * tw[0] + ny * tw[1] > 0 ? -1 : 1; }
function apGlowDraw(g, fn) { const gg = g && g.glow; if (!gg) return; gg.c.save(); gg.c.globalAlpha = g.c.globalAlpha; try { fn(gg); } finally { gg.c.restore(); } g.R.glowUsed = true; }
function gRibbon(g, pts, w, col, o = {}) {
  const P = gBand(pts, w, o.taper || 0); if (!P) return;
  if (o.flat) {
    if (o.shadow !== false) { g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = clamp(w * 0.6 / g.px, 1, 24); gPath(g, P); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); g.restore(); }
    if (o.slab && o.toward) { const [tx, ty] = o.toward, d = w * 0.2; gPath(g, P.map(([x, y]) => [x + tx * d, y + ty * d])); g.fillStyle = shade(col, -0.45); g.fill(); }
    gPath(g, P); g.fillStyle = col; g.fill();
    if (o.edge !== false) { g.lineWidth = Math.max(g.px * 1.1, w * 0.06); g.strokeStyle = o.edgeCol || 'rgba(0,0,0,0.5)'; g.stroke(); }
    return;
  }
  const tp = o.taper || 0, grad = o.grad;      // grad: [from, to] ground points – fainter at `from`
  const style = (a0, a1, c) => { if (!grad) return hexA(c, a1); const lg = g.createLinearGradient(grad[0][0], grad[0][1], grad[1][0], grad[1][1]); lg.addColorStop(0, hexA(c, a0)); lg.addColorStop(1, hexA(c, a1)); return lg; };
  if (!o.light) {
    // 4.1: a plate – thickness grows with the width, the sheen lies along its far half
    const side = gFarSide(g.G, pts), far = gShift(pts, side * w * 0.2), al = o.alpha != null ? o.alpha : 0.97;
    const mid = pts[Math.floor(pts.length / 2)], tw = o.toward || gToward(g.G, mid[0], mid[1]);
    gSlab(g, [P], col, { toward: tw, th: o.th != null ? o.th : clamp(w * 0.2, 0.04, 0.16), fill: style(0.15, al, col), side: style(0.15, Math.min(1, al + 0.02), shade(col, -0.52)), shadow: o.shadow, blur: w * 0.55, edge: o.edge, edgeCol: o.edgeCol,
      sheen: w / g.px > 4 ? [gBand(far, w * 0.3, tp), gBand(gShift(pts, side * w * 0.44), w * 0.07, tp)].filter(Boolean) : null, sheenFill: style(0.05, 0.55, lite(col, 0.62)) });
    if (o.glow) apGlowDraw(g, gg => { gPath(gg, P); gg.fillStyle = style(0.1, 0.6, col); gg.fill(); });
    return;
  }
  if (o.shadow !== false) { gPath(g, gBand(pts, w * 1.75, tp)); g.fillStyle = style(0.02, 0.2, '#000000'); g.fill(); }
  gPath(g, gBand(pts, w * 2.5, tp)); g.fillStyle = style(0.02, o.halo != null ? o.halo : 0.15, col); g.fill();
  gPath(g, P); g.fillStyle = style(0.18, o.alpha != null ? o.alpha : 0.96, col); g.fill();
  if (w / g.px > 3) { gPath(g, gBand(pts, w * 0.3, tp)); g.fillStyle = style(0.05, 0.9, lite(col)); g.fill(); }
  if (o.glow !== false) apGlowDraw(g, gg => { gPath(gg, P); gg.fillStyle = style(0.1, 0.85, col); gg.fill(); });
}
// 5.0: letters on the grass are set taller (or wider) as far as the camera squashes them – like the lettering on a road –
// so they read as letters; their area stays the same. r, u: the direction of the writing and its "up" → [width, height]
function gTextFit(G, X, Y, r, u) {
  const j = G.real ? gJac(G, X, Y) : null; if (!j) return [1, 1];
  const len = v => Math.hypot(j.a * v[0] + j.c * v[1], j.b * v[0] + j.d * v[1]), q = len(u) / (len(r) || 1), k = clamp(Math.sqrt(clamp(q, 0.66, 1.05) / (q || 1)), 0.75, 1.5);
  return [1 / k, k];
}
// text painted on the grass, upright for the camera (or along `dir`), centred at X, Y; size = letter height (ground units)
function gText(g, G, X, Y, text, size, col, o = {}) {
  const f = gFrame(G, X, Y); if (!f) return null;
  // far away from a low camera, letters lying on the grass would be squashed flat: they stand up there instead
  if (!o.flat && G.real && f.py / f.px < 0.2) {
    const c = g.c, px = clamp(size * f.px * 0.8, 10, 120);
    c.save(); c.globalAlpha = g.globalAlpha;
    c.font = `${o.weight || 700} ${px}px ${o.font || AR_FONT_PAINT}`; c.textAlign = 'center';
    c.textBaseline = o.stand === 'bottom' ? 'alphabetic' : o.stand === 'top' ? 'top' : 'middle';
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = px * 0.12; c.shadowOffsetX = px * 0.03; c.shadowOffsetY = px * 0.06;
    if (o.bold) { c.lineWidth = px * o.bold; c.strokeStyle = col; c.lineJoin = 'round'; c.strokeText(text, f.s[0], f.s[1]); c.shadowColor = 'transparent'; }
    c.fillStyle = col; c.fillText(text, f.s[0], f.s[1]);
    const tw = c.measureText(text).width; c.restore();
    g.R.drawn.push([f.s[0] - tw / 2 - 4, f.s[1] - px * 1.2, f.s[0] + tw / 2 + 4, f.s[1] + px * 1.2]);
    return { h: size, standing: true };
  }
  let rx, ry;
  if (o.dir) { [rx, ry] = o.dir; const l = Math.hypot(rx, ry) || 1; rx /= l; ry /= l; if (rx * f.right[0] + ry * f.right[1] < 0) { rx = -rx; ry = -ry; } }
  else [rx, ry] = f.right;
  // "up" on the grass: away from the camera, at a right angle to the writing
  let ux = -ry, uy = rx; if (ux * f.up[0] + uy * f.up[1] < 0) { ux = -ux; uy = -uy; }
  // fonts are set 100× larger in a space scaled down 100× (a 1.7 px font would be drawn poorly)
  const k = 0.01, fsz = size / k, [fw, fh] = o.flat ? [1, 1] : gTextFit(G, X, Y, [rx, ry], [ux, uy]);
  g.save();
  g.transform(rx * k * fw, ry * k * fw, -ux * k * fh, -uy * k * fh, X, Y);
  g.font = `${o.weight || 700} ${fsz}px ${o.font || AR_FONT_PAINT}`;
  g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
  if (o.shadow !== false) { g.save(); g.fillStyle = o.shadowCol || 'rgba(0,0,0,0.5)'; g.translate(fsz * 0.06, fsz * 0.07); g.fillText(text, 0, 0); g.restore(); }
  if (o.outline) { g.lineWidth = fsz * 0.09; g.strokeStyle = o.outline; g.strokeText(text, 0, 0); }
  if (o.bold) { g.lineWidth = fsz * o.bold; g.strokeStyle = col; g.lineJoin = 'round'; g.strokeText(text, 0, 0); }
  g.fillStyle = col; g.fillText(text, 0, 0);
  g.restore();
  return { h: size * fh, rx, ry, ux, uy };
}
// 5.0: numbers on the grass keep off each other and off the boxes with text: of the places offered (ground points) the first
// free one in the picture is taken, none free: the number is left out (o.must: then it stands at the first). A number stays
// where it was in the picture before as long as that place is free, so it does not hop about while the players move
const SAY = new Map(), SAY_W = new Map();
// the width of a text at size 1 (kept: a number is measured at every place it is tried)
function gTextWidth(c, text, o) {
  const font = `${o.weight || 700} 100px ${o.font || AR_FONT_PAINT}`, key = font + '|' + text; let w = SAY_W.get(key); if (w != null) return w;
  c.save(); c.font = font; w = c.measureText(text).width / 100; c.restore();
  if (!document.fonts || document.fonts.status === 'loaded') { if (SAY_W.size > 3000) SAY_W.clear(); SAY_W.set(key, w); }
  return w;
}
function gTextQuad(g, G, X, Y, text, size, o) {
  const f = gFrame(G, X, Y); if (!f) return null; const tw = gTextWidth(g.c, text, o);
  if (!o.flat && G.real && f.py / f.px < 0.2) { const px = clamp(size * f.px * 0.8, 10, 120), w = tw * px / 2, h = px * 0.5, [x, y] = f.s; return [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]]; }
  let r = f.right; if (o.dir) { const l = Math.hypot(o.dir[0], o.dir[1]) || 1; r = [o.dir[0] / l, o.dir[1] / l]; if (r[0] * f.right[0] + r[1] * f.right[1] < 0) r = [-r[0], -r[1]]; }
  let u = [-r[1], r[0]]; if (u[0] * f.up[0] + u[1] * f.up[1] < 0) u = [-u[0], -u[1]];
  const [fw, fh] = o.flat ? [1, 1] : gTextFit(G, X, Y, r, u), w = tw * size * fw / 2, h = size * fh * 0.42, q = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => g2s(G, X + r[0] * a + u[0] * b, Y + r[1] * a + u[1] * b));
  return q.every(Boolean) ? q : null;
}
function quadHit(A, B) {   // two convex outlines: no line fits between them
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0], lim = Q => { let lo = Infinity, hi = -Infinity; for (const p of Q) { const v = p[0] * nx + p[1] * ny; if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }, [a0, a1] = lim(A), [b0, b1] = lim(B);
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
function gSay(g, G, key, spots, text, size, col, o = {}) {
  const R = g.R, said = R.said || (R.said = []), was = SAY.get(key), near = was && Math.abs(was.t - R.t) < 0.3 && was.i < spots.length, order = spots.map((_, i) => i); if (near) { order.splice(was.i, 1); order.unshift(was.i); }
  for (const i of order) {
    const q = gTextQuad(g, G, spots[i][0], spots[i][1], text, size, o); if (!q) continue;
    const x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2, z = near && was.i === i ? 0.9 : 1.14, Q = q.map(p => [x + (p[0] - x) * z, y + (p[1] - y) * z]); if (!R.top && (x < 0 || y < 0 || x > R.W || y > R.H)) continue;
    if (said.some(b => quadHit(Q, b)) || (R.pills || []).some(b => quadHit(Q, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]))) continue;
    said.push(q); if (SAY.size > 600) SAY.clear(); SAY.set(key, { i, t: R.t }); return gText(g, G, spots[i][0], spots[i][1], text, size, col, o);
  }
  SAY.delete(key); return o.must && spots.length ? gText(g, G, spots[0][0], spots[0][1], text, size, col, o) : null;
}
// places for a number along a line A–B, `off` beside it: on the camera's side first, from the middle outwards
function gBeside(A, B, off, tw, at = [0.5, 0.39, 0.61, 0.29, 0.71]) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let nx = -(B[1] - A[1]) / l, ny = (B[0] - A[0]) / l; if (nx * tw[0] + ny * tw[1] < 0) { nx = -nx; ny = -ny; }
  const pt = (k, s) => [A[0] + (B[0] - A[0]) * k + nx * off * s, A[1] + (B[1] - A[1]) * k + ny * off * s]; return at.map(k => pt(k, 1)).concat(at.map(k => pt(k, -1.15)));
}
// an arrow head on the grass: long and sharp with a notch, bright inside, glowing (o.flat: the 3.6 look)
function gHead(g, tip, dir, len, width, col, o = {}) {
  const [dx, dy] = dir, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  const P = [[tip[0], tip[1]], [tip[0] - ux * len + nx * width / 2, tip[1] - uy * len + ny * width / 2], [tip[0] - ux * len * 0.78, tip[1] - uy * len * 0.78], [tip[0] - ux * len - nx * width / 2, tip[1] - uy * len - ny * width / 2]];
  if (o.flat) {
    if (o.shadow !== false) { g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = clamp(width * 0.3 / g.px, 1, 24); gPath(g, P); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); g.restore(); }
    gPath(g, P); g.fillStyle = col; g.fill(); g.lineWidth = Math.max(g.px * 1.1, width * 0.035); g.strokeStyle = o.edgeCol || 'rgba(0,0,0,0.5)'; g.stroke();
    return;
  }
  const cx = (P[0][0] + P[1][0] + P[3][0]) / 3, cy = (P[0][1] + P[1][1] + P[3][1]) / 3, sc = (k) => P.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
  if (!o.light) {
    const tw = gToward(g.G, cx, cy), th = clamp(width * 0.07, 0.05, 0.15);
    gSlab(g, [P], col, { toward: tw, th, shadow: o.shadow, blur: width * 0.25, sheen: [sc(0.45).map(([x, y]) => [x - tw[0] * width * 0.08, y - tw[1] * width * 0.08])], sheenA: 0.42 });
    return;
  }
  if (o.shadow !== false) { gPath(g, sc(1.22)); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fill(); }
  gPath(g, P); g.fillStyle = col; g.fill();
  const I = sc(0.5); gPath(g, I); g.fillStyle = hexA(lite(col), 0.9); g.fill();
  apGlowDraw(g, gg => { gPath(gg, sc(1.1)); gg.fillStyle = col; gg.fill(); });
}
// 4.1: the outline of a whole arrow – the shaft along body (narrowing towards the tail over `taper`), the head on
// its end (headW wide, headL long, the barbs swept back a little)
function gArrowOutline(body, w, headL, headW, taper = 0, minK = 0.5) {
  const B = gBand(body, w, taper, minK); if (!B) return null;
  const n = body.length, e = body[n - 1], p = body[n - 2];
  let ux = e[0] - p[0], uy = e[1] - p[1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
  const nx = -uy, ny = ux, back = headL * 0.12;
  const head = [[e[0] - ux * back + nx * headW / 2, e[1] - uy * back + ny * headW / 2], [e[0] + ux * headL, e[1] + uy * headL], [e[0] - ux * back - nx * headW / 2, e[1] - uy * back - ny * headW / 2]];
  return B.slice(0, n).concat(head, B.slice(n));
}
// picture-space polygon of ground points (for clicking)
const gHit = (G, pts) => { const P = pts.map(q => g2s(G, q[0], q[1])); return P.every(Boolean) ? P : null; };
// bounds of ground points, grown by r
const gBounds = (pts, r = 0) => [Math.min(...pts.map(p => p[0])) - r, Math.min(...pts.map(p => p[1])) - r, Math.max(...pts.map(p => p[0])) + r, Math.max(...pts.map(p => p[1])) + r];
