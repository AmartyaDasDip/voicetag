// TACTIQ ANALYST – AI engine: multi-player tracker (3.4).
// Every player is followed with a small motion model (a Kalman filter on the foot point) in which the camera
// movement is taken out first, so a pan no longer looks like every player running sideways. Detections are matched
// to players with the best overall assignment (Hungarian method) on distance, size and kit (shirt and shorts), in
// two rounds like ByteTrack: sure detections first, then the weak ones only for players already followed. A player
// who is hidden for a moment is kept for two seconds and found again where he should be. After the pass, pieces of
// the same player that were cut by a longer hide are joined, and the foot points are smoothed.
'use strict';
const { iou } = require('./detect');

function colourDist(a, b) { if (!a || !b) return 0; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
// kit difference: shirt counts most, shorts help to tell apart kits with similar shirts
function kitDist(a, b) {
  if (!a || !b || !a.shirt || !b.shirt) return null;
  const s = colourDist(a.shirt, b.shirt), p = a.shorts && b.shorts ? colourDist(a.shorts, b.shorts) : s;
  return s * 0.7 + p * 0.3;
}

/* ---------------------------------------------------------------- Hungarian method (min cost, rectangular) */
function hungarian(cost, nr, nc) {
  const n = Math.max(nr, nc), BIG = 1e6;
  const a = (i, j) => (i < nr && j < nc ? cost[i][j] : BIG);
  const u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = a(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const rowTo = new Int32Array(nr).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j] && p[j] - 1 < nr && j - 1 < nc) rowTo[p[j] - 1] = j - 1;
  return rowTo;
}

/* ---------------------------------------------------------------- one axis of the motion model (position, speed) */
class Kal {
  constructor(x) { this.x = x; this.v = 0; this.P = [[25, 0], [0, 25]]; }
  predict(q, shift) {
    this.x += this.v + shift;
    const P = this.P;
    // P = F P F' + Q, F = [[1,1],[0,1]], Q from a random acceleration of size q
    const p00 = P[0][0] + 2 * P[0][1] + P[1][1] + q * q / 4, p01 = P[0][1] + P[1][1] + q * q / 2, p11 = P[1][1] + q * q;
    this.P = [[p00, p01], [p01, p11]];
  }
  update(z, r) {
    const P = this.P, s = P[0][0] + r * r, k0 = P[0][0] / s, k1 = P[0][1] / s, e = z - this.x;
    this.x += k0 * e; this.v += k1 * e;
    this.P = [[(1 - k0) * P[0][0], (1 - k0) * P[0][1]], [P[0][1] - k1 * P[0][0], P[1][1] - k1 * P[0][1]]];
  }
}
const foot = b => [b[0] + b[2] / 2, b[1] + b[3]];

