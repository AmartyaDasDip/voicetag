// 4.4.4: tags without a player count for their team (Stats, report), the maps of tracking and the ball = tag location
// in the home team's attacking direction, and the match clock set from the clock on the screen (⏱ Clock = …)
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj27' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      config.general.homeName = 'Chelsea'; config.general.awayName = 'Liverpool';
      video.pause(); video.currentTime = 3.0;
    }, { H: calH });
    await h.wait(600);

    // ---- tags without a player
    await h.ev(() => {
      const mk = (codeId, team, outcomeId, extra = {}) => { const k = VOC.codesById[codeId], o = config.outcomes.find(x => x.id === outcomeId);
        events.push(Object.assign({ id: nextId++, codeId, code: k.name, type: 'instant', t: 2 + events.length, start: 0, end: 5, period: '1', playerId: '', team, num: '', name: '', pos: '', outcomeId: outcomeId || '', outcome: o ? o.name : '', success: o ? (o.type === 'pos' ? 1 : o.type === 'neg' ? 0 : null) : null, labels: {}, note: '', source: 'button', heard: '' }, extra)); };
      mk('pass', 'Home', 'succ'); mk('pass', 'Home', 'succ'); mk('pass', 'Home', 'unsucc'); mk('shot', 'Away', 'blocked');
      const p4 = config.players.find(p => String(p.num) === '4'); mk('pass', 'Home', 'succ', { playerId: p4.id, num: 4, pos: p4.pos });
      renderAll();
    });
    await h.ev(() => { document.querySelector('#rightTabs [data-tab="summary"]').click(); $('#sumTeam').value = 'Home'; renderSummary(); });
    let st = await h.ev(() => [...document.querySelectorAll('#sumTable tbody tr')].map(tr => [...tr.cells].map(td => td.textContent.replace(/\s+/g, ' ').trim()).join('|')));
    check('Stats: a row of Chelsea for the tags without a player', st.some(r => /^Chelsea · no player\|\|3 \(67%\)\|3$/.test(r)), JSON.stringify(st));
    check('Stats: the player row stays', st.some(r => /^#4 [^|]*\|[^|]*\|1 \(100%\)\|1$/.test(r)), JSON.stringify(st));
    check('Stats: the total counts both', st.some(r => /^Total\|\|4 \(75%\)\|4$/.test(r)), JSON.stringify(st));
    await h.ev(() => { $('#sumTeam').value = ''; renderSummary(); });
    st = await h.ev(() => [...document.querySelectorAll('#sumTable tbody tr')].map(tr => [...tr.cells].map(td => td.textContent.replace(/\s+/g, ' ').trim()).join('|')));
    check('Stats, both teams: Liverpool\'s shot in its own row', st.some(r => /^Liverpool · no player\|\|·\|1 \(0%\)\|1$/.test(r)), JSON.stringify(st));
    const rep = await h.ev(() => buildReportHTML());
    check('report: the opponent\'s shot without a player is counted', /<td>Shot<\/td><td>0<\/td><td>0<\/td><td><b>0<\/b><\/td><td>1 <small>\(0%\)<\/small><\/td>/.test(rep), (rep.match(/<td>Shot<\/td>.{0,160}/) || [''])[0]);

    // ---- the home team attacks to the left: the maps of tracking are turned like the tag locations
    const r = await h.ev(() => {
      const L = 105, W = 68, Hi = inv3(TR.cals[0].H), img = (X, Y) => { const q = applyH(Hi, X, Y); return { x: q[0], y: q[1] }; };
      const put = (o, X, Y) => { const tk = newTrack(o); for (let s = 0; s <= 8; s += 0.5) setPoint(tk, s, Object.assign({ src: 'manual' }, img(X, Y))); return tk; };
      put({ team: 'Home', label: 'GK' }, 100, 34);                  // the home keeper in the right goal → home attacks left
      for (let i = 0; i < 4; i++) put({ team: 'Home', label: 'H' + (i + 2) }, 70 + i * 4, 20 + i * 8);
      for (let i = 0; i < 4; i++) put({ team: 'Away', label: 'A' + (i + 2) }, 60 + i * 4, 18 + i * 9);
      const probe = put({ team: 'Home', label: 'H9' }, 80, 20);
      dataChanged && dataChanged();
      const d = dirInfo()['1'], hf = homeFrame(3, [10, 20]);
      const s = trackingSamples({ team: 'Home' }).filter(q => q.tk === probe);
      return { homeRight: d.Home, hf, x: s.length ? s[0].x : null, y: s.length ? s[0].y : null };
    });
    check('direction: the home keeper in the right goal → home attacks left', r.homeRight === false, JSON.stringify(r));
    check('homeFrame turns a position round the centre', Math.abs(r.hf[0] - 95) < 1e-6 && Math.abs(r.hf[1] - 48) < 1e-6, JSON.stringify(r.hf));
    check('tracking heat map sample in the home frame (80, 20 m → 23.8%, 70.6%)', r.x != null && Math.abs(r.x - 25 / 105 * 100) < 1.5 && Math.abs(r.y - 48 / 68 * 100) < 2.5, JSON.stringify(r));
    const bl = await h.ev(() => {
      const Hi = inv3(TR.cals[0].H), q = applyH(Hi, 30, 50); const b = newTrack({ kind: 'ball', team: 'Neutral', label: 'Ball' });
      for (let s = 0; s <= 8; s += 0.5) setPoint(b, s, { x: q[0], y: q[1], src: 'manual' });
      TR.settings.ballLoc = true; dataChanged && dataChanged();
      const ev = { id: nextId++, codeId: 'pass', code: 'Pass', type: 'instant', t: 4, start: 0, end: 8, team: 'Home', labels: {} }; events.push(ev);
      HOOKS.afterTag.forEach(f => f(ev)); return { x: ev.x, y: ev.y, src: ev.locSrc };
    });
    check('ball = tag location in the home frame (30, 50 m → 71.4%, 26.5%)', bl.src === 'ball' && Math.abs(bl.x - 75 / 105 * 100) < 1.5 && Math.abs(bl.y - 18 / 68 * 100) < 2.5, JSON.stringify(bl));

    // ---- ⏱ Clock = …
    await h.ev(() => { match.kickoffs = {}; match.ends = {}; video.currentTime = 3.0; renderAll(); });
    await h.wait(500);
    await h.ev(() => openMatchDialog()); await h.wait(300);
    check('Match: the Clock = … button', await h.ev(() => !!document.querySelector('[data-setc="1"]')));
    await page.click('[data-setc="1"]'); await h.wait(300);
    check('a question with the clock', await h.ev(() => Dlg.isOpen() && /Match clock/.test($('#dlgTitle').textContent)));
    await h.ev(() => { const i = $('#dlgBody input'); i.value = '25:42'; }); await page.click('#dlgFoot .primary'); await h.wait(500);
    const ck = await h.ev(() => ({ k: match.kickoffs['1'], clock: matchClock(3), min: matchMinute(3), cell: [...document.querySelectorAll('#dlgBody table.sq')][0].textContent }));
    check('the kick-off lies before the video', Math.abs(ck.k - (3 - 1542)) < 0.01, JSON.stringify(ck));
    check('the match clock now reads 25:42, the 26th minute', ck.clock === '25:42' && ck.min === '26', JSON.stringify(ck));
    check('the periods table says "before the video"', /before the video/.test(ck.cell), ck.cell.slice(0, 120));
    await h.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); shiftAll(2); });
    check('Sync shift keeps a kick-off before the video', Math.abs(await h.ev(() => match.kickoffs['1']) - (5 - 1542)) < 0.01);
    await h.ev(() => openMatchDialog()); await h.wait(300); await page.click('[data-setc="1"]'); await h.wait(300);
    await h.ev(() => { const i = $('#dlgBody input'); i.value = 'abc'; }); await page.click('#dlgFoot .primary'); await h.wait(400);
    check('a wrong time changes nothing', Math.abs(await h.ev(() => match.kickoffs['1']) - (5 - 1542)) < 0.01);
    await h.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); });
  } catch (e) { check('no error: ' + e.message, false); console.log(e.stack); }
  await h.close(); summary();
})();
