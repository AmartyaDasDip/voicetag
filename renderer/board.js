/* TACTIQ ANALYST – 📋 tactic board (4.0).
   From any moment of the video the analyst goes into a tactic board and back: the picture turns into the 3D stadium
   (the camera flies out of the TV picture – the pitch lines and the players stay where they were – up to the board
   view), the players stand where they were tracked, and the board is a full drawing desk: move the players and the
   ball, draw passes, runs, dribbles, zones, lines through players, distances, highlights and text, and build an
   animation out of steps – the players run along their arrows into the next step and the ball follows the pass.
   "◀ Back to video" flies back into the picture. A board is saved with the project as an annotation at its moment
   in the video; while the video plays it can stop there, show the board and carry on.
   Board data (a.board): { v, name, view, cam, people:[{id, team, num, name, keeper, tk}], ball,
     steps:[{ pos:{id:[X,Y], ball:[X,Y]}, dur, hold, items:[{id, k, s0, s1, col, …}] }] }  – pitch metres. */
'use strict';
const BRD = {
  on: false, a: null, b: null, step: 0, tool: 'move', col: '#ffd23b', addTeam: 'Home', tau: 0, playing: false, speed: 1, loop: false,
  present: null, group: null, people: new Map(), ball: null, items: new Map(), dyn: new Map(), morph: null, raf: 0, last: 0,
  drag: null, pend: null, sel: null, undo: [], redo: [], cam: null, camGoal: null, orbit: null, saved: null, hover: null, hud: null, posKey: ''
};
const BRD_TOOLS = [
  ['move', '✥', 'Move', 'Move – drag players, the ball, the ends of arrows and zones; click a drawing to select it'],
  ['pass', '➝', 'Pass', 'Pass – drag from the ball (or anywhere) to where it goes; in the next step the ball moves along it'],
  ['run', '⇢', 'Run', 'Run – drag from a player to where he runs; in the next step he runs along it'],
  ['dribble', '〰', 'Dribble', 'Dribble – drag from a player (wavy); he takes the ball along it in the next step'],
  ['zone', '▭', 'Zone', 'Zone – drag a rectangle on the pitch'],
  ['circle', '◯', 'Circle', 'Circle – press in the middle and drag out'],
  ['poly', '⬠', 'Area', 'Area – click its corners, Enter (or a click on the first corner) to finish'],
  ['line', '⟋', 'Line', 'Line through players – click them one after another, Enter to finish'],
  ['link', '↔', 'Distance', 'Distance – click two players: a line with the metres between them'],
  ['spot', '◎', 'Highlight', 'Highlight – click a player: a ring and a column of light on him'],
  ['text', 'T', 'Text', 'Text – click where it should stand'],
  ['add', '＋', 'Player', 'Add a player – click where he stands (the team switch next to it)'],
  ['erase', '⌫', 'Delete', 'Delete – click a player, the ball or a drawing']
];
const BRD_COLS = ['#ffd23b', '#ffffff', '#3ef0ff', '#ff4757', '#2ecc71', '#ff8c1a', '#a78bfa'];
const BRD_FORMS = {
  '4-3-3': [[0.045, 0.5], [0.2, 0.86], [0.17, 0.62], [0.17, 0.38], [0.2, 0.14], [0.34, 0.5], [0.38, 0.72], [0.38, 0.28], [0.47, 0.86], [0.5, 0.5], [0.47, 0.14]],
  '4-4-2': [[0.045, 0.5], [0.2, 0.86], [0.17, 0.62], [0.17, 0.38], [0.2, 0.14], [0.36, 0.86], [0.34, 0.6], [0.34, 0.4], [0.36, 0.14], [0.48, 0.6], [0.48, 0.4]],
  '4-2-3-1': [[0.045, 0.5], [0.2, 0.86], [0.17, 0.62], [0.17, 0.38], [0.2, 0.14], [0.3, 0.6], [0.3, 0.4], [0.42, 0.82], [0.42, 0.5], [0.42, 0.18], [0.5, 0.5]],
  '3-5-2': [[0.045, 0.5], [0.17, 0.72], [0.16, 0.5], [0.17, 0.28], [0.35, 0.9], [0.33, 0.5], [0.38, 0.68], [0.38, 0.32], [0.35, 0.1], [0.49, 0.6], [0.49, 0.4]],
  '3-4-3': [[0.045, 0.5], [0.17, 0.72], [0.16, 0.5], [0.17, 0.28], [0.36, 0.88], [0.34, 0.6], [0.34, 0.4], [0.36, 0.12], [0.47, 0.82], [0.5, 0.5], [0.47, 0.18]],
  '5-3-2': [[0.045, 0.5], [0.24, 0.9], [0.17, 0.7], [0.16, 0.5], [0.17, 0.3], [0.24, 0.1], [0.36, 0.7], [0.34, 0.5], [0.36, 0.3], [0.48, 0.6], [0.48, 0.4]]
};
const BRD_NUMS = [1, 2, 5, 4, 3, 8, 6, 10, 7, 9, 11];
const brdUid = () => 'b' + Math.random().toString(36).slice(2, 9);
const brdClone = o => JSON.parse(JSON.stringify(o));
const brdEase = k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const brdW = (X, Y) => { const { L, W } = pitchDims(); return [X - L / 2, Y - W / 2]; };

/* ---------------------------------------------------------------- a new board */
// the people of the video at t: tracked players, referees and the ball where the calibration puts them on the pitch
function brdFromVideo(t) {
  const { L, W } = pitchDims(), people = [], pos = {};
  let n = 0;
  (TR.tracks || []).forEach(tk => {
    if (typeof trackDrawn === 'function' && !trackDrawn(tk)) return;
    const p = annPos(tk, t); if (!p || !p.m) return;
    const [X, Y] = p.m; if (X < -8 || X > L + 8 || Y < -8 || Y > W + 8) return;
    if (tk.kind === 'ball') { pos.ball = [X, Y]; return; }
    if (tk.kind !== 'player' && tk.kind !== 'ref') return;
    const id = 'p' + (++n), pl = tk.playerId && VOC.playersById[tk.playerId];
    const num = pl && pl.num !== '' && pl.num != null ? String(pl.num) : (tk.kind === 'ref' ? '' : trackShort(tk));
    people.push({ id, team: tk.kind === 'ref' ? 'ref' : tk.team === 'Away' ? 'Away' : 'Home', num, name: pl && pl.name ? String(pl.name).trim().split(/\s+/).slice(-1)[0] : '', keeper: tk.kind === 'player' && ((typeof isKeeper === 'function' && isKeeper(tk)) || !!(tk.ai && tk.ai.gk)), tk: tk.id });
    pos[id] = [Math.round(X * 100) / 100, Math.round(Y * 100) / 100];
  });
  return { people, pos };
}
// a team in a formation (the squad's starters when known), playing left to right (Home) or right to left (Away)
function brdFormation(team, form, people, pos) {
  const { L, W } = pitchDims(), slots = BRD_FORMS[form] || BRD_FORMS['4-3-3'];
  const sq = (config.players || []).filter(p => p.team === team);
  const st = typeof squadSet === 'function' && squadSet() ? sq.filter(p => (match.squad || {})[p.id] === 'start') : sq;
  const gk = st.find(p => /goal ?keeper|^gk$/i.test(p.pos || '')), rest = st.filter(p => p !== gk);
  slots.forEach(([fx, fy], i) => {
    const pl = i === 0 ? gk || rest.shift() : rest.shift();
    const id = brdUid();
    people.push({ id, team, num: pl && pl.num !== '' && pl.num != null ? String(pl.num) : String(BRD_NUMS[i]), name: pl && pl.name ? String(pl.name).trim().split(/\s+/).slice(-1)[0] : '', keeper: i === 0, tk: null });
    pos[id] = team === 'Home' ? [fx * L, fy * W] : [L - fx * L, W - fy * W];
  });
}
function brdNew(t) {
  const v = brdFromVideo(t), players = v.people.filter(p => p.team !== 'ref').length;
  let people = v.people, pos = v.pos, from = 'video';
  if (players < 4) {
    // nobody tracked here (or no calibration): the two teams in their formations, ball on the spot
    people = []; pos = {}; from = 'formation';
    brdFormation('Home', '4-3-3', people, pos); brdFormation('Away', '4-4-2', people, pos);
    const { L, W } = pitchDims(); pos.ball = [L / 2, W / 2];
  }
  const n = (TR.anns || []).filter(a => a.type === 'board').length + 1;
  return { v: 1, name: 'Board ' + n, cam: 'tactical', from, stop: true, autoArrows: true, people,
    steps: [{ pos, dur: 1.4, hold: 1.2, items: [] }] };
}

/* ---------------------------------------------------------------- the 3D engine: borrowed from the 3D view */
async function brdEngine() {
  if (typeof v3Load !== 'function') return false;
  if (!V3.gl && !V3.failed) {
    try { const si = await api.systemInfo(); if (si && si.ramGB) V3.memGB = si.ramGB; } catch (e) { /* browser preview */ }
    if (await v3Load()) v3Init();
  }
  if (V3.failed || !V3.gl) { toast(V3.failed || 'The 3D engine could not be started', 'bad', 5000); return false; }
  v3BuildPitch();
  return true;
}
// the board covers exactly the picture of the video (so the camera flight starts on the picture itself)
// the video picture on the screen (viewport px; the video keeps its shape inside its box)
function brdPicRect() {
  const vr = video.getBoundingClientRect();
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9, s = Math.min(vr.width / vw, vr.height / vh);
  const w = vw * s, h = vh * s;
  return { left: vr.left + (vr.width - w) / 2, top: vr.top + (vr.height - h) / 2, width: w, height: h };
}
// The board takes the whole window while it is edited (it flies out of the picture and grows to the window), and
// stays on the video picture while it is shown during playback. BRD.pic is the picture inside the stage: where the
// flights start and end.
function brdLayout() {
  const st = $('#brdStage'), box = $('#board'); if (!st || !BRD.on) return;
  const full = !BRD.present; box.classList.toggle('full', full);
  let r;
  if (full) r = { left: 0, top: 0, width: box.clientWidth || window.innerWidth, height: box.clientHeight || window.innerHeight };
  else if (hasVideo()) { const wr = $('#videoWrap').getBoundingClientRect(), p = brdPicRect(); r = { left: p.left - wr.left, top: p.top - wr.top, width: p.width, height: p.height }; }
  else { const wr = $('#videoWrap').getBoundingClientRect(); r = { left: 0, top: 0, width: wr.width, height: wr.height }; }
  Object.assign(st.style, { left: Math.round(r.left) + 'px', top: Math.round(r.top) + 'px', width: Math.round(r.width) + 'px', height: Math.round(r.height) + 'px' });
  const gl = V3.gl, w = Math.max(64, Math.round(r.width)), h = Math.max(36, Math.round(r.height));
  // sharp on high-dpi screens, but never more than ~4 million pixels a frame; without a graphics chip (3D drawn by
  // the processor) at most ~0.7 million, so the whole-window board stays smooth enough
  gl.setPixelRatio(V3.softGL ? clamp(Math.sqrt(7e5 / (w * h)), 0.5, 1) : V3.lightNow ? 1 : Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(4.2e6 / (w * h))))); gl.setSize(w, h, false);
  gl.domElement.style.width = w + 'px'; gl.domElement.style.height = h + 'px';
  BRD.sw = w; BRD.sh = h; BRD.asp = w / h;
  if (full && hasVideo()) { const p = brdPicRect(), b = box.getBoundingClientRect(); BRD.pic = { x: p.left - b.left - r.left, y: p.top - b.top - r.top, w: p.width, h: p.height }; }
  else BRD.pic = { x: 0, y: 0, w, h };
  V3.camera.aspect = w / h; V3.camera.updateProjectionMatrix(); v3ComposerSize();
  const hud = $('#brdHud'), dpr = Math.min(window.devicePixelRatio || 1, 2); hud.width = w * dpr; hud.height = h * dpr; hud.style.width = w + 'px'; hud.style.height = h + 'px';
  brdBars();
}
// the tool rail and the selection bar sit under the top bar, however many rows it takes on a narrow window
function brdBars() {
  const box = $('#board'), top = box.querySelector('.btop'), rail = box.querySelector('.bleft');
  if (!top || !rail || BRD.present) return;
  const y = top.offsetTop + top.offsetHeight + 8;
  if (BRD.hudTop === y && rail.style.top) return;
  BRD.hudTop = y; rail.style.top = y + 'px'; rail.style.maxHeight = Math.max(120, box.clientHeight - y - 8) + 'px'; $('#brdSel').style.top = y + 'px';
}
// take over the 3D view's renderer and scene: its canvas moves into the board, the tracking figures are hidden
function brdAttach() {
  const T = V3.T, s = BRD.saved = { v3open: V3.open, parent: V3.gl.domElement.parentElement, next: V3.gl.domElement.nextSibling, cam: V3.cam };
  if (V3.open) { V3.open = false; $('#p3d').classList.add('hidden'); }
  $('#brdStage').insertBefore(V3.gl.domElement, $('#brdHud'));
  V3.dyn.visible = false; V3.fx.visible = false;
  if (!BRD.group) { BRD.group = new T.Group(); BRD.group.name = 'board'; }
  V3.scene.add(BRD.group); BRD.group.visible = true;
  void s;
}
function brdDetach() {
  const s = BRD.saved; if (!s) return;
  V3.scene.remove(BRD.group);
  V3.world.children.forEach(g => { if (g.userData.venue) g.visible = true; if (g.userData.lines) g.visible = g.userData.lines === 'normal'; });
  V3.dyn.visible = true; V3.fx.visible = true;
  if (s.next && s.next.parentElement === s.parent) s.parent.insertBefore(V3.gl.domElement, s.next); else s.parent.appendChild(V3.gl.domElement);
  V3.gl.domElement.style.width = ''; V3.gl.domElement.style.height = '';
  BRD.saved = null;
  if (s.v3open) { v3Open(); } else v3Resize();
  V3.dirty = true;
}

