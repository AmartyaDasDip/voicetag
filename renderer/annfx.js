/* TACTIQ ANALYST – annotation helpers (3.5, styles reworked in 3.6).
   · the ⚙ style options of each kind and the style panel of the selected annotation
   · the picture under the annotations: live the video, in a saved video its frames read in order by ffmpeg (players
     are keyed in front with it; the highlight, magnifier, ghost and zoom show him)
   · players in front without the graphics card (processor key), cut-outs of a player, the 🎥 zoom, speed, the points
     of arrows and vision cones, the 2D pitch versions.
   How each kind looks: annpaint.js; how it is laid into the picture: annrender.js. */
'use strict';
const AFX = { layers: {}, vid: null, vidSrc: '' };

/* ---------------------------------------------------------------- style options of each kind */
const AP_AREAS = [['glass', '◌ glass – light at the edge'], ['dots', '⁙ glass with dots'], ['hatch', '▨ stripes'], ['grid', '▦ grid'], ['flat', '■ flat']];
const ANN_OPTS = {
  ring: [
    { k: 'style', label: 'Ring', type: 'sel', def: 'holo', choices: AP_RING_STYLES },
    { k: 'col2', label: 'Second colour', type: 'col', def: '#ffffff' },
    { k: 'size', label: 'Size', type: 'sel', def: 1, choices: [[0.75, 'small'], [1, 'normal'], [1.3, 'big']] },
    { k: 'shape', label: 'Shape', type: 'sel', def: 'circle', choices: [['circle', '○ circle'], ['square', '□ square'], ['diamond', '◇ diamond'], ['triangle', '△ triangle'], ['hex', '⬡ hexagon']] },
    { k: 'spin', label: 'Turning', type: 'bool', def: true },
    { k: 'glass', label: 'Glass cylinder on it', type: 'bool', def: true },
    { k: 'pointer', label: 'Over the head', type: 'sel', def: 'none', choices: [['none', 'nothing'], ['name', 'name box'], ['number', 'number'], ['arrow', '▼ marker']] }
  ],
  label: [{ k: 'callout', label: 'Box', type: 'sel', def: 'dark', choices: [['dark', 'dark (orange name)'], ['light', 'light (red name)']] }],
  glow: [
    { k: 'strength', label: 'Outline', type: 'sel', def: 1, choices: [[0.6, 'thin'], [1, 'normal'], [1.6, 'thick']] },
    { k: 'tint', label: 'Colour him in', type: 'bool', def: false },
    { k: 'ring', label: 'Ring at the feet', type: 'bool', def: true },
    { k: 'callout', label: 'Text box', type: 'sel', def: 'dark', choices: [['dark', 'dark'], ['light', 'light']] }
  ],
  lens: [
    { k: 'size', label: 'Size', type: 'sel', def: 1, choices: [[0.75, 'small'], [1, 'normal'], [1.35, 'big']] },
    { k: 'zoom', label: 'Zoom', type: 'sel', def: 0, choices: [[0, 'fit the player'], [2, '2×'], [3, '3×'], [4, '4×']] },
    { k: 'side', label: 'Where', type: 'sel', def: 'auto', choices: [['auto', 'automatic'], ['ne', '↗ above right'], ['nw', '↖ above left'], ['se', '↘ below right'], ['sw', '↙ below left']] },
    { k: 'label', label: 'Name under it', type: 'bool', def: true }
  ],
  speed: [
    { k: 'unit', label: 'Unit', type: 'sel', def: 'kmh', choices: [['kmh', 'km/h'], ['ms', 'm/s'], ['mph', 'mph']] },
    { k: 'max', label: 'Show the top speed', type: 'bool', def: true },
    { k: 'callout', label: 'Box', type: 'sel', def: 'dark', choices: [['dark', 'dark'], ['light', 'light']] }
  ],
  ghost: [
    { k: 'arrow', label: 'Arrow to him', type: 'bool', def: true },
    { k: 'tint', label: 'Coloured', type: 'bool', def: true }
  ],
  vision: [
    { k: 'angle', label: 'Width', type: 'sel', def: 36, choices: [[20, 'narrow'], [36, 'normal'], [60, 'wide']] },
    { k: 'len', label: 'Length', type: 'sel', def: 0, choices: [[0, 'to the target'], [15, '15 m'], [30, '30 m']] },
    { k: 'side', label: 'Side vision (wide, faint)', type: 'bool', def: true },
    { k: 'arcs', label: 'Distance arcs', type: 'bool', def: true },
    { k: 'pulse', label: 'Light running out', type: 'bool', def: true },
    { k: 'blind', label: 'Blind side behind him', type: 'bool', def: false }
  ],
  arrow: [
    { k: 'style', label: 'Line', type: 'sel', def: 'solid', choices: [['solid', '━ solid'], ['dashed', '┅ bars'], ['wavy', '〰 wavy (dribble)'], ['double', '═ double']] },
    { k: 'curve', label: 'Curve', type: 'sel', def: 0, choices: [[-0.6, '↶ strong left'], [-0.3, '↶ left'], [0, 'straight'], [0.3, 'right ↷'], [0.6, 'strong right ↷']] },
    { k: 'lift', label: 'Height', type: 'sel', def: 0, choices: [[0, 'on the grass'], [3, 'in the air (pass)'], [8, 'high (long ball)']] },
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.7, 'thin'], [1, 'normal'], [1.5, 'thick']] },
    { k: 'meters', label: 'Length in metres', type: 'bool', def: false }
  ],
  run: [{ k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.7, 'thin'], [1, 'normal'], [1.5, 'wide']] }, { k: 'flow', label: 'Chevrons running along it', type: 'bool', def: true }, { k: 'ring', label: 'Ring at his feet', type: 'sel', def: 'classic', choices: AP_RING_STYLES.concat([['none', 'no ring']]) }],
  chain: [
    { k: 'band', label: 'Band on the grass', type: 'bool', def: true },
    { k: 'slab', label: 'Raised band (3D edge)', type: 'bool', def: true },
    { k: 'rings', label: 'Rings at the players', type: 'sel', def: 'duo', choices: AP_RING_STYLES.concat([['none', 'no rings']]) },
    { k: 'labels', label: 'Gaps in metres', type: 'bool', def: true },
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.6, 'thin'], [1, 'normal'], [1.6, 'wide']] },
    { k: 'area', label: 'Area (with the shaded area)', type: 'sel', def: 'glass', choices: AP_AREAS }
  ],
  zone: [
    // the shape of a box zone can be changed afterwards (a triangle, polygon or free shape keeps its points)
    { k: 'shape', label: 'Shape', type: 'sel', def: 'rect', field: true, when: a => !(a.poly || a.ipoly), choices: [['rect', '▭ rectangle'], ['rounded', '▢ rounded box'], ['ellipse', '○ circle / oval'], ['diamond', '◇ diamond (rhombus)'], ['hex', '⬡ hexagon']] },
    { k: 'area', label: 'Area', type: 'sel', def: 'glass', choices: AP_AREAS.concat([['none', '□ edge only']]) },
    { k: 'edge', label: 'Edge', type: 'sel', def: 'solid', choices: [['solid', '━ solid'], ['dashed', '┅ dashed'], ['none', 'none']] },
    { k: 'wall', label: 'See-through wall on the edge', type: 'bool', def: false },
    { k: 'lengths', label: 'Sizes in metres (sides, radius, area)', type: 'bool', def: false },
    { k: 'focus', label: 'Rest of the picture grey', type: 'bool', def: false },
    { k: 'count', label: 'Players inside (3 v 2)', type: 'bool', def: false }
  ],
  shape: [
    { k: 'area', label: 'Area', type: 'sel', def: 'glass', choices: AP_AREAS },
    { k: 'rings', label: 'Rings', type: 'sel', def: 'duo', choices: AP_RING_STYLES },
    { k: 'col2', label: 'Frame and arrows', type: 'col', def: '#ffd23b' }
  ],
  spot: [{ k: 'beam', label: 'Column of light', type: 'bool', def: true }, { k: 'dim', label: 'Rest of the picture darker', type: 'bool', def: true }],
  // 5.0
  stop: [
    { k: 'hold', label: 'How long', type: 'sel', def: 4, field: true, choices: [[2, '2 s'], [3, '3 s'], [4, '4 s'], [5, '5 s'], [6, '6 s'], [8, '8 s'], [10, '10 s'], [15, '15 s'], [20, '20 s']] },
    { k: 'order', label: 'The graphics come in', type: 'sel', def: 'one', choices: [['one', 'one after another'], ['all', 'all at once']] },
    { k: 'wait', label: 'Until I press ▶ (only here – a saved video uses the seconds)', type: 'bool', def: false }
  ],
  slow: [{ k: 'rate', label: 'Speed', type: 'sel', def: 0.5, field: true, choices: [[0.25, '25 % – very slow'], [0.35, '35 %'], [0.5, '50 % – half speed'], [0.75, '75 %']] }],
  zoom: [
    { k: 'zoom', label: 'How close', type: 'sel', def: 2, choices: [[1.5, '1.5×'], [2, '2×'], [2.5, '2.5×'], [3, '3×']] },
    { k: 'ease', label: 'Zoom in / out over', type: 'sel', def: 0.8, choices: [[0.4, '0.4 s'], [0.8, '0.8 s'], [1.5, '1.5 s']] }
  ]
};
ANN_OPTS.link = ANN_OPTS.chain.filter(o => o.k !== 'area').map(o => o.k === 'rings' ? Object.assign({}, o, { def: 'classic' }) : o);
ANN_OPTS.backline = ANN_OPTS.link.map(o => o.k === 'rings' ? Object.assign({}, o, { def: 'duo' }) : o);
// an option of an annotation (its own value or the default); 3.5 projects: rings on/off → a style or none
function annOpt(a, k) {
  let v = a.opt && a.opt[k] !== undefined ? a.opt[k] : undefined;
  if (k === 'rings' && typeof v === 'boolean') v = v ? undefined : 'none';
  if (v !== undefined) return v;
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
  const any = (TR.anns || []).some(a => a.t1 > t0 && a.t0 < t1 && !ANN_SCREEN.has(a.type) && !STOP_NONE.has(a.type) || (a.type === 'zoom' && a.t1 > t0 && a.t0 < t1));
  if (!any || !((TR.anns || []).some(annWantsFrame) || annKeyOn())) return { frame: async () => null, close: async () => {} };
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
const annWantsFrame = a => ['glow', 'lens', 'ghost', 'zoom'].includes(a.type) || (a.type === 'zone' && annOpt(a, 'focus'));
// does drawing the annotations at t need the picture? (players in front, highlight, magnifier, ghost, grey surroundings)
function annNeedsFrame(t) {
  const list = annActive(t); if (!list.length) return false;
  return list.some(annWantsFrame) || (annKeyOn() && list.some(a => !ANN_SCREEN.has(a.type)));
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
// the corners of a ring shape around a pitch point (metres)
function annShapePts(m, R, shape, rot = 0) {
  const n = shape === 'square' || shape === 'diamond' ? 4 : shape === 'triangle' ? 3 : shape === 'hex' ? 6 : 40;
  const a0 = (shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : 0) + rot;
  const r = shape === 'square' ? R * 1.15 : shape === 'triangle' ? R * 1.3 : R;
  return Array.from({ length: n }, (_, k) => [m[0] + Math.cos(a0 + k / n * Math.PI * 2) * r, m[1] + Math.sin(a0 + k / n * Math.PI * 2) * r]);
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
  const sx = fwid / W, sy = fhei / H;
  // the AI box of the picture round his feet, when there is one, is the best frame for him
  let bx = null;
  if (typeof pickBoxes === 'function' && !Ann.exporting) { let best = 1e9; pickBoxes().forEach(b => { const d = Math.hypot((b.x + b.w / 2) * W - p.x * W, (b.y + b.h) * H - p.y * H); if (d < bh * 0.35 && d < best) { best = d; bx = b; } }); }
  const w = Math.max(4, Math.ceil(bx ? bx.w * W * 1.25 : bh * 0.84)), h = Math.max(4, Math.ceil(bx ? bx.h * H * 1.12 : bh * 1.22));
  const x = Math.round((bx ? (bx.x + bx.w / 2) * W : p.x * W) - w / 2), y = Math.round(bx ? bx.y * H - bx.h * H * 0.06 : p.y * H - bh * 1.12);
  const c = afxLayer(key, w, h, true), cx = c.getContext('2d', { willReadFrequently: true });
  cx.clearRect(0, 0, w, h); cx.drawImage(frame, x * sx, y * sy, w * sx, h * sy, 0, 0, w, h);
  const id = cx.getImageData(0, 0, w, h), d = id.data;
  // soft: not-grass pixels kept, grass gone, fading out at the sides and the top of the frame
  for (let yy = 0; yy < h; yy++) {
    const fy = smooth(0, h * 0.06, yy) * (1 - smooth(h * 0.96, h, yy));
    for (let xx = 0; xx < w; xx++) {
      const i = (yy * w + xx) * 4, fx = smooth(0, w * 0.12, xx) * (1 - smooth(w * 0.88, w, xx));
      d[i + 3] = Math.round(255 * fx * fy * (1 - smooth(0.25, 0.75, arGrassy(d[i], d[i + 1], d[i + 2]))));
    }
  }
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

/* ---------------------------------------------------------------- 👁 vision cone */
function annVisionTarget(a, t, g) {
  if (a.tracks[1]) { const q = annPos(annTrack(a.tracks[1]), t); return q ? { x: q.x, y: q.y, m: q.m } : null; }
  return annPointAt(a.pt, t, g);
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
  if (a.type === 'shape') {
    const d = annTeamDepth(a.team, t), pts = d.list.filter(o => !o.gk).map(o => o.p.m).filter(Boolean); if (pts.length < 3) return '';
    const hull = apHull(pts), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return `<g opacity="${al}"><polygon points="${hull.map(q => f2(q[0]) + ',' + f2(q[1])).join(' ')}" fill="${col}" fill-opacity=".25" stroke="${col}" stroke-width=".35"/><rect x="${f2(x0 - 1)}" y="${f2(y0 - 1)}" width="${f2(x1 - x0 + 2)}" height="${f2(y1 - y0 + 2)}" fill="none" stroke="${esc(annOpt(a, 'col2') || '#ffd23b')}" stroke-width=".3"/><text x="${f2((x0 + x1) / 2)}" y="${f2(y1 + 3)}" font-size="2" text-anchor="middle" fill="#fff" font-weight="700" stroke="#000" stroke-width=".3" paint-order="stroke">${fmtMs(x1 - x0)} × ${fmtMs(y1 - y0)}</text></g>`;
  }
  return typeof annSvgPlus === 'function' ? annSvgPlus(a, t, al, col) : '';
}

/* ---------------------------------------------------------------- ⚙ style of the selected annotation */
function annStylePop(a) {
  const pop = $('#annPop');
  const list = (ANN_OPTS[a.type] || []).filter(o => !o.when || o.when(a));
  if (!list.length) { toast('This one has no style options – the colour (palette), text and length can be changed', 'info', 2500); return; }
  pop.innerHTML = `<div class="small" style="margin:2px 4px 6px"><b>⚙ ${ANN_TYPES[a.type].icon} ${esc(ANN_TYPES[a.type].name)}</b> – ${esc(annName(a))}</div>` + list.map(o => {
    const v = o.field ? (a[o.k] || o.def) : annOpt(a, o.k);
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
      checkpoint(); if (o.field) a[o.k] = v; else a.opt = Object.assign({}, a.opt, { [o.k]: v }); annChanged();
    };
  });
  pop.querySelector('#aoReset').onclick = () => { checkpoint(); delete a.opt; annChanged(); pop.classList.add('hidden'); annStylePop(a); };
  pop.querySelector('#aoClose').onclick = () => pop.classList.add('hidden');
}
