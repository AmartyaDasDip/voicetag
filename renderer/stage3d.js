/* TACTIQ ANALYST – the stadium and the players of the 3D view and the tactic board (4.0).
   A night match under floodlights the way a TV graphics system shows it: a mowed pitch with sharp painted lines,
   LED boards, stands with a crowd, floodlight towers, light from the sky and from the lamps, soft shadows and a little
   glow on everything that is bright. The players are figures in their kits (shirt, shorts, socks, boots, the number
   on the back) that run, turn and stand like players: the stride comes from the speed in the tracking data.
   Light mode (8 GB PCs): fewer details, no shadows, no glow. Used by view3d.js (the 3D view) and board.js. */
'use strict';
const STG = { geo: null, mats: new Map(), tex: {}, chips: new Map(), numTex: new Map() };

/* ---------------------------------------------------------------- renderer, light, glow */
function stgRenderer(T, gl, light) {
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.0;
  gl.outputColorSpace = T.SRGBColorSpace;
  gl.shadowMap.enabled = !light; gl.shadowMap.type = T.PCFShadowMap;
}
// a canvas texture (sRGB)
function stgCanvasTex(T, w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (o.srgb !== false) t.colorSpace = T.SRGBColorSpace;
  if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  t.__shared = true; return t;
}
function stgSky(T) {
  if (STG.tex.sky) return STG.tex.sky;
  return (STG.tex.sky = stgCanvasTex(T, 4, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#02050b'); g.addColorStop(0.42, '#071225'); g.addColorStop(0.6, '#13284a'); g.addColorStop(0.7, '#1b3155'); g.addColorStop(0.78, '#0b1424'); g.addColorStop(1, '#05090f');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }));
}
// sky, fog, the studio light for shiny surfaces, the moon-like key light with shadows, fill lights
function stgLights(T, gl, scene, L, W, light) {
  scene.background = stgSky(T);
  scene.fog = new T.Fog('#0f1d33', 170, 430);
  if (!STG.env) { try { const pm = new T.PMREMGenerator(gl); STG.env = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose(); } catch (e) { STG.env = null; } }
  scene.environment = STG.env; scene.environmentIntensity = 0.42;
  const g = new T.Group(); g.name = 'lights';
  g.add(new T.HemisphereLight(0xcfe0ff, 0x1d3324, 0.9));
  const key = new T.DirectionalLight(0xfff6e8, 2.0); key.position.set(-38, 74, 46); key.target.position.set(0, 0, 0);
  if (!light) {
    key.castShadow = true; const s = key.shadow; s.mapSize.set(2048, 2048);
    const c = s.camera; c.left = -L / 2 - 12; c.right = L / 2 + 12; c.top = W / 2 + 14; c.bottom = -W / 2 - 14; c.near = 20; c.far = 220;
    s.bias = -0.0005; s.normalBias = 0.03; s.radius = 3;
  }
  g.add(key, key.target);
  const fill = new T.DirectionalLight(0xbcd0ff, 0.75); fill.position.set(44, 50, -40); g.add(fill);
  const rim = new T.DirectionalLight(0xffffff, 0.45); rim.position.set(0, 30, -80); g.add(rim);
  return g;
}
// glow on what is bright (floodlights, light rings, LED boards) – the picture goes through a composer
function stgComposer(T, gl, scene, cam, light) {
  if (light) return null;
  try {
    const size = gl.getDrawingBufferSize(new T.Vector2());
    const rt = new T.WebGLRenderTarget(Math.max(2, size.x), Math.max(2, size.y), { type: T.HalfFloatType, samples: 4 });
    const comp = new T.EffectComposer(gl, rt);
    comp.addPass(new T.RenderPass(scene, cam));
    const bloom = new T.UnrealBloomPass(new T.Vector2(Math.max(2, size.x), Math.max(2, size.y)), 0.42, 0.55, 0.92);
    comp.addPass(bloom); comp.addPass(new T.OutputPass());
    comp.bloom = bloom;
    return comp;
  } catch (e) { return null; }
}

/* ---------------------------------------------------------------- the pitch */
// the grass: mowed bands across the pitch, a little colour noise; lines are separate (sharp at any distance)
function stgGrassTex(T, L, W, M, light) {
  const cw = light ? 1024 : 2048, ch = Math.round(cw * (W + 2 * M) / (L + 2 * M)), s = cw / (L + 2 * M);
  return stgCanvasTex(T, cw, ch, (x) => {
    x.fillStyle = '#2a6630'; x.fillRect(0, 0, cw, ch);
    // 20 bands across the length, a lighter and a darker cut; the apron carries on the pattern
    const n = 20, bw = L / n;
    for (let i = -2; i < n + 2; i++) {
      const x0 = (M + i * bw) * s, g = x.createLinearGradient(x0, 0, x0 + bw * s, 0);
      const a = i % 2 === 0 ? ['#33793a', '#317637'] : ['#28652d', '#27622c'];
      g.addColorStop(0, a[0]); g.addColorStop(1, a[1]); x.fillStyle = g; x.fillRect(x0, 0, bw * s + 1, ch);
    }
    // a faint second cut along the length (the checked look of a top stadium)
    for (let j = 0; j < 9; j++) { if (j % 2) continue; x.fillStyle = 'rgba(255,255,255,0.025)'; x.fillRect(0, (M + j * W / 9) * s, cw, W / 9 * s); }
    // colour noise
    const id = x.getImageData(0, 0, cw, ch), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const r = (Math.random() - 0.5) * 14; d[i] += r * 0.6; d[i + 1] += r; d[i + 2] += r * 0.5; }
    x.putImageData(id, 0, 0);
    // a darker edge where the grass of the apron meets the surround
    const e = x.createLinearGradient(0, 0, 0, ch); e.addColorStop(0, 'rgba(0,0,0,0.25)'); e.addColorStop(M / (W + 2 * M), 'rgba(0,0,0,0)'); e.addColorStop(1 - M / (W + 2 * M), 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,0.25)');
    x.fillStyle = e; x.fillRect(0, 0, cw, ch);
  });
}
// fine blades for the light to play on (repeated many times over the pitch)
function stgBladeTex(T) {
  if (STG.tex.blade) return STG.tex.blade;
  const t = stgCanvasTex(T, 256, 256, (x, w, h) => {
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; x.fillStyle = `rgb(${v},${v},${v})`; const px = Math.random() * w, py = Math.random() * h; x.fillRect(px, py, 1, 2 + Math.random() * 3); }
  }, { srgb: false, repeat: true });
  t.colorSpace = T.NoColorSpace; return (STG.tex.blade = t);
}
// a polyline as a flat band on the grass (world x / z), for the white lines
function stgBand(pts, w, y) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    pos.push(pts[i][0] - dz * w / 2, y, pts[i][1] + dx * w / 2, pts[i][0] + dz * w / 2, y, pts[i][1] - dx * w / 2);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  return { pos, idx };
}
function stgLinesGeo(T, L, W, lw = 0.14) {
  const P = [], I = [], add = (pts, w = lw) => { const b = stgBand(pts.map(([px, py]) => [px - L / 2, py - W / 2]), w, 0.008), o = P.length / 3; P.push(...b.pos); b.idx.forEach(k => I.push(k + o)); };
  const rect = (x0, y0, x1, y1) => add([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
  const arc = (cx, cy, r, a0, a1, n = 64) => add(Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }));
  const cy = W / 2;
  rect(0, 0, L, W); add([[L / 2, 0], [L / 2, W]]);
  rect(0, cy - 20.16, 16.5, cy + 20.16); rect(L - 16.5, cy - 20.16, L, cy + 20.16);
  rect(0, cy - 9.16, 5.5, cy + 9.16); rect(L - 5.5, cy - 9.16, L, cy + 9.16);
  arc(L / 2, cy, 9.15, 0, Math.PI * 2, 96);
  const da = Math.acos(5.5 / 9.15); arc(11, cy, 9.15, -da, da, 32); arc(L - 11, cy, 9.15, Math.PI - da, Math.PI + da, 32);
  [[0, 0, 0], [L, 0, Math.PI / 2], [L, W, Math.PI], [0, W, -Math.PI / 2]].forEach(([px, py, a]) => arc(px, py, 1, a, a + Math.PI / 2, 12));
  const disc = (cx, cy2, r, n = 20) => { const o = P.length / 3; P.push(cx - L / 2, 0.008, cy2 - W / 2); for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; P.push(cx - L / 2 + Math.cos(a) * r, 0.008, cy2 - W / 2 + Math.sin(a) * r); if (k) I.push(o, o + k + 1, o + k); } };
  disc(L / 2, cy, 0.18); disc(11, cy, 0.13); disc(L - 11, cy, 0.13);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  // the normals of a flat band point up (the band can come out the other way round)
  const nrm = g.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}

