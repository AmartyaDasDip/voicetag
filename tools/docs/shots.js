// Screenshots for the manuals (docs/src/img), taken from the real app with Playwright + Electron.
//   xvfb-run -a node tools/docs/shots.js [clip.mp4]      (default: testdata clip 0; a 1080p copy looks better)
// Needs the AI model files in engine/models (boxes on the players) – like the app itself.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const REPO = path.join(__dirname, '..', '..');
const { _electron: electron } = require(path.join(REPO, 'node_modules', 'playwright-core'));
const CLIP = process.argv[2] || path.join(REPO, 'testdata', 'clips', '52_17_build-up_53_15_attacking_0.mp4');
const OUT = path.join(REPO, 'docs', 'src', 'img');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'tq-shots-'));
const CAL = JSON.parse(fs.readFileSync(path.join(__dirname, 'clip0-calibration.json'), 'utf8')).H;
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const UD = path.join(WORK, 'user');
  const app = await electron.launch({
    executablePath: path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron'),
    args: ['--no-sandbox', '--force-device-scale-factor=1', REPO],
    env: Object.assign({}, process.env, { TACTIQ_USERDATA: UD, HOME: path.join(UD, 'home') }), timeout: 120000
  });
  await app.evaluate(({ dialog, shell }) => {
    shell.showItemInFolder = () => {}; shell.openPath = async () => ''; shell.openExternal = async () => {};
    global.__open = []; global.__save = [];
    dialog.showOpenDialog = async () => { const p = global.__open.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showSaveDialog = async () => { const p = global.__save.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.setViewportSize({ width: 1600, height: 950 });
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 20000, a) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(fn, a)) return true; } catch (e) { /* */ } await wait(250); } return false; };
  const openNext = p => app.evaluate((_, p) => global.__open.push(p), p), saveNext = p => app.evaluate((_, p) => global.__save.push(p), p);
  const shot = async (name, opts = {}) => {
    if (only && !only.test(name)) return;
    await ev(() => { const t = document.querySelector('#toast'); if (t) t.style.visibility = 'hidden'; });
    const f = path.join(OUT, name + '.jpg');
    if (opts.sel) await page.locator(opts.sel).first().screenshot({ path: f, type: 'jpeg', quality: 88 });
    else await page.screenshot(Object.assign({ path: f, type: 'jpeg', quality: 88 }, opts.clip ? { clip: opts.clip } : {}));
    console.log('  ' + name);
  };
  const closeAll = async () => { for (let i = 0; i < 4; i++) { if (!(await ev(() => modalOpen()))) break; await page.keyboard.press('Escape'); await wait(250); } };
  const tab = async t => { await page.click(`[data-tab="${t}"]`); await wait(600); };
  const rightBox = async () => ev(() => { const r = $('#right').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  try {
    // 1 · dashboard and a new project
    await waitFor(() => !$('#dash').classList.contains('hidden'), 60000);
    await wait(800); await shot('dashboard');
    const dir = path.join(WORK, 'projects'); fs.mkdirSync(dir, { recursive: true });
    await page.click('#dNew'); await wait(400);
    await page.fill('#pfName', 'Spain v England'); await page.fill('#pfHome', 'Spain'); await page.fill('#pfAway', 'England');
    await openNext(dir); await page.click('#pfDirBtn'); await wait(300);
    await openNext(CLIP); await page.click('#pfVidBtn'); await wait(500);
    // a Windows-looking folder in the picture only (the real one is put back before creating)
    const realDir = await ev(() => $('#pfDir').value);
    await ev(() => { $('#pfDir').value = 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST'; });
    await shot('newproject');
    await ev(d => { $('#pfDir').value = d; }, realDir);
    await page.click('#dlgFoot .primary');
    await waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000);
    await wait(800);

    // 2 · tagging: a few tags by typing, with locations
    const tags = [[2.0, 'four pass successful'], [5.5, 'eight pass successful'], [9.0, 'ten line breaking pass successful'], [13.5, 'nine shot on target'],
      [18.0, 'six tackle successful'], [24.0, 'right back pass unsuccessful'], [30.0, 'eleven cross successful'], [36.0, 'seven dribble successful'], [44.0, 'nine shot off target']];
    for (const [t, s] of tags) { await ev(t => { video.currentTime = t; }, t); await wait(150); await page.fill('#cmdInput', s); await page.keyboard.press('Enter'); await wait(350); }
    await ev(() => {
      const L = [[38, 20, 52, 26], [50, 40, 64, 30], [60, 34, 80, 40], [94, 36], [44, 48], [30, 60, 46, 62], [88, 8, 98, 30], [72, 44], [90, 26]];
      sortedEvents().forEach((e, i) => { const l = L[i % L.length]; e.x = l[0]; e.y = l[1]; if (l.length > 2) { e.x2 = l[2]; e.y2 = l[3]; } });
      renderAll();
    });
    await page.click('#btnKickoff').catch(() => {}); await closeAll();
    await ev(() => { video.pause(); video.currentTime = 3.0; }); await wait(900);
    await tab('code'); await shot('main');
    await shot('codewindow', { clip: await rightBox() });
    await tab('events'); await shot('events', { clip: await rightBox() });
    await tab('summary'); await shot('stats', { clip: await rightBox() });
    await tab('maps'); await shot('maps', { clip: await rightBox() });
    await tab('log'); await shot('voicelog', { clip: await rightBox() });
    await tab('playlist'); await ev(() => { const a = $('#plAll'); if (a && !a.checked) a.click(); }); await wait(300); await shot('playlist', { clip: await rightBox() });
    // timeline + type box
    await shot('timeline', { clip: await ev(() => { const a = $('#tlZoom').closest('div').getBoundingClientRect(), b = $('#typeRow').getBoundingClientRect(); return { x: 0, y: a.top - 6, width: b.right + 4, height: b.bottom - a.top + 10 }; }) });

    // 3 · settings and match
    await page.click('#btnSettings'); await wait(600); await shot('settings_codes');
    for (const name of ['Voice commands', 'General', 'Players']) {
      await ev(n => { const b = [...$$('#setTabs button, #setTabs [data-st]')].find(x => x.textContent.trim() === n); if (b) b.click(); }, name); await wait(400);
      await shot('settings_' + name.split(' ')[0].toLowerCase());
    }
    await closeAll();
    await page.click('#btnMatch'); await wait(600); await shot('match'); await closeAll();

    // 4 · pitch calibration and tracking
    await ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      const pts = pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; });
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pts, H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3.0;
    }, { H: CAL });
    await wait(900);
    await tab('track'); await shot('track', { clip: await rightBox() });
    await ev(() => { openCalibration(TR.cals[0]); }); await wait(1200); await shot('calibrate'); await closeAll();
    await ev(() => { aiStartDialog(); }); await wait(1000); await shot('ai'); await closeAll();

    // players from the AI boxes on this picture
    await ev(() => { annOpen(); annSetTool('ring'); $('#toast').style.visibility = 'hidden'; });
    await waitFor(() => pickBoxes().length > 10, 60000);
    await wait(500); await shot('boxes', { sel: '#videoWrap' });
    const ids = await ev(() => {
      const names = ['Rodri', 'Pedri', 'Kane', 'Rice', 'Saka', 'Laporte', 'Bellingham', 'Stones', 'Foden', 'Walker', 'Olmo', 'Morata'];
      const boxes = pickBoxes().slice().sort((a, b) => b.h - a.h).filter(b => b.y > 0.2 && b.y < 0.85);
      const tks = boxes.slice(0, 12).map((b, i) => { const tm = pickTeamGuess(b.shirt); const tk = newTrack({ team: tm === 'Neutral' ? 'Home' : tm, label: names[i], num: String(i + 2) }); const [x, y] = pickFeet(b); for (let s = 0; s <= 12; s += 0.5) setPoint(tk, s, { x, y, src: 'manual' }); return tk; });
      annSetTool(null); renderAll && renderAll(); return tks.map(tk => tk.id);
    });
    const setAnns = list => ev(({ ids, list }) => {
      const A = o => Object.assign({ id: 'd' + Math.random().toString(36).slice(2, 7), text: '', tracks: [], t0: 1, t1: 9, color: '#ffd23b' }, o);
      TR.anns = list.map(o => A(Object.assign({}, o, { tracks: (o.tracks || []).map(i => ids[i]) })));
      annSelect(null); annChanged();
    }, { ids, list });
    const homeIdx = await ev(ids => ids.map((id, i) => [i, TR.tracks.find(t => t.id === id).team]), ids);
    const H_ = homeIdx.filter(x => x[1] === 'Home').map(x => x[0]), A_ = homeIdx.filter(x => x[1] !== 'Home').map(x => x[0]);
    const P = (arr, i) => arr[i % Math.max(1, arr.length)];
    // two of them run (for ➜ Run and ⚡ Speed): about 6 m/s towards the right
    await ev(({ ids, mv }) => mv.forEach(i => { const tk = TR.tracks.find(t => t.id === ids[i]); const p0 = tk.points.find(q => q.t === 0) || tk.points[0]; const x0 = p0.x, y0 = p0.y; for (let s = 0; s <= 12; s += 0.5) setPoint(tk, s, { x: x0 + Math.max(0, s - 2) * 0.012, y: y0 + Math.max(0, s - 2) * 0.003, src: 'manual' }); }), { ids, mv: [P(H_, 3), P(A_, 1)] });

    // 5 · annotations on the video
    await setAnns([
      { type: 'zone', zone: [58, 31, 72, 45], text: 'Space', color: '#2ecc71' },
      { type: 'chain', tracks: [P(A_, 0), P(A_, 1), P(A_, 2), P(A_, 3)], color: '#3ef0ff' },
      { type: 'ring', tracks: [P(H_, 0)], color: '#ffd23b' },
      { type: 'label', tracks: [P(H_, 1)], color: '#ff9f1a' },
      { type: 'arrow', pts: [{ m: [50, 50] }, { m: [66, 57] }], color: '#ffffff', opt: { curve: 0.3 } }
    ]);
    await ev(() => { video.currentTime = 3.0; }); await wait(900); await shot('annotations');
    await shot('palette', { sel: '#annBar' });
    // zone shapes with their sizes
    await setAnns([
      { type: 'zone', shape: 'ellipse', zone: [60, 30, 72, 42], text: 'Space', color: '#3ef0ff', opt: { lengths: true } },
      { type: 'zone', shape: 'tri', poly: [[44, 50], [56, 34], [62, 52]], text: '', color: '#ffd23b', opt: { lengths: true } },
      { type: 'zone', shape: 'poly', poly: [[70, 46], [80, 40], [90, 46], [86, 58], [74, 58]], text: 'Overload', color: '#ff9f1a', opt: { lengths: true, wall: true } }
    ]);
    await wait(700); await shot('zones', { sel: '#videoWrap' });
    // select the polygon and open its style
    await ev(() => { const a = TR.anns[2]; annSelect(a.id); }); await wait(400);
    await ev(() => { const b = $('#annSelStyle'); if (b) b.click(); }); await wait(500); await shot('zonestyle');
    await ev(() => { $('#annPop').classList.add('hidden'); annSelect(null); });
    // offside, team shape, caption
    await setAnns([
      { type: 'offside', tracks: [P(A_, 0)], color: '#ff5a5f' },
      { type: 'shape', tracks: [P(H_, 0)], color: '#3ea6ff' },
      { type: 'caption', text: 'Build-up | Spain overload the left side', color: '#ffd23b' }
    ]);
    await wait(900); await shot('offside_shape', { sel: '#videoWrap' });
    await setAnns([
      { type: 'spot', tracks: [P(H_, 2)], color: '#ffd23b' },
      { type: 'speed', tracks: [P(A_, 1)], color: '#3ef0ff' },
      { type: 'run', tracks: [P(H_, 3)], color: '#ff9f1a' },
      { type: 'link', tracks: [P(H_, 0), P(A_, 2)], color: '#ffffff' }
    ]);
    await wait(900); await shot('player_anns', { sel: '#videoWrap' });

    // 6 · 2D and 3D
    await setAnns([
      { type: 'zone', shape: 'tri', poly: [[46, 50], [58, 34], [64, 52]], text: '', color: '#ffd23b', opt: { lengths: true } },
      { type: 'zone', shape: 'ellipse', zone: [62, 28, 74, 40], text: 'Space', color: '#3ef0ff' },
      { type: 'chain', tracks: [P(A_, 0), P(A_, 1), P(A_, 2), P(A_, 3)], color: '#3ef0ff' },
      { type: 'offside', tracks: [P(A_, 0)], color: '#ff5a5f' },
      { type: 'arrow', pts: [{ m: [50, 50] }, { m: [70, 40] }], color: '#ffffff', opt: { lift: 3 } },
      { type: 'label', tracks: [P(H_, 1)], color: '#ff9f1a' },
      { type: 'zone', shape: 'poly', poly: [[76, 44], [86, 40], [94, 48], [88, 58], [78, 56]], text: 'Overload', color: '#ff9f1a', opt: { wall: true } }
    ]);
    await page.click('#btn2D'); await wait(800); await shot('pitch2d', { sel: '#pitch2d' }); await page.click('#p2close'); await wait(300);
    await ev(() => annClose()); await page.click('#btn3D'); await wait(4500);
    await ev(() => { const s = $('#p3size'); s.value = 'l'; s.dispatchEvent(new Event('change')); }); await wait(2500);
    await shot('view3d', { sel: '#p3d' });
    // drawing a triangle in 3D (in progress)
    await ev(() => { annOpen(); $('#toast').style.visibility = 'hidden'; annSetTool('zone'); annSetZoneShape && annSetZoneShape('tri'); A3.zpts = [[30, 20], [44, 12]]; A3.cursor = [40, 30]; V3.dirty = true; }); await wait(1200);
    await shot('view3d_draw', { sel: '#p3d' });
    await ev(() => { A3.zpts = null; A3.cursor = null; annSetTool(null); });
    await page.click('#p3close'); await wait(400);

    // 7 · analysis tabs
    await ev(() => annClose());
    await tab('pos'); await shot('positions', { clip: await rightBox() });
    await tab('season'); await shot('season', { clip: await rightBox() });
    await tab('help'); await shot('help', { clip: await rightBox() });
    // the PDF report: first page as a picture
    const rep = path.join(WORK, 'report.pdf'); await saveNext(rep); await ev(() => $('#btnReport').click());
    for (let i = 0; i < 40 && !fs.existsSync(rep); i++) await wait(500);
    if (fs.existsSync(rep) && (!only || only.test('report'))) { require('child_process').execFileSync('pdftoppm', ['-jpeg', '-r', '80', '-f', '1', '-l', '1', rep, path.join(OUT, 'report')]); const f = fs.readdirSync(OUT).find(x => /^report-0*1\.jpg$/.test(x)); if (f) fs.renameSync(path.join(OUT, f), path.join(OUT, 'report.jpg')); console.log('  report'); }
    await page.click('#btnHome').catch(() => {}); await wait(1200); await shot('dashboard_recent');
  } catch (e) { console.error('FAILED', e); process.exitCode = 1; }
  if (errors.length) console.log('page errors:', errors.join(' | '));
  try { await app.close(); } catch (e) { /* */ }
  fs.rmSync(WORK, { recursive: true, force: true });
})();