/* ---------------------------------------------------------------- cameras */
const brdCamState = (pos, quat, fov) => ({ pos: pos.clone(), quat: quat.clone(), fov });
// a named view of the board as a camera state
function brdPreset(name) {
  const T = V3.T, { L, W } = pitchDims(), asp = BRD.asp || V3.camera.aspect || 16 / 9;
  let pos, tgt, fov;
  if (name === 'top') {
    const hgt = 210, need = Math.max((W + 12) / 2, (L + 12) / 2 / asp) * (BRD.present || BRD.exporting ? 1.04 : 1.3);
    pos = new T.Vector3(0, hgt, 0.01); tgt = new T.Vector3(0, 0, 0); fov = 2 * Math.atan(need / hgt) * 180 / Math.PI;
  } else if (name === 'tv') { pos = new T.Vector3(0, 22, W / 2 + 40); tgt = new T.Vector3(0, 0, 2); fov = 38; }
  else if (name === 'goalL') { pos = new T.Vector3(-L / 2 - 24, 20, 0); tgt = new T.Vector3(-L / 2 + 30, 0, 0); fov = 48; }
  else if (name === 'goalR') { pos = new T.Vector3(L / 2 + 24, 20, 0); tgt = new T.Vector3(L / 2 - 30, 0, 0); fov = 48; }
  else {
    // tactical: high on the side, framing everyone the steps use (the whole pitch when they are spread out)
    const b = brdFrameBox(), el = 0.86, fv = 40, th = Math.tan(fv / 2 * Math.PI / 180);
    const ex = (b[2] - b[0]) / 2 + 6, ez = (b[3] - b[1]) / 2 + 6, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
    const d = clamp(Math.max(ex / (th * asp), ez * 1.25 / th) * 1.08, 28, 125);
    tgt = new T.Vector3(cx, 0, cz + ez * 0.08); pos = new T.Vector3(cx, d * Math.sin(el), tgt.z + d * Math.cos(el)); fov = fv;
  }
  const o = new T.PerspectiveCamera(); o.position.copy(pos); o.up.set(0, 1, 0); o.lookAt(tgt);
  return brdCamState(pos, o.quaternion, fov);
}
// the area the board's people and ball use over all its steps (world x0, z0, x1, z1); kept until the steps change
function brdFrameBox() {
  if (BRD.box && BRD.box.b === BRD.b && BRD.box.n === BRD.b.steps.length && (BRD.drag || BRD.playing || BRD.box.at > performance.now() - 4000)) return BRD.box.v;
  const { L, W } = pitchDims(), P = [];
  BRD.b.steps.forEach(s => Object.values(s.pos).forEach(p => { if (p) P.push(brdW(p[0], p[1])); }));
  let v = P.length < 2 ? [-L / 2, -W / 2, L / 2, W / 2] : [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
  // never smaller than a third of the pitch, never outside it
  const mw = L / 3, mh = W / 2.4;
  if (v[2] - v[0] < mw) { const c = (v[0] + v[2]) / 2; v[0] = c - mw / 2; v[2] = c + mw / 2; }
  if (v[3] - v[1] < mh) { const c = (v[1] + v[3]) / 2; v[1] = c - mh / 2; v[3] = c + mh / 2; }
  v = [Math.max(-L / 2 - 4, v[0]), Math.max(-W / 2 - 4, v[1]), Math.min(L / 2 + 4, v[2]), Math.min(W / 2 + 4, v[3])];
  BRD.box = { b: BRD.b, n: BRD.b.steps.length, v, at: performance.now() };
  return v;
}
function brdOrbitState() {
  const T = V3.T, o = BRD.orbit, pos = new T.Vector3(o.tgt.x + o.r * Math.cos(o.phi) * Math.sin(o.theta), o.tgt.y + o.r * Math.sin(o.phi), o.tgt.z + o.r * Math.cos(o.phi) * Math.cos(o.theta));
  const c = new T.PerspectiveCamera(); c.position.copy(pos); c.lookAt(o.tgt);
  return brdCamState(pos, c.quaternion, o.fov);
}
// The TV camera of the video at t, from the pitch calibration: the picture's homography is split into the lens
// (focal length, centre of the picture) and the camera's place and turn. Null when that does not work out exactly
// (then the board fades in instead of flying out of the picture).
function brdCalCamera(t) {
  const T = V3.T, g = typeof annGeo === 'function' ? annGeo(t) : null; if (!g || !g.Hi) return null;
  const { L, W } = pitchDims(), Wp = 1600, Hp = Wp / (video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9), Hi = g.Hi;
  const h = [Hi[0] * Wp, Hi[1] * Wp, Hi[2] * Wp, Hi[3] * Hp, Hi[4] * Hp, Hi[5] * Hp, Hi[6], Hi[7], Hi[8]];
  const cx = Wp / 2, cy = Hp / 2, col = j => [h[j] - cx * h[6 + j], h[3 + j] - cy * h[6 + j], h[6 + j]];
  const c1 = col(0), c2 = col(1), c3 = col(2);
  const a1 = c1[0] * c2[0] + c1[1] * c2[1], b1 = c1[2] * c2[2], a2 = c1[0] * c1[0] + c1[1] * c1[1] - c2[0] * c2[0] - c2[1] * c2[1], b2 = c1[2] * c1[2] - c2[2] * c2[2];
  const u = -(a1 * b1 + a2 * b2) / (a1 * a1 + a2 * a2 || 1e-30); if (!(u > 0)) return null;
  const f = 1 / Math.sqrt(u);
  const v1 = [c1[0] / f, c1[1] / f, c1[2]], v2 = [c2[0] / f, c2[1] / f, c2[2]], v3 = [c3[0] / f, c3[1] / f, c3[2]];
  const n = v => Math.hypot(v[0], v[1], v[2]), lam = (n(v1) + n(v2)) / 2;
  let r1 = v1.map(x => x / lam), r2 = v2.map(x => x / lam), tv = v3.map(x => x / lam);
  if (r1[2] * L / 2 + r2[2] * W / 2 + tv[2] < 0) { r1 = r1.map(x => -x); r2 = r2.map(x => -x); tv = tv.map(x => -x); }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  r1 = r1.map(x => x / n(r1)); const d = dot(r1, r2); r2 = r2.map((x, i) => x - d * r1[i]); r2 = r2.map(x => x / n(r2));
  const r3 = crs(r1, r2);
  // camera centre in pitch coordinates (X, Y, Z = X × Y, which points into the grass for the usual pitch layout)
  const C = [-(r1[0] * tv[0] + r1[1] * tv[1] + r1[2] * tv[2]), -(r2[0] * tv[0] + r2[1] * tv[1] + r2[2] * tv[2]), -(r3[0] * tv[0] + r3[1] * tv[1] + r3[2] * tv[2])];
  if (!(C[2] < -1)) return null;   // a camera below the grass (or a mirrored calibration): no flight
  // pitch (X, Y, Z) → world (X − L/2, −Z, Y − W/2); the rows of R are the camera's axes
  const toW = v => new T.Vector3(v[0], -v[2], v[1]);
  const xA = toW([r1[0], r2[0], r3[0]]), yA = toW([r1[1], r2[1], r3[1]]).negate(), zA = toW([r1[2], r2[2], r3[2]]).negate();
  const m = new T.Matrix4().makeBasis(xA, yA, zA), q = new T.Quaternion().setFromRotationMatrix(m);
  const pos = new T.Vector3(C[0] - L / 2, -C[2], C[1] - W / 2), fov = 2 * Math.atan(Hp / 2 / f) * 180 / Math.PI;
  if (!(fov > 3 && fov < 120)) return null;
  // check: pitch points through this camera land where the calibration puts them
  const cam = new T.PerspectiveCamera(fov, Wp / Hp, 0.5, 2000); cam.position.copy(pos); cam.quaternion.copy(q); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  let err = 0, k = 0;
  [[L / 2, W / 2], [L / 4, W / 3], [3 * L / 4, 2 * W / 3], [L / 2, 0], [L / 2, W]].forEach(([X, Y]) => {
    const im = applyH(Hi, X, Y); if (!im || im[0] < -0.2 || im[0] > 1.2 || im[1] < -0.2 || im[1] > 1.2) return;
    const [wx, wz] = brdW(X, Y), p = new T.Vector3(wx, 0, wz).project(cam);
    err += Math.hypot((p.x + 1) / 2 - im[0], (1 - p.y) / 2 - im[1]); k++;
  });
  if (!k || err / k > 0.02) return null;
  return brdRefineCam(brdCamState(pos, q, fov), Hi, Wp / Hp);
}
// The split of the homography assumes the centre of the picture as the lens centre; a few steps of least squares
// (place, turn, focal length and the lens centre) then put the virtual pitch exactly on the picture's pitch
function brdRefineCam(st, Hi, asp) {
  const T = V3.T, { L, W } = pitchDims(), pts = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 7; j++) { const X = L * i / 10, Y = W * j / 7, im = applyH(Hi, X, Y); if (im && im[0] > -0.05 && im[0] < 1.05 && im[1] > -0.05 && im[1] < 1.05) { const [x, z] = brdW(X, Y); pts.push([x, z, im[0], im[1]]); } }
  if (pts.length < 8) return st;
  const base = st.quat.clone(), m = new T.Matrix4(), qv = new T.Quaternion(), v = new T.Vector3(), ax = new T.Vector3();
  const res = q => {
    const ang = Math.hypot(q[3], q[4], q[5]); qv.copy(base); if (ang > 1e-12) { ax.set(q[3] / ang, q[4] / ang, q[5] / ang); qv.premultiply(new T.Quaternion().setFromAxisAngle(ax, ang)); }
    m.compose(v.set(q[0], q[1], q[2]), qv, new T.Vector3(1, 1, 1)).invert();
    const th = Math.exp(q[6]), out = [];
    for (const [x, z, u0, v0] of pts) { const c = new T.Vector3(x, 0, z).applyMatrix4(m); if (c.z > -0.5) { out.push(1, 1); continue; } const nx = c.x / -c.z / (th * asp) + q[7], ny = c.y / -c.z / th + q[8]; out.push((nx + 1) / 2 - u0, (1 - ny) / 2 - v0); }
    return out;
  };
  const cost = r => r.reduce((a, x) => a + x * x, 0);
  let q = [st.pos.x, st.pos.y, st.pos.z, 0, 0, 0, Math.log(Math.tan(st.fov / 2 * Math.PI / 180)), 0, 0], r = res(q), c0 = cost(r), lam = 1e-3;
  const steps = [0.05, 0.05, 0.05, 1e-4, 1e-4, 1e-4, 1e-4, 1e-4, 1e-4];
  for (let it = 0; it < 25; it++) {
    const J = steps.map((h, k) => { const q2 = q.slice(); q2[k] += h; return res(q2).map((x, i) => (x - r[i]) / h); });
    const n = q.length, A = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => J[a].reduce((s2, x, i) => s2 + x * J[b][i], 0))), g = J.map(row => row.reduce((s2, x, i) => s2 + x * r[i], 0));
    let better = false;
    for (let tries = 0; tries < 6 && !better; tries++) {
      const M = A.map((row, a) => row.map((x, b) => x + (a === b ? lam * (A[a][a] + 1e-9) : 0)).concat([-g[a]]));
      for (let col = 0; col < n; col++) { let piv = col; for (let r2 = col + 1; r2 < n; r2++) if (Math.abs(M[r2][col]) > Math.abs(M[piv][col])) piv = r2; [M[col], M[piv]] = [M[piv], M[col]]; const d = M[col][col] || 1e-18; for (let r2 = 0; r2 < n; r2++) { if (r2 === col) continue; const f = M[r2][col] / d; for (let k2 = col; k2 <= n; k2++) M[r2][k2] -= f * M[col][k2]; } }
      const dq = M.map((row, a) => row[n] / (row[a] || 1e-18)), q2 = q.map((x, k2) => x + dq[k2]), r2 = res(q2), c2 = cost(r2);
      if (c2 < c0) { q = q2; r = r2; c0 = c2; lam = Math.max(1e-7, lam / 4); better = true; } else lam *= 8;
    }
    if (!better) break;
  }
  const ang = Math.hypot(q[3], q[4], q[5]), quat = base.clone(); if (ang > 1e-12) quat.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(q[3] / ang, q[4] / ang, q[5] / ang), ang));
  const out = brdCamState(new T.Vector3(q[0], q[1], q[2]), quat, 2 * Math.atan(Math.exp(q[6])) * 180 / Math.PI);
  out.off = [q[7], q[8]]; out.rms = Math.sqrt(c0 / Math.max(1, r.length));
  return out.pos.y > 0.5 && Math.abs(q[7]) < 0.5 && Math.abs(q[8]) < 0.5 ? out : st;
}
function brdApplyCam(s) {
  const c = V3.camera, R = BRD.vr;
  c.position.copy(s.pos); c.quaternion.copy(s.quat); c.fov = s.fov; c.aspect = R ? R.w / R.h : (BRD.asp || c.aspect);
  c.updateProjectionMatrix(); c.updateMatrixWorld();
  const e = c.projectionMatrix.elements;
  // the lens centre of the TV camera (when it is not the middle of the picture)
  if (s.off && (s.off[0] || s.off[1])) { e[8] = -s.off[0]; e[9] = -s.off[1]; }
  // during the flights: the camera's picture fills the rectangle R of the stage (the video picture at the start)
  if (R && BRD.sw && (R.w !== BRD.sw || R.h !== BRD.sh || R.x || R.y)) {
    const sx = R.w / BRD.sw, sy = R.h / BRD.sh, tx = (R.x + R.w / 2) / BRD.sw * 2 - 1, ty = 1 - (R.y + R.h / 2) / BRD.sh * 2;
    for (let col = 0; col < 4; col++) { const w = e[col * 4 + 3]; e[col * 4] = sx * e[col * 4] + tx * w; e[col * 4 + 1] = sy * e[col * 4 + 1] + ty * w; }
  }
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
}
function brdLerpCam(a, b, k) { const T = V3.T, ao = a.off || [0, 0], bo = b.off || [0, 0]; void T; return { pos: a.pos.clone().lerp(b.pos, k), quat: a.quat.clone().slerp(b.quat, k), fov: a.fov + (b.fov - a.fov) * k, off: [ao[0] + (bo[0] - ao[0]) * k, ao[1] + (bo[1] - ao[1]) * k] }; }
// a camera flight: the start goes up and over (no flight through the grass), eased
function brdFlight(a, b, k) {
  const e = brdEase(k), s = brdLerpCam(a, b, e);
  const lift = Math.sin(Math.PI * e) * Math.min(18, a.pos.distanceTo(b.pos) * 0.12); s.pos.y += lift;
  return s;
}
const brdView = () => (BRD.b && BRD.b.cam) || 'tactical';
const brdIs2D = () => brdView() === 'top';
function brdSetView(name) {
  if (!BRD.b) return;
  BRD.b.cam = name; BRD.orbit = null;
  const from = BRD.cam ? BRD.cam : brdPreset(name);
  BRD.camFly = { a: from, b: brdPreset(name), t: 0, dur: 0.9 };
  $$('#brdViews [data-bview]').forEach(x => x.classList.toggle('on', x.dataset.bview === name));
  brdSave(); BRD.posKey = '';
}