/* ---------------------------------------------------------------- around the pitch */
function stgBoardTex(T, home, away) {
  return stgCanvasTex(T, 1024, 64, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0b1c3d'); g.addColorStop(0.5, '#0f2f6b'); g.addColorStop(1, '#0b1c3d');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,0.06)'; for (let i = 0; i < w; i += 4) x.fillRect(i, 0, 1, h);
    x.font = '700 34px "TQ Barlow Condensed", "Arial Narrow", sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.fillStyle = '#e8f1ff'; x.fillText('TACTIQ ANALYST', w * 0.25, h / 2 + 1);
    x.fillStyle = '#6fd3ff'; x.fillText(`${String(home || 'HOME').toUpperCase()}  ·  ${String(away || 'AWAY').toUpperCase()}`, w * 0.75, h / 2 + 1);
  }, { repeat: true });
}
function stgCrowdTex(T, cols) {
  return stgCanvasTex(T, 512, 512, (x, w, h) => {
    x.fillStyle = '#0b1019'; x.fillRect(0, 0, w, h);
    const rows = 24, rh = h / rows, per = 64;
    for (let r = 0; r < rows; r++) {
      x.fillStyle = r % 2 ? '#111823' : '#0e141e'; x.fillRect(0, r * rh, w, rh * 0.55);
      for (let i = 0; i < per; i++) {
        if (Math.random() < 0.22) continue;
        const px = (i + Math.random() * 0.3) * w / per, py = r * rh + rh * 0.2, c = Math.random();
        x.fillStyle = c < 0.16 ? cols[0] : c < 0.26 ? cols[1] : ['#7d828c', '#3d4452', '#262c37', '#6b5546', '#a8a194', '#323a49'][Math.floor(Math.random() * 6)];
        x.globalAlpha = 0.28 + Math.random() * 0.28; x.fillRect(px, py, w / per * 0.6, rh * 0.58);
        x.globalAlpha = 0.3; x.fillStyle = '#9c8270'; x.fillRect(px + w / per * 0.17, py - rh * 0.12, w / per * 0.28, rh * 0.2); x.globalAlpha = 1;
      }
    }
  }, { repeat: true });
}
function stgNetTex(T) {
  if (STG.tex.net) return STG.tex.net;
  return (STG.tex.net = stgCanvasTex(T, 64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 3; x.strokeRect(0, 0, w, h); }, { repeat: true }));
}
function stgGoal(T, world, px, dir, light) {
  const { W } = pitchDims(), gx = px - pitchDims().L / 2, post = new T.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.35, metalness: 0.1 });
  const g = new T.Group(); g.position.x = gx;
  const seg = light ? 8 : 16, pg = new T.CylinderGeometry(0.06, 0.06, 2.44, seg);
  [-3.66, 3.66].forEach(z => { const p = new T.Mesh(pg, post); p.position.set(0, 1.22, z); p.castShadow = !light; g.add(p); });
  const bar = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 7.44, seg), post); bar.rotation.x = Math.PI / 2; bar.position.set(0, 2.44, 0); bar.castShadow = !light; g.add(bar);
  const d = 2.0, net = new T.MeshStandardMaterial({ map: stgNetTex(T), transparent: true, side: T.DoubleSide, depthWrite: false, roughness: 0.9, color: '#ffffff' });
  const netTex = (w, h) => { const m = net.clone(); m.map = net.map.clone(); m.map.repeat.set(w / 0.14, h / 0.14); m.map.needsUpdate = true; return m; };
  const back = new T.Mesh(new T.PlaneGeometry(7.32, 2.1), netTex(7.32, 2.1)); back.rotation.y = Math.PI / 2; back.position.set(dir * d, 1.05, 0); g.add(back);
  const roof = new T.Mesh(new T.PlaneGeometry(d, 7.32), netTex(d, 7.32)); roof.rotation.x = -Math.PI / 2; roof.position.set(dir * d / 2, 2.4, 0); g.add(roof);
  [-3.66, 3.66].forEach(z => { const sd = new T.Mesh(new T.PlaneGeometry(d, 2.4), netTex(d, 2.4)); sd.position.set(dir * d / 2, 1.2, z); g.add(sd); });
  const frame = new T.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.5 });
  [-3.66, 3.66].forEach(z => { const b = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, d, 6), frame); b.rotation.z = Math.PI / 2; b.position.set(dir * d / 2, 0.03, z); g.add(b); });
  world.add(g);
}
// floodlight tower in a corner: a mast and a lamp head full of bright lamps, turned to the pitch
function stgFlood(T, world, x, z, light) {
  const g = new T.Group(); g.position.set(x, 0, z);
  const mast = new T.Mesh(new T.CylinderGeometry(0.45, 0.8, 36, light ? 6 : 12), new T.MeshStandardMaterial({ color: '#39424f', roughness: 0.6, metalness: 0.4 }));
  mast.position.y = 18; g.add(mast);
  const headTex = STG.tex.lamps || (STG.tex.lamps = stgCanvasTex(T, 256, 128, (c, w, h) => {
    c.fillStyle = '#1b2230'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) { const cx = 16 + k * 32, cy = 16 + r * 32, gr = c.createRadialGradient(cx, cy, 1, cx, cy, 14); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#fff3d6'); gr.addColorStop(1, 'rgba(255,240,210,0)'); c.fillStyle = gr; c.fillRect(cx - 15, cy - 15, 30, 30); }
  }));
  const head = new T.Mesh(new T.BoxGeometry(8, 4, 0.6), [0, 1, 2, 3, 4, 5].map(i => i === 4 ? new T.MeshBasicMaterial({ map: headTex, color: new T.Color(1.6, 1.55, 1.45) }) : new T.MeshStandardMaterial({ color: '#2a313c', roughness: 0.7 })));
  head.position.y = 36.5; g.add(head);
  g.rotation.y = Math.atan2(-x, -z); head.rotation.x = 0.45;
  world.add(g);
}
// stands on all four sides: a slope full of people, a low wall at the front, a roof with a light strip
function stgStands(T, world, L, W, light) {
  const cols = [teamColor('Home'), teamColor('Away')];
  const crowd = stgCrowdTex(T, cols), wallM = new T.MeshStandardMaterial({ color: '#1a2230', roughness: 0.85 }), roofM = new T.MeshStandardMaterial({ color: '#0c1119', roughness: 0.8, metalness: 0.3 });
  const strip = new T.MeshBasicMaterial({ color: new T.Color(0.75, 0.9, 1.3) });
  // each slope rises away from the pitch (built by its corners); the stands run into each other at the corners.
  // No roofs: the TV cameras look over the near stand
  const build = (len, dist, ry) => {
    const g = new T.Group(); g.rotation.y = ry;
    const depth = 24, rise = 15, y0 = 1.6, top = len + depth * 2;
    const m = new T.MeshStandardMaterial({ map: crowd.clone(), roughness: 0.95 }); m.map.repeat.set(top / 9, Math.hypot(depth, rise) / 7); m.map.needsUpdate = true;
    const geo = new T.BufferGeometry();
    const P = [-len / 2, y0, -dist, len / 2, y0, -dist, top / 2, y0 + rise, -dist - depth, -top / 2, y0 + rise, -dist - depth];
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute([(top - len) / 2 / top, 0, 1 - (top - len) / 2 / top, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
    g.add(new T.Mesh(geo, m));
    const wall = new T.Mesh(new T.BoxGeometry(len, y0, 0.5), wallM); wall.position.set(0, y0 / 2, -dist); g.add(wall);
    const rim = new T.Mesh(new T.BoxGeometry(top, 0.5, 0.5), roofM); rim.position.set(0, y0 + rise + 0.25, -dist - depth); g.add(rim);
    const st = new T.Mesh(new T.BoxGeometry(top, 0.16, 0.16), strip); st.position.set(0, y0 + rise + 0.58, -dist - depth + 0.1); g.add(st);
    // which side it is on: a camera standing in (or behind) this stand does not see it (stgCull)
    const c = Math.round(Math.cos(ry)), sn = Math.round(Math.sin(ry));
    g.userData.cull = c ? { ax: 'z', s: -c, d: dist } : { ax: 'x', s: -sn, d: dist };
    world.add(g);
  };
  build(L + 22, W / 2 + 10, 0); build(L + 22, W / 2 + 10, Math.PI); build(W + 20, L / 2 + 11, Math.PI / 2); build(W + 20, L / 2 + 11, -Math.PI / 2);
  if (!light) [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => stgFlood(T, world, sx * (L / 2 + 22), sz * (W / 2 + 22), light));
}
// LED boards round the pitch
function stgBoards(T, world, L, W) {
  const tex = stgBoardTex(T, config.general.homeName, config.general.awayName);
  const mk = (len, x, z, ry) => {
    const m = new T.MeshBasicMaterial({ map: tex.clone(), color: new T.Color(1.15, 1.15, 1.15) }); m.map.repeat.set(len / 16, 1); m.map.needsUpdate = true;
    const back = new T.MeshStandardMaterial({ color: '#10151d', roughness: 0.8 });
    const b = new T.Mesh(new T.BoxGeometry(len, 0.9, 0.12), [back, back, back, back, m, back]); b.position.set(x, 0.45, z); b.rotation.y = ry; world.add(b);
  };
  mk(L + 6, 0, -W / 2 - 4.5, 0); mk(L + 6, 0, W / 2 + 4.5, Math.PI); mk(W + 4, -L / 2 - 5.5, 0, Math.PI / 2); mk(W + 4, L / 2 + 5.5, 0, -Math.PI / 2);
}
function stgCornerFlags(T, world, L, W) {
  const pole = new T.MeshStandardMaterial({ color: '#f1f1f1', roughness: 0.5 }), flag = new T.MeshStandardMaterial({ color: '#ffcf3f', roughness: 0.6, side: T.DoubleSide });
  [[0, 0], [L, 0], [L, W], [0, W]].forEach(([px, py]) => {
    const g = new T.Group(); g.position.set(px - L / 2, 0, py - W / 2);
    const p = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.5, 6), pole); p.position.y = 0.75; g.add(p);
    const f = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), flag); f.position.set(0.2, 1.33, 0); g.add(f);
    world.add(g);
  });
}
// the whole surroundings into `world` (a Group that is emptied first)
function stgBuildStadium(T, gl, world, light) {
  const { L, W } = pitchDims(), M = 6;
  const maxA = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const map = stgGrassTex(T, L, W, M, light); map.anisotropy = maxA;
  const bump = stgBladeTex(T); bump.repeat.set((L + 2 * M) / 3, (W + 2 * M) / 3); bump.anisotropy = maxA;
  const grassM = new T.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0, bumpMap: light ? null : bump, bumpScale: 0.9 });
  const grass = new T.Mesh(new T.PlaneGeometry(L + 2 * M, W + 2 * M), grassM); grass.rotation.x = -Math.PI / 2; grass.receiveShadow = !light; world.add(grass);
  const linesM = new T.MeshStandardMaterial({ color: '#f3f7f3', roughness: 0.75, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lines = new T.Mesh(stgLinesGeo(T, L, W), linesM); lines.receiveShadow = !light; lines.userData.lines = 'normal'; world.add(lines);
  // wider lines for the 2D board seen from high above (they would be thinner than a pixel there)
  const wide = new T.Mesh(stgLinesGeo(T, L, W, 0.32), linesM); wide.userData.lines = 'wide'; wide.visible = false; world.add(wide);
  const around = new T.Mesh(new T.PlaneGeometry(L + 160, W + 140), new T.MeshStandardMaterial({ color: '#15241b', roughness: 1 }));
  around.rotation.x = -Math.PI / 2; around.position.y = -0.04; around.receiveShadow = !light; world.add(around);
  // what stands around the pitch (left out of the 2D board)
  const venue = new T.Group(); venue.userData.venue = true; world.add(venue);
  stgBoards(T, venue, L, W);
  stgStands(T, venue, L, W, light);
  stgGoal(T, world, 0, -1, light); stgGoal(T, world, L, 1, light);
  stgCornerFlags(T, venue, L, W);
}

// the stand the camera stands in is left out of the picture (a TV camera sits in the near stand)
function stgCull(world, cam) {
  world.traverse(g => { const c = g.userData && g.userData.cull; if (c) g.visible = c.s * cam.position[c.ax] < c.d - 1.5; });
}

/* ---------------------------------------------------------------- kits */
const stgLum = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const v = m ? parseInt(m[1], 16) : 0; return ((v >> 16 & 255) * 0.299 + (v >> 8 & 255) * 0.587 + (v & 255) * 0.114) / 255; };
// shirt, shorts, socks of a person: the team colour, contrasting shorts; keepers and officials stand out
function stgKit(o) {
  const shirt = o.col || '#3ea6ff';
  if (o.kind === 'ref') return { shirt: '#17191d', shorts: '#101215', socks: '#17191d', trim: '#f4d03f', num: '' };
  if (o.kind === 'other') return { shirt: '#7b8494', shorts: '#4b5260', socks: '#4b5260', trim: '#9aa3b2', num: '' };
  if (o.keeper) { const k = o.team === 'Away' ? '#f59e0b' : '#a3e635'; return { shirt: k, shorts: '#16181d', socks: k, trim: '#ffffff', num: o.num }; }
  const light = stgLum(shirt) > 0.62;
  return { shirt, shorts: light ? '#1b2335' : '#f3f5f8', socks: shirt, trim: light ? '#1b2335' : '#ffffff', num: o.num };
}
function stgMat(T, key, make) { let m = STG.mats.get(key); if (!m) { m = make(); m.userData.shared = true; STG.mats.set(key, m); } return m; }
const stgCloth = (T, col) => stgMat(T, 'cloth' + col, () => new T.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.02, sheen: 0 }));
const stgSkin = T => stgMat(T, 'skin', () => new T.MeshStandardMaterial({ color: '#b98c70', roughness: 0.55 }));
const stgHair = T => stgMat(T, 'hair', () => new T.MeshStandardMaterial({ color: '#241a14', roughness: 0.8 }));
const stgBoot = T => stgMat(T, 'boot', () => new T.MeshStandardMaterial({ color: '#15171b', roughness: 0.32, metalness: 0.3 }));
// the number on the back (white or dark, whichever reads on the shirt)
function stgNumTex(T, num, shirt) {
  const key = num + '|' + shirt; if (STG.numTex.has(key)) return STG.numTex.get(key);
  const t = stgCanvasTex(T, 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '700 104px "TQ Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = stgLum(shirt) > 0.6 ? '#141a26' : '#ffffff'; x.fillText(String(num).slice(0, 2), w / 2, h / 2 + 6);
  });
  STG.numTex.set(key, t); return t;
}

