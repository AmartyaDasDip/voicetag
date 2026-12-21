/* TACTIQ ANALYST – annotation effects of 3.5 (after LiveTag.Pro, in our own style).
   · Players in front (video keying): what lies on the grass – rings, lines, zones, arrows – is cut away where a
     player stands, so he is in front of it, as on TV.
   · ◎ Ring (shape, two colours, glow, a marker over the head) · 🖍 Highlight (his outline glows) · 🔍 Magnifier
     · ⚡ Speed (km/h, live) · 👻 Ghost (where he should be) · 👁 Vision cone · ↗ Arrow (pass / run: curved,
     dashed, wavy, in the air)
   · lines between players as a band on the grass, with a light wall, rings and the gaps in metres
   · ⚙ style of the selected annotation
   The picture itself is needed for some of it (keying, highlight, magnifier, ghost): live it is the video on the
   screen, in a saved video a hidden copy of the video is moved to each frame. */
'use strict';
const AFX = { layers: {}, vid: null, vidSrc: '' };

/* ---------------------------------------------------------------- style options of each kind */
const ANN_OPTS = {
  ring: [
    { k: 'shape', label: 'Shape', type: 'sel', def: 'circle', choices: [['circle', '◯ circle'], ['square', '□ square'], ['diamond', '◇ diamond'], ['triangle', '△ triangle'], ['hex', '⬡ hexagon']] },
    { k: 'size', label: 'Size', type: 'sel', def: 1, choices: [[0.7, 'small'], [1, 'normal'], [1.4, 'big']] },
    { k: 'pointer', label: 'Over the head', type: 'sel', def: 'arrow', choices: [['arrow', '▼ marker'], ['name', 'name'], ['number', 'number'], ['none', 'nothing']] },
    { k: 'col2', label: 'Second colour', type: 'col', def: '#ffffff' },
    { k: 'pulse', label: 'Pulse', type: 'bool', def: true }
  ],
  glow: [
    { k: 'strength', label: 'Glow', type: 'sel', def: 1, choices: [[0.6, 'soft'], [1, 'normal'], [1.6, 'strong']] },
    { k: 'tint', label: 'Colour him in', type: 'bool', def: true },
    { k: 'ring', label: 'Ring at the feet', type: 'bool', def: true }
  ],
  lens: [
    { k: 'size', label: 'Size', type: 'sel', def: 1, choices: [[0.75, 'small'], [1, 'normal'], [1.35, 'big']] },
    { k: 'zoom', label: 'Zoom', type: 'sel', def: 0, choices: [[0, 'fit the player'], [2, '2×'], [3, '3×'], [4, '4×']] },
    { k: 'side', label: 'Where', type: 'sel', def: 'auto', choices: [['auto', 'automatic'], ['ne', '↗ above right'], ['nw', '↖ above left'], ['se', '↘ below right'], ['sw', '↙ below left']] },
    { k: 'label', label: 'Name under it', type: 'bool', def: true }
  ],
  speed: [
    { k: 'unit', label: 'Unit', type: 'sel', def: 'kmh', choices: [['kmh', 'km/h'], ['ms', 'm/s'], ['mph', 'mph']] },
    { k: 'max', label: 'Show the top speed', type: 'bool', def: true }
  ],
  ghost: [
    { k: 'arrow', label: 'Arrow to him', type: 'bool', def: true },
    { k: 'tint', label: 'Coloured', type: 'bool', def: true }
  ],
  vision: [
    { k: 'angle', label: 'Width', type: 'sel', def: 36, choices: [[20, 'narrow'], [36, 'normal'], [60, 'wide']] },
    { k: 'len', label: 'Length', type: 'sel', def: 0, choices: [[0, 'to the target'], [15, '15 m'], [30, '30 m']] }
  ],
  arrow: [
    { k: 'style', label: 'Line', type: 'sel', def: 'solid', choices: [['solid', '━ solid'], ['dashed', '┅ dashed'], ['wavy', '〰 wavy (dribble)'], ['double', '═ double']] },
    { k: 'curve', label: 'Curve', type: 'sel', def: 0, choices: [[-0.6, '↶ strong left'], [-0.3, '↶ left'], [0, 'straight'], [0.3, 'right ↷'], [0.6, 'strong right ↷']] },
    { k: 'lift', label: 'Height', type: 'sel', def: 0, choices: [[0, 'on the grass'], [3, 'in the air (pass)'], [8, 'high (long ball)']] },
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.7, 'thin'], [1, 'normal'], [1.5, 'thick']] },
    { k: 'meters', label: 'Length in metres', type: 'bool', def: false }
  ],
  chain: [
    { k: 'band', label: 'Band on the grass', type: 'bool', def: true },
    { k: 'wall', label: 'Light wall', type: 'bool', def: false },
    { k: 'rings', label: 'Rings at the players', type: 'bool', def: true },
    { k: 'labels', label: 'Gaps in metres', type: 'bool', def: true },
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.6, 'thin'], [1, 'normal'], [1.6, 'wide']] }
  ],
  spot: [{ k: 'beam', label: 'Beam of light', type: 'bool', def: true }],
  zoom: [
    { k: 'zoom', label: 'How close', type: 'sel', def: 2, choices: [[1.5, '1.5×'], [2, '2×'], [2.5, '2.5×'], [3, '3×']] },
    { k: 'ease', label: 'Zoom in / out over', type: 'sel', def: 0.8, choices: [[0.4, '0.4 s'], [0.8, '0.8 s'], [1.5, '1.5 s']] }
  ]
};
ANN_OPTS.link = ANN_OPTS.chain.map(o => o.k === 'band' ? Object.assign({}, o, { def: false }) : o);
ANN_OPTS.backline = ANN_OPTS.chain;
// an option of an annotation (its own value or the default)
function annOpt(a, k) {
  if (a.opt && a.opt[k] !== undefined) return a.opt[k];
  const o = (ANN_OPTS[a.type] || []).find(x => x.k === k);
  return o ? o.def : undefined;
}