/* ---------------------------------------------------------------- open / close */
// the board annotation at this moment, if there is one
const brdAt = t => (TR.anns || []).find(a => a.type === 'board' && t >= a.t0 - 0.06 && t <= a.t1);
async function brdOpenHere() {
  if (BRD.on) return;
  if (!hasVideo()) { toast('Open a video first – the board starts from a moment of the video', 'bad'); return; }
  if (typeof Ann !== 'undefined' && Ann.exporting) return;
  video.pause();
  const t = Math.round(video.currentTime * 1000) / 1000;
  let a = brdAt(t);
  if (!a) {
    const b = brdNew(t);
    checkpoint();
    a = { id: 'a' + Date.now().toString(36), type: 'board', tracks: [], t0: t, t1: t + 1, color: '#3ef0ff', text: '', board: b };
    TR.anns = TR.anns || []; TR.anns.push(a);
    if (typeof annChanged === 'function') annChanged(); else autosave();
    if (b.from === 'formation') toast('📋 No tracked players at this moment – the board starts with both teams in formation (track the players and calibrate the pitch to start from the picture)', 'info', 6500);
  }
  return brdOpen(a);
}
async function brdOpen(a, opts = {}) {
  if (BRD.on || !a || !a.board) return false;
  if (!(await brdEngine())) return false;
  BRD.on = true; BRD.a = a; BRD.b = a.board; BRD.step = 0; BRD.tau = 0; BRD.playing = false; BRD.sel = null; BRD.pend = null; BRD.drag = null;
  BRD.undo = []; BRD.redo = []; BRD.present = opts.present || null; BRD.posKey = ''; BRD.orbit = null;
  if (hasVideo()) { video.pause(); if (Math.abs(video.currentTime - a.t0) > 0.02) video.currentTime = a.t0; }
  const box = $('#board'); box.classList.remove('hidden'); box.classList.toggle('present', !!BRD.present);
  brdAttach(); brdLayout(); brdBuildAll(); brdUi();
  // the flight out of the picture (or a fade without a calibration)
  const end = brdPreset(brdView()), start = brdCalCamera(a.t0);
  BRD.cam = start || brdLerpCam(brdPreset(brdView()), brdPreset(brdView()), 0);
  if (!start) BRD.cam.pos.multiplyScalar(1.18);
  BRD.morph = { dir: 'in', t: 0, fade: start ? 0.38 : 0.45, fly: start ? 1.55 : 0.8, a: BRD.cam, b: end, exact: !!start };
  brdMorphRect(0);
  $('#brdStage').style.opacity = '0'; brdUi();
  BRD.last = performance.now();
  if (!BRD.raf) BRD.raf = requestAnimationFrame(brdLoop);
  if (typeof annClose === 'function' && typeof Ann !== 'undefined' && Ann.on && !BRD.present) BRD.annWasOn = true;
  return true;
}
// back to the video: the flight into the picture, then the picture itself
function brdClose(opts = {}) {
  if (!BRD.on || (BRD.morph && BRD.morph.dir === 'out')) return;
  BRD.playing = false; BRD.pend = null; BRD.drag = null;
  const back = brdCalCamera(BRD.a.t0);
  BRD.morph = { dir: 'out', t: 0, fade: back ? 0.4 : 0.35, fly: back ? 1.25 : (BRD.present ? 0.01 : 0.55), a: BRD.cam, b: back || BRD.cam, exact: !!back, then: opts.then || null };
  // the people go back to where they stood in the picture
  BRD.step = 0; BRD.tau = 0; BRD.posKey = '';
  brdUi();
}
function brdFinish() {
  const m = BRD.morph, then = m && m.then;
  BRD.on = false; BRD.morph = null; cancelAnimationFrame(BRD.raf); BRD.raf = 0;
  brdClearScene();
  const box = $('#board'), st = $('#brdStage');
  box.classList.add('hidden'); box.classList.remove('full'); box.style.background = ''; st.style.opacity = ''; st.style.clipPath = ''; BRD.vr = null;
  brdDetach();
  const present = BRD.present; BRD.present = null;
  if (typeof paintAnnotations === 'function') paintAnnotations();
  if (then) then(); else if (present && present.resume && hasVideo()) video.play();
}

/* ---------------------------------------------------------------- saving and undo */
function brdSave() { if (!BRD.a) return; BRD.a.board = BRD.b; markDirty(); autosave(); }
function brdCheckpoint() { BRD.undo.push(JSON.stringify(BRD.b)); if (BRD.undo.length > 80) BRD.undo.shift(); BRD.redo = []; }
function brdUndo(redo) {
  const from = redo ? BRD.redo : BRD.undo, to = redo ? BRD.undo : BRD.redo;
  if (!from.length) { toast(redo ? 'Nothing to redo' : 'Nothing to undo', 'info', 1200); return; }
  to.push(JSON.stringify(BRD.b)); BRD.b = JSON.parse(from.pop()); BRD.a.board = BRD.b;
  BRD.step = Math.min(BRD.step, BRD.b.steps.length - 1); BRD.sel = null; brdSave(); brdBuildAll(); brdUi();
}
const brdCurStep = () => BRD.b.steps[BRD.step];
const brdPerson = id => BRD.b.people.find(p => p.id === id);

/* ---------------------------------------------------------------- time: steps and the moves between them */
// total length: hold of step 0, then for each further step its move and its hold
function brdTotal() { const s = BRD.b.steps; return s.reduce((a, st, i) => a + (i ? st.dur : 0) + st.hold, 0); }
function brdStartOf(k) { const s = BRD.b.steps; let a = 0; for (let i = 0; i < k; i++) a += (i ? s[i].dur : 0) + s[i].hold; return a + (k ? s[k].dur : 0); }
// at time tau: { k: the step shown (or moved into), u: 0–1 of the move into k (1 = arrived), since: seconds since arrival }
function brdWhen(tau) {
  const s = BRD.b.steps; let a = 0;
  for (let k = 0; k < s.length; k++) {
    const mv = k ? s[k].dur : 0;
    if (tau < a + mv) return { k, u: mv ? (tau - a) / mv : 1, since: -1 };
    a += mv;
    if (tau < a + s[k].hold || k === s.length - 1) return { k, u: 1, since: tau - a };
    a += s[k].hold;
  }
  return { k: s.length - 1, u: 1, since: 99 };
}
// the path of a person (or the ball) from step k-1 into step k: along the arrow drawn from where he was (run,
// dribble, pass), then straight to where he stands in step k
function brdPath(id, k) {
  const s = BRD.b.steps, a = s[k - 1].pos[id], b = s[k].pos[id];
  if (!a || !b) return null;
  const arrows = s[k - 1].items.filter(it => it.k === 'arrow' && (id === 'ball' ? it.style === 'pass' || it.style === 'dribble' : it.style !== 'pass'));
  const own = arrows.find(it => it.who === id) || arrows.find(it => !it.who && Math.hypot(it.pts[0][0] - a[0], it.pts[0][1] - a[1]) < 1.6);
  if (!own) return [a, b];
  const P = brdArrowPts(own, 24), end = P[P.length - 1];
  return Math.hypot(end[0] - b[0], end[1] - b[1]) > 0.3 ? P.concat([b]) : P.slice(0, -1).concat([b]);
}
function brdAlong(P, u) {
  if (!P || P.length < 2) return P ? P[0] : null;
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const d = L[L.length - 1] * clamp(u, 0, 1); let i = 1; while (i < P.length - 1 && L[i] < d) i++;
  const seg = L[i] - L[i - 1] || 1, f = clamp((d - L[i - 1]) / seg, 0, 1);
  return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f];
}
// where everyone is at tau (pitch metres)
function brdPositions(tau) {
  const w = brdWhen(tau), s = BRD.b.steps, out = {};
  const ids = BRD.b.people.map(p => p.id).concat(['ball']);
  ids.forEach(id => {
    const b = s[w.k].pos[id]; if (!b) return;
    if (w.u >= 1 || !w.k) { out[id] = b; return; }
    // the ball moves a little later and quicker (a pass is played, then the runners arrive); players ease
    const u = id === 'ball' ? brdEase(clamp((w.u - 0.12) / 0.7, 0, 1)) : brdEase(w.u);
    const P = brdPath(id, w.k); out[id] = P ? brdAlong(P, u) : b;
  });
  return { w, pos: out };
}

