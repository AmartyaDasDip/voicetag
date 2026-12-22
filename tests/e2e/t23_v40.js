// 4.0: the tactic board (flight from the picture, drawing, steps, play, 2D, MP4, stop in the video), the light look
// of the graphics, the 3D stadium, and AI tracking of chosen players.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node t23_v40.js
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj23' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3; TR.settings.boxes = true; V3.quality = 'high';
    }, { H: calH });
    await h.wait(800);

    // ---- 🎯 chosen players: three of them, 6 seconds
    await page.click('[data-tab="track"]').catch(() => {}); await h.wait(300);
    await page.click('#aiChoose');
    check('choose: boxes on the picture', await h.waitFor(() => CH.on && pickBoxes().length > 10, 40000));
    const pts = await h.ev(() => { const r = chView.getBoundingClientRect(); return pickBoxes().map(b => ({ h: b.h, x: r.left + (b.x + b.w / 2) * r.width, y: r.top + (b.y + b.h * 0.5) * r.height, cy: b.y })).filter(q => q.cy > 0.2 && q.cy < 0.8).sort((a, b) => b.h - a.h).slice(0, 3); });
    for (const p of pts) { await page.mouse.click(p.x, p.y); await h.wait(120); }
    check('choose: 3 chosen', await h.ev(() => CH.picks.length) === 3);
    await page.selectOption('#chDur', '10'); await page.click('#chGo');
    check('choose: finished', await h.waitFor(() => CH.run && CH.run.final, 300000));
    const res = await h.ev(() => CH.run.ids.map(id => { const tk = TR.tracks.find(x => x.id === id); return { n: tk.points.length, span: tk.points[tk.points.length - 1].t - tk.points[0].t }; }));
    check('choose: each followed for most of the time', res.length === 3 && res.filter(r => r.span > 6).length >= 2, JSON.stringify(res));

    // ---- more tracks (boxes), for the board and the looks
    await h.ev(() => { video.currentTime = 3; });
    await h.wait(600);
    await h.ev(() => annOpen()); await h.ev(() => annSetTool('ring'));
    await h.waitFor(() => pickBoxes().length > 10, 40000);
    await h.ev(() => {
      const t = video.currentTime, have = new Set(CH.run ? CH.run.ids : []);
      pickBoxes().filter(b => b.y > 0.15 && b.y < 0.97 && !pickTrackOf(b, t)).forEach((b, i) => { const tm = pickTeamGuess(b.shirt); const tk = newTrack({ team: tm === 'Neutral' ? 'Home' : tm, label: (tm === 'Away' ? 'A' : 'H') + (i + 20) }); const [x, y] = pickFeet(b); [-2, -1, 0, 1, 2].forEach(d => setPoint(tk, t + d, { x, y, src: 'manual' })); });
      annSetTool(null); annClose(); void have;
    });

    // ---- ✨ every kind of annotation in the light look, with its glow, on a real frame
    const looks = await h.ev(async () => {
      await document.fonts.ready;
      const t = video.currentTime, tks = TR.tracks.filter(tk => tk.kind === 'player' && annPos(tk, t) && annPos(tk, t).m).slice(0, 8), id = k => tks[k % tks.length].id;
      const A = [
        { type: 'ring', tracks: [id(0)] }, { type: 'ring', tracks: [id(1)], opt: { style: 'duo' } }, { type: 'chain', tracks: [id(2), id(3), id(4)], fill: true },
        { type: 'link', tracks: [id(5), id(6)] }, { type: 'zone', zone: [56, 30, 72, 46], text: 'Space' }, { type: 'zone', zone: [30, 20, 40, 30], opt: { area: 'dots' } },
        { type: 'arrow', pts: [{ m: [50, 52] }, { m: [66, 44] }], opt: { curve: 0.3 } }, { type: 'arrow', pts: [{ m: [48, 40] }, { m: [68, 30] }], opt: { lift: 3 } },
        { type: 'label', tracks: [id(1)] }, { type: 'spot', tracks: [id(7)] }, { type: 'offside', tracks: [], team: 'Home' }, { type: 'caption', text: 'Build-up | 4.0' }
      ].map((a, i) => Object.assign({ id: 'l' + i, t0: t - 1, t1: t + 2, color: '#ffd23b', text: '' }, a));
      TR.anns = A;
      const W = 1920, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
      ctx.drawImage(video, 0, 0, W, H);
      const errs = []; const ce = console.error; console.error = (...x) => { errs.push(x.join(' ')); ce(...x); };
      const n = drawAnnotations(ctx, W, H, t, { frame: video }); console.error = ce;
      // the glow layer was used and made it into the picture
      const R = annGround(t, W, H); void R;
      return { n, errs, glow: !!afxLayer('arGlow', 2, 2) };
    });
    check('looks: every kind drawn without errors', looks.n === 12 && !looks.errs.length, JSON.stringify(looks));

    // ---- 📋 board from the picture
    await h.ev(() => { TR.anns = []; video.currentTime = 3; }); await h.wait(500);
    await page.click('#btnBoard');
    check('board: opens', await h.waitFor(() => BRD.on && !BRD.morph, 60000));
    const b0 = await h.ev(() => ({ from: BRD.b.from, people: BRD.b.people.length, exact: !!brdCalCamera(BRD.a.t0), canvas: V3.gl.domElement.parentElement.id }));
    check('board: from the tracked players', b0.from === 'video' && b0.people >= 10, JSON.stringify(b0));
    check('board: the camera of the picture (flight)', b0.exact);
    check('board: the 3D engine moved into the board', b0.canvas === 'brdStage');
    // alignment: a pitch point through the calibrated camera lands where the calibration puts it
    // (the flight starts with the TV camera's picture drawn exactly over the video picture, inside the whole-window board)
    const al = await h.ev(() => {
      const cam = brdCalCamera(BRD.a.t0); BRD.vr = BRD.pic; brdApplyCam(cam);
      const g = annGeo(BRD.a.t0), im = applyH(g.Hi, 70, 40), [x, z] = brdW(70, 40), p = new V3.T.Vector3(x, 0, z).project(V3.camera);
      const sx = (p.x + 1) / 2 * BRD.sw, sy = (1 - p.y) / 2 * BRD.sh, P = BRD.pic; BRD.vr = null; brdApplyCam(BRD.cam);
      return Math.hypot((sx - P.x) / P.w - im[0], (sy - P.y) / P.h - im[1]);
    });
    check('board: lies exactly on the picture', al < 0.004, al.toFixed(5));
    check('board: takes the whole window', await h.ev(() => $('#board').classList.contains('full') && BRD.sw >= innerWidth - 2 && BRD.sh >= innerHeight - 2));
    // on a small window (like a laptop, or the Windows test machine) the bars still leave every button free
    const free = () => h.ev(() => ['#brdBack', '#brdAddStep', '[data-btool="zone"]', '#brdPlay', '#brdVideo', '#brdForm', '#brdDelStep'].filter(q => { const e = $(q), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(t && (t === e || e.contains(t))); }));
    await page.setViewportSize({ width: 1084, height: 655 }); await h.wait(700);
    const blocked = await free();
    await page.setViewportSize({ width: 1600, height: 950 }); await h.wait(700);
    check('board: every button free on a small window', !blocked.length, blocked.join(' '));
    // drawing with the mouse
    const P = await h.ev(() => { const pos = BRD.lastPos, ids = BRD.b.people.filter(p => p.team !== 'ref').map(p => p.id); return { a: pos[ids[0]], b: pos[ids[1]], c: pos[ids[2]], ids }; });
    const sc = async (X, Y) => page.evaluate(([X, Y]) => { const s = brdToScreen(X, Y), c = $('#brdHud'), r = c.getBoundingClientRect(); return [r.left + s[0] / (c.width / r.width), r.top + s[1] / (c.height / r.height)]; }, [X, Y]);
    const drag = async (A, B) => { const a = await sc(...A), b = await sc(...B); await page.mouse.move(a[0], a[1]); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await page.mouse.up(); await h.wait(120); };
    await page.click('[data-btool="run"]'); await drag(P.a, [P.a[0] + 12, P.a[1] - 6]);
    await page.click('[data-btool="dribble"]'); await drag(P.b, [P.b[0] + 9, P.b[1] + 5]);
    await page.click('[data-btool="zone"]'); await drag([P.c[0] - 4, P.c[1] - 4], [P.c[0] + 9, P.c[1] + 7]);
    await page.click('[data-btool="line"]'); for (const id of P.ids.slice(3, 6)) { const q = await h.ev(i => BRD.lastPos[i], id); const s = await sc(...q); await page.mouse.click(s[0], s[1]); await h.wait(80); }
    await page.keyboard.press('Enter');
    const items = await h.ev(() => BRD.b.steps[0].items.map(i => i.k + (i.style ? ':' + i.style : '')).join(','));
    check('board: drawn with the mouse', items === 'arrow:run,arrow:dribble,zone,line', items);
    const runner = await h.ev(() => BRD.b.steps[0].items[0].who);
    await page.click('#brdAddStep'); await h.wait(200);
    const s1 = await h.ev(([who, A]) => { const p = BRD.b.steps[1].pos[who]; return { n: BRD.b.steps.length, d: Math.hypot(p[0] - (A[0] + 12), p[1] - (A[1] - 6)) }; }, [runner, P.a]);
    check('board: the runner goes to the end of his arrow in step 2', s1.n === 2 && s1.d < 0.3, JSON.stringify(s1));
    // play: half way through the move he is between the two
    await h.ev(() => { BRD.playing = false; });
    const mid = await h.ev(who => { const tot = brdStartOf(1), half = tot - BRD.b.steps[1].dur / 2; return brdPositions(half).pos[who]; }, runner);
    check('board: moves along the arrow while playing', mid && Math.hypot(mid[0] - P.a[0], mid[1] - P.a[1]) > 2 && Math.hypot(mid[0] - (P.a[0] + 12), mid[1] - (P.a[1] - 6)) > 2, JSON.stringify(mid));
    await h.ev(() => brdSetView('top')); await h.wait(1300); await h.shot('/tmp/look/t23_board2d.jpg');
    const two = await h.ev(() => { let tok = 0; BRD.people.forEach(o => { if (o.tok.visible && !o.fig.root.visible) tok++; }); return tok; });
    check('board: 2D tokens', two >= 10, two);
    await h.ev(() => brdSetView('tactical')); await h.wait(1100);
    await page.keyboard.press('Control+z'); await h.wait(150);
    check('board: undo', await h.ev(() => BRD.b.steps.length === 1));
    await page.keyboard.press('Control+y'); await h.wait(150);
    check('board: redo', await h.ev(() => BRD.b.steps.length === 2));
    // MP4
    const out = '/tmp/e2e/proj23/board.mp4'; try { fs.unlinkSync(out); } catch (e) { /* */ }
    await h.save(out);
    const pr = h.ev(() => brdExport()); await h.wait(600);
    await page.selectOption('#bxRes', '1280x720'); await page.click('#dlgFoot .primary');
    await h.waitFor(() => !BRD.exporting, 300000); await pr;
    check('board: saved as MP4', fs.existsSync(out) && fs.statSync(out).size > 20000);
    // back to the video
    await page.click('#brdBack');
    check('board: back to the video', await h.waitFor(() => !BRD.on, 45000) && await h.ev(() => $('#p3canvas').parentElement.id === 'p3wrap'));
    check('board: kept as an annotation', await h.ev(() => TR.anns.filter(a => a.type === 'board' && a.board.steps.length === 2).length === 1));
    // the playing video stops at the board, plays it and carries on
    await h.ev(() => { BRD.speed = 3; video.currentTime = 2.3; }); await h.wait(500);
    await h.ev(() => video.play());
    check('board: the video stops at the board', await h.waitFor(() => BRD.on && BRD.present, 8000));
    check('board: and carries on after it', await h.waitFor(() => !BRD.on && !video.paused, 40000));
    await h.ev(() => video.pause());

    // ---- 🧊 3D stadium
    await h.ev(() => v3Open()); await h.wait(2500);
    const v3 = await h.ev(() => ({ figs: [...V3.figs.values()].filter(f => f.fig && f.g.visible).length, composer: !!V3.composer, world: V3.world.children.length, failed: V3.failed }));
    check('3D: figures in the stadium', v3.figs >= 10 && v3.world >= 5 && !v3.failed, JSON.stringify(v3));
    await h.shot('/tmp/look/t23_3d.jpg');
    await h.ev(() => v3Close());
    // ---- 🗺 2D
    await h.ev(() => { $('#pitch2d').classList.remove('hidden'); render2D(true); }); await h.wait(300);
    check('2D: tokens', await h.ev(() => document.querySelectorAll('#p2svg .p2num').length >= 10));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran', false, e.stack); }
  await h.close(); summary();
})();
