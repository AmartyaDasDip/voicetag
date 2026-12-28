// TACTIQ ANALYST – AI engine worker. Runs in a background process (Electron utilityProcess) or from the command line:
//   node engine/worker.js <video> <out.json> [start] [duration] [model] [stride]
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const { IN_W, IN_H, frameReader, toTensor, decode, nms, grassAround, kitOf, resample } = require('./detect');
const { Tracker, Kal, kitDist, kitBlend, stitch, smooth, teamClusters, assignTeam, cutAtKitChange, trackKit } = require('./track');
const { CameraTracker } = require('./camera');

let cancelled = false;

async function createSession(ort, model, prefer) {
  const tries = prefer === 'cpu' ? [['cpu']] : process.platform === 'win32' ? [['dml'], ['cpu']] : [['cpu']];
  let lastErr = null;
  for (const providers of tries) {
    try {
      const so = { executionProviders: providers, graphOptimizationLevel: 'all', intraOpNumThreads: Math.max(1, os.cpus().length - 1) };
      if (providers[0] === 'dml') Object.assign(so, { enableMemPattern: false, executionMode: 'sequential' });   // DirectML requirements
      const s = await ort.InferenceSession.create(model, so);
      return { session: s, provider: providers[0] };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// Ball (experimental): pick one consistent path through the per-frame candidates (Viterbi).
// Rewards confidence and being near a player; punishes impossible jumps and objects that sit still in the
// image for a long time (spare balls by the touchline, logos).
// Where the play is: the player with most team-mates within ~12% of the frame width; centre of that group.
function playCentre(feet) {
  if (!feet.length) return null;
  let best = null, bn = -1;
  for (const p of feet) { const near = feet.filter(q => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 0.56) < 0.12); if (near.length > bn) { bn = near.length; best = near; } }
  return [best.reduce((s, q) => s + q[0], 0) / best.length, best.reduce((s, q) => s + q[1], 0) / best.length - 0.02];
}

function ballPath(frames, stride, fps) {
  if (!frames.length) return [];
  // "world" position = image position minus the camera pan; an object that stays put in the world for a long
  // time while no player is near it is a spare ball / logo, not the match ball
  const nearOf = (f, c) => { let near = Infinity; for (const p of f.feet) near = Math.min(near, Math.hypot(p[0] - c.x, (p[1] - c.y) * 0.56)); return near; };
  frames.forEach(f => f.cands.forEach(c => { c.wx = c.x - (f.cam ? f.cam[0] : 0); c.wy = c.y - (f.cam ? f.cam[1] : 0); c.near = nearOf(f, c); }));
  const longFrames = Math.max(6, Math.round(2 * (fps || 25) / stride)), win = longFrames * 3;
  frames.forEach((f, i) => f.cands.forEach(c => {
    let n = 0, lonely = 0;
    for (let j = Math.max(0, i - win); j < Math.min(frames.length, i + win + 1); j++)
      for (const q of frames[j].cands) if (Math.hypot(q.wx - c.wx, (q.wy - c.wy) * 0.56) < 0.012) { n++; if (q.near > 0.07) lonely++; }
    c.still = n >= longFrames && lonely >= n * 0.7;
  }));
  // carry the "still object" flag to the same object in neighbouring frames (camera estimate can jump on fast swings)
  const spread = (from, to) => { for (const c of frames[to].cands) if (!c.still && c.near > 0.07 && frames[from].cands.some(q => q.still && Math.hypot(q.x - c.x, (q.y - c.y) * 0.56) < 0.015)) c.still = true; };
  for (let i = 1; i < frames.length; i++) spread(i - 1, i);
  for (let i = frames.length - 2; i >= 0; i--) spread(i + 1, i);
  const unary = (f, c) => c.conf + (c.near < 0.06 ? 0.25 : c.near < 0.15 ? 0.1 : -0.1) - (c.still ? 1 : 0);
  const NONE = 0.2, maxStep = 0.03 * stride;
  let prev = [{ s: 0, back: -1, c: null }];
  const hist = [];
  for (const f of frames) {
    const states = [null, ...f.cands];
    const cur = states.map(c => {
      const u = c ? unary(f, c) : NONE;
      let best = -Infinity, bi = 0;
      prev.forEach((p, i) => {
        let tr = 0;
        if (c && p.c) { const d = Math.hypot(c.x - p.c.x, (c.y - p.c.y) * 0.56); tr = d > maxStep ? -Math.min(1.5, (d - maxStep) * 8) : 0.05; }
        if (p.s + tr > best) { best = p.s + tr; bi = i; }
      });
      return { s: best + u, back: bi, c };
    });
    hist.push(cur); prev = cur;
  }
  let i = prev.reduce((bi, p, j) => p.s > prev[bi].s ? j : bi, 0);
  const out = [];
  for (let n = hist.length - 1; n >= 0; n--) { const st = hist[n][i]; if (st.c && unary(frames[n], st.c) > NONE) out.push({ k: frames[n].k, x: st.c.x, y: st.c.y, conf: st.c.conf, z: st.c.z }); i = st.back; }
  return out.reverse();
}

async function analyse(o, progress) {
  const ort = require('onnxruntime-node');
  const fps = o.fps || 25, stride = Math.max(1, o.stride || 1);
  const scale = Math.min(IN_W / o.srcW, IN_H / o.srcH);
  const w = Math.round(o.srcW * scale / 2) * 2, h = Math.round(o.srcH * scale / 2) * 2;
  let { session, provider } = await createSession(ort, o.model, o.prefer);
  const total = Math.max(1, Math.floor((o.duration || 1) * fps / stride));
  const ballMode = o.ball || 'normal';                       // off | normal | zoom
  // zoom mode reads sharper frames (up to 1920 wide) so the ball pass can look closer
  let rw = w, rh = h;
  // 3.4 "look closer": the far half of the pitch is also shown to the model in two halves at the video's own
  // resolution (players far away are small – about 10 % more of them are found on broadcast pictures), 3x slower
  const closer = !!o.closer && o.srcW > w * 1.05;
  if ((ballMode === 'zoom' || closer) && o.srcW > w * 1.05) { rw = Math.min(o.srcW, 1920) & ~1; rh = Math.round(rw * o.srcH / o.srcW / 2) * 2; }
  const native = rw !== w;
  const reader = frameReader({ ffmpeg: o.ffmpeg, video: o.video, start: o.start || 0, duration: o.duration, stride, w: rw, h: rh });
  const small = native ? Buffer.alloc(w * h * 3) : null;
  const ZOOM = 2.2, zcw = w / ZOOM, zch = h / ZOOM;            // ball-pass window in analysis pixels
  const zow = IN_W, zoh = Math.min(IN_H, Math.round(IN_W * zch / zcw));
  const zTensor = ballMode === 'zoom' ? new Float32Array(3 * IN_W * IN_H) : null;
  let est = null, zoomHits = 0, zoomOnly = 0, camX = 0, camY = 0, camSeg = 0, cuts = 0;
  const cutFrames = [], camK = [];
  // 3.4: camera movement with zoom and without stripe jumps; players kept for 2 s while hidden
  const camT = new CameraTracker();
  const dump = process.env.DETDUMP ? [] : null;   // development: every frame's detections, to tune the tracker offline
  const tracker = new Tracker({ maxLost: Math.max(8, Math.round(2 * fps / stride)), minHits: 3, low: 0.12, high: 0.4, perSec: fps / stride });
  const tensorData = new Float32Array(3 * IN_W * IN_H);
  const tTensor = closer ? new Float32Array(3 * IN_W * IN_H) : null;
  // two windows side by side over the far part of the pitch (from the first rows with grass), at the video's own
  // resolution; their players are added to the whole-picture ones where they are not already there
  const lookCloser = async (big, frame, people) => {
    let top = 0;
    for (let y = 0; y < h; y += 4) { let g = 0, n = 0; for (let x = 0; x < w; x += 8) { const i = (y * w + x) * 3; n++; if (frame[i + 1] > 60 && frame[i + 1] > frame[i] * 1.22 && frame[i + 1] > frame[i + 2] * 1.08) g++; } if (g / n > 0.3) { top = y; break; } }
    const sc = rw / w, tw = Math.round(rw / 2), th = Math.min(rh, Math.round(tw * IN_H / IN_W));
    const ty = Math.max(0, Math.min(rh - th, Math.round(top * sc - 0.04 * rh)));
    const extra = [];
    for (const tx of [0, rw - tw]) {
      resample(big, rw, rh, tx, ty, tw, th, IN_W, IN_H, tTensor, true);
      const to = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', tTensor, [1, 3, IN_H, IN_W]) }))[session.outputNames[0]];
      const f = tw / IN_W / sc;
      decode(to, to.dims[2], { personConf: o.personConf || 0.12, ballConf: 2 }).people.forEach(d => {
        // a box cut by the window edge is left to the whole-picture look
        if (d.box[0] < 2 || d.box[0] + d.box[2] > IN_W - 2 || d.box[1] < 2 || d.box[1] + d.box[3] > IN_H - 2) return;
        extra.push({ box: [tx / sc + d.box[0] * f, ty / sc + d.box[1] * f, d.box[2] * f, d.box[3] * f], conf: d.conf, cls: 'person' });
      });
    }
    // the same player seen in both looks: keep the whole-picture box (feet close together = one player)
    const add = nms(extra, 0.5).filter(e => !people.some(p => { const fx = p.box[0] + p.box[2] / 2, fy = p.box[1] + p.box[3]; return Math.abs(e.box[0] + e.box[2] / 2 - fx) < Math.max(p.box[2], e.box[2]) * 0.6 && Math.abs(e.box[1] + e.box[3] - fy) < Math.max(p.box[3], e.box[3]) * 0.35; }));
    return people.concat(add);
  };
  const ballFrames = [], camera = [];
  let k = 0, t0 = Date.now(), dets = 0;
  try {
    for (;;) {
      if (cancelled) throw new Error('cancelled');
      const big = await reader.next();
      if (!big) break;
      const frame = native ? resample(big, rw, rh, 0, 0, rw, rh, w, h, small, false) : big;
      toTensor(frame, w, h, tensorData);
      // camera movement (pan, tilt, zoom) and cuts: the tracker takes it out of the players' movement, the ball path
      // tells a still object from a moving camera, and the app carries the pitch calibration along with it
      const mv = camT.push(frame, w, h);
      if (mv.cut) { camSeg = mv.seg; cuts++; cutFrames.push(k); tracker.interrupt(); }
      camX = mv.cum[0]; camY = mv.cum[1];
      camK.push({ seg: mv.seg, x: mv.cum[0] * w, y: mv.cum[1] * h, z: mv.zoom });
      const feeds = () => ({ [session.inputNames[0]]: new ort.Tensor('float32', tensorData, [1, 3, IN_H, IN_W]) });
      let out;
      try { out = await session.run(feeds()); }
      catch (err) {
        if (provider === 'cpu' || k > 0) throw err;
        ({ session, provider } = await createSession(ort, o.model, 'cpu'));   // graphics card failed: fall back to the processor
        out = await session.run(feeds());
      }
      const o0 = out[session.outputNames[0]];
      // weak detections (0.12+) only continue existing tracks (tracker 'low' set) – players in an odd pose or half hidden are kept (3.1)
      const res = decode(o0, o0.dims[2], { personConf: o.personConf || 0.12, ballConf: o.ballConf || 0.12 });
      if (closer) res.people = await lookCloser(big, frame, res.people);
      const people = res.people.filter(d => d.box[3] >= 8 && d.box[3] < h * 0.5 && d.box[1] + d.box[3] <= h + 2 && grassAround(frame, w, h, d.box) >= 0.3);
      people.forEach(d => { d.kit = kitOf(frame, w, h, d.box); d.colour = d.kit && d.kit.shirt; });
      dets += people.length;
      tracker.update(people, k, { dx: mv.dx * w, dy: mv.dy * h, zs: mv.zs, cx: w / 2, cy: h / 2 });
      if (dump) dump.push({ k, t: reader.times[k], mv: { dx: mv.dx, dy: mv.dy, zs: mv.zs, cut: mv.cut, cum: mv.cum, zoom: mv.zoom, seg: mv.seg }, people: people.map(d => ({ box: d.box.map(v => Math.round(v * 10) / 10), conf: Math.round(d.conf * 1000) / 1000, colour: d.colour && d.colour.map(Math.round), kit: d.kit && { shirt: d.kit.shirt.map(Math.round), shorts: d.kit.shorts && d.kit.shorts.map(Math.round), f: d.kit.f && d.kit.f.map(v => Math.round(v * 1e3) / 1e3), q: d.kit.q && d.kit.q.map(v => Math.round(v * 1e3) / 1e3) } })) });
      const okBall = b => b.box[2] < 30 && b.box[3] < 30 && b.box[2] > 1.2 && grassAround(frame, w, h, [b.box[0], b.box[1] - 4, b.box[2], b.box[3] + 4]) >= 0.25;
      let cands = ballMode === 'off' ? [] : res.balls.filter(okBall).slice(0, 4)
        .map(b => ({ x: (b.box[0] + b.box[2] / 2) / w, y: (b.box[1] + b.box[3] / 2) / h, conf: b.conf, z: 0 }));
      const feet = people.map(d => [(d.box[0] + d.box[2] / 2) / w, (d.box[1] + d.box[3]) / h]);
      if (ballMode === 'zoom') {
        // second look, zoomed in where the ball should be (predicted) or where most players are
        const pred = est && k - est.k <= Math.ceil(12 / stride) ? [est.x + est.vx * (k - est.k), est.y + est.vy * (k - est.k)] : playCentre(feet);
        if (pred) {
          const zx = Math.max(0, Math.min(w - zcw, pred[0] * w - zcw / 2)), zy = Math.max(0, Math.min(h - zch, pred[1] * h - zch / 2));
          const sc = rw / w;
          resample(big, rw, rh, zx * sc, zy * sc, zcw * sc, zch * sc, zow, zoh, zTensor, true);
          const zo = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', zTensor, [1, 3, IN_H, IN_W]) }))[session.outputNames[0]];
          const zr = decode(zo, zo.dims[2], { personConf: 2, ballConf: 0.08 });
          const f = zcw / zow;
          zr.balls.map(b => ({ box: [zx + b.box[0] * f, zy + b.box[1] * f, b.box[2] * f, b.box[3] * f], conf: b.conf })).filter(okBall).slice(0, 4).forEach(b => {
            const c = { x: (b.box[0] + b.box[2] / 2) / w, y: (b.box[1] + b.box[3] / 2) / h, conf: b.conf, z: 1 };
            zoomHits++;
            const dup = cands.find(q => Math.hypot(q.x - c.x, (q.y - c.y) * 0.56) < 0.008);
            if (dup) { dup.conf = Math.min(1, Math.max(dup.conf, c.conf) + 0.05); dup.z = 2; } else { cands.push(c); zoomOnly++; }
          });
        }
      }
      cands = cands.sort((a, b) => b.conf - a.conf).slice(0, 6);
      // simple online estimate of where the ball is going (only used to aim the zoom)
      if (ballMode === 'zoom') {
        let pick = null;
        if (est && k - est.k <= Math.ceil(12 / stride)) {
          const px = est.x + est.vx * (k - est.k), py = est.y + est.vy * (k - est.k);
          pick = cands.filter(c => Math.hypot(c.x - px, (c.y - py) * 0.56) < 0.06 * Math.max(1, (k - est.k) * 0.6)).sort((a, b) => b.conf - a.conf)[0];
        }
        if (!pick) pick = cands.find(c => c.conf >= 0.3);
        if (pick) {
          const dk = est ? Math.max(1, k - est.k) : 1;
          const vx = est ? (pick.x - est.x) / dk : 0, vy = est ? (pick.y - est.y) / dk : 0;
          est = { x: pick.x, y: pick.y, vx: est ? est.vx * 0.5 + vx * 0.5 : 0, vy: est ? est.vy * 0.5 + vy * 0.5 : 0, k };
        }
      }
      ballFrames.push({ k, cands, feet, cam: [camX, camY] });
      camera.push([camX, camY, camSeg, mv.zoom]);
      k++;
      if (progress && (k % 3 === 0 || k === 1)) { const el = (Date.now() - t0) / 1000; progress({ done: k, total, speed: k / el, eta: (total - k) / (k / el) }); }
    }
  } finally { reader.kill(); }
  if (!k) throw new Error('No frames could be read from the video. ' + reader.error().slice(-300));
  if (dump) fs.writeFileSync(process.env.DETDUMP, JSON.stringify({ w, h, fps, stride, start: o.start || 0, frames: dump }));
  // pieces of one player cut by a longer hide are joined; foot points smoothed with the camera movement taken out
  // 5.0: where the kit along a track changes for good, two players were mixed up as they crossed: cut there first
  const parts = cutAtKitChange(tracker.all()), raw = stitch(parts, camK, { cx: w / 2, cy: h / 2, fps, stride });
  smooth(raw, camK, w / 2, h / 2);
  const cl = teamClusters(raw), r3 = v => v && v.map(x => Math.round(x * 1000) / 1000), kitOut = k => k && k.f ? { f: r3(k.f), q: r3(k.q) } : null;
  raw.forEach(t => { t.kitAll = trackKit(t.points); t.teamOf = assignTeam(t.kitAll, cl).team; });
  // real frame times when ffmpeg reported them (variable frame rate safe), otherwise frame count / fps
  const tOf = f => Math.round(((o.start || 0) + (reader.times.length > f ? reader.times[f] : f * stride / fps)) * 1000) / 1000;
  const tracks = raw.map(t => {
    const f0 = t.points[0].frame;
    return { id: t.id, team: t.teamOf, colour: t.kitAll ? t.kitAll.shirt.map(Math.round) : null, kit: kitOut(t.kitAll),
      interrupted: !!t.cutAfter, afterCut: cutFrames.some(c => f0 >= c && f0 - c <= Math.ceil(fps / stride)),
      points: t.points.map(p => ({ t: tOf(p.frame), x: Math.round((p.fx != null ? p.fx : p.box[0] + p.box[2] / 2) / w * 10000) / 10000, y: Math.round((p.fy != null ? p.fy : p.box[1] + p.box[3]) / h * 10000) / 10000,
        conf: Math.round(p.conf * 100) / 100, box: p.box.map((v, i) => Math.round(v / (i % 2 ? h : w) * 10000) / 10000) })) };
  }).filter(t => t.points.length >= 4);
  // the ball is judged against real players only (teams A/B), not stewards or camera operators by the touchline
  const playerFeet = new Map();
  raw.forEach(t => { if (t.teamOf === 'other') return; t.points.forEach(p => { if (!playerFeet.has(p.frame)) playerFeet.set(p.frame, []); playerFeet.get(p.frame).push([(p.box[0] + p.box[2] / 2) / w, (p.box[1] + p.box[3]) / h]); }); });
  ballFrames.forEach(f => { f.feet = playerFeet.get(f.k) || []; });
  const balls = ballPath(ballFrames, stride, fps);
  if (process.env.BALLDEBUG) fs.writeFileSync(process.env.BALLDEBUG, JSON.stringify(ballFrames.map(f => ({ k: f.k, cam: f.cam, c: f.cands.map(c => [c.x, c.y, c.conf, c.wx, c.wy, c.near, c.still ? 1 : 0].map(v => Math.round(v * 1000) / 1000)) }))));
  const el = (Date.now() - t0) / 1000;
  return { ok: true, tracks, ball: balls.map(b => ({ t: tOf(b.k), x: Math.round(b.x * 10000) / 10000, y: Math.round(b.y * 10000) / 10000, conf: Math.round(b.conf * 100) / 100 })),
    // camera movement per analysed frame (picture content shift, in fractions of the frame), for carrying calibrations
    camera: camera.map((c, f) => [tOf(f), Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5, c[2], Math.round(c[3] * 1e5) / 1e5]),
    cameraCuts: cuts, cutTimes: cutFrames.map(tOf),
    clusters: cl ? cl.centres.map(c => c.map(Math.round)) : null, kits: cl ? cl.kits.map(kitOut) : null, kitCut: cl ? Math.round(cl.cut) : null, kitCuts: raw.filter(t => t.split).length,
    ballStats: { mode: ballMode, frames: k, found: balls.length, coverage: Math.round(balls.length / Math.max(1, k) * 1000) / 10, zoomHits, zoomOnly, fromZoom: balls.filter(b => b.z === 1).length, readSize: [rw, rh] },
    meta: { timing: reader.times.length >= k ? 'frame timestamps' : 'frame rate', model: path.basename(o.model), provider, closer, frames: k, stride, fps, seconds: Math.round(el * 10) / 10, framesPerSecond: Math.round(k / el * 10) / 10, detections: dets, analysisSize: [w, h], start: o.start || 0, duration: o.duration } };
}

/* ---------------------------------------------------------------- SHOT SCAN (phase 0.8)
   One fast pass over the video at low resolution: camera cuts, camera movement per shot, and the type of every
   shot from a few looks with the detector – wide (many small players, lots of grass), medium, close-up (few big
   people) or other (crowd, bench, graphics). Close-ups and other shots cannot be used for 2D tracking. */
function shotType(sample) {
  const { n, medH, maxH, green } = sample;
  if (green < 0.18) return 'other';
  if (maxH >= 0.42 || (n >= 1 && medH >= 0.24)) return 'close';
  if (n >= 4 && medH < 0.13) return 'wide';
  if (n === 0) return green > 0.5 ? 'wide' : 'other';
  return 'medium';
}
async function scan(o, progress) {
  const ort = require('onnxruntime-node');
  const fps = o.fps || 25, stride = Math.max(1, o.stride || 2), every = Math.max(0.5, o.sampleEvery || 2);
  const w = 640, h = Math.round(640 * o.srcH / o.srcW / 2) * 2;
  let { session, provider } = await createSession(ort, o.model, o.prefer);
  const reader = frameReader({ ffmpeg: o.ffmpeg, video: o.video, start: o.start || 0, duration: o.duration, stride, w, h });
  const total = Math.max(1, Math.floor((o.duration || 1) * fps / stride));
  const tensor = new Float32Array(3 * IN_W * IN_H), up = IN_W / w, uh = Math.round(h * up);
  const camera = [], cutFrames = [0], samples = [];
  let k = 0, seg = 0, lastSample = -1e9, segStart = 0, t0 = Date.now();
  const camT = new CameraTracker();
  const tAt = f => (o.start || 0) + (reader.times.length > f ? reader.times[f] : f * stride / fps);
  try {
    for (;;) {
      if (cancelled) throw new Error('cancelled');
      const frame = await reader.next();
      if (!frame) break;
      const mv = camT.push(frame, w, h);
      if (mv.cut) { seg = mv.seg; cutFrames.push(k); segStart = k; }
      camera.push([mv.cum[0], mv.cum[1], seg, mv.zoom]);
      // look at the picture: just after a cut, then every `every` seconds
      const sinceCut = k - segStart, tk = k * stride / fps;
      if (sinceCut === 2 || tk - lastSample >= every) {
        lastSample = tk;
        resample(frame, w, h, 0, 0, w, h, IN_W, uh, tensor, true);
        const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, IN_H, IN_W]) });
        const o0 = out[session.outputNames[0]];
        const people = decode(o0, o0.dims[2], { personConf: 0.35, ballConf: 2 }).people;
        const hs = people.map(d => d.box[3] / uh).sort((a, b) => a - b);
        let g = 0, n = 0; for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 3; n++; if (frame[i + 1] > 60 && frame[i + 1] > frame[i] * 1.08 && frame[i + 1] > frame[i + 2] * 1.05) g++; }
        const smp = { k, seg, n: hs.length, medH: hs.length ? hs[hs.length >> 1] : 0, maxH: hs.length ? hs[hs.length - 1] : 0, green: g / n };
        smp.type = shotType(smp); samples.push(smp);
      }
      k++;
      if (progress && (k % 15 === 0 || k === 1)) { const el = (Date.now() - t0) / 1000; progress({ done: k, total, speed: k / el, eta: (total - k) / (k / el) }); }
    }
  } finally { reader.kill(); }
  if (!k) throw new Error('No frames could be read from the video. ' + reader.error().slice(-300));
  cutFrames.push(k);
  const segments = [];
  for (let i = 0; i < cutFrames.length - 1; i++) {
    const a = cutFrames[i], b = cutFrames[i + 1], sm = samples.filter(x => x.seg === i);
    const votes = {}; sm.forEach(x => { votes[x.type] = (votes[x.type] || 0) + 1; });
    const type = Object.keys(votes).sort((p, q) => votes[q] - votes[p])[0] || 'other';
    segments.push({ seg: i, t0: Math.round(tAt(a) * 1000) / 1000, t1: Math.round((b < k ? tAt(b) : tAt(k - 1) + stride / fps) * 1000) / 1000, type,
      looks: sm.map(x => ({ t: Math.round(tAt(x.k) * 100) / 100, type: x.type, n: x.n, medH: Math.round(x.medH * 1000) / 1000, maxH: Math.round(x.maxH * 1000) / 1000, green: Math.round(x.green * 100) / 100 })) });
  }
  const el = (Date.now() - t0) / 1000;
  return { ok: true, kind: 'scan', segments,
    camera: camera.map((c, f) => [Math.round(tAt(f) * 1000) / 1000, Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5, c[2], Math.round(c[3] * 1e5) / 1e5]),
    meta: { frames: k, stride, fps, seconds: Math.round(el * 10) / 10, framesPerSecond: Math.round(k / el * 10) / 10, provider, start: o.start || 0, duration: o.duration, looks: samples.length } };
}

