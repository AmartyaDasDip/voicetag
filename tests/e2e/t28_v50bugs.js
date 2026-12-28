// 5.0: the faults found in the full check – work that could be lost (another video or another match opened while a
// project is open, a new project from an open one, settings changed in a project), undo of a drawing, the clock after
// the end of a period, goals counted twice, the team in the XML, files open in Excel, clips at the end of the video …
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
(async () => {
  fs.rmSync('/tmp/e2e/home_t28_v50bugs', { recursive: true, force: true });
  const h = await launch(); const page = h.page;
  const dlgBtn = async re => { await h.waitFor(() => Dlg.isOpen(), 5000); return h.ev(r => { const b = [...document.querySelectorAll('#dlg button')].find(x => new RegExp(r).test(x.textContent)); if (b) b.click(); return !!b; }, re); };
  try {
    // ---- match A and match B as projects
    check('project A', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p28a', name: 'Match A', home: 'AAA', away: 'BBB' }));
    await h.ev(() => { ['pass', 'shot', 'goal'].forEach((id, i) => tagInstant(VOC.codesById[id], 1 + i, { source: 'button' })); });
    await h.ev(() => saveProject(false)); await h.wait(400);
    const fA = await h.ev(() => project.file);
    check('A saved with 3 tags', J(fA).events.length === 3);

    // ---- another video while A is open
    await h.open('/tmp/clips/c1.mp4'); h.ev(() => openVideo()); await h.waitFor(() => Dlg.isOpen(), 8000);
    check('opening another video in a project asks what it is', await h.ev(() => document.querySelectorAll('#dlgBody [data-vu]').length === 3));
    await h.ev(() => $('#dlgX').click()); await h.wait(400);
    check('cancel changes nothing', await h.ev(() => events.length === 3 && videoInfo.name === 'c0.mp4' && !!project.file));
    await h.open('/tmp/clips/c1.mp4'); h.ev(() => openVideo()); await h.waitFor(() => Dlg.isOpen(), 8000);
    await h.ev(() => document.querySelector('#dlgBody [data-vu="quick"]').click()); await h.waitFor(() => videoInfo.name === 'c1.mp4' && video.readyState >= 2, 15000);
    check('quick session: empty, no project', await h.ev(() => events.length === 0 && !project.file));
    await h.ev(() => { tagInstant(VOC.codesById.pass, 1, { source: 'button' }); }); await h.wait(700);
    check('A’s file still has its 3 tags and its video', J(fA).events.length === 3 && J(fA).video.name === 'c0.mp4', J(fA).events.length + ' ' + J(fA).video.name);
    // the same match in a better copy: the tags stay
    await h.ev(f => openProjectFile(f), fA); await h.waitFor(() => project.file && events.length === 3 && video.readyState >= 2, 15000);
    await h.open('/tmp/clips/c2.mp4'); h.ev(() => openVideo()); await h.waitFor(() => Dlg.isOpen(), 8000);
    await h.ev(() => document.querySelector('#dlgBody [data-vu="keep"]').click()); await h.waitFor(() => videoInfo.name === 'c2.mp4', 15000); await h.wait(500);
    check('“the same match”: the tags stay, the project changed', await h.ev(() => events.length === 3 && !!project.file && dirty));
    await h.ev(() => writeProjectFile(true)); check('… and the project has the new video', J(fA).video.name === 'c2.mp4' && J(fA).events.length === 3);

    // ---- a new project from an open one starts empty
    await h.ev(() => { tagInstant(VOC.codesById.pass, 4, { source: 'button' }); });   // not saved yet
    await h.ev(() => showDashboard());
    check('project B', await makeProject(h, { video: '/tmp/clips/c1.mp4', dir: '/tmp/e2e/p28b', name: 'Match B', home: 'CCC', away: 'DDD' }));
    await h.wait(500);
    check('B starts without A’s tags', await h.ev(() => events.length === 0 && project.info.name === 'Match B'), await h.ev(() => events.length));
    check('A was saved before it was closed (4 tags)', J(fA).events.length === 4, J(fA).events.length);
    await h.ev(() => { for (let i = 0; i < 7; i++) tagInstant(VOC.codesById.shot, 1 + i * 0.5, { source: 'button' }); });
    await h.ev(() => writeProjectFile(true)); const fB = await h.ev(() => project.file);
    check('B saved with 7 tags', J(fB).events.length === 7);

    // ---- Season → open match A while B is open
    await h.ev(f => openProjectFromSeason(f), fA); await h.waitFor(() => events.length === 4, 15000); await h.wait(600);
    check('Season → Open: the project is A now', await h.ev(f => project.file === f && project.info.name === 'Match A', fA));
    await h.ev(() => { tagInstant(VOC.codesById.pass, 1, { source: 'button' }); }); await h.ev(() => writeProjectFile(true)); await h.wait(200);
    check('A has 5 tags, B its 7', J(fA).events.length === 5 && J(fB).events.length === 7, J(fA).events.length + ' / ' + J(fB).events.length);
    const sid = J(fB).events[2].id;
    await h.ev(({ f, id }) => openProjectFromSeason(f, id), { f: fB, id: sid }); await h.waitFor(() => events.length === 7, 15000); await h.wait(900);
    check('Season → a clip of B: B opened, the tag selected', await h.ev(({ f, id }) => project.file === f && target.id === id, { f: fB, id: sid }));
    check('the season keeps no tracking data', await h.ev(() => Object.values(Season.data).every(p => !p.tracking && !p.clips)));

    // ---- settings changed in a project are saved with it
    await h.ev(() => { video.pause(); dirty = false; openSettings('players'); }); await h.wait(300);
    await h.ev(() => { draft.players.push({ id: 'pX', team: 'Home', num: 77, name: 'New Man', pos: 'Winger', say: 'new man', hotkey: '' }); $('#setSave').click(); }); await h.wait(300);
    check('settings saved: the project is marked changed', await h.ev(() => dirty === true));
    await h.ev(() => writeProjectFile(true)); await h.ev(f => openProjectFile(f), fA); await h.waitFor(() => events.length === 5, 15000);
    await h.ev(f => openProjectFile(f), fB); await h.waitFor(() => events.length === 7, 15000); await h.wait(300);
    check('the new player is there after reopening', await h.ev(() => !!config.players.find(p => p.name === 'New Man')));

    // ---- a drawing is its own undo step
    await h.ev(() => { selectEvent(events[0].id); video.currentTime = events[0].t; }); await h.wait(300);
    const n0 = await h.ev(() => { Draw.shapes = [{ type: 'line', pts: [[0.1, 0.1], [0.4, 0.4]], color: '#fff', w: 3 }]; Draw.save(); return { n: events.length, d: events[0].drawings.length, dirty }; });
    check('drawing saved', n0.d === 1 && n0.dirty);
    await h.ev(() => undo()); check('undo takes the drawing back, not the tag', await h.ev(() => events.length === 7 && !(events[0].drawings || []).length), await h.ev(() => events.length));
    await h.ev(() => redo());
    check('a saved clip shows the drawings of its tags', await h.ev(() => { clips.push({ id: 'k1', name: 'K', start: events[0].start, end: events[0].end, team: 'Home' }); const c = clipItems()[0]; return c.drawings.length === 1; }));

    // ---- KPI, goals, clock
    check('KPI “Possession lost” counts the turnovers', await h.ev(() => { const k = config.kpis.find(x => x.name === 'Possession lost'), a = kpiValue(k, events); tagInstant(VOC.codesById.turnover, 6, { source: 'button' }); return k.codeId === 'turnover' && kpiValue(k, events) === a + 1; }));
    check('an old project’s KPI is put right', await h.ev(() => migrate(Object.assign(DEFAULT_CONFIG(), { kpis: [{ id: 'q', name: 'x', codeId: 'loss', metric: 'count', cmp: '<=', target: 4, team: 'Home' }] })).kpis[0].codeId === 'turnover'));
    const g = await h.ev(() => {
      const keep = events; const mk = (codeId, code, t, team, outcomeId = '', outcome = '') => ({ id: t, codeId, code, t, start: t, end: t + 1, team, outcomeId, outcome });
      events = [mk('shot', 'Shot', 100, 'Home', 'goal', 'Goal'), mk('goal', 'Goal', 104, 'Home'), mk('goal', 'Goal', 900, 'Home'), mk('goalkick', 'Goal Kick', 910, 'Home'), mk('shot', 'Shot', 950, 'Away', 'off', 'Off target'), mk('goal', 'Goal', 1200, 'Away'), mk('oppg', 'Opp Goal', 1500, 'Home')];
      const r = [goalTags('Home').length, goalTags('Away').length], score = /class="score">([^<]+)</.exec(buildReportHTML())[1]; events = keep; return { r, score };
    });
    check('goals: a shot–goal and its Goal tag are one, a goal kick is none', g.r[0] === 2 && g.r[1] === 2 && g.score === '2 – 2', JSON.stringify(g));
    const ck = await h.ev(() => { const m = match; match = Object.assign(EMPTY_MATCH(), { kickoffs: { 1: 10, 2: 4000 }, ends: { 1: 10 + 47 * 60 } }); const r = [matchClock(10 + 46 * 60), matchClock(10 + 60 * 60), matchClock(4060)]; match = m; return r; });
    check('the match clock stops at the end of the half', ck[0] === '45+01:00' && ck[1] === '45+02:00' && ck[2] === '46:00', JSON.stringify(ck));
    // kick-off pressed again without switching the half
    await h.ev(() => { match.kickoffs = { 1: 0 }; match.ends = {}; $('#selPeriod').value = '1'; window.__ct = curT; curT = () => 3000; $('#btnKickoff').click(); }); await h.wait(300);
    check('a second kick-off asks which half', await dlgBtn('Kick-off of the 2nd'));
    await h.wait(300); check('… and sets the 2nd half', await h.ev(() => { curT = window.__ct; return match.kickoffs['1'] === 0 && match.kickoffs['2'] === 3000; }), JSON.stringify(await h.ev(() => match.kickoffs)));
    await h.ev(() => { match = EMPTY_MATCH(); });

    // ---- XML there and back
    const xml = await h.ev(() => {
      config.general.awayName = 'DDD'; const keep = JSON.stringify(events);
      events = [{ id: 1, codeId: 'pass', code: 'Pass', type: 'instant', t: 5, start: 3, end: 8, team: 'Away', playerId: '', num: '', name: '', pos: '', outcome: '', outcomeId: '', labels: {}, note: '' }, { id: 2, codeId: 'shot', code: 'Shot', type: 'instant', t: 9, start: 7, end: 12, team: 'Home', playerId: '', num: '', name: '', pos: '', outcome: '', outcomeId: '', labels: {}, note: '' }];
      const x = buildXml(); window.__keepEv = keep; return x;
    });
    fs.writeFileSync('/tmp/e2e/t28.xml', xml); await h.open('/tmp/e2e/t28.xml'); await h.ev(() => $('#btnImportXml').click()); await h.waitFor(() => events.some(e => e.source === 'import'), 8000);
    check('XML: the team comes back', await h.ev(() => events.map(e => e.code + e.team).join() === 'PassAway,ShotHome'), await h.ev(() => events.map(e => e.code + ':' + e.team).join()));
    await h.ev(() => undo()); check('XML import can be undone', await h.ev(() => !events.some(e => e.source === 'import')));
    await h.ev(() => { events = JSON.parse(window.__keepEv); renderAll(); });

    // ---- a file that is open in Excel: asked again, then saved
    const saved = await h.app.evaluate(({ dialog }) => {
      const f = process.mainModule.require('fs').promises, w = f.writeFile; global.__asked = [];
      let n = 0; f.writeFile = async (p, d) => { if (/t28\.csv$/.test(String(p)) && n++ < 2) { const e = new Error('EBUSY: resource busy or locked'); e.code = 'EBUSY'; throw e; } return w.call(f, p, d); };
      dialog.showMessageBox = async (win, o) => { global.__asked.push((o || win).message); return { response: 0 }; }; return true;
    });
    await h.save('/tmp/e2e/t28.csv'); await h.ev(() => $('#btnCsv').click()); await h.wait(900);
    const asked = await h.app.evaluate(() => global.__asked);
    check('a locked file: says so and tries again', saved && asked.length === 2 && /open in another program/.test(asked[0]) && fs.existsSync('/tmp/e2e/t28.csv'), JSON.stringify(asked));

    // ---- the playlist does not stop at a clip that ends after the video
    await h.ev(() => { events = []; const mk = (s, e) => { const ev = makeInstance(VOC.codesById.pass, s, s, e, { source: 'button' }); return ev.id; }; mk(video.duration - 1.0, video.duration + 4); mk(1, 2); renderAll(); document.querySelector('#rightTabs [data-tab="playlist"]').click(); video.muted = true; });
    await h.wait(300); await h.ev(() => { const it = sortedEvents().slice().sort((a, b) => b.start - a.start); startPlaylist(it, 0); });
    check('playlist: goes on after the end of the video', await h.waitFor(() => PL.idx === 1 || (!PL.active && video.currentTime < 4), 9000), await h.ev(() => PL.idx + ' ' + video.currentTime));
    await h.ev(() => plStop());

    // ---- dialogs over each other, a shaky click on the timeline, running phases in the crash copy
    const dd = await h.ev(async () => { let a = 'waiting'; Dlg.open('One', 'x').then(v => { a = v === undefined ? 'answered' : v; }); const p2 = Dlg.open('Two', 'y', [{ label: 'OK', value: 'ok' }]); await new Promise(r => setTimeout(r, 50)); const t = $('#dlgTitle').textContent; $('#dlgFoot button').click(); return [a, t, await p2, Dlg.isOpen()]; });
    check('a dialog over another one: both are answered', dd[0] === 'answered' && dd[1] === 'Two' && dd[2] === 'ok' && dd[3] === false, JSON.stringify(dd));
    const nd = await h.ev(async () => { const p = Dlg.open('Outer', 'x', [{ label: 'Go', value: 'go', onClick: async () => { await Dlg.open('Inner', 'y', [{ label: 'Fine', value: 1 }]); } }]); $('#dlgFoot button').click(); await new Promise(r => setTimeout(r, 50)); $('#dlgFoot button').click(); return p; });
    check('… and a dialog opened by a button keeps the first one’s answer', nd === 'go', nd);
    const tl = await h.ev(() => { target = { kind: null }; renderAll(); const b = document.querySelector('[data-bar]'), r = b.getBoundingClientRect(), ev = events.find(e => e.id === Number(b.dataset.bar)), s0 = ev.start; const at = (t, x) => (t === 'mousedown' ? b : document).dispatchEvent(new MouseEvent(t, { clientX: x, clientY: r.top + 3, bubbles: true })); at('mousedown', r.left + 2); at('mousemove', r.left + 30); at('mouseup', r.left + 30); const s1 = ev.start; return [s0, s1]; });
    check('timeline: a bar that is not selected does not move', tl[0] === tl[1], JSON.stringify(tl));
    check('a running phase is in the crash copy', await h.ev(async () => { const c = config.codes.find(x => x.type === 'duration'); toggleDuration(c, 2, {}, 'start'); await new Promise(r => setTimeout(r, 900)); const r = await api.recoveryRead('vt_proj_' + project.file); return !!JSON.parse(r.light).open[c.id]; }));
    check('… and in the project file', await h.ev(async () => { await writeProjectFile(true); return true; }) && Object.keys(J(fB).open || {}).length === 1);
    await h.ev(() => { video.currentTime = 1; for (let i = 0; i < 6; i++) { video.play(); video.pause(); } }); await h.wait(400);
    check('no page errors', h.errors.length === 0, h.errors.slice(0, 4).join(' | '));
  } catch (e) { check('run', false, e.stack); } finally { await h.close(); summary(); }
})();