class Tracker {
  // opts: high (sure detections), low (weak ones, only to continue), maxLost (analysed frames a hidden player is kept),
  // minHits (detections before a new player counts)
  constructor(opts = {}) {
    this.perSec = opts.perSec || 13;        // analysed frames per second of video
    this.high = opts.high || 0.4;
    this.low = opts.low || 0.12;
    this.maxLost = opts.maxLost || 30;
    this.minHits = opts.minHits || 3;
    this.kitGate = opts.kitGate || 95;      // shirt/shorts colour difference that can never be the same player
    this.tracks = []; this.nextId = 1; this.finished = [];
  }
  // camera step since the previous analysed frame: picture content moved by (dx, dy) pixels and zoomed by zs
  // around the picture centre (cx, cy)
  predict(cam) {
    const { dx = 0, dy = 0, zs = 1, cx = 0, cy = 0 } = cam || {};
    for (const t of this.tracks) {
      const h = t.h;
      // where the camera alone would carry the foot point
      const sx = (zs - 1) * (t.kx.x - cx) + dx, sy = (zs - 1) * (t.ky.x - cy) + dy;
      // a hidden player slows down in the model (he will not run in a straight line for two seconds)
      if (t.lost) { t.kx.v *= 0.85; t.ky.v *= 0.85; }
      t.kx.predict(0.035 * h, sx); t.ky.predict(0.03 * h, sy);
      t.h *= zs; t.w *= zs;
      t.age++; t.lost++;
    }
  }
  cost(t, d, gateK) {
    const f = foot(d.box), h = Math.max(t.h, 6);
    const ex = f[0] - t.kx.x, ey = f[1] - t.ky.x;
    // the uncertainty of the prediction widens the gate while a player is hidden
    const sx = Math.sqrt(t.kx.P[0][0]) + 0.12 * h, sy = Math.sqrt(t.ky.P[0][0]) + 0.1 * h;
    const md = Math.hypot(ex / sx, ey / sy);
    const lim = gateK * (t.lost > 1 ? 1.3 : 1);
    if (md > lim) return null;
    // a hidden player is only found again within the distance he can really have run (about 2.5 body heights a
    // second on average); anything farther is left to the joining after the pass, which sees both ends
    if (t.lost > 2 && Math.hypot(ex, ey * 1.3) > h * (0.6 + 2.5 * (t.lost - 1) / this.perSec)) return null;
    const hr = d.box[3] / h; if (hr > 1.9 || hr < 0.5) return null;
    const kd = kitDist(t.kit, d.kit);
    if (kd != null && kd > (t.lost > 2 ? this.kitGate * 0.65 : this.kitGate)) return null;
    const ov = iou([t.kx.x - t.w / 2, t.ky.x - t.h, t.w, t.h], d.box);
    return md / lim + (kd != null ? 0.6 * kd / this.kitGate : 0.45) + 0.3 * (1 - ov) + 0.2 * Math.abs(Math.log(hr));
  }
  assign(tracks, dets, gateK) {
    if (!tracks.length || !dets.length) return { m: [], ut: tracks.map((_, i) => i), ud: dets.map((_, j) => j) };
    const C = tracks.map(t => dets.map(d => { const c = this.cost(t, d, gateK); return c == null ? 1e5 : c; }));
    const rowTo = hungarian(C, tracks.length, dets.length), m = [], ud = new Set(dets.map((_, j) => j)), ut = [];
    rowTo.forEach((j, i) => { if (j >= 0 && C[i][j] < 1e5) { m.push([i, j]); ud.delete(j); } else ut.push(i); });
    return { m, ut, ud: [...ud] };
  }
  apply(t, d, frame) {
    const f = foot(d.box), r = Math.max(1.2, 0.06 * t.h);
    t.kx.update(f[0], r); t.ky.update(f[1], r * 0.8);
    t.h = t.h * 0.7 + d.box[3] * 0.3; t.w = t.w * 0.7 + d.box[2] * 0.3;
    if (d.kit) t.kit = t.kit ? { shirt: t.kit.shirt.map((c, k) => c * 0.9 + d.kit.shirt[k] * 0.1), shorts: t.kit.shorts && d.kit.shorts ? t.kit.shorts.map((c, k) => c * 0.9 + d.kit.shorts[k] * 0.1) : (t.kit.shorts || d.kit.shorts) } : { shirt: d.kit.shirt.slice(), shorts: d.kit.shorts ? d.kit.shorts.slice() : null };
    if (d.colour) t.colour = t.colour ? t.colour.map((c, k) => c * 0.88 + d.colour[k] * 0.12) : d.colour.slice();
    t.hits++; t.lost = 0;
    t.points.push({ frame, box: d.box.slice(), conf: d.conf, colour: d.colour });
  }
  update(dets, frame, cam) {
    this.predict(cam);
    const high = dets.filter(d => d.conf >= this.high), low = dets.filter(d => d.conf < this.high && d.conf >= this.low);
    // round 1: players seen recently, then hidden ones, against sure detections
    const order = this.tracks.slice().sort((a, b) => a.lost - b.lost);
    const recent = order.filter(t => t.lost <= 2), hidden = order.filter(t => t.lost > 2);
    const r1 = this.assign(recent, high, 3.2);
    r1.m.forEach(([i, j]) => this.apply(recent[i], high[j], frame));
    let freeHigh = r1.ud.map(j => high[j]);
    const r1b = this.assign(hidden, freeHigh, 3.6);
    r1b.m.forEach(([i, j]) => this.apply(hidden[i], freeHigh[j], frame));
    freeHigh = r1b.ud.map(j => freeHigh[j]);
    // round 2: weak detections only continue players that were seen a moment ago
    const rest = recent.filter((_, i) => !r1.m.some(([a]) => a === i)).filter(t => t.hits >= 2);
    const r2 = this.assign(rest, low, 2.4);
    r2.m.forEach(([i, j]) => this.apply(rest[i], low[j], frame));
    // new players from sure detections that nobody claimed – not on top of a player we already follow
    freeHigh.forEach(d => {
      const f = foot(d.box);
      if (this.tracks.some(t => t.lost === 0 && Math.abs(t.kx.x - f[0]) < t.w * 0.45 && Math.abs(t.ky.x - f[1]) < t.h * 0.25)) return;
      const t = { id: this.nextId++, kx: new Kal(f[0]), ky: new Kal(f[1]), h: d.box[3], w: d.box[2], age: 0, lost: 0, hits: 0, kit: null, colour: null, points: [] };
      this.apply(t, d, frame); this.tracks.push(t);
    });
    // retire: a new player who was not seen again soon, or anyone hidden too long
    const keep = [];
    for (const t of this.tracks) {
      if (t.hits < this.minHits && t.lost > 2) continue;                      // a flicker, not a player
      if (t.lost > this.maxLost) { this.finished.push(t); continue; }
      keep.push(t);
    }
    // two players melted into one: the same detections twice for a while → keep the older one
    for (let i = 0; i < keep.length; i++) for (let j = i + 1; j < keep.length; j++) {
      const a = keep[i], b = keep[j]; if (!a || !b || a.lost || b.lost) continue;
      const pa = a.points[a.points.length - 1], pb = b.points[b.points.length - 1];
      if (pa.frame === frame && pb.frame === frame && iou(pa.box, pb.box) > 0.8) {
        const young = a.id > b.id ? a : b; young.dup = (young.dup || 0) + 1;
        if (young.dup >= 3) { young.points.splice(-3); this.finished.push(young); keep[keep.indexOf(young)] = null; }
      }
    }
    this.tracks = keep.filter(Boolean);
  }
  // camera cut: nobody can be followed across it – every live track ends here (and is marked as interrupted)
  interrupt() { for (const t of this.tracks) { t.cutAfter = true; this.finished.push(t); } this.tracks = []; }
  all() { return this.finished.concat(this.tracks).filter(t => t.hits >= this.minHits && t.points.length); }
}