/* ---------------------------------------------------------------- FOLLOW ONE PLAYER (3.4)
   Manual tracking help: the analyst clicks a player once, the engine follows him frame by frame from there – a
   detector look in a window around where he should be (at the video's own resolution, so small players are seen
   better), the camera movement taken out, his kit and his motion telling him apart from team-mates – until he is
   lost, two players of the same kit overlap and it is not clear which is which, the camera cuts, he leaves the
   picture, or the next keyframe the analyst set himself is reached. The analyst checks and clicks again there. */
let followCancelled = false, followSession = null, followSessionP = null, runQ = Promise.resolve();
// one warm model for FOLLOW and the picture look (3.5); a look asked for while following waits for the running step
async function warmSession(ort, o) {
  if (followSession && followSession.model === o.model && followSession.prefer === o.prefer) return followSession;
  if (!followSessionP || followSessionP.model !== o.model || followSessionP.prefer !== o.prefer) {
    const p = createSession(ort, o.model, o.prefer).then(s => (followSession = { session: s.session, provider: s.provider, model: o.model, prefer: o.prefer }));
    followSessionP = Object.assign(p, { model: o.model, prefer: o.prefer });
    p.catch(() => { followSessionP = null; });
  }
  return followSessionP;
}
const runModel = (session, feeds) => (runQ = runQ.then(() => session.run(feeds), () => session.run(feeds)));
async function follow(o, emit) {
  const ort = require('onnxruntime-node');
  const { session } = await warmSession(ort, o);
  const fps = o.fps || 25, stride = Math.max(1, o.stride || 2), perSec = fps / stride;
  // read at the video's own size (up to 1920 wide): the window around the player is cut from it. The window is
  // shown to the model a third bigger than it is (small players are found better); the small 640 x 384 model
  // (when installed) needs a window of 480 x 288 – about four times faster than the full-size model
  const MW = o.inW || IN_W, MH = o.inH || IN_H;
  const rw = Math.min(o.srcW, 1920) & ~1, rh = Math.round(rw * o.srcH / o.srcW / 2) * 2;
  const winFor = h => { let cw = Math.min(rw, Math.max(Math.round(MW * 0.75), Math.round(h * 4.5))), ch = Math.round(cw * MH / MW); if (ch > rh) { ch = rh; cw = Math.round(ch * MW / MH); } return [cw, ch]; };
  let [cw, ch] = winFor(0);
  const maxSec = Math.max(1, Math.min(120, o.maxSec || 30));
  // start half a frame early: seeking to the exact time of the shown picture can land on the next one
  const t0 = Math.max(0, o.t - 0.5 / fps);
  const reader = frameReader({ ffmpeg: o.ffmpeg, video: o.video, start: t0, duration: maxSec, stride, w: rw, h: rh });
  const tensor = new Float32Array(3 * MW * MH), camT = new CameraTracker();
  const look = async (big, cx, cy) => {
    const zx = Math.max(0, Math.min(rw - cw, cx - cw / 2)), zy = Math.max(0, Math.min(rh - ch, cy - ch / 2));
    resample(big, rw, rh, zx, zy, cw, ch, MW, MH, tensor, true, MW, MH);
    const out = (await runModel(session, { [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, MH, MW]) }))[session.outputNames[0]];
    const f = cw / MW;
    return decode(out, out.dims[2], { personConf: 0.15, ballConf: 2 }).people
      .map(d => ({ box: [zx + d.box[0] * f, zy + d.box[1] * f, d.box[2] * f, d.box[3] * f], conf: d.conf }))
      .filter(d => d.box[3] >= 8 && grassAround(big, rw, rh, d.box) >= 0.25)
      .map(d => Object.assign(d, { kit: kitOf(big, rw, rh, d.box) }));
  };
  const feet = b => [b[0] + b[2] / 2, b[1] + b[3]];
  const tOf = k => Math.round((t0 + (reader.times.length > k ? reader.times[k] : k * stride / fps)) * 1000) / 1000;
  const pts = [], camK = [];
  let k = 0, tg = null, lost = 0, unsure = 0, reason = 'limit', sent = 0;
  const flush = force => { if (pts.length - sent >= 4 || (force && pts.length > sent)) { emit({ type: 'fpoints', points: pts.slice(sent) }); sent = pts.length; } };
  try {
    for (;;) {
      if (followCancelled) { reason = 'stopped'; break; }
      const big = await reader.next();
      if (!big) { reason = k ? 'end' : 'noframes'; break; }
      const mv = camT.push(big, rw, rh), t = tOf(k);
      camK.push([t, mv.cum[0], mv.cum[1], mv.seg, mv.zoom]);
      if (k && mv.cut) { reason = 'cut'; break; }
      if (o.stopAt != null && k && t >= o.stopAt - 0.02) { reason = 'keyframe'; break; }
      if (!tg) {
        // the click: the player whose feet are nearest (snaps the point onto his feet)
        const cx = o.x * rw, cy = o.y * rh;
        const ds = (await look(big, cx, cy - ch * 0.15)).map(d => { const f = feet(d.box); return { d, dist: Math.hypot(f[0] - cx, (f[1] - cy) * 1.3) / Math.max(d.box[3], 12) }; })
          .filter(x => x.dist < 0.9).sort((a, b) => a.dist - b.dist);
        if (!ds.length) { reason = 'noplayer'; break; }
        const d = ds[0].d, f = feet(d.box);
        tg = { kx: new Kal(f[0]), ky: new Kal(f[1]), h: d.box[3], w: d.box[2], kit: d.kit };
        pts.push({ t, x: f[0] / rw, y: f[1] / rh, conf: Math.round(d.conf * 100) / 100, box: d.box.map((v, i) => v / (i % 2 ? rh : rw)), k });
        k++; continue;
      }
      // predict with the camera movement taken out
      const sx = (mv.zs - 1) * (tg.kx.x - rw / 2) + mv.dx * rw, sy = (mv.zs - 1) * (tg.ky.x - rh / 2) + mv.dy * rh;
      if (lost || unsure) { tg.kx.v *= 0.85; tg.ky.v *= 0.85; }
      tg.kx.predict(0.035 * tg.h, sx); tg.ky.predict(0.03 * tg.h, sy); tg.h *= mv.zs; tg.w *= mv.zs;
      const px = tg.kx.x, py = tg.ky.x, h = tg.h;
      if (px < -h * 0.3 || px > rw + h * 0.3 || py < h * 0.3 || py > rh + h * 0.4) { reason = 'out'; break; }
      [cw, ch] = winFor(h);
      const ds = await look(big, px, py - h * 0.5);
      const gone = lost + unsure;
      const cand = ds.map(d => {
        const f = feet(d.box), ex = f[0] - px, ey = f[1] - py;
        const s1 = Math.sqrt(tg.kx.P[0][0]) + 0.12 * h, s2 = Math.sqrt(tg.ky.P[0][0]) + 0.1 * h;
        const md = Math.hypot(ex / s1, ey / s2), lim = 3.2 * (gone > 1 ? 1.3 : 1);
        if (md > lim) return null;
        if (gone > 2 && Math.hypot(ex, ey * 1.3) > h * (0.6 + 2.5 * (gone - 1) / perSec)) return null;
        const hr = d.box[3] / h; if (hr > 1.9 || hr < 0.5) return null;
        const kd = kitDist(tg.kit, d.kit); if (kd != null && kd > (gone > 2 ? 56 : 80)) return null;
        return { d, f, kd, c: md / lim + (kd != null ? 0.6 * kd / 80 : 0.45) + 0.2 * Math.abs(Math.log(hr)) };
      }).filter(Boolean).sort((a, b) => a.c - b.c);
      const best = cand[0], second = cand[1];
      // two players of the same kit on top of each other and nothing to tell them apart: wait (keep predicting)
      const amb = best && second && second.c - best.c < 0.18 && (best.kd == null || second.kd == null || kitDist(best.d.kit, second.d.kit) < 45) &&
        Math.hypot(best.f[0] - second.f[0], best.f[1] - second.f[1]) < h * 0.9;
      if (best && !amb) {
        const r = Math.max(1.2, 0.06 * h);
        tg.kx.update(best.f[0], r); tg.ky.update(best.f[1], r * 0.8);
        tg.h = tg.h * 0.7 + best.d.box[3] * 0.3; tg.w = tg.w * 0.7 + best.d.box[2] * 0.3;
        if (best.d.kit) tg.kit = kitBlend(tg.kit, best.d.kit);
        // after a moment of doubt the first sure point is marked, so it is easy to check
        pts.push({ t, x: best.f[0] / rw, y: best.f[1] / rh, conf: Math.round(best.d.conf * 100) / 100, box: best.d.box.map((v, i) => v / (i % 2 ? rh : rw)), k, check: gone > 2 ? 1 : undefined });
        lost = 0; unsure = 0;
      } else if (amb) { if (++unsure > Math.max(3, Math.round(0.6 * perSec))) { reason = 'unsure'; break; } }
      else if (++lost > Math.max(4, Math.round(0.8 * perSec))) { reason = 'lost'; break; }
      flush(false);
      k++;
      if (k % 6 === 0) emit({ type: 'fprogress', t });
    }
  } finally { reader.kill(); }
  // smooth the foot points with the camera movement taken out (as in the full analysis)
  if (pts.length > 2) {
    const W = (kk, x, y) => { const c = camK[kk]; return [0.5 + (x - 0.5 - c[1]) / c[4], 0.5 + (y - 0.5 - c[2]) / c[4]]; };
    const F = (kk, X, Y) => { const c = camK[kk]; return [0.5 + c[4] * (X - 0.5) + c[1], 0.5 + c[4] * (Y - 0.5) + c[2]]; };
    const w = pts.map(p => W(p.k, p.x, p.y));
    pts.forEach((p, i) => {
      let sx = 0, sy = 0, sw = 0;
      for (let j = -2; j <= 2; j++) { const q = pts[i + j]; if (!q || Math.abs(q.k - p.k) > Math.abs(j) + 1) continue; const g = j === 0 ? 3 : Math.abs(j) === 1 ? 2 : 1; sx += w[i + j][0] * g; sy += w[i + j][1] * g; sw += g; }
      if (i === 0) return;   // the clicked frame stays where the player's feet are
      const s = F(p.k, sx / sw, sy / sw); p.sx = s[0]; p.sy = s[1];
    });
  }
  return { ok: true, reason, points: pts.map(p => ({ t: p.t, x: Math.round((p.sx != null ? p.sx : p.x) * 10000) / 10000, y: Math.round((p.sy != null ? p.sy : p.y) * 10000) / 10000, conf: p.conf, check: p.check })),
    last: pts.length ? pts[pts.length - 1].t : null, camera: camK, provider: followSession.provider, frames: k };
}