/* ---------------------------------------------------------------- the figure of a player */
function stgGeo(T, light) {
  if (STG.geo && STG.geo.light === light) return STG.geo;
  const r = light ? 8 : 14, c = light ? 3 : 5;
  const torso = new T.LatheGeometry([[0.0, -0.02], [0.13, 0.0], [0.15, 0.08], [0.165, 0.22], [0.188, 0.38], [0.192, 0.47], [0.16, 0.54], [0.09, 0.585], [0.0, 0.6]].map(([a, b]) => new T.Vector2(a, b)), r + 2);
  const shorts = new T.LatheGeometry([[0.0, 0.1], [0.155, 0.1], [0.172, 0.02], [0.192, -0.1], [0.205, -0.16], [0.0, -0.16]].map(([a, b]) => new T.Vector2(a, b)), r + 2);
  STG.geo = {
    light, torso, shorts,
    neck: new T.CylinderGeometry(0.052, 0.058, 0.12, r), head: new T.SphereGeometry(0.112, r + 2, r), hair: new T.SphereGeometry(0.118, r + 2, r, 0, Math.PI * 2, 0, Math.PI * 0.52),
    sleeve: new T.CapsuleGeometry(0.058, 0.05, c, r), leg: new T.CapsuleGeometry(0.092, 0.1, c, r), arm: new T.CapsuleGeometry(0.044, 0.2, c, r), fore: new T.CapsuleGeometry(0.039, 0.2, c, r), hand: new T.SphereGeometry(0.046, r, r - 2),
    thigh: new T.CapsuleGeometry(0.076, 0.3, c, r), shin: new T.CapsuleGeometry(0.056, 0.3, c, r), boot: new T.RoundedBoxGeometry(0.1, 0.075, 0.25, 2, 0.03),
    num: new T.PlaneGeometry(0.2, 0.2), blob: new T.CircleGeometry(0.55, 24),
    ring: new T.RingGeometry(0.6, 0.7, 48), disc: new T.CircleGeometry(0.62, 48), beam: new T.CylinderGeometry(0.62, 0.66, 3.2, 40, 1, true), beamTall: new T.CylinderGeometry(0.5, 0.5, 30, 32, 1, true)
  };
  return STG.geo;
}
function stgBlobTex(T) {
  if (STG.tex.blob) return STG.tex.blob;
  return (STG.tex.blob = stgCanvasTex(T, 64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }));
}
// a person: o = { col, team, kind ('player' | 'ref' | 'other'), keeper, num }
function stgFigure(T, o, light) {
  const G = stgGeo(T, light), kit = stgKit(o);
  const shirt = stgCloth(T, kit.shirt), shorts = stgCloth(T, kit.shorts), socks = stgCloth(T, kit.socks), skin = stgSkin(T), boot = stgBoot(T);
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !light; return m; };
  const root = new T.Group(), hips = new T.Group(), torso = new T.Group();
  hips.position.y = 0.96; root.add(hips); hips.add(torso);
  const tm = mesh(G.torso, shirt); tm.scale.set(1, 1, 0.66); torso.add(tm);
  torso.add(mesh(G.neck, skin, 0, 0.62, 0));
  const head = new T.Group(); head.position.y = 0.77; torso.add(head);
  head.add(mesh(G.head, skin)); const hair = mesh(G.hair, stgHair(T), 0, 0.012, -0.006); hair.rotation.x = -0.25; head.add(hair);
  if (kit.num !== '' && kit.num != null && !light) {
    const n = new T.Mesh(G.num, new T.MeshStandardMaterial({ map: stgNumTex(T, kit.num, kit.shirt), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 }));
    n.position.set(0, 0.33, -0.128); n.rotation.y = Math.PI; torso.add(n);
  }
  const limbs = {};
  [['L', 1], ['R', -1]].forEach(([s, sx]) => {
    const sh = new T.Group(); sh.position.set(0.205 * sx, 0.5, 0); torso.add(sh);
    sh.add(mesh(G.sleeve, shirt, 0, -0.055, 0));
    const ua = mesh(G.arm, skin, 0, -0.15, 0); sh.add(ua);
    const el = new T.Group(); el.position.y = -0.28; sh.add(el);
    el.add(mesh(G.fore, skin, 0, -0.13, 0)); el.add(mesh(G.hand, skin, 0, -0.27, 0.005));
    const hp = new T.Group(); hp.position.set(0.092 * sx, -0.04, 0); hips.add(hp);
    hp.add(mesh(G.thigh, skin, 0, -0.2, 0)); hp.add(mesh(G.leg, shorts, 0, -0.12, 0));
    const kn = new T.Group(); kn.position.y = -0.43; hp.add(kn);
    kn.add(mesh(G.shin, socks, 0, -0.19, 0));
    const an = new T.Group(); an.position.y = -0.42; kn.add(an);
    an.add(mesh(G.boot, boot, 0, -0.035, 0.05));
    limbs['sh' + s] = sh; limbs['el' + s] = el; limbs['hp' + s] = hp; limbs['kn' + s] = kn; limbs['an' + s] = an;
  });
  const sm = mesh(G.shorts, shorts, 0, 0.02, 0); sm.scale.set(1, 1, 0.72); hips.add(sm);
  let blob = null;
  if (light) { blob = new T.Mesh(G.blob, new T.MeshBasicMaterial({ map: stgBlobTex(T), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob); }
  if (o.kind === 'ref') root.scale.setScalar(0.97);
  const f = { root, hips, torso, head, limbs, kit, phase: Math.random() * 6.28, speed: 0, yaw: 0, blob, op: 1 };
  stgPose(f, 0, 0);
  return f;
}
// one step of the run (or the stand) at `speed` m/s over dt seconds; yaw = the way he faces (radians, 0 = +z)
function stgPose(f, speed, dt) {
  const a = Math.min(1, Math.max(0, speed / 7.2)), mv = Math.min(1, Math.max(0, (speed - 0.25) / 1.2));
  f.phase += dt * Math.PI * 2 * (speed > 0.25 ? 0.95 + speed * 0.16 : 0.25);
  const s = Math.sin(f.phase), c = Math.cos(f.phase), L = f.limbs;
  const hip = (0.22 + 0.62 * a) * mv, knee = (0.25 + 1.25 * a) * mv;
  L.hpL.rotation.x = -s * hip; L.hpR.rotation.x = s * hip;
  L.knL.rotation.x = Math.max(0, c) * knee + 0.06 + 0.1 * a * mv; L.knR.rotation.x = Math.max(0, -c) * knee + 0.06 + 0.1 * a * mv;
  L.anL.rotation.x = -0.15 * Math.max(0, c) * mv; L.anR.rotation.x = -0.15 * Math.max(0, -c) * mv;
  const arm = (0.18 + 0.55 * a) * mv, breath = Math.sin(f.phase * 0.9) * 0.015 * (1 - mv);
  L.shL.rotation.x = s * arm; L.shR.rotation.x = -s * arm;
  L.shL.rotation.z = 0.1 + breath; L.shR.rotation.z = -0.1 - breath;
  L.elL.rotation.x = -(0.25 + 1.05 * a * mv + 0.2 * mv); L.elR.rotation.x = L.elL.rotation.x;
  f.torso.rotation.x = 0.04 + 0.2 * a * mv; f.torso.rotation.y = -s * 0.08 * a * mv;
  f.hips.position.y = 0.96 - 0.05 * a * mv + 0.045 * a * mv * Math.abs(c);
  f.head.rotation.x = -f.torso.rotation.x * 0.7;
}
// turn smoothly to face `yaw` (radians)
function stgFace(f, yaw, dt, rate = 7) {
  let d = yaw - f.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  f.yaw += d * (dt > 0 ? 1 - Math.exp(-dt * rate) : 1); f.root.rotation.y = f.yaw;
}
function stgOpacity(f, o) {
  if (f.op === o) return; f.op = o;
  f.root.traverse(m => {
    if (!m.material || m === f.blob) return;
    if (o >= 0.999) { if (m.userData.own) { m.material = m.userData.own; } return; }
    // see-through: a copy of the shared material for this figure
    if (!m.userData.own) m.userData.own = m.material;
    if (!m.userData.ghost) { m.userData.ghost = m.userData.own.clone(); m.userData.ghost.transparent = true; m.userData.ghost.depthWrite = false; }
    m.userData.ghost.opacity = o; m.material = m.userData.ghost;
  });
}
function stgFigureDispose(f) {
  f.root.traverse(m => { if (m.userData && m.userData.ghost) m.userData.ghost.dispose(); if (m.material && !m.material.userData.shared && m.material !== (m.userData && m.userData.own)) { if (m.material.map && !m.material.map.__shared) m.material.map.dispose(); m.material.dispose(); } });
}

/* ---------------------------------------------------------------- light on the grass: rings, beams */
function stgGlowTex(T) {
  if (STG.tex.glow) return STG.tex.glow;
  return (STG.tex.glow = stgCanvasTex(T, 128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }));
}
function stgBeamTex(T) {
  if (STG.tex.beam) return STG.tex.beam;
  return (STG.tex.beam = stgCanvasTex(T, 8, 256, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(0.3, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }));
}
function stgBeamTallTex(T) {
  if (STG.tex.beamTall) return STG.tex.beamTall;
  // across: brighter at the edges of the tube (the texture wraps round it); up: strong at the grass, fading but there
  return (STG.tex.beamTall = stgCanvasTex(T, 64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.06, 'rgba(255,255,255,0.3)'); g.addColorStop(0.4, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0.08)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }));
}
// a ring of light at the feet with a soft pool and (optionally) a column of light
function stgHalo(T, col, o = {}) {
  const G = stgGeo(T, !!o.light), g = new T.Group(), c = new T.Color(col), hot = c.clone().multiplyScalar(2.4);
  const ring = new T.Mesh(G.ring, new T.MeshBasicMaterial({ color: hot, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
  const pool = new T.Mesh(G.disc, new T.MeshBasicMaterial({ map: stgGlowTex(T), color: c, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.015; pool.scale.setScalar(1.5); g.add(pool);
  let beam = null;
  // 4.1: o.tall – the spotlight's column: narrow, from the grass high up (as on the video)
  if (o.beam) { beam = new T.Mesh(o.tall ? G.beamTall : G.beam, new T.MeshBasicMaterial({ map: o.tall ? stgBeamTallTex(T) : stgBeamTex(T), color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); beam.position.y = o.tall ? 15 : 1.6; g.add(beam); }
  g.userData = { ring, pool, beam };
  return g;
}

/* ---------------------------------------------------------------- broadcast name chips (sprites) */
// [number on the team colour | NAME] on dark glass with a thin colour line under it
function stgChipCanvas(num, name, col, o = {}) {
  const fs = 64, pad = 22, c = document.createElement('canvas'), x = c.getContext('2d');
  const nm = String(name || '').toUpperCase(), nb = num !== '' && num != null ? String(num) : '';
  x.font = `600 ${fs}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; const tw = nm ? x.measureText(nm).width + (nm.length - 1) * 2 : 0;
  const h = 96, nw = nb ? 96 : 0, w = Math.ceil(nw + (nm ? tw + pad * 2 : 0)) || 96;
  c.width = w + 8; c.height = h + 14;
  const r = 10;
  x.save(); x.translate(4, 4);
  x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 8; x.shadowOffsetY = 2;
  x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r); x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.closePath();
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, o.sel ? 'rgba(22,40,58,0.94)' : 'rgba(18,24,34,0.9)'); g.addColorStop(1, 'rgba(8,11,17,0.92)');
  x.fillStyle = g; x.fill(); x.shadowColor = 'transparent';
  x.save(); x.clip();
  if (nb) { x.fillStyle = col; x.fillRect(0, 0, nw, h); x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, 0, nw, h * 0.45); }
  x.fillStyle = col; x.fillRect(nw, h - 7, w - nw, 7);
  x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(nw, 0, w - nw, 2);
  x.restore();
  if (o.sel) { x.lineWidth = 4; x.strokeStyle = '#6fe3ff'; x.stroke(); }
  x.textBaseline = 'middle';
  if (nb) { x.font = `700 ${fs + 4}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; x.textAlign = 'center'; x.fillStyle = stgLum(col) > 0.6 ? '#111827' : '#ffffff'; x.fillText(nb, nw / 2, h / 2 + 3); }
  if (nm) { x.font = `600 ${fs}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; x.textAlign = 'left'; x.fillStyle = '#f4f7fb'; if (x.letterSpacing !== undefined) x.letterSpacing = '2px'; x.fillText(nm, nw + pad, h / 2 + 1); }
  x.restore();
  return c;
}
function stgChip(T, num, name, col, sel) {
  const key = [num, name, col, sel ? 1 : 0].join('|');
  let e = STG.chips.get(key);
  if (!e) {
    const c = stgChipCanvas(num, name, col, { sel }), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.__shared = true;
    e = { tex: t, aspect: c.width / c.height };
    if (STG.chips.size > 300) { STG.chips.forEach(v => v.tex.dispose()); STG.chips.clear(); }
    STG.chips.set(key, e);
  }
  return e;
}
