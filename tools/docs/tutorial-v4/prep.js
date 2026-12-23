// The tutorial's tracking, made once: the AI tracks everyone and the ball on the clip (9 s), the teams are named by
// their shirts (red = Spain), and the result is kept in a file the film loads (the AI is not run again for a re-take).
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/tutorial-v4/prep.js <out.json> [clip] [calibration]
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const OUT = path.resolve(process.argv[2] || '/tmp/tut4/cache/track.json'), CLIP = process.argv[3] || '/tmp/clips/c0.mp4', CAL = process.argv[4] || '/tmp/cal/c0_3.json';
(async () => {
  const dir = path.join(path.dirname(OUT), 'prep'); fs.rmSync(dir, { recursive: true, force: true });
  const h = await launch({ userData: path.join(dir, 'profile') }); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(dir, 'proj'), name: 'Spain v England' }))) throw new Error('no project');
    const calH = JSON.parse(fs.readFileSync(CAL, 'utf8')).H;
    await ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3;
    }, { H: calH });
    log('AI tracking …');
    const t0 = Date.now();
    await ev(() => aiRun({ start: 0.4, duration: 9.2, quality: 'fast', stride: 2, cpuOnly: false, closer: false, ball: 'normal', wideOnly: false }));
    if (!(await h.waitFor(() => Dlg.isOpen() && /AI results/.test($('#dlgTitle').textContent), 2400000))) throw new Error('AI did not finish');
    log('AI done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
    await wait(500);
    await ev(() => { const b = $('#aiBall'); if (b && !b.disabled) b.checked = true; });
    await page.click('#dlgFoot .primary'); await wait(800);
    for (let i = 0; i < 4; i++) { if (!(await ev(() => Dlg.isOpen()))) break; await page.keyboard.press('Escape'); await wait(300); }
    const data = await ev(async () => {
      video.currentTime = 3; await new Promise(r => setTimeout(r, 900));
      const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, 0, 0, 480, 270);
      const red = tm => { let s = 0, n = 0; TR.tracks.filter(tk => tk.kind === 'player' && tk.team === tm).forEach(tk => { const p = annPos(tk, 3); if (!p) return; const d = x.getImageData(Math.round(p.x * 480) - 1, Math.round(p.y * 270) - 7, 3, 4).data; for (let i = 0; i < d.length; i += 4) { s += d[i] - (d[i + 1] + d[i + 2]) / 2; n++; } }); return n ? s / n : 0; };
      const spainHome = red('Home') >= red('Away');
      return { spainHome, tracks: JSON.parse(TrackJson.all()), camera: TR.camera || [], cals: TR.cals, shots: TR.shots || [], cuts: TR.cuts || [] };
    });
    fs.writeFileSync(OUT, JSON.stringify(data));
    log('saved', OUT, data.tracks.length, 'tracks', data.tracks.filter(t => t.kind === 'ball').map(t => t.points.length).join(','), 'ball points; Spain is', data.spainHome ? 'Home' : 'Away');
  } catch (e) { log('ERROR', e.stack); process.exitCode = 1; }
  await h.close();
})();