/* ---------------------------------------------------------------- FOLLOW THE CHOSEN PLAYERS (4.0)
   The analyst clicks the 2 – 8 players he wants (not everyone): one pass over the video follows all of them at once –
   the frames are read once, a detector look in a window around each player (or one window round a group of players
   standing close), the camera movement taken out, each detection given to one player only (the best match first;
   kit, motion and size tell team-mates apart). A player who is lost, or overlaps a team-mate of the same kit for too
   long, stops on his own (the others go on); a camera cut stops all. */
async function followMany(o, emit) {
  const ort = require('onnxruntime-node');
  const { session } = await warmSession(ort, o);
  const fps = o.fps || 25, stride = Math.max(1, o.stride || 2), perSec = fps / stride;
  const MW = o.inW || IN_W, MH = o.inH || IN_H;
  const rw = Math.min(o.srcW, 1920) & ~1, rh = Math.round(rw * o.srcH / o.srcW / 2) * 2;
  const maxSec = Math.max(1, Math.min(600, o.maxSec || 30));
  const t0 = Math.max(0, o.t - 0.5 / fps);
  const reader = frameReader({ ffmpeg: o.ffmpeg, video: o.video, start: t0, duration: maxSec, stride, w: rw, h: rh });
  const tensor = new Float32Array(3 * MW * MH), camT = new CameraTracker();
  const feet = b => [b[0] + b[2] / 2, b[1] + b[3]];
  // one detector look at a window of the frame (x0, y0, w, h in frame pixels), shown to the model at its own size
  const look = async (big, zx, zy, cw, ch) => {
    zx = Math.max(0, Math.min(rw - cw, Math.round(zx))); zy = Math.max(0, Math.min(rh - ch, Math.round(zy)));
    resample(big, rw, rh, zx, zy, cw, ch, MW, MH, tensor, true, MW, MH);
    const out = (await runModel(session, { [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, MH, MW]) }))[session.outputNames[0]];
    const f = cw / MW;
    return decode(out, out.dims[2], { personConf: 0.15, ballConf: 2 }).people
      .map(d => ({ box: [zx + d.box[0] * f, zy + d.box[1] * f, d.box[2] * f, d.box[3] * f], conf: d.conf }))
      .filter(d => d.box[3] >= 8 && grassAround(big, rw, rh, d.box) >= 0.25);
  };
  // windows covering every live player: players standing close share one window (no smaller than the model wants)
  const windows = items => {
    const left = items.slice().sort((a, b) => a.x - b.x), out = [];
    while (left.length) {
      const g = [left.shift()];
      const box = () => { const x0 = Math.min(...g.map(q => q.x - q.h * 1.6)), x1 = Math.max(...g.map(q => q.x + q.h * 1.6)), y0 = Math.min(...g.map(q => q.y - q.h * 2.2)), y1 = Math.max(...g.map(q => q.y + q.h * 0.8)); return [x0, y0, x1, y1]; };
      const fits = b => { const hmin = Math.min(...g.map(q => q.h)), lim = Math.max(MW * 0.75, hmin * 4.5) * 1.6; return b[2] - b[0] <= Math.min(rw, lim) && b[3] - b[1] <= Math.min(rh, lim * MH / MW); };
      for (let i = 0; i < left.length;) { g.push(left[i]); if (fits(box())) left.splice(i, 1); else { g.pop(); i++; } }
      const b = box(), hmin = Math.min(...g.map(q => q.h));
      let cw = Math.max(Math.round(MW * 0.75), Math.round(hmin * 4.5), b[2] - b[0], (b[3] - b[1]) * MW / MH), ch = Math.round(cw * MH / MW);
      if (cw > rw) { cw = rw; ch = Math.round(cw * MH / MW); } if (ch > rh) { ch = rh; cw = Math.round(ch * MW / MH); }
      out.push({ x: (b[0] + b[2]) / 2 - cw / 2, y: (b[1] + b[3]) / 2 - ch / 2, cw, ch });
    }
    return out;
  };
  const tOf = k => Math.round((t0 + (reader.times.length > k ? reader.times[k] : k * stride / fps)) * 1000) / 1000;
  const seeds = (o.seeds || []).slice(0, 12), T = seeds.map(sd => ({ id: sd.id, seed: sd, tg: null, pts: [], lost: 0, unsure: 0, done: null, sent: 0 }));
  const camK = [];
  let k = 0, reason = 'limit';
  const flush = force => {
    const batch = {};
    T.forEach(q => { if (q.pts.length - q.sent >= 4 || (force && q.pts.length > q.sent)) { batch[q.id] = q.pts.slice(q.sent); q.sent = q.pts.length; } });
    if (Object.keys(batch).length) emit({ type: 'mpoints', points: batch });
  };
  try {
    for (;;) {
      if (followCancelled) { reason = 'stopped'; break; }
      const big = await reader.next();
      if (!big) { reason = k ? 'end' : 'noframes'; break; }
      const mv = camT.push(big, rw, rh), t = tOf(k);
      camK.push([t, mv.cum[0], mv.cum[1], mv.seg, mv.zoom]);
      if (k && mv.cut) { reason = 'cut'; break; }
      const live = T.filter(q => !q.done);
      if (!live.length) { reason = 'alldone'; break; }
      if (!k) {
        // the clicks: each one gets the person whose feet are nearest (one person for one click)
        const pts = live.map(q => ({ q, x: q.seed.x * rw, y: q.seed.y * rh, h: Math.max(30, rh * 0.06) }));
        let dets = [];
        for (const w of windows(pts)) dets = dets.concat(await look(big, w.x, w.y, w.cw, w.ch));
        const pairs = [];
        pts.forEach(p => dets.forEach((d, j) => { const f = feet(d.box), dist = Math.hypot(f[0] - p.x, (f[1] - p.y) * 1.3) / Math.max(d.box[3], 12); if (dist < 0.9) pairs.push({ p, j, dist }); }));
        pairs.sort((a, b) => a.dist - b.dist);
        const usedD = new Set(), usedP = new Set();
        pairs.forEach(({ p, j }) => {
          if (usedD.has(j) || usedP.has(p.q)) return; usedD.add(j); usedP.add(p.q);
          const d = dets[j], f = feet(d.box);
          p.q.tg = { kx: new Kal(f[0]), ky: new Kal(f[1]), h: d.box[3], w: d.box[2], kit: kitOf(big, rw, rh, d.box) };
          p.q.pts.push({ t, x: f[0] / rw, y: f[1] / rh, conf: Math.round(d.conf * 100) / 100, k });
        });
        pts.forEach(p => { if (!p.q.tg) p.q.done = { reason: 'noplayer', t }; });
        k++; flush(false); continue;
      }
      // predict every live player with the camera movement taken out
      const act = live.filter(q => q.tg);
      act.forEach(q => {
        const tg = q.tg, sx = (mv.zs - 1) * (tg.kx.x - rw / 2) + mv.dx * rw, sy = (mv.zs - 1) * (tg.ky.x - rh / 2) + mv.dy * rh;
        if (q.lost || q.unsure) { tg.kx.v *= 0.85; tg.ky.v *= 0.85; }
        tg.kx.predict(0.035 * tg.h, sx); tg.ky.predict(0.03 * tg.h, sy); tg.h *= mv.zs; tg.w *= mv.zs;
        if (tg.kx.x < -tg.h * 0.3 || tg.kx.x > rw + tg.h * 0.3 || tg.ky.x < tg.h * 0.3 || tg.ky.x > rh + tg.h * 0.4) q.done = { reason: 'out', t };
      });
      const run = act.filter(q => !q.done);
      if (!run.length) { k++; continue; }
      let dets = [];
      for (const w of windows(run.map(q => ({ x: q.tg.kx.x, y: q.tg.ky.x, h: q.tg.h })))) dets = dets.concat(await look(big, w.x, w.y, w.cw, w.ch));
      // the same person seen twice (two overlapping windows): keep one
      dets = dets.filter((d, i) => !dets.some((e, j) => j < i && Math.hypot(feet(d.box)[0] - feet(e.box)[0], feet(d.box)[1] - feet(e.box)[1]) < Math.max(3, d.box[3] * 0.12)));
      dets.forEach(d => { d.kit = kitOf(big, rw, rh, d.box); });
      // every possible pair (player, detection) with its cost; the cheapest pairs first, each detection used once
      const cand = new Map(), pairs = [];
      run.forEach(q => {
        const tg = q.tg, h = tg.h, gone = q.lost + q.unsure, px = tg.kx.x, py = tg.ky.x;
        const list = dets.map((d, j) => {
          const f = feet(d.box), ex = f[0] - px, ey = f[1] - py;
          const s1 = Math.sqrt(tg.kx.P[0][0]) + 0.12 * h, s2 = Math.sqrt(tg.ky.P[0][0]) + 0.1 * h;
          const md = Math.hypot(ex / s1, ey / s2), lim = 3.2 * (gone > 1 ? 1.3 : 1);
          if (md > lim) return null;
          if (gone > 2 && Math.hypot(ex, ey * 1.3) > h * (0.6 + 2.5 * (gone - 1) / perSec)) return null;
          const hr = d.box[3] / h; if (hr > 1.9 || hr < 0.5) return null;
          const kd = kitDist(tg.kit, d.kit); if (kd != null && kd > (gone > 2 ? 56 : 80)) return null;
          return { q, j, d, f, kd, c: md / lim + (kd != null ? 0.6 * kd / 80 : 0.45) + 0.2 * Math.abs(Math.log(hr)) };
        }).filter(Boolean).sort((a, b) => a.c - b.c);
        cand.set(q, list); list.forEach(x => pairs.push(x));
      });
      pairs.sort((a, b) => a.c - b.c);
      const usedD = new Set(), got = new Map();
      pairs.forEach(x => { if (usedD.has(x.j) || got.has(x.q)) return; usedD.add(x.j); got.set(x.q, x); });
      run.forEach(q => {
        const tg = q.tg, h = tg.h, best = got.get(q), list = cand.get(q) || [], gone = q.lost + q.unsure;
        // a second, nearly as good candidate of the same kit right next to him: not sure who is who – wait
        const second = best ? list.find(x => x !== best && !usedD.has(x.j)) || list.find(x => x !== best) : null;
        const amb = best && second && second.c - best.c < 0.18 && (best.kd == null || second.kd == null || kitDist(best.d.kit, second.d.kit) < 45) && Math.hypot(best.f[0] - second.f[0], best.f[1] - second.f[1]) < h * 0.9;
        if (best && !amb) {
          const r = Math.max(1.2, 0.06 * h);
          tg.kx.update(best.f[0], r); tg.ky.update(best.f[1], r * 0.8);
          tg.h = tg.h * 0.7 + best.d.box[3] * 0.3; tg.w = tg.w * 0.7 + best.d.box[2] * 0.3;
          if (best.d.kit) tg.kit = kitBlend(tg.kit, best.d.kit);
          q.pts.push({ t, x: best.f[0] / rw, y: best.f[1] / rh, conf: Math.round(best.d.conf * 100) / 100, k, check: gone > 2 ? 1 : undefined });
          q.lost = 0; q.unsure = 0;
        } else if (amb) { if (++q.unsure > Math.max(3, Math.round(0.6 * perSec))) q.done = { reason: 'unsure', t }; }
        else if (++q.lost > Math.max(4, Math.round(0.8 * perSec))) q.done = { reason: 'lost', t };
      });
      flush(false);
      k++;
      if (k % 6 === 0) emit({ type: 'mprogress', t, live: T.filter(q => !q.done).length });
    }
  } finally { reader.kill(); }
  flush(true);
  // the foot points smoothed with the camera movement taken out (as in FOLLOW)
  const W = (kk, x, y) => { const c = camK[kk]; return [0.5 + (x - 0.5 - c[1]) / c[4], 0.5 + (y - 0.5 - c[2]) / c[4]]; };
  const F = (kk, X, Y) => { const c = camK[kk]; return [0.5 + c[4] * (X - 0.5) + c[1], 0.5 + c[4] * (Y - 0.5) + c[2]]; };
  const targets = T.map(q => {
    const pts = q.pts;
    if (pts.length > 2) {
      const w = pts.map(p => W(p.k, p.x, p.y));
      pts.forEach((p, i) => {
        if (i === 0) return;
        let sx = 0, sy = 0, sw = 0;
        for (let j = -2; j <= 2; j++) { const r = pts[i + j]; if (!r || Math.abs(r.k - p.k) > Math.abs(j) + 1) continue; const g = j === 0 ? 3 : Math.abs(j) === 1 ? 2 : 1; sx += w[i + j][0] * g; sy += w[i + j][1] * g; sw += g; }
        const sm = F(p.k, sx / sw, sy / sw); p.sx = sm[0]; p.sy = sm[1];
      });
    }
    return { id: q.id, reason: q.done ? q.done.reason : reason === 'alldone' ? 'end' : reason, last: pts.length ? pts[pts.length - 1].t : null,
      points: pts.map(p => ({ t: p.t, x: Math.round((p.sx != null ? p.sx : p.x) * 10000) / 10000, y: Math.round((p.sy != null ? p.sy : p.y) * 10000) / 10000, conf: p.conf, check: p.check })) };
  });
  return { ok: true, reason, targets, camera: camK, provider: followSession.provider, frames: k };
}

