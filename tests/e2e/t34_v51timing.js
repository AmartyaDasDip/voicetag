// 5.1: the timing of the tags – a moment with set seconds, continuous (on / off) with its own lead, ending at the second
// click; from the right button, the list of all tags, the settings, the window of its own – and free seconds for graphics
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
fs.rmSync('/tmp/e2e/home_t34_v51timing', { recursive: true, force: true });
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj34' }));
    await page.click('#rightTabs [data-tab="code"]'); await h.wait(700);
    const at = async t => { await h.ev(t => { video.pause(); video.currentTime = t; }, t); await h.wait(350); };
    const btn = ref => h.ev(ref => '#codeWindow .cwl-it[data-id="' + cwActive().items.find(i => i.kind === 'code' && i.ref === ref).id + '"]', ref);
    const press = async ref => { await page.click(await btn(ref)); await h.wait(250); };
    const last = id => h.ev(id => { const e = events.filter(x => x.codeId === id).pop(); return e ? [e.t, e.start, e.end] : null; }, id);
    const near = (a, b) => a && a.every((v, i) => Math.abs(v - b[i]) < 0.12);
    check('standard: continuous codes end at the click', await h.ev(() => config.codes.filter(c => c.type === 'duration').every(c => c.lag === 0) && config.timing51 === true));

    // ---- the right button: a pass 3 s before, 4 s after
    const right = async ref => { await page.click(await btn(ref), { button: 'right' }); await h.wait(250); };
    const set = async (k, v) => { const s = '#codeWindow .cwl-tm [data-tm="' + k + '"]'; if (k === 'type') await page.selectOption(s, v); else { await page.fill(s, String(v)); await page.press(s, 'Tab'); } await h.wait(300); };
    const n0 = await h.ev(() => events.length);
    await right('pass');
    check('right button: the timing window, nothing tagged', await h.ev(() => !document.querySelector('.cwl-tm').classList.contains('hidden')) && await h.ev(() => events.length) === n0);
    await set('lead', 3); await set('lag', 4); await h.shot('/tmp/e2e/t34_right.png');
    const box = await h.ev(() => { const r = document.querySelector('.cwl-tm').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
    check('… inside the window', box);
    await page.click('#codeWindow .cwl-tm [data-tb="ok"]');
    await at(10); await press('pass');
    check('pass at 10 s: 7 – 14', near(await last('pass'), [10, 7, 14]), JSON.stringify(await last('pass')));

    // ---- continuous: counter 5 s before the first click, ends at the second
    const cc = await h.ev(() => config.codes.find(c => c.type === 'duration' && /counter/i.test(c.name) && cwActive().items.some(i => i.ref === c.id)) || config.codes.find(c => c.id === 'buildup')).then(c => c.id);
    await right(cc); await set('lead', 5); await set('lag', 0); await page.keyboard.press('Escape'); await h.wait(100);
    await at(8); await press(cc); check('on at the first click', await h.ev(id => !!open[id], cc));
    await right(cc); await set('type', 'instant');
    check('a running one cannot become a moment', await h.ev(id => !!open[id] && VOC.codesById[id].type === 'duration' && document.querySelector('.cwl-tm [data-tm="type"]').value === 'duration', cc));
    await page.keyboard.press('Escape'); await h.ev(() => document.querySelector('.cwl-tm').classList.add('hidden'));
    await at(15); await press(cc);
    check(cc + ' 8 → 15 s: 3 – 15', near(await last(cc), [8, 3, 15]), JSON.stringify(await last(cc)));

    // ---- a moment becomes continuous and back
    await right('shot'); await set('type', 'duration');
    check('shot made continuous: ends at the click', await h.ev(() => VOC.codesById.shot.type === 'duration' && VOC.codesById.shot.lag === 0));
    await set('type', 'instant'); await page.click('#codeWindow .cwl-tm [data-tb="ok"]');
    check('… and a moment again', await h.ev(() => VOC.codesById.shot.type === 'instant' && VOC.codesById.shot.lag > 0));

    // ---- the list of all tags; the tags already made
    await page.click('#btnTiming'); await h.wait(300);
    check('the list has every code', await h.ev(() => document.querySelectorAll('#dlgBody [data-ct]').length === config.codes.length));
    await page.fill('#ctM0', '2'); await page.fill('#ctM1', '6'); await page.click('#dlgBody [data-all="instant"]');
    await page.fill('#ctC0', '4'); await page.click('#dlgBody [data-all="duration"]');
    await page.fill('#dlgBody [data-ct="goal"] [data-k="lead"]', '12.5'); await page.check('#ctOld'); await h.shot('/tmp/e2e/t34_list.png');
    await page.click('#dlgFoot .primary'); await h.wait(400);
    check('all moments 2 / 6, goal its own, all continuous 4 / 0', await h.ev(() => config.codes.every(c => c.type === 'duration' ? c.lead === 4 && c.lag === 0 : c.id === 'goal' ? c.lead === 12.5 && c.lag === 6 : c.lead === 2 && c.lag === 6)));
    check('the tags already made follow: pass 8 – 16', near(await last('pass'), [10, 8, 16]), JSON.stringify(await last('pass')));
    check('… ' + cc + ' 4 – 15', near(await last(cc), [8, 4, 15]), JSON.stringify(await last(cc)));
    await page.keyboard.press('Control+z'); await h.wait(300);
    check('Ctrl+Z puts the tags back', near(await last('pass'), [10, 7, 14]), JSON.stringify(await last('pass')));

    // ---- a typed command and a hotkey use it too
    await at(12); await h.ev(() => tagInstant(VOC.codesById.shot, curT(), { source: 'voice' })); check('shot by voice: 10 – 18', near(await last('shot'), [12, 10, 18]), JSON.stringify(await last('shot')));

    // ---- settings of before 5.1: only the old standard values change
    const mig = await h.ev(() => { const c = JSON.parse(JSON.stringify(config)); delete c.timing51; const d = c.codes.filter(x => x.type === 'duration'); d[0].lead = 2; d[0].lag = 2; d[1].lead = 3; d[1].lag = 4; const m = migrate(c), e = m.codes.filter(x => x.type === 'duration'); const r = [e[0].lag, e[1].lag]; e[0].lead = 2; e[0].lag = 2; migrate(m); return r.concat(e[0].lag); });
    check('old settings: 2 / 2 → 0, own values stay, once only', mig.join() === '0,4,2', mig.join());
    // ---- saved and opened again
    check('kept', await h.ev(() => migrate(JSON.parse(JSON.stringify(config))).codes.find(c => c.id === 'goal').lead === 12.5));

    // ---- edit mode: the same fields; a new code with its own seconds
    await h.ev(() => CWH.view.setEdit(true)); await h.wait(200);
    await page.click('#codeWindow [data-add="code"]'); await h.wait(200);
    await page.fill('[data-nf="name"]', 'Third man'); await page.fill('[data-nf="lead"]', '7'); await page.fill('[data-nf="lag"]', '1.5'); await page.click('[data-pk="newcode"]'); await h.wait(500);
    check('new code with 7 / 1.5 s', await h.ev(() => { const c = config.codes.find(x => x.name === 'Third man'); return c && c.lead === 7 && c.lag === 1.5; }));
    await page.fill('.cwl-props [data-tm="lead"]', '9'); await page.press('.cwl-props [data-tm="lead"]', 'Tab'); await h.wait(300);
    check('… changed in the properties', await h.ev(() => config.codes.find(x => x.name === 'Third man').lead === 9)); await h.shot('/tmp/e2e/t34_edit.png');
    await h.ev(() => CWH.view.setEdit(false));

    // ---- the window of its own
    const pp = h.app.waitForEvent('window'); await h.ev(() => cwPopOut()); const w2 = await pp; await w2.waitForSelector('.cwl-code'); await h.wait(600);
    const pid = await h.ev(() => cwShown().items.find(i => i.ref === 'pass').id);
    await w2.click(`.cwl-it[data-id="${pid}"]`, { button: 'right' }); await h.wait(200); await w2.fill('.cwl-tm [data-tm="lead"]', '11'); await w2.press('.cwl-tm [data-tm="lead"]', 'Tab'); await h.wait(700);
    check('second window: changed there, kept here', await h.ev(() => VOC.codesById.pass.lead === 11)); await h.ev(() => cwDock()); await h.wait(400);

    // ---- graphics: any number of seconds
    await h.ev(() => { annOpen(); video.currentTime = 2; }); await h.wait(400);
    const add = () => h.ev(() => { const a = annAdd({ type: 'caption', tracks: [], text: 'x' }); return Math.round((a.t1 - a.t0) * 10) / 10; });
    await page.fill('#annDur', '7'); await page.press('#annDur', 'Enter'); check('a graphic of 7 s', await add() === 7);
    await page.fill('#annDur', '1'); await page.press('#annDur', 'Enter'); check('… of 1 s', await add() === 1);
    await page.fill('#annDur', '15'); await page.press('#annDur', 'Enter'); check('… of 15 s', await add() === 15);
    await h.ev(() => { clipIO.out = 9; }); await page.click('#annDurOut'); check('… to OUT', Math.abs(await add() - 7) < 0.2); await page.click('#annDurOut');
    await h.ev(() => annSelect(TR.anns[0].id)); await h.wait(200); await page.fill('#annSelSec', '9'); await page.press('#annSelSec', 'Enter'); await h.wait(200);
    check('the selected one: 9 s', await h.ev(() => Math.abs(TR.anns[0].t1 - TR.anns[0].t0 - 9) < 0.01)); await h.shot('/tmp/e2e/t34_ann.png');
    await h.ev(() => { const a = annAdd({ type: 'stop', tracks: [], hold: 4 }); annSelect(a.id); annStylePop(a); }); await h.wait(200);
    await page.fill('#annPop [data-aopt="hold"]', '13'); await page.press('#annPop [data-aopt="hold"]', 'Tab'); await h.wait(200);
    check('freeze of 13 s', await h.ev(() => TR.anns.find(a => a.type === 'stop').hold === 13)); await h.ev(() => document.querySelector('#annPop').classList.add('hidden'));
    // the show
    await h.ev(() => showOpen({ noFull: true })); await h.wait(500);
    await page.fill('#showDock [data-ss="stay"]', '9'); await page.press('#showDock [data-ss="stay"]', 'Enter'); await h.wait(150);
    check('show: stays 9 s, the digit chose no tool', await h.ev(() => Show.stay === 9 && localStorage.getItem('tq_showstay') === '9'));
    await page.click('#showDock [data-sa="ever"]'); check('∞: until cleared', await h.ev(() => Show.stay === 0)); await page.click('#showDock [data-sa="ever"]');
    check('… and 9 s again', await h.ev(() => Show.stay === 9)); await h.shot('/tmp/e2e/t34_show.png'); await h.ev(() => showClose());
    // settings tab
    await h.ev(() => openSettings('codes')); await h.wait(300); await h.shot('/tmp/e2e/t34_settings.png');
  } catch (e) { check('no exception', false, e.stack); }
  await h.close(); summary();
})();
