// TACTIQ ANALYST – AI engine: camera movement (3.4).
// How far the picture content moves from frame to frame (pan / tilt), how much it is zoomed, and where the camera
// cuts to another shot. Football pictures are full of repeating patterns (mowing stripes, stands, advertising
// boards), so a plain best match can jump by one stripe now and then. Here every frame is matched against the
// previous one only near the movement we expect (a broadcast camera moves smoothly), at 320 x 180, with a small
// zoom search, and the result is checked against a reference frame so small errors do not add up.
'use strict';

const CW = 320, CH = 180;

// grey 320x180 picture (box-filtered) of an RGB frame w x h
function thumb(rgb, w, h) {
  const out = new Float32Array(CW * CH), sx = w / CW, sy = h / CH;
  for (let y = 0; y < CH; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < CW; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let s = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * w + xx) * 3; s += rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11; n++; }
      out[y * CW + x] = s / n;
    }
  }
  return out;
}
// value of picture a at (x, y) (bilinear, clamped)
function sample(a, x, y) {
  if (x < 0) x = 0; else if (x > CW - 1.001) x = CW - 1.001;
  if (y < 0) y = 0; else if (y > CH - 1.001) y = CH - 1.001;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * CW + x0;
  return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + CW] * (1 - fx) + a[i + CW + 1] * fx) * fy;
}
// mean absolute difference between b and a moved by (dx, dy) and zoomed by s around the centre:
// a point p of a is at c + s * (p - c) + d in b. Compared on a grid (every `step` pixels), margins left out.
function diff(a, b, dx, dy, s, step) {
  const cx = CW / 2, cy = CH / 2, m = 14;
  let sum = 0, n = 0;
  for (let y = m; y < CH - m; y += step) for (let x = m; x < CW - m; x += step) {
    const bx = cx + s * (x - cx) + dx, by = cy + s * (y - cy) + dy;
    if (bx < 1 || by < 1 || bx > CW - 2 || by > CH - 2) continue;
    sum += Math.abs(sample(b, bx, by) - a[y * CW + x]); n++;
  }
  return n > 200 ? sum / n : 1e9;
}
// the same per block of an 8 x 6 grid, sorted: a cut changes nearly every block, an LED advertising board that
// switches, a player running past or a graphic changes only a few – the median block tells them apart
function blockDiffs(a, b, dx, dy, s) {
  const cx = CW / 2, cy = CH / 2, m = 8, GX = 8, GY = 6, bw = (CW - 2 * m) / GX, bh = (CH - 2 * m) / GY;
  const sum = new Float64Array(GX * GY), n = new Float64Array(GX * GY);
  for (let y = m; y < CH - m; y += 2) for (let x = m; x < CW - m; x += 2) {
    const bx = cx + s * (x - cx) + dx, by = cy + s * (y - cy) + dy;
    if (bx < 1 || by < 1 || bx > CW - 2 || by > CH - 2) continue;
    const k = Math.min(GY - 1, Math.floor((y - m) / bh)) * GX + Math.min(GX - 1, Math.floor((x - m) / bw));
    sum[k] += Math.abs(sample(b, bx, by) - a[y * CW + x]); n[k]++;
  }
  const out = []; for (let k = 0; k < GX * GY; k++) if (n[k] > 20) out.push(sum[k] / n[k]);
  return out.sort((p, q) => p - q);
}
const median = v => (v.length ? v[v.length >> 1] : 1e9);

// whole-pixel shift, no zoom: the fast first look
function diffInt(a, b, dx, dy, step) {
  const m = 14;
  let sum = 0, n = 0;
  const y0 = Math.max(m, 1 - dy), y1 = Math.min(CH - m, CH - 1 - dy), x0 = Math.max(m, 1 - dx), x1 = Math.min(CW - m, CW - 1 - dx);
  for (let y = y0; y < y1; y += step) { const ra = y * CW, rb = (y + dy) * CW + dx; for (let x = x0; x < x1; x += step) { const d = a[ra + x] - b[rb + x]; sum += d < 0 ? -d : d; n++; } }
  return n > 200 ? sum / n : 1e9;
}
// best (dx, dy, s) near a guess g: whole pixels within ±rx / ±ry, then the zoom steps rs, then half and quarter pixels
function match(a, b, g, rx, ry, rs) {
  // stay near the movement we expect: a small cost for every pixel away from it breaks ties between stripes
  const pen = (dx, dy) => 0.06 * (Math.abs(dx - g.dx) + Math.abs(dy - g.dy));
  const gx = Math.round(g.dx), gy = Math.round(g.dy);
  let bi = { dx: gx, dy: gy, v: Infinity };
  for (let dy = gy - ry; dy <= gy + ry; dy++) for (let dx = gx - rx; dx <= gx + rx; dx++) { const v = diffInt(a, b, dx, dy, 3) + pen(dx, dy); if (v < bi.v) bi = { dx, dy, v }; }
  let best = { dx: bi.dx, dy: bi.dy, s: g.s, v: diff(a, b, bi.dx, bi.dy, g.s, 2) + pen(bi.dx, bi.dy) };
  const tryAt = (dx, dy, s) => { const v = diff(a, b, dx, dy, s, 2) + pen(dx, dy); if (v < best.v) best = { dx, dy, s, v }; };
  if (g.s !== 1) tryAt(bi.dx, bi.dy, 1);
  for (const s of rs) tryAt(best.dx, best.dy, s);
  for (const st of [0.5, 0.25]) {
    const c = best;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) tryAt(c.dx + dx * st, c.dy + dy * st, c.s);
    const c2 = best; tryAt(c2.dx, c2.dy, c2.s - 0.002); tryAt(c2.dx, c2.dy, c2.s + 0.002);
  }
  best.v = diff(a, b, best.dx, best.dy, best.s, 2);
  return best;
}

