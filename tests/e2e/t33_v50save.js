// 5.0: nothing of the work is lost and nothing is asked without a reason – closing, the save every minute, the crash copy,
// two saves at once, a drive that is full, and an AI analysis that is still running when another match is opened
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const UD = '/tmp/e2e/home_t33_v50save';
  fs.rmSync(UD, { recursive: true, force: true });
  let h = await launch(), said = [];
  // the questions of the app: kept, and answered with OK or Cancel (in the program itself – it is asked before the test is)
  const answer = ok => h.app.evaluate((_, ok) => { global.__ans = ok; }, ok);
  const listen = async () => { said = []; h.page.removeAllListeners('dialog'); h.page.on('dialog', d => { said.push(d.message()); }); await h.app.evaluate(({ dialog }) => { global.__ans = true; dialog.showMessageBox = async () => { await new Promise(r => setTimeout(r, 60)); return { response: global.__ans ? 0 : 1 }; }; }); };
  const again = async () => { h = await launch(); await listen(); await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 30000); };
  const tag = (id, t) => h.ev(([id, t]) => { tagInstant(VOC.codesById[id], t, { source: 'button' }); }, [id, t]);
  const openIt = async (f, n) => { h.ev(f => openProjectFile(f), f).catch(() => {}); return h.waitFor(([f, n]) => project.file === f && events.length === n && !window.__loadingProject, 20000, [f, n]); };
  try {
    await listen();
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p33a', name: 'Save A', home: 'AAA', away: 'BBB' }));
    const fA = await h.ev(() => project.file);
    for (let i = 0; i < 3; i++) await tag('pass', 1 + i);
    await h.ev(() => saveProject(false)); await h.wait(2500);
    check('saved: nothing is open', await h.ev(() => !dirty && !document.querySelector('#projTitle').classList.contains('dirty')));

    // ---- everything saved, closed, opened again: no question
    await h.close(); check('closed properly', !fs.existsSync(UD + '/running.lock'));
    await again(); check('opens again', await openIt(fA, 3)); await h.wait(700);
    check('no question about “newer work” when everything was saved', !said.length, said.join(' | '));
    check('… and it does not count as changed', await h.ev(() => !dirty && REC.saved === true));

    // ---- changes that were not saved: closing saves them (tags and settings), no question at the next start
    await tag('shot', 5);
    check('a tag marks the project as changed at once', await h.ev(() => dirty && document.querySelector('#projTitle').classList.contains('dirty')));
    await h.ev(() => { openSettings('players'); draft.players.push({ id: 'pQ', team: 'Home', num: 66, name: 'Late Man', pos: 'Winger', say: 'late man', hotkey: '' }); $('#setSave').click(); });
    await h.close();
    check('closing saves the open project: the tag', J(fA).events.length === 4, J(fA).events.length);
    check('… and the changed settings', J(fA).config.players.some(p => p.name === 'Late Man'));
    await again(); check('opens with 4 tags', await openIt(fA, 4)); await h.wait(600);
    check('… without a question', !said.length, said.join(' | '));
    check('… and with the new player', await h.ev(() => config.players.some(p => p.name === 'Late Man')));

    // ---- a tag in the second after the save every minute, then a crash
    await h.ev(async () => { events[0].note = 'x'; markDirty(); await autoSaveProject(); tagInstant(VOC.codesById.goal, 7, { source: 'button' }); }); await h.wait(700);
    check('the tag is not in the file yet', J(fA).events.length === 4 && await h.ev(() => events.length === 5 && dirty));
    h.app.process().kill('SIGKILL'); await sleep(1500);
    await again();
    check('after a crash the work is offered', await h.waitFor(() => Dlg.isOpen() && /did not close properly/.test($('#dlgTitle').textContent), 15000));
    await h.page.click('#dlgFoot .primary');
    check('… with the tag made a moment after the automatic save', await h.waitFor(() => project.file && events.length === 5 && dirty, 15000), await h.ev(() => events.length));
    await h.ev(() => saveProject(false));

    // ---- a change while the project file is being written is not taken for saved
    await h.app.evaluate(({ ipcMain }) => { const old = ipcMain._invokeHandlers.get('write-project'); global.__wp = old; ipcMain.removeHandler('write-project'); ipcMain.handle('write-project', async (...a) => { await new Promise(r => setTimeout(r, 900)); return old(...a); }); });
    const mid = await h.ev(async () => { markDirty(); const p = writeProjectFile(true); await new Promise(r => setTimeout(r, 200)); tagInstant(VOC.codesById.shot, 8, { source: 'button' }); await p; return { dirty, n: events.length }; });
    check('a tag made while the file is written: still marked as not saved', mid.dirty && mid.n === 6 && J(fA).events.length === 5, JSON.stringify(mid) + ' file ' + J(fA).events.length);
    await h.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('write-project'); ipcMain.handle('write-project', global.__wp); });
    await h.ev(() => autoSaveProject()); check('… and the next automatic save has it', J(fA).events.length === 6 && await h.ev(() => !dirty));

    // ---- the points of a player who was followed for a while arrive after the save every minute
    await h.ev(async () => { dirty = false; const tk = newTrack({ team: 'Home', label: '9' }); dirty = false; tk.points.push({ t: 1, x: 0.5, y: 0.5, src: 'follow', vis: 'v', conf: 1 }); autosave(); });
    check('late results of the tracking mark the project as changed', await h.ev(() => dirty));

    // ---- Ctrl+S while the automatic save is writing (a big project)
    const two = await h.ev(async () => {
      for (let k = 0; k < 40; k++) { const tk = newTrack({ team: 'Away', label: 'B' + k }); for (let i = 0; i < 9000; i++) tk.points.push({ t: i / 25, x: 0.1 + (i % 700) / 1000, y: 0.2 + k / 100, src: 'ai', vis: 'v', conf: 0.77 }); }
      const r = await Promise.allSettled([writeProjectFile(true), writeProjectFile(true), writeProjectFile(true)]); return r.map(x => x.status + (x.reason ? ' ' + x.reason.message : ''));
    });
    let whole = null; try { whole = J(fA); } catch (e) { whole = { err: e.message }; }
    check('three saves at once: all work, the file is whole', two.every(x => x === 'fulfilled') && whole.tracking && whole.tracking.tracks.length === 41, two.join(' · ') + ' ' + (whole.err || whole.tracking.tracks.length));
    check('no temporary file left', !fs.readdirSync('/tmp/e2e/p33a/Save A').some(f => /\.tmp$/.test(f)));

    // ---- a drive that is full or gone: said, not kept quiet
    await h.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('write-project'); ipcMain.handle('write-project', async () => { const e = new Error('ENOSPC: no space left on device'); throw e; }); });
    await h.ev(async () => { markDirty(); await autoSaveProject(); });
    check('the automatic save says when it cannot save', await h.ev(() => /could not be saved automatically. The drive is full/.test(document.body.textContent) && dirty));
    // closing then: Cancel = stay, OK = close; the work is offered at the next start
    await tag('shot', 9); await h.wait(600); await answer(false); said = [];
    await h.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }); await h.wait(2500);
    check('closing with a full drive asks; Cancel stays in the app', said.some(x => /could not be saved:\nThe drive is full/.test(x)) && await h.ev(() => events.length === 7), said.join(' | '));
    await answer(true); await h.close();
    await again(); said = []; check('opens again', await openIt(fA, 7)); check('… and that time the question has a reason', said.some(x => /newer work/.test(x)), said.join(' | '));
    await h.ev(() => saveProject(false));

    // ---- an AI analysis is running and another match is opened
    await h.ev(() => { events.length = 7; const B = JSON.parse(JSON.stringify(projectObject())); B.events = B.events.slice(0, 2); B.project.info.name = 'Save B'; window.__B = JSON.stringify(B); });
    fs.mkdirSync('/tmp/e2e/p33b', { recursive: true }); const fB = '/tmp/e2e/p33b/project.tactiq';
    const objB = JSON.parse(await h.ev(() => window.__B)); objB.video.path = '/tmp/clips/c1.mp4'; objB.video.name = 'c1.mp4'; objB.savedAt = new Date().toISOString(); fs.writeFileSync(fB, JSON.stringify(objB));
    // (the engine's answer is held back until the test lets it go)
    await h.app.evaluate(({ ipcMain }) => { for (const k of ['ai-analyse', 'ai-cancel']) ipcMain.removeHandler(k); global.__ai = null; global.__cancelled = 0;
      ipcMain.handle('ai-analyse', () => new Promise(r => { global.__ai = r; })); ipcMain.handle('ai-cancel', () => { global.__cancelled++; if (global.__ai) global.__ai({ ok: false, error: 'cancelled' }); }); });
    const names = await h.app.evaluate(({ ipcMain }) => [...ipcMain._invokeHandlers.keys()].filter(k => /^ai/.test(k)));
    await h.ev(() => { aiRun({ start: 0, duration: 5, quality: 'fast', stride: 2 }); }); await h.wait(300);
    said = []; await answer(false); await h.ev(f => openProjectFile(f), fB); await h.wait(400);
    check('the AI is running: opening another project asks, Cancel stays', said.length === 1 && /still analysing/.test(said[0]) && await h.ev(f => project.file === f && AI.running, fA), said.join(' | ') + ' ' + names.join());
    said = []; await answer(true); check('OK opens the other project', await openIt(fB, 2)); await h.wait(500);
    check('… asked once, the analysis stopped, nothing of it here', said.filter(x => /still analysing/.test(x)).length === 1 && await h.app.evaluate(() => global.__cancelled) === 1 && await h.ev(() => !AI.running && !AI.leaving && !Dlg.isOpen()), said.join(' | '));
    // a result that still comes in is not offered for the match that is open now
    await h.app.evaluate(() => { global.__ai = null; });
    await h.ev(() => { aiRun({ start: 0, duration: 5, quality: 'fast', stride: 2 }); }); await h.wait(300);
    await h.ev(() => { AI.leaving = true; }); await openIt(fA, 7); await h.wait(300);
    await h.app.evaluate(() => { global.__ai({ ok: true, tracks: [], ball: [], camera: [], cutTimes: [], clusters: [[200, 0, 0], [0, 0, 200]], meta: { start: 0, duration: 5, frames: 10, seconds: 1, framesPerSecond: 10 }, ballStats: { found: 0, frames: 10, coverage: 0 } }); }); await h.wait(600);
    check('a late result is not offered for another match', await h.ev(() => !Dlg.isOpen() && !AI.running && !AI.last));
    await h.ev(() => { AI.last = { result: {}, opts: {}, path: '/other.mp4' }; $('[data-tab=track]').click(); renderAiBox(); });
    check('“Re-import last run” belongs to its video', await h.ev(() => !document.querySelector('#aiAgain')));
    check('no errors in the window', !h.errors.filter(e => !/ENOSPC/.test(e)).length, h.errors.slice(0, 3).join(' | '));
  } catch (e) { check('crashed', false, e.stack || e.message); }
  await h.close(); summary();
})();