/* ---------------------------------------------------------------- after the pass */
// The camera at analysed frame k: { seg, x, y (picture content shift in pixels since the shot start), z (zoom) }.
// world(k, p) = where picture point p of frame k was in the first frame of the shot
function makeWorld(cam, cx, cy) {
  return (k, x, y) => { const c = cam[k]; if (!c) return [x, y]; return [cx + (x - cx - c.x) / c.z, cy + (y - cy - c.y) / c.z]; };
}
function fromWorld(cam, cx, cy) {
  return (k, X, Y) => { const c = cam[k]; if (!c) return [X, Y]; return [cx + c.z * (X - cx) + c.x, cy + c.z * (Y - cy) + c.y]; };
}
// Join pieces of the same player that were cut by a longer hide: the end of one and the start of another, in the
// same camera shot, close to where the first one was heading, with the same kit. Returns the joined list.
function stitch(tracks, cam, opts) {
  const { cx, cy, fps, stride, maxGapSec = 3 } = opts;
  const W = makeWorld(cam, cx, cy), maxGap = Math.round(maxGapSec * fps / stride);
  const info = t => {
    const P = t.points, a = P[0], b = P[P.length - 1];
    const fa = foot(a.box), fb = foot(b.box), wa = W(a.frame, fa[0], fa[1]), wb = W(b.frame, fb[0], fb[1]);
    // speed over the last half second (world, pixels per analysed frame)
    const k0 = Math.max(0, P.length - Math.max(3, Math.round(0.5 * fps / stride))), q = P[k0], fq = foot(q.box), wq = W(q.frame, fq[0], fq[1]);
    const n = Math.max(1, b.frame - q.frame);
    return { t, s: a.frame, e: b.frame, ws: wa, we: wb, v: [(wb[0] - wq[0]) / n, (wb[1] - wq[1]) / n], hs: a.box[3] / ((cam[a.frame] || {}).z || 1), he: b.box[3] / ((cam[b.frame] || {}).z || 1), seg: (cam[a.frame] || {}).seg, segE: (cam[b.frame] || {}).seg };
  };
  let list = tracks.slice();
  for (let round = 0; round < 3; round++) {
    const I = list.map(info), pairs = [];
    I.forEach((A, i) => {
      if (A.t.cutAfter) return;
      I.forEach((B, j) => {
        if (i === j || B.s <= A.e || B.s - A.e > maxGap || A.segE !== B.seg) return;
        const kd = kitDist(A.t.kit, B.t.kit); if (kd != null && kd > 60) return;
        const gap = B.s - A.e, h = (A.he + B.hs) / 2, damp = Math.min(gap, 6);
        const px = A.we[0] + A.v[0] * damp, py = A.we[1] + A.v[1] * damp;
        const d = Math.hypot(B.ws[0] - px, (B.ws[1] - py) * 1.4) / h;
        // on average over a hide a player covers ~5 m/s ≈ 3 body heights a second for the first second, then less
        const sec = gap * stride / fps, allow = 0.6 + 3 * Math.min(sec, 1) + 2 * Math.max(0, sec - 1);
        if (d > allow) return;
        // nobody else of that kit standing there at the time (would be a different player)
        pairs.push({ i, j, c: d / allow + (kd != null ? kd / 70 : 0.3) * 0.5 + gap / maxGap * 0.3 });
      });
    });
    if (!pairs.length) break;
    pairs.sort((p, q) => p.c - q.c);
    // only clear cases: a join is left out when the same end (or start) has a second candidate nearly as good –
    // two team-mates near each other after a hide would otherwise be a guess
    const clear = p => !pairs.some(q => q !== p && (q.i === p.i || q.j === p.j) && q.c < p.c + 0.35);
    const usedE = new Set(), usedS = new Set(), joins = [];
    for (const p of pairs) { if (usedE.has(p.i) || usedS.has(p.j) || !clear(p)) continue; usedE.add(p.i); usedS.add(p.j); joins.push(p); }
    // apply chains: B joins A (A keeps its id)
    const into = new Map(); joins.forEach(p => into.set(p.j, p.i));
    const root = j => { let r = j; while (into.has(r)) r = into.get(r); return r; };
    const merged = new Map();
    list.forEach((t, i) => { const r = root(i); if (!merged.has(r)) merged.set(r, []); merged.get(r).push(t); });
    list = [...merged.entries()].map(([r, parts]) => {
      if (parts.length === 1) return parts[0];
      parts.sort((a, b) => a.points[0].frame - b.points[0].frame);
      const base = parts[0];
      base.points = parts.flatMap(p => p.points); base.hits = parts.reduce((s, p) => s + p.hits, 0);
      base.cutAfter = parts[parts.length - 1].cutAfter; base.joined = (base.joined || 0) + parts.length - 1;
      return base;
    });
  }
  return list;
}
// smooth the foot points (in the picture with the camera movement taken out, so a pan is not smoothed away)
function smooth(tracks, cam, cx, cy) {
  const W = makeWorld(cam, cx, cy), F = fromWorld(cam, cx, cy);
  for (const t of tracks) {
    const P = t.points, n = P.length;
    const w = P.map(p => { const f = foot(p.box); return W(p.frame, f[0], f[1]); });
    P.forEach((p, i) => {
      let sx = 0, sy = 0, sw = 0;
      for (let k = -2; k <= 2; k++) {
        const q = P[i + k]; if (!q || Math.abs(q.frame - p.frame) > Math.abs(k) + 1) continue;
        const g = k === 0 ? 3 : Math.abs(k) === 1 ? 2 : 1; sx += w[i + k][0] * g; sy += w[i + k][1] * g; sw += g;
      }
      const s = F(p.frame, sx / sw, sy / sw);
      p.fx = s[0]; p.fy = s[1];
    });
  }
}