/* ---------------------------------------------------------------- helpers */
function afxLayer(k, w, h, read) {
  let c = AFX.layers[k];
  if (!c) { c = AFX.layers[k] = document.createElement('canvas'); if (read) c.getContext('2d', { willReadFrequently: true }); }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
}
const annKeyOn = () => TR.settings.annKey !== false;
const frameW = f => f ? (f.videoWidth || f.width || 0) : 0, frameH = f => f ? (f.videoHeight || f.height || 0) : 0;
// is this pixel grass? (generous: shadowed and sunlit grass, the green of the stripes)
const afxGrass = (r, g, b) => g > 42 && g > r * 1.1 && g > b * 1.03;
// the picture for a saved video: a hidden copy of the video, moved to time t (null if it cannot be read)
async function annFrameAt(t) {
  if (!hasVideo()) return null;
  const src = video.currentSrc || video.src; if (!src) return null;
  let v = AFX.vid;
  if (!v || AFX.vidSrc !== src) {
    v = AFX.vid = document.createElement('video'); v.muted = true; v.preload = 'auto'; AFX.vidSrc = src;
    await new Promise(r => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', r, { once: true }); setTimeout(r, 8000); v.src = src; });
  }
  if (v.error || !v.videoWidth) return null;
  const target = Math.max(0, t + frameDur() * 0.25);
  if (Math.abs(v.currentTime - target) > 1e-3 || v.readyState < 2) {
    await new Promise(r => { let done = false; const ok = () => { if (done) return; done = true; v.removeEventListener('seeked', ok); r(); }; v.addEventListener('seeked', ok); v.currentTime = target; setTimeout(ok, 4000); });
  }
  return v.readyState >= 2 ? v : null;
}
// the pictures for a saved video from t0, frame by frame at fps and w × h (ffmpeg in order; the hidden video as a
// fallback). frame(k) gives the picture of frame k – call it for k = 0, 1, 2 … in order.
async function annFrameSource(t0, t1, fps, w, h) {
  const any = (TR.anns || []).some(a => a.t1 > t0 && a.t0 < t1);
  if (!any || !((TR.anns || []).some(a => ['glow', 'lens', 'ghost', 'zoom'].includes(a.type)) || annKeyOn())) return { frame: async () => null, close: async () => {} };
  const src = videoInfo && (videoInfo.playPath || videoInfo.path);
  let job = null;
  if (api.framesOpen && src) { try { job = await api.framesOpen({ video: src, t0, dur: t1 - t0 + 2 / fps, fps, w, h }); } catch (e) { job = null; } }
  if (!job || !job.ok) return { frame: async k => annNeedsFrame(t0 + k / fps) ? annFrameAt(t0 + k / fps) : null, close: async () => {} };
  const c = document.createElement('canvas'); c.width = job.w; c.height = job.h;
  const cx = c.getContext('2d'); let at = -1, img = null, dead = false;
  return {
    async frame(k) {
      if (dead) return annNeedsFrame(t0 + k / fps) ? annFrameAt(t0 + k / fps) : null;
      while (at < k) {
        const b = await api.framesNext(job.id);
        if (!b) { dead = true; return annNeedsFrame(t0 + k / fps) ? annFrameAt(t0 + k / fps) : null; }
        at++;
        if (at === k) { if (!img) img = cx.createImageData(job.w, job.h); img.data.set(b instanceof Uint8Array ? b : new Uint8Array(b)); cx.putImageData(img, 0, 0); }
      }
      return annNeedsFrame(t0 + k / fps) ? c : null;
    },
    close: async () => { try { await api.framesClose(job.id); } catch (e) { /* gone */ } }
  };
}
// does drawing the annotations at t need the picture? (players in front, highlight, magnifier, ghost)
function annNeedsFrame(t) {
  const list = annActive(t); if (!list.length) return false;
  return list.some(a => ['glow', 'lens', 'ghost', 'zoom'].includes(a.type)) || annKeyOn();
}
// a point stored with an annotation: pitch metres { m }, or a picture point { i, t } that moves with the camera
function annStorePoint(x, y, t) {
  const m = toPitch(t, x, y);
  return m ? { m: [Math.round(m[0] * 100) / 100, Math.round(m[1] * 100) / 100] } : { i: [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000], t: Math.round(t * 1000) / 1000 };
}
function annPointAt(P, t, g) {
  if (!P) return null;
  if (P.m) { if (!g) return null; const q = annImg(g, P.m[0], P.m[1]); return q ? { x: q[0], y: q[1], m: P.m } : null; }
  if (P.i) {
    let [x, y] = P.i;
    if (TR.camera && TR.camera.length) { const c0 = camAt(P.t), ct = camAt(t); if (c0 && ct && c0.seg === ct.seg) [x, y] = camMove(x, y, c0, ct); }
    return { x, y, m: toPitch(t, x, y) };
  }
  return null;
}
// a polygon on the grass (pitch metres) as picture pixels, edges bent by the perspective; null if not visible
function annGroundPoly(g, pts, W, H, closed = true, steps = 6) {
  const out = [], n = pts.length;
  for (let e = 0; e < (closed ? n : n - 1); e++) {
    const [ax, ay] = pts[e], [bx, by] = pts[(e + 1) % n];
    for (let k = 0; k < steps; k++) { const q = annImg(g, ax + (bx - ax) * k / steps, ay + (by - ay) * k / steps); if (!q) return null; out.push([q[0] * W, q[1] * H]); }
  }
  if (!closed) { const q = annImg(g, pts[n - 1][0], pts[n - 1][1]); if (!q) return null; out.push([q[0] * W, q[1] * H]); }
  return out;
}
// the corners of a ring shape around a pitch point (metres)
function annShapePts(m, R, shape, rot = 0) {
  const n = shape === 'square' || shape === 'diamond' ? 4 : shape === 'triangle' ? 3 : shape === 'hex' ? 6 : 40;
  const a0 = (shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : 0) + rot;
  const r = shape === 'square' ? R * 1.15 : shape === 'triangle' ? R * 1.3 : R;
  return Array.from({ length: n }, (_, k) => [m[0] + Math.cos(a0 + k / n * Math.PI * 2) * r, m[1] + Math.sin(a0 + k / n * Math.PI * 2) * r]);
}
// the same shape in the picture: on the grass (calibration) or flattened under the feet
function annShape(S, p, R, shape, rot = 0) {
  const { g, W, H } = S;
  if (g && p.m) { const pts = annShapePts(p.m, R, shape, rot); return annGroundPoly(g, pts, W, H, true, shape === 'circle' ? 1 : 8); }
  const rx = R * W / 95, ry = rx * 0.38, n = shape === 'circle' ? 40 : shape === 'triangle' ? 3 : shape === 'hex' ? 6 : 4;
  const a0 = (shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : 0) + rot;
  return Array.from({ length: n }, (_, k) => [p.x * W + Math.cos(a0 + k / n * Math.PI * 2) * rx * (shape === 'square' ? 1.15 : shape === 'triangle' ? 1.3 : 1), p.y * H + Math.sin(a0 + k / n * Math.PI * 2) * ry * (shape === 'square' ? 1.15 : shape === 'triangle' ? 1.3 : 1)]);
}
// running speed in m/s at t (displacement over one second, pitch metres); null without calibration
function annSpeedAt(tk, t) {
  // over one second around t; at the start or the end of a track the second next to it
  const at = s => { const p = annPos(tk, s); return p && p.m ? p.m : null; };
  for (const [s0, s1] of [[t - 0.5, t + 0.5], [t, t + 1], [t - 1, t], [t - 0.25, t + 0.25]]) {
    const a = at(s0), b = at(s1);
    if (!a || !b) continue;
    const v = Math.hypot(b[0] - a[0], b[1] - a[1]) / (s1 - s0);
    // faster than any footballer runs (about 37 km/h): the tracking jumped here – no reading
    return v > ANN_VMAX ? null : v;
  }
  return null;
}
const ANN_VMAX = 10.3;
const annSpeedTxt = (v, unit) => unit === 'ms' ? v.toFixed(1) + ' m/s' : unit === 'mph' ? (v * 2.23694).toFixed(1) + ' mph' : (v * 3.6).toFixed(1) + ' km/h';
// pixels of the body height of a player standing at p
const annBody = (S, p) => annScale(S.g, p, S.W, S.H) * 1.9;

/* ---------------------------------------------------------------- players in front (keying) */
// where people stand at t: feet (0-1) and body height (share of the picture height) – the tracks, and the AI
// boxes of the picture on the screen
function annPeople(t, W, H) {
  const out = [], g = annGeo(t);
  TR.tracks.forEach(tk => {
    if (tk.kind === 'ball') return;
    const p = annPos(tk, t); if (!p) return;
    out.push([p.x, p.y, annScale(g, p, W, H) * 1.95 / H]);
  });
  if (!Ann.exporting && typeof pickBoxes === 'function' && PK.t != null && Math.abs(PK.t - qt(t)) < 1e-6) pickBoxes().forEach(b => out.push([b.x + b.w / 2, b.y + b.h, b.h * 1.04]));
  return out;
}
// cut the people out of the layer with the things on the grass
function annKeyCut(gctx, W, H, t, frame) {
  const people = annPeople(t, W, H); if (!people.length || !frameW(frame)) return 0;
  const fw = Math.min(Math.round(W), 1280), fh = Math.max(2, Math.round(fw * H / W));
  const fc = afxLayer('kframe', fw, fh, true), fx = fc.getContext('2d', { willReadFrequently: true });
  fx.drawImage(frame, 0, 0, fw, fh);
  const mc = afxLayer('kmask', fw, fh), mx = mc.getContext('2d'); mx.clearRect(0, 0, fw, fh);
  let n = 0;
  for (const [px, py, bh] of people) {
    const h = bh * fh; if (h < 4) continue;
    const x0 = Math.max(0, Math.floor(px * fw - h * 0.42)), x1 = Math.min(fw, Math.ceil(px * fw + h * 0.42));
    const y0 = Math.max(0, Math.floor(py * fh - h * 1.12)), y1 = Math.min(fh, Math.ceil(py * fh + h * 0.07));
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    const id = fx.getImageData(x0, y0, x1 - x0, y1 - y0), d = id.data;
    for (let i = 0; i < d.length; i += 4) { d[i + 3] = afxGrass(d[i], d[i + 1], d[i + 2]) ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = 0; }
    const tc = afxLayer('kpiece', x1 - x0, y1 - y0); tc.getContext('2d').putImageData(id, 0, 0);
    mx.drawImage(tc, x0, y0); n++;
  }
  if (!n) return 0;
  gctx.save(); gctx.globalAlpha = 1; gctx.globalCompositeOperation = 'destination-out'; gctx.imageSmoothingEnabled = true; gctx.drawImage(mc, 0, 0, W, H); gctx.restore();
  return n;
}
// a player cut out of the picture: his pixels (grass made transparent) in a box around his feet
function annCutout(frame, p, bh, W, H, key = 'sil') {
  const fwid = frameW(frame), fhei = frameH(frame); if (!fwid || bh < 6) return null;
  const sx = fwid / W, sy = fhei / H, w = Math.max(4, Math.ceil(bh * 0.84)), h = Math.max(4, Math.ceil(bh * 1.18));
  const x = Math.round(p.x * W - w / 2), y = Math.round(p.y * H - bh * 1.1);
  const c = afxLayer(key, w, h, true), cx = c.getContext('2d', { willReadFrequently: true });
  cx.clearRect(0, 0, w, h); cx.drawImage(frame, x * sx, y * sy, w * sx, h * sy, 0, 0, w, h);
  const id = cx.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (afxGrass(d[i], d[i + 1], d[i + 2])) d[i + 3] = 0;
  cx.putImageData(id, 0, 0);
  return { c, x, y, w, h };
}
// the same shape filled with one colour (for glows and outlines)
function annTinted(src, col, key = 'tint') {
  const c = afxLayer(key, src.width, src.height), cx = c.getContext('2d');
  cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, c.width, c.height); cx.drawImage(src, 0, 0);
  cx.globalCompositeOperation = 'source-in'; cx.fillStyle = col; cx.fillRect(0, 0, c.width, c.height); cx.globalCompositeOperation = 'source-over';
  return c;
}