/* ---------------------------------------------------------------- PLAYERS ON ONE PICTURE (3.5)
   For drawing (and tracking by hand) the analyst sees a box on every person on the pitch in the picture that is on
   the screen – the window sends that picture itself, so the boxes belong to exactly that frame. It is looked at in
   overlapping tiles (small players far away are found much better) plus once as a whole (players close to the
   camera, bigger than a tile's overlap). Shares the warm model of FOLLOW. */
async function detectFrame(o) {
  const ort = require('onnxruntime-node');
  const { session } = await warmSession(ort, o), t0 = Date.now();
  const MW = o.inW || IN_W, MH = o.inH || IN_H, w = o.w, h = o.h, src = o.pixels;
  // the window sends RGBA (a canvas); the model helpers read RGB
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0, j = 0; i < w * h * 4; i += 4, j += 3) { rgb[j] = src[i]; rgb[j + 1] = src[i + 1]; rgb[j + 2] = src[i + 2]; }
  const tensor = new Float32Array(3 * MW * MH), tiles = [];
  // tiles a little more than half the picture wide (the model's shape), side by side and above each other
  if (w > MW * 1.2) {
    let cw = Math.round(w * 0.56), ch = Math.round(cw * MH / MW);
    if (ch > h) { ch = h; cw = Math.round(ch * MW / MH); }
    const nx = Math.max(1, Math.ceil((w - cw) / (cw * 0.8)) + 1), ny = Math.max(1, Math.ceil((h - ch) / (ch * 0.8)) + 1);
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++)
      tiles.push([nx > 1 ? Math.round((w - cw) * ix / (nx - 1)) : 0, ny > 1 ? Math.round((h - ch) * iy / (ny - 1)) : 0, Math.min(cw, w), Math.min(ch, h), true]);
  }
  tiles.push([0, 0, w, h, false]);
  let all = [];
  const whole = [];
  for (const [zx, zy, cw, ch, cut] of tiles) {
    resample(rgb, w, h, zx, zy, cw, ch, MW, MH, tensor, true, MW, MH);
    const out = (await runModel(session, { [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, MH, MW]) }))[session.outputNames[0]];
    const fx = cw / MW, fy = ch / MH;
    decode(out, out.dims[2], { personConf: 0.2, ballConf: 2 }).people.forEach(d => {
      const box = [zx + d.box[0] * fx, zy + d.box[1] * fy, d.box[2] * fx, d.box[3] * fy];
      // a person cut by the edge of a tile (not of the picture) is whole in another tile or in the full look
      if (cut && ((box[0] < zx + 2 && zx > 0) || (box[1] < zy + 2 && zy > 0) || (box[0] + box[2] > zx + cw - 2 && zx + cw < w) || (box[1] + box[3] > zy + ch - 2 && zy + ch < h))) return;
      (cut ? all : whole).push({ box, conf: d.conf });
    });
  }
  // the whole picture at low resolution often puts one box round two players standing close: its boxes are only
  // added where the closer looks found nobody (big players near the camera, cut by every tile)
  const ovl = (a, b) => { const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]), x2 = Math.min(a[0] + a[2], b[0] + b[2]), y2 = Math.min(a[1] + a[3], b[1] + b[3]); return Math.max(0, x2 - x1) * Math.max(0, y2 - y1); };
  if (tiles.length > 1) whole.forEach(d => { if (!all.some(e => ovl(d.box, e.box) > 0.3 * e.box[2] * e.box[3])) all.push(d); });
  else all = whole;
  all = nms(all, 0.45).filter(d => d.box[3] >= 10 && grassAround(rgb, w, h, d.box) >= 0.2);
  // a box that holds two others (two players in one box) goes
  all = all.filter(d => all.filter(e => e !== d && ovl(d.box, e.box) > 0.75 * e.box[2] * e.box[3]).length < 2);
  return { ok: true, w, h, ms: Date.now() - t0, tiles: tiles.length, provider: followSession.provider,
    boxes: all.map(d => { const k = kitOf(rgb, w, h, d.box);
      return { x: d.box[0] / w, y: d.box[1] / h, w: d.box[2] / w, h: d.box[3] / h, conf: Math.round(d.conf * 100) / 100, shirt: k ? k.shirt.map(Math.round) : null, kit: k && k.f ? { f: k.f.map(v => Math.round(v * 1e3) / 1e3), q: k.q && k.q.map(v => Math.round(v * 1e3) / 1e3) } : null }; }) };
}

