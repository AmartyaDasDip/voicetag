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
// 5.0: by the measures against the grass (detect.js, kitOf) when both have them. Scale: the same player a second later is
// 18 (median) to 42 (95 %), a player of the other team 81 (5 %) to 108 (median) – with the plain colours the two overlapped
const kitVecDist = (a, b) => Math.sqrt((250 * (a[0] - b[0])) ** 2 + (250 * (a[1] - b[1])) ** 2 + (80 * (a[2] - b[2])) ** 2);
function kitDist(a, b) {
  if (!a || !b || !a.shirt || !b.shirt) return null;
  if (a.f && b.f) { const d = kitVecDist(a.f, b.f); return d * 0.7 + (a.q && b.q ? kitVecDist(a.q, b.q) : d) * 0.3; }
  const s = colourDist(a.shirt, b.shirt), p = a.shorts && b.shorts ? colourDist(a.shorts, b.shorts) : s;
  return s * 0.7 + p * 0.3;
}

// the kit of a followed player drifts slowly towards what is seen now (share k)
function kitBlend(a, b, k = 0.1) {
  if (!a) return b; if (!b) return a; const m = (p, q) => p && q ? p.map((v, i) => v * (1 - k) + q[i] * k) : p || q || null;
  return { shirt: m(a.shirt, b.shirt), shorts: m(a.shorts, b.shorts), f: a.f && b.f ? m(a.f, b.f) : a.f || b.f, q: m(a.q, b.q) };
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
    this.kitGate = opts.kitGate || 80;      // kit difference that can never be the same player (95 with the plain colours)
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
    if (d.kit) t.kit = kitBlend(t.kit, d.kit);
    if (d.colour) t.colour = t.colour ? t.colour.map((c, k) => c * 0.88 + d.colour[k] * 0.12) : d.colour.slice();
    t.hits++; t.lost = 0;
    t.points.push({ frame, box: d.box.slice(), conf: d.conf, colour: d.colour, kit: d.kit });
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

/* ---------------------------------------------------------------- the two teams (5.0: by the kits measured against the grass) */
// the kit of a whole track: the middle value of every measure, so moments behind another player do not count
function trackKit(P) {
  const K = P.map(p => p.kit).filter(k => k && k.f); if (!K.length) return null;
  const med = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; }, col = (sel, n) => { const L = K.map(sel).filter(Boolean); return L.length ? Array.from({ length: n }, (_, i) => med(L.map(v => v[i]))) : null; };
  return { shirt: col(k => k.shirt, 3), shorts: col(k => k.shorts, 3), f: col(k => k.f, 3), q: col(k => k.q, 3) };
}
// Find the two kits. k-means with up to 5 groups (two teams, two keepers, referees / staff), weighted by how long each
// track lasted; the two heaviest groups are the teams, everything far from both is "other"
function teamClusters(tracks) {
  const items = tracks.filter(t => t.points.length >= 5).map(t => ({ k: trackKit(t.points), w: t.points.length })).filter(x => x.k);
  if (items.length < 4) return null;
  const K = Math.min(5, items.length), mean = (L, sel) => { let W = 0, m = null; L.forEach(x => { const v = sel(x.k); if (!v) return; m = m ? m.map((z, i) => z + v[i] * x.w) : v.map(z => z * x.w); W += x.w; }); return m ? m.map(z => z / W) : null; };
  const c = [items.reduce((a, b) => (b.w > a.w ? b : a)).k], far = x => Math.min(...c.map(y => kitDist(x.k, y))) * Math.sqrt(Math.min(x.w, 60));
  while (c.length < K) c.push(items.reduce((a, b) => (far(b) > far(a) ? b : a)).k);
  let lab = [];
  for (let it = 0; it < 30; it++) {
    lab = items.map(x => c.reduce((bi, y, j) => (kitDist(x.k, y) < kitDist(x.k, c[bi]) ? j : bi), 0));
    for (let j = 0; j < K; j++) { const L = items.filter((_, i) => lab[i] === j); if (L.length) c[j] = { shirt: mean(L, k => k.shirt), shorts: mean(L, k => k.shorts), f: mean(L, k => k.f), q: mean(L, k => k.q) }; }
  }
  // two groups of the same kit (one team half in the shade) are one
  const W = c.map((_, j) => items.reduce((s, x, i) => s + (lab[i] === j ? x.w : 0), 0)), ord = c.map((_, j) => j).filter(j => W[j] > 0).sort((a, b) => W[b] - W[a]);
  const first = ord[0], second = ord.slice(1).find(j => kitDist(c[j], c[first]) > 45); if (second == null) return null;
  let kits = [c[first], c[second]]; const lum = k => k.shirt[0] + k.shirt[1] + k.shirt[2];
  if (lum(kits[1]) > lum(kits[0])) kits = [kits[1], kits[0]];   // keep a stable order: lighter kit first
  const apart = kitDist(kits[0], kits[1]), cut = Math.max(34, Math.min(62, apart * 0.55));
  return { kits, centres: kits.map(k => k.shirt), cut, cuts: [cut, cut], apart };
}
// the team of a kit (of a track, or of one detection): 'A' the lighter kit, 'B' the other, 'other' = neither
function assignTeam(kit, cl) {
  if (!cl || !kit || !kit.f) return { team: null, dist: null };
  const d0 = kitDist(kit, cl.kits[0]), d1 = kitDist(kit, cl.kits[1]), k = d0 <= d1 ? 0 : 1, d = Math.min(d0, d1);
  return { team: d > cl.cut ? 'other' : k ? 'B' : 'A', dist: d };
}
/* When two players in different kits cross, a track can go on with the wrong one. The kit along the track then changes
   for good: it is cut there, and stitch() joins the pieces again with the right ones. The place is where the kits before
   and after differ the most; both sides – the whole piece and the second next to the cut – must be clearly different
   kits (a player hidden behind an opponent for a moment changes nothing). */