/* ---------------------------------------------------------------- 🎥 zoom (a closer picture following a player) */
// the zoom of the moment: factor and centre (picture pixels), or null. Not while you draw (the clicks must land on
// the real picture) – then the picture is shown as it is.
function annZoomAt(list, t, W, H) {
  if (!Ann.exporting && Ann.on && (Ann.tool || Ann.fix)) return null;
  const a = list.find(x => x.type === 'zoom'); if (!a) return null;
  const tk = annTrack(a.tracks[0]); if (!tk) return null;
  const Z = Number(annOpt(a, 'zoom')) || 2, e = Number(annOpt(a, 'ease')) || 0.8;
  const s = v => v * v * (3 - 2 * v), k = annStill() ? 1 : s(clamp(Math.min((t - a.t0) / e, (a.t1 - t) / e), 0, 1));
  if (k <= 0.001) return null;
  // the centre follows him smoothly (average of his position over half a second), a little above his feet
  let x = 0, y = 0, n = 0;
  for (let d = -0.25; d <= 0.25 + 1e-6; d += 0.05) { const p = annPos(tk, clamp(t + d, a.t0, a.t1)); if (p) { x += p.x; y += p.y; n++; } }
  if (!n) { const p = annPos(tk, t); if (!p) return null; x = p.x; y = p.y; n = 1; }
  x /= n; y /= n;
  const f = 1 + (Z - 1) * k, cw = W / f, ch = H / f;
  const cx = clamp(x * W, cw / 2, W - cw / 2), cy = clamp(y * H - H * 0.04, ch / 2, H - ch / 2);
  return { a, f, x0: cx - cw / 2, y0: cy - ch / 2, cw, ch };
}
function annDrawZoomed(ctx, W, H, t, opts, z) {
  const F = afxLayer('zoom', W, H), fx = F.getContext('2d');
  fx.clearRect(0, 0, W, H); fx.drawImage(opts.frame, 0, 0, W, H);
  const hits = opts.hits ? [] : null;
  const n = drawAnnotations(fx, W, H, t, Object.assign({}, opts, { noZoom: true, hits }));
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(F, z.x0, z.y0, z.cw, z.ch, 0, 0, W, H); ctx.restore();
  // what can be clicked, moved to where it is now
  if (hits) {
    const m = ([x, y]) => [(x - z.x0) * z.f, (y - z.y0) * z.f];
    hits.forEach(h => { h.shapes = h.shapes.map(s => s.k === 'rect' ? Object.assign({}, s, { x: (s.x - z.x0) * z.f, y: (s.y - z.y0) * z.f, w: s.w * z.f, h: s.h * z.f }) : s.k === 'circle' ? Object.assign({}, s, { x: (s.x - z.x0) * z.f, y: (s.y - z.y0) * z.f, r: s.r * z.f }) : Object.assign({}, s, { P: s.P.map(m) })); if (h.handles) h.handles = h.handles.map(m); opts.hits.push(h); });
  }
  // the factor in a corner on the screen, so it is clear the picture is zoomed (not in saved videos)
  if (Ann.exporting) return n;
  const fs = Math.max(11, Math.round(H * 0.022));
  ctx.save(); ctx.font = `700 ${fs}px Inter, "Segoe UI", Arial, sans-serif`; ctx.fillStyle = 'rgba(0,0,0,.5)';
  const s = '🎥 ' + z.f.toFixed(1) + '×', w = ctx.measureText(s).width + fs;
  ctx.fillRect(W - w - fs * 0.6, fs * 0.6, w, fs * 1.6); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(s, W - w - fs * 0.1, fs * 1.42); ctx.restore();
  if (opts.hits) opts.hits.push({ id: z.a.id, shapes: [{ k: 'rect', x: W - w - fs * 0.6, y: fs * 0.6, w, h: fs * 1.6 }] });
  return n;
}