class CameraTracker {
  constructor() { this.prev = null; this.ref = null; this.step = { dx: 0, dy: 0, s: 1 }; this.cum = [0, 0]; this.zoom = 1; this.seg = 0; this.refCum = null; this.cuts = 0; this.base = 0; this.baseMed = 0; this.nMed = 0; }
  // next frame (RGB, w x h) → { dx, dy, zs: the move since the previous frame (content at q is now at c + zs (q - c) + d,
  // fractions of the frame), cum: [x, y] the content shift since the start of the shot (fractions), zoom since the start
  // of the shot, cut: true when this frame starts a new shot, seg }
  push(rgb, w, h) {
    const t = thumb(rgb, w, h);
    if (!this.prev) { this.prev = t; this.ref = t; this.refCum = [0, 0, 1]; this.base = 0; return { step: [0, 0], dx: 0, dy: 0, zs: 1, cum: [0, 0], zoom: 1, cut: false, seg: this.seg }; }
    // expected: the same movement as last time (camera operators pan smoothly)
    const g = { dx: this.step.dx, dy: this.step.dy, s: 1 + (this.step.s - 1) * 0.5 };
    let m = match(this.prev, t, g, 6, 4, [0.985, 0.993, 1.007, 1.015]);
    // a fast swing: look wider before calling it a cut
    if (m.v > Math.max(4, this.base * 2.2)) {
      const w2 = match(this.prev, t, { dx: g.dx, dy: g.dy, s: 1 }, 24, 10, [0.98, 1.02]);
      if (w2.v < m.v) m = w2;
    }
    // a cut: the picture does not match any nearby movement of the previous one – judged on the median block, so an
    // LED board that changes its advert (a whole band of the picture) is not taken for a cut
    let cut = false;
    if (m.v > Math.max(3, this.base * 2.2)) {
      const md = median(blockDiffs(this.prev, t, m.dx, m.dy, m.s));
      cut = md > Math.max(4.5, this.baseMed * 3.5);
    }
    if (cut) {
      this.seg++; this.cuts++; this.prev = t; this.ref = t; this.refCum = [0, 0, 1]; this.cum = [0, 0]; this.zoom = 1; this.step = { dx: 0, dy: 0, s: 1 }; this.base = 0; this.baseMed = 0; this.nMed = 0;
      return { step: [0, 0], dx: 0, dy: 0, zs: 1, cum: [0, 0], zoom: 1, cut: true, seg: this.seg };
    }
    this.base = this.base ? this.base * 0.9 + m.v * 0.1 : m.v;
    if (this.nMed++ % 5 === 0) { const md = median(blockDiffs(this.prev, t, m.dx, m.dy, m.s)); this.baseMed = this.baseMed ? this.baseMed * 0.8 + md * 0.2 : md; }
    // the content of the previous frame at p is at c + s (p - c) + d now. The camera position is kept as where the
    // first frame's centre content is now; zoom multiplies.
    let cx = this.cum[0] * CW, cy = this.cum[1] * CH, z = this.zoom;
    cx = m.s * cx + m.dx; cy = m.s * cy + m.dy; z *= m.s;
    // against the reference frame: corrects the small errors that would add up from frame to frame
    const rg = { dx: cx - (z / this.refCum[2]) * this.refCum[0] * CW, dy: cy - (z / this.refCum[2]) * this.refCum[1] * CH, s: z / this.refCum[2] };
    const r = match(this.ref, t, rg, 2, 2, []);
    if (r.v < m.v * 1.25 + 1.5 && Math.abs(r.dx - rg.dx) < 2.5 && Math.abs(r.dy - rg.dy) < 2.5) {
      cx = r.s * this.refCum[0] * CW + r.dx; cy = r.s * this.refCum[1] * CH + r.dy; z = this.refCum[2] * r.s;
    }
    // a new reference once the picture has moved a quarter of its width (or zoomed 8 %)
    if (Math.abs(rg.dx) > CW * 0.25 || Math.abs(rg.dy) > CH * 0.25 || Math.abs(rg.s - 1) > 0.08 || r.v > m.v * 2 + 3) { this.ref = t; this.refCum = [cx / CW, cy / CH, z]; }
    const step = [cx / CW - this.cum[0], cy / CH - this.cum[1]];
    // the move since the previous frame as one zoom (about the centre) and shift: q' = c + zs (q - c) + (dx, dy)
    const zs = z / this.zoom, mdx = cx / CW - zs * this.cum[0], mdy = cy / CH - zs * this.cum[1];
    this.step = { dx: m.dx, dy: m.dy, s: m.s };
    this.cum = [cx / CW, cy / CH]; this.zoom = z; this.prev = t;
    return { step, dx: mdx, dy: mdy, zs, cum: this.cum.slice(), zoom: z, cut: false, seg: this.seg, err: m.v };
  }
}

module.exports = { CameraTracker, thumb, CW, CH };
