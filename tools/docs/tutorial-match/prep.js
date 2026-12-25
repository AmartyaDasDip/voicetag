// The guide's tracking, made once: the AI tracks everyone and the ball on a stretch of the match video, the teams are
// named by their shirts (blue = Chelsea = Home), and the result is kept in a file the film loads (the AI is not run
// again for a re-take).
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/tutorial-match/prep.js \
//        <out.json> <clip> <calibration.json> [start s] [duration s] [stride]
// calibration.json: { H: [9 numbers, picture (0–1) → pitch metres], t: the video time it was made at } or a list of them
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const OUT = path.resolve(process.argv[2]), CLIP = process.argv[3], CAL = process.argv[4];
const START = +(process.argv[5] || 25), DUR = +(process.argv[6] || 9.2), STRIDE = +(process.argv[7] || 2);
(async () => {
  const dir = path.join(path.dirname(OUT), 'prep-' + path.basename(OUT, '.json')); fs.rmSync(dir, { recursive: true, force: true });
  const h = await launch({ userData: path.join(dir, 'profile') }); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(dir, 'proj'), name: 'Chelsea v Liverpool' }))) throw new Error('no project');
    const cals = [].concat(JSON.parse(fs.readFileSync(CAL, 'utf8')));
    await ev(({ cals, t }) => {
      const pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      cals.forEach((c, k) => { const Hi = inv3(c.H); TR.cals.push({ id: 'c' + (k + 1), t: c.t, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H: c.H, blend: false, w: 1280, h: 720 }); });
      video.pause(); video.currentTime = t;
    }, { cals, t: START + 1 });
    log('AI tracking', START, '→', START + DUR, 's …');
    const t0 = Date.now();
    await ev(([s, d, k, b]) => aiRun({ start: s, duration: d, quality: 'fast', stride: k, cpuOnly: false, closer: false, ball: b, wideOnly: false }), [START, DUR, STRIDE, process.env.TQ_BALL || 'normal']);
    let last = 0;
    while (!(await ev(() => Dlg.isOpen() && /AI results/.test($('#dlgTitle').textContent)))) {
      await wait(5000);
      if (Date.now() - last > 60000) { last = Date.now(); log('  …', await ev(() => { const e = document.querySelector('#aiProg, #aiStatus, .aiprog'); return e ? e.textContent.trim().slice(0, 120) : ''; })); }
      if (Date.now() - t0 > 4 * 3600e3) throw new Error('AI did not finish');
    }
    log('AI done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
    await wait(500);
    await ev(() => { const b = $('#aiBall'); if (b && !b.disabled) b.checked = true; });
    await page.click('#dlgFoot .primary'); await wait(800);
    for (let i = 0; i < 4; i++) { if (!(await ev(() => Dlg.isOpen()))) break; await page.keyboard.press('Escape'); await wait(300); }
    const data = await ev(async t => {
      video.currentTime = t; await new Promise(r => setTimeout(r, 900));
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, 0, 0, 640, 360);
      // how blue the shirts of a team are (just above the feet point)
      const blue = tm => { let s = 0, n = 0; TR.tracks.filter(tk => tk.kind === 'player' && tk.team === tm).forEach(tk => { const p = annPos(tk, t); if (!p) return; const d = x.getImageData(Math.round(p.x * 640) - 1, Math.round(p.y * 360) - 9, 3, 5).data; for (let i = 0; i < d.length; i += 4) { s += d[i + 2] - (d[i] + d[i + 1]) / 2; n++; } }); return n ? s / n : 0; };
      const bh = blue('Home'), ba = blue('Away'), swap = bh < ba;
      if (swap) TR.tracks.forEach(tk => { tk.team = tk.team === 'Home' ? 'Away' : tk.team === 'Away' ? 'Home' : tk.team; });
      return { blueHome: bh, blueAway: ba, swapped: swap, tracks: JSON.parse(TrackJson.all()), camera: TR.camera || [], cals: TR.cals, shots: TR.shots || [], cuts: TR.cuts || [] };
    }, START + 1.5);
    fs.writeFileSync(OUT, JSON.stringify(data));
    log('saved', OUT, data.tracks.length, 'tracks;', data.tracks.filter(t => t.kind === 'ball').map(t => t.points.length).join(','), 'ball points; blue', data.blueHome.toFixed(1), data.blueAway.toFixed(1), data.swapped ? '(teams swapped)' : '');
  } catch (e) { log('ERROR', e.stack); process.exitCode = 1; }
  await h.close();
})();
