// Playwright harness for the TACTIQ ANALYST end-to-end tests (development copy, Linux + Xvfb).
//   TQ_REPO=/path/to/repo node tNN.js
'use strict';
const REPO = process.env.TQ_REPO || '/home/claude/voicetag';
const { _electron: electron } = require(REPO + '/node_modules/playwright-core');
const path = require('path'), fs = require('fs');
const TEST = path.basename(process.argv[1] || 'x', '.js');
let pass = 0, fail = 0;
function check(name, ok, info = '') {
  if (ok) pass++; else fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' && info != null ? '  — ' + String(info).slice(0, 500) : ''));
}
function summary() { console.log(`${pass}/${pass + fail} passed`); try { fs.appendFileSync('/tmp/e2e/summary.txt', `${TEST}: ${pass}/${pass + fail} passed ${fail} fails\n`); } catch (e) { /* */ } process.exitCode = fail ? 1 : 0; }
async function launch({ userData, args = [], env = {} } = {}) {
  const UD = userData || '/tmp/e2e/home_' + TEST;
  fs.mkdirSync(UD, { recursive: true });
  const app = await electron.launch({
    executablePath: REPO + '/node_modules/electron/dist/electron',
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...args, REPO],
    env: Object.assign({}, process.env, { TACTIQ_USERDATA: UD, HOME: UD + '/home', ELECTRON_ENABLE_LOGGING: '1' }, env), timeout: 120000
  });
  await app.evaluate(({ dialog, shell }) => {
    shell.showItemInFolder = () => {}; shell.openPath = async () => ''; shell.openExternal = async () => {};
    global.__open = []; global.__save = [];
    dialog.showOpenDialog = async () => { const p = global.__open.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showSaveDialog = async () => { const p = global.__save.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  const page = await app.firstWindow();
  const errors = [], warns = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_CERT|net::ERR|favicon/.test(m.text())) errors.push('CONSOLE ' + m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1600, height: 950 }).catch(() => {});
  const h = {
    app, page, errors, warns, REPO,
    open: p => app.evaluate((_, p) => global.__open.push(p), p),
    save: p => app.evaluate((_, p) => global.__save.push(p), p),
    ev: (fn, arg) => page.evaluate(fn, arg),
    wait: ms => page.waitForTimeout(ms),
    async waitFor(fn, ms = 20000, arg) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await page.evaluate(fn, arg)) return true; } catch (e) { /* busy */ } await page.waitForTimeout(250); } return false; },
    async shot(file, opts = {}) { await page.screenshot(Object.assign({ path: file, type: file.endsWith('.png') ? 'png' : 'jpeg' }, file.endsWith('.png') ? {} : { quality: 80 }, opts)).catch(() => {}); },
    async close() { try { fs.writeFileSync('/tmp/e2e/warn_' + TEST + '.log', warns.concat(errors).join('\n')); } catch (e) { /* */ } const pr = app.process(); const t = setTimeout(() => { try { pr.kill(); } catch (e) { /* */ } }, 10000); try { await app.close(); } catch (e) { /* */ } clearTimeout(t); }
  };
  return h;
}
// open a video as a new project through the app's own flow (tests/smoke uses the same steps)
async function newProject(h, video, dir, name = 'Test') {
  const page = h.page;
  await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
  fs.mkdirSync(dir, { recursive: true });
  return { page, video, dir, name };
}
module.exports = { launch, check, summary, newProject, REPO };
// new project with a video, the way a user does it (dashboard → New → name, folder, video)
async function makeProject(h, { video, dir, name = 'Test', home = 'Spain', away = 'England' }) {
  const page = h.page;
  await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await page.click('#dNew'); await h.wait(400);
  await page.fill('#pfName', name); await page.fill('#pfHome', home); await page.fill('#pfAway', away);
  await h.open(dir); await page.click('#pfDirBtn'); await h.wait(300);
  await h.open(video); await page.click('#pfVidBtn'); await h.wait(300);
  await page.click('#dlgFoot .primary');
  return h.waitFor(() => typeof hasVideo === 'function' && hasVideo() && video.readyState >= 2 && project.file, 60000);
}
module.exports.makeProject = makeProject;
