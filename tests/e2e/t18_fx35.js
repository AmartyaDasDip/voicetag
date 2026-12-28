// 3.5: boxes on every player, on-the-spot tracking when picking, keying, the new annotation kinds, fix tracking
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
fs.mkdirSync('/tmp/look', { recursive: true });
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project with clip 0', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj18' }));
    // a rough calibration of the picture at 3 s (centre circle), valid from 0 s
    await h.ev(() => {
      const img = [[344, 544], [886, 544], [586, 474], [653, 618]].map(([x, y]) => [x / 1920, y / 1080]);
      const pit = [[43.35, 34], [61.65, 34], [52.5, 24.85], [52.5, 43.15]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: img.map((p, i) => ({ lm: 'x' + i, img: p, pitch: pit[i] })), H: solveHomography(img, pit), blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3.0;
      window.__toasts = []; const o = toast; window.toast = (m, k, ms) => { __toasts.push(m); return o(m, k, ms); };
    });
    await h.wait(800);
    check('calibrated', await h.ev(() => !!calAt(3)));
    // --- the palette has the new tools; boxes appear when a tool is chosen
    await h.ev(() => annOpen()); await h.wait(300);
    const tools = await h.ev(() => [...document.querySelectorAll('#annBar [data-ann]')].map(b => b.dataset.ann));
    check('new tools in the palette', ['ring', 'glow', 'lens', 'speed', 'ghost', 'vision', 'arrow'].every(k => tools.includes(k)), tools.join());
    await h.ev(() => annToolPage('ring')); await page.click('[data-ann=ring]');
    const got = await h.waitFor(() => pickBoxes().length > 12, 40000);
    const nb = await h.ev(() => ({ n: pickBoxes().length, ms: PK.ms, err: PK.err }));
    check('boxes on the players of this picture', got, JSON.stringify(nb));
    await h.shot('/tmp/look/t18_boxes.jpg');
    // the box of a player near the centre (big enough)
    const pick = async (pred, skip = []) => h.ev(({ src, skip }) => {
      const f = new Function('b', 'return ' + src);
      const r = annView.getBoundingClientRect();
      const bs = pickBoxes().map((b, i) => Object.assign({ i }, b)).filter(b => f(b) && !skip.includes(b.i)).sort((a, b) => b.h - a.h);
      const b = bs[0]; if (!b) return null;
      return { i: b.i, x: r.left + (b.x + b.w / 2) * r.width, y: r.top + (b.y + b.h * 0.6) * r.height, fx: b.x + b.w / 2, fy: b.y + b.h, tracked: !!pickTrackOf(b) };
    }, { src: pred, skip });
    const b1 = await pick('b.x > 0.3 && b.x < 0.7 && b.y > 0.3 && b.y < 0.8');
    check('an untracked player box', b1 && !b1.tracked, JSON.stringify(b1));
    const n0 = await h.ev(() => TR.tracks.length);
    await page.mouse.move(b1.x, b1.y); await h.wait(200);
    check('hover marks the box', await h.ev(i => PK.hover === i, b1.i));
    await page.mouse.click(b1.x, b1.y);
    await h.waitFor(() => (TR.anns || []).length === 1, 5000);
    const a1 = await h.ev(() => { const a = TR.anns[0], tk = annTrack(a.tracks[0]); return { type: a.type, t0: a.t0, t1: a.t1, tk: tk && { label: tk.label, team: tk.team, n: tk.points.length, first: tk.points[0] } }; });
    check('click on an untracked player: new track + ring', a1.type === 'ring' && a1.tk && (await h.ev(() => TR.tracks.length)) === n0 + 1, JSON.stringify(a1));
    check('his first keyframe is on the feet of the box', a1.tk && Math.abs(a1.tk.first.x - b1.fx) < 0.003 && Math.abs(a1.tk.first.y - b1.fy) < 0.003, JSON.stringify(a1.tk && a1.tk.first));
    const st = await h.waitFor(() => FOL.on && FOL.on.why === 'ann', 8000);
    check('he is followed for the annotation', st);
    await h.waitFor(() => !FOL.on && !FQ.list.length, 90000);
    const cov = await h.ev(() => { const a = TR.anns[0], tk = annTrack(a.tracks[0]); return { cover: pickCovers(tk, a.t0, a.t1 - a.t0 - 0.3), n: tk.points.length, vt: video.currentTime, srcs: [...new Set(tk.points.map(p => p.src))] }; });
    check('the track covers the annotation, the video stayed where it was', cov.cover && Math.abs(cov.vt - 3.0) < 0.05, JSON.stringify(cov));
    await h.shot('/tmp/look/t18_ring.jpg');

    // --- keying: a zone under him is cut where he stands (he is in front of it)
    const key = await h.ev(() => {
      const a = TR.anns[0], tk = annTrack(a.tracks[0]), t = video.currentTime, p = annPos(tk, t), W = 1920, H = 1080;
      const z = { id: 'zk', type: 'zone', tracks: [], t0: a.t0, t1: a.t1, color: '#3ef0ff', text: '', zone: [p.m[0] - 4, p.m[1] - 4, p.m[0] + 4, p.m[1] + 4] };
      const keep = TR.anns; TR.anns = [z];
      const draw = frame => { const c = document.createElement('canvas'); c.width = W; c.height = H; drawAnnotations(c.getContext('2d'), W, H, t, { frame }); return c.getContext('2d'); };
      const g = annGeo(t), body = annScale(g, p, W, H) * 1.9;
      const box = [Math.round(p.x * W - body * 0.12), Math.round(p.y * H - body * 0.5), Math.max(2, Math.round(body * 0.24)), Math.max(2, Math.round(body * 0.45))];
      const sum = ctx => { const d = ctx.getImageData(...box).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s; };
      const with_ = sum(draw(video)), without = sum(draw(null));
      TR.settings.annKey = false; const off = sum(draw(video)); TR.settings.annKey = true;
      TR.anns = keep;
      return { with_, without, off, box, body };
    });
    check('players in front of what lies on the grass (keying)', key.with_ < key.without * 0.75 && Math.abs(key.off - key.without) < key.without * 0.05, JSON.stringify(key));

    // --- ⚙ style: shape → triangle
    await h.ev(() => { annSetTool(null); annSelect(TR.anns[0].id); }); await h.wait(200);
    await page.click('#annSelStyle'); await h.wait(200);
    await page.selectOption('#annPop [data-aopt=shape]', 'triangle'); await h.wait(200);
    check('style: shape changed', await h.ev(() => TR.anns[0].opt && TR.anns[0].opt.shape === 'triangle'));
    await page.click('#aoClose');

    // --- a line through three players (two new ones are followed one after the other)
    await h.ev(() => annToolPage('chain')); await page.click('[data-ann=chain]'); await h.wait(300);
    await h.waitFor(() => pickBoxes().length > 12, 20000);
    const used = [b1.i];
    for (let k = 0; k < 3; k++) {
      const b = await pick('b.x > 0.15 && b.x < 0.85 && b.y > 0.25 && b.y < 0.85', used); used.push(b.i);
      await page.mouse.click(b.x, b.y); await h.wait(250);
    }
    await page.keyboard.press('Enter'); await h.wait(400);
    const ch = await h.ev(() => { const a = TR.anns.find(x => x.type === 'chain'); return a && { n: a.tracks.length, fill: a.fill }; });
    check('a line through 3 players', ch && ch.n === 3, JSON.stringify(ch));
    const queued = await h.ev(() => (FOL.on ? 1 : 0) + FQ.list.length);
    check('the new players are queued to be followed', queued >= 2, queued);
    await h.waitFor(() => !FOL.on && !FQ.list.length, 180000);
    const chainOk = await h.ev(() => { const a = TR.anns.find(x => x.type === 'chain'); return a.tracks.every(id => pickCovers(annTrack(id), a.t0, 1.5)); });
    check('all three followed', chainOk);
    await h.ev(() => { video.currentTime = 3.6; }); await h.wait(700);
    await h.shot('/tmp/look/t18_chain.jpg');

    // --- the other new kinds on the first player
    const id1 = await h.ev(() => TR.anns[0].tracks[0]);
    await h.ev(() => { video.currentTime = 3.0; }); await h.wait(500);
    for (const type of ['speed', 'glow', 'lens']) {
      await h.ev(ty => annSetTool(ty), type); await h.wait(300);
      await h.waitFor(() => pickBoxes().length > 12, 20000);
      const c = await h.ev(id => { const p = annPos(annTrack(id), video.currentTime), r = annView.getBoundingClientRect(); return { x: r.left + p.x * r.width, y: r.top + (p.y - 0.02) * r.height }; }, id1);
      await page.mouse.click(c.x, c.y); await h.wait(400);
    }
    const kinds = await h.ev(id => TR.anns.filter(a => a.tracks[0] === id).map(a => a.type), id1);
    check('speed, highlight and magnifier on him', ['speed', 'glow', 'lens'].every(k => kinds.includes(k)), kinds.join());
    // ghost: the player, then the spot
    await h.ev(() => annSetTool('ghost')); await h.wait(300);
    const c1 = await h.ev(id => { const p = annPos(annTrack(id), video.currentTime), r = annView.getBoundingClientRect(); return { x: r.left + p.x * r.width, y: r.top + (p.y - 0.02) * r.height, r: { l: r.left, t: r.top, w: r.width, h: r.height } }; }, id1);
    await page.mouse.click(c1.x, c1.y); await h.wait(300);
    check('ghost asks for the spot', await h.ev(() => !!(Ann.stage && Ann.stage.where)));
    await page.mouse.move(c1.x + 120, c1.y + 30); await h.wait(150);
    await page.mouse.click(c1.x + 120, c1.y + 30); await h.wait(300);
    const gh = await h.ev(() => TR.anns.find(a => a.type === 'ghost'));
    check('ghost with a pitch spot', gh && gh.pt && gh.pt.m, JSON.stringify(gh && gh.pt));
    // vision: the player, then a spot
    await h.ev(() => annSetTool('vision')); await h.wait(300);
    await page.mouse.click(c1.x, c1.y); await h.wait(300);
    await page.mouse.click(c1.r.l + c1.r.w * 0.9, c1.r.t + c1.r.h * 0.35); await h.wait(300);
    check('vision cone', await h.ev(() => TR.anns.some(a => a.type === 'vision' && (a.pt || a.tracks[1]))));
    // arrow: drag
    await h.ev(() => annSetTool('arrow')); await h.wait(200);
    await page.mouse.move(c1.r.l + c1.r.w * 0.3, c1.r.t + c1.r.h * 0.7); await page.mouse.down();
    await page.mouse.move(c1.r.l + c1.r.w * 0.5, c1.r.t + c1.r.h * 0.6, { steps: 5 }); await page.mouse.move(c1.r.l + c1.r.w * 0.7, c1.r.t + c1.r.h * 0.5, { steps: 5 }); await page.mouse.up(); await h.wait(300);
    const ar = await h.ev(() => TR.anns.find(a => a.type === 'arrow'));
    check('arrow dragged on the pitch', ar && ar.pts.length === 2 && ar.pts[0].m && ar.pts[1].m, JSON.stringify(ar && ar.pts));
    await h.ev(() => { const a = TR.anns.find(x => x.type === 'arrow'); a.opt = { curve: 0.3, lift: 3, style: 'dashed' }; annSetTool(null); annChanged(); video.currentTime = 3.4; }); await h.wait(800);
    await h.shot('/tmp/look/t18_all.jpg');
    // everything draws, live and from a frame
    const draws = await h.ev(() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const n = drawAnnotations(c.getContext('2d'), 1280, 720, 3.4, { frame: video }); const d = c.getContext('2d').getImageData(0, 0, 1280, 720).data; let a = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) a++; return { n, px: a }; });
    check('all annotations draw', draws.n >= 8 && draws.px > 20000, JSON.stringify(draws));
    check('speed reads a speed', await h.ev(id => { const v = annSpeedAt(annTrack(id), 3.6); return v != null && v >= 0 && v < 11.5; }, id1));
    // 2D pitch and 3D
    check('2D pitch has the new kinds', await h.ev(() => /polygon/.test(annSvg(3.4)) && /path/.test(annSvg(3.4))));
    check('3D objects build for the new kinds', await h.ev(async () => { await v3Load(); if (!V3.fx) V3.fx = new V3.T.Group(); const t = 3.4; let ok = 0; TR.anns.filter(a => ANN_FX_TYPES.has(a.type)).forEach(a => { const o = a3Build(a); try { a3Update(o, a, t, 1, 1, new Map()); ok++; } catch (e) { console.error('3d', a.type, e.message); } a3Dispose(o); }); return ok >= 6; }));

    // --- 🎯 fix tracking: the first player is set somewhere else and followed again from there
    await h.ev(() => { video.currentTime = 3.2; annSelect(TR.anns[0].id); }); await h.wait(600);
    await page.click('#annSelFix'); await h.wait(300);
    check('fix mode on', await h.ev(() => !!(Ann.fix && Ann.fix.tk)));
    await h.waitFor(() => pickBoxes().length > 12, 20000);
    const other = await pick('b.x > 0.15 && b.x < 0.85 && b.y > 0.2 && b.y < 0.85 && !pickTrackOf(b)', []);
    await page.mouse.click(other.x, other.y); await h.wait(300);
    const fx = await h.ev(({ fx, fy }) => { const tk = annTrack(TR.anns[0].tracks[0]), p = tk.points.find(q => Math.abs(q.t - qt(3.2)) < 0.02); return { p, fol: !!FOL.on || FQ.list.length > 0, d: p ? Math.hypot(p.x - fx, p.y - fy) : null }; }, other);
    check('fix sets him on the clicked box', fx.p && fx.p.src === 'manual' && fx.d < 0.004, JSON.stringify(fx));
    check('and follows him again', fx.fol);
    await h.waitFor(() => !FOL.on && !FQ.list.length, 90000);

    // --- voice
    const lab = await h.ev(id => annTrack(id).label, id1);
    const vr = await h.ev(l => annCommand('highlight ' + l.toLowerCase()), lab);
    check('“highlight …” makes a highlight', vr && vr.ok, JSON.stringify(vr));

    // --- the video with the annotations (frames of the video for keying / magnifier)
    await h.save('/tmp/e2e/proj18/ann35.mp4');
    const res = await h.ev(() => annRender(3.0, 4.2, { size: 720, sound: false }));
    check('saved video with the new annotations', res && res.ok && fs.existsSync(res.file) && fs.statSync(res.file).size > 10000, JSON.stringify(res));

    // --- tracking mode: a click on a box with nobody chosen = a new track, followed
    await h.ev(() => { annClose(); TR.sel = null; setTracking(true); video.currentTime = 5; }); await h.wait(800);
    await h.waitFor(() => pickBoxes().length > 12, 20000);
    const tb = await h.ev(() => { const r = trackView.getBoundingClientRect(); const b = pickBoxes().filter(b => !pickTrackOf(b) && b.y > 0.2).sort((a, b) => b.h - a.h)[0]; return b && { x: r.left + (b.x + b.w / 2) * r.width, y: r.top + (b.y + b.h * 0.5) * r.height }; });
    const nt = await h.ev(() => TR.tracks.length);
    await page.mouse.click(tb.x, tb.y); await h.wait(500);
    check('tracking mode: box click = new track, followed', (await h.ev(() => TR.tracks.length)) === nt + 1 && (await h.ev(() => !!FOL.on)));
    await page.keyboard.press('Escape'); await h.waitFor(() => !FOL.on, 30000);
    await h.shot('/tmp/look/t18_track.jpg');

    // undo of everything works without errors
    await h.ev(() => { setTracking(false); document.activeElement && document.activeElement.blur(); });
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Control+z'); await h.wait(150); }
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
    const bad = await h.ev(() => __toasts.filter(m => /did not work|could not/.test(m)));
    check('no failure messages', bad.length === 0, bad.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
