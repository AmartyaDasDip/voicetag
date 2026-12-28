// End-to-end smoke test of the BUILT app – run by the Windows build on the installed TACTIQ ANALYST before the
// installer is published. It drives the real program (window, ffmpeg, voice model, AI engine, 3D) with Playwright.
//   node tests/smoke/smoke.js "<path to TACTIQ ANALYST.exe>"
//   node tests/smoke/smoke.js node_modules/electron/dist/electron .      (from the source folder, for development)
'use strict';
const { _electron: electron } = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const EXE = process.argv[2], APPDIR = process.argv[3] || null;
if (!EXE) { console.error('usage: node tests/smoke/smoke.js <exe> [app folder]'); process.exit(2); }
const REPO = path.resolve(__dirname, '..', '..');
const PKG = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
const WORK = path.join(os.tmpdir(), 'tactiq-smoke'), MEDIA = path.join(WORK, 'media'), OUT = path.join(WORK, 'out'), PROJ = path.join(WORK, 'projects'), UD = path.join(WORK, 'settings');
const VOICE = path.join(__dirname, 'voice.wav');
const FF = require('ffmpeg-static');
const GH = !!process.env.GITHUB_ACTIONS;
const results = [], timings = {};
const T0 = Date.now();
function check(name, ok, info = '') {
  results.push({ name, ok: !!ok, info: String(info) });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? '  — ' + String(info).slice(0, 400) : ''));
  if (!ok && GH) console.log(`::error title=Smoke test::${name} — ${String(info).replace(/\r?\n/g, ' ').slice(0, 300)}`);
}
const note = (k, v) => { timings[k] = v; console.log('INFO ' + k + ': ' + (typeof v === 'string' ? v : JSON.stringify(v))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const probe = f => { try { execFileSync(FF, ['-hide_banner', '-i', f], { stdio: 'pipe' }); } catch (e) { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(String(e.stderr)); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; } return 0; };

// ---------------------------------------------------------------- test media made with the app's own ffmpeg
function makeMedia() {
  fs.rmSync(WORK, { recursive: true, force: true }); [MEDIA, OUT, PROJ, UD].forEach(d => fs.mkdirSync(d, { recursive: true }));
  const ff = args => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25:duration=30', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=30', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path.join(MEDIA, 'match.mp4')]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=720x576:rate=25:duration=5', '-f', 'lavfi', '-i', 'sine=duration=5', '-c:v', 'mpeg2video', '-q:v', '4', '-c:a', 'mp2', '-f', 'mpegts', path.join(MEDIA, 'camcorder.mts')]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=640x480:rate=25:duration=5', '-f', 'lavfi', '-i', 'sine=duration=5', '-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'pcm_s16le', path.join(MEDIA, 'old.avi')]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=5', '-c:v', 'libvpx', '-b:v', '600k', path.join(MEDIA, 'web.webm')]);
}

// ---------------------------------------------------------------- start the app
async function launch() {
  const args = [];
  if (process.platform === 'linux') args.push('--no-sandbox');
  args.push('--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + VOICE);
  if (APPDIR) args.push(path.resolve(APPDIR));
  const env = Object.assign({}, process.env, { TACTIQ_USERDATA: UD, ELECTRON_ENABLE_LOGGING: '1' });
  if (process.platform === 'linux') env.HOME = path.join(WORK, 'home');
  const t0 = Date.now();
  const app = await electron.launch({ executablePath: EXE, args, env, timeout: 120000 });
  await app.evaluate(({ dialog, shell }) => {
    shell.showItemInFolder = () => {}; shell.openPath = async () => ''; shell.openExternal = async () => {};
    global.__open = []; global.__save = [];
    dialog.showOpenDialog = async () => { const p = global.__open.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showSaveDialog = async () => { const p = global.__save.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.waitForLoadState('domcontentloaded');
  const h = {
    app, page, errors, started: t0,
    open: p => app.evaluate((_, p) => global.__open.push(p), p),
    save: p => app.evaluate((_, p) => global.__save.push(p), p),
    ev: (fn, arg) => page.evaluate(fn, arg),
    wait: ms => page.waitForTimeout(ms),
    async waitFor(fn, ms = 20000, arg) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await page.evaluate(fn, arg)) return true; } catch (e) { /* busy */ } await page.waitForTimeout(250); } return false; },
    async shot(name) { const f = path.join(OUT, name + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 35 }).catch(() => {}); if (GH && fs.existsSync(f)) console.log('SMOKE-SHOT ' + name + ' ' + fs.readFileSync(f).toString('base64')); },
    async close() { const pr = app.process(); const t = setTimeout(() => { try { pr.kill(); } catch (e) { /* gone */ } }, 10000); try { await app.close(); } catch (e) { /* ignore */ } clearTimeout(t); }
  };
  return h;
}
// SMOKE_SKIP: steps to leave out in a quick local run, e.g. SMOKE_SKIP='voice|ai|3d|board'
const SKIP = process.env.SMOKE_SKIP ? new RegExp(process.env.SMOKE_SKIP) : null;
const step = async (name, fn) => { if (SKIP && SKIP.test(name)) return; const t = Date.now(); try { await fn(); } catch (e) { check(name + ' (crashed)', false, e.stack || e.message); } note('time ' + name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); };

