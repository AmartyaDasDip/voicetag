// 4.3: the Sportscode-style code window – the football template + my codes; links (⟶ activation, ⟷ exclusive,
// ⊣ deactivation) as one undo step; outcome / label / player / team buttons; hotkeys and typed commands through the
// links; edit mode (move, undo, links, new codes and labels, properties); windows (new, template, duplicate, rename,
// delete, classic, export / import); the window of its own for a second monitor; the panel's width; the project file.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node t25_codewin.js
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
fs.rmSync('/tmp/e2e/home_t25_codewin', { recursive: true, force: true });
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj25' }));
    await page.click('#rightTabs [data-tab="code"]'); await h.wait(700);
    await h.ev(() => { video.pause(); video.currentTime = 10; window.__toasts = []; const o = toast; window.toast = (m, k, ms) => { __toasts.push(m); return o(m, k, ms); }; });
    await h.wait(400);
    const S = () => h.ev(() => ({ open: Object.keys(open).sort(), ev: events.map(e => e.codeId), tgt: currentTarget() ? (currentTarget().kind === 'open' ? currentTarget().code.id : currentTarget().ref.codeId) : null }));
    const idOf = (ref, kind) => h.ev(({ ref, kind }) => { const L = cwActive() || cwShown(); const it = L.items.find(i => i.kind === kind && i.ref === ref); return it ? it.id : null; }, { ref, kind });
    const press = async (ref, kind = 'code') => { const id = await idOf(ref, kind); await page.click(`#codeWindow .cwl-it[data-id="${id}"]`); await h.wait(250); };

    // ---- the football template + my codes
    const d = await h.ev(() => {
      const L = cwActive(), codes = new Set(L.items.filter(i => i.kind === 'code').map(i => i.ref)), refs = L.items.filter(i => i.kind === 'label').map(i => i.ref);
      const out = L.items.filter(i => i.x < 0 || i.y < 0 || i.x + i.w > L.w || i.y + i.h > L.h).length;
      return { n: config.cw.windows.length, name: L.name, tpl: ['inposs', 'outposs', 'atttrans', 'deftrans', 'throwin', 'goalkick', 'penalty'].every(id => VOC.codesById[id]),
        allCodes: config.codes.every(c => codes.has(c.id)), teams: refs.includes('team:Home') && refs.includes('team:Away'), outs: config.outcomes.every(o => refs.includes('outcome:' + o.id)),
        labels: config.labelGroups.every(g => g.labels.every(l => refs.includes('label:' + g.id + '|' + l.id))), players: config.players.filter(p => (p.team || 'Home') === 'Home').every(p => refs.includes('player:' + p.id)),
        links: L.links.length, kinds: [...new Set(L.links.map(l => l.type))].sort().join(','), out, docked: !!document.querySelector('#codeWindow .cwl-root.cwl-docked'),
        btns: document.querySelectorAll('#codeWindow .cwl-code').length, classic: document.querySelectorAll('#codeWindow .cbtn').length };
    });
    check('template: one window “Match” in the Code tab', d.n === 1 && d.name === 'Match' && d.docked && d.classic === 0, JSON.stringify(d));
    check('template: the possession / transition / set piece codes added', d.tpl, JSON.stringify(d));
    check('template: a button for every code', d.allCodes && d.btns > 25, JSON.stringify(d));
    check('template: team, outcome, label and player buttons', d.teams && d.outs && d.labels && d.players, JSON.stringify(d));
    check('template: the three kinds of links', d.links >= 20 && d.kinds === 'activate,deactivate,exclusive', JSON.stringify(d));
    check('template: everything inside the window', d.out === 0, JSON.stringify(d));
    const fitN = await h.ev(() => [...document.querySelectorAll('#codeWindow .cwl-code,#codeWindow .cwl-label')].filter(el => { const n = el.querySelector('.cwl-name'); return n.scrollWidth > n.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; }).length);
    check('names fit their buttons', fitN === 0, fitN);
    await h.shot('/tmp/e2e/t25_docked.png');

    // ---- links: activation, exclusive, deactivation; labels go to the button pressed; one undo step
    await press('buildup');
    let s = await S();
    check('⟶ Build-up starts In possession', s.open.join() === 'buildup,inposs' && s.tgt === 'buildup', JSON.stringify(s));
    await h.ev(() => { video.currentTime = 16; }); await h.wait(250);
    await press('highpress');
    s = await S();
    check('⟶ High press starts Out of possession; ⟷ / ⊣ stop In possession and Build-up', s.open.join() === 'highpress,outposs' && s.ev.includes('inposs') && s.ev.includes('buildup'), JSON.stringify(s));
    check('labels go to the button pressed (High press)', s.tgt === 'highpress', JSON.stringify(s));
    const stopAt = await h.ev(() => events.filter(e => e.codeId === 'inposs' || e.codeId === 'buildup').map(e => Math.round(e.end - (VOC.codesById[e.codeId].lag || 0))));
    check('the linked phases end at the moment of the press', stopAt.every(t => Math.abs(t - 16) <= 1), JSON.stringify(stopAt));
    await page.keyboard.press('Control+z'); await h.wait(300);
    s = await S();
    check('one Ctrl+Z undoes the press with all its links', s.open.join() === 'buildup,inposs' && !s.ev.includes('inposs'), JSON.stringify(s));
    await page.keyboard.press('Control+y'); await h.wait(300);
    s = await S();
    check('Ctrl+Y redoes it', s.open.join() === 'highpress,outposs', JSON.stringify(s));
    await press('midblock');
    s = await S();
    check('⟷ Mid block stops High press, Out of possession keeps running', s.open.join() === 'midblock,outposs' && s.ev.includes('highpress'), JSON.stringify(s));
    await press('midblock');
    s = await S();
    check('pressed again: only Mid block stops', s.open.join() === 'outposs' && s.ev.filter(x => x === 'midblock').length === 1, JSON.stringify(s));
    const runCls = await h.ev(() => { const L = cwActive(), id = L.items.find(i => i.ref === 'outposs').id; CWH.view.tick(); const el = document.querySelector(`#codeWindow [data-id="${id}"]`); return el.classList.contains('cwl-run') && /0:0\d/.test(el.querySelector('.cwl-timer').textContent); });
    check('a running phase glows with its timer', runCls);

    // ---- events and labels
    await h.ev(() => { video.currentTime = 20; }); await h.wait(200);
    await press('pass');
    s = await S();
    const ps = await h.ev(() => { const e = events[events.length - 1]; return { code: e.codeId, start: e.start, end: e.end, src: e.source }; });
    check('an event button tags with its lead / lag', ps.code === 'pass' && ps.end > ps.start && s.tgt === 'pass', JSON.stringify(ps));
    const okId = await h.ev(() => config.outcomes[0].id);
    await press('outcome:' + okId, 'label');
    const p9 = await h.ev(() => (config.players.find(p => String(p.num) === '9') || config.players[0]).id);
    await press('player:' + p9, 'label');
    const lab = await h.ev(() => { const g = config.labelGroups[0], l = g.labels[0]; return { ref: 'label:' + g.id + '|' + l.id, g: g.name, l: l.name }; });
    await press(lab.ref, 'label');
    const pe = await h.ev(({ g }) => { const e = events[events.length - 1]; return { o: e.outcomeId, p: e.playerId, l: e.labels[g] }; }, lab);
    check('outcome, player and label buttons go to the tag', pe.o === okId && pe.p === p9 && pe.l === lab.l, JSON.stringify(pe));
    const onN = await h.ev(() => { CWH.view.tick(); return document.querySelectorAll('#codeWindow .cwl-label.cwl-on').length; });
    check('the labels of that tag are lit', onN >= 4, onN);
    await press('team:Away', 'label');
    await press('cross');
    const tm = await h.ev(() => ({ team: curTeam, last: events[events.length - 1].team }));
    check('the team buttons choose the team for new tags', tm.team === 'Away' && tm.last === 'Away', JSON.stringify(tm));
    await press('team:Home', 'label');
    // an event that starts phases: Turnover ⟶ Defensive transition ⟶ Out of possession (already running: kept)
    await press('inposs');
    s = await S();
    check('In possession: ⟷ stops Out of possession', s.open.join() === 'inposs', JSON.stringify(s));
    await press('turnover');
    s = await S();
    check('⟶ chain: Turnover starts Defensive transition, which starts Out of possession (⟷ In possession stops)', s.open.join() === 'deftrans,outposs' && s.ev.includes('turnover') && s.tgt === 'turnover', JSON.stringify(s));

    // ---- hotkeys and typed commands go through the links too
    await h.ev(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
    const hk = await h.ev(() => ({ a: VOC.codesById.counter.hotkey, b: VOC.codesById.buildup.hotkey }));
    await page.keyboard.press(hk.b.toLowerCase()); await h.wait(300);
    s = await S();
    check('a hotkey presses its button with the links (B: Build-up ⟶ In possession, ⊣ out)', s.open.join() === 'buildup,inposs', JSON.stringify(s));
    await page.fill('#cmdInput', 'high press'); await page.press('#cmdInput', 'Enter'); await h.wait(400);
    s = await S();
    check('a typed / voice code works its links too (high press ⟶ Out of possession)', s.open.join() === 'highpress,outposs' && s.tgt === 'highpress', JSON.stringify(s));
    const evBefore = await h.ev(() => events.length);
    const focusKept = await h.ev(() => document.activeElement && document.activeElement.id);
    // a click on the code window takes the keys back from the command box
    const titleId = await h.ev(() => cwActive().items.find(i => i.kind === 'text').id);
    await page.click(`#codeWindow .cwl-it[data-id="${titleId}"]`);
    await h.wait(200);
    check('a click on the code window takes the keys back from the command box', focusKept === 'cmdInput' && (await h.ev(() => !document.activeElement || document.activeElement.id !== 'cmdInput')), focusKept);
    await page.keyboard.press('Control+z'); await h.wait(300);
    s = await S();
    check('…and one Ctrl+Z undoes it with its links', s.open.join() === 'buildup,inposs' && (await h.ev(() => events.length)) < evBefore, JSON.stringify(s));

    // ---- edit mode
    await page.click('#codeWindow .cwl-editbtn'); await h.wait(300);
    check('✎ Edit: edit mode with its bar', await h.ev(() => CWH.view.edit && !document.querySelector('#codeWindow .cwl-ebar').classList.contains('hidden')));
    const passId = await idOf('pass', 'code');
    const x0 = await h.ev(id => cwActive().items.find(i => i.id === id).x, passId);
    const bb = await page.locator(`#codeWindow [data-id="${passId}"]`).boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + 30, bb.y + bb.height / 2 + 4, { steps: 6 }); await page.mouse.up(); await h.wait(300);
    const x1 = await h.ev(id => cwActive().items.find(i => i.id === id).x, passId);
    const sc = await h.ev(() => CWH.view.scale);
    check('drag moves a button (snapped to 8 px, saved)', x1 !== x0 && x1 % 8 === 0 && Math.abs(x1 - x0 - 30 / sc) < 12, JSON.stringify({ x0, x1, sc }));
    check('editing does not tag', !(await h.ev(() => events.some(e => e.codeId === 'pass' && e.t > 25))));
    await page.keyboard.press('Control+z'); await h.wait(300);
    check('Ctrl+Z in edit mode undoes the move (not a tag)', (await h.ev(id => cwActive().items.find(i => i.id === id).x, passId)) === x0 && (await S()).open.join() === 'buildup,inposs');
    // a new link: Cross ⟶ Final third entry
    const n0 = await h.ev(() => cwActive().links.length);
    const crossId = await idOf('cross', 'code'), fteId = await idOf('fte', 'code') || await h.ev(() => { const c = config.codes.find(c => /final third/i.test(c.name)); return cwActive().items.find(i => i.ref === c.id).id; });
    await page.click('#codeWindow .cwl-ebar [data-link="activate"]');
    await page.click(`#codeWindow [data-id="${crossId}"]`); await page.click(`#codeWindow [data-id="${fteId}"]`); await h.wait(300);
    await page.click('#codeWindow .cwl-ebar [data-link="activate"]');
    await page.click(`#codeWindow [data-id="${crossId}"]`); await page.click(`#codeWindow [data-id="${fteId}"]`); await h.wait(300);
    const n1 = await h.ev(() => cwActive().links.length);
    check('a link is drawn from one button to the other (and only once)', n1 === n0 + 1, JSON.stringify({ n0, n1 }));
    // props: the text size and colour of the selected button
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.click(`#codeWindow [data-id="${crossId}"]`); await h.wait(200);
    const fsIn = page.locator('#codeWindow .cwl-props [data-p="fs"]');
    if (await fsIn.count()) { await fsIn.fill('21'); await fsIn.press('Enter'); await fsIn.dispatchEvent('change'); }
    await h.wait(300);
    check('properties: the text size of a button', (await h.ev(id => cwActive().items.find(i => i.id === id).fs, crossId)) === 21, await h.ev(() => document.querySelector('#codeWindow .cwl-props').innerText.slice(0, 300)));
    // a new code and a new label made from the window
    await page.click('#codeWindow .cwl-ebar [data-add="code"]'); await h.wait(300);
    const pick = await h.ev(() => ({ open: !document.querySelector('#codeWindow .cwl-pick').classList.contains('hidden'), n: document.querySelectorAll('#codeWindow .cwl-pick [data-pk="code"]').length }));
    check('＋ Code: the list of codes to place', pick.open && pick.n > 20, JSON.stringify(pick));
    await h.shot('/tmp/e2e/t25_pick.png');
    await page.locator('#codeWindow .cwl-pick [data-nf="name"]').fill('Overload'); await page.selectOption('#codeWindow .cwl-pick [data-nf="type"]', 'duration');
    await page.click('#codeWindow .cwl-pick [data-pk="newcode"]'); await h.wait(600);
    const nc = await h.ev(() => { const c = config.codes.find(c => c.name === 'Overload'); return c ? { id: c.id, type: c.type, voc: !!VOC.codesById[c.id], btn: cwActive().items.some(i => i.ref === c.id) } : null; });
    check('＋ Code → New code: made in the settings and placed', nc && nc.type === 'duration' && nc.voc && nc.btn, JSON.stringify(nc));
    await page.click('#codeWindow .cwl-ebar [data-add="label"]'); await h.wait(300);
    await page.locator('#codeWindow .cwl-pick [data-nf="lname"]').fill('Half-space');
    await page.locator('#codeWindow .cwl-pick [data-nf="group"]').fill('Zone');
    await page.click('#codeWindow .cwl-pick [data-pk="newlabel"]'); await h.wait(600);
    const nl = await h.ev(() => { const g = config.labelGroups.find(g => g.name === 'Zone'), l = g && g.labels.find(l => l.name === 'Half-space'); return l ? { btn: cwActive().items.some(i => i.ref === 'label:' + g.id + '|' + l.id) } : null; });
    check('＋ Label → New label: made in its group and placed', nl && nl.btn, JSON.stringify(nl));
    // delete the selected button: its links go with it
    const tiId = await idOf('throwin', 'code');
    await page.click(`#codeWindow [data-id="${tiId}"]`); await page.keyboard.press('Delete'); await h.wait(300);
    check('Delete removes the selected button', !(await h.ev(id => cwActive().items.some(i => i.id === id), tiId)));
    await h.shot('/tmp/e2e/t25_edit.png');
    await page.click('#codeWindow .cwl-ebar [data-act="done"]'); await h.wait(300);
    await press('cross');
    s = await S();
    check('the new link works: Cross ⟶ Final third entry', s.ev.slice(-2).join() === 'cross,' + (await h.ev(id => cwActive().items.find(i => i.id === id).ref, fteId)), JSON.stringify(s.ev.slice(-3)));

    // ---- windows: template, duplicate, rename, delete, classic, export / import
    await h.ev(() => cwCmd('template', { name: 'Set pieces' })); await h.wait(300);
    let w = await h.ev(() => ({ n: config.cw.windows.length, act: cwActive().name, opts: [...document.querySelectorAll('#codeWindow .cwl-win option')].map(o => o.textContent) }));
    check('⋯ New from the template: a second window, shown', w.n === 2 && w.act === 'Set pieces' && w.opts.includes('Match') && w.opts.includes('Set pieces'), JSON.stringify(w));
    await h.ev(() => cwCmd('duplicate')); await h.wait(200);
    w = await h.ev(() => ({ n: config.cw.windows.length, act: cwActive().name, same: cwActive().items.length === config.cw.windows[1].items.length }));
    check('⋯ Duplicate', w.n === 3 && /copy/.test(w.act) && w.same, JSON.stringify(w));
    // rename through the menu (the question in the main window)
    await page.click('#codeWindow .cwl-menubtn'); await page.click('#codeWindow .cwl-menu [data-cmd="rename"]'); await h.wait(300);
    await page.fill('#dlgBody input', 'Corners'); await page.click('#dlgFoot .primary'); await h.wait(300);
    check('⋯ Rename', (await h.ev(() => cwActive().name)) === 'Corners');
    await page.click('#codeWindow .cwl-menubtn'); await page.click('#codeWindow .cwl-menu [data-cmd="delete"]'); await h.wait(300);
    await page.click('#dlgFoot .primary'); await h.wait(300);
    check('⋯ Delete (after OK)', (await h.ev(() => config.cw.windows.length)) === 2);
    await page.selectOption('#codeWindow .cwl-win', { label: 'Match' }); await h.wait(300);
    check('the window list switches the window', (await h.ev(() => cwActive().name)) === 'Match');
    await page.selectOption('#codeWindow .cwl-win', 'classic'); await h.wait(300);
    w = await h.ev(() => ({ classic: document.querySelectorAll('#codeWindow .cbtn').length, bar: !!document.querySelector('#codeWindow .cwl-win') }));
    check('“Classic” brings back the old lists (with the window list on top)', w.classic > 20 && w.bar, JSON.stringify(w));
    await page.selectOption('#codeWindow .cwl-win', { label: 'Match' }); await h.wait(300);
    check('…and back to a window', (await h.ev(() => !!CWH.view && cwActive().name === 'Match')));
    const exp = '/tmp/e2e/proj25/match.tqcw';
    await h.save(exp); await h.ev(() => cwCmd('export')); await h.wait(500);
    const pack = fs.existsSync(exp) ? JSON.parse(fs.readFileSync(exp, 'utf8')) : null;
    check('⋯ Export: the window with its codes, labels, outcomes', pack && pack.tqcw === 1 && pack.window.items.length > 60 && pack.codes.length > 25 && pack.outcomes.length > 3 && pack.labelGroups.length > 1, pack ? JSON.stringify({ i: pack.window.items.length, c: pack.codes.length }) : 'no file');
    // import into other settings: a code it lacks is made, the others are matched by name
    pack.codes.push({ id: 'xg1', name: 'Big chance', type: 'instant', color: '#ff00aa', hotkey: '', say: 'big chance', outcomes: [], def: '', lead: 5, lag: 5, category: 'Code window' });
    pack.window.items.push({ id: 'zz1', kind: 'code', ref: 'xg1', x: 10, y: 700, w: 120, h: 50 });
    fs.writeFileSync('/tmp/e2e/proj25/other.tqcw', JSON.stringify(pack));
    await h.open('/tmp/e2e/proj25/other.tqcw'); await h.ev(() => cwCmd('import')); await h.wait(500);
    const im = await h.ev(() => { const L = cwActive(); return { n: config.cw.windows.length, name: L.name, miss: L.items.filter(i => i.kind === 'code' && !VOC.codesById[i.ref]).length, big: config.codes.filter(c => c.name === 'Big chance').length, dupPass: config.codes.filter(c => c.name === 'Pass').length }; });
    check('⋯ Import: codes matched by name, the missing one made', im.n === 3 && im.miss === 0 && im.big === 1 && im.dupPass === 1, JSON.stringify(im));
    await page.selectOption('#codeWindow .cwl-win', { label: 'Match' }); await h.wait(300);

    // ---- the window of its own (second monitor)
    const pr = h.app.waitForEvent('window', { timeout: 20000 });
    await page.click('#codeWindow .cwl-popbtn');
    const pop = await pr; await pop.waitForLoadState('domcontentloaded'); await pop.setViewportSize({ width: 1600, height: 900 }).catch(() => {});
    await pop.waitForTimeout(1500);
    const pp = await pop.evaluate(() => ({ btns: document.querySelectorAll('.cwl-code').length, labels: document.querySelectorAll('.cwl-label').length, title: document.title }));
    const mainN = await h.ev(() => ({ b: cwActive().items.filter(i => i.kind === 'code').length, l: cwActive().items.filter(i => i.kind === 'label').length, away: !!document.querySelector('#codeWindow .cwl-away') }));
    check('⧉ Pop out: its own window with the same buttons', pp.btns === mainN.b && pp.labels === mainN.l && /Match/.test(pp.title), JSON.stringify({ pp, mainN }));
    check('the Code tab says where it is (with “Bring it back”)', mainN.away);
    const pid = async ref => pop.evaluate(ref => { const L = POP.layout; const it = L.items.find(i => i.ref === ref); return it && it.id; }, ref);
    await pop.click(`[data-id="${await pid('pass')}"]`); await pop.waitForTimeout(400);
    check('a button over there tags here', (await h.ev(() => events[events.length - 1].codeId)) === 'pass');
    await pop.click(`[data-id="${await pid('outposs')}"]`); await pop.waitForTimeout(700);
    const pr2 = await pop.evaluate(() => { const L = POP.layout; const id = L.items.find(i => i.ref === 'outposs').id; return document.querySelector(`[data-id="${id}"]`).classList.contains('cwl-run'); });
    s = await S();
    check('links work from there; the running phase glows there', s.open.join() === 'outposs' && pr2, JSON.stringify(s));
    await pop.keyboard.press(hk.a.toLowerCase()); await pop.waitForTimeout(500);
    s = await S();
    check('keys over there work as here (hotkey A: Counter attack ⟶ In possession)', s.open.join() === 'counter,inposs', JSON.stringify({ s, hk }));
    const paused0 = await h.ev(() => video.paused);
    await pop.keyboard.press(' '); await pop.waitForTimeout(600);
    const paused1 = await h.ev(() => video.paused);
    await pop.keyboard.press(' '); await pop.waitForTimeout(300);
    check('Space over there plays / pauses the video', paused0 && !paused1, JSON.stringify({ paused0, paused1 }));
    const tPop = await pop.evaluate(() => { const L = POP.layout; const id = L.items.find(i => i.ref === 'inposs').id; return document.querySelector(`[data-id="${id}"] .cwl-timer`).textContent; });
    check('the timer of a running phase moves over there', /^● \d+:\d\d/.test(tPop), tPop);
    // edit over there: a move is saved here
    await pop.click('.cwl-editbtn'); await pop.waitForTimeout(300);
    const gid = await pid('goal');
    const gx0 = await h.ev(id => cwActive().items.find(i => i.id === id).x, gid);
    const gb = await pop.locator(`[data-id="${gid}"]`).boundingBox();
    await pop.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await pop.mouse.down(); await pop.mouse.move(gb.x + gb.width / 2 - 40, gb.y + gb.height / 2 + 50, { steps: 6 }); await pop.mouse.up();
    await pop.waitForTimeout(600);
    const gx1 = await h.ev(id => cwActive().items.find(i => i.id === id).x, gid);
    check('edit over there: the move is saved in the settings', gx1 !== gx0, JSON.stringify({ gx0, gx1 }));
    await pop.screenshot({ path: '/tmp/e2e/t25_pop_edit.png' });
    await pop.click('.cwl-ebar [data-act="done"]'); await pop.waitForTimeout(200);
    // a window from the menu over there (the question asked over there)
    await pop.click('.cwl-menubtn'); await pop.click('.cwl-menu [data-cmd="rename"]'); await pop.waitForTimeout(300);
    await pop.fill('#cwDlgI', 'Match plan'); await pop.click('#cwDlgO'); await pop.waitForTimeout(600);
    check('⋯ over there: rename asks there, changes here', (await h.ev(() => cwShown().name)) === 'Match plan' && /Match plan/.test(await pop.title()));
    await pop.screenshot({ path: '/tmp/e2e/t25_pop.png' });
    const closed = new Promise(r => pop.once('close', r));
    await pop.click('.cwl-popbtn'); await Promise.race([closed, h.wait(5000)]); await h.wait(500);
    check('⇲ Back: the window closes, the code window is in the Code tab again', await h.ev(() => !CWH.popped && !!document.querySelector('#codeWindow .cwl-root.cwl-docked') && !document.querySelector('#codeWindow .cwl-away')));

    // ---- the right panel's width
    await h.ev(() => localStorage.removeItem('vt_sideW'));
    const g = await page.locator('#sideGrip').boundingBox(), w0 = await h.ev(() => $('#right').getBoundingClientRect().width);
    await page.mouse.move(g.x + 4, g.y + 300); await page.mouse.down(); await page.mouse.move(g.x - 300, g.y + 300, { steps: 8 }); await page.mouse.up(); await h.wait(400);
    const w1 = await h.ev(() => ({ w: $('#right').getBoundingClientRect().width, kept: localStorage.getItem('vt_sideW'), sc: CWH.view.scale }));
    check('the panel edge drags wider (kept), the code window grows', w1.w > w0 + 250 && +w1.kept === Math.round(w1.w) && w1.sc > 0.6, JSON.stringify({ w0, w1 }));
    await page.mouse.dblclick(g.x - 300 + 4, g.y + 300); await h.wait(400);
    check('double-click: the normal width', Math.abs((await h.ev(() => $('#right').getBoundingClientRect().width)) - w0) < 2 && !(await h.ev(() => localStorage.getItem('vt_sideW'))));

    // ---- saved: the settings and the project file
    await h.ev(() => writeProjectFile(true)); await h.wait(800);
    const kept = await h.ev(() => { const c = JSON.parse(localStorage.getItem('vt_config3')); return c.cw && c.cw.windows.length; });
    const pf = await h.ev(() => project.file);
    const pj = JSON.parse(fs.readFileSync(pf, 'utf8'));
    check('the windows are kept in the settings and in the saved project', kept === 3 && pj.config && pj.config.cw && pj.config.cw.windows.length === 3, JSON.stringify({ kept, pf }));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran', false, e.stack); }
  await h.close(); summary();
})();
