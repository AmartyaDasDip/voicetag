// 3.4: new AI tracker in the app, camera with zoom, camera-aware in-between positions, calibration carried with zoom,
// overlays drawn for the picture on screen
const { launch, check, summary, makeProject } = require('./harness');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project with clip 4', await makeProject(h, { video: '/tmp/clips/c4.mp4', dir: '/tmp/e2e/proj16' }));
    await page.click('[data-tab=track]'); await h.wait(300);
    const run = await h.ev(async () => { const t0 = Date.now(); const r = await aiRunPieces({ start: 6, duration: 4, quality: 'fast', stride: 2, ball: 'off', cpuOnly: true }); return { ok: r && r.ok, err: r && r.error, n: r && r.tracks && r.tracks.length, cam: r && r.camera && r.camera.slice(0, 2), sec: (Date.now() - t0) / 1000, res: r }; });
    check('AI analysis runs with the 3.4 engine', run.ok, JSON.stringify({ err: run.err, n: run.n, sec: run.sec }));
    check('camera rows carry the zoom', run.cam && run.cam[0].length === 5, JSON.stringify(run.cam));
    const imp = await h.ev(res => { aiImport(res, { A: 'Away', B: 'Home', other: 'Neutral', min: 1, ball: false, keepOff: false, replace: true }); return { tracks: TR.tracks.length, cam: TR.camera.length, pts: TR.tracks.reduce((s, t) => s + t.points.length, 0) }; }, run.res);
    check('AI tracks imported', imp.tracks >= 15 && imp.pts > 500, JSON.stringify(imp));
    // camera-aware in-between positions: two keyframes 1 s apart while the camera moves
    const ip = await h.ev(() => {
      const tk = newTrack({ team: 'Home', label: 'T1' });
      const c0 = camAt(7), c1 = camAt(8), cm = camAt(7.5);
      // a player standing still on the pitch: his picture position just moves with the camera
      const p0 = [0.4, 0.5], p1 = camMove(0.4, 0.5, c0, c1), pm = camMove(0.4, 0.5, c0, cm);
      tk.points = [{ t: qt(7), x: p0[0], y: p0[1], src: 'manual', vis: 'v' }, { t: qt(8), x: p1[0], y: p1[1], src: 'manual', vis: 'v' }];
      const q = posAt(tk, qt(7.5)); const lin = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      TR.tracks = TR.tracks.filter(x => x !== tk);
      return { pm, q: [q.x, q.y], lin, move: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), same: c0 && c1 && c0.seg === c1.seg };
    });
    const err = Math.hypot(ip.q[0] - ip.pm[0], ip.q[1] - ip.pm[1]);
    check('in-between position follows the camera (standing player stays put on the pitch)', ip.same && err < 0.002, JSON.stringify(ip));
    // calibration carried with pan and zoom: the same pitch point before and after a zoom
    const cz = await h.ev(() => {
      const keep = { cals: TR.cals, camera: TR.camera, fc: TR.settings.followCam };
      const H = solveHomography([[0.2, 0.4], [0.8, 0.4], [0.9, 0.9], [0.1, 0.9]], [[30, 10], [75, 10], [80, 60], [25, 60]]);
      TR.cals = [{ id: 'c1', t: 20, type: 'hom', points: [], H }];
      TR.camera = [{ id: 'z:0', pts: [[19.9, 0, 0, 1], [20, 0, 0, 1], [21, 0.03, -0.01, 1.08], [22, 0.05, -0.02, 1.15]] }];
      TR.settings.followCam = true; markDirty();
      const a = camAt(20), b = camAt(21.5), p = [0.5, 0.6], q = camMove(p[0], p[1], a, b);
      const m0 = toPitch(20, p[0], p[1]), m1 = toPitch(21.5, q[0], q[1]);
      const c = calAt(21.5);
      Object.assign(TR, { cals: keep.cals, camera: keep.camera }); TR.settings.followCam = keep.fc; markDirty();
      return { m0, m1, carried: c && c.carried, z: b.z };
    });
    check('calibration carried through a zoom', cz.m0 && cz.m1 && Math.hypot(cz.m0[0] - cz.m1[0], cz.m0[1] - cz.m1[1]) < 0.05 && cz.carried && cz.z > 1.1, JSON.stringify(cz));
    // overlays use the time of the picture on screen while playing
    const vf = await h.ev(async () => { video.muted = true; video.currentTime = 7; await new Promise(r => setTimeout(r, 400)); await video.play(); await new Promise(r => setTimeout(r, 1200)); const r = { vf: VF.t, shown: shownTime(), cur: video.currentTime, playing: !video.paused }; video.pause(); return r; });
    check('overlay time = time of the shown picture while playing', vf.playing && vf.vf != null && vf.shown === vf.vf && Math.abs(vf.cur - vf.vf) < 0.1, JSON.stringify(vf));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