/* ---------------------------------------------------------------- ◎ ring */
function annRing2d(S) {
  const { ctx, gx, a, t, clk, col, fs, lw, p, tk, hit } = S;
  const R = 0.95 * annOpt(a, 'size'), shape = annOpt(a, 'shape'), col2 = annOpt(a, 'col2') || '#ffffff', gr = annGrow(a, t, 0.45);
  const P = annShape(S, p, R * (0.55 + 0.45 * gr), shape); if (!P) return;
  // inner glow, a thick ring in the colour and a thin one in the second colour inside it
  const xs = P.map(q => q[0]), ys = P.map(q => q[1]), cx = xs.reduce((s, v) => s + v, 0) / P.length, cy = ys.reduce((s, v) => s + v, 0) / P.length;
  const rr = Math.max(...xs) - cx;
  const rg = gx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(4, rr));
  rg.addColorStop(0, hexA(col, 0.05)); rg.addColorStop(0.7, hexA(col, 0.32)); rg.addColorStop(1, hexA(col, 0.6));
  polyPath(gx, P); gx.fillStyle = rg; gx.fill();
  gx.save(); gx.shadowColor = hexA(col, 0.95); gx.shadowBlur = lw * 4; polyPath(gx, P); gx.lineWidth = lw * 2.6; gx.strokeStyle = col; gx.stroke(); gx.restore();
  const Pi = annShape(S, p, R * (0.55 + 0.45 * gr) * 0.72, shape);
  if (Pi) { polyPath(gx, Pi); gx.lineWidth = lw * 1.1; gx.strokeStyle = hexA(col2, 0.9); gx.stroke(); }
  if (annOpt(a, 'pulse')) for (let k = 0; k < 2; k++) {
    const ph = ((clk * 0.8) + k * 0.5) % 1, Q = annShape(S, p, R * (1 + ph * 0.9), shape);
    if (Q) { polyPath(gx, Q); gx.lineWidth = lw * (1.3 - ph); gx.strokeStyle = hexA(col, (1 - ph) * 0.6); gx.stroke(); }
  }
  // over the head
  const body = annBody(S, p), x = p.x * S.W, head = p.y * S.H - body - fs * 0.35, ptr = annOpt(a, 'pointer');
  let box = null;
  if (ptr === 'arrow') {
    const bob = Math.abs(Math.sin(clk * 3)) * fs * 0.35, s = fs * 0.62, y = head - bob;
    ctx.save(); ctx.beginPath(); ctx.moveTo(x - s, y - s * 1.15); ctx.lineTo(x + s, y - s * 1.15); ctx.lineTo(x, y); ctx.closePath();
    ctx.fillStyle = col; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4; ctx.fill(); ctx.lineWidth = Math.max(1, lw * 0.6); ctx.strokeStyle = col2; ctx.stroke(); ctx.restore();
    if (a.text) box = annPill(ctx, x, y - s * 1.15 - fs * 1.05, a.text, col, fs);
  } else if (ptr === 'name') box = annPill(ctx, x, head - fs * 0.6, a.text || trackLabel(tk), col, fs);
  else if (ptr === 'number') {
    const s = trackShort(tk), r = fs * 0.95;
    ctx.save(); ctx.beginPath(); ctx.arc(x, head - r, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 5; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(1.5, lw); ctx.strokeStyle = col2; ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = `800 ${Math.round(fs * 1.05)}px Inter, "Segoe UI", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, head - r + fs * 0.05); ctx.restore();
    box = { x: x - r, y: head - 2 * r, w: 2 * r, h: 2 * r };
  }
  if (hit) { hit.shapes.push({ k: 'poly', P }); if (box) hit.shapes.push(Object.assign({ k: 'rect' }, box)); }
}

/* ---------------------------------------------------------------- 🖍 highlight (his outline glows) */
function annGlow2d(S) {
  const { ctx, gx, a, t, clk, col, lw, p, hit, frame } = S;
  const body = annBody(S, p), k = annOpt(a, 'strength'), gr = annGrow(a, t, 0.4);
  if (annOpt(a, 'ring')) { const R = annShape(S, p, 0.85, 'circle'); if (R) { gx.save(); gx.shadowColor = col; gx.shadowBlur = lw * 5; polyPath(gx, R); gx.lineWidth = lw * 1.6; gx.strokeStyle = hexA(col, 0.85); gx.stroke(); gx.restore(); } }
  const cut = frame ? annCutout(frame, p, body, S.W, S.H) : null;
  if (cut) {
    const tint = annTinted(cut.c, col);
    const pulse = 0.85 + 0.15 * Math.sin(clk * 3);
    ctx.save(); ctx.globalAlpha *= gr;
    // the glow around him, an outline in the colour, then he himself again on top (sharp, a little coloured in)
    ctx.shadowColor = col; ctx.shadowBlur = Math.max(10, body * 0.2) * k * pulse;
    for (let i = 0; i < 3; i++) ctx.drawImage(tint, cut.x, cut.y);
    ctx.shadowColor = 'transparent';
    const o = Math.max(2, body * 0.035) * Math.sqrt(k);
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; ctx.drawImage(tint, cut.x + Math.cos(an) * o, cut.y + Math.sin(an) * o); }
    ctx.drawImage(cut.c, cut.x, cut.y);
    if (annOpt(a, 'tint')) { ctx.globalAlpha *= 0.35; ctx.drawImage(tint, cut.x, cut.y); }
    ctx.restore();
    if (hit) hit.shapes.push({ k: 'rect', x: cut.x, y: cut.y, w: cut.w, h: cut.h });
  } else {
    // no picture (3D replay, a still): a glowing outline around where he stands
    const x = p.x * S.W, y = p.y * S.H;
    ctx.save(); ctx.globalAlpha *= gr; ctx.shadowColor = col; ctx.shadowBlur = lw * 8 * k;
    ctx.beginPath(); ctx.ellipse(x, y - body * 0.5, body * 0.28, body * 0.58, 0, 0, Math.PI * 2); ctx.lineWidth = lw * 2; ctx.strokeStyle = col; ctx.stroke(); ctx.restore();
    if (hit) hit.shapes.push({ k: 'rect', x: x - body * 0.3, y: y - body * 1.1, w: body * 0.6, h: body * 1.1 });
  }
}

/* ---------------------------------------------------------------- 🔍 magnifier */
function annLens2d(S) {
  const { ctx, a, t, col, fs, lw, p, tk, hit, frame, W, H } = S;
  const body = annBody(S, p), R = H * 0.115 * annOpt(a, 'size'), gr = annGrow(a, t, 0.5), x = p.x * W, y = p.y * H;
  if (gr <= 0.01) return;
  const z = Number(annOpt(a, 'zoom')) || clamp(R * 1.55 / Math.max(8, body), 1.6, 7);
  let side = annOpt(a, 'side'), cx, cy;
  if (side === 'auto') {
    // beside him, a little higher – the space right above his head stays free for a name, a marker or his speed
    const dx = x + R * 2.2 > W - 4 ? -1 : 1;
    cx = x + dx * R * 2.05; cy = y - body * 0.55 - R * 0.45;
  } else {
    const dx = side.includes('e') ? 1 : -1, dy = side.includes('s') ? 1 : -1;
    cx = x + dx * (R * 1.45 + body * 0.15); cy = y - body * 0.55 + dy * (body * 0.45 + R * 1.15);
  }
  cx = clamp(cx, R + 4, W - R - 4); cy = clamp(cy, R + 4, H - R - 4);
  const r = R * (0.3 + 0.7 * gr);
  // the line from the lens to a small circle around him
  const fx = x, fy = y - body * 0.55, ang = Math.atan2(fy - cy, fx - cx);
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw * 1.3; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.lineTo(fx - Math.cos(ang) * body * 0.62, fy - Math.sin(ang) * body * 0.62); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(fx, fy, body * 0.42, body * 0.62, 0, 0, Math.PI * 2); ctx.lineWidth = lw; ctx.stroke(); ctx.restore();
  // the glass
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath();
  ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = R * 0.25; ctx.fillStyle = '#0b0f14'; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.clip();
  if (frameW(frame)) {
    const sx = frameW(frame) / W, sy = frameH(frame) / H, sr = r / z;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(frame, (fx - sr) * sx, (fy - sr) * sy, 2 * sr * sx, 2 * sr * sy, cx - r, cy - r, 2 * r, 2 * r);
  } else { ctx.fillStyle = hexA(col, 0.15); ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
  // a little shine on the glass
  const sh = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.2, cy + r * 0.2); sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = Math.max(2, lw * 2.2); ctx.strokeStyle = col; ctx.shadowColor = hexA(col, 0.8); ctx.shadowBlur = lw * 4; ctx.stroke();
  ctx.shadowColor = 'transparent'; ctx.beginPath(); ctx.arc(cx, cy, r + lw * 1.6, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.stroke(); ctx.restore();
  let box = null;
  if (annOpt(a, 'label') && gr > 0.9) box = annPill(ctx, cx, cy + r + fs * 0.95, a.text || trackLabel(tk), col, fs * 0.9);
  if (hit) { hit.shapes.push({ k: 'circle', x: cx, y: cy, r }); if (box) hit.shapes.push(Object.assign({ k: 'rect' }, box)); }
}

/* ---------------------------------------------------------------- ⚡ speed */
function annSpeed2d(S) {
  const { ctx, gx, a, t, col, fs, lw, p, tk, hit } = S;
  const v = annSpeedAt(tk, t), body = annBody(S, p), x = p.x * S.W, head = p.y * S.H - body;
  const unit = annOpt(a, 'unit');
  const R = annShape(S, p, 0.7, 'circle'); if (R) { polyPath(gx, R); gx.lineWidth = lw * 1.2; gx.strokeStyle = hexA(col, 0.9); gx.stroke(); }
  const txt = v == null ? (S.g ? '…' : 'no calibration') : annSpeedTxt(v, unit);
  ctx.save();
  const f = Math.round(fs * 1.3); ctx.font = `800 ${f}px Inter, "Segoe UI", Arial, sans-serif`;
  const tw = ctx.measureText(txt).width, by = head - fs * 1.0, ty = by - f * 0.75;
  // the reading, a bar under it (0 – 35 km/h) and a pointer down to him
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(2, f * 0.16); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(txt, x, ty); ctx.fillStyle = '#fff'; ctx.fillText(txt, x, ty);
  const bw = Math.max(tw * 1.15, fs * 5), bh = Math.max(3, fs * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - bw / 2, by - bh / 2, bw, bh);
  if (v != null) { const k = clamp(v / 9.7, 0, 1); const lg = ctx.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0); lg.addColorStop(0, '#2ecc71'); lg.addColorStop(0.6, col); lg.addColorStop(1, '#ff4757'); ctx.fillStyle = lg; ctx.fillRect(x - bw / 2, by - bh / 2, bw * k, bh); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - fs * 0.35, by + bh / 2); ctx.lineTo(x + fs * 0.35, by + bh / 2); ctx.lineTo(x, by + bh / 2 + fs * 0.45); ctx.closePath(); ctx.fill();
  let mtxt = null;
  if (annOpt(a, 'max') && S.g) {
    let top = 0; for (let s = a.t0 + 0.5; s <= Math.min(t, a.t1 - 0.5) + 1e-6; s += 0.2) { const u = annSpeedAt(tk, s); if (u != null) top = Math.max(top, u); }
    if (top > 0) { mtxt = 'top ' + annSpeedTxt(top, unit); ctx.font = `700 ${Math.round(fs * 0.75)}px Inter, "Segoe UI", Arial, sans-serif`; ctx.lineWidth = 3; ctx.strokeText(mtxt, x, ty - f * 0.95); ctx.fillStyle = hexA(col, 1); ctx.fillText(mtxt, x, ty - f * 0.95); }
  }
  ctx.restore();
  if (hit) hit.shapes.push({ k: 'rect', x: x - bw / 2, y: ty - f * (mtxt ? 1.5 : 0.7), w: bw, h: by - ty + f * (mtxt ? 1.5 : 0.7) + bh });
}

/* ---------------------------------------------------------------- 👻 ghost */
function annGhost2d(S) {
  const { ctx, gx, a, t, clk, col, fs, lw, p, hit, frame, W, H, g } = S;
  const q = annPointAt(a.pt, t, g); if (!q) return;
  const gr = annGrow(a, t, 0.6), body = annBody(S, p), qb = annBody(S, q), x0 = p.x * W, y0 = p.y * H, x1 = q.x * W, y1 = q.y * H;
  // the arrow from him to where he should be, on the grass
  if (annOpt(a, 'arrow')) {
    const ex = x0 + (x1 - x0) * gr, ey = y0 + (y1 - y0) * gr, L = Math.hypot(ex - x0, ey - y0);
    if (L > lw * 3) {
      gx.save(); gx.setLineDash([lw * 3, lw * 2.2]); gx.lineDashOffset = -clk * lw * 12; gx.lineWidth = lw * 2.2; gx.strokeStyle = col; gx.shadowColor = hexA(col, 0.8); gx.shadowBlur = lw * 3;
      gx.beginPath(); gx.moveTo(x0, y0); gx.lineTo(ex, ey); gx.stroke(); gx.restore();
      annArrowHead(gx, x0, y0, ex, ey, clamp(L * 0.2, lw * 3, lw * 6), col);
    }
  }
  const ring = annShape(S, q, 0.8, 'circle');
  if (ring) { polyPath(gx, ring); gx.fillStyle = hexA(col, 0.22 * gr); gx.fill(); gx.setLineDash([lw * 2, lw * 1.5]); gx.lineWidth = lw * 1.4; gx.strokeStyle = col; gx.stroke(); gx.setLineDash([]); }
  // the see-through copy of him, as big as a player there would be
  const cut = frameW(frame) ? annCutout(frame, p, body, W, H, 'ghostsrc') : null;
  ctx.save(); ctx.globalAlpha *= 0.62 * gr;
  if (cut) {
    const k = qb / Math.max(1, body), w = cut.w * k, h = cut.h * k, gxp = x1 - w / 2, gyp = y1 - (y0 - cut.y) * k;
    const src = annOpt(a, 'tint') ? (() => { const c = afxLayer('ghost', cut.w, cut.h), cx = c.getContext('2d'); cx.clearRect(0, 0, c.width, c.height); cx.drawImage(cut.c, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = hexA(col, 0.45); cx.fillRect(0, 0, c.width, c.height); cx.globalCompositeOperation = 'source-over'; return c; })() : cut.c;
    ctx.shadowColor = col; ctx.shadowBlur = lw * 5; ctx.drawImage(src, gxp, gyp, w, h);
    if (hit) hit.shapes.push({ k: 'rect', x: gxp, y: gyp, w, h });
  } else {
    ctx.fillStyle = hexA(col, 0.55); ctx.beginPath(); ctx.ellipse(x1, y1 - qb * 0.5, qb * 0.22, qb * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x1, y1 - qb * 1.05, qb * 0.12, 0, Math.PI * 2); ctx.fill();
    if (hit) hit.shapes.push({ k: 'rect', x: x1 - qb * 0.3, y: y1 - qb * 1.2, w: qb * 0.6, h: qb * 1.2 });
  }
  ctx.restore();
  if (a.text && gr > 0.9) { const b = annPill(ctx, x1, y1 - qb - fs * 1.2, a.text, col, fs * 0.9); if (hit) hit.shapes.push(Object.assign({ k: 'rect' }, b)); }
  if (hit && ring) hit.shapes.push({ k: 'poly', P: ring });
}

/* ---------------------------------------------------------------- 👁 vision cone */
function annVisionTarget(a, t, g) {
  if (a.tracks[1]) { const q = annPos(annTrack(a.tracks[1]), t); return q ? { x: q.x, y: q.y, m: q.m } : null; }
  return annPointAt(a.pt, t, g);
}
function annVision2d(S) {
  const { gx, ctx, a, t, clk, col, fs, lw, p, hit, W, H, g } = S;
  const q = annVisionTarget(a, t, g); if (!q) return;
  const gr = annGrow(a, t, 0.6), half = (annOpt(a, 'angle') || 36) / 2 * Math.PI / 180;
  let P;
  if (g && p.m && q.m) {
    const dx = q.m[0] - p.m[0], dy = q.m[1] - p.m[1], d0 = Math.hypot(dx, dy) || 1, len = (annOpt(a, 'len') || Math.max(8, d0 * 1.05)) * gr, an = Math.atan2(dy, dx);
    const pts = [p.m]; for (let k = 0; k <= 16; k++) { const b = an - half + 2 * half * k / 16; pts.push([p.m[0] + Math.cos(b) * len, p.m[1] + Math.sin(b) * len]); }
    P = annGroundPoly(g, pts, W, H, true, 3);
  } else {
    const x0 = p.x * W, y0 = p.y * H, an = Math.atan2(q.y * H - y0, q.x * W - x0), len = (Math.hypot(q.x * W - x0, q.y * H - y0) || W * 0.1) * 1.05 * gr;
    P = [[x0, y0]]; for (let k = 0; k <= 16; k++) { const b = an - half + 2 * half * k / 16; P.push([x0 + Math.cos(b) * len, y0 + Math.sin(b) * len * 0.55]); }
  }
  if (!P) return;
  const x0 = p.x * W, y0 = p.y * H, far = P.reduce((m, v) => Math.max(m, Math.hypot(v[0] - x0, v[1] - y0)), 1);
  const rg = gx.createRadialGradient(x0, y0, 0, x0, y0, far);
  rg.addColorStop(0, hexA(col, 0.55)); rg.addColorStop(0.75, hexA(col, 0.18)); rg.addColorStop(1, hexA(col, 0.02));
  polyPath(gx, P); gx.fillStyle = rg; gx.fill();
  // the two edges and a light sweeping out along the cone
  gx.save(); gx.lineWidth = lw * 1.3; gx.strokeStyle = hexA(col, 0.9);
  gx.beginPath(); gx.moveTo(P[0][0], P[0][1]); gx.lineTo(P[1][0], P[1][1]); gx.moveTo(P[0][0], P[0][1]); gx.lineTo(P[P.length - 1][0], P[P.length - 1][1]); gx.stroke();
  const ph = (clk * 0.6) % 1; gx.beginPath(); P.slice(1).forEach(([x, y], i) => { const X = x0 + (x - x0) * ph, Y = y0 + (y - y0) * ph; i ? gx.lineTo(X, Y) : gx.moveTo(X, Y); }); gx.lineWidth = lw * 1.4; gx.strokeStyle = hexA(col, 0.7 * (1 - ph)); gx.stroke();
  gx.restore();
  const ring = annShape(S, p, 0.6, 'circle'); if (ring) { polyPath(gx, ring); gx.lineWidth = lw * 1.4; gx.strokeStyle = col; gx.stroke(); }
  if (a.text && gr > 0.9) { const mid = P[Math.floor(P.length / 2)]; const b = annPill(ctx, (x0 + mid[0]) / 2, (y0 + mid[1]) / 2, a.text, col, fs * 0.9); if (hit) hit.shapes.push(Object.assign({ k: 'rect' }, b)); }
  if (hit) hit.shapes.push({ k: 'poly', P });
}

/* ---------------------------------------------------------------- ↗ arrow (pass, run) */
// the arrow's points: pitch metres (calibration) or picture points; bent by `curve`
function annArrowPts(a, t, g) {
  const A = annPointAt(a.pts && a.pts[0], t, g), B = annPointAt(a.pts && a.pts[1], t, g); if (!A || !B) return null;
  const c = Number(annOpt(a, 'curve')) || 0, n = 28, out = [];
  const useM = !!(g && A.m && B.m && a.pts[0].m), asp = useM ? 1 : (video.videoWidth || 16) / (video.videoHeight || 9);
  const a0 = useM ? A.m : [A.x, A.y], b0 = useM ? B.m : [B.x, B.y], dx = b0[0] - a0[0], dy = b0[1] - a0[1];
  // the bend goes sideways (at a right angle on the pitch, or on the screen without calibration)
  const ctl = [(a0[0] + b0[0]) / 2 - dy * c * 0.5 / asp, (a0[1] + b0[1]) / 2 + dx * c * 0.5 * asp];
  for (let k = 0; k <= n; k++) { const s = k / n, u = 1 - s; out.push({ s, v: [u * u * a0[0] + 2 * u * s * ctl[0] + s * s * b0[0], u * u * a0[1] + 2 * u * s * ctl[1] + s * s * b0[1]] }); }
  return { useM, pts: out, len: useM ? Math.hypot(dx, dy) : null };
}
function annArrow2d(S) {
  const { ctx, gx, a, t, clk, col, fs, lw, hit, W, H, g } = S;
  const ar = annArrowPts(a, t, g); if (!ar) return;
  const gr = annGrow(a, t, 0.7), lift = Number(annOpt(a, 'lift')) || 0, wid = annOpt(a, 'width') || 1, style = annOpt(a, 'style');
  const vis = ar.pts.filter(q => q.s <= gr + 1e-6); if (vis.length < 2) return;
  // ground points in pixels, and the arc above them when the ball is in the air
  const ground = [], air = [];
  for (const q of vis) {
    let x, y, ppm = W / 95;
    if (ar.useM) { const r = annImg(g, q.v[0], q.v[1]); if (!r) return; x = r[0] * W; y = r[1] * H; ppm = annScale(g, { m: q.v }, W, H); } else { x = q.v[0] * W; y = q.v[1] * H; }
    ground.push([x, y]); if (lift > 0) air.push([x, y - 4 * lift * q.s * (1 - q.s) * ppm]);
  }
  const line = lift > 0 ? air : ground, L = (lw * 2.6) * wid, onG = lift > 0 ? ctx : gx;
  if (lift > 0) { polyPath(gx, ground, true); gx.setLineDash([lw * 1.5, lw * 2.5]); gx.lineWidth = lw * 1.1; gx.strokeStyle = 'rgba(0,0,0,.45)'; gx.stroke(); gx.setLineDash([]); }
  const path = style === 'wavy' ? annWavy(line, L * 2.2) : line;
  const stroke = (P, w, s, dash) => { polyPath(onG, P, true); onG.lineWidth = w; onG.strokeStyle = s; onG.setLineDash(dash || []); onG.stroke(); onG.setLineDash([]); };
  onG.save(); onG.lineCap = 'round'; onG.lineJoin = 'round';
  // outlined like a TV graphic: dark edge, light rim, colour inside
  const dash = style === 'dashed' ? [L * 2.4, L * 1.6] : null;
  if (style === 'double') { const [l1, l2] = annOffsetLines(path, L * 0.9); [l1, l2].forEach(P => { stroke(P, L * 0.9, 'rgba(0,0,0,.55)'); stroke(P, L * 0.55, col); }); }
  else {
    stroke(path, L * 1.9, 'rgba(0,0,0,.45)', dash); stroke(path, L * 1.45, 'rgba(255,255,255,.95)', dash);
    onG.shadowColor = hexA(col, 0.8); onG.shadowBlur = lw * 3; stroke(path, L, col, dash); onG.shadowColor = 'transparent';
    if (style === 'dashed') { polyPath(onG, path, true); onG.setLineDash([L * 2.4, L * 1.6]); onG.lineDashOffset = -clk * L * 6; onG.lineWidth = L * 0.45; onG.strokeStyle = 'rgba(255,255,255,.5)'; onG.stroke(); onG.setLineDash([]); }
  }
  // the arrow head (also outlined) and a ring where it starts
  const e = line[line.length - 1]; let b = line[Math.max(0, line.length - 2)];
  for (let k = line.length - 2; k >= 0; k--) { b = line[k]; if (Math.hypot(e[0] - b[0], e[1] - b[1]) > L * 2) break; }
  if (Math.hypot(e[0] - b[0], e[1] - b[1]) > 1) { annArrowHead(onG, b[0], b[1], e[0], e[1], L * 4.2, 'rgba(255,255,255,.95)'); annArrowHead(onG, b[0], b[1], e[0], e[1], L * 3.3, col); }
  onG.restore();
  const s0 = ground[0]; gx.beginPath(); gx.ellipse(s0[0], s0[1], L * 2.2, L * 0.95, 0, 0, Math.PI * 2); gx.lineWidth = lw; gx.strokeStyle = col; gx.stroke();
  let box = null;
  if (gr > 0.95 && (a.text || (ar.len && annOpt(a, 'meters')))) { const m = line[Math.floor(line.length / 2)]; box = annPill(ctx, m[0], m[1] - fs * 1.3, a.text || fmtM(ar.len), col, fs * 0.9); }
  if (hit) { hit.shapes.push({ k: 'poly', P: line, open: true, line: true }); if (box) hit.shapes.push(Object.assign({ k: 'rect' }, box)); }
}
// a wavy (dribble) version of a line, waves of `amp` pixels
function annWavy(P, amp) {
  const out = []; let d = 0;
  for (let k = 0; k < P.length; k++) {
    if (k) d += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]), w = Math.sin(d / (amp * 2.2) * Math.PI) * amp * (k && k < P.length - 1 ? 1 : 0);
    out.push([P[k][0] - Math.sin(an) * w, P[k][1] + Math.cos(an) * w]);
  }
  // smoother: put points in between
  const fine = []; for (let k = 1; k < out.length; k++) for (let j = 0; j < 4; j++) { const s = j / 4; fine.push([out[k - 1][0] + (out[k][0] - out[k - 1][0]) * s, out[k - 1][1] + (out[k][1] - out[k - 1][1]) * s]); }
  fine.push(out[out.length - 1]); return fine;
}
function annOffsetLines(P, d) {
  const L = [], R = [];
  P.forEach((q, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], an = Math.atan2(b[1] - a[1], b[0] - a[0]); L.push([q[0] - Math.sin(an) * d, q[1] + Math.cos(an) * d]); R.push([q[0] + Math.sin(an) * d, q[1] - Math.cos(an) * d]); });
  return [L, R];
}

/* ---------------------------------------------------------------- lines between players: a band on the grass */
// nodes: [{ p, x, y }] (pixels). Returns false when it cannot draw the band (no calibration) – then the screen lines are used
function annBand2d(S, nodes, fill, style) {
  const { ctx, gx, a, g, t, clk, col, fs, lw, hit, W, H } = S;
  if (!g || nodes.some(n => !n.p.m) || !annOpt(a, 'band')) return false;
  const gr = annGrow(a, t, 0.6), half = 0.32 * (annOpt(a, 'width') || 1);
  const M = nodes.map(n => n.p.m);
  // grow along the line
  const total = M.reduce((s, q, i) => i ? s + Math.hypot(q[0] - M[i - 1][0], q[1] - M[i - 1][1]) : 0, 0); let left = total * gr; const vis = [M[0]];
  for (let i = 1; i < M.length && left > 0; i++) { const s = Math.hypot(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1]), f = Math.min(1, left / (s || 1)); vis.push([M[i - 1][0] + (M[i][0] - M[i - 1][0]) * f, M[i - 1][1] + (M[i][1] - M[i - 1][1]) * f]); left -= s; }
  if (fill && M.length >= 3) { const F = annGroundPoly(g, M, W, H, true, 6); if (F) { polyPath(gx, F); gx.fillStyle = hexA(col, 0.17 * gr); gx.fill(); if (hit) hit.shapes.push({ k: 'poly', P: F }); } }
  // the light wall standing on the line (players in front of it)
  if (annOpt(a, 'wall') && vis.length > 1) {
    for (let i = 1; i < vis.length; i++) {
      const A = vis[i - 1], B = vis[i], base = [], top = [];
      for (let k = 0; k <= 8; k++) { const X = A[0] + (B[0] - A[0]) * k / 8, Y = A[1] + (B[1] - A[1]) * k / 8, q = annImg(g, X, Y); if (!q) continue; const ppm = annScale(g, { m: [X, Y] }, W, H); base.push([q[0] * W, q[1] * H]); top.push([q[0] * W, q[1] * H - ppm * 1.6]); }
      if (base.length < 2) continue;
      const lg = gx.createLinearGradient(0, Math.min(...top.map(v => v[1])), 0, Math.max(...base.map(v => v[1])));
      lg.addColorStop(0, hexA(col, 0)); lg.addColorStop(1, hexA(col, 0.42));
      gx.beginPath(); base.forEach(([x, y], k) => k ? gx.lineTo(x, y) : gx.moveTo(x, y)); for (let k = top.length - 1; k >= 0; k--) gx.lineTo(top[k][0], top[k][1]); gx.closePath(); gx.fillStyle = lg; gx.fill();
      gx.beginPath(); top.forEach(([x, y], k) => k ? gx.lineTo(x, y) : gx.moveTo(x, y)); gx.lineWidth = lw * 0.8; gx.strokeStyle = hexA(col, 0.35); gx.stroke();
    }
  }
  // the band: a dark border, the colour, flowing light for a distance line
  for (let i = 1; i < vis.length; i++) {
    const A = vis[i - 1], B = vis[i], d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / d * half, ny = (B[0] - A[0]) / d * half;
    const P = annGroundPoly(g, [[A[0] + nx, A[1] + ny], [B[0] + nx, B[1] + ny], [B[0] - nx, B[1] - ny], [A[0] - nx, A[1] - ny]], W, H, true, 6); if (!P) continue;
    polyPath(gx, P); gx.fillStyle = col; gx.globalAlpha *= 0.92; gx.fill(); gx.globalAlpha /= 0.92;
    gx.lineWidth = Math.max(0.8, lw * 0.35); gx.strokeStyle = 'rgba(0,0,0,.8)'; gx.stroke();
    if (style === 'link') {
      const C = annGroundPoly(g, [A, B], W, H, false, 16);
      if (C) { gx.save(); polyPath(gx, C, true); gx.setLineDash([lw * 3, lw * 3]); gx.lineDashOffset = -clk * lw * 14; gx.lineWidth = lw * 1.2; gx.strokeStyle = 'rgba(255,255,255,.8)'; gx.stroke(); gx.restore(); }
    }
    if (hit) hit.shapes.push({ k: 'poly', P });
  }
  // rings at the players: dark inside, the colour round it (as on TV)
  if (annOpt(a, 'rings')) nodes.forEach(n => {
    const o = annShape(S, n.p, 0.78, 'circle'), i2 = annShape(S, n.p, 0.52, 'circle'); if (!o) return;
    gx.save(); gx.shadowColor = hexA(col, 0.9); gx.shadowBlur = lw * 4; polyPath(gx, o); gx.fillStyle = col; gx.fill(); gx.restore();
    if (i2) { polyPath(gx, i2); gx.fillStyle = 'rgba(12,14,18,.92)'; gx.fill(); }
  });
  // the gaps in metres
  if (annOpt(a, 'labels') && gr > 0.95 && (style === 'link' || nodes.length <= 7)) for (let k = 0; k + 1 < nodes.length; k++) {
    const A = nodes[k], B = nodes[k + 1], d = Math.hypot(A.p.m[0] - B.p.m[0], A.p.m[1] - B.p.m[1]);
    const mid = annImg(g, (A.p.m[0] + B.p.m[0]) / 2, (A.p.m[1] + B.p.m[1]) / 2); if (!mid) continue;
    const b = annPill(ctx, mid[0] * W, mid[1] * H - fs * 1.1, (style === 'link' ? '↔ ' : '') + fmtM(d), col, style === 'link' ? fs : fs * 0.82);
    if (hit) hit.shapes.push(Object.assign({ k: 'rect' }, b));
  }
  return true;
}

/* ---------------------------------------------------------------- the 2D pitch */
function annSvgFx(a, t, al, col) {
  const f2 = v => v.toFixed(2);
  const pm = id => { const p = annPos(annTrack(id), t); return p && p.m ? p.m : null; };
  if (a.type === 'ring' || a.type === 'glow' || a.type === 'lens' || a.type === 'speed') {
    const m = pm(a.tracks[0]); if (!m) return '';
    const shape = a.type === 'ring' ? annOpt(a, 'shape') : 'circle', R = a.type === 'ring' ? 1.5 * annOpt(a, 'size') : 1.6;
    const pts = annShapePts(m, R, shape);
    let s = `<g opacity="${al}"><polygon points="${pts.map(q => f2(q[0]) + ',' + f2(q[1])).join(' ')}" fill="${col}" fill-opacity="${a.type === 'glow' ? 0.35 : 0.15}" stroke="${col}" stroke-width=".45" ${a.type === 'lens' ? 'stroke-dasharray="1 .6"' : ''}/>`;
    if (a.type === 'speed') { const v = annSpeedAt(annTrack(a.tracks[0]), t); if (v != null) s += `<text x="${f2(m[0])}" y="${f2(m[1] - 2.6)}" font-size="2" text-anchor="middle" fill="#fff" font-weight="700" stroke="#000" stroke-width=".3" paint-order="stroke">${esc(annSpeedTxt(v, annOpt(a, 'unit')))}</text>`; }
    return s + '</g>';
  }
  if (a.type === 'ghost') {
    const m = pm(a.tracks[0]), q = a.pt && a.pt.m; if (!m || !q) return '';
    return `<g opacity="${al}"><line x1="${f2(m[0])}" y1="${f2(m[1])}" x2="${f2(q[0])}" y2="${f2(q[1])}" stroke="${col}" stroke-width=".4" stroke-dasharray="1 .7"/><circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="1.3" fill="${col}" fill-opacity=".35" stroke="${col}" stroke-width=".35" stroke-dasharray=".8 .5"/></g>`;
  }
  if (a.type === 'vision') {
    const m = pm(a.tracks[0]); let q = a.tracks[1] ? pm(a.tracks[1]) : a.pt && a.pt.m; if (!m || !q) return '';
    const half = (annOpt(a, 'angle') || 36) / 2 * Math.PI / 180, an = Math.atan2(q[1] - m[1], q[0] - m[0]), len = annOpt(a, 'len') || Math.max(8, Math.hypot(q[0] - m[0], q[1] - m[1]) * 1.05);
    const pts = [m]; for (let k = 0; k <= 12; k++) { const b = an - half + 2 * half * k / 12; pts.push([m[0] + Math.cos(b) * len, m[1] + Math.sin(b) * len]); }
    return `<g opacity="${al}"><polygon points="${pts.map(q2 => f2(q2[0]) + ',' + f2(q2[1])).join(' ')}" fill="${col}" fill-opacity=".25" stroke="${col}" stroke-width=".3"/></g>`;
  }
  if (a.type === 'arrow') {
    const ar = annArrowPts(a, t, annGeo(t)); if (!ar || !ar.useM) return '';
    const P = ar.pts.map(q => q.v), e = P[P.length - 1], b = P[P.length - 3], an = Math.atan2(e[1] - b[1], e[0] - b[0]);
    const hd = [[e[0] + Math.cos(an) * 1.2, e[1] + Math.sin(an) * 1.2], [e[0] + Math.cos(an + 2.5) * 1.6, e[1] + Math.sin(an + 2.5) * 1.6], [e[0] + Math.cos(an - 2.5) * 1.6, e[1] + Math.sin(an - 2.5) * 1.6]];
    return `<g opacity="${al}"><path d="M${P.map(q => f2(q[0]) + ',' + f2(q[1])).join('L')}" fill="none" stroke="${col}" stroke-width=".55" stroke-linecap="round" ${annOpt(a, 'style') === 'dashed' ? 'stroke-dasharray="1.4 .9"' : ''}/><path d="M${hd.map(q => f2(q[0]) + ',' + f2(q[1])).join('L')}Z" fill="${col}"/></g>`;
  }
  return '';
}

/* ---------------------------------------------------------------- ⚙ style of the selected annotation */
function annStylePop(a) {
  const pop = $('#annPop');
  const list = ANN_OPTS[a.type] || [];
  if (!list.length) { toast('This one has no style options – the colour (palette), text and length can be changed', 'info', 2500); return; }
  pop.innerHTML = `<div class="small" style="margin:2px 4px 6px"><b>⚙ ${ANN_TYPES[a.type].icon} ${esc(ANN_TYPES[a.type].name)}</b> – ${esc(annName(a))}</div>` + list.map(o => {
    const v = annOpt(a, o.k);
    if (o.type === 'bool') return `<label class="arow"><input type="checkbox" data-aopt="${o.k}" ${v ? 'checked' : ''}> ${esc(o.label)}</label>`;
    if (o.type === 'col') return `<label class="arow"><span class="grow">${esc(o.label)}</span><input type="color" data-aopt="${o.k}" value="${esc(v)}"></label>`;
    return `<label class="arow"><span class="grow">${esc(o.label)}</span><select class="small" data-aopt="${o.k}">${o.choices.map(([cv, cl]) => `<option value="${esc(cv)}" ${String(cv) === String(v) ? 'selected' : ''}>${esc(cl)}</option>`).join('')}</select></label>`;
  }).join('') + '<div class="arow"><button class="small" id="aoReset">↺ default</button><button class="small" id="aoClose">✓ done</button></div>';
  const br = $('#annBar').getBoundingClientRect();
  pop.style.left = Math.round(br.right + 8) + 'px'; pop.style.top = Math.round(Math.max(8, Math.min(br.top, window.innerHeight - 360))) + 'px';
  pop.classList.remove('hidden');
  const pw = pop.getBoundingClientRect().width; if (br.right + 8 + pw > window.innerWidth - 4) pop.style.left = Math.round(Math.max(4, br.left - 8 - pw)) + 'px';
  pop.querySelectorAll('[data-aopt]').forEach(el => {
    el.onchange = () => {
      const o = list.find(x => x.k === el.dataset.aopt); if (!o) return;
      let v = o.type === 'bool' ? el.checked : el.value;
      if (o.type === 'sel' && typeof o.def === 'number') v = Number(v);
      checkpoint(); a.opt = Object.assign({}, a.opt, { [o.k]: v }); annChanged();
    };
  });
  pop.querySelector('#aoReset').onclick = () => { checkpoint(); delete a.opt; annChanged(); pop.classList.add('hidden'); annStylePop(a); };
  pop.querySelector('#aoClose').onclick = () => pop.classList.add('hidden');
}