/* ---------------------------------------------------------------- drawing items (meshes) */
// the points of an arrow: straight, or bent through its middle handle
function brdArrowPts(it, n = 32) {
  const [a, b] = [it.pts[0], it.pts[it.pts.length - 1]], c = it.ctrl;
  if (!c) return [a, b];
  return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, v = 1 - u; return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]; });
}
const brdDense = (P, step = 0.6) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = Math.max(1, Math.ceil(d / step)); for (let k = 1; k <= n; k++) out.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / n, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / n]); } return out; };
// a band on the grass with a colour and an alpha that can change along it; ws/as: width and alpha at 0–1 of the length
function brdRibbonGeo(P, ws, as, y = 0.03) {
  const T = V3.T, n = P.length, L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const tot = L[n - 1] || 1, pos = new Float32Array(n * 6), colA = new Float32Array(n * 8), idx = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const u = L[i] / tot, hw = ws(u) / 2, al = as(u);
    pos.set([P[i][0] - dz * hw, y, P[i][1] + dx * hw, P[i][0] + dz * hw, y, P[i][1] - dx * hw], i * 6);
    colA.set([1, 1, 1, al, 1, 1, 1, al], i * 8);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(colA, 4)); g.setIndex(idx);
  g.userData.len = tot; return g;
}
function brdMat(col, o = {}) {
  const T = V3.T, c = new T.Color(col);
  if (o.hot) c.multiplyScalar(o.hot);
  return new T.MeshBasicMaterial(Object.assign({ color: c, vertexColors: true, transparent: true, depthWrite: false, toneMapped: !o.hot, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 - (o.layer || 0), polygonOffsetUnits: -4 - (o.layer || 0) }, o.add ? { blending: T.AdditiveBlending } : {}));
}
// an arrow: a glowing, tapered band (faint at its tail, strong at its head) and a sharp head
function brdArrowObj(it) {
  const T = V3.T, g = new T.Group(), col = it.col || '#ffd23b';
  let P = brdDense(brdArrowPts(it).map(p => brdW(p[0], p[1])), 0.4);
  const len = P.reduce((a, p, i) => i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
  if (len < 0.8) return g;
  const hl = Math.min(2.6, len * 0.35), body = [];
  // stop the band where the head starts
  let acc = 0; body.push(P[0]);
  for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (acc + d > len - hl * 0.85) { const f = (len - hl * 0.85 - acc) / d; body.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f]); break; } acc += d; body.push(P[i]); }
  const W0 = it.style === 'pass' ? 0.55 : 0.5, wavy = it.style === 'dribble';
  let B = body;
  if (wavy) { const n = B.length; B = B.map((p, i) => { const a = B[Math.max(0, i - 1)], b = B[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; const w = Math.sin(i * 0.9) * 0.45 * Math.min(1, i / 4, (n - 1 - i) / 4); return [p[0] - dz / l * w, p[1] + dx / l * w]; }); }
  const ws = u => W0 * (0.45 + 0.55 * u), as = u => 0.25 + 0.75 * Math.pow(u, 0.8);
  const parts = [];
  if (it.style === 'run') {
    // dashes, growing stronger towards the head
    const D = brdDense(B, 0.25), seg = 1.4, gap = 0.75; let s = 0, cur = [];
    const Ls = [0]; for (let i = 1; i < D.length; i++) Ls.push(Ls[i - 1] + Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]));
    const tot = Ls[Ls.length - 1] || 1;
    D.forEach((p, i) => { const m = Ls[i] % (seg + gap); if (m < seg) cur.push(p); else if (cur.length > 1) { parts.push({ P: cur, u0: Ls[i - cur.length] / tot, u1: Ls[i - 1] / tot }); cur = []; } else cur = []; void s; });
    if (cur.length > 1) parts.push({ P: cur, u0: Ls[D.length - cur.length] / tot, u1: 1 });
  } else parts.push({ P: B, u0: 0, u1: 1 });
  parts.forEach(pt => {
    const sub = u => pt.u0 + (pt.u1 - pt.u0) * u;
    const glow = new T.Mesh(brdRibbonGeo(pt.P, u => ws(sub(u)) * 2.6, u => as(sub(u)) * 0.22, 0.02), brdMat(col, { add: true, layer: 0 }));
    const core = new T.Mesh(brdRibbonGeo(pt.P, u => ws(sub(u)), as(0) ? u => as(sub(u)) : as, 0.03), brdMat(col, { hot: 1.25, layer: 1 }));
    const hot = new T.Mesh(brdRibbonGeo(pt.P, u => ws(sub(u)) * 0.3, u => as(sub(u)) * 0.85, 0.035), brdMat('#ffffff', { layer: 2 }));
    g.add(glow, core, hot);
  });
  // the head: a long sharp triangle with a notch, a glow under it
  const tip = P[P.length - 1], prev = brdAlong(P, Math.max(0, (len - hl) / len)), dx = tip[0] - prev[0], dz = tip[1] - prev[1], l = Math.hypot(dx, dz) || 1;
  const ux = dx / l, uz = dz / l, nx = -uz, nz = ux, hw = W0 * 1.55;
  const H = [[tip[0], tip[1]], [prev[0] + nx * hw, prev[1] + nz * hw], [prev[0] + ux * hl * 0.22, prev[1] + uz * hl * 0.22], [prev[0] - nx * hw, prev[1] - nz * hw]];
  const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(H.flatMap(([x, z]) => [x, 0.04, z]), 3)); hg.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 4)); hg.setIndex([0, 1, 2, 0, 2, 3]);
  const head = new T.Mesh(hg, brdMat(col, { hot: 1.3, layer: 3 })); g.add(head);
  const hglow = new T.Mesh(new T.CircleGeometry(hl * 0.9, 24), new T.MeshBasicMaterial({ map: stgGlowTex(T), color: new T.Color(col), transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }));
  hglow.rotation.x = -Math.PI / 2; hglow.position.set(prev[0] + ux * hl * 0.4, 0.02, prev[1] + uz * hl * 0.4); g.add(hglow);
  g.userData.grow = true; g.userData.head = [head, hglow];
  return g;
}
// a zone: glass that is clear in the middle and stronger at its edge, a bright outline, corner marks on a rectangle
function brdZoneObj(it) {
  const T = V3.T, g = new T.Group(), col = it.col || '#ffd23b';
  let P;
  if (it.shape === 'circle') { const [c, r] = [it.pts[0], it.r || 5]; P = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; }); }
  else if (it.shape === 'rect') { const [[x0, y0], [x1, y1]] = it.pts; P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  else P = it.pts.slice();
  if (P.length < 3) return g;
  const Wp = P.map(p => brdW(p[0], p[1])), cx = Wp.reduce((a, p) => a + p[0], 0) / Wp.length, cz = Wp.reduce((a, p) => a + p[1], 0) / Wp.length;
  // fan: centre faint, edge stronger
  const pos = [cx, 0.025, cz], colA = [1, 1, 1, 0.1], idx = [];
  Wp.forEach(([x, z], i) => { pos.push(x, 0.025, z); colA.push(1, 1, 1, 0.42); idx.push(0, i + 1, ((i + 1) % Wp.length) + 1); });
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setAttribute('color', new T.Float32BufferAttribute(colA, 4)); fg.setIndex(idx);
  g.add(new T.Mesh(fg, brdMat(col, { layer: 0 })));
  const ring = Wp.concat([Wp[0], Wp[1]]);
  g.add(new T.Mesh(brdRibbonGeo(ring, () => 0.9, () => 0.22, 0.03), brdMat(col, { add: true, layer: 1 })));
  g.add(new T.Mesh(brdRibbonGeo(ring, () => 0.16, () => 1, 0.035), brdMat(col, { hot: 1.35, layer: 2 })));
  if (it.shape === 'rect') Wp.forEach((p, i) => {
    const a = Wp[(i + Wp.length - 1) % Wp.length], b = Wp[(i + 1) % Wp.length], m = 1.6;
    const toA = [a[0] - p[0], a[1] - p[1]], toB = [b[0] - p[0], b[1] - p[1]], la = Math.hypot(...toA) || 1, lb = Math.hypot(...toB) || 1;
    const L = [[p[0] + toA[0] / la * Math.min(m, la / 3), p[1] + toA[1] / la * Math.min(m, la / 3)], p, [p[0] + toB[0] / lb * Math.min(m, lb / 3), p[1] + toB[1] / lb * Math.min(m, lb / 3)]];
    g.add(new T.Mesh(brdRibbonGeo(L, () => 0.34, () => 1, 0.04), brdMat('#ffffff', { layer: 3 })));
  });
  if (it.text) { const ch = stgChip(T, '', it.text, col, false), sp = new T.Sprite(new T.SpriteMaterial({ map: ch.tex, depthTest: false, transparent: true })); sp.userData.aspect = ch.aspect; sp.userData.chip = 1.1; sp.position.set(cx, 1.6, Math.min(...Wp.map(p => p[1])) - 0.5); sp.renderOrder = 9; g.add(sp); }
  return g;
}
function brdTextObj(it) {
  const T = V3.T, g = new T.Group(), [x, z] = brdW(it.pt[0], it.pt[1]);
  const ch = stgChip(T, '', it.text || 'Text', it.col || '#ffd23b', false), sp = new T.Sprite(new T.SpriteMaterial({ map: ch.tex, depthTest: false, transparent: true }));
  sp.userData.aspect = ch.aspect; sp.userData.chip = 1.25; sp.position.set(x, 1.2, z); sp.renderOrder = 9; g.add(sp);
  const dot = new T.Mesh(new T.CircleGeometry(0.35, 20), brdMat(it.col || '#ffd23b', { hot: 1.3, layer: 2 })); dot.geometry.setAttribute('color', new T.Float32BufferAttribute(new Array(dot.geometry.attributes.position.count * 4).fill(1), 4));
  dot.rotation.x = -Math.PI / 2; dot.position.set(x, 0.03, z); g.add(dot);
  return g;
}
function brdItemObj(it) {
  if (it.k === 'arrow') return brdArrowObj(it);
  if (it.k === 'zone') return brdZoneObj(it);
  if (it.k === 'text') return brdTextObj(it);
  return new V3.T.Group();       // line, link, spot: built every frame from where the players are (brdDynamic)
}
function brdDisposeObj(o) { o.traverse(m => { if (m.geometry && !Object.values(STG.geo || {}).includes(m.geometry)) m.geometry.dispose(); if (m.material) { if (m.material.map && !m.material.map.__shared) m.material.map.dispose(); m.material.dispose(); } }); }

