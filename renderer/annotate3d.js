/* TACTIQ ANALYST – annotations in the 3D view (3.2; broadcast look 3.8).
   3.8: everything that lies on the grass is painted by the video's own painters (annpaint.js) into a top-down picture
   of that part of the pitch, laid on the 3D grass as a texture – rings, bands, zones of every shape, arrows, the
   offside shade and the metres painted on the grass look exactly as on the video, the letters turned to the 3D
   camera. What stands up is built in 3D: see-through walls (zone, offside), the light column of a spotlight, the arc
   of a pass in the air, the ghost figure and broadcast callout boxes; captions are drawn over the 3D picture.
   Players and annotations can be clicked in 3D (annotate3dPointer); zones of any shape can be drawn on the 3D grass. */
'use strict';

const A3 = { objs: new Map(), tex: null, hover: null, ground: null, hits: [], hitMap: null, zpts: null, cursor: null, fontsOK: false };

/* ---------------------------------------------------------------- textures (white, tinted by the material colour) */
function a3Canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function a3Textures() {
  if (A3.tex) return A3.tex;
  const T = V3.T, mk = (c, rep) => { const t = new T.CanvasTexture(c); if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; } t.__shared = true; return t; };
  // see-through walls and columns: strongest at the grass (bottom of the picture = v 0), fading upwards
  const fade = (a0, a1) => a3Canvas(4, 128, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, `rgba(255,255,255,${a0})`); g.addColorStop(1, `rgba(255,255,255,${a1})`); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  A3.tex = { wall: mk(fade(0.6, 0.14)), column: mk(fade(0.5, 0.12)) };
  // the broadcast fonts for callouts: draw the boxes again once they have loaded
  if (document.fonts) Promise.all(['700 40px "TQ Barlow Condensed"', '600 40px "TQ Barlow"', '700 40px "TQ Barlow"'].map(f => document.fonts.load(f))).then(() => { A3.fontsOK = true; A3.objs.forEach(o => { if (o.label) o.label.key = null; }); V3.dirty = true; }).catch(() => {});
  return A3.tex;
}

/* ---------------------------------------------------------------- small builders */
function a3Mat(col, o = {}) {
  const T = V3.T, { ground, ...rest } = o;
  const m = new T.MeshBasicMaterial(Object.assign({ color: col, transparent: true, depthWrite: false, side: T.DoubleSide }, rest));
  if (ground) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }   // drawn on the grass without flicker
  return m;
}
function a3Flat(geo, mat, y) { const m = new V3.T.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; }
// vertical wall standing on world points [[x, z], …] from y0 to y1; v = 0 at the bottom, 1 at the top
function a3Curtain(pts, h, closed = false, y0 = 0.02) {
  const T = V3.T, P = closed ? pts.concat([pts[0]]) : pts, n = P.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) { if (i) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); pos.set([P[i][0], y0, P[i][1], P[i][0], h, P[i][1]], i * 6); uv.set([acc, 0, acc, 1], i * 4); if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function a3SetGeo(mesh, geo) { if (mesh.geometry) mesh.geometry.dispose(); mesh.geometry = geo; }