function cutAtKitChange(tracks, minLen = 7, minDist = 48) {
  const out = []; let next = Math.max(0, ...tracks.map(t => t.id)) + 1;
  const vec = k => { const v = [k.f[0] * 210, k.f[1] * 210, k.f[2] * 67], q = k.q || k.f; return v.concat([q[0] * 137, q[1] * 137, q[2] * 44]); };
  const cut = t => {
    const P = t.points, n = P.length, idx = []; P.forEach((p, i) => { if (p.kit && p.kit.f) idx.push(i); });
    const m = idx.length; if (m < 2 * minLen) { out.push(t); return; }
    // running sums of the measures: the mean of any stretch in one step
    const S = [new Float64Array(6)]; idx.forEach((i, k) => { const v = vec(P[i].kit), s = new Float64Array(6); for (let d = 0; d < 6; d++) s[d] = S[k][d] + v[d]; S.push(s); });
    let best = null;
    for (let i = minLen; i <= m - minLen; i++) { let g = 0; for (let d = 0; d < 6; d++) { const x = S[i][d] / i - (S[m][d] - S[i][d]) / (m - i); g += x * x; } g *= i * (m - i) / m; if (!best || g > best.g) best = { i, g }; }
    const part = (a, b) => trackKit(idx.slice(Math.max(0, a), Math.min(m, b)).map(i => P[i])), i = best.i;
    if (!(kitDist(part(0, i), part(i, m)) >= minDist) || !(kitDist(part(i - 24, i - 2), part(i + 2, i + 24)) >= minDist * 0.92)) { out.push(t); return; }
    // the pictures of the crossing itself are nobody's
    const c = idx[i], A = P.slice(0, Math.max(1, c - 1)), B = P.slice(Math.min(n - 1, c + 1));
    const mk = (pts, id, cutAfter) => ({ id, points: pts, hits: pts.length, cutAfter, kit: trackKit(pts), colour: t.colour, split: true });
    cut(mk(A, t.id, false)); cut(mk(B, next++, t.cutAfter));
  };
  tracks.forEach(cut); return out;
}

module.exports = { Tracker, Kal, stitch, smooth, teamClusters, assignTeam, cutAtKitChange, trackKit, colourDist, kitDist, kitBlend, hungarian };