/* ---------------------------------------------------------------- people: figures (3D) and tokens (2D) */
function brdTokenTex(num, col) {
  const T = V3.T, key = 'tok|' + num + '|' + col;
  if (STG.numTex.has(key)) return STG.numTex.get(key);
  const t = stgCanvasTex(T, 128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const g = x.createRadialGradient(w * 0.42, h * 0.38, 4, w / 2, h / 2, w / 2); g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.18));
    x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 9, 0, Math.PI * 2); x.fillStyle = g; x.fill();
    x.lineWidth = 8; x.strokeStyle = '#ffffff'; x.stroke();
    x.font = '700 60px "TQ Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = stgLum(col) > 0.62 ? '#111827' : '#ffffff'; x.fillText(String(num || '').slice(0, 3), w / 2, h / 2 + 3);
  });
  STG.numTex.set(key, t); return t;
}
const brdTeamCol = p => p.team === 'ref' ? '#1d1f24' : p.keeper ? (p.team === 'Away' ? '#f59e0b' : '#a3e635') : teamColor(p.team);
function brdPersonObj(p) {
  const T = V3.T, root = new T.Group(), col = brdTeamCol(p);
  const fig = stgFigure(T, { col: teamColor(p.team === 'ref' ? 'Home' : p.team), team: p.team, kind: p.team === 'ref' ? 'ref' : 'player', keeper: p.keeper, num: p.num }, V3.lightNow);
  root.add(fig.root);
  const tok = new T.Mesh(new T.CircleGeometry(1.05, 40), new T.MeshBasicMaterial({ map: brdTokenTex(p.team === 'ref' ? 'R' : p.num, col), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  tok.rotation.x = -Math.PI / 2; tok.position.y = 0.06; tok.renderOrder = 5; root.add(tok);
  const shadow = new T.Mesh(new T.CircleGeometry(1.25, 32), new T.MeshBasicMaterial({ map: stgBlobTex(T), transparent: true, depthWrite: false, opacity: 0.9 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0.15, 0.03, 0.2); root.add(shadow);
  const ch = stgChip(T, p.team === 'ref' ? '' : p.num, p.team === 'ref' ? 'REF' : p.name, col, false);
  const chip = new T.Sprite(new T.SpriteMaterial({ map: ch.tex, depthTest: false, transparent: true })); chip.userData.aspect = ch.aspect; chip.renderOrder = 8; root.add(chip);
  BRD.group.add(root);
  return { root, fig, tok, shadow, chip, key: [p.team, p.num, p.name, p.keeper, V3.lightNow].join('|'), last: null };
}
function brdBall() {
  const T = V3.T, g = new T.Group();
  const b = new T.Mesh(new T.SphereGeometry(0.22, 24, 16), v3BallMat()); b.position.y = 0.22; b.castShadow = !V3.lightNow; g.add(b);
  const tok = new T.Mesh(new T.CircleGeometry(0.62, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  tok.rotation.x = -Math.PI / 2; tok.position.y = 0.07; tok.renderOrder = 6; g.add(tok);
  const rim = new T.Mesh(new T.RingGeometry(0.62, 0.74, 32), new T.MeshBasicMaterial({ color: '#111827', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.071; g.add(rim);
  const sh = new T.Mesh(new T.CircleGeometry(0.5, 24), new T.MeshBasicMaterial({ map: stgBlobTex(T), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  BRD.group.add(g);
  return { root: g, ball: b, tok, rim, shadow: sh };
}
function brdClearScene() {
  BRD.people.forEach(o => { BRD.group.remove(o.root); stgFigureDispose(o.fig); brdDisposeObj(o.tok); brdDisposeObj(o.shadow); o.chip.material.dispose(); if (o.halo) brdDisposeObj(o.halo); });
  BRD.people.clear();
  if (BRD.ball) { BRD.group.remove(BRD.ball.root); [BRD.ball.tok, BRD.ball.rim, BRD.ball.shadow].forEach(brdDisposeObj); BRD.ball = null; }
  BRD.items.forEach(o => { BRD.group.remove(o.g); brdDisposeObj(o.g); }); BRD.items.clear();
  BRD.dyn.forEach(o => { BRD.group.remove(o); brdDisposeObj(o); }); BRD.dyn.clear();
}
function brdBuildAll() {
  brdClearScene();
  BRD.b.people.forEach(p => BRD.people.set(p.id, brdPersonObj(p)));
  BRD.ball = brdBall();
  BRD.posKey = '';
}
// keep the meshes of the drawings in step with the board data (rebuilt when an item changed)
function brdSyncItems() {
  const live = new Set();
  BRD.b.steps.forEach(st => st.items.forEach(it => {
    live.add(it.id);
    const key = JSON.stringify(it) + V3.lightNow;
    let o = BRD.items.get(it.id);
    if (o && o.key === key) return;
    if (o) { BRD.group.remove(o.g); brdDisposeObj(o.g); }
    o = { g: brdItemObj(it), key, it }; o.g.userData.itemId = it.id;
    o.g.traverse(m => { if (m.material) m.userData.base = m.material.opacity; });
    BRD.group.add(o.g); BRD.items.set(it.id, o);
  }));
  BRD.items.forEach((o, id) => { if (!live.has(id)) { BRD.group.remove(o.g); brdDisposeObj(o.g); BRD.items.delete(id); } });
}
// lines through players, distances and highlights follow the players: built again when they moved
function brdDynamic(pos, list, al) {
  const T = V3.T, key = JSON.stringify(pos) + '|' + list.map(x => x.it.id + x.it.col + x.it.k + (x.it.ids || []).join(',') + Math.round(x.a * 20)).join(';') + V3.lightNow;
  if (key === BRD.dynKey) return; BRD.dynKey = key;
  BRD.dyn.forEach(o => { BRD.group.remove(o); brdDisposeObj(o); }); BRD.dyn.clear();
  list.forEach(({ it, a }) => {
    const g = new T.Group(), col = it.col || '#ffd23b';
    if (it.k === 'line' || it.k === 'link') {
      const P = (it.ids || []).map(id => pos[id]).filter(Boolean).map(p => brdW(p[0], p[1]));
      if (P.length < 2) return;
      const D = brdDense(P, 0.5);
      g.add(new T.Mesh(brdRibbonGeo(D, () => 1.2, () => 0.24 * a, 0.02), brdMat(col, { add: true, layer: 0 })));
      g.add(new T.Mesh(brdRibbonGeo(D, () => 0.32, () => 0.95 * a, 0.03), brdMat(col, { hot: 1.3, layer: 1 })));
      g.add(new T.Mesh(brdRibbonGeo(D, () => 0.1, () => 0.9 * a, 0.035), brdMat('#ffffff', { layer: 2 })));
      P.forEach(([x, z]) => { const r = new T.Mesh(new T.RingGeometry(1.0, 1.16, 40), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(1.4), transparent: true, opacity: a, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5 })); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.04, z); g.add(r); });
      if (it.k === 'link') {
        const A = pos[it.ids[0]], B = pos[it.ids[1]];
        if (A && B) { const d = Math.hypot(A[0] - B[0], A[1] - B[1]), ch = stgChip(T, '', (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m', col, false); const sp = new T.Sprite(new T.SpriteMaterial({ map: ch.tex, depthTest: false, transparent: true, opacity: a })); sp.userData.aspect = ch.aspect; sp.userData.chip = 1.0; const m = brdW((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); sp.position.set(m[0], 1.0, m[1]); sp.renderOrder = 9; g.add(sp); }
      }
    } else if (it.k === 'spot') {
      const p = pos[it.ids && it.ids[0]]; if (!p) return;
      const h = stgHalo(T, col, { beam: !brdIs2D(), tall: true, light: V3.lightNow }), [x, z] = brdW(p[0], p[1]); h.position.set(x, 0, z);
      h.userData.ring.material.opacity = a; h.userData.pool.material.opacity = 0.55 * a; if (h.userData.beam) h.userData.beam.material.opacity = a;
      if (brdIs2D()) h.scale.setScalar(1.6);
      g.add(h);
    }
    g.traverse(m => { m.userData.itemId = it.id; });
    BRD.group.add(g); BRD.dyn.set(it.id, g);
  });
}

/* ---------------------------------------------------------------- one picture */
function brdApply(tau, dt) {
  const T = V3.T, two = brdIs2D(), { w, pos } = brdPositions(tau);
  // people
  BRD.b.people.forEach(p => {
    let o = BRD.people.get(p.id);
    const key = [p.team, p.num, p.name, p.keeper, V3.lightNow].join('|');
    if (!o || o.key !== key) { if (o) { BRD.group.remove(o.root); stgFigureDispose(o.fig); } o = brdPersonObj(p); BRD.people.set(p.id, o); }
    const q = pos[p.id]; o.root.visible = !!q; if (!q) return;
    const [x, z] = brdW(q[0], q[1]);
    let vx = 0, vz = 0;
    if (o.last && dt > 0) { vx = (x - o.last[0]) / dt; vz = (z - o.last[1]) / dt; }
    o.last = [x, z]; o.root.position.set(x, 0, z);
    o.fig.root.visible = !two; o.tok.visible = two; o.shadow.visible = two; o.chip.visible = !two && !!(p.name || p.num || p.team === 'ref');
    if (two) { o.tok.scale.setScalar(1.9); o.shadow.scale.setScalar(1.9); }
    const sp = Math.min(9, Math.hypot(vx, vz));
    o.fig.speed += (sp - o.fig.speed) * (dt > 0 ? 1 - Math.exp(-dt * 8) : 1);
    if (sp > 0.5) stgFace(o.fig, Math.atan2(vx, vz), dt, 9);
    else if (pos.ball) { const [bx, bz] = brdW(pos.ball[0], pos.ball[1]); if (Math.hypot(bx - x, bz - z) > 1) stgFace(o.fig, Math.atan2(bx - x, bz - z), dt || 1, 3); }
    stgPose(o.fig, o.fig.speed, dt);
  });
  BRD.people.forEach((o, id) => { if (!brdPerson(id)) { BRD.group.remove(o.root); stgFigureDispose(o.fig); BRD.people.delete(id); } });
  // the ball (a little hop over a pass)
  const bp = pos.ball;
  BRD.ball.root.visible = !!bp;
  if (bp) {
    const [x, z] = brdW(bp[0], bp[1]); BRD.ball.root.position.set(x, 0, z);
    const lob = w.u < 1 && w.k ? Math.sin(Math.PI * clamp((w.u - 0.12) / 0.7, 0, 1)) : 0;
    BRD.ball.ball.position.y = 0.22 + lob * 1.6; BRD.ball.ball.rotation.x += dt * 8 * (w.u < 1 ? 1 : 0);
    BRD.ball.ball.visible = !two; BRD.ball.tok.visible = two; BRD.ball.rim.visible = two; if (two) { BRD.ball.tok.scale.setScalar(1.3); BRD.ball.rim.scale.setScalar(1.3); }
  }
  // drawings: those of the step shown, fading in (arrows draw themselves) and out as the next move starts
  brdSyncItems();
  const s = BRD.b.steps, dyn = [];
  const itemAlpha = it => {
    const s0 = it.s0 || 0, s1 = it.s1 != null ? it.s1 : s0;
    if (w.k < s0 || w.k > s1 + 1) return 0;
    if (w.k === s1 + 1) return w.u < 1 ? 1 - clamp(w.u * 2.2, 0, 1) : 0;    // leaving: fades during the next move
    if (w.k === s0 && w.u < 1) return 0;                                       // not there yet
    return 1;
  };
  const outK = BRD.morph && BRD.morph.dir === 'out' ? 1 - clamp(BRD.morph.t / (BRD.morph.fly * 0.6 || 0.3), 0, 1) : 1;
  BRD.items.forEach(o => {
    const it = o.it, a = itemAlpha(it) * outK, grow = o.g.userData.grow;
    o.g.visible = a > 0.01;
    if (!o.g.visible) return;
    // an arrow draws itself in the first half second of its step (unless the board stands still for editing)
    const s0 = it.s0 || 0, since = w.k === s0 ? w.since : 99, k = BRD.playing ? clamp(since / 0.55, 0, 1) : 1;
    o.g.traverse(m => {
      if (!m.material) return;
      m.material.opacity = (m.userData.base != null ? m.userData.base : 1) * a;
      if (grow && m.geometry && m.geometry.index && !(o.g.userData.head || []).includes(m)) m.geometry.setDrawRange(0, Math.ceil(m.geometry.index.count * brdEase(k) / 6) * 6);
    });
    if (grow) (o.g.userData.head || []).forEach(m => { m.visible = k > 0.92; });
    if (it === BRD.selItem()) o.g.traverse(m => { if (m.material) m.material.opacity = Math.min(1, m.material.opacity * (1.15 + 0.2 * Math.sin(performance.now() / 160))); });
  });
  s.forEach(st => st.items.forEach(it => { if (['line', 'link', 'spot'].includes(it.k)) { const a = itemAlpha(it) * outK; if (a > 0.01) dyn.push({ it, a }); } }));
  brdDynamic(pos, dyn, 1);
  BRD.lastPos = pos; BRD.lastW = w;
}
BRD.selItem = () => { if (!BRD.sel || !BRD.b) return null; for (const st of BRD.b.steps) for (const it of st.items) if (it.id === BRD.sel) return it; return null; };
// names and drawings keep a readable size at any distance
function brdScaleChips() {
  const cam = V3.camera, two = brdIs2D();
  const fit = (sp, base, y0) => { const d = cam.position.distanceTo(sp.getWorldPosition(BRD._v || (BRD._v = new V3.T.Vector3()))), s = Math.max(0.75, Math.min(5, d / 26)) * (two ? 1.4 : 1), h = 0.42 * s * (base || 1); sp.scale.set(h * (sp.userData.aspect || 1), h, 1); if (y0 != null) sp.position.y = y0 + h * 0.62; };
  BRD.people.forEach(o => { if (o.chip.visible) fit(o.chip, 1, 2.0); });
  BRD.items.forEach(o => o.g.traverse(m => { if (m.isSprite) fit(m, m.userData.chip || 1); }));
  BRD.dyn.forEach(g => g.traverse(m => { if (m.isSprite) fit(m, m.userData.chip || 1); }));
}

/* ---------------------------------------------------------------- the loop */
function brdLoop(now) {
  if (!BRD.on) { BRD.raf = 0; return; }
  BRD.raf = requestAnimationFrame(brdLoop);
  if (BRD.exporting) return;
  const dt = Math.min(0.2, (now - BRD.last) / 1000); BRD.last = now;
  brdTick(dt);
  brdRender();
  brdHud();
}
// g = 0: the board fills the video picture; 1: the whole stage (the window while editing)
function brdMorphRect(g) {
  const st = $('#brdStage'), box = $('#board'), P = BRD.pic, W = BRD.sw, H = BRD.sh;
  if (!P || !W || g >= 1 || (P.w === W && P.h === H && !P.x && !P.y)) { BRD.vr = null; st.style.clipPath = ''; box.style.background = ''; return; }
  const R = BRD.vr = { x: P.x * (1 - g), y: P.y * (1 - g), w: P.w + (W - P.w) * g, h: P.h + (H - P.h) * g };
  st.style.clipPath = `inset(${R.y.toFixed(1)}px ${(W - R.x - R.w).toFixed(1)}px ${(H - R.y - R.h).toFixed(1)}px ${R.x.toFixed(1)}px round ${(8 * (1 - g)).toFixed(1)}px)`;
  box.style.background = `rgba(3,6,11,${(0.94 * g).toFixed(3)})`;
}
function brdTick(dt) {
  const m = BRD.morph;
  if (m) {
    m.t += dt;
    const st = $('#brdStage');
    if (m.dir === 'in') {
      // fade in on the TV camera (the board lies exactly on the picture), then fly up to the board view while the
      // picture grows to the whole window
      st.style.opacity = String(clamp(m.t / m.fade, 0, 1));
      const k = clamp((m.t - m.fade * (m.exact ? 1 : 0)) / m.fly, 0, 1);
      BRD.cam = brdFlight(m.a, m.b, k); brdMorphRect(brdEase(clamp(k * 1.2, 0, 1)));
      if (m.t >= m.fade + m.fly + (m.exact ? m.fade : 0)) { BRD.morph = null; brdMorphRect(1); st.style.opacity = '1'; brdUi(); if (BRD.present) brdPlay(true); }
    } else {
      // the way back: the window shrinks into the picture while the camera flies into the TV camera, then the video
      const k = clamp(m.t / m.fly, 0, 1);
      BRD.cam = brdFlight(m.a, m.b, k); brdMorphRect(1 - brdEase(clamp(k * 1.2, 0, 1)));
      st.style.opacity = String(1 - clamp((m.t - m.fly) / m.fade, 0, 1));
      if (m.t >= m.fly + m.fade) { brdFinish(); return; }
    }
  } else if (BRD.camFly) {
    const f = BRD.camFly; f.t += dt; BRD.cam = brdFlight(f.a, f.b, clamp(f.t / f.dur, 0, 1)); if (f.t >= f.dur) BRD.camFly = null;
  } else if (BRD.orbit) BRD.cam = brdOrbitState();
  else BRD.cam = BRD.cam ? brdLerpCam(BRD.cam, brdPreset(brdView()), 1 - Math.exp(-dt * 3)) : brdPreset(brdView());
  if (BRD.playing) {
    BRD.tau += dt * BRD.speed;
    const tot = brdTotal();
    if (BRD.tau >= tot) {
      if (BRD.present) { BRD.playing = false; BRD.tau = tot; setTimeout(() => brdClose(), 700); }
      else if (BRD.loop) BRD.tau = 0;
      else { BRD.tau = tot; BRD.playing = false; }
      brdUi();
    }
    const w = brdWhen(BRD.tau); if (w.k !== BRD.step) { BRD.step = w.k; brdStepsUi(); }
  } else if (!BRD.morph || BRD.morph.dir !== 'out') BRD.tau = brdStartOf(BRD.step);
  if (BRD.morph && BRD.morph.dir === 'out') BRD.tau = 0;
  brdApply(BRD.tau, dt);
  brdApplyCam(BRD.cam);
}
function brdRender() {
  const two = brdIs2D(); V3.world.children.forEach(g => { if (g.userData.venue) g.visible = !two; if (g.userData.lines) g.visible = (g.userData.lines === 'wide') === two; });
  brdScaleChips(); stgCull(V3.world, V3.camera);
  if (V3.composer && !V3.lightNow) V3.composer.render(); else V3.gl.render(V3.scene, V3.camera);
}

/* ---------------------------------------------------------------- the 2D layer: what is being drawn, handles, hints */
function brdToScreen(X, Y, y = 0) {
  const T = V3.T, c = $('#brdHud'), [x, z] = brdW(X, Y), p = new T.Vector3(x, y, z).project(V3.camera);
  if (p.z > 1) return null;
  return [(p.x + 1) / 2 * c.width, (1 - p.y) / 2 * c.height];
}
function brdHud() {
  const c = $('#brdHud'), x = c.getContext('2d'), W = c.width, H = c.height, fs = Math.max(11, Math.round(H / 40)), dpr = W / (c.clientWidth || W);
  x.clearRect(0, 0, W, H);
  if (BRD.morph) return;
  x.save();
  // the step / time in the corner
  const st = BRD.b.steps, w = BRD.lastW || { k: 0, u: 1 };
  const label = `STEP ${w.k + 1} / ${st.length}`, sub = BRD.b.name || 'Tactic board';
  x.font = `700 ${Math.round(fs * 1.25)}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; const tw = x.measureText(label).width;
  x.font = `500 ${Math.round(fs * 0.9)}px "TQ Barlow", "Segoe UI", sans-serif`; const sw = x.measureText(sub).width;
  const bw = Math.max(tw, sw) + fs * 2.2, bh = fs * 3.3, X0 = BRD.present || BRD.exporting ? fs * 0.9 : W - bw - fs * 0.9, Y0 = BRD.present || BRD.exporting ? fs * 0.9 : Math.max(fs * 0.9, (BRD.hudTop || 58) * dpr);
  const g = x.createLinearGradient(0, Y0, 0, Y0 + bh); g.addColorStop(0, 'rgba(22,30,44,0.9)'); g.addColorStop(1, 'rgba(8,11,17,0.92)');
  x.fillStyle = g; x.fillRect(X0, Y0, bw, bh); x.fillStyle = '#3ef0ff'; x.fillRect(X0, Y0, fs * 0.35, bh);
  x.fillStyle = 'rgba(62,240,255,0.85)'; x.fillRect(X0, Y0 + bh - 3 * dpr, bw * ((w.k + (w.u < 1 ? w.u : 1)) / Math.max(1, st.length)), 3 * dpr);
  x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.font = `700 ${Math.round(fs * 1.25)}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; x.fillText(label, X0 + fs * 1.1, Y0 + bh * 0.36);
  x.fillStyle = '#a9b6c8'; x.font = `500 ${Math.round(fs * 0.9)}px "TQ Barlow", "Segoe UI", sans-serif`; x.fillText(sub, X0 + fs * 1.1, Y0 + bh * 0.72);
  if (BRD.present) { x.restore(); return; }
  // what is being drawn right now
  const p = BRD.pend, col = BRD.col;
  x.lineWidth = 2.5 * dpr; x.strokeStyle = col; x.fillStyle = col; x.setLineDash([8 * dpr, 6 * dpr]);
  if (p && p.pts && p.pts.length) {
    const S = p.pts.map(q => brdToScreen(q[0], q[1])).filter(Boolean);
    if (S.length) { x.beginPath(); S.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (p.cursor) { const c2 = brdToScreen(p.cursor[0], p.cursor[1]); if (c2) x.lineTo(c2[0], c2[1]); } x.stroke(); S.forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 4 * dpr, 0, Math.PI * 2); x.fill(); }); }
  }
  if (p && p.ids) {
    const S = p.ids.map(id => BRD.lastPos[id]).filter(Boolean).map(q => brdToScreen(q[0], q[1])).filter(Boolean);
    x.beginPath(); S.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (p.cursor && S.length) { const c2 = brdToScreen(p.cursor[0], p.cursor[1]); if (c2) x.lineTo(c2[0], c2[1]); } x.stroke();
    S.forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 10 * dpr, 0, Math.PI * 2); x.stroke(); });
  }
  x.setLineDash([]);
  // handles of the selected drawing
  const it = BRD.selItem();
  if (it && BRD.tool === 'move') brdHandles(it).forEach(([hx, hy]) => { const s = brdToScreen(hx, hy); if (!s) return; x.beginPath(); x.arc(s[0], s[1], 6 * dpr, 0, Math.PI * 2); x.fillStyle = '#ffffff'; x.fill(); x.lineWidth = 2 * dpr; x.strokeStyle = 'rgba(0,0,0,.8)'; x.stroke(); });
  // hovered person
  if (BRD.hover && BRD.hover.id && BRD.lastPos[BRD.hover.id]) { const q = BRD.lastPos[BRD.hover.id], s = brdToScreen(q[0], q[1]); if (s) { x.beginPath(); x.arc(s[0], s[1], 14 * dpr, 0, Math.PI * 2); x.lineWidth = 2 * dpr; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke(); } }
  x.restore();
}
function brdHandles(it) {
  if (it.k === 'arrow') { const a = it.pts[0], b = it.pts[it.pts.length - 1], c = it.ctrl || [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [a, b, c]; }
  if (it.k === 'zone' && it.shape === 'rect') { const [[x0, y0], [x1, y1]] = it.pts; return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
  if (it.k === 'zone' && it.shape === 'circle') return [it.pts[0], [it.pts[0][0] + (it.r || 5), it.pts[0][1]]];
  if (it.k === 'zone') return it.pts;
  if (it.k === 'text') return [it.pt];
  return [];
}

/* ---------------------------------------------------------------- mouse */
function brdGround(e) {
  const T = V3.T, cv = V3.gl.domElement, r = cv.getBoundingClientRect();
  const v = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  const rc = new T.Raycaster(); rc.setFromCamera(v, V3.camera);
  const p = new T.Vector3(); if (!rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p)) return null;
  const { L, W } = pitchDims(); return [Math.round((p.x + L / 2) * 100) / 100, Math.round((p.z + W / 2) * 100) / 100];
}
// the person (or the ball) at a pitch point – a little more room for clicks on far-away players
function brdHitPerson(g, withBall = true) {
  const pos = BRD.lastPos || {}, d = (a) => Math.hypot(a[0] - g[0], a[1] - g[1]);
  const tol = brdIs2D() ? 1.5 : 1.6 * Math.max(1, V3.camera.position.length() / 70);
  let best = null;
  BRD.b.people.forEach(p => { const q = pos[p.id]; if (q && d(q) < tol && (!best || d(q) < best.d)) best = { id: p.id, d: d(q) }; });
  if (withBall && pos.ball && d(pos.ball) < tol * 0.9 && (!best || d(pos.ball) < best.d)) best = { id: 'ball', d: d(pos.ball) };
  return best;
}
function brdHitItem(g) {
  const st = BRD.lastW ? BRD.lastW.k : BRD.step, segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); };
  const inPoly = (P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > g[1]) !== (P[j][1] > g[1]) && g[0] < (P[j][0] - P[i][0]) * (g[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const items = []; BRD.b.steps.forEach(s => s.items.forEach(it => { const s0 = it.s0 || 0, s1 = it.s1 != null ? it.s1 : s0; if (st >= s0 && st <= s1) items.push(it); }));
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.k === 'arrow') { const P = brdArrowPts(it, 16); for (let k = 1; k < P.length; k++) if (segD(g, P[k - 1], P[k]) < 1.2) return it; }
    if (it.k === 'text' && Math.hypot(it.pt[0] - g[0], it.pt[1] - g[1]) < 2) return it;
    if (it.k === 'zone') {
      if (it.shape === 'circle') { if (Math.hypot(it.pts[0][0] - g[0], it.pts[0][1] - g[1]) < (it.r || 5)) return it; }
      else if (it.shape === 'rect') { const [[x0, y0], [x1, y1]] = it.pts; if (g[0] >= Math.min(x0, x1) && g[0] <= Math.max(x0, x1) && g[1] >= Math.min(y0, y1) && g[1] <= Math.max(y0, y1)) return it; }
      else if (inPoly(it.pts)) return it;
    }
    if ((it.k === 'line' || it.k === 'link') && BRD.lastPos) { const P = (it.ids || []).map(id => BRD.lastPos[id]).filter(Boolean); for (let k = 1; k < P.length; k++) if (segD(g, P[k - 1], P[k]) < 1.2) return it; }
    if (it.k === 'spot' && BRD.lastPos) { const q = BRD.lastPos[it.ids[0]]; if (q && Math.hypot(q[0] - g[0], q[1] - g[1]) < 1.4) return it; }
  }
  return null;
}
function brdAddItem(it) {
  brdCheckpoint();
  Object.assign(it, { id: brdUid(), s0: BRD.step, s1: BRD.step, col: it.col || BRD.col });
  brdCurStep().items.push(it); BRD.sel = it.id; brdSave(); brdUi();
  return it;
}
function brdDeleteItem(id) {
  brdCheckpoint(); BRD.b.steps.forEach(s => { s.items = s.items.filter(it => it.id !== id); }); if (BRD.sel === id) BRD.sel = null; brdSave(); brdUi();
}
function brdFinishPend() {
  const p = BRD.pend; if (!p) return;
  if (p.tool === 'poly' && p.pts.length >= 3) brdAddItem({ k: 'zone', shape: 'poly', pts: p.pts.slice() });
  else if (p.tool === 'line' && p.ids.length >= 2) brdAddItem({ k: 'line', ids: p.ids.slice() });
  BRD.pend = null; brdUi();
}
function brdPointer(type, e) {
  if (!BRD.on || BRD.morph || BRD.exporting) return;
  const T = V3.T;
  // right button (or Alt): turn the camera; wheel: closer / further
  if (type === 'down' && (e.button === 2 || e.altKey)) {
    if (!BRD.orbit) { const c = V3.camera, fwd = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion), tgt = new T.Vector3(); new T.Ray(c.position, fwd).intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), tgt) || tgt.set(0, 0, 0); const d = c.position.clone().sub(tgt), r = d.length(); BRD.orbit = { tgt, r, phi: Math.asin(clamp(d.y / r, -1, 1)), theta: Math.atan2(d.x, d.z), fov: c.fov }; }
    BRD.drag = { orbit: true, x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 1 }; return;
  }
  if (BRD.drag && BRD.drag.orbit) {
    if (type === 'move') { const o = BRD.orbit, dx = e.clientX - BRD.drag.x, dy = e.clientY - BRD.drag.y; BRD.drag.x = e.clientX; BRD.drag.y = e.clientY; if (BRD.drag.pan) { const s = o.r * 0.0016; o.tgt.x -= (dx * Math.cos(o.theta) + dy * Math.sin(o.theta)) * s; o.tgt.z -= (-dx * Math.sin(o.theta) + dy * Math.cos(o.theta)) * s; } else { o.theta -= dx * 0.006; o.phi = clamp(o.phi + dy * 0.005, 0.08, 1.55); } }
    if (type === 'up') BRD.drag = null;
    return;
  }
  const g = brdGround(e); if (!g) return;
  const tool = BRD.tool, step = brdCurStep();
  if (type === 'move') {
    if (BRD.pend) BRD.pend.cursor = g;
    BRD.hover = !BRD.drag ? brdHitPerson(g) : BRD.hover;
    const cv = V3.gl.domElement; cv.style.cursor = BRD.drag ? 'grabbing' : tool === 'move' ? (BRD.hover ? 'grab' : 'default') : 'crosshair';
  }
  if (BRD.playing && type === 'down') { BRD.playing = false; brdUi(); }
  // dragging something
  if (BRD.drag) {
    const d = BRD.drag;
    if (type === 'move') {
      if (d.person) { step.pos[d.person] = [g[0], g[1]]; }
      else if (d.item && d.handle != null) {
        const it = d.item;
        if (it.k === 'arrow') { if (d.handle === 0) it.pts[0] = g; else if (d.handle === 1) it.pts[it.pts.length - 1] = g; else it.ctrl = g; }
        else if (it.k === 'zone' && it.shape === 'rect') { const P = brdHandles(it); P[d.handle] = g; const o = P[(d.handle + 2) % 4]; it.pts = [[o[0], o[1]], [g[0], g[1]]]; }
        else if (it.k === 'zone' && it.shape === 'circle') { if (d.handle === 0) it.pts[0] = g; else it.r = Math.max(0.8, Math.hypot(g[0] - it.pts[0][0], g[1] - it.pts[0][1])); }
        else if (it.k === 'zone') it.pts[d.handle] = g;
        else if (it.k === 'text') it.pt = g;
      } else if (d.item) {
        const dx = g[0] - d.g[0], dy = g[1] - d.g[1]; d.g = g; const it = d.item;
        const mv = p => [p[0] + dx, p[1] + dy];
        if (it.pts) it.pts = it.pts.map(mv); if (it.ctrl) it.ctrl = mv(it.ctrl); if (it.pt) it.pt = mv(it.pt);
      } else if (d.draw) { d.draw.cursor = g; }
      return;
    }
    if (type === 'up') {
      if (d.draw) {
        const a = d.draw.from, b = g, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (['pass', 'run', 'dribble'].includes(d.draw.tool) && len > 1) brdAddItem({ k: 'arrow', style: d.draw.tool, pts: [a, b], ctrl: null, who: d.draw.who || null });
        else if (d.draw.tool === 'zone' && Math.abs(b[0] - a[0]) > 1 && Math.abs(b[1] - a[1]) > 1) brdAddItem({ k: 'zone', shape: 'rect', pts: [a, b] });
        else if (d.draw.tool === 'circle' && len > 0.8) brdAddItem({ k: 'zone', shape: 'circle', pts: [a], r: Math.round(len * 10) / 10 });
        BRD.pend = null;
      } else if (d.changed !== false) brdSave();
      BRD.drag = null; brdUi(); return;
    }
  }
  if (type !== 'down' || e.button !== 0) return;
  const hit = brdHitPerson(g);
  switch (tool) {
    case 'move': {
      const it = BRD.selItem(), hs = it ? brdHandles(it) : [], hi = hs.findIndex(h => Math.hypot(h[0] - g[0], h[1] - g[1]) < 1.3);
      if (it && hi >= 0) { brdCheckpoint(); BRD.drag = { item: it, handle: hi }; return; }
      if (hit) { brdCheckpoint(); BRD.drag = { person: hit.id }; BRD.sel = null; return; }
      const hitIt = brdHitItem(g);
      if (hitIt) { BRD.sel = hitIt.id; brdCheckpoint(); BRD.drag = { item: hitIt, g }; brdUi(); return; }
      BRD.sel = null; brdUi(); return;
    }
    case 'pass': case 'run': case 'dribble': {
      // a pass starts at the ball, a run at the player who is clicked
      const pos = BRD.lastPos || {};
      let from = g, who = null;
      if (tool === 'pass' && pos.ball && Math.hypot(pos.ball[0] - g[0], pos.ball[1] - g[1]) < 2.5) { from = pos.ball.slice(); who = 'ball'; }
      else if (hit && hit.id !== 'ball') { from = pos[hit.id].slice(); who = hit.id; }
      BRD.pend = { tool, pts: [from], cursor: g }; BRD.drag = { draw: { tool, from, who, cursor: g } }; return;
    }
    case 'zone': case 'circle': BRD.pend = { tool, pts: [g], cursor: g }; BRD.drag = { draw: { tool, from: g, cursor: g } }; return;
    case 'poly': {
      const p = BRD.pend && BRD.pend.tool === 'poly' ? BRD.pend : (BRD.pend = { tool: 'poly', pts: [] });
      if (p.pts.length >= 3 && Math.hypot(p.pts[0][0] - g[0], p.pts[0][1] - g[1]) < 1.5) { brdFinishPend(); return; }
      p.pts.push(g); brdUi(); return;
    }
    case 'line': {
      if (!hit || hit.id === 'ball') return;
      const p = BRD.pend && BRD.pend.tool === 'line' ? BRD.pend : (BRD.pend = { tool: 'line', ids: [] });
      if (!p.ids.includes(hit.id)) p.ids.push(hit.id); brdUi(); return;
    }
    case 'link': {
      if (!hit || hit.id === 'ball') return;
      const p = BRD.pend && BRD.pend.tool === 'link' ? BRD.pend : (BRD.pend = { tool: 'link', ids: [] });
      if (!p.ids.includes(hit.id)) p.ids.push(hit.id);
      if (p.ids.length === 2) { brdAddItem({ k: 'link', ids: p.ids.slice() }); BRD.pend = null; }
      brdUi(); return;
    }
    case 'spot': {
      if (!hit || hit.id === 'ball') return;
      const ex = step.items.find(it => it.k === 'spot' && it.ids[0] === hit.id);
      if (ex) brdDeleteItem(ex.id); else brdAddItem({ k: 'spot', ids: [hit.id] });
      return;
    }
    case 'text': {
      (async () => { const v = await Dlg.ask('Text on the board', 'Text (e.g. “Press here”, “2 v 1”):', ''); if (v && v.trim()) brdAddItem({ k: 'text', pt: g, text: v.trim().slice(0, 40) }); })();
      return;
    }
    case 'add': {
      brdCheckpoint();
      const team = BRD.addTeam, id = brdUid(), used = new Set(BRD.b.people.filter(p => p.team === team).map(p => p.num));
      let n = 2; while (used.has(String(n))) n++;
      BRD.b.people.push({ id, team, num: team === 'ref' ? '' : String(n), name: '', keeper: false, tk: null });
      BRD.b.steps.forEach((s, i) => { if (i >= BRD.step || !s.pos[id]) s.pos[id] = g.slice(); });
      brdSave(); brdUi(); return;
    }
    case 'erase': {
      const it = brdHitItem(g);
      if (hit && (!it || hit.d < 0.8)) {
        brdCheckpoint();
        if (hit.id === 'ball') BRD.b.steps.forEach(s => { delete s.pos.ball; });
        else { BRD.b.people = BRD.b.people.filter(p => p.id !== hit.id); BRD.b.steps.forEach(s => { delete s.pos[hit.id]; s.items = s.items.filter(x => !(x.ids || []).includes(hit.id) || (x.k === 'line' && (x.ids = x.ids.filter(i => i !== hit.id)).length >= 2)); }); }
        brdSave(); brdUi(); return;
      }
      if (it) brdDeleteItem(it.id);
      return;
    }
  }
}

/* ---------------------------------------------------------------- steps */
// a new step after the current one: everyone where he was, and whoever has an arrow goes to its end
function brdAddStep() {
  brdCheckpoint();
  const cur = brdCurStep(), pos = brdClone(cur.pos), moved = [];
  const near = (a, b, r = 1.6) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < r;
  cur.items.filter(it => it.k === 'arrow').forEach(it => {
    const end = it.pts[it.pts.length - 1], start = it.pts[0];
    if (it.style === 'pass') { if (it.who === 'ball' || near(cur.pos.ball, start, 2.5)) { pos.ball = end.slice(); moved.push('ball'); } return; }
    const who = it.who && it.who !== 'ball' ? it.who : (BRD.b.people.find(p => near(cur.pos[p.id], start)) || {}).id;
    if (who) { pos[who] = end.slice(); moved.push(who); if (it.style === 'dribble' && near(cur.pos.ball, start, 2.5)) pos.ball = [end[0] + 0.8, end[1]]; }
  });
  const st = { pos, dur: Math.max(1.0, Math.min(3.2, 0.9 + moved.length * 0.15 + (moved.includes('ball') ? 0.3 : 0))), hold: 1.2, items: [] };
  BRD.b.steps.splice(BRD.step + 1, 0, st);
  // drawings kept on later steps shift with them
  BRD.b.steps.forEach(s => s.items.forEach(it => { if ((it.s0 || 0) > BRD.step) it.s0++; if (it.s1 != null && it.s1 > BRD.step && it.s1 < 90) it.s1++; }));
  BRD.step++; BRD.sel = null; brdSave(); brdUi();
  toast(moved.length ? `Step ${BRD.step + 1}: ${moved.length} moved along the arrows – drag anyone to change where he goes, then draw what happens next` : `Step ${BRD.step + 1}: drag the players to where they go next`, 'info', 4200);
}
function brdDelStep() {
  if (BRD.b.steps.length < 2) { toast('The board needs at least one step', 'info'); return; }
  brdCheckpoint();
  const k = BRD.step; BRD.b.steps.splice(k, 1);
  BRD.b.steps.forEach(s => s.items.forEach(it => { if ((it.s0 || 0) > k) it.s0--; if (it.s1 != null && it.s1 >= k && it.s1 < 90) it.s1 = Math.max(it.s0 || 0, it.s1 - 1); }));
  if (k > 0) BRD.b.steps[0].dur = BRD.b.steps[0].dur || 1.4;
  BRD.step = Math.max(0, k - 1); brdSave(); brdUi();
}
function brdPlay(fromStart) {
  if (!BRD.b) return;
  if (BRD.playing && !fromStart) { BRD.playing = false; brdUi(); return; }
  if (fromStart || BRD.tau >= brdTotal() - 0.01) BRD.tau = 0; else BRD.tau = brdStartOf(BRD.step);
  BRD.playing = true; BRD.sel = null; BRD.pend = null; brdUi();
}

/* ---------------------------------------------------------------- formation */
async function brdFormationDialog() {
  const forms = Object.keys(BRD_FORMS);
  const html = `<p class="muted">Puts a team into a formation in this step (the squad's starters when the match sheet has them). The other team stays.</p>
    <div class="grid2"><label class="blk">Team <select id="bfTeam"><option value="Home">${esc(teamName('Home'))}</option><option value="Away">${esc(teamName('Away'))}</option><option value="both">both teams</option></select></label>
    <label class="blk">Formation <select id="bfForm">${forms.map(f => `<option>${f}</option>`).join('')}</select></label></div>`;
  let ch = null;
  const r = await Dlg.open('📋 Formation', html, [{ label: 'Cancel' }, { label: 'Put them there', primary: true, value: 'ok', onClick: () => { ch = { team: $('#bfTeam').value, form: $('#bfForm').value }; } }]);
  if (r !== 'ok' || !ch) return;
  brdCheckpoint();
  const teams = ch.team === 'both' ? ['Home', 'Away'] : [ch.team];
  teams.forEach(team => {
    const people = [], pos = {}; brdFormation(team, ch.form, people, pos);
    const old = BRD.b.people.filter(p => p.team === team);
    // the people already on the board keep their identity (by keeper first, then in order)
    const oldK = old.filter(p => p.keeper).concat(old.filter(p => !p.keeper));
    people.forEach((np, i) => {
      const o = oldK[i];
      if (o) { brdCurStep().pos[o.id] = pos[np.id]; if (!o.num) o.num = np.num; }
      else { BRD.b.people.push(np); BRD.b.steps.forEach((s, j) => { if (j >= BRD.step) s.pos[np.id] = pos[np.id].slice(); }); }
    });
  });
  brdSave(); brdBuildAll(); brdUi();
}

/* ---------------------------------------------------------------- MP4 of the board */
async function brdExport() {
  if (!api.v3dBegin) { toast('Saving the video works in the installed desktop app', 'bad'); return; }
  if (BRD.exporting || V3.exporting || (typeof Ann !== 'undefined' && Ann.exporting) || (typeof PL !== 'undefined' && PL.job)) { toast('Another video is being saved – wait until it is finished', 'bad', 3000); return; }
  const html = `<div class="grid2"><label class="blk">Video size <select id="bxRes"><option value="1280x720">1280 × 720</option><option value="1920x1080" selected>1920 × 1080</option></select></label>
    <label class="blk">Frames a second <select id="bxFps"><option value="25">25</option><option value="30" selected>30</option></select></label>
    <label class="blk">Speed <select id="bxSpeed"><option value="0.75">slower</option><option value="1" selected>as on the board</option><option value="1.5">faster</option></select></label></div>`;
  let o = null;
  const r = await Dlg.open('🎬 Save the board as a video', html, [{ label: 'Cancel' }, { label: 'Save MP4', primary: true, value: 'ok', onClick: () => { const [w, h] = $('#bxRes').value.split('x').map(Number); o = { w, h, fps: Number($('#bxFps').value), speed: Number($('#bxSpeed').value) }; } }]);
  if (r !== 'ok' || !o) return;
  const base = `${(project.info && project.info.name) || 'match'} ${BRD.b.name || 'board'}.mp4`.replace(/[\\/:*?"<>|]/g, '');
  const b = await api.v3dBegin({ defaultName: project.dir ? project.dir + '/clips/' + base : base, fps: o.fps, w: o.w, h: o.h });
  if (!b || !b.ok) { if (b && b.error) toast('Could not start the video: ' + b.error, 'bad', 5000); return; }
  const job = BRD.exporting = { cancel: false };
  BRD.playing = false; BRD.sel = null; BRD.pend = null;
  const gl = V3.gl, n = Math.ceil((brdTotal() + 0.8) / o.speed * o.fps), c2 = document.createElement('canvas'); c2.width = o.w; c2.height = o.h;
  const ov = $('#brdExp'); ov.classList.remove('hidden'); $('#brdExpCancel').onclick = () => { job.cancel = true; };
  let res = null;
  try {
    gl.setPixelRatio(1); gl.setSize(o.w, o.h, false); V3.camera.aspect = o.w / o.h; V3.camera.updateProjectionMatrix(); v3ComposerSize();
    BRD.sw = o.w; BRD.sh = o.h; BRD.asp = o.w / o.h; BRD.vr = null;
    const hud = $('#brdHud'), hw = hud.width, hh = hud.height; hud.width = o.w; hud.height = o.h;
    BRD.cam = brdPreset(brdView()); if (BRD.orbit) BRD.cam = brdOrbitState();
    BRD.playing = true; BRD.tau = 0; BRD.people.forEach(p => { p.last = null; });
    for (let k = 0; k <= n && !job.cancel; k++) {
      const dt = 1 / o.fps; BRD.tau = Math.min(brdTotal(), k * o.speed / o.fps);
      const w = brdWhen(BRD.tau); BRD.step = w.k;
      brdApply(BRD.tau, k ? dt * o.speed : 0); brdApplyCam(BRD.cam); brdRender(); brdHud();
      const x = c2.getContext('2d'); x.drawImage(gl.domElement, 0, 0, o.w, o.h); x.drawImage(hud, 0, 0, o.w, o.h);
      const blob = await new Promise(rs => c2.toBlob(rs, 'image/jpeg', 0.92));
      if (!(await api.v3dFrame(new Uint8Array(await blob.arrayBuffer())))) { job.cancel = true; break; }
      if (k % 5 === 0) $('#brdExpTxt').textContent = `Saving the board as a video … ${Math.round(k / n * 100)}%`;
    }
    hud.width = hw; hud.height = hh;
    res = await api.v3dEnd({ cancel: job.cancel });
  } catch (e) { try { await api.v3dEnd({ cancel: true }); } catch (e2) { /* */ } res = { ok: false, error: String(e && e.message || e) }; }
  BRD.exporting = null; BRD.playing = false; BRD.step = 0; ov.classList.add('hidden'); brdLayout(); brdUi();
  if (res && res.ok) toast('🎬 Board saved as a video: ' + res.file.split(/[\\/]/).pop(), 'ok', 4500);
  else if (res && res.cancelled) toast('Board video cancelled', 'bad'); else toast('Board video failed: ' + (res && res.error || 'unknown error'), 'bad', 6000);
}

/* ---------------------------------------------------------------- the bars */
function brdUi() {
  if (!BRD.b) return;
  const box = $('#board');
  box.classList.toggle('morph', !!BRD.morph);
  $('#brdName').value = BRD.b.name || '';
  $$('#brdTools [data-btool]').forEach(x => x.classList.toggle('on', x.dataset.btool === BRD.tool));
  $$('#brdCols [data-bcol]').forEach(x => x.classList.toggle('on', x.dataset.bcol === BRD.col));
  $$('#brdViews [data-bview]').forEach(x => x.classList.toggle('on', x.dataset.bview === brdView()));
  $$('#brdTeam [data-bteam]').forEach(x => x.classList.toggle('on', x.dataset.bteam === BRD.addTeam));
  $('#brdTeam').classList.toggle('hidden', BRD.tool !== 'add');
  $('#brdPlay').textContent = BRD.playing ? '⏸' : '▶';
  $('#brdLoop').classList.toggle('on', !!BRD.loop);
  $('#brdStop').checked = BRD.b.stop !== false;
  const hint = BRD.pend && BRD.pend.tool === 'poly' ? `${BRD.pend.pts.length} corners – Enter or click the first corner to finish, Esc to cancel`
    : BRD.pend && BRD.pend.tool === 'line' ? `${BRD.pend.ids.length} players – click more, Enter to finish`
      : BRD.pend && BRD.pend.tool === 'link' ? 'Now click the second player'
        : (BRD_TOOLS.find(t => t[0] === BRD.tool) || [])[3] || '';
  $('#brdHint').textContent = hint;
  const it = BRD.selItem();
  const sb = $('#brdSel'); sb.classList.toggle('hidden', !it);
  if (it) {
    const name = it.k === 'arrow' ? { pass: 'Pass', run: 'Run', dribble: 'Dribble' }[it.style] : it.k === 'zone' ? 'Zone' : it.k === 'line' ? 'Line' : it.k === 'link' ? 'Distance' : it.k === 'spot' ? 'Highlight' : 'Text';
    const keep = it.s1 != null && it.s1 > (it.s0 || 0);
    sb.innerHTML = `<b>${name}</b><span class="muted">step ${(it.s0 || 0) + 1}${keep ? (it.s1 >= 90 ? ' – end' : ' – ' + (it.s1 + 1)) : ''}</span>
      <label class="small" title="Keep it on the following steps"><input type="checkbox" id="brdKeep" ${keep ? 'checked' : ''}> keep on next steps</label>
      ${it.k === 'zone' || it.k === 'text' ? '<button class="small" id="brdSelText">✎ text</button>' : ''}
      <button class="small danger" id="brdSelDel" title="Delete (Delete key)">🗑</button>`;
    sb.querySelector('#brdKeep').onchange = e => { brdCheckpoint(); it.s1 = e.target.checked ? 99 : (it.s0 || 0); brdSave(); brdUi(); };
    sb.querySelector('#brdSelDel').onclick = () => brdDeleteItem(it.id);
    const tb = sb.querySelector('#brdSelText'); if (tb) tb.onclick = async () => { const v = await Dlg.ask('Text', 'Text:', it.text || ''); if (v == null) return; brdCheckpoint(); it.text = v.trim().slice(0, 40); brdSave(); brdUi(); };
  }
  brdStepsUi();
}
function brdStepsUi() {
  if (!BRD.b) return;
  const s = BRD.b.steps, el = $('#brdSteps');
  el.innerHTML = s.map((st, i) => `<button class="bstep ${i === BRD.step ? 'on' : ''}" data-bstep="${i}" title="Step ${i + 1}${st.items.length ? ' – ' + st.items.length + ' drawings' : ''}">${i + 1}</button>`).join('') + '<button class="bstep add" id="brdAddStep" title="New step: the players with an arrow move along it (then drag anyone)">＋ Step</button>';
  el.querySelectorAll('[data-bstep]').forEach(b => b.onclick = () => { BRD.playing = false; BRD.step = Number(b.dataset.bstep); BRD.sel = null; BRD.pend = null; brdUi(); });
  el.querySelector('#brdAddStep').onclick = brdAddStep;
  const st = s[BRD.step];
  $('#brdDur').value = st.dur; $('#brdDur').disabled = BRD.step === 0; $('#brdHold').value = st.hold;
  $('#brdDelStep').disabled = s.length < 2;
}
(function brdWire() {
  const tools = $('#brdTools');
  tools.innerHTML = BRD_TOOLS.map(([k, ic, nm, tip]) => `<button data-btool="${k}" title="${esc(tip)}"><span>${ic}</span><i>${nm}</i></button>`).join('');
  tools.querySelectorAll('[data-btool]').forEach(b => b.onclick = () => { BRD.tool = b.dataset.btool; BRD.pend = null; if (BRD.tool !== 'move') BRD.sel = null; brdUi(); });
  $('#brdCols').innerHTML = BRD_COLS.map(c => `<button class="sw" data-bcol="${c}" style="background:${c}"></button>`).join('');
  $$('#brdCols [data-bcol]').forEach(b => b.onclick = () => { BRD.col = b.dataset.bcol; const it = BRD.selItem(); if (it) { brdCheckpoint(); it.col = BRD.col; brdSave(); } brdUi(); });
  $$('#brdViews [data-bview]').forEach(b => b.onclick = () => brdSetView(b.dataset.bview));
  $$('#brdTeam [data-bteam]').forEach(b => b.onclick = () => { BRD.addTeam = b.dataset.bteam; brdUi(); });
  $('#brdBack').onclick = () => brdClose();
  $('#brdPlay').onclick = () => brdPlay(false);
  $('#brdRestart').onclick = () => brdPlay(true);
  $('#brdLoop').onclick = () => { BRD.loop = !BRD.loop; brdUi(); };
  $('#brdSpeed').onchange = e => { BRD.speed = Number(e.target.value) || 1; };
  $('#brdDelStep').onclick = brdDelStep;
  $('#brdDur').onchange = e => { brdCheckpoint(); brdCurStep().dur = clamp(Number(e.target.value) || 1.4, 0.3, 8); brdSave(); };
  $('#brdHold').onchange = e => { brdCheckpoint(); brdCurStep().hold = clamp(Number(e.target.value) || 1, 0, 10); brdSave(); };
  $('#brdName').onchange = e => { brdCheckpoint(); BRD.b.name = e.target.value.trim().slice(0, 60) || 'Board'; brdSave(); };
  $('#brdForm').onclick = brdFormationDialog;
  $('#brdUndo').onclick = () => brdUndo(false); $('#brdRedo').onclick = () => brdUndo(true);
  $('#brdVideo').onclick = brdExport;
  $('#brdStop').onchange = e => { BRD.b.stop = e.target.checked; brdSave(); };
  $('#brdSkip').onclick = () => brdClose();
  $('#brdExpCancel').onclick = () => { if (BRD.exporting) BRD.exporting.cancel = true; };
  const st = $('#brdStage');
  st.addEventListener('pointerdown', e => { if (e.target.closest('.bbar')) return; st.setPointerCapture(e.pointerId); brdPointer('down', e); });
  st.addEventListener('pointermove', e => brdPointer('move', e));
  st.addEventListener('pointerup', e => brdPointer('up', e));
  st.addEventListener('dblclick', () => { if (BRD.pend) brdFinishPend(); });
  st.addEventListener('contextmenu', e => e.preventDefault());
  st.addEventListener('wheel', e => {
    e.preventDefault(); if (!BRD.on || BRD.morph) return;
    if (!BRD.orbit) brdPointer('down', { button: 2, clientX: e.clientX, clientY: e.clientY, shiftKey: false, altKey: false, preventDefault() {} }), BRD.drag = null;
    BRD.orbit.r = clamp(BRD.orbit.r * Math.pow(1.0012, e.deltaY), 6, 260);
  }, { passive: false });
  new ResizeObserver(() => { if (BRD.on && !BRD.exporting) brdLayout(); }).observe($('#videoWrap'));
  window.addEventListener('resize', () => { if (BRD.on && !BRD.exporting) brdLayout(); });
  // the buttons that open it
  const ob = $('#btnBoard'); if (ob) ob.onclick = () => brdOpenHere();
  const ab = $('#annBoard'); if (ab) ab.onclick = () => brdOpenHere();
  HOOKS.key.unshift(e => {
    if (!BRD.on) return false;
    if (Dlg.isOpen()) return false;
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    // saving, the microphone and other function keys work as usual
    if ((mod && /^[sS]$/.test(k)) || /^F\d+$/.test(k)) return false;
    if (k === 'Escape') { if (BRD.pend) { BRD.pend = null; BRD.drag = null; brdUi(); } else if (BRD.sel) { BRD.sel = null; brdUi(); } else brdClose(); }
    else if (k === 'Enter') brdFinishPend();
    else if (e.code === 'Space') brdPlay(false);
    else if (mod && k.toLowerCase() === 'z') brdUndo(e.shiftKey);
    else if (mod && k.toLowerCase() === 'y') brdUndo(true);
    else if (k === 'Delete' || k === 'Backspace') { const it = BRD.selItem(); if (it) brdDeleteItem(it.id); }
    else if (k === 'ArrowRight') { BRD.playing = false; BRD.step = Math.min(BRD.b.steps.length - 1, BRD.step + 1); brdUi(); }
    else if (k === 'ArrowLeft') { BRD.playing = false; BRD.step = Math.max(0, BRD.step - 1); brdUi(); }
    // the other keys (tag buttons, video keys) do nothing while the board is open
    e.preventDefault();
    return true;
  });
})();

/* ---------------------------------------------------------------- boards in the video: stop, show, carry on */
// while the video plays, a board with "stop here" takes over at its moment: the flight into the board, its steps,
// the flight back, and the video goes on
(function brdWatch() {
  let lastT = 0;
  const check = () => {
    if (hasVideo() && !video.paused && !BRD.on && !(typeof Ann !== 'undefined' && Ann.exporting) && !(typeof PL !== 'undefined' && PL.job)) {
      const t = video.currentTime;
      if (t > lastT && t - lastT < 0.6) {
        const a = (TR.anns || []).find(x => x.type === 'board' && x.board && x.board.stop !== false && x.t0 > lastT && x.t0 <= t + 0.02);
        if (a) { video.pause(); video.currentTime = a.t0; brdOpen(a, { present: { resume: true } }); }
      }
      lastT = t;
    } else if (hasVideo()) lastT = video.currentTime;
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(check); else setTimeout(check, 40);
  };
  if (video.requestVideoFrameCallback) { video.requestVideoFrameCallback(check); video.addEventListener('play', () => { lastT = video.currentTime; }); video.addEventListener('seeked', () => { lastT = video.currentTime; }); }
  else setTimeout(check, 40);
})();
