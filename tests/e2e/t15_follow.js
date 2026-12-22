// 3.4: one click → the AI follows the player (manual tracking help)
const { launch, check, summary, makeProject } = require('./harness');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project with clip 0', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj15' }));
    await page.click('[data-tab=track]'); await h.wait(300);
    await h.ev(() => { video.pause(); video.currentTime = 34; }); await h.wait(600);
    await page.click('#tkAddA'); await h.wait(200);
    check('follow option shown and on', await h.ev(() => !!document.querySelector('#tkFollowAi') && document.querySelector('#tkFollowAi').checked));
    await h.ev(() => setTracking(true)); await h.wait(300);
    const r = await h.ev(() => { const r = document.querySelector('#trackView').getBoundingClientRect(); return { x: r.left + r.width * 0.5197, y: r.top + r.height * 0.430, t: video.currentTime }; });
    await page.mouse.click(r.x, r.y);
    const started = await h.waitFor(() => !!FOL.on, 5000);
    check('following starts after the click', started);
    await h.wait(4000);
    const mid = await h.ev(() => ({ n: selTrack().points.length, bar: document.querySelector('#trackBar').textContent }));
    check('points appear while it runs', mid.n > 3 && /following/.test(mid.bar), JSON.stringify(mid));
    await page.keyboard.press('Escape');
    const stopped = await h.waitFor(() => !FOL.on, 20000);
    const res = await h.ev(t0 => { const tk = selTrack(); const p0 = tk.points.find(p => Math.abs(p.t - t0) < 0.02); return { n: tk.points.length, first: p0, srcs: [...new Set(tk.points.map(p => p.src))], last: tk.points[tk.points.length - 1].t, vt: video.currentTime }; }, r.t);
    check('Esc stops following', stopped, JSON.stringify(res));
    check('clicked point moved onto the feet', res.first && res.first.src === 'manual' && res.first.snapped && Math.abs(res.first.y - 0.444) < 0.01, JSON.stringify(res.first));
    check('followed points are “follow” points', res.srcs.includes('follow'), res.srcs.join());
    // a second click while following stops the first and follows the new one
    await h.ev(() => { window.__toasts = []; const o = toast; window.toast = (m, k, ms) => { __toasts.push(m); return o(m, k, ms); }; video.currentTime = 36; }); await h.wait(500);
    await page.mouse.click(r.x, r.y); await h.waitFor(() => !!FOL.on, 5000); await h.wait(1500);
    const r2 = await h.ev(() => document.querySelector('#trackView').getBoundingClientRect());
    await page.mouse.click(r2.left + r2.width * 0.30, r2.top + r2.height * 0.44); await h.wait(2500);
    const two = await h.ev(() => ({ on: !!FOL.on, t0: FOL.on && FOL.on.t0 }));
    check('a new click while following starts a new follow', two.on, JSON.stringify(two));
    await page.keyboard.press('Escape'); await h.waitFor(() => !FOL.on, 20000);
    const toasts = await h.ev(() => __toasts);
    check('no “already following” error', !toasts.some(m => /did not work/.test(m)), toasts.join(' | '));
    // undo removes the click and everything followed from it
    await h.ev(() => document.activeElement && document.activeElement.blur());
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Control+z'); await h.wait(300); }
    check('undo removes the clicks and everything followed from them', (await h.ev(() => selTrack() ? selTrack().points.length : -1)) === 0);
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
