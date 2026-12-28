// 3.5: 🎥 zoom on a player; the voice command; selection while zoomed; saved video
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj19' }));
    await h.ev(() => { video.pause(); video.currentTime = 3.0; }); await h.wait(700);
    await h.ev(() => annOpen()); await h.ev(() => annToolPage('zoom')); await page.click('[data-ann=zoom]');
    await h.waitFor(() => pickBoxes().length > 12, 40000);
    const b = await h.ev(() => { const r = annView.getBoundingClientRect(); const x = pickBoxes().filter(b => !pickTrackOf(b) && b.y > 0.3 && b.x > 0.3 && b.x < 0.7).sort((p, q) => q.h - p.h)[0]; return { x: r.left + (x.x + x.w / 2) * r.width, y: r.top + (x.y + x.h * 0.6) * r.height, fx: x.x + x.w / 2, fy: x.y + x.h }; });
    await page.mouse.click(b.x, b.y); await h.wait(400);
    check('zoom added', await h.ev(() => (TR.anns || []).some(a => a.type === 'zoom')));
    // while the tool is still chosen: no zoom (clicks must land right)
    const during = await h.ev(() => !!annZoomAt(annActive(video.currentTime), video.currentTime, 1920, 1080));
    check('no zoom while a tool is chosen', !during);
    await h.ev(() => annSetTool(null)); await h.wait(300);
    const z = await h.ev(() => annZoomAt(annActive(video.currentTime), video.currentTime, 1920, 1080));
    check('zoomed 2× on him when paused', z && Math.abs(z.f - 2) < 0.01, JSON.stringify(z && { f: z.f, x0: z.x0, y0: z.y0 }));
    check('he is in the middle of the zoomed picture', z && Math.abs((b.fx * 1920 - z.x0) / z.cw - 0.5) < 0.02, JSON.stringify({ rel: z && (b.fx * 1920 - z.x0) / z.cw }));
    // the overlay covers the picture (opaque) and the 🎥 label can select it
    const cov = await h.ev(() => { const c = annView, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let o = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 250) o++; return o / (d.length / 4 / 97); });
    check('zoomed picture shown over the video', cov > 0.95, cov.toFixed(3));
    await h.shot('/tmp/look/t19_zoom.jpg');
    const hit = await h.ev(() => Ann.hits.some(x => (TR.anns.find(a => a.id === x.id) || {}).type === 'zoom'));
    check('the zoom can be clicked (its label)', hit);
    await h.waitFor(() => !FOL.on && !FQ.list.length, 120000);
    // easing while playing: at its start it is not zoomed yet
    const ease = await h.ev(() => { const a = TR.anns.find(x => x.type === 'zoom'); const was = video.paused; Object.defineProperty(video, 'paused', { get: () => false, configurable: true }); const s = annZoomAt([a], a.t0 + 0.05, 1920, 1080), m = annZoomAt([a], a.t0 + 2, 1920, 1080); delete video.paused; return { s: s ? s.f : 1, m: m ? m.f : 1 }; });
    check('zooms in smoothly while playing', ease.s < 1.1 && Math.abs(ease.m - 2) < 0.01, JSON.stringify(ease));
    // voice
    await h.ev(() => annClose());
    const lab = await h.ev(() => annTrack(TR.anns[0].tracks[0]).label);
    const v = await h.ev(l => annCommand('zoom in on ' + l.toLowerCase()), lab);
    check('“zoom in on …”', v && v.ok, JSON.stringify(v));
    // saved video
    await h.save('/tmp/e2e/proj19/zoom.mp4');
    const t0 = Date.now();
    const r = await h.ev(() => annRender(3.0, 5.0, { size: 720, sound: false }));
    const sec = (Date.now() - t0) / 1000;
    check('saved video with the zoom', r && r.ok && fs.statSync(r.file).size > 10000, JSON.stringify(r) + ' ' + sec.toFixed(1) + ' s for 2 s');
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
