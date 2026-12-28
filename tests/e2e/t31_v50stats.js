// 5.0: ▦ matrix (counts, filters, minutes, cells → clips → playlist / saved clips / Excel), 🔎 sequences, momentum, xG,
// the match report with both and the 👤 player report; and the kits of the AI: measured against the grass, tracks cut
// where the kit changes for good, the pieces of a run with the same two groups, who is who by the new measure.
const { launch, check, summary, makeProject, REPO } = require('./harness');
const fs = require('fs'), near = (a, b, e) => Math.abs(a - b) <= e;
const trk = require(REPO + '/engine/track.js'), det = require(REPO + '/engine/detect.js');
(async () => {
  fs.rmSync('/tmp/e2e/home_t31_v50stats', { recursive: true, force: true });
  // ================================================================= the engine, without the window
  {
    // a player drawn on grass that changes from sun to shade: the same shirt must measure the same, another one not
    const W = 200, H = 120, pic = (grass, shirt, shorts) => { const b = Buffer.alloc(W * H * 3); for (let i = 0; i < W * H; i++) { b[i * 3] = grass[0]; b[i * 3 + 1] = grass[1]; b[i * 3 + 2] = grass[2]; } for (let y = 40; y < 80; y++) for (let x = 95; x < 105; x++) { const c = y < 60 ? shirt : y < 67 ? shorts : grass; const i = (y * W + x) * 3; b[i] = c[0]; b[i + 1] = c[1]; b[i + 2] = c[2]; } return b; };
    const box = [90, 36, 20, 46], sun = [90, 130, 40], shade = [45, 66, 22], k = (g, s, p, f = 1) => det.kitOf(pic(g, s.map(v => v * f), p.map(v => v * f)), W, H, box);
    const red1 = k(sun, [170, 30, 45], [170, 30, 45]), red2 = k(shade, [170, 30, 45], [170, 30, 45], 0.5), blue = k(sun, [40, 60, 160], [40, 60, 160]), white = k(sun, [225, 228, 230], [30, 30, 40]);
    check('kit: the same shirt in the sun and in the shade', trk.kitDist(red1, red2) < 35, trk.kitDist(red1, red2).toFixed(1)); check('kit: red, blue and white are far apart', trk.kitDist(red1, blue) > 80 && trk.kitDist(red1, white) > 60 && trk.kitDist(blue, white) > 60, [trk.kitDist(red1, blue), trk.kitDist(red1, white), trk.kitDist(blue, white)].map(v => v.toFixed(0)).join(' '));
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, noisy = q => ({ shirt: q.shirt, shorts: q.shorts, f: q.f.map(v => v + (rnd() - 0.5) * 0.12), q: q.q && q.q.map(v => v + (rnd() - 0.5) * 0.12) });
    const mk = (id, parts) => { const P = []; let f = 0; parts.forEach(([q, n]) => { for (let i = 0; i < n; i++) P.push({ frame: f++, box: [100 + f, 50, 10, 30], conf: 0.8, kit: noisy(q) }); }); return { id, points: P, hits: P.length }; };
    const T = [mk(1, [[red1, 60]]), mk(2, [[red1, 40], [blue, 50]]), mk(3, [[blue, 80]]), mk(4, [[blue, 30], [red1, 5], [blue, 40]]), mk(5, [[white, 70]]), mk(6, [[red1, 90]]), mk(7, [[blue, 90]])], C = trk.cutAtKitChange(T);
    check('a track that goes on in another kit is cut there', C.length === 8 && C.some(t => near(t.points.length, 39, 2) && t.split) && C.some(t => near(t.points.length, 49, 2) && t.split), C.map(t => t.points.length).join(' ')); check('… a moment behind an opponent is not', C.some(t => t.id === 4 && t.points.length === 75));
    const cl = trk.teamClusters(C), tm = C.map(t => trk.assignTeam(trk.trackKit(t.points), cl).team); check('two teams and neither', new Set(tm.filter(x => x !== 'other')).size === 2 && tm.filter(x => x === 'other').length === 1, tm.join(' '));
  }
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p31', name: 'Stats', home: 'Barnet', away: 'Visitors' }));
    // a match of tags with known numbers. The video is short: the clock says it starts in the 10th minute, the second half from 30 s
    await h.ev(() => {
      match.kickoffs['1'] = -540; match.ends['1'] = 25; match.kickoffs['2'] = 30; events = []; const P = config.players.filter(p => (p.team || 'Home') === 'Home');
      const T = (code, t, o = {}) => { const c = VOC.codesById[code]; const e = tagInstant(c, t, { source: 'button' }) || events[events.length - 1]; const ev = events[events.length - 1]; ev.t = t; ev.start = Math.max(0, t - 2); ev.end = t + 2; ev.team = o.team || 'Home'; if (o.p != null) setPlayer(ev, P[o.p]); else clearPlayer(ev); ev.success = o.s; ev.outcomeId = o.out || ''; ev.outcome = o.out ? VOC.outcomesById[o.out].name : ''; if (o.x != null) { ev.x = o.x; ev.y = o.y; } if (o.lab) ev.labels = o.lab; void e; return ev; };
      T('pass', 1, { p: 5, s: 1, x: 40, y: 50 }); T('pass', 2, { p: 5, s: 0, x: 60, y: 20 }); T('pass', 3, { p: 6, s: 1, x: 70, y: 80 }); T('pass', 35, { p: 6, s: 1 });
      T('recovery', 5, { p: 5 }); T('shot', 12, { p: 10, s: 1, out: 'ont', x: 90, y: 50, lab: { Zone: 'Final Third' } }); T('recovery', 40, { p: 6 }); T('turnover', 20, { p: 6 }); T('shot', 32, { team: 'Away', s: 0, out: 'offt', x: 10, y: 60 }); T('recovery', 44, { p: 5 }); T('shot', 47, { p: 10, s: 1, out: 'goal', x: 95, y: 48 }); T('goal', 48, { p: 10 }); T('pass', 45, { team: 'Away', s: 1 });
      renderAll();
    });
    // ---- matrix
    await page.click('[data-tab=matrix]'); await h.wait(250);
    const cell = (r, c) => h.ev(([r, c]) => { const T = MX.T, rr = T.rows.find(x => x.n.includes(r)), cc = T.cols.find(x => x.n === c); return rr && cc ? T.cell(rr, cc).length : -1; }, [r, c]);
    const names = await h.ev(() => { const P = config.players.filter(p => (p.team || 'Home') === 'Home'); return [5, 6, 10].map(i => mxWho({ name: P[i].name, num: P[i].num, pos: P[i].pos })); });
    check('matrix: players × codes', await cell(names[0], 'Pass') === 2 && await cell(names[1], 'Pass') === 2 && await cell(names[2], 'Shot') === 2 && await cell('Visitors – no player', 'Shot') === 1, JSON.stringify(await h.ev(() => MX.T.rows.map(r => [r.n, r.list.length]))));
    await page.selectOption('[data-mx=val]', 'pct'); check('success %', await h.ev(n => { const tr = [...$$('table.mx tbody tr')].find(t => t.textContent.includes(n)); return tr.textContent.includes('50%'); }, names[0])); await page.selectOption('[data-mx=val]', 'count');
    await page.selectOption('[data-mx=per]', '2'); check('only the second half', await cell(names[1], 'Pass') === 1 && await cell(names[0], 'Pass') === -1 || await h.ev(() => MX.T.rows.reduce((s, r) => s + r.list.length, 0)) === 7, await h.ev(() => MX.T.rows.reduce((s, r) => s + r.list.length, 0))); await page.selectOption('[data-mx=per]', '');
    await page.fill('[data-mx=from]', '45'); await page.press('[data-mx=from]', 'Enter'); await h.ev(() => { const i = $('[data-mx=from]'); i.dispatchEvent(new Event('change', { bubbles: true })); }); check('minutes of the match clock', await h.ev(() => mxFiltered().length === 7), await h.ev(() => mxFiltered().length)); await h.ev(() => { MX.from = ''; mxRender(); });
    await page.selectOption('[data-mx=rows]', 'third'); await page.selectOption('[data-mx=cols]', 'team'); check('thirds seen by each team', await cell('Final third', 'Visitors') === 1 && await cell('Final third', 'Barnet') === 3, JSON.stringify(await h.ev(() => MX.T.rows.map(r => [r.n, r.list.length])))); await page.selectOption('[data-mx=rows]', 'lab:Zone'); check('a label group as rows', await cell('Final Third', 'Barnet') === 1);
    await h.ev(() => { MX.rows = 'player'; MX.cols = 'code'; mxRender(); }); await page.click('#mxSwap'); check('⇄ swaps rows and columns', await h.ev(() => MX.rows === 'code' && MX.cols === 'player')); await page.click('#mxSwap');
    await h.ev(() => { const T = MX.T, c = T.cols.find(x => x.n === 'Shot'); [...$$('[data-mxc]')].find(x => x.dataset.mxc === '*\u0001' + c.k).click(); }); check('a column: its clips', await h.ev(() => MX.list.length === 3 && $$('.mxclip').length === 3));
    await h.ev(() => { const T = MX.T, c = T.cols.find(x => x.n === 'Turnover'), el = [...$$('[data-mxc]')].find(x => x.dataset.mxc === '*\u0001' + c.k); el.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })); }); check('Ctrl+click adds', await h.ev(() => MX.list.length === 4));
    await page.click('#mxPick'); await h.wait(300); check('➜ Playlist: these clips stand there', await h.ev(() => plSource() === 'pick' && playlistItems().length === 4 && !$('#tab-playlist').classList.contains('hidden') && /Shot/.test($('#plCodes').textContent)));
    await page.click('[data-tab=matrix]'); await page.click('#mxSave'); check('✂ saved clips', await h.ev(() => clips.length === 4 && clips[0].name.includes('Shot')));
    await h.save('/tmp/e2e/p31/m.xlsx'); await page.click('#mxXls'); await h.wait(700); check('⬇ Excel file', fs.existsSync('/tmp/e2e/p31/m.xlsx') && fs.readFileSync('/tmp/e2e/p31/m.xlsx').slice(0, 2).toString() === 'PK');
    // ---- sequences
    const sq = await h.ev(() => { const f = (steps, not) => { const r = mxSequences(steps); return [r.length, r.filter(x => x.chain).length]; }; return { won: f([{ code: 'recovery' }, { code: 'shot', rel: 'same', sec: 15 }]), won5: f([{ code: 'recovery' }, { code: 'shot', rel: 'same', sec: 5 }]), lost: f([{ code: 'turnover' }, { code: 'shot', rel: 'other', sec: 15 }]), three: f([{ code: 'recovery' }, { code: 'shot', rel: 'same', sec: 15 }, { code: 'goal', rel: 'same', sec: 5 }]), ok: f([{ code: 'pass', out: '+' }, { code: 'recovery', rel: 'any', sec: 10 }]) }; });
    check('ball won → shot within 15 s: 3 of 3; within 5 s: 1', sq.won.join() === '3,3' && sq.won5.join() === '3,1', JSON.stringify(sq)); check('ball lost → their shot', sq.lost.join() === '1,1'); check('three steps', sq.three.join() === '3,2'); check('only successful passes first', sq.ok[0] === 4, sq.ok.join());
    await h.ev(() => { MX.view = 'seq'; mxRender(); }); await page.click('[data-mxp="0"]'); await h.wait(150); check('an example fills the steps and lists the clips', await h.ev(() => MX.list.length === 3 && /3/.test($('.mxbig').textContent) && MX.list[0].code === 'Ball Recovery → Shot' && MX.list[0].end >= 14)); await h.ev(() => { startPlaylist(MX.list, 1); }); await h.wait(300); check('… and they play', await h.ev(() => PL.active && PL.queue.length === 3)); await h.ev(() => plStop());
    // ---- xG and momentum
    const xg = await h.ev(() => { const L = 105, W = 68, at = (dx, dy, o = {}) => xgOf(Object.assign({ codeId: 'shot', code: 'Shot', team: 'Home', x: 100 - dx / L * 100, y: 50 + dy / W * 100 }, o)); return { m11: at(11, 0), m6: at(6, 0), m25: at(25, 0), wide: at(5, 15), head: at(11, 0, { note: 'header' }), pen: at(11, 0, { labels: { Type: 'Penalty' } }), away: xgOf({ codeId: 'shot', code: 'Shot', team: 'Away', x: 11 / L * 100, y: 50 }), none: xgOf({ codeId: 'shot', code: 'Shot', team: 'Home' }), H: shotList('Home').map(s => [s.goal, +s.xg.toFixed(3)]), A: shotList('Away').length }; });
    check('xG falls with the distance and the angle', xg.m6 > 0.25 && xg.m6 > xg.m11 && xg.m11 > 0.11 && xg.m11 < 0.26 && xg.m25 < 0.05 && xg.wide < 0.12 && xg.head < xg.m11 * 0.5 && xg.pen === 0.79, JSON.stringify(xg)); check('the away team shoots at the other goal', near(xg.away, xg.m11, 0.002)); check('no place, no number', xg.none === null); check('a goal tagged twice is one shot', xg.H.length === 2 && xg.H[1][0] === true && xg.H[0][0] === false && xg.A === 1, JSON.stringify(xg.H));
    await page.click('[data-tab=summary]'); await h.wait(300); check('Stats: momentum and xG charts', await h.ev(() => $$('#storyBox svg.story').length === 2 && /Barnet/.test($('#storyBox').textContent) && !!$('#storyBox circle[data-story]')), await h.ev(() => $$('#storyBox svg.story').length));
    check('momentum: home on top at the goal, the other half has no gap', await h.ev(() => { const M = momentum(), i = Math.floor(M.X.at(47) / M.w); return M.net[Math.min(M.n - 1, i)] > 0 && Math.abs(M.X.len - (25 + (M.X.S[1].b - 30))) < 0.01; }));
    check('match report with both', await h.ev(() => { const t = buildReportHTML(); return /Momentum/.test(t) && /Expected goals/.test(t) && /1 – 0/.test(t); }));
    // ---- player report
    const rep = await h.ev(() => { const P = config.players.filter(p => (p.team || 'Home') === 'Home'); const t = playerReportHTML([P[10].id, P[5].id]); return { pages: (t.match(/<section class="page/g) || []).length, goal: /1 ⚽/.test(t), pass: /50%/.test(t), one: reportPlayers().length, len: t.length }; });
    check('👤 player report: a page per player with his numbers', rep.pages === 2 && rep.goal && rep.pass && rep.one === 3, JSON.stringify(rep));
    await h.save('/tmp/e2e/p31/players.pdf'); h.ev(() => $('#btnPlayerReport').click()); await h.waitFor(() => Dlg.isOpen(), 4000); await h.ev(() => $('#dlgFoot .primary').click()); await h.waitFor(() => true, 200); for (let i = 0; i < 40 && !fs.existsSync('/tmp/e2e/p31/players.pdf'); i++) await h.wait(250); check('… saved as a PDF', fs.existsSync('/tmp/e2e/p31/players.pdf') && fs.statSync('/tmp/e2e/p31/players.pdf').size > 20000);
    // ---- the AI import
    const ai = await h.ev(() => {
      const red = { f: [0.25, -0.05, 0.1], q: [0.25, -0.05, 0.1] }, blue = { f: [-0.05, 0.3, -0.1], q: [-0.05, 0.3, -0.1] }, d = kitMeasure(red, blue), pts = [{ t: 0, x: 0.5, y: 0.5 }, { t: 1, x: 0.5, y: 0.5 }];
      // the pieces of a run: the second one has its groups the other way round
      const r = (k1, k2, off) => ({ ok: true, kits: [k1, k2], kitCut: 50, clusters: [[1, 1, 1], [1, 1, 1]], tracks: [{ id: 1, team: 'A', kit: k1, points: pts }, { id: 2, team: 'B', kit: k2, points: pts }], ball: [], camera: [], meta: { frames: 1, seconds: 1, start: off, duration: 1 } }); return { d, r1: r(red, blue, 0), r2: r(blue, red, 5) };
    });
    check('the window measures kits like the engine', near(ai.d, trk.kitDist({ shirt: [1, 1, 1], f: [0.25, -0.05, 0.1], q: [0.25, -0.05, 0.1] }, { shirt: [1, 1, 1], f: [-0.05, 0.3, -0.1], q: [-0.05, 0.3, -0.1] }), 0.01), ai.d.toFixed(1));
    const comb = await h.ev(({ r1, r2 }) => aiJoin([r1, r2], [[0, 1], [5, 6]], { start: 0, duration: 6 }).tracks.map(t => t.team).join(''), ai);
    check('the pieces of a run keep the same two groups', comb === 'ABBA', comb);
    check('a picked player gets the team of his kit', await h.ev(() => { TR.tracks = []; const red = { f: [0.25, -0.05, 0.1], q: null }, blue = { f: [-0.05, 0.3, -0.1], q: null }; [['Home', blue], ['Home', blue], ['Away', red], ['Away', red]].forEach(([t, k]) => { const tk = newTrack({ team: t, label: 'x' }); tk.ai = { kit: k, colour: [90, 90, 90] }; }); return pickTeamGuess([90, 90, 90], red) === 'Away' && pickTeamGuess([90, 90, 90], blue) === 'Home' && pickTeamGuess([90, 90, 90], { f: [0.0, -0.6, 0.9], q: null }) === 'Neutral'; }));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
