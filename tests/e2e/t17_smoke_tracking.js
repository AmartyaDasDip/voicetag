// the smoke test's tracking step, on its own (720p test clip from the repo)
const { launch, check, summary, makeProject, REPO } = require('./harness');
(async () => {
  const h = await launch();
  try {
    check('project', await makeProject(h, { video: REPO + '/testdata/clips/54_22_build-up_54_37_attacking_1.mp4', dir: '/tmp/e2e/proj17' }));
    await h.page.click('[data-tab=track]'); await h.wait(300);
    const f = await h.ev(async () => {
      video.pause(); video.currentTime = 2.013; await new Promise(r => setTimeout(r, 500));
      const tk = newTrack({ team: 'Home', label: 'F1' }); TR.sel = tk.id;
      setPoint(tk, video.currentTime, { x: 0.6612, y: 0.495, src: 'manual', vis: 'v' });
      TR.settings.followMax = 3; const t0 = Date.now();
      await startFollow(tk, video.currentTime, 0.6612, 0.495);
      const p0 = tk.points[0];
      return { n: tk.points.length, follow: tk.points.filter(p => p.src === 'follow').length, snapped: !!p0.snapped, y0: p0.y, last: tk.points[tk.points.length - 1].t, sec: (Date.now() - t0) / 1000, vt: video.currentTime };
    });
    check('🎯 one click follows the player', f.follow >= 15 && f.snapped && f.last > 4.4, JSON.stringify(f));
    check('video stops where following ended', Math.abs(f.vt - f.last) < 0.1, f.vt);
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran', false, e.stack); }
  await h.close(); summary();
})();