(async () => {
  makeMedia();
  note('platform', `${process.platform} ${os.release()} · ${Math.round(os.totalmem() / 1073741824)} GB RAM · ${os.cpus().length} threads · ${(os.cpus()[0] || {}).model || ''}`);
  let h = await launch(); let page = h.page; let projFile = null;
  await step('start', async () => {
    const ok = await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
    note('startup to dashboard', ((Date.now() - h.started) / 1000).toFixed(1) + ' s');
    check('app starts and shows the dashboard', ok);
    check('version ' + PKG.version, (await h.ev(() => document.querySelector('#dashVer').textContent)).includes(PKG.version), await h.ev(() => document.querySelector('#dashVer').textContent));
    const d = await h.app.evaluate(async ({ app }) => { const g = app.getGPUFeatureStatus(); let dev = ''; try { const i = await app.getGPUInfo('basic'); dev = (i.gpuDevice || []).map(x => x.deviceString || x.deviceId).join('; '); } catch (e) { /* ignore */ } return { webgl: g.webgl, video: g.video_decode, dev, userData: app.getPath('userData'), exe: process.execPath }; });
    note('graphics', d); check('settings in the test folder', path.resolve(d.userData) === path.resolve(UD), d.userData);
    await h.shot('01-dashboard');
  });
  await step('project', async () => {
    await page.click('#dNew'); await h.wait(400);
    await page.fill('#pfName', 'Smoke test'); await page.fill('#pfHome', 'Blue'); await page.fill('#pfAway', 'Red');
    await h.open(PROJ); await page.click('#pfDirBtn'); await h.wait(300);
    await h.open(path.join(MEDIA, 'match.mp4')); await page.click('#pfVidBtn'); await h.wait(300);
    const copy = await page.$('#pfCopy'); if (copy) await copy.check();
    await page.click('#dlgFoot .primary');
    const ok = await h.waitFor(() => typeof hasVideo === 'function' && hasVideo() && video.readyState >= 2 && project.file, 60000);
    check('new project with its video', ok);
    projFile = await h.ev(() => project.file);
    const dir = path.dirname(projFile || '');
    check('project folders', ['videos', 'clips', 'tracking_data', 'calibration', 'reports', 'screenshots', 'backups'].every(s => fs.existsSync(path.join(dir, s))), dir);
    await h.ev(() => { video.currentTime = 2; video.play(); }); await h.wait(1500);
    check('video plays', await h.ev(() => video.currentTime > 2.5 && !video.paused), await h.ev(() => video.currentTime));
    await h.ev(() => video.pause());
  });
  await step('tagging', async () => {
    await h.ev(() => { video.currentTime = 5; document.activeElement.blur(); }); await h.wait(300);
    await page.keyboard.press('p'); await h.wait(200);
    await h.ev(() => { video.currentTime = 8; }); await h.wait(300);
    await page.fill('#cmdInput', 'nine shot on target'); await page.press('#cmdInput', 'Enter'); await h.wait(300);
    await h.ev(() => { video.currentTime = 10; document.activeElement.blur(); }); await h.wait(300); await page.keyboard.press('b');
    await h.ev(() => { video.currentTime = 14; }); await h.wait(300); await page.keyboard.press('b'); await h.wait(300);
    const ev = await h.ev(() => events.map(e => [e.code, e.num, e.outcome, Math.round(e.t * 10) / 10]));
    check('tags by key, typed command and a phase', ev.length === 3 && ev.some(e => e[0] === 'Shot' && String(e[1]) === '9'), JSON.stringify(ev));
  });
  await step('voice', async () => {
    await h.ev(() => { video.muted = true; video.currentTime = 15; document.activeElement.blur(); });
    await page.keyboard.press('F9');
    const ready = await h.waitFor(() => { const t = document.querySelector('#btnMic').textContent; return /listening|on/i.test(t) && !/loading/i.test(t); }, 120000);
    check('voice engine starts (offline model)', ready, await h.ev(() => document.querySelector('#btnMic').textContent));
    await h.ev(() => video.play()); await h.wait(13000); await h.ev(() => video.pause());
    await page.keyboard.press('F9');
    const ev = await h.ev(() => events.filter(e => e.source === 'voice').map(e => [e.code, e.num, e.outcome]));
    const heard = await h.ev(() => voiceLog.slice(0, 6).map(l => l.heard + ' → ' + l.result));
    check('spoken “right back pass unsuccessful” → tag', ev.some(e => e[0] === 'Pass' && String(e[1]) === '2' && e[2] === 'Unsuccessful'), JSON.stringify(ev) + ' | ' + heard.join(' | '));
    check('spoken “nine shot on target” → tag', ev.some(e => e[0] === 'Shot' && String(e[1]) === '9' && e[2] === 'On Target'), JSON.stringify(ev));
    await h.shot('02-tagging');
  });
  await step('save', async () => {
    await page.keyboard.press('Control+s'); await h.wait(1500);
    const p = JSON.parse(fs.readFileSync(projFile, 'utf8'));
    check('project saved with its tags', p.events.length === await h.ev(() => events.length), p.events.length);
    await page.click('#btnShot'); await h.wait(1500);
    check('screenshot in the project', fs.readdirSync(path.join(path.dirname(projFile), 'screenshots')).length === 1);
  });
  await step('video export', async () => {
    await page.click('[data-tab=playlist]'); await h.wait(600);
    const f = path.join(OUT, 'highlights.mp4'); await h.save(f); await page.click('#plExportOne');
    const ok = await h.waitFor(() => document.querySelector('#plProgress').classList.contains('hidden') && !document.querySelector('#plExportOne').disabled, 300000);
    const d = fs.existsSync(f) ? probe(f) : 0;
    check('highlight video (title cards, clips) made with ffmpeg', ok && d > 10, d + ' s');
  });
  await step('report', async () => {
    const f = path.join(OUT, 'report.pdf'); await h.save(f); await h.ev(() => document.querySelector('#btnReport').click());
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { await sleep(500); ok = fs.existsSync(f) && fs.statSync(f).size > 5000; }
    check('PDF match report', ok && fs.readFileSync(f).slice(0, 4).toString() === '%PDF', ok ? fs.statSync(f).size + ' bytes' : 'missing');
  });
  await step('ai', async () => {
    await page.click('[data-tab=track]'); await h.wait(600);
    await h.ev(() => { video.currentTime = 2; });
    await page.click('#aiRun'); await h.wait(800);
    await page.check('input[name=aiRange][value=next]'); await page.fill('#aiSecs', '4');
    await page.selectOption('#aiQ', 'fast'); await page.selectOption('#aiStride', '2');
    const t = Date.now();
    await page.click('#dlgFoot .primary');
    const done = await h.waitFor(() => AI.last || /failed/i.test(document.querySelector('#dlgTitle').textContent), 600000);
    const r = await h.ev(() => AI.last ? { ok: AI.last.result.ok, meta: AI.last.result.meta } : { error: document.querySelector('#dlgBody').innerText });
    note('ai', r);
    check('AI engine runs on this PC (model, ffmpeg frames, ' + (r.meta && r.meta.provider || '?') + ')', done && r.ok && r.meta && r.meta.frames > 0, JSON.stringify(r) + ' ' + ((Date.now() - t) / 1000).toFixed(1) + ' s');
    await page.keyboard.press('Escape'); await h.wait(400);
    await page.click('#shScan'); await h.wait(500); await page.click('#dlgFoot .primary');
    check('camera-shot scan', await h.waitFor(() => !SHOTS.running && (TR.shots || []).length >= 1, 300000), await h.ev(() => (TR.shots || []).length));
  });
  await step('3d', async () => {
    await page.click('#btn3D');
    const ok = await h.waitFor(() => V3.open && (V3.gl || V3.failed), 60000);
    const st = await h.ev(() => { const g = V3.gl && V3.gl.getContext(), e = g && g.getExtension('WEBGL_debug_renderer_info'); return { failed: V3.failed, renderer: g ? (e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) : '' }; });
    note('3d renderer', st);
    check('3D view works (WebGL)', ok && !st.failed, JSON.stringify(st));
    await h.wait(1500); await h.shot('03-3d');
    const f = path.join(OUT, 'replay3d.mp4'); await h.save(f);
    await page.click('#p3replayBtn'); await h.wait(500);
    await page.check('input[name=v3r][value=custom]'); await page.fill('#v3rFrom', '00:02'); await page.fill('#v3rTo', '00:04');
    await page.click('#dlgFoot button:has-text("Save as MP4")'); await h.wait(500);
    await h.waitFor(() => !V3.exporting, 300000);
    const d = fs.existsSync(f) ? probe(f) : 0;
    check('3D replay saved as MP4', Math.abs(d - 2.03) < 0.15, d + ' s');
    await page.click('#p3close');
  });
  await step('annotations', async () => {
    // 3.1: AI result imported (who is who), an annotation that follows a player, burnt into an MP4 by ffmpeg
    // the test video has no real players: the import must work anyway, then a hand-made track is annotated
    const n = await h.ev(() => { if (!AI.last) return -1; aiImport(AI.last.result, { A: 'Home', B: 'Away', other: 'Neutral', min: 0.5, ball: true, keepOff: false, replace: true }); return TR.tracks.filter(t => t.kind === 'player').length; });
    check('AI result imported (who is who)', n >= 0, n);
    const a = await h.ev(() => { let tk = TR.tracks.find(t => t.kind === 'player' && t.points.length > 3);
      if (!tk) { tk = newTrack({ team: 'Home', label: 'H1' }); for (let k = 0; k <= 12; k++) tk.points.push({ t: 1 + k * 0.25, x: 0.3 + k * 0.03, y: 0.6, src: 'manual', vis: 'v' }); }
      const t0 = tk.points[0].t;
      // a simple pitch calibration, so the annotations have pitch positions (3D)
      if (!TR.cals.some(c => c.type !== 'none')) { const img = [[0.1, 0.3], [0.9, 0.3], [0.95, 0.95], [0.05, 0.95]], pit = [[20, 10], [85, 10], [85, 60], [20, 60]]; TR.cals.push({ id: 'smk', t: 0, type: 'hom', points: img.map((q, i) => ({ img: q, pitch: pit[i] })), H: solveHomography(img, pit) }); dataChanged(); }
      TR.anns = [{ id: 'sm1', type: 'spot', tracks: [tk.id], t0, t1: t0 + 2, color: '#ff4fd8', text: 'Smoke' }, { id: 'sm2', type: 'zone', tracks: [], zone: [40, 20, 60, 40], t0, t1: t0 + 2, color: '#ff4757', text: 'Zone' }]; video.pause(); video.currentTime = t0 + 0.5; return t0; });
    await h.wait(900);
    check('annotation drawn on the video', a != null && await h.ev(() => !document.querySelector('#annView').classList.contains('hidden') && annActive(video.currentTime).length === 2));
    await h.shot('04-annotations');
    const f = path.join(OUT, 'annotated.mp4'); await h.save(f);
    const r = a == null ? null : await h.ev(t0 => annRender(t0, t0 + 1.5, { tags: true, sound: true, size: 720 }).then(x => x && { ok: x.ok, error: x.error }), a);
    const d = fs.existsSync(f) ? probe(f) : 0;
    check('video with annotations saved as MP4', r && r.ok && Math.abs(d - 1.5) < 0.2, JSON.stringify(r) + ' ' + d + ' s');
    // 3.2: the same annotations as 3D objects (light beam, zone walls) in the 3D view
    if (a != null) {
      await h.ev(t0 => { video.currentTime = t0 + 0.5; }, a); await h.wait(500);
      await page.click('#btn3D'); await h.waitFor(() => V3.open && (V3.gl || V3.failed), 60000); await h.wait(1500);
      const n3 = await h.ev(() => typeof A3 !== 'undefined' ? [...A3.objs.values()].filter(o => o.g.visible).length : -1);
      check('annotations drawn in 3D', n3 >= 1, n3); await h.shot('05-annotations-3d');
      // 3.8: what lies on the grass is painted into one picture on the 3D pitch, clickable like the video
      const g3 = await h.ev(() => ({ vis: !!(A3.ground && A3.ground.mesh.visible), hits: (A3.hits || []).length, w: A3.ground ? A3.ground.W : 0 }));
      check('3D: annotations painted on the grass (3.8)', g3.vis && g3.hits >= 2 && g3.w > 200, JSON.stringify(g3));
      await page.click('#p3close');
      // 3.8: an annotation typed in the command box
      await page.fill('#cmdInput', 'caption Smoke Test | 3.8'); await page.press('#cmdInput', 'Enter'); await h.wait(500);
      const cap = await h.ev(() => { const x = TR.anns[TR.anns.length - 1]; const ok = !!x && x.type === 'caption' && x.text === 'Smoke Test | 3.8'; if (ok) { TR.anns.pop(); annChanged(); } return ok ? 'ok' : JSON.stringify(x || null).slice(0, 200); });
      check('typed annotation command (3.8 caption)', cap === 'ok', cap);
      // 3.3: the annotations drawn into the playlist export (a transparent layer ffmpeg lays over the clip)
      const clip = await h.ev(() => { const e = events.slice().sort((x, y) => x.t - y.t)[0]; PL.excluded = new Set(events.filter(x => x !== e).map(x => x.id)); return { s: e.start, e: e.end }; });
      await page.click('[data-tab=playlist]'); await h.wait(500);
      await h.ev(() => { ['#plTitle', '#plCaption', '#plDraw'].forEach(s => { document.querySelector(s).checked = false; }); document.querySelector('#plAnn').checked = true; });
      const exp = async (file, ann) => {
        await h.ev(v => { document.querySelector('#plAnn').checked = v; }, ann); await h.save(file); await page.click('#plExportOne');
        await h.waitFor(() => document.querySelector('#plProgress').classList.contains('hidden') && !document.querySelector('#plExportOne').disabled, 300000);
        return fs.existsSync(file) ? probe(file) : 0;
      };
      const fa = path.join(OUT, 'clip-annotated.mp4'), fb = path.join(OUT, 'clip-plain.mp4');
      const da = await exp(fa, true), db = await exp(fb, false);
      const at = a + 0.5 - clip.s;
      const px = f => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-ss', at.toFixed(2), '-i', f, '-frames:v', '1', '-vf', 'scale=320:180', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 });
      let changed = 0;
      if (da && db) { const A = px(fa), B = px(fb); for (let i = 0; i < Math.min(A.length, B.length); i += 3) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 60) changed++; }
      check('playlist export with the annotations drawn in', da > 1 && Math.abs(da - db) < 0.2 && changed > 120, JSON.stringify({ da, db, clip, at: +at.toFixed(2), changed }));
      check('no temporary annotation layers left', !fs.readdirSync(os.tmpdir()).some(x => /^tactiq-ann-/.test(x)));
      await h.ev(() => { PL.excluded = new Set(); renderPlaylist(); });
    }
  });
  await step('TV look (5.0)', async () => {
    // two saved clips as one video: opening title, title cards, a ⏸ stop with a scoreboard; then the matrix and the show
    const want = await h.ev(() => {
      window.__was = { anns: TR.anns, clips, src: document.querySelector('input[name=plSrc]:checked') }; video.pause();
      TR.anns = [{ id: 'sm1', type: 'stop', t0: 3, t1: 3.2, hold: 2, tracks: [], text: '', color: '#ffd23b' }, { id: 'sm2', type: 'score', t0: 0, t1: video.duration, tracks: [], text: '1-0', color: '#ffd23b' }];
      const c = (name, s, e) => ({ id: name, name, start: s, end: e, team: 'Home', playerId: '', num: '', pname: '', pos: '', eventId: '', desc: '' }); clips = [c('One', 2, 4), c('Two', 6, 8)];
      const r = document.querySelector('input[name=plSrc][value=clips]'); r.checked = true; ['#plTitle', '#plIntro', '#plAnn'].forEach(q => { document.querySelector(q).checked = true; }); PL.excluded = new Set(); document.querySelector('[data-tab=playlist]').click(); renderPlaylist();
      const o = cardOpts(); return Math.max(3.4, o.dur) + 2 * o.dur + 6;
    });
    const f = path.join(OUT, 'tv-look.mp4'); await h.save(f); await page.click('#plExportOne');
    await h.waitFor(() => document.querySelector('#plProgress').classList.contains('hidden') && !document.querySelector('#plExportOne').disabled, 300000);
    const d = fs.existsSync(f) ? probe(f) : 0; check('video with opening title, title cards and a freeze (5.0)', Math.abs(d - want) < 0.6, JSON.stringify({ d, want }));
    await h.ev(() => { const w = window.__was; TR.anns = w.anns; clips = w.clips; if (w.src) w.src.checked = true; ['#plTitle', '#plIntro'].forEach(q => { document.querySelector(q).checked = false; }); renderPlaylist(); });
    await page.click('[data-tab=matrix]'); await h.wait(400); check('matrix counts the tags (5.0)', await h.ev(() => document.querySelectorAll('#tab-matrix td').length > 3));
    await h.ev(() => showOpen({ noFull: true })); await h.wait(500); const sh = await h.ev(() => { const v = document.querySelector('#videoWrap').getBoundingClientRect(), d = document.querySelector('#showDock').getBoundingClientRect(); return { full: v.width >= innerWidth - 2 && v.height >= innerHeight - 2, dock: d.width > 300 && d.bottom <= innerHeight + 1 && d.left >= 0 && d.right <= innerWidth + 1 }; });
    check('the show fills the window, its dock is all there (5.0)', sh.full && sh.dock, JSON.stringify(sh)); await h.shot('06-show'); await h.ev(() => showClose()); await h.wait(400);
  });
  await step('tactic board (4.0)', async () => {
    // from a moment of the video into the board (3D engine), a second step, the board as an MP4, back to the video
    await h.ev(() => { video.pause(); video.currentTime = 5; document.activeElement && document.activeElement.blur(); }); await h.wait(400);
    await page.click('#btnBoard');
    const ok = await h.waitFor(() => BRD.on && !BRD.morph, 60000);
    const info = await h.ev(() => ({ people: BRD.b ? BRD.b.people.length : 0, steps: BRD.b ? BRD.b.steps.length : 0, failed: V3.failed, composer: !!V3.composer, light: V3.lightNow }));
    check('tactic board opens (4.0)', ok && info.people >= 2 && !info.failed, JSON.stringify(info));
    await h.shot('06-board');
    // the board takes the whole window; on this small screen no bar may cover another's buttons
    const blocked = await h.ev(() => ['#brdBack', '#brdAddStep', '#brdPlay', '#brdVideo', '[data-btool="zone"]'].filter(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(t && (t === e || e.contains(t))); }));
    check('tactic board fills the window, every button free (4.0)', await h.ev(() => document.querySelector('#board').classList.contains('full')) && !blocked.length, blocked.join(' ') || 'ok');
    await h.ev(() => { const s = BRD.b.steps[0], b = s.pos.ball || [52.5, 34]; s.items.push({ id: 'sm', k: 'arrow', style: 'pass', pts: [b, [b[0] + 15, b[1] - 8]], ctrl: null, who: 'ball', s0: 0, s1: 0, col: '#ffffff' }); brdSave(); brdAddStep(); });
    const f = path.join(OUT, 'board.mp4'); await h.save(f);
    const pr = h.ev(() => brdExport()); await h.wait(800);
    await page.selectOption('#bxRes', '1280x720'); await page.click('#dlgFoot .primary');
    await h.waitFor(() => !BRD.exporting, 300000); await pr;
    const d = fs.existsSync(f) ? probe(f) : 0;
    check('tactic board saved as MP4 (4.0)', d > 2, d + ' s');
    await page.click('#brdBack');
    const back = await h.waitFor(() => !BRD.on, 30000);
    check('back to the video from the board (4.0)', back && await h.ev(() => document.querySelector('#p3canvas').parentElement.id === 'p3wrap'));
    // the board stays in the project as an annotation; taken out again so later steps play the video undisturbed
    await h.ev(() => { TR.anns = (TR.anns || []).filter(a => a.type !== 'board'); annChanged(); });
  });
  await step('memory', async () => {
    const mb = await h.app.evaluate(({ app }) => Math.round(app.getAppMetrics().reduce((s, p) => s + p.memory.workingSetSize, 0) / 1024));
    note('memory (all processes)', mb + ' MB'); check('memory use fits an 8 GB PC', mb < 2500, mb + ' MB');
    check('no errors in the window', !h.errors.length, h.errors.join(' | '));
  });
  await step('update check', async () => {
    const r = await h.ev(() => api.checkUpdate());
    note('update check', r);
    check('update check reaches GitHub', r && r.ok && /^\d+\.\d+\.\d+$/.test(r.latest || ''), JSON.stringify(r));
  });
  await step('close and reopen', async () => {
    await h.close(); await sleep(1500);
    check('closed cleanly (no crash marker)', !fs.existsSync(path.join(UD, 'running.lock')));
    h = await launch(); page = h.page;
    await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
    check('no restore question after a clean close', await h.ev(() => document.querySelector('#dlg').classList.contains('hidden')));
    await h.open(projFile); await page.click('#dOpen');
    check('project reopens with tags and video', await h.waitFor(() => hasVideo() && video.readyState >= 2 && events.length >= 5, 60000), await h.ev(() => events.length));
  });
  await step('crash recovery', async () => {
    await h.ev(() => { video.currentTime = 20; }); await h.wait(300);
    await page.fill('#cmdInput', 'seven dribble'); await page.press('#cmdInput', 'Enter'); await h.wait(1500);
    const n = await h.ev(() => events.length);
    // a hard kill of the whole app (like a power cut or "End task" in Task Manager)
    const pid = h.app.process().pid;
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'pipe' }); } catch (e) { /* already gone */ } }
    else { try { h.app.process().kill('SIGKILL'); } catch (e) { /* gone */ } }
    for (let i = 0; i < 30; i++) { await sleep(500); if (process.platform !== 'win32') break; try { if (!/TACTIQ ANALYST\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq TACTIQ ANALYST.exe'], { stdio: 'pipe' }).toString())) break; } catch (e) { break; } }
    await sleep(1500);
    try { h = await launch(); } catch (e) { console.log('INFO relaunch failed once: ' + e.message.split('\n')[0]); await sleep(4000); h = await launch(); }
    page = h.page;
    const asked = await h.waitFor(() => !document.querySelector('#dlg').classList.contains('hidden') && /did not close properly/.test(document.querySelector('#dlgTitle').textContent), 60000);
    check('after the app was killed it offers to restore the work', asked);
    if (asked) { await page.click('#dlgFoot .primary'); check('unsaved tag restored', await h.waitFor(n => project.file && events.length === n, 60000, n), await h.ev(() => events.length)); }
    const logs = fs.existsSync(path.join(UD, 'logs')) ? fs.readdirSync(path.join(UD, 'logs')).map(f => fs.readFileSync(path.join(UD, 'logs', f), 'utf8')).join('') : '';
    check('log file written', /start TACTIQ ANALYST/.test(logs) && /did not close properly/.test(logs), logs.split('\n').slice(-4).join(' / '));
  });
  await step('formats', async () => {
    await h.ev(() => showDashboard()); await h.wait(300); await page.click('#dQuick'); await h.wait(300);
    // (the Linux ffmpeg used for development crashes on MPEG-TS files; the Windows one does not)
    for (const f of ['camcorder.mts', 'old.avi', 'web.webm'].filter(x => process.platform === 'win32' || !/mts$/.test(x))) {
      await h.open(path.join(MEDIA, f)); await page.click('#btnLoad');
      // 5.0: a second video in an open project – the app asks what it is: here another match, without a project
      await h.wait(800); if (await h.ev(() => !document.querySelector('#dlg').classList.contains('hidden'))) await page.click((await h.ev(() => !!document.querySelector('#dlgBody [data-vu=quick]'))) ? '#dlgBody [data-vu=quick]' : '#dlgFoot .primary').catch(() => {});
      const ok = await h.waitFor(n => videoInfo && videoInfo.name === n && video.readyState >= 2 && video.duration > 4, 180000, f);
      let plays = false; if (ok) { await h.ev(() => { video.currentTime = 1; video.play(); }); await h.wait(1200); plays = await h.ev(() => video.currentTime > 1.3); await h.ev(() => video.pause()); }
      check('opens and plays ' + f, ok && plays, await h.ev(() => JSON.stringify({ name: videoInfo.name, d: video.duration, play: videoInfo.playPath })));
    }
  });
  // 3.4: the tracker and 🎯 follow on real football pictures (Spain v England, 720p, from testdata/)
  await step('tracking', async () => {
    const clip = path.join(REPO, 'testdata', 'clips', '54_22_build-up_54_37_attacking_1.mp4');
    if (!fs.existsSync(clip)) { check('football test clip present', false, clip); return; }
    fs.copyFileSync(clip, path.join(MEDIA, 'football.mp4'));
    await h.open(path.join(MEDIA, 'football.mp4')); await page.click('#btnLoad');
    await h.wait(800); if (await h.ev(() => !document.querySelector('#dlg').classList.contains('hidden'))) await page.click('#dlgFoot .primary').catch(() => {});
    const ok = await h.waitFor(() => videoInfo && videoInfo.name === 'football.mp4' && video.readyState >= 2, 60000);
    check('football clip opens', ok);
    await page.click('[data-tab=track]').catch(() => {}); await h.wait(300);
    const run = await h.ev(async () => { const t0 = Date.now(); const r = await aiRunPieces({ start: 2, duration: 4, quality: 'fast', stride: 2, ball: 'off' }); return { ok: !!(r && r.ok), err: r && r.error, tracks: r && r.tracks ? r.tracks.length : 0, teams: r && r.tracks ? [r.tracks.filter(t => t.team === 'A').length, r.tracks.filter(t => t.team === 'B').length] : null, provider: r && r.meta && r.meta.provider, fps: r && r.meta && r.meta.framesPerSecond, cam: r && r.camera ? r.camera.length : 0, sec: (Date.now() - t0) / 1000 }; });
    note('ai tracking', run);
    check('AI finds and follows the players (both teams)', run.ok && run.tracks >= 15 && run.teams[0] >= 6 && run.teams[1] >= 6 && run.cam > 40, JSON.stringify(run));
    // one click on a player (a little above his feet) → the AI follows him
    const f = await h.ev(async () => {
      video.pause(); video.currentTime = 2.013; await new Promise(r => setTimeout(r, 500));
      const tk = newTrack({ team: 'Home', label: 'F1' }); TR.sel = tk.id;
      setPoint(tk, video.currentTime, { x: 0.6612, y: 0.495, src: 'manual', vis: 'v' });
      TR.settings.followMax = 3; const t0 = Date.now();
      await startFollow(tk, video.currentTime, 0.6612, 0.495);
      const p0 = tk.points[0];
      return { n: tk.points.length, follow: tk.points.filter(p => p.src === 'follow').length, snapped: !!p0.snapped, y0: p0.y, last: tk.points[tk.points.length - 1].t, sec: (Date.now() - t0) / 1000 };
    });
    note('follow', f);
    check('🎯 one click follows the player', f.follow >= 15 && f.snapped && f.last > 4.4, JSON.stringify(f));
    // 3.5: the AI's boxes on everyone in the picture; a ring for an untracked player = a new track, followed;
    // players stand in front of what lies on the grass
    const b = await h.ev(async () => {
      video.pause(); video.currentTime = 3.0; await new Promise(r => setTimeout(r, 600));
      TR.settings.followMax = 30; TR.anns = []; annOpen(); annSetTool('ring');
      const t0 = Date.now(); while (Date.now() - t0 < 60000 && !pickBoxes().length && !PK.err) await new Promise(r => setTimeout(r, 250));
      const boxes = pickBoxes(), free = boxes.filter(x => !pickTrackOf(x) && x.y > 0.2).sort((p, q) => q.h - p.h)[0];
      if (!free) return { n: boxes.length, err: PK.err, ms: PK.ms };
      const r = annView.getBoundingClientRect();
      return { n: boxes.length, ms: PK.ms, x: r.left + (free.x + free.w / 2) * r.width, y: r.top + (free.y + free.h * 0.6) * r.height, nt: TR.tracks.length };
    });
    note('player boxes', { n: b.n, ms: b.ms, err: b.err });
    check('👥 boxes on the players of the picture', b.n >= 12, JSON.stringify(b));
    if (b.x != null) {
      await page.mouse.click(b.x, b.y);
      await h.waitFor(() => (TR.anns || []).length === 1 && FOL.on, 10000);
      await h.waitFor(() => !FOL.on && !FQ.list.length, 120000);
      const r = await h.ev(nt => { const a = TR.anns[0], tk = a && annTrack(a.tracks[0]); return { anns: TR.anns.length, newTrack: TR.tracks.length === nt + 1, covers: !!tk && pickCovers(tk, a.t0, Math.min(3, a.t1 - a.t0 - 0.3)), n: tk ? tk.points.length : 0 }; }, b.nt);
      check('a ring on an untracked player tracks and follows him', r.anns === 1 && r.newTrack && r.covers, JSON.stringify(r));
      const k = await h.ev(() => { const a = TR.anns[0], tk = annTrack(a.tracks[0]), t = video.currentTime, p = annPos(tk, t), W = 1280, H = 720;
        const keep = TR.anns; TR.anns = [{ id: 'kz', type: 'zone', tracks: [], t0: a.t0, t1: a.t1, color: '#3ef0ff', text: '', img: [p.x - 0.05, p.y - 0.12, p.x + 0.05, p.y + 0.02] }];
        const sum = frame => { const c = document.createElement('canvas'); c.width = W; c.height = H; drawAnnotations(c.getContext('2d'), W, H, t, { frame }); const d = c.getContext('2d').getImageData(Math.round(p.x * W - 6), Math.round(p.y * H - 30), 12, 26).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s; };
        const r = { keyed: sum(video), plain: sum(null) }; TR.anns = keep; return r; });
      check('players in front of a zone on the grass (keying)', k.keyed < k.plain * 0.85, JSON.stringify(k));
      await h.shot('09-ring-picked');
      // 3.6: the broadcast look on this PC – its fonts, and the time of a 1080p frame with the video under it
      const lk = await h.ev(async () => {
        await Promise.all(['400 40px "TQ Michroma"', '700 40px "TQ Barlow"', '500 40px "TQ Barlow"', '700 40px "TQ Barlow Condensed"', '600 40px "TQ Barlow Condensed"'].map(f => document.fonts.load(f)));
        const fonts = [...document.fonts].filter(f => /^"?TQ /.test(f.family) && f.status === 'loaded').length;
        const a = TR.anns[0], t = video.currentTime, W = 1920, H = 1080, keep = TR.anns;
        const near = TR.tracks.filter(x => x.kind === 'player' && annPos(x, t)).slice(0, 3).map(x => x.id);
        const run = anns => {
          TR.anns = anns.map((x, i) => Object.assign({ id: 'lk' + i, t0: a.t0, t1: a.t1, color: '#ffd23b', text: '', tracks: [] }, x));
          const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(video, 0, 0, W, H);
          const t0 = performance.now(); drawAnnotations(g, W, H, t, { frame: video }); return Math.round(performance.now() - t0);
        };
        const r = { fonts, real: annGround(t, W, H).real, ring: run([{ type: 'ring', tracks: [a.tracks[0]] }]), line: near.length >= 2 ? run([{ type: 'chain', tracks: near }]) : null,
          zone: run([{ type: 'zone', img: [0.3, 0.5, 0.6, 0.8], text: '1', opt: { focus: true } }]), caption: run([{ type: 'caption', text: 'Build-up | Through the middle', color: '#d62b2b' }]) };
        TR.anns = keep; return r;
      });
      note('broadcast graphics, ms per 1080p frame', lk);
      check('📺 broadcast fonts and graphics on this PC', lk.fonts >= 5 && lk.ring < 250 && lk.caption < 250 && lk.zone < 400, JSON.stringify(lk));
      // 3.7: zone shapes (in picture coordinates here – this project has no pitch calibration), with sizes and a wall
      const zs = await h.ev(() => {
        const a = TR.anns[0], t = video.currentTime, W = 1280, H = 720, keep = TR.anns, out = {};
        const shapes = { rect: [[0.3, 0.5], [0.5, 0.7]], ellipse: [[0.5, 0.6], [0.58, 0.6]], diamond: [[0.3, 0.5], [0.5, 0.7]], hex: [[0.3, 0.5], [0.5, 0.7]], tri: [[0.3, 0.7], [0.4, 0.5], [0.5, 0.7]], poly: [[0.3, 0.6], [0.4, 0.5], [0.5, 0.55], [0.48, 0.7], [0.35, 0.72]] };
        Object.entries(shapes).forEach(([sh, pts]) => {
          TR.anns = [Object.assign({ id: 'zs', type: 'zone', tracks: [], t0: a.t0, t1: a.t1, color: '#ffd23b', text: '1', opt: { lengths: true, wall: true } }, annZoneFields(sh, pts, true))];
          const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(video, 0, 0, W, H);
          const base = g.getImageData(0, 0, W, H).data; drawAnnotations(g, W, H, t, { frame: video }); const d = g.getImageData(0, 0, W, H).data;
          let n = 0; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) > 30) n++;
          out[sh] = n;
        });
        TR.anns = keep; return out;
      });
      check('zone shapes draw (rectangle, circle, diamond, hexagon, triangle, polygon)', Object.values(zs).every(n => n > 200), JSON.stringify(zs));
      // 4.2: the analysis graphics (scan, passes, pressure, shadow, space, shot, free kick, grid, timer, ball trail,
      // vision 2.0, players inside a zone) – two made-up teams on a made-up calibration, each graphic drawn alone
      const an = await h.ev(() => {
        const t = video.currentTime, W = 1280, H = 720, keep = { anns: TR.anns, tracks: TR.tracks.slice(), cals: TR.cals.slice() }, out = {};
        const img = [[0.1, 0.3], [0.9, 0.3], [0.95, 0.95], [0.05, 0.95]], pit = [[20, 10], [85, 10], [85, 60], [20, 60]], Hc = solveHomography(img, pit), Hi = inv3(Hc);
        TR.cals = [{ id: 'smk42', t: 0, type: 'hom', points: img.map((q, i) => ({ img: q, pitch: pit[i] })), H: Hc }];
        const at = (X, Y) => { const r = applyH(Hi, X, Y); return { x: r[0], y: r[1] }; };
        const mk = (team, X, Y, kind = 'player') => { const tk = newTrack({ team, kind, label: team[0] + X }); [-1, 0, 1, 3].forEach(d => { const q = at(X, Y); setPoint(tk, t + d, { x: q.x, y: q.y, src: 'manual', vis: 'v' }); }); return tk; };
        const H1 = mk('Home', 50, 35), H2 = mk('Home', 62, 25), H3 = mk('Home', 60, 48), H4 = mk('Home', 40, 30), A1 = mk('Away', 53, 33), A2 = mk('Away', 66, 38), A3 = mk('Away', 45, 45), A4 = mk('Away', 70, 20);
        const ball = newTrack({ kind: 'ball', label: 'Ball' }); [[-1.2, 45, 30], [-0.6, 48, 33], [0, 50, 35]].forEach(([d, X, Y]) => { const q = at(X, Y); setPoint(ball, t + d, { x: q.x, y: q.y, src: 'manual', vis: 'v' }); });
        const kinds = { scan: { tracks: [H1.id], pt: { m: [70, 35] } }, passes: { tracks: [H1.id] }, pressure: { tracks: [H1.id] }, cover: { tracks: [A1.id, H1.id] }, space: {}, shot: { tracks: [H3.id] },
          freekick: { pt: { m: [70, 30] } }, pitch: { team: 'Home' }, timer: { pos: [0.85, 0.15], text: 'Counter-press' }, balltrail: {}, vision: { tracks: [H2.id, H3.id], opt: { blind: true } },
          zone: { shape: 'rounded', zone: [44, 28, 58, 42], opt: { count: true } } };
        let ms = 0;
        Object.entries(kinds).forEach(([k, f]) => {
          TR.anns = [Object.assign({ id: 'an' + k, type: k, tracks: [], t0: t - 1, t1: t + 3, color: '#ffd23b', text: '' }, f)];
          const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(video, 0, 0, W, H);
          const base = g.getImageData(0, 0, W, H).data, t1 = performance.now(); drawAnnotations(g, W, H, t, { frame: video }); ms += performance.now() - t1; const d = g.getImageData(0, 0, W, H).data;
          let n = 0; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) > 30) n++;
          out[k] = n;
        });
        TR.anns = keep.anns; TR.tracks = keep.tracks; TR.cals = keep.cals;
        return { out, ms: Math.round(ms) };
      });
      note('analysis graphics (4.2), pixels changed', an);
      check('📊 analysis graphics draw (scan, passes, pressure, shadow, space, shot, free kick, grid, timer, ball trail, vision, 3 v 2)', Object.values(an.out).every(n => n > 150) && an.ms < 4000, JSON.stringify(an));
      await h.ev(() => annClose());
    }
  });
  // 4.3: the code window in the Code tab and in a window of its own (a second monitor)
  await step('code window (4.3)', async () => {
    await page.click('#rightTabs [data-tab="code"]'); await h.wait(600);
    const d = await h.ev(() => ({ docked: document.querySelectorAll('#codeWindow .cwl-code').length, links: cwActive() ? cwActive().links.length : 0 }));
    note('code window', d);
    const pr = h.app.waitForEvent('window', { timeout: 30000 });
    await page.click('#codeWindow .cwl-popbtn');
    const pop = await pr; await pop.waitForLoadState('domcontentloaded'); await pop.waitForTimeout(2000);
    const n0 = await h.ev(() => events.length);
    const pid = await pop.evaluate(() => { const L = POP.layout, C = POP.cat; const it = L && C && L.items.find(i => i.kind === 'code' && C.codes[i.ref] && C.codes[i.ref].type === 'instant'); return it ? it.id : null; });
    if (pid) await pop.click(`[data-id="${pid}"]`);
    await pop.waitForTimeout(800);
    const n1 = await h.ev(() => events.length), btns = await pop.evaluate(() => document.querySelectorAll('.cwl-code').length);
    const f = path.join(OUT, '07-code-window.jpg');
    await pop.screenshot({ path: f, type: 'jpeg', quality: 40 }).catch(() => {});
    if (GH && fs.existsSync(f)) console.log('SMOKE-SHOT 07-code-window ' + fs.readFileSync(f).toString('base64'));
    await pop.click('.cwl-popbtn').catch(() => {});
    const back = await h.waitFor(() => !CWH.popped && !!document.querySelector('#codeWindow .cwl-docked'), 15000);
    check('🎛 code window: in the Code tab and in its own window (a press there tags here)', d.docked > 20 && d.links > 10 && btns === d.docked && n1 === n0 + 1 && back, JSON.stringify({ d, btns, n0, n1, back }));
  });
  // 4.4: live capture – record the (fake) camera and the screen while tagging, replay, pause, finish into the project video
  await step('live capture (4.4)', async () => {
    const dlg = re => h.waitFor(r => Dlg.isOpen() && new RegExp(r).test($('#dlgTitle').textContent), 15000, re);
    const liveProject = async name => {
      await page.click('#btnLive'); await dlg('Live match');
      await page.click('[data-lm="rec"]');
      await h.waitFor(() => Dlg.isOpen() && /Live capture|New project/.test($('#dlgTitle').textContent), 10000);
      if (await h.ev(() => /New project for the live match/.test($('#dlgFoot').textContent))) await page.click('#dlgFoot .primary');
      await dlg('New project for the live match');
      await page.fill('#pfName', name); await page.fill('#pfHome', 'Blue'); await page.fill('#pfAway', 'Red');
      await h.open(PROJ); await page.click('#pfDirBtn'); await h.wait(300);
      await page.click('#dlgFoot .primary');
      return dlg('record while you tag');
    };
    const tagKey = async () => {
      const k = await h.ev(() => { const e = Object.entries(VOC.hotkeys).find(([k, v]) => v.kind === 'code' && v.item.type !== 'duration' && /^[A-Z]$/.test(k)); return e ? e[0] : 'P'; });
      await h.ev(() => document.activeElement && document.activeElement.blur());
      const n0 = await h.ev(() => events.length), t0 = await h.ev(() => capTime());
      await page.keyboard.press(k.toLowerCase());
      await h.waitFor(n => events.length > n, 3000, n0);
      return h.ev(([t0]) => { const e = events[events.length - 1]; return { t: e.t, t0, t1: capTime() }; }, [t0]);
    };
    check('📹 live capture: a new project for the live match, then the source dialog', await liveProject('Smoke live'));
    await page.click('[data-lcsrc="screen"]');
    const scr = await h.waitFor(() => document.querySelectorAll('#lcGrid [data-lcid^="screen"]').length > 0, 20000);
    const srcs = await h.ev(() => [...document.querySelectorAll('#lcGrid [data-lcid]')].map(b => b.textContent.trim()).slice(0, 12));
    note('live capture sources', srcs);
    check('📹 live capture: windows and screens of this PC listed', scr, srcs.join(' | '));
    await h.shot('08-live-sources');
    await page.click('[data-lcsrc="camera"]');
    const cam = await h.waitFor(() => $('#lcCamSel').value && $('#lcPrev').videoWidth > 0, 20000);
    await h.ev(() => { const s = $('#lcMicSel'); if (s.options.length > 1) { s.value = s.options[1].value; s.dispatchEvent(new Event('change')); } });
    check('📹 live capture: camera found, preview plays', cam, await h.ev(() => $('#lcCamSel').selectedOptions[0] && $('#lcCamSel').selectedOptions[0].textContent));
    await page.click('#dlgFoot .primary');
    const rec = await h.waitFor(() => CAP.on && CAP.started && $('#capLive').videoWidth > 0, 20000);
    await h.wait(3500);
    const fmt = await h.ev(() => ({ kind: CAP.kind, mime: CAP.mime, codecs: CAP.codecs, audio: CAP.stream.getAudioTracks().length, fr: CAP.entries.length, size: CAP.size, set: (({ width, height, frameRate }) => ({ width, height, frameRate }))(CAP.stream.getVideoTracks()[0].getSettings()) }));
    note('live capture format', fmt);
    check('📹 live capture: recording (MP4 H.264 + Opus) with the replay index', rec && fmt.kind === 'mp4' && fmt.codecs && fmt.codecs.some(c => /^avc1\./.test(c)) && fmt.fr >= 2, JSON.stringify(fmt));
    const tg = await tagKey();
    check('📹 live capture: a hotkey tags at the recording time', tg.t >= tg.t0 - 0.05 && tg.t <= tg.t1 + 0.05 && tg.t > 3, JSON.stringify(tg));
    await h.shot('08-live');
    await page.keyboard.press('ArrowLeft');
    const rp = await h.waitFor(() => RP.on && RP.v.readyState >= 2 && !RP.v.paused && RP.v.currentTime > 0, 10000);
    await h.wait(1200);
    const rpd = await h.ev(() => ({ t: RP.on ? RP.v.currentTime : -1, live: capTime(), rec: CAP.rec.state }));
    await h.shot('09-live-replay');
    await page.keyboard.press('Escape');
    const back = await h.waitFor(() => !RP.on, 5000);
    check('📹 live capture: ← replays the last seconds while recording, Esc = live', rp && back && rpd.rec === 'recording' && rpd.t > 0 && rpd.live - rpd.t > 2 && rpd.live - rpd.t < 8, JSON.stringify(rpd));
    await page.click('#capPause'); await h.wait(1000);
    const pz = await h.ev(() => ({ st: CAP.rec.state, t: capTime() })); await h.wait(800);
    const pz2 = await h.ev(() => capTime());
    await page.click('#capResume'); await h.wait(2000);
    check('📹 live capture: half-time pause stops the clock', pz.st === 'paused' && Math.abs(pz.t - pz2) < 0.02, JSON.stringify({ pz, pz2 }));
    const recT = await h.ev(() => capTime());
    await page.click('#capStopB'); await dlg('Stop the recording'); await page.click('#dlgFoot .primary');
    const fin = await h.waitFor(() => hasVideo() && !CAP.on && !CAP.finishing && video.readyState >= 2, 90000);
    const fd = await h.ev(() => ({ dur: video.duration, path: videoInfo.path, n: events.length, file: project.file }));
    note('live capture finished', fd);
    check('📹 live capture: ■ Stop & finish → the project video, tags in place', fin && Math.abs(fd.dur - recT) < 1.5 && /\.mp4$/.test(fd.path) && fs.existsSync(fd.path) && fd.n >= 1, JSON.stringify(fd) + ' rec ' + recT);
    // the screen, with the PC sound when the PC can give it
    if (await liveProject('Smoke live screen')) {
      await page.click('[data-lcsrc="screen"]');
      await h.waitFor(() => document.querySelectorAll('#lcGrid [data-lcid^="screen"]').length > 0, 20000);
      await page.click('#lcGrid [data-lcid^="screen"]');
      await page.click('#dlgFoot .primary');
      const sr = await h.waitFor(() => CAP.on && CAP.started && $('#capLive').videoWidth > 0, 20000);
      const sd = await h.ev(() => CAP.on ? { audio: CAP.stream.getAudioTracks().length, set: (({ width, height, frameRate }) => ({ width, height, frameRate }))(CAP.stream.getVideoTracks()[0].getSettings()) } : null);
      note('live capture of the screen', sd);
      await h.wait(3500);
      if (sr) await h.ev(() => capStop(false));
      const sf = await h.waitFor(() => hasVideo() && !CAP.on && !CAP.finishing && video.readyState >= 2 && video.duration > 2.5, 90000);
      check('📹 live capture: the screen recorded and finished', sr && sf, JSON.stringify(sd));
    } else check('📹 live capture: the screen recorded and finished', false, 'no source dialog');
  });
  await h.close();
  const failed = results.filter(r => !r.ok);
  const total = ((Date.now() - T0) / 1000).toFixed(0);
  console.log(`\n${results.length - failed.length}/${results.length} passed in ${total} s`);
  failed.forEach(r => console.log('  ✗ ' + r.name + ' — ' + r.info.slice(0, 300)));
  fs.writeFileSync(path.join(OUT, 'smoke-results.json'), JSON.stringify({ results, timings }, null, 1));
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Smoke test of the installed app: ${results.length - failed.length}/${results.length} passed (${total} s)\n\n| | Check | Details |\n|---|---|---|\n` +
      results.map(r => `| ${r.ok ? '✅' : '❌'} | ${r.name} | ${r.info.replace(/\|/g, '/').replace(/\r?\n/g, ' ').slice(0, 160)} |`).join('\n') + '\n\n' +
      Object.entries(timings).map(([k, v]) => `- **${k}**: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') + '\n');
  }
  if (GH) console.log(`::notice title=Smoke test::${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