// a broadcast callout over a player (always facing the camera, the same size on screen): a dark (or light) box with
// a coloured bar, the name in the colour, an optional second line in grey, and a little pointer down to the player
function a3Label(col, size = 0.032, dark = true) {
  const T = V3.T, c = document.createElement('canvas'); c.width = 512; c.height = 144;
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
  sp.renderOrder = 30; sp.center.set(0.5, 0);
  const L = { sp, text: null, key: null, col, set(text, colour, line2) {
    colour = colour || L.col; const key = text + '|' + colour + '|' + (line2 || '') + (A3.fontsOK ? 1 : 0);
    if (key === L.key) return; L.key = key; L.text = text; L.col = colour;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    const cond = '"TQ Barlow Condensed", "Arial Narrow", "Segoe UI", sans-serif', reg = '"TQ Barlow", "Segoe UI", sans-serif';
    let f1 = line2 ? 52 : 60; const f2 = 30; x.font = `700 ${f1}px ${cond}`;
    const fit = () => Math.max(x.measureText(text).width, line2 ? (x.font = `600 ${f2}px ${reg}`, x.measureText(line2).width) : 0);
    let tw = fit(); while (tw + 64 > c.width - 16 && f1 > 30) { f1 -= 4; x.font = `700 ${f1}px ${cond}`; tw = fit(); }
    const w = Math.min(c.width - 16, tw + 64), h = line2 ? 104 : 84, x0 = (c.width - w) / 2, y0 = 6, bar = 10;
    x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 12; x.shadowOffsetY = 4;
    x.beginPath(); x.rect(x0, y0, w, h); x.moveTo(c.width / 2 - 16, y0 + h); x.lineTo(c.width / 2, y0 + h + 22); x.lineTo(c.width / 2 + 16, y0 + h);
    x.fillStyle = dark ? 'rgba(24,28,34,.95)' : 'rgba(246,247,249,.97)'; x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = colour; x.fillRect(x0, y0, bar, h);
    const tx = x0 + bar + (w - bar) / 2, lum = typeof luma === 'function' ? luma(colour) : 0.6;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${f1}px ${cond}`; x.fillStyle = dark ? (lum < 0.25 ? '#ffffff' : colour) : (lum > 0.75 ? '#111111' : shade(colour, -0.25));
    x.fillText(text, tx, y0 + (line2 ? f1 * 0.62 : h / 2 + 3));
    if (line2) { x.font = `600 ${f2}px ${reg}`; x.fillStyle = dark ? '#aab2bd' : '#5a636e'; x.fillText(line2, tx, y0 + h - f2 * 0.78); }
    tex.needsUpdate = true; L.w = w;
  } };
  sp.scale.set(size * 1.55 * c.width / c.height, size * 1.55, 1);
  return L;
}
const a3W = m => v3W(m[0], m[1]);
function a3Pos(id, t) { const p = annPos(annTrack(id), t); return p && p.m ? p : null; }

/* ---------------------------------------------------------------- the grass: a top-down picture painted like the video */
// the part of the pitch the active annotations draw on (metres, in steps of 4 m), or null
function a3GroundBounds(list, t) {
  const { L, W } = pitchDims(), b = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (p, r = 7) => { if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return; b[0] = Math.min(b[0], p[0] - r); b[1] = Math.min(b[1], p[1] - r); b[2] = Math.max(b[2], p[0] + r); b[3] = Math.max(b[3], p[1] + r); };
  list.forEach(a => {
    if (ANN_NOT3D.has(a.type)) return;
    // 5.0
    if (a.type === 'heat') { add([0, 0], 1); add([L, W], 1); return; }
    if (a.type === 'pen') { (a.pts || []).forEach(p => { if (p.m) add(p.m, 3); }); return; }
    if (a.type === 'units' || a.type === 'marking') { TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (a.type === 'units' && tk.team !== a.team)) return; const p = annPos(tk, t); if (p && p.m) add(p.m, 5); }); return; }
    if (a.type === 'packing') { (a.tracks || []).forEach(id => { const p = a3Pos(id, t); if (p) { add([p.m[0], 0], 2); add([p.m[0], W], 2); } }); return; }
    if (a.type === 'trail') { const len = Number(annOpt(a, 'len')) || Math.max(0, t - a.t0); for (let s = Math.max(0, t - len); s <= t; s += 0.25) { const p = a3Pos(a.tracks[0], s); if (p) add(p.m, 4); } return; }
    if (a.type === 'gtext') { if (a.pt && a.pt.m) add(a.pt.m, (annOpt(a, 'size') || 3.6) * Math.max(2, String(a.text || '').length * 0.3) + 2); return; }
    // 4.2: the whole pitch (grid, cells), the ball's spot and the goal, a player's team-mates and opponents
    if (a.type === 'pitch' || a.type === 'space') { add([0, 0], 1); add([L, W], 1); return; }
    if (a.type === 'freekick') { if (a.pt && a.pt.m) { add(a.pt.m, 11); add([a.pt.m[0] < L / 2 ? 0 : L, W / 2], 6); } return; }
    if (a.type === 'balltrail') { const b = typeof ballTrack === 'function' && ballTrack(); if (b) for (let s = Math.max(a.t0, t - 3); s <= t; s += 0.25) { const q = annPos(b, s); if (q && q.m) add(q.m, 3); } return; }
    if (a.type === 'passes' || a.type === 'pressure' || a.type === 'shot' || a.type === 'cover' || a.type === 'scan') {
      const p = a3Pos(a.tracks[0], t); if (!p) return;
      add(p.m, a.type === 'passes' ? 42 : a.type === 'pressure' ? 13 : a.type === 'scan' ? 18 : a.type === 'cover' ? 20 : 4);
      if (a.type === 'shot') add([annOwnGoal(annTrack(a.tracks[0]).team, t) === 0 ? L : 0, W / 2], 6);
      (a.tracks || []).slice(1).forEach(id => { const q = a3Pos(id, t); if (q) add(q.m, 4); }); if (a.pt && a.pt.m) add(a.pt.m, 4);
      return;
    }
    if (a.type === 'zone') { const Z = annZoneOutline(a, 24); if (Z && !Z.img) Z.P.forEach(p => add(p, 7)); return; }
    if (a.type === 'offside') { const o = annOffside(a, t); if (o) { add([o.x, 0], 3); add([o.x, W], 3); add([o.goal, W / 2], 1); } return; }
    if (a.type === 'backline') { const bl = annBackLine(a, t); if (bl) bl.nodes.forEach(n => add(n.p.m, 8)); return; }
    if (a.type === 'shape') { const d = annTeamDepth(a.team, t); ((d && d.list) || []).forEach(o => add(o.p && o.p.m, 10)); return; }
    if (a.type === 'run') { const p = annRunPath(a); if (p) p.forEach(q => add(q.m, 4)); }
    if (a.type === 'arrow') (a.pts || []).forEach(q => add(q && q.m, 4));
    if (a.pt && a.pt.m) add(a.pt.m, 4);
    (a.tracks || []).forEach(id => { const p = a3Pos(id, t); if (p) add(p.m, a.type === 'vision' ? 32 : 7); });
  });
  if (!(b[2] > b[0] && b[3] > b[1])) return null;
  const q = v => Math.floor(v / 4) * 4, qc = v => Math.ceil(v / 4) * 4;
  return [Math.max(-12, q(b[0])), Math.max(-12, q(b[1])), Math.min(L + 12, qc(b[2])), Math.min(W + 12, qc(b[3]))];
}
// "right" and "away" on the grass as the 3D camera sees them (pitch axes), so painted letters face the camera
function a3View() {
  if (!V3.camera) return { up: [0, -1], right: [1, 0] };   // no 3D camera yet: letters read from the main stand
  const T = V3.T, f = new T.Vector3(); V3.camera.getWorldDirection(f);
  let ax = f.x, ay = f.z, l = Math.hypot(ax, ay);
  if (l < 0.15) { const u = new T.Vector3(0, 1, 0).applyQuaternion(V3.camera.quaternion); ax = u.x; ay = u.z; l = Math.hypot(ax, ay) || 1; }
  ax /= l; ay /= l;
  return { up: [ax, ay], right: [-ay, ax] };
}
const A3_ORDER = ANN_ORDER;
function a3PaintGround(list, t, clk) {
  const T = V3.T, b = a3GroundBounds(list, t);
  let gr = A3.ground;
  if (!b) { if (gr) gr.mesh.visible = false; if (A3.eye) A3.eye.mesh.visible = false; A3.hits = []; A3.hitMap = null; return; }
  const w = b[2] - b[0], h = b[3] - b[1], ppm = clamp((v3Light() ? 1280 : 2048) / Math.max(w, h), 6, 36), W = Math.round(w * ppm), H = Math.round(h * ppm);
  if (!gr || gr.W !== W || gr.H !== H) {
    if (gr) { V3.fx.remove(gr.mesh); gr.mesh.geometry.dispose(); gr.mesh.material.dispose(); gr.tex.dispose(); }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = Math.min(8, V3.gl && V3.gl.capabilities ? V3.gl.capabilities.getMaxAnisotropy() : 1);
    const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const mesh = a3Flat(new T.PlaneGeometry(1, 1), mat, 0.03); mesh.renderOrder = 2;
    gr = A3.ground = { c, tex, mesh, W, H }; V3.fx.add(mesh);
  }
  // 4.4.3: what a player sees (vision cone, scanning) starts at his eyes: it is painted into a second picture of the same
  // part of the pitch, laid at the height of the eyes
  let ey = A3.eye;
  if (!ey || ey.W !== W || ey.H !== H) {
    if (ey) { V3.fx.remove(ey.mesh); ey.mesh.geometry.dispose(); ey.mesh.material.dispose(); ey.tex.dispose(); }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = gr.tex.anisotropy;
    const mesh = a3Flat(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide }), EYE_H); mesh.renderOrder = 3;
    ey = A3.eye = { c, tex, mesh, W, H }; V3.fx.add(mesh);
  }
  const ex = ey.c.getContext('2d'); ex.setTransform(1, 0, 0, 1, 0, 0); ex.globalAlpha = 1; ex.globalCompositeOperation = 'source-over'; ex.clearRect(0, 0, W, H);
  // pitch metres → this picture, top down (its top = the far touchline); letters turned to the 3D camera
  const sx = 1 / w, sy = 1 / h;
  const G = { Hi: [sx, 0, -b[0] * sx, 0, sy, -b[1] * sy, 0, 0, 1], H: [w, 0, b[0], 0, h, b[1], 0, 0, 1], real: true, sg: 1, wmin: 1e-12, W, Hh: H, view: a3View(), top: true };
  const R = arBeginTop(G, gr.c, t), fs = Math.max(11, Math.round(ppm * 1.2)), lw = Math.max(2, ppm * 0.1), hits = [];
  R.eye = new GroundCtx(R, ex); R.eyeUsed = false;
  list.slice().sort((a, b2) => (A3_ORDER[a.type] || 0) - (A3_ORDER[b2.type] || 0)).forEach(a => {
    const fn = window[ANN_PAINT[a.type]]; if (!fn || ANN_NOT3D.has(a.type)) return;
    const al = annAlpha(a, t), hit = { id: a.id, shapes: [] };
    [R.tx, R.kx, ex].forEach(c => { c.save(); c.globalAlpha = al; c.lineCap = 'round'; c.lineJoin = 'round'; });
    try {
      const S = { R, G, ctx: R.tx, a, t, clk, col: a.color || '#ffd23b', fs, lw, hit, frame: null, W, H, al, top: true };
      if (ANN_NEEDS_PLAYER.has(a.type)) { const tk = annTrack(a.tracks[0]); if (tk && annPos(tk, t)) { S.tk = tk; fn(S); } }
      else fn(S);
    } catch (e) { if (!A3.warned) { A3.warned = true; console.error('3D annotation', a.type, e); } }
    [R.tx, R.kx, ex].forEach(c => c.restore());
    if (hit.shapes.length) hits.push(hit);
  });
  // the selected annotation: its dashed outline, painted on the grass too
  const sel = Ann.sel && hits.find(x => x.id === Ann.sel); if (sel) annSelOutline(R.kx, sel, W, lw);
  gr.tex.needsUpdate = true;
  const [cx, cz] = a3W([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
  gr.mesh.position.set(cx, 0.03, cz); gr.mesh.scale.set(w, h, 1); gr.mesh.visible = true;
  if (R.eyeUsed) ey.tex.needsUpdate = true;
  ey.mesh.position.set(cx, EYE_H, cz); ey.mesh.scale.set(w, h, 1); ey.mesh.visible = R.eyeUsed;
  A3.hits = hits; A3.hitMap = { b, W, H, ppm };
}

/* ---------------------------------------------------------------- what stands up: one cached 3D object per annotation */
function a3Key(a) { return [a.type, a.color, (a.tracks || []).join(','), a.text || '', a.team || '', (a.zone || []).join(','), a.shape || '', JSON.stringify(a.poly || null), a.t0, a.t1, JSON.stringify(a.opt || {}), JSON.stringify(a.pt || null), JSON.stringify(a.pts || null)].join('|'); }
const A3_COL_H = 30;   // m: the spotlight's column reaches out of the picture
function a3Build(a) {
  const T = V3.T, X = a3Textures(), col = a.color || '#ffd23b', g = new T.Group(), o = { a, g, key: a3Key(a), parts: {}, mats: [] };
  const M = (opts) => { const m = a3Mat(col, opts); o.mats.push(m); return m; };
  const P = o.parts, add = (k, obj) => { P[k] = obj; obj.userData.annId = a.id; g.add(obj); return obj; };
  const white = () => { const m = a3Mat('#ffffff', {}); o.mats.push(m); return m; };
  if (a.type === 'spot' && annOpt(a, 'beam')) {
    // 4.1: the column of light is the figure's own (stgHalo with a tall beam, as on the board): nothing more here
    void X;
  } else if (a.type === 'zone' && (a.zone || a.poly) && annOpt(a, 'wall')) {
    const Z = annZoneOutline(a, 72), corners = Z && !Z.img ? Z.P.map(p => a3W(p)) : [], curvy = Z && (Z.sh === 'ellipse' || Z.sh === 'free');
    if (corners.length >= 3) {
      add('wall', new T.Mesh(a3Curtain(corners, 1.3, true), M({ map: X.wall })));
      add('top', new T.Mesh(a3Curtain(corners, 1.3, true, 1.22), white()));
      if (!curvy) corners.forEach(([x, z], i) => { const p = add('post' + i, new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 1.3, 6), white())); p.position.set(x, 0.65, z); });
    }
  } else if (a.type === 'offside') {
    add('wall', new T.Mesh(new T.BufferGeometry(), M({ map: X.wall })));
    add('top', new T.Mesh(new T.BufferGeometry(), white()));
    o.label = a3Label(col, 0.03); g.add(o.label.sp);
  } else if (a.type === 'label' || a.type === 'card' || a.type === 'speed' || (a.type === 'ring' && annOpt(a, 'pointer') !== 'none')) {
    if (a.type === 'ring' && annOpt(a, 'pointer') === 'arrow') { const mk = add('marker', new T.Mesh(new T.ConeGeometry(0.3, 0.6, 3), M({ transparent: false }))); mk.rotation.x = Math.PI; mk.material.depthWrite = true; }
    else { o.label = a3Label(col, a.type === 'ring' ? 0.03 : 0.036, a.type !== 'label' || annOpt(a, 'callout') !== 'light'); g.add(o.label.sp); }
  } else if (a.type === 'backline') {
    o.label = a3Label(col, 0.03); g.add(o.label.sp);
  } else if (a.type === 'ghost') {
    const fig = add('fig', new T.Mesh(new T.CapsuleGeometry(0.28, 1.15, 4, 12), M({ opacity: 0.42 }))); fig.position.y = 0.88;
    if (a.text) { o.label = a3Label(col, 0.03); o.label.set(a.text, col); g.add(o.label.sp); }
  } else if (a.type === 'arrow' && (Number(annOpt(a, 'lift')) || 0) > 0) {
    // a pass in the air: the arc above the grass (its shadow line is painted on the grass)
    add('path', new T.Mesh(new T.BufferGeometry(), M({ transparent: false })));
    add('head', new T.Mesh(new T.ConeGeometry(0.42, 1.1, 12), M({ transparent: false })));
    P.path.material.depthWrite = true; P.head.material.depthWrite = true;
    if (a.text) { o.label = a3Label(col, 0.03); o.label.set(a.text, col); g.add(o.label.sp); }
  } else if (a.type === 'arrow' && a.text) {
    o.label = a3Label(col, 0.03); o.label.set(a.text, col); g.add(o.label.sp);
  }
  V3.fx.add(g);
  return o;
}
function a3Dispose(o) {
  V3.fx.remove(o.g);
  o.g.traverse(c => { if (c.geometry && !c.isSprite) c.geometry.dispose(); });   // sprites share one geometry
  o.mats.forEach(m => m.dispose()); (o.tex || []).forEach(t => t.dispose());
  if (o.label) { o.label.sp.material.map.dispose(); o.label.sp.material.dispose(); }
}
const a3Opacity = (o, al) => o.mats.forEach(m => { if (m.userData.base == null) m.userData.base = m.opacity; m.opacity = m.userData.base * al; });

/* ---------------------------------------------------------------- every frame */
function v3Anns(t) {
  const T = V3.T; if (!T || !V3.fx) return;
  // older objects of the 3.1 renderer
  (V3.fx.userData.ann || []).forEach(o => { V3.fx.remove(o); v3Dispose(o); }); V3.fx.userData.ann = [];
  const live = new Set(), active = annActive(t), clk = annClock(t), spot = new Map();
  V3.annAnim = active.length > 0;
  a3Textures();
  try { a3PaintGround(active, t, clk); } catch (e) { if (!A3.warned) { A3.warned = true; console.error('3D grass', e); } }
  active.forEach(a => {
    live.add(a.id);
    let o = A3.objs.get(a.id);
    if (o && o.key !== a3Key(a)) { a3Dispose(o); o = null; }
    if (!o) { o = a3Build(a); A3.objs.set(a.id, o); }
    const al = annAlpha(a, t), sel = Ann.sel === a.id;
    o.g.visible = true;
    try { a3Update(o, a, t, clk, al, spot); } catch (e) { o.g.visible = false; }
    a3Opacity(o, al);
    if (o.label) o.label.sp.material.opacity = al;
    // the selected annotation pulses brighter
    if (sel) o.mats.forEach(m => { m.opacity = Math.min(1, m.opacity * (1.25 + 0.25 * Math.sin(clk * 6))); });
  });
  A3.objs.forEach((o, id) => {
    if (live.has(id)) return;
    if (!annById(id)) { a3Dispose(o); A3.objs.delete(id); } else o.g.visible = false;
  });
  // light up spotlighted and highlighted players (4.0: a ring and a column of light on the figure, off again after)
  V3.figs.forEach((f, id) => {
    const c = spot.get(id) || null;
    if (!f.fig) return;
    const drop = () => { if (f.annHalo) { f.g.remove(f.annHalo); f.annHalo.traverse(m => { if (m.material) m.material.dispose(); }); f.annHalo = null; } };
    if (!c) { drop(); return; }
    const hk = c.col + (c.beam ? '|beam' : '');
    if (!f.annHalo || f.annHalo.userData.key !== hk) { drop(); f.annHalo = stgHalo(V3.T, c.col, { beam: !!c.beam, tall: true, light: V3.lightNow }); f.annHalo.userData.key = hk; f.g.add(f.annHalo); }
    const u = f.annHalo.userData, k = Math.min(1, c.k * 2.2);
    u.ring.material.opacity = k; u.pool.material.opacity = 0.55 * k; if (u.beam) u.beam.material.opacity = k;
  });
}
function a3Update(o, a, t, clk, al, spot) {
  const T = V3.T, P = o.parts, col = a.color || '#ffd23b';
  const at = id => { const p = a3Pos(id, t); if (!p) { o.g.visible = false; return null; } const [x, z] = a3W(p.m); o.g.position.set(x, 0, z); return p; };
  if (a.type === 'spot') {
    if (!at(a.tracks[0])) return;
    const k = ease.out(annIn(a, t, 0.5));
    if (P.column) { P.column.scale.set(1, Math.max(0.01, k), 1); P.column.position.y = A3_COL_H / 2 * k; }
    spot.set(a.tracks[0], { col, k: 0.4 * al, beam: annOpt(a, 'beam') !== false });
    return;
  }
  if (a.type === 'glow') { if (at(a.tracks[0])) spot.set(a.tracks[0], { col, k: 0.6 * al }); return; }
  if (a.type === 'label' || a.type === 'card') {
    const tk = annTrack(a.tracks[0]); if (!at(a.tracks[0])) return;
    const name = a.text || trackLabel(tk), sub = tk && tk.kind === 'player' ? teamName(tk.team) : '';
    o.label.set(name, col, sub); o.label.sp.position.set(0, 2.35 + 0.5 * ease.out(annIn(a, t, 0.36)), 0);
    return;
  }
  if (a.type === 'speed') {
    if (!at(a.tracks[0])) return;
    const v = annSpeedAt(annTrack(a.tracks[0]), t);
    o.label.set(v == null ? '…' : annSpeedTxt(v, annOpt(a, 'unit')), col, 'speed'); o.label.sp.position.set(0, 2.6, 0);
    return;
  }
  if (a.type === 'ring') {
    if (!at(a.tracks[0])) return;
    if (P.marker) { P.marker.position.y = 2.5 + Math.abs(Math.sin(clk * 3)) * 0.3; P.marker.rotation.y = clk * 2; }
    if (o.label) { const tk = annTrack(a.tracks[0]); o.label.set(annOpt(a, 'pointer') === 'number' ? trackShort(tk) : a.text || trackLabel(tk), col); o.label.sp.position.set(0, 2.5, 0); }
    return;
  }
  if (a.type === 'zone') {
    const k = ease.inOut(annIn(a, t, 0.55)); o.g.scale.set(1, Math.max(0.01, k), 1);
    return;
  }
  if (a.type === 'backline') {
    const b = annBackLine(a, t); if (!b) { o.g.visible = false; return; }
    const W3 = b.nodes.map(n => a3W(n.p.m)), n = W3.length, c = W3.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
    o.label.set(`${a.text || 'Back line'} · ${Math.round(b.height)} m`, col); o.label.sp.position.set(c[0], 2.6, c[1]);
    return;
  }
  if (a.type === 'ghost') {
    const q = a.pt && a.pt.m; if (!q || !a3Pos(a.tracks[0], t)) { o.g.visible = false; return; }
    const B = a3W(q), k = ease.out(annIn(a, t, 0.6, 0.3));
    P.fig.position.set(B[0], 0.88, B[1]); P.fig.material.userData.base = 0.42 * k;
    if (o.label) o.label.sp.position.set(B[0], 2.4, B[1]);
    return;
  }
  if (a.type === 'arrow') {
    const ar = annArrowPts(a, t, annGeo(t)); if (!ar || !ar.useM) { o.g.visible = false; return; }
    const lift = Number(annOpt(a, 'lift')) || 0, gr = ease.inOut(annIn(a, t, 0.7)), vis = ar.pts.filter(q => q.s <= gr + 1e-6);
    if (vis.length < 2) { if (P.path) P.path.visible = P.head.visible = false; return; }
    const W3 = vis.map(q => a3W(q.v)), hgt = q => 0.12 + 4 * lift * q.s * (1 - q.s);
    if (P.path) {
      P.path.visible = P.head.visible = true;
      const pts = vis.map((q, i) => new T.Vector3(W3[i][0], hgt(q), W3[i][1])), curve = new T.CatmullRomCurve3(pts);
      a3SetGeo(P.path, new T.TubeGeometry(curve, 48, 0.13 * (annOpt(a, 'width') || 1), 10));
      const e = pts[pts.length - 1], dir = curve.getTangent(1).normalize();
      P.head.position.copy(e); P.head.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
    }
    if (o.label) { const m = W3[Math.floor(W3.length / 2)]; o.label.sp.position.set(m[0], 1.4 + lift, m[1]); }
    return;
  }
  if (a.type === 'offside') {
    const off = annOffside(a, t); if (!off) { o.g.visible = false; return; }
    const { W } = pitchDims(), k = ease.inOut(annIn(a, t, 0.6)), [x] = a3W([off.x, 0]), z0 = -W / 2, z1 = z0 + W * k;
    a3SetGeo(P.wall, a3Curtain([[x, z0], [x, z1]], 2.3)); a3SetGeo(P.top, a3Curtain([[x, z0], [x, z1]], 2.3, false, 2.21));
    o.label.set(a.text || (off.approx ? 'Offside line (no GK)' : 'Offside line'), col); o.label.sp.position.set(x, 2.6, z1 - 2);
  }
}

/* ---------------------------------------------------------------- camera that frames the annotations */
function annWorldBox(t) {
  const pts = [];
  annActive(t).forEach(a => {
    if (a.type === 'zone' && (a.zone || a.poly)) { const Z = annZoneOutline(a, 24); if (Z && !Z.img) Z.P.forEach(p => pts.push(a3W(p))); return; }
    if (a.type === 'offside') { const o = annOffside(a, t); if (o) { const [x] = a3W([o.x, 0]); pts.push([x, -10], [x, 10]); } return; }
    if (a.type === 'backline') { const b = annBackLine(a, t); if (b) b.nodes.forEach(n => pts.push(a3W(n.p.m))); return; }
    if (a.type === 'shape') { const d = annTeamDepth(a.team, t); ((d && d.list) || []).forEach(o => { if (o.p && o.p.m) pts.push(a3W(o.p.m)); }); return; }
    if (a.type === 'run') { const p = annRunPath(a); if (p) p.filter(q => q.m).forEach(q => pts.push(a3W(q.m))); return; }
    if (a.type === 'arrow') { (a.pts || []).forEach(q => { if (q && q.m) pts.push(a3W(q.m)); }); return; }
    if (a.pt && a.pt.m) pts.push(a3W(a.pt.m));
    (a.tracks || []).forEach(id => { const p = a3Pos(id, t); if (p) pts.push(a3W(p.m)); });
  });
  if (!pts.length) return null;
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { cx, cz, r: Math.max(8, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2) };
}

/* ---------------------------------------------------------------- clicking and drawing in 3D */
function a3Ray(e, cv) {
  const T = V3.T, r = cv.getBoundingClientRect(), v = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  const rc = new T.Raycaster(); rc.setFromCamera(v, V3.camera); return rc;
}
// the player figure under the mouse
function a3PickTrack(e, cv) {
  const rc = a3Ray(e, cv), groups = []; V3.figs.forEach(f => { if (f.g.visible && f.tk.kind !== 'ball') groups.push(f.g); });
  const parts = new Set(Object.values(STG.geo || {})), hit = rc.intersectObjects(groups, true).find(h => h.object.isMesh && parts.has(h.object.geometry));
  if (hit) { let o = hit.object; while (o && !o.userData.tkId) o = o.parent; return o ? annTrack(o.userData.tkId) : null; }
  // near the feet on the grass, for far-away figures
  const g = a3Ground(rc); if (!g) return null;
  let best = null; V3.figs.forEach(f => { if (!f.g.visible || f.tk.kind === 'ball') return; const d = Math.hypot(f.g.position.x - g.x, f.g.position.z - g.z); if (d < 1.6 && (!best || d < best.d)) best = { d, tk: f.tk }; });
  return best && best.tk;
}
// the annotation under the mouse: what stands up by its 3D parts, what lies on the grass by the outlines its painter left
function a3PickAnn(e, cv) {
  const rc = a3Ray(e, cv), objs = []; A3.objs.forEach(o => { if (o.g.visible) objs.push(o.g); });
  const hit = rc.intersectObjects(objs, true).find(h => h.object.userData.annId); if (hit) return hit.object.userData.annId;
  const g = a3Ground(rc), m = A3.hitMap; if (!g || !m) return null;
  const { L, W } = pitchDims(), X = g.x + L / 2, Y = g.z + W / 2;
  const px = (X - m.b[0]) / (m.b[2] - m.b[0]) * m.W, py = (Y - m.b[1]) / (m.b[3] - m.b[1]) * m.H;
  const h = annHitTest(A3.hits, px, py, m.ppm * 0.9); return h ? h.id : null;
}
function a3Ground(rc) { const T = V3.T, p = new T.Vector3(); return rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p) ? p : null; }
const a3Pitch = g => { const { L, W } = pitchDims(); return [Math.round((g.x + L / 2) * 100) / 100, Math.round((g.z + W / 2) * 100) / 100]; };
// the corners clicked on the 3D grass make the zone (triangle, polygon)
function a3ZoneFinish() {
  const P = (A3.zpts || []).filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 0.2);
  A3.zpts = null; V3.dirty = true;
  if (P.length < 3) { toast('A zone needs at least three corners', 'bad', 2000); return null; }
  return annAddZone(annZoneFields(Ann.zshape === 'tri' ? 'tri' : 'poly', P, false));
}
// called by the 3D canvas before it turns / moves the camera: true = the click was used here
function annotate3dPointer(type, e, cv) {
  if (V3.exporting) return false;
  if (type === 'move') {
    const tk = a3PickTrack(e, cv), id = tk ? tk.id : null;
    let ann = null; if (!tk && Ann.on && !Ann.tool) ann = a3PickAnn(e, cv);
    if (id !== (A3.hover && A3.hover.id) || ann !== A3.hoverAnn) { A3.hover = tk ? { id, x: e.clientX, y: e.clientY } : null; A3.hoverAnn = ann; V3.dirty = true; }
    if (A3.hover) { A3.hover.x = e.clientX; A3.hover.y = e.clientY; V3.dirty = true; }
    if (Ann.on && Ann.tool === 'zone' && A3.zpts && A3.zpts.length) { const g = a3Ground(a3Ray(e, cv)); A3.cursor = g ? a3Pitch(g) : null; V3.dirty = true; }
    if (Ann.on && Ann.tool && Ann.tool !== 'zone' && Ann.tool !== 'arrow') { Ann.hover = id; }
    cv.style.cursor = Ann.on && ((Ann.tool && annFreeClick(Ann.tool)) || (Ann.stage && Ann.stage.where)) ? 'crosshair' : tk || ann ? 'pointer' : 'grab';
    return false;
  }
  if (type === 'down') {
    if (e.button !== 0) return false;
    if (Ann.on && Ann.tool === 'zone') {
      const g = a3Ground(a3Ray(e, cv)); if (!g) return false;
      const sh = Ann.zshape, p = a3Pitch(g);
      if (sh === 'tri' || sh === 'poly') {
        // 3.8: corners clicked on the 3D grass – a click on the first corner (or Enter) finishes a polygon
        const P = A3.zpts || (A3.zpts = []);
        if (sh === 'poly' && P.length >= 3 && Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) < 1.2) { a3ZoneFinish(); return true; }
        P.push(p); A3.cursor = p;
        if (sh === 'tri' && P.length === 3) { a3ZoneFinish(); return true; }
        $('#annHint').textContent = `${ANN_ZSHAPES[sh].hint} · ${P.length} corner${P.length > 1 ? 's' : ''}`;
        V3.dirty = true; return true;
      }
      A3.zoneDrag = { a: g, b: g.clone(), path: sh === 'free' ? [p] : null }; return true;
    }
    if (Ann.on && Ann.tool === 'arrow') { const g = a3Ground(a3Ray(e, cv)); if (!g) return false; A3.zoneDrag = { a: g, b: g.clone(), arrow: true }; return true; }
    // 3.5: the second click of a ghost / vision cone: a spot on the grass (or, for the vision cone, a player)
    if (Ann.on && Ann.stage && Ann.stage.where) {
      const tk2 = ANN_WHERE_PLAYER.has(Ann.tool) ? a3PickTrack(e, cv) : null;
      const st = Ann.stage, type = Ann.tool; Ann.stage = null;
      if (tk2 && tk2.id !== st.tracks[0]) annAdd({ type, tracks: [st.tracks[0], tk2.id], text: '' });
      else { const g = a3Ground(a3Ray(e, cv)); if (!g) { Ann.stage = st; return true; } annAdd({ type, tracks: st.tracks.slice(), pt: { m: a3Pitch(g) }, text: '' }); }
      $('#annHint').textContent = ANN_TYPES[type].hint; V3.dirty = true; return true;
    }
    // 4.2: one click on the grass (space control, free kick, pitch grid, timer, ball trail)
    if (Ann.on && Ann.tool && ANN_TYPES[Ann.tool] && ANN_TYPES[Ann.tool].click) { const g = a3Ground(a3Ray(e, cv)), tk = a3PickTrack(e, cv); annClickAddAt(Ann.tool, g ? a3Pitch(g) : null, Ann.tool === 'freekick' ? null : tk, null); V3.dirty = true; return true; }
    if (Ann.on && Ann.tool) { const tk = a3PickTrack(e, cv); if (tk) { annPickTrack(tk); V3.dirty = true; return true; } toast('Click a player figure', 'bad', 1500); return true; }
    return false;
  }
  if (type === 'drag' && A3.zoneDrag) {
    const g = a3Ground(a3Ray(e, cv));
    if (g) { A3.zoneDrag.b = g; const pa = A3.zoneDrag.path; if (pa) { const p = a3Pitch(g), l = pa[pa.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.4) pa.push(p); } V3.dirty = true; }
    return true;
  }
  if (type === 'up' && A3.zoneDrag) {
    const d = A3.zoneDrag; A3.zoneDrag = null; const A = a3Pitch(d.a), B = a3Pitch(d.b);
    if (d.arrow) { if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 1.5) annAdd({ type: 'arrow', tracks: [], pts: [{ m: A }, { m: B }], text: '' }); }
    else if (d.path) { if (d.path.length >= 6) annAddZone(annZoneFields('free', annSimplify(d.path, 0.3), false)); else toast(ANN_ZSHAPES.free.hint, 'info', 2200); }
    else {
      const sh = Ann.zshape;
      if (sh === 'ellipse' ? Math.hypot(B[0] - A[0], B[1] - A[1]) > 1 : Math.abs(A[0] - B[0]) > 1 && Math.abs(A[1] - B[1]) > 1) annAddZone(annZoneFields(sh, [A, B], false));
      else toast(ANN_ZSHAPES[sh].hint, 'info', 2200);
    }
    V3.dirty = true; return true;
  }
  // a click (no drag): select an annotation, or the player
  if (type === 'click') {
    if (Ann.on && !Ann.tool) { const id = a3PickAnn(e, cv); if (id) { annSelect(id); return true; } }
    const tk = a3PickTrack(e, cv);
    if (tk) { TR.sel = tk.id; if (typeof renderTrackTab === 'function') renderTrackTab(); paintTracking(true); V3.dirty = true; return true; }
    if (Ann.on && Ann.sel) { annSelect(null); return true; }
  }
  return false;
}
// drawn over the 3D picture: the zone being drawn, captions (lower thirds), the name of the player under the mouse
function annotate3dHud(x, w, h) {
  const cv = $('#p3canvas'), r = cv.getBoundingClientRect(), sx = w / Math.max(1, r.width), sy = h / Math.max(1, r.height);
  const T = V3.T, pr = (X, Y) => { const [wx, wz] = a3W([X, Y]), q = new T.Vector3(wx, 0, wz).project(V3.camera); return q.z < 1 ? [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h] : null; };
  const lw = Math.max(2, w / 640);
  const outline = (Q, closed, dashed) => { if (!Q.every(Boolean)) return; x.beginPath(); Q.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); if (closed) { x.closePath(); x.fillStyle = hexA(Ann.color, 0.2); x.fill(); } x.setLineDash(dashed ? [lw * 4, lw * 2.5] : []); x.lineWidth = lw; x.strokeStyle = Ann.color; x.stroke(); x.setLineDash([]); };
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 4; x.lineJoin = 'round';
  if (A3.zoneDrag) {
    const A = a3Pitch(A3.zoneDrag.a), B = a3Pitch(A3.zoneDrag.b);
    if (A3.zoneDrag.arrow) { const P = [pr(...A), pr(...B)]; if (P.every(Boolean)) { outline(P, false, true); annArrowHead(x, P[0][0], P[0][1], P[1][0], P[1][1], 16, Ann.color); } }
    else if (A3.zoneDrag.path) outline(A3.zoneDrag.path.map(p => pr(...p)), false, true);
    else { const Z = annZoneOutline(annZoneFields(Ann.zshape, [A, B], false), 72); if (Z) outline(Z.P.map(p => pr(...p)), true, true); }
  }
  if (A3.zpts && A3.zpts.length) {
    const P = A3.zpts.map(p => pr(...p)), c = A3.cursor ? pr(...A3.cursor) : null;
    if (P.every(Boolean)) {
      outline(c ? P.concat([c]) : P, P.length >= 2, false);
      P.forEach(([px, py], i) => { x.beginPath(); x.arc(px, py, lw * (i ? 2.2 : 3), 0, Math.PI * 2); x.fillStyle = i ? Ann.color : '#ffffff'; x.fill(); x.lineWidth = lw * 0.8; x.strokeStyle = 'rgba(0,0,0,.75)'; x.stroke(); });
    }
  }
  x.restore();
  // captions over the 3D picture, as on the video
  const t = V3.t < 0 ? curT() : V3.t;
  annActive(t).filter(a => ANN_SCREEN.has(a.type)).forEach(a => {
    x.save(); x.globalAlpha = annAlpha(a, t);
    try { window[ANN_PAINT[a.type]]({ a, ctx: x, W: w, H: h, t, col: a.color || '#d62b2b', fs: Math.max(11, Math.round(h * 0.026)), lw, hit: null, al: 1, clk: annClock(t), R: { top: true } }); } catch (e) { /* not drawn */ }
    x.restore();
  });
  if (A3.hover) {
    const tk = annTrack(A3.hover.id); if (!tk) return;
    const fs = Math.max(12, Math.round(h / 40)), px = (A3.hover.x - r.left) * sx, py = (A3.hover.y - r.top) * sy - fs * 1.6;
    const tx = trackLabel(tk) + (tk.kind === 'player' ? ' · ' + teamName(tk.team) : '') + (Ann.on && Ann.tool && Ann.tool !== 'zone' ? '  – click to pick' : '  – click to select');
    x.save(); x.font = `600 ${fs}px Inter, Segoe UI, sans-serif`; const tw = x.measureText(tx).width;
    x.fillStyle = 'rgba(10,14,20,.88)'; x.fillRect(px - tw / 2 - fs * 0.6, py - fs * 0.9, tw + fs * 1.2, fs * 1.7);
    x.fillStyle = tk.kind === 'player' ? teamColor(tk.team) : '#ffd23b'; x.fillRect(px - tw / 2 - fs * 0.6, py - fs * 0.9, fs * 0.25, fs * 1.7);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(tx, px, py); x.restore();
  }
}