/* Two-team colour clustering (k-means, k=2) over track colours; outliers = referees / keepers / staff */
// Find the two kits. k-means with up to 4 groups (two teams + referees/keepers/staff), weighted by how long
// each track lasted; the two heaviest groups are the teams, everything far from them is "other".
function teamClusters(tracks) {
  const items = tracks.filter(t => t.colour && t.points.length >= 5).map(t => ({ c: t.colour, w: t.points.length }));
  if (items.length < 4) return null;
  const K = Math.min(4, items.length);
  const c = [items.reduce((a, b) => (b.w > a.w ? b : a)).c];
  while (c.length < K) c.push(items.reduce((a, b) => (Math.min(...c.map(x => colourDist(b.c, x))) > Math.min(...c.map(x => colourDist(a.c, x))) ? b : a)).c);
  let lab = [];
  for (let it = 0; it < 25; it++) {
    lab = items.map(x => c.reduce((bi, y, j) => (colourDist(x.c, y) < colourDist(x.c, c[bi]) ? j : bi), 0));
    for (let j = 0; j < K; j++) {
      let sw = 0; const m = [0, 0, 0];
      items.forEach((x, i) => { if (lab[i] === j) { sw += x.w; m[0] += x.c[0] * x.w; m[1] += x.c[1] * x.w; m[2] += x.c[2] * x.w; } });
      if (sw) c[j] = m.map(v => v / sw);
    }
  }
  const weight = c.map((_, j) => items.reduce((s, x, i) => s + (lab[i] === j ? x.w : 0), 0));
  const order = c.map((_, j) => j).sort((a, b) => weight[b] - weight[a]).slice(0, 2);
  let centres = order.map(j => c[j]);
  // keep a stable order: lighter kit first
  if (centres[1] && centres[1][0] + centres[1][1] + centres[1][2] > centres[0][0] + centres[0][1] + centres[0][2]) centres = [centres[1], centres[0]];
  const cuts = centres.map(cc => {
    const d = items.filter(x => colourDist(x.c, cc) === Math.min(...centres.map(y => colourDist(x.c, y)))).map(x => colourDist(x.c, cc)).sort((a, b) => a - b);
    return Math.max(40, Math.min(90, (d[Math.floor(d.length * 0.7)] || 0) * 1.8));
  });
  return { centres, cut: Math.max(...cuts), cuts };
}
function assignTeam(colour, cl) {
  if (!cl || !colour) return { team: null, dist: null };
  const d0 = colourDist(colour, cl.centres[0]), d1 = colourDist(colour, cl.centres[1]);
  const k = d0 <= d1 ? 0 : 1, d = Math.min(d0, d1);
  if (d > (cl.cuts ? cl.cuts[k] : cl.cut)) return { team: 'other', dist: d };
  return { team: k ? 'B' : 'A', dist: d };
}

module.exports = { Tracker, Kal, stitch, smooth, teamClusters, assignTeam, colourDist, kitDist, hungarian };
