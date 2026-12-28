// 4.2: the analysis graphics – 👀 scanning, 🔀 pass options, 🔥 pressure, 🌓 cover shadow, 🧩 space control, 🥅 shot
// angle, 🧱 free kick, ▦ pitch grid, ⏱ timer, ☄ ball trail – made through the palette with the mouse; 👁 vision 2.0;
// the zone shapes (▢ rounded box) and the players inside a zone (3 v 2); options, 2D pitch, 3D bounds, typed
// commands, the saved video and the project file.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node t24_v42.js
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
const NEW = ['scan', 'passes', 'pressure', 'cover', 'space', 'shot', 'freekick', 'pitch', 'timer', 'balltrail'];
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj24' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      window.__toasts = []; const o = toast; window.toast = (m, k, ms) => { __toasts.push(m); return o(m, k, ms); };
      video.pause(); video.currentTime = 3; TR.settings.boxes = true;
    }, { H: calH });
    await h.wait(800);
    await h.ev(() => annOpen()); await h.ev(() => annSetTool('ring'));
    check('boxes on the picture', await h.waitFor(() => pickBoxes().length > 12, 40000));
    // every player of the picture tracked, the teams by shirt colour
    const nT = await h.ev(() => {
      const t = video.currentTime;
      pickBoxes().forEach((b, i) => { const tm = pickTeamGuess(b.shirt); const tk = newTrack({ team: tm, label: 'P' + (i + 1) }); const [x, y] = pickFeet(b); [-1.5, 0, 2, 4, 8].forEach(d => setPoint(tk, t + d, { x, y, src: 'manual' })); });
      annSetTool(null); return TR.tracks.filter(tk => tk.kind === 'player').length;
    });
    check('players tracked', nT > 15, nT);

    // ---- the palette: the analysis group, the zone shapes, all of it visible without scrolling
    const pal = await h.ev(() => { const bar = $('#annBar'), r = bar.getBoundingClientRect(); return { tools: [...$$('#annBar [data-ann]')].map(b => b.dataset.ann), shapes: [...$$('#annBar [data-zshape]')].map(b => b.dataset.zshape), sub: [...$$('#annBar .asub')].map(e => e.textContent), fits: bar.scrollHeight <= bar.clientHeight + 2, w: Math.round(r.width), h: Math.round(r.height) }; });
    check('palette: the 10 analysis tools', NEW.every(k => pal.tools.includes(k)), JSON.stringify(pal.tools));
    check('palette: 8 zone shapes with the rounded box, titled', pal.shapes.length === 8 && pal.shapes.includes('rounded') && pal.sub.some(s => /Zone shapes/.test(s)) && pal.sub.some(s => /Analysis/.test(s)), JSON.stringify(pal));
    check('palette: fits without scrolling', pal.fits, JSON.stringify(pal));
    await h.shot('/tmp/e2e/t24_palette.png');

    // screen points of a player (nearest track to a pitch spot) and of a pitch spot
    const player = m => h.ev(m => { const t = video.currentTime; let best = null, bd = 1e9; TR.tracks.forEach(tk => { if (tk.kind !== 'player') return; const p = annPos(tk, t); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - m[0], p.m[1] - m[1]); if (d < bd) { bd = d; best = { tk, p }; } }); const r = annView.getBoundingClientRect(); return best ? { id: best.tk.id, team: best.tk.team, x: r.left + best.p.x * r.width, y: r.top + (best.p.y - 0.012) * r.height } : null; }, m);
    const spot = m => h.ev(m => { const q = annImg(annGeo(video.currentTime), m[0], m[1]), r = annView.getBoundingClientRect(); return q ? { x: r.left + q[0] * r.width, y: r.top + q[1] * r.height } : null; }, m);
    const tool = async k => { await h.ev(k => annToolPage(k), k); await page.click(`#annBar [data-ann="${k}"]`); await h.wait(150); };
    const last = () => h.ev(() => { const a = TR.anns[TR.anns.length - 1]; return a ? JSON.parse(JSON.stringify(a)) : null; });
    const nAnn = () => h.ev(() => (TR.anns || []).length);
    const clickAt = async q => { await page.mouse.click(q.x, q.y); await h.wait(250); };

    // 👀 scan: a player, then where he faces
    const pS = await player([69.6, 53]);
    await tool('scan'); await clickAt(pS);
    check('scan: asks where he faces', await h.ev(() => !!(Ann.stage && Ann.stage.where)));
    await clickAt(await spot([58, 42]));
    let a = await last();
    check('scan: made, facing a spot on the pitch', a && a.type === 'scan' && a.tracks[0] === pS.id && a.pt && a.pt.m, JSON.stringify(a));
    // 🔀 pass options, 🔥 pressure, 🥅 shot: one click on a player
    for (const [k, m] of [['passes', [60.2, 43.6]], ['pressure', [60.9, 45.9]], ['shot', [69.6, 53]]]) {
      const p = await player(m); await tool(k); await clickAt(p); a = await last();
      check(`${k}: made from a click on the player`, a && a.type === k && a.tracks[0] === p.id, JSON.stringify(a));
    }
    // 🌓 cover shadow: the presser, then the player on the ball
    const pr = await player([61.4, 30]), bc = await player([59.9, 26.6]);
    await tool('cover'); await clickAt(pr); await clickAt(bc); a = await last();
    check('cover: presser and ball carrier', a && a.type === 'cover' && a.tracks.length === 2 && a.tracks[0] === pr.id && a.tracks[1] === bc.id, JSON.stringify(a));
    // 🧩 space, ▦ grid, 🧱 free kick: one click on the pitch
    await tool('space'); await clickAt(await spot([80, 20])); a = await last();
    check('space: made by a click', a && a.type === 'space', JSON.stringify(a));
    await tool('pitch'); await clickAt(await spot([80, 20])); a = await last();
    check('pitch grid: made, seen from the home team', a && a.type === 'pitch' && a.team === 'Home', JSON.stringify(a));
    await tool('freekick'); await clickAt(await spot([84, 40])); a = await last();
    check('free kick: where the ball lies', a && a.type === 'freekick' && a.pt && a.pt.m && Math.hypot(a.pt.m[0] - 84, a.pt.m[1] - 40) < 0.6, JSON.stringify(a));
    // ⏱ timer: a click where the clock goes, its text in the dialog
    await tool('timer');
    const vr = await h.ev(() => { const r = annView.getBoundingClientRect(); return { x: r.left + r.width * 0.85, y: r.top + r.height * 0.18 }; });
    await page.mouse.click(vr.x, vr.y);
    check('timer: asks for its text', await h.waitFor(() => Dlg.isOpen(), 5000));
    await page.keyboard.type('Counter-press'); await page.keyboard.press('Enter'); await h.wait(300);
    a = await last();
    check('timer: made at the click, with its text', a && a.type === 'timer' && a.text === 'Counter-press' && Math.abs(a.pos[0] - 0.85) < 0.01 && Math.abs(a.pos[1] - 0.18) < 0.01, JSON.stringify(a));
    // ☄ ball trail: not without a ball track, then with one
    const n0 = await nAnn();
    await tool('balltrail'); await clickAt(await spot([60, 40]));
    check('ball trail: refused without a ball track', (await nAnn()) === n0 && (await h.ev(() => __toasts.some(m => /No ball track/.test(m)))));
    await h.ev(() => { const t = video.currentTime, b = newTrack({ kind: 'ball', label: 'Ball' }), Hi = inv3(calAt(t).H); [[-1.6, 60.2, 43.6], [-1.2, 62.5, 48.5], [-0.8, 64.8, 53.4], [-0.4, 67, 58.1], [0, 69.2, 62.8], [1, 72, 60]].forEach(([d, X, Y]) => { const r = applyH(Hi, X, Y); setPoint(b, t + d, { x: r[0], y: r[1], src: 'manual' }); }); });
    await clickAt(await spot([60, 40])); a = await last();
    check('ball trail: made with a ball track', a && a.type === 'balltrail', JSON.stringify(a));
    // ▢ rounded zone with the players inside counted
    await h.ev(() => annToolPage('zone')); await page.click('#annBar [data-zshape="rounded"]'); await h.wait(150);
    const z0 = await spot([56, 34]), z1 = await spot([72, 50]);
    await page.mouse.move(z0.x, z0.y); await page.mouse.down(); await page.mouse.move((z0.x + z1.x) / 2, (z0.y + z1.y) / 2, { steps: 4 }); await page.mouse.move(z1.x, z1.y, { steps: 4 }); await page.mouse.up();
    check('rounded zone: asks for its text', await h.waitFor(() => Dlg.isOpen(), 5000));
    await page.keyboard.type('Overload'); await page.keyboard.press('Enter'); await h.wait(300);
    a = await last();
    check('rounded zone: made on the grass', a && a.type === 'zone' && a.shape === 'rounded' && a.zone && a.text === 'Overload', JSON.stringify(a));
    await h.ev(id => { const z = annById(id); z.opt = { count: true }; annChanged(); }, a.id);
    // 👁 vision 2.0 with the blind side
    const pv = await player([67.5, 37.8]), pt = await player([53.9, 39.6]);
    await tool('vision'); await clickAt(pv); await clickAt(pt); a = await last();
    check('vision: at a team-mate', a && a.type === 'vision' && a.tracks.length === 2, JSON.stringify(a));
    await h.ev(id => { annById(id).opt = { blind: true }; annChanged(); }, a.id);
    await h.ev(() => annSetTool(null));
    await h.shot('/tmp/e2e/t24_all.png');

    // ---- drawing: each one alone changes the picture; all together without errors; as in a saved video too
    const draw = await h.ev(async () => {
      await document.fonts.ready;
      const t = video.currentTime, W = 1280, H = 720, base = document.createElement('canvas'); base.width = W; base.height = H; const bx = base.getContext('2d'); bx.drawImage(video, 0, 0, W, H);
      const B = bx.getImageData(0, 0, W, H).data, all = TR.anns.slice(), out = {};
      const errs = []; const ce = console.error; console.error = (...x) => { errs.push(x.join(' ')); ce(...x); };
      const c = document.createElement('canvas'); c.width = W; c.height = H; const cx = c.getContext('2d', { willReadFrequently: true });
      for (const a of all) {
        TR.anns = [a]; cx.drawImage(base, 0, 0);
        const hits = []; drawAnnotations(cx, W, H, t, { frame: video, hits });
        const D = cx.getImageData(0, 0, W, H).data; let n = 0; for (let i = 0; i < D.length; i += 16) if (Math.abs(D[i] - B[i]) + Math.abs(D[i + 1] - B[i + 1]) + Math.abs(D[i + 2] - B[i + 2]) > 40) n++;
        out[a.type + (a.shape ? ':' + a.shape : '')] = { px: n * 4, hit: hits.length ? hits[0].shapes.length : 0 };
      }
      TR.anns = all; cx.drawImage(base, 0, 0); const nAll = drawAnnotations(cx, W, H, t, { frame: video });
      // as in a saved video: every one at several moments of its life
      Ann.exporting = { test: true };
      for (const dt of [0.05, 0.3, 0.8, 1.5, 2.5, 3.6]) all.forEach(a => { TR.anns = [a]; cx.drawImage(base, 0, 0); drawAnnotations(cx, W, H, a.t0 + dt, { frame: video }); });
      Ann.exporting = null; TR.anns = all;
      console.error = ce;
      return { out, nAll, n: all.length, errs };
    });
    NEW.concat(['vision', 'zone:rounded']).forEach(k => check(`draw: ${k} shows on the picture`, draw.out[k] && draw.out[k].px > 1500 && draw.out[k].hit > 0, JSON.stringify(draw.out[k])));
    check('draw: all together, every moment, no errors', draw.nAll === draw.n && !draw.errs.length, JSON.stringify({ nAll: draw.nAll, n: draw.n, errs: draw.errs.slice(0, 3) }));
    check('zone: players inside counted (score box)', (draw.out['zone:rounded'] || {}).hit >= 2, JSON.stringify(draw.out['zone:rounded']));

    // 4.4.3: what a player sees starts at his eyes: the tips of the vision cone and of the scan's look are over his feet
    // by his eye height (1.7 m at the upright scale there); his ring stays on the grass
    const eye = await h.ev(() => {
      const t = video.currentTime, W = 1280, H = 720, all = TR.anns.slice(), out = {}, G = annGround(t, W, H);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const cx = c.getContext('2d');
      for (const k of ['vision', 'scan']) {
        const a = all.find(x => x.type === k); TR.anns = [a]; const hits = [];
        cx.drawImage(video, 0, 0, W, H); drawAnnotations(cx, W, H, t, { frame: video, hits });
        const P = gpt(G, annPos(annTrack(a.tracks[0]), t)), s = g2s(G, P[0], P[1]), u = gUpScale(G, P[0], P[1]);
        const tips = (hits[0] ? hits[0].shapes : []).filter(x => x.k === 'poly').map(x => x.P[0]);
        const best = tips.map(q => ({ up: (s[1] - q[1]) / u, dx: Math.abs(q[0] - s[0]) / u })).sort((x, y) => Math.abs(x.up - EYE_H) - Math.abs(y.up - EYE_H))[0] || null;
        out[k] = { best, n: tips.length, pic: c.toDataURL('image/jpeg', 0.9) };
      }
      TR.anns = all;
      return out;
    });
    ['vision', 'scan'].forEach(k => {
      const b = eye[k] && eye[k].best; if (eye[k] && eye[k].pic) { fs.writeFileSync(`/tmp/look/t24_eye_${k}.jpg`, Buffer.from(eye[k].pic.split(',')[1], 'base64')); delete eye[k].pic; }
      check(`${k}: starts at his eyes (1.7 m over his feet)`, b && Math.abs(b.up - 1.7) < 0.15 && b.dx < 0.3, JSON.stringify(eye[k]));
    });

    // ---- the numbers behind them
    const nums = await h.ev(() => {
      const t = video.currentTime, find = k => TR.anns.find(a => a.type === k), S = { t, G: annGround(t, 1280, 720), a: find('passes') };
      const pa = find('passes'), tk = annTrack(pa.tracks[0]), lanes = anPassLanes(S, annPos(tk, t).m, tk);
      const fk = find('freekick'), { L, W } = pitchDims(), gx = fk.pt.m[0] < L / 2 ? 0 : L, goal = { x: gx, c: [gx, W / 2], p1: [gx, W / 2 - 3.66], p2: [gx, W / 2 + 3.66] };
      const free = anShot(fk.pt.m, goal, []), wall = anShot(fk.pt.m, goal, [{ m: [fk.pt.m[0] + 9.15, fk.pt.m[1]], w: 1.5 }]);
      const cells = anSpaceCells(S, anPlayers(S), 0), area = cells.reduce((s, c) => s + c.A, 0);
      const plan = anScanPlan({ t0: 0, t1: 4 }, 3);
      return { lanes: lanes.map(l => l.state), states: [...new Set(lanes.map(l => l.state))], freeOpen: free.open, wallOpen: wall.open, angle: free.angle, dist: free.dist, area, LW: L * W, plan };
    });
    check('passes: lanes judged open / tight / cut', nums.lanes.length >= 4 && nums.states.length >= 2, JSON.stringify(nums.lanes));
    check('free kick: open goal 100 %, a wall blocks part of it', nums.freeOpen > 0.99 && nums.wallOpen < 0.9 && nums.angle > 10 && Math.abs(nums.dist - Math.hypot(105 - 84, 34 - 40)) < 0.1, JSON.stringify(nums));
    check('space: the cells cover the whole pitch', Math.abs(nums.area - nums.LW) < nums.LW * 0.002, `${nums.area} of ${nums.LW}`);
    check('scan: the checks follow one another', nums.plan.every((p, i) => !i || p.s >= nums.plan[i - 1].s + nums.plan[i - 1].d - 1e-9), JSON.stringify(nums.plan));

    // ---- ⚙ options of the new kinds
    const pop = await h.ev(() => {
      const r = {}; ['scan', 'passes', 'pressure', 'cover', 'space', 'shot', 'freekick', 'pitch', 'timer', 'balltrail', 'vision'].forEach(k => { const a = TR.anns.find(x => x.type === k); annSelect(a.id); annStylePop(a); r[k] = $$('#annPop [data-aopt]').length; });
      $('#annPop').classList.add('hidden');
      return { r, want: Object.fromEntries(Object.keys(r).map(k => [k, ANN_OPTS[k].length])) };
    });
    check('options: every new kind has its ⚙ panel', Object.keys(pop.r).every(k => pop.r[k] === pop.want[k] && pop.r[k] > 0), JSON.stringify(pop));
    const ch = await h.ev(() => {
      const p = TR.anns.find(x => x.type === 'pitch'); annSelect(p.id); annStylePop(p);
      const sel = $('#annPop [data-aopt="team"]'); sel.value = 'Away'; sel.onchange();
      const g = $('#annPop [data-aopt="grid"]'); g.value = 'zones18'; g.onchange();
      const ps = TR.anns.find(x => x.type === 'passes'); annSelect(ps.id); annStylePop(ps);
      const sh = $('#annPop [data-aopt="show"]'); sh.value = 'best'; sh.onchange();
      $('#annPop').classList.add('hidden');
      return { team: p.team, grid: p.opt && p.opt.grid, show: ps.opt && ps.opt.show };
    });
    check('options: grid seen from the away team, 18 zones; only the best pass', ch.team === 'Away' && ch.grid === 'zones18' && ch.show === 'best', JSON.stringify(ch));

    // ---- the 2D pitch, the 3D view's ground, typed commands
    const more2 = await h.ev(NEWK => {
      const t = video.currentTime, svg = {}; TR.anns.forEach(a => { if (NEWK.includes(a.type) && a.type !== 'timer') svg[a.type] = annSvgPlus(a, t, 1, '#ffd23b').length; });
      const b = a3GroundBounds(TR.anns, t);
      const c1 = annCommand('space control'), c2 = annCommand('pitch grid');
      return { svg, b, c1, c2, last2: TR.anns.slice(-2).map(a => a.type) };
    }, NEW);
    check('2D pitch: every new kind drawn', NEW.filter(k => k !== 'timer').every(k => more2.svg[k] > 30), JSON.stringify(more2.svg));
    check('3D: the ground covers the new kinds', more2.b && more2.b[0] <= 1 && more2.b[2] >= 104, JSON.stringify(more2.b));
    check('typed: “space control”, “pitch grid”', more2.c1 && more2.c1.ok && more2.c2 && more2.c2.ok && more2.last2.join() === 'space,pitch', JSON.stringify(more2));
    const say = await h.ev(() => [annCommand('pressure ' + trackLabel(TR.tracks.find(tk => tk.kind === 'player')).toLowerCase()), ANN_SAY.some(c => c.type === 'passes'), ANN_GRAMMAR_OPEN.includes('pressure')]);
    check('spoken: pressure / passing options words known', say[1] && say[2], JSON.stringify(say));

    // ---- 3D: the vision cone and the scan's look at eye height, their rings on the grass
    await h.ev(() => { window.__all24 = TR.anns.slice(); TR.anns = TR.anns.filter(x => x.type === 'vision' || x.type === 'scan'); annChanged(); });
    await page.click('#btn3D'); await h.wait(4500);
    const e3 = await h.ev(() => {
      v3Anns(video.currentTime);
      const px = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 30) n++; return n; };
      const ey = A3.eye, gr = A3.ground;
      return { eye: !!(ey && ey.mesh.visible), y: ey && ey.mesh.position.y, nEye: ey ? px(ey.c) : 0, ground: !!(gr && gr.mesh.visible), nGround: gr ? px(gr.c) : 0 };
    });
    check('3D: what they see is laid at eye height, their rings on the grass', e3.eye && Math.abs(e3.y - 1.7) < 0.01 && e3.nEye > 2000 && e3.ground && e3.nGround > 500, JSON.stringify(e3));
    await h.shot('/tmp/look/t24_3d_eye.png');
    await page.click('#p3close'); await h.wait(600);
    await h.ev(() => { TR.anns = window.__all24; annChanged(); });
    // ---- the saved video with the new graphics
    await h.save('/tmp/e2e/proj24/ann42.mp4');
    const res = await h.ev(() => annRender(2.0, 4.0, { size: 720, sound: false }));
    check('saved video with the new graphics', res && res.ok && fs.existsSync(res.file) && fs.statSync(res.file).size > 10000, JSON.stringify(res));

    // ---- the project file keeps them
    await h.ev(() => { markDirty(); autosave(); }); await h.wait(2500);
    const pf = JSON.parse(fs.readFileSync('/tmp/e2e/proj24/Test/project.tactiq', 'utf8'));
    const anns = (pf.tracking && pf.tracking.anns) || [];
    check('project file: the new kinds saved', NEW.every(k => anns.some(x => x.type === k)) && anns.some(x => x.type === 'timer' && x.pos && x.text === 'Counter-press') && anns.some(x => x.type === 'zone' && x.shape === 'rounded'), JSON.stringify(anns.map(x => x.type)));

    check('no errors', h.errors.length === 0, h.errors.join(' | '));
    const bad = await h.ev(() => __toasts.filter(m => /did not work|could not|needs the pitch/.test(m)));
    check('no failure messages', bad.length === 0, bad.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