// Electron background process
if (process.parentPort) {
  process.parentPort.on('message', async e => {
    const m = e.data || {};
    if (m.cmd === 'cancel') { cancelled = true; return; }
    if (m.cmd === 'fcancel') { followCancelled = true; return; }
    if (m.cmd === 'detect') {
      try { const r = await detectFrame(m.opts); process.parentPort.postMessage({ type: 'ddone', id: m.id, result: r }); }
      catch (err) { process.parentPort.postMessage({ type: 'ddone', id: m.id, result: { ok: false, error: String(err && err.message || err) } }); }
      return;
    }
    if (m.cmd === 'followMany') {
      followCancelled = false;
      try { const r = await followMany(m.opts, x => process.parentPort.postMessage(x)); process.parentPort.postMessage({ type: 'mdone', result: r }); }
      catch (err) { process.parentPort.postMessage({ type: 'mdone', result: { ok: false, error: String(err && err.message || err) } }); }
      return;
    }
    if (m.cmd === 'follow') {
      followCancelled = false;
      try { const r = await follow(m.opts, x => process.parentPort.postMessage(x)); process.parentPort.postMessage({ type: 'fdone', result: r }); }
      catch (err) { process.parentPort.postMessage({ type: 'fdone', result: { ok: false, error: String(err && err.message || err) } }); }
      return;
    }
    if (m.cmd === 'scan') {
      cancelled = false;
      try { const r = await scan(m.opts, p => process.parentPort.postMessage({ type: 'progress', ...p })); process.parentPort.postMessage({ type: 'result', result: r }); }
      catch (err) { process.parentPort.postMessage({ type: 'error', error: cancelled ? 'cancelled' : String(err && err.message || err) }); }
      return;
    }
    if (m.cmd === 'run') {
      cancelled = false;
      try { const r = await analyse(m.opts, p => process.parentPort.postMessage({ type: 'progress', ...p })); process.parentPort.postMessage({ type: 'result', result: r }); }
      catch (err) { process.parentPort.postMessage({ type: 'error', error: cancelled ? 'cancelled' : String(err && err.message || err) }); }
    }
  });
} else if (require.main === module) {
  // command line test
  const [video, out, start = '0', duration = '', model = path.join(__dirname, 'models', 'yolo11s.onnx'), stride = '1', ball = 'normal'] = process.argv.slice(2);
  const { execFileSync } = require('child_process');
  const ff = process.env.FFMPEG || 'ffmpeg';
  let info = '';
  try { execFileSync(ff, ['-hide_banner', '-i', video]); } catch (e) { info = String(e.stderr || ''); }
  const wh = /, (\d{2,5})x(\d{2,5})[ ,\[]/.exec(info), fpsm = /([\d.]+) fps/.exec(info), dm = /Duration: (\d+):(\d+):([\d.]+)/.exec(info);
  const dur = duration ? Number(duration) : (dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + Number(dm[3]) : 10);
  if (process.env.DETECT) {   // DETECT=1: the boxes on the picture at <start> (as the window asks for them)
    const W = Math.min(Number(wh[1]), 1920) & ~1, H = Math.round(W * Number(wh[2]) / Number(wh[1]) / 2) * 2;
    const raw = execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-ss', String(start), '-i', video, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { maxBuffer: 64 << 20 });
    const small = /_640/.test(model);
    detectFrame({ pixels: raw, w: W, h: H, model, inW: small ? 640 : 1280, inH: small ? 384 : 736 })
      .then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.error(`${r.boxes.length} people in ${r.ms} ms (${r.tiles} looks, ${r.provider})`); })
      .catch(e => { console.error('FAILED', e); process.exit(1); });
  } else if (process.env.FOLLOW) {   // FOLLOW=x,y (feet, fractions of the frame) [STOPAT=t]
    const [fx, fy] = process.env.FOLLOW.split(',').map(Number);
    follow({ ffmpeg: ff, video, t: Number(start), x: fx, y: fy, maxSec: dur, inW: /_640/.test(model) ? 640 : 1280, inH: /_640/.test(model) ? 384 : 736, srcW: Number(wh[1]), srcH: Number(wh[2]), fps: Number(fpsm[1]), model, stride: Number(stride), stopAt: process.env.STOPAT ? Number(process.env.STOPAT) : null },
      m => { if (m.type === 'fpoints') process.stderr.write(`\r${m.points[m.points.length - 1].t.toFixed(2)} s   `); })
      .then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.error(`\n${r.reason} after ${r.frames} frames, ${r.points.length} points, last ${r.last}`); })
      .catch(e => { console.error('FAILED', e); process.exit(1); });
  } else if (process.env.MANY) {   // MANY=x,y;x,y;… (feet of the chosen players, fractions of the frame)
    const seeds = process.env.MANY.split(';').map((q, i) => { const [x, y] = q.split(',').map(Number); return { id: 'p' + (i + 1), x, y }; });
    followMany({ ffmpeg: ff, video, t: Number(start), seeds, maxSec: dur, inW: /_640/.test(model) ? 640 : 1280, inH: /_640/.test(model) ? 384 : 736, srcW: Number(wh[1]), srcH: Number(wh[2]), fps: Number(fpsm[1]), model, stride: Number(stride) },
      m => { if (m.type === 'mprogress') process.stderr.write(`\r${m.t.toFixed(2)} s, ${m.live} live   `); })
      .then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.error(`\n${r.reason} after ${r.frames} frames: ` + r.targets.map(q => `${q.id} ${q.reason} ${q.points.length} pts last ${q.last}`).join(' | ')); })
      .catch(e => { console.error('FAILED', e); process.exit(1); });
  } else if (process.env.SCAN) {
    scan({ ffmpeg: ff, video, start: Number(start), duration: dur, srcW: Number(wh[1]), srcH: Number(wh[2]), fps: Number(fpsm[1]), model, stride: Number(stride) },
      p => process.stderr.write(`\r${p.done}/${p.total} frames  ${p.speed.toFixed(1)} f/s   `))
      .then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.error('\n' + JSON.stringify(r.meta)); r.segments.forEach(sg => console.error(`${sg.t0.toFixed(2)}–${sg.t1.toFixed(2)} ${sg.type}  ` + sg.looks.map(l => `${l.type}(n${l.n} med${l.medH} max${l.maxH} g${l.green})`).join(' '))); })
      .catch(e => { console.error('FAILED', e); process.exit(1); });
  } else
  analyse({ ffmpeg: ff, video, start: Number(start), duration: dur, srcW: Number(wh[1]), srcH: Number(wh[2]), fps: Number(fpsm[1]), model, stride: Number(stride), ball, closer: !!process.env.CLOSER },
    p => process.stderr.write(`\r${p.done}/${p.total} frames  ${p.speed.toFixed(1)} f/s  eta ${Math.round(p.eta)}s   `))
    .then(r => { fs.writeFileSync(out, JSON.stringify(r)); console.error('\n' + JSON.stringify(r.meta) + '\ntracks: ' + r.tracks.length + ' (A ' + r.tracks.filter(t => t.team === 'A').length + ', B ' + r.tracks.filter(t => t.team === 'B').length + ', other ' + r.tracks.filter(t => t.team === 'other').length + ') ball points: ' + r.ball.length + ' clusters ' + JSON.stringify(r.clusters) + '\nball ' + JSON.stringify(r.ballStats)); })
    .catch(e => { console.error('FAILED', e); process.exit(1); });
}

module.exports = { analyse, scan, follow, followMany, detectFrame, shotType };
