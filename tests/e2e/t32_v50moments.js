// 5.0: 🪄 what stands out – a free man between the lines, a gap, an overload, one against one, a high line, a run in
// behind, a press, found from the places of the players; nothing found where nothing is; stoppages left out; the list of a
// whole video, its clips, the graphics drawn with one click (and taken back with one undo), the palette and the 🎤 show.
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  fs.rmSync('/tmp/e2e/home_t32_v50moments', { recursive: true, force: true });
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p32', name: 'Moments' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(() => { $('[data-tab=matrix]').click(); MX.view = 'mom'; mxRender(); }); check('without tracking it says what it needs', await h.ev(() => /Auto-detect/.test($('#tab-matrix').textContent)));
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 }); video.pause(); config.general.awayName = 'England'; match.info.opponent = 'England';
      // a scene in metres: Home attacks the right goal; every place [x, y] or [x, y, speed towards the goal]
      window.scene = (home, away, ball, t0 = 2, t1 = 8, clear = true) => {
        if (clear) TR.tracks = []; const g = annGeo(4), put = (kind, team, p, gk, i) => { const tk = { id: uid(), kind, team, label: kind === 'ball' ? 'Ball' : gk ? 'GK' : (team === 'Home' ? 'H' : 'A') + (i + 1), num: '', color: '', points: [] }; for (let t = t0; t <= t1 + 1e-6; t += 0.25) { const q = annImg(g, p[0] + (p[2] || 0) * (t - 4), p[1]); tk.points.push({ t: Math.round(t * 1000) / 1000, x: q[0], y: q[1], src: 'manual', vis: 'v' }); } TR.tracks.push(tk); return tk.id; };
        const H = home.map((p, i) => put('player', 'Home', p, false, i)), A = away.map((p, i) => put('player', 'Away', p, i === 0, i)); if (ball) put('ball', 'Neutral', ball, false, 0); dataChanged(); return { H, A };
      };
      window.look = (t = 4) => mmLook(mmScene(t)).map(f => ({ k: f.kind, team: f.team, title: f.title, text: f.text, who: f.who, s: f.score }));
      window.BLOCK = [[103, 34], [90, 14], [90, 27], [90, 41], [90, 54], [72, 12], [72, 27], [72, 41], [72, 56], [60, 28], [60, 42]];
    }, { H: calH });
    // ---- one situation after another
    const free = await h.ev(() => { const s = scene([[62, 20], [81, 34], [91.5, 15], [91.5, 53], [73, 57]], BLOCK, [62.6, 20.4]); return { id: s.H[1], L: look() }; });
    const f0 = free.L.find(f => f.k === 'free'), g0 = free.L.find(f => f.k === 'gap'); check('a free man between the lines, and who', f0 && f0.who === free.id && /between the lines/.test(f0.title) && f0.team === 'Home', JSON.stringify(free.L)); check('the gap between the lines: 18 m, one in it', g0 && g0.team === 'Away' && /18 m|18\.0 m|17\.9|18\.1/.test(g0.text) && /1 of/.test(g0.text), g0 && g0.text);
    const none = await h.ev(() => { scene([[62, 20], [72.5, 28.5], [90.5, 16], [90.5, 52], [72.5, 55]], [[103, 34], [90, 14], [90, 27], [90, 41], [90, 54], [79, 12], [79, 27], [79, 41], [79, 56], [68, 24], [64, 21]], [62.6, 20.4]); return look(); }); check('a compact block with everybody marked: nothing', none.filter(f => f.k !== 'press').length === 0, JSON.stringify(none));
    const over = await h.ev(() => { scene([[80, 8], [84, 6], [78, 13], [60, 40]], [[103, 34], [90, 30], [91, 38], [90, 46], [83.5, 9.5], [78, 26], [77, 34], [77, 42], [79.5, 4.5], [66, 28], [66, 42]], [80.5, 8.3]); return look(); }), o0 = over.find(f => f.k === 'over'); check('more attackers than defenders round the ball: 3 v 2 on the left', o0 && /^3 v 2 on the left/.test(o0.title), JSON.stringify(over));
    const wing = await h.ev(() => { scene([[86, 5], [70, 30], [72, 50]], [[103, 34], [92, 30], [92, 38], [91, 48], [89, 8], [80, 28], [80, 36], [80, 46], [82, 56], [66, 28], [66, 42]], [86.4, 5.2]); return look(); }), w0 = wing.find(f => f.k === 'wing'); check('one against one on the wing', w0 && /on the left/.test(w0.title), JSON.stringify(wing));
    const high = await h.ev(() => { scene([[50, 30], [58, 20], [57, 45], [40, 34]], [[98, 34], [60, 14], [60, 27], [60, 41], [60, 54], [52, 12], [52, 27.5], [52, 41], [52, 56], [44, 28], [44, 42]], [50.4, 30.2]); return look(); }), h0 = high.find(f => f.k === 'high'); check('a high line and how much is behind it', h0 && h0.team === 'Away' && /45 m/.test(h0.text), JSON.stringify(high));
    const run = await h.ev(() => { const s = scene([[66, 30], [85, 40, 7], [70, 50]], [[103, 34], [88, 14], [88, 27], [88, 43], [88, 54], [76, 12], [76, 27], [76, 47], [76, 56], [64, 24], [64, 42]], [66.4, 30.2], 3, 5); return { id: s.H[1], L: look() }; }), r0 = run.L.find(f => f.k === 'behind'); check('a run in behind, with its speed', r0 && r0.who === run.id && /25 km\/h/.test(r0.text), JSON.stringify(run.L));
    const press = await h.ev(() => { scene([[30, 30], [24, 14], [26, 52], [50, 40]], [[98, 34], [66, 14], [66, 27], [66, 41], [66, 54], [50, 18], [48, 34], [50, 52], [34, 26], [35, 35], [30, 37]], [30.4, 30.2]); return look(); }), p0 = press.find(f => f.k === 'press'); check('a press: three round the ball', p0 && p0.team === 'Away' && /^3 of/.test(p0.text), JSON.stringify(press));
    // ---- the whole video: a free man for four seconds, then a stoppage with another one
    const scan = await h.ev(async () => { const go = p => [p[0], p[1], 0.8]; scene([[62, 20], [81, 34], [91.5, 15], [91.5, 53], [73, 57]].map(go), BLOCK.map((p, i) => i ? go(p) : p), [62.6, 20.4, 0.8], 2, 7); await mmScan(); const n = MM.found.map(f => [f.kind, f.a, f.b, f.score]); return { n, list: MX.list.length, rows: $$('#tab-matrix .mxclip').length, chips: $$('#tab-matrix [data-mmk]').length }; });
    check('going through the video: the moment once, from its beginning to its end', scan.n.filter(x => x[0] === 'free').length === 1 && scan.n.find(x => x[0] === 'free')[1] < 3.6 && scan.n.find(x => x[0] === 'free')[2] > 5.4, JSON.stringify(scan)); check('listed as clips with a chip per kind', scan.list === scan.n.length && scan.rows === scan.list && scan.chips >= 2, JSON.stringify(scan));
    check('a stoppage is left out', await h.ev(async () => { const keep = events.slice(); const mk = (id, codeId, code, t) => Object.assign({}, { id, codeId, code, t, start: t, end: t + 1, type: 'instant', team: 'Home', labels: {}, name: '', num: '', playerId: '', outcome: '', success: null, note: '', drawings: [] }); events.push(mk(901, 'foulc', 'Foul Committed', 0.2), mk(902, 'freekick', 'Free Kick', 9)); dataChanged(); await mmScan(); const n = MM.found.length; events.length = 0; keep.forEach(e => events.push(e)); dataChanged(); await mmScan(); return n === 0 && MM.found.length > 0; }));
    // ---- drawn with one click, taken back with one undo
    await h.ev(() => { video.currentTime = 4; }); await h.wait(700); const cards = await h.ev(() => $$('#tab-matrix [data-mmnow]').length); await page.click('#tab-matrix [data-mmnow="0"]'); await h.wait(300);
    const drawn = await h.ev(() => TR.anns.map(a => a.type)); check('✨ Draw: the graphics, a caption and a freeze', cards >= 2 && drawn.includes('stop') && drawn.includes('caption') && drawn.length >= 4, JSON.stringify([cards, drawn]));
    await h.ev(() => { document.activeElement && document.activeElement.blur(); History.undo ? History.undo() : undo(); }); await h.wait(200); check('one undo takes all of it back', await h.ev(() => TR.anns.length === 0), await h.ev(() => TR.anns.length));
    const all = await h.ev(() => { $('#mmAll').click(); const n = TR.anns.filter(a => a.type === 'stop').length, k = TR.anns.length; $('#mmAll').click(); return { n, m: MM.found.length, again: TR.anns.length === k }; }); check('🪄 Draw on all: one freeze per moment, never twice', all.n === all.m && all.again, JSON.stringify(all));
    await page.click('#mxPick'); await h.wait(300); check('→ playlist', await h.ev(() => plSource() === 'pick' && playlistItems().length === MM.found.length && /Free man/.test($('#plTable').textContent)));
    // ---- the palette and the show
    await h.ev(() => { TR.anns = []; video.currentTime = 4; annOpen(); }); await h.wait(500); await page.click('#annAuto'); await h.wait(300); check('🪄 in the palette lists them', await h.ev(() => Dlg.isOpen() && $$('#dlgBody [data-mmd]').length >= 2)); await page.click('[data-mmd="0"]'); await h.wait(300); check('… and draws the chosen one', await h.ev(() => !Dlg.isOpen() && TR.anns.some(a => a.type === 'stop')));
    await h.ev(() => { TR.anns = []; showOpen({ noFull: true }); }); await h.wait(500); await page.keyboard.press('w'); await h.wait(500); const s1 = await h.ev(() => TR.anns.map(a => a.type + (a.live ? '' : '!')).join()); await page.keyboard.press('w'); await h.wait(700); const s2 = await h.ev(() => TR.anns.map(a => a.type + (a.live ? '' : '!')).join());
    check('🪄 in the show: the strongest at once, W again the next one', s1 && s2 && !/!/.test(s1 + s2) && s1 !== s2, s1 + ' → ' + s2); await h.shot('/tmp/look/t32_show.jpg');
    const cap = await h.ev(() => { const H = annView.height, d = showDockH(H); return d > 20 && d < H * 0.4; }); check('the caption stands above the dock', cap); await h.ev(() => { TR.anns = []; showClose(); });
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
