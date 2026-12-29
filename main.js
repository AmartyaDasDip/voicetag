// VoiceTag – Electron main process
'use strict';
const { app, BrowserWindow, protocol, ipcMain, dialog, session, Menu, shell, utilityProcess, screen, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const exporter = require('./exporter');
const capture = require('./capture');
let liveCap = null;          // 4.4: live capture (recording files, replay index, sources)
let closeWhileRecording = false;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

// 3D view: if Windows has no usable graphics driver for WebGL, fall back to software rendering.
// Safe here because the window only ever shows the app's own local pages (web links open in the browser).
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

const RENDERER_DIR = path.join(__dirname, 'renderer');
// keep settings, tags and season data from the VoiceTag versions
app.setName('TACTIQ ANALYST');
app.setPath('userData', path.join(app.getPath('appData'), 'VoiceTag'));
if (process.env.TACTIQ_USERDATA) app.setPath('userData', process.env.TACTIQ_USERDATA);   // tests run with their own settings folder

/* ------------------------------------------------------------------ LOG FILE
   Errors and important events go to <settings folder>/logs/tactiq-YYYY-MM-DD.log (kept 14 days, at most 10 MB a day).
   Help → Troubleshooting opens the folder or copies a diagnostic report. */
const logDir = () => path.join(app.getPath('userData'), 'logs');
let logFile = null;
function logLine(level, src, msg) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    if (!logFile || !logFile.includes(day)) {
      fs.mkdirSync(logDir(), { recursive: true }); logFile = path.join(logDir(), 'tactiq-' + day + '.log');
      fs.readdirSync(logDir()).filter(f => /^tactiq-.*\.log$/.test(f)).sort().slice(0, -14).forEach(f => { try { fs.rmSync(path.join(logDir(), f)); } catch (e) { /* in use */ } });
    }
    try { if (fs.statSync(logFile).size > 10 * 1048576) return; } catch (e) { /* new file */ }
    fs.appendFileSync(logFile, new Date().toISOString() + ' ' + String(level).toUpperCase().padEnd(5) + ' [' + src + '] ' + String(msg).replace(/\r?\n/g, ' ⏎ ').slice(0, 4000) + '\n');
  } catch (e) { /* logging must never break the app */ }
}
function readLogTail(n) {
  try { const files = fs.readdirSync(logDir()).filter(f => /^tactiq-.*\.log$/.test(f)).sort(); let lines = []; for (let i = files.length - 1; i >= 0 && lines.length < n; i--) lines = fs.readFileSync(path.join(logDir(), files[i]), 'utf8').split('\n').filter(Boolean).concat(lines); return lines.slice(-n); } catch (e) { return []; }
}
process.on('uncaughtException', err => logLine('error', 'main', 'uncaught: ' + (err && err.stack || err)));
process.on('unhandledRejection', err => logLine('error', 'main', 'unhandled promise: ' + (err && err.stack || err)));
// In the installed app the model sits in resources/model, during development in ./model
function modelFile() {
  const candidates = [
    path.join(process.resourcesPath || '', 'model', 'model.tar.gz'),
    path.join(__dirname, 'model', 'model.tar.gz')
  ];
  return candidates.find(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }) || null;
}
function ffmpegPath() {
  try {
    let p = require('ffmpeg-static');
    if (p) p = p.replace('app.asar', 'app.asar.unpacked');
    if (p && fs.existsSync(p)) return p;
  } catch (e) { /* not installed */ }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.gz': 'application/gzip', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo', '.ts': 'video/mp2t', '.mts': 'video/mp2t', '.m2ts': 'video/mp2t'
};
const mimeOf = p => MIME[path.extname(p).toLowerCase()] || 'application/octet-stream';

const allowedMedia = new Set();

async function serveMedia(request, filePath) {
  if (!filePath || !allowedMedia.has(path.resolve(filePath))) return new Response('Not allowed', { status: 403 });
  let stat;
  try { stat = await fs.promises.stat(filePath); } catch (e) { return new Response('Not found', { status: 404 }); }
  const size = stat.size, type = mimeOf(filePath);
  const range = request.headers.get('range');
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (!m[1] && m[2]) { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    const stream = fs.createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(stream), {
      status: 206,
      headers: {
        'Content-Type': type, 'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes'
      }
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(filePath)), {
    status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' }
  });
}

async function handleApp(request) {
  const url = new URL(request.url);
  if (url.pathname === '/__media') return serveMedia(request, url.searchParams.get('p'));
  let rel = decodeURIComponent(url.pathname);
  let file;
  if (rel.startsWith('/model/')) {
    file = modelFile();
    if (!file) return new Response('Voice model missing', { status: 404 });
  } else {
    if (rel === '/' || rel === '') rel = '/index.html';
    file = path.normalize(path.join(RENDERER_DIR, rel));
    if (!file.startsWith(RENDERER_DIR)) return new Response('Forbidden', { status: 403 });
  }
  try {
    const data = await fs.promises.readFile(file);
    return new Response(data, { status: 200, headers: { 'Content-Type': mimeOf(file) } });
  } catch (e) {
    return new Response('Not found', { status: 404 });
  }
}

let win = null;
const closing = { state: 'open', timer: null };      // open → asked → ready
function closeNow() { clearTimeout(closing.timer); closing.state = 'ready'; try { if (win && !win.isDestroyed()) win.close(); } catch (e) { /* gone */ } }
ipcMain.on('close-state', (e, s) => {
  if (closing.state !== 'asked') return;
  clearTimeout(closing.timer);
  if (s === 'saving') closing.timer = setTimeout(closeNow, 180000);
  else if (s === 'stay') closing.state = 'open';
  else closeNow();
});
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 950, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0e1217', title: 'TACTIQ ANALYST',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadURL('app://voicetag/index.html');
  win.on('close', e => {
    // 4.4: a live match is being recorded – ask first (the file is kept and finished at the next start)
    if (liveCap && liveCap.active() && !closeWhileRecording) {
      e.preventDefault();
      dialog.showMessageBox(win, { type: 'warning', buttons: ['Keep recording', 'Close now'], defaultId: 0, cancelId: 0, title: 'Live recording', noLink: true,
        message: 'A live match is being recorded.',
        detail: 'Press ■ Stop & finish first to get the finished video now.\n\nIf you close now, the video recorded so far is kept and finished the next time you open TACTIQ ANALYST.' })
        .then(async r => { if (r.response === 1) { closeWhileRecording = true; await liveCap.abandon(); try { win.close(); } catch (err) { /* ignore */ } } });
      return;
    }
    // the window writes its crash copy and saves the open project, then says it is ready (close-state)
    const wc = win.webContents;
    if (closing.state === 'ready' || !wc || wc.isDestroyed() || wc.isCrashed() || wc.isLoadingMainFrame()) return;
    e.preventDefault();
    if (closing.state === 'asked') return;                          // ✕ clicked again while it saves
    closing.state = 'asked'; closing.timer = setTimeout(closeNow, 6000);   // a window that does not answer is closed anyway
    try { wc.send('app-closing'); } catch (err) { closeNow(); }
  });
  // the page reloads (or its process died): a recording it was making cannot go on – keep the file for finishing later
  win.webContents.on('did-start-loading', () => { if (liveCap && liveCap.active()) liveCap.abandon(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // the window's process crashed: log it and reload – the app then offers the automatically saved work
  win.webContents.on('render-process-gone', (e, d) => {
    logLine('error', 'main', 'window process gone: ' + d.reason + ' (exit code ' + d.exitCode + ')');
    if (d.reason === 'clean-exit') return;
    if (liveCap && liveCap.active()) liveCap.abandon();
    startState.rendererCrashes++;
    if (startState.rendererCrashes <= 3) setTimeout(() => { try { win.webContents.reload(); } catch (err) { logLine('error', 'main', 'reload failed: ' + err.message); } }, 600);
  });
  // 4.3: the code window goes with the main window
  win.on('closed', () => { if (cwWin && !cwWin.isDestroyed()) cwWin.destroy(); cwWin = null; });
  win.on('unresponsive', () => logLine('warn', 'main', 'window not responding'));
  win.on('responsive', () => logLine('info', 'main', 'window responding again'));
}
app.on('child-process-gone', (e, d) => { if (d.reason !== 'clean-exit') logLine('warn', 'main', `${d.type} process gone: ${d.reason} (exit code ${d.exitCode})${d.name ? ' ' + d.name : ''}`); });

function buildMenu() {
  const template = [
    { label: 'File', submenu: [{ role: 'quit', label: 'Exit' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] },
    { label: 'Help', submenu: [{ role: 'toggleDevTools', label: 'Developer tools (for troubleshooting)' }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// open .tactiq project files from Explorer (double-click), one window only
const fileArg = argv => (argv || []).find(x => /\.tactiq$/i.test(x));
let pendingFile = fileArg(process.argv);
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
// "running" marker: if it is still there at the next start, the app did not close properly (crash, power cut, killed)
const lockFile = () => path.join(app.getPath('userData'), 'running.lock');
const startState = { crashed: false, previous: null, rendererCrashes: 0 };
if (primaryInstance) {
  try { if (fs.existsSync(lockFile())) { startState.crashed = true; try { startState.previous = JSON.parse(fs.readFileSync(lockFile(), 'utf8')); } catch (e) { /* unreadable */ } } } catch (e) { /* ignore */ }
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(lockFile(), JSON.stringify({ pid: process.pid, started: new Date().toISOString(), version: app.getVersion() })); } catch (e) { /* ignore */ }
  const os = require('os');
  logLine('info', 'main', `start ${app.getName()} ${app.getVersion()} · Electron ${process.versions.electron} · ${process.platform} ${os.release()} ${process.arch} · ${Math.round(os.totalmem() / 1073741824 * 10) / 10} GB RAM · ${os.cpus().length} threads ${(os.cpus()[0] || {}).model || ''}`);
  if (startState.crashed) logLine('warn', 'main', 'the previous session did not close properly' + (startState.previous ? ' (started ' + startState.previous.started + ', version ' + startState.previous.version + ')' : ''));
  app.on('will-quit', () => { logLine('info', 'main', 'closed normally'); try { fs.rmSync(lockFile(), { force: true }); } catch (e) { /* ignore */ } });
}
app.on('second-instance', (e, argv) => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); const f = fileArg(argv); if (f) win.webContents.send('open-file', f); }
});
ipcMain.handle('pending-file', async () => { const f = pendingFile; pendingFile = null; return f || null; });
app.whenReady().then(() => {
  protocol.handle('app', handleApp);
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' || permission === 'display-capture' || permission === 'clipboard-sanitized-write'));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media' || permission === 'display-capture' || permission === 'clipboard-sanitized-write');
  liveCap = capture.register({ ipcMain, app, session, desktopCapturer, getWins: () => [win, cwWin].filter(w => w && !w.isDestroyed()), allowedMedia, ffmpegPath, exporter, logLine });
  buildMenu();
  createWindow();
  try { const g = app.getGPUFeatureStatus(); logLine('info', 'main', 'graphics: webgl ' + g.webgl + ', video decode ' + g.video_decode + ', 2d canvas ' + g['2d_canvas']); } catch (e) { /* ignore */ }
});
app.on('window-all-closed', () => app.quit());

/* ------------------------------------------------------------------ IPC */
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'qt', 'webm', 'mkv', 'avi', 'wmv', 'asf', 'flv', 'f4v', 'mpg', 'mpeg', 'mpe', 'm2v', 'mp2', 'vob',
  'ts', 'mts', 'm2ts', 'tod', 'mod', '3gp', '3g2', 'ogv', 'ogg', 'mxf', 'dv', 'divx', 'xvid', 'rm', 'rmvb', 'y4m', 'hevc', 'h264', 'h265', '264', '265', 'insv', 'lrv'];
const VIDEO_FILTERS = [{ name: 'All video files', extensions: VIDEO_EXT }, { name: 'All files', extensions: ['*'] }];

ipcMain.handle('open-video', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open match video', properties: ['openFile'], filters: VIDEO_FILTERS });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = path.resolve(r.filePaths[0]);
  allowedMedia.add(p);
  const st = fs.statSync(p);
  return { path: p, name: path.basename(p), size: st.size };
});
ipcMain.handle('register-media', async (e, p) => {
  if (!p) return null;
  p = path.resolve(p);
  try { const st = fs.statSync(p); if (!st.isFile()) return null; allowedMedia.add(p); return { path: p, name: path.basename(p), size: st.size }; }
  catch (err) { return null; }
});
// 5.0: saving over a file that is open in Excel, Word or a PDF reader failed without a word: now it says which file is in
// the way and tries again when it has been closed. False: given up
async function writeFileAsking(file, buf) {
  for (;;) {
    try { await fs.promises.writeFile(file, buf); return true; }
    catch (err) {
      const locked = ['EBUSY', 'EPERM', 'EACCES'].includes(err.code);
      const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Try again', 'Cancel'], defaultId: 0, cancelId: 1, noLink: true, title: 'The file could not be saved',
        message: locked ? `“${path.basename(file)}” is open in another program.` : `“${path.basename(file)}” could not be saved.`,
        detail: locked ? 'Close it there (Excel, Word, a PDF reader …), then press “Try again” – or save it under another name.' : String(err.message || err) });
      if (r.response !== 0) return false;
    }
  }
}
ipcMain.handle('save-file', async (e, { defaultName, filters, data, encoding }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters });
  if (r.canceled || !r.filePath) return null;
  const buf = encoding === 'binary' ? Buffer.from(data) : Buffer.from(String(data), 'utf8');
  return (await writeFileAsking(r.filePath, buf)) ? r.filePath : null;
});
ipcMain.handle('open-text-files', async (e, { filters }) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters });
  if (r.canceled) return [];
  return Promise.all(r.filePaths.map(async p => ({ path: p, text: await fs.promises.readFile(p, 'utf8') })));
});
ipcMain.handle('read-text-files', async (e, paths) => {
  // only VoiceTag project files can be read this way
  return Promise.all((paths || []).filter(p => /\.(vtproj|json|tactiq)$/i.test(p)).map(async p => {
    try { return { path: p, text: await fs.promises.readFile(p, 'utf8') }; } catch (err) { return { path: p, error: String(err.message || err) }; }
  }));
});
ipcMain.handle('open-external', async (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('app-version', async () => app.getVersion());

/* ---------------------------------------------------------------- 4.3: the code window on a second monitor */
// It opens on a display other than the main window's (the whole of it), or where it was last time; the main window
// and it talk through here (cw-to-win / cw-to-main). Closing it docks the code window back into the Code tab.
let cwWin = null;
const cwPlaceFile = () => path.join(app.getPath('userData'), 'codewindow.json');
ipcMain.handle('cw-open', async () => {
  const displays = screen.getAllDisplays();
  if (cwWin && !cwWin.isDestroyed()) { if (cwWin.isMinimized()) cwWin.restore(); cwWin.show(); cwWin.focus(); return { ok: true, displays: displays.length, again: true }; }
  let saved = null; try { saved = JSON.parse(fs.readFileSync(cwPlaceFile(), 'utf8')); } catch (e) { /* first time */ }
  const mainD = win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const other = displays.find(d => d.id !== mainD.id);
  const fits = b => b && displays.some(d => b.x >= d.workArea.x - 8 && b.y >= d.workArea.y - 8 && b.x + b.width <= d.workArea.x + d.workArea.width + 8 && b.y + b.height <= d.workArea.y + d.workArea.height + 8);
  let b, max = false;
  if (saved && fits(saved.bounds)) { b = saved.bounds; max = !!saved.max; }
  else if (other) { b = other.workArea; max = true; }
  else { const wa = mainD.workArea; b = { x: wa.x + Math.round(wa.width * 0.3), y: wa.y + 40, width: Math.round(wa.width * 0.66), height: Math.round(wa.height * 0.78) }; }
  cwWin = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, minWidth: 480, minHeight: 320, backgroundColor: '#06090d', title: 'TACTIQ ANALYST – Code window',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  cwWin.setMenuBarVisibility(false);
  if (max) cwWin.maximize();
  cwWin.loadURL('app://voicetag/codewin.html');
  cwWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  let t = null;
  const keep = () => { clearTimeout(t); t = setTimeout(() => { try { if (cwWin && !cwWin.isDestroyed() && !cwWin.isFullScreen()) fs.writeFileSync(cwPlaceFile(), JSON.stringify({ bounds: cwWin.isMaximized() ? cwWin.getNormalBounds() : cwWin.getBounds(), max: cwWin.isMaximized() })); } catch (e) { /* not kept */ } }, 400); };
  cwWin.on('resize', keep); cwWin.on('move', keep); cwWin.on('maximize', keep); cwWin.on('unmaximize', keep);
  cwWin.on('closed', () => { cwWin = null; if (win && !win.isDestroyed()) win.webContents.send('cw-closed'); });
  const onOther = displays.length > 1 && screen.getDisplayMatching(cwWin.getBounds()).id !== mainD.id;
  logLine('info', 'main', `code window opened (${displays.length} display${displays.length > 1 ? 's' : ''}${onOther ? ', on another one' : ''})`);
  return { ok: true, displays: displays.length, onOther };
});
ipcMain.handle('cw-close', async () => { if (cwWin && !cwWin.isDestroyed()) cwWin.close(); return true; });
ipcMain.handle('cw-fullscreen', async () => { if (cwWin && !cwWin.isDestroyed()) cwWin.setFullScreen(!cwWin.isFullScreen()); return true; });
ipcMain.on('cw-to-win', (e, m) => { if (cwWin && !cwWin.isDestroyed()) cwWin.webContents.send('cw-msg', m); });
ipcMain.on('cw-to-main', (e, m) => { if (win && !win.isDestroyed()) win.webContents.send('cw-from-win', m); });
ipcMain.handle('export-pdf', async (e, { html, defaultName }) => {
  const r = await dialog.showSaveDialog(win, { title: 'Save match report', defaultPath: defaultName || 'match report.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const tmp = path.join(app.getPath('temp'), 'voicetag-report-' + Date.now() + '.html');
  await fs.promises.writeFile(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, width: 1100, height: 1500, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } });
    if (!(await writeFileAsking(r.filePath, pdf))) return null;
    shell.openPath(r.filePath);
    return r.filePath;
  } finally {
    w.destroy();
    fs.promises.unlink(tmp).catch(() => {});
  }
});
ipcMain.handle('open-text-file', async (e, { filters, skipText }) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  if (typeof skipText === 'string' && new RegExp(skipText, 'i').test(f)) return { path: f, text: null };   // a big project is read once, later
  return { path: f, text: await fs.promises.readFile(f, 'utf8') };
});
ipcMain.handle('model-info', async () => ({ available: !!modelFile(), url: 'app://voicetag/model/model.tar.gz' }));
ipcMain.handle('ffmpeg-info', async () => ({ available: !!ffmpegPath() }));
ipcMain.handle('show-in-folder', async (e, p) => { if (p) shell.showItemInFolder(p); });

let currentExport = null, pickedTarget = null;
async function askExportTarget(mode, defaultName) {
  if (mode === 'single') {
    const r = await dialog.showSaveDialog(win, { title: 'Save joined video', defaultPath: defaultName || 'clips.mp4', filters: [{ name: 'MP4 video', extensions: ['mp4'] }] });
    return r.canceled || !r.filePath ? null : r.filePath;
  }
  const dir = defaultName && path.isAbsolute(defaultName) ? path.dirname(defaultName) : undefined;   // 3.8: start in the project's clips/ folder
  const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for the clips', defaultPath: dir, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
}
// 3.3: with annotations the window first asks where to save, then draws the annotation layers, then exports
ipcMain.handle('export-target', async (e, { mode, defaultName } = {}) => {
  const target = await askExportTarget(mode, defaultName);
  pickedTarget = target ? { mode, target } : null;
  return target ? { ok: true } : { ok: false, canceled: true };
});
ipcMain.handle('export-clips', async (e, opts) => {
  const ff = ffmpegPath();
  const overlays = (opts.clips || []).flatMap(c => c ? [c.overlay && c.overlay.path, ...(Array.isArray(c.cards) ? c.cards.map(k => k && k.path) : [])] : []).filter(Boolean).map(f => path.resolve(f));
  try {
    if (!ff) return { ok: false, error: 'ffmpeg is missing. Re-run BUILD.bat to rebuild the app.' };
    if (!opts.videoPath || !fs.existsSync(opts.videoPath)) return { ok: false, error: 'The source video file was not found: ' + opts.videoPath };
    // only annotation layers this app run made itself are used
    (opts.clips || []).forEach(c => { if (c && c.overlay && !(c.overlay.path && annOverlays.has(path.resolve(c.overlay.path)))) delete c.overlay; if (c) c.cards = (Array.isArray(c.cards) ? c.cards : []).filter(k => k && k.path && annOverlays.has(path.resolve(k.path))); });
    let target;
    if (opts.useTarget && pickedTarget && pickedTarget.mode === opts.mode) target = pickedTarget.target;
    else target = await askExportTarget(opts.mode, opts.defaultName);
    pickedTarget = null;
    if (!target) return { ok: false, canceled: true };
    return await runClipExport(e, ff, opts, target);
  } finally { dropOverlays(overlays.filter(p => annOverlays.has(p))); }
});
// 5.2: clips out of several matches (each with its own video) as one video
ipcMain.handle('export-multi', async (e, opts) => {
  const ff = ffmpegPath(); if (!ff) return { ok: false, error: 'The video tool (ffmpeg) is missing from this installation.' };
  if (currentExport) return { ok: false, error: 'Another video is being saved.' };
  const gone = (opts.clips || []).find(c => !c.src || !fs.existsSync(c.src)); if (gone) return { ok: false, error: 'The video file was not found: ' + gone.src };
  const target = opts.target ? path.resolve(opts.target) : await askExportTarget('single', opts.defaultName); if (!target) return { ok: false, canceled: true };
  if (opts.clips.some(c => path.resolve(c.src) === path.resolve(target))) return { ok: false, error: 'Choose another name: this file is one of the match videos.' };
  currentExport = exporter.createJob();
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const r = await exporter.exportMulti({ ffmpeg: ff, clips: opts.clips, target, tempRoot: app.getPath('temp'), job: currentExport, onProgress: p => { try { e.sender.send('export-progress', p); } catch (err) { /* window gone */ } } });
    return Object.assign({ ok: true, path: target }, r);
  } catch (err) {
    if (!currentExport.cancelled) logLine('error', 'export', 'joining matches failed: ' + (err.message || err));
    return { ok: false, error: currentExport.cancelled ? 'Export cancelled' : String(err.message || err) };
  } finally { currentExport = null; }
});
async function runClipExport(e, ff, opts, target) {
  currentExport = exporter.createJob();
  try {
    const out = await exporter.exportClips({
      ffmpeg: ff, videoPath: opts.videoPath, clips: opts.clips, mode: opts.mode, quality: opts.quality, target,
      tempRoot: app.getPath('temp'), job: currentExport, titleDur: opts.titleDur,   // 5.0: the length set for title cards was not passed on
      onProgress: p => { try { e.sender.send('export-progress', p); } catch (err) { /* window gone */ } }
    });
    return { ok: true, path: out };
  } catch (err) {
    if (!(currentExport && currentExport.cancelled)) logLine('error', 'export', 'video export failed: ' + (err.message || err));
    return { ok: false, error: currentExport && currentExport.cancelled ? 'Export cancelled' : String(err.message || err) };
  } finally { currentExport = null; }
}
/* ---- convert any format to a playable MP4 (cached, done once per file) ---- */
const crypto = require('crypto');
let currentConvert = null;
function convertedPathFor(p) {
  const st = fs.statSync(p);
  const key = crypto.createHash('sha1').update(path.resolve(p) + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 16);
  const dir = path.join(app.getPath('userData'), 'converted');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, path.basename(p).replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '_').slice(0, 60) + '-' + key + '.mp4');
}
ipcMain.handle('cached-conversion', async (e, p) => {
  try { const out = convertedPathFor(p); if (fs.existsSync(out)) { allowedMedia.add(path.resolve(out)); return out; } } catch (err) { /* ignore */ }
  return null;
});
ipcMain.handle('convert-video', async (e, p) => {
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'ffmpeg is missing from this build.' };
  if (!p || !fs.existsSync(p)) return { ok: false, error: 'File not found: ' + p };
  const out = convertedPathFor(p);
  if (fs.existsSync(out)) { allowedMedia.add(path.resolve(out)); return { ok: true, path: out, cached: true }; }
  currentConvert = exporter.createJob();
  try {
    const r = await exporter.convertToMp4({
      ffmpeg: ff, input: p, output: out, job: currentConvert,
      onProgress: pr => { try { e.sender.send('convert-progress', pr); } catch (err) { /* ignore */ } }
    });
    allowedMedia.add(path.resolve(out));
    return { ok: true, path: out, remuxed: r.remuxed };
  } catch (err) {
    if (!(currentConvert && currentConvert.cancelled)) logLine('error', 'convert', path.basename(p) + ': ' + (err.message || err));
    return { ok: false, error: currentConvert && currentConvert.cancelled ? 'cancelled' : String(err.message || err) };
  } finally { currentConvert = null; }
});
ipcMain.handle('cancel-convert', async () => { if (currentConvert) exporter.cancel(currentConvert); return true; });

/* ------------------------------------------------------------------ 3D VIDEO (frames from the 3D view → MP4) */
let v3job = null;
const annOverlays = new Set();   // temp annotation layers made by this app run (the only overlay files export-clips accepts)
function dropOverlays(list) { (list || [...annOverlays]).forEach(p => { annOverlays.delete(p); try { fs.rmSync(p, { force: true }); } catch (e) { /* ignore */ } }); }
app.on('will-quit', () => dropOverlays());
ipcMain.handle('ann-overlays-drop', async () => { dropOverlays(); return true; });
function v3Abort() { if (!v3job) return; const j = v3job; v3job = null; try { j.proc.kill('SIGKILL'); } catch (e) { /* ignore */ } try { fs.rmSync(j.part, { force: true }); } catch (e) { /* ignore */ } }
// frames rendered in the window → MP4. Used by the 3D replay (JPEG frames) and by the annotated video (3.1): there the
// frames are transparent PNG overlays that ffmpeg lays over the original video (`under`), with its sound
ipcMain.handle('v3d-begin', async (e, { defaultName, fps, w, h, title, under, overlay, card }) => {
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'ffmpeg is missing from this build.' };
  v3Abort();
  if (under && (!under.path || !allowedMedia.has(path.resolve(under.path)))) return { ok: false, error: 'The video file is not available.' };
  let out, part;
  if (overlay) {   // 3.3: a transparent annotation layer for the clip / playlist export – a temp file, no dialog
    const ext = card ? '.mp4' : '.mov';   // 5.0: a title card (JPEG pictures, no transparency)
    out = path.join(app.getPath('temp'), `tactiq-ann-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`); part = out + '.part' + ext;
  } else {
    const r = await dialog.showSaveDialog(win, { title: title || 'Save 3D video', defaultPath: defaultName || '3D replay.mp4', filters: [{ name: 'MP4 video', extensions: ['mp4'] }] });
    if (r.canceled || !r.filePath) return { ok: false, cancelled: true };
    out = /\.mp4$/i.test(r.filePath) ? r.filePath : r.filePath + '.mp4'; part = out + '.part.mp4';
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const fpsN = Math.max(10, Math.min(60, Number(fps) || 30));
  const W = Math.max(64, Math.round(Number(w) / 2) * 2 || 1280), H = Math.max(64, Math.round(Number(h) / 2) * 2 || 720);
  // 5.0: the video under the graphics with stops and slow motion – its pieces one after another (exporter.js)
  let cut = null;
  if (under && Array.isArray(under.pieces) && under.pieces.length) {
    const info = await exporter.probe(ff, under.path), t0 = Math.max(0, Number(under.t0) || 0);
    cut = exporter.piecesFilter(under.pieces, t0, { W, H, F: fpsN, audio: !!under.sound && !!info.acodec });
  }
  const args = cut
    ? ['-hide_banner', '-y', '-ss', String(Math.max(0, Number(under.t0) || 0)), '-t', String(Math.max(0.1, Number(under.dur) || 1) + 0.2), '-i', under.path,
      '-f', 'image2pipe', '-framerate', String(fpsN), '-c:v', 'png', '-i', '-',
      '-filter_complex', `${cut.filter};[1:v]format=rgba,scale=${W}:${H}[o];[pv][o]overlay=0:0:eof_action=pass:format=auto[v]`,
      '-map', '[v]', ...(cut.audio ? ['-map', '[pa]', '-c:a', 'aac', '-b:a', '160k'] : ['-an']),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-t', String(Math.max(0.1, Number(under.total) || 1)), '-movflags', '+faststart', '-f', 'mp4', part]
    : overlay && card
    ? ['-hide_banner', '-y', '-f', 'image2pipe', '-framerate', String(fpsN), '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${W}:${H}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-f', 'mp4', part]
    : overlay
    ? ['-hide_banner', '-y', '-f', 'image2pipe', '-framerate', String(fpsN), '-c:v', 'png', '-i', '-', '-vf', `scale=${W}:${H}`, '-c:v', 'qtrle', '-pix_fmt', 'argb', '-f', 'mov', part]
    : under
    ? ['-hide_banner', '-y', '-ss', String(Math.max(0, Number(under.t0) || 0)), '-t', String(Math.max(0.1, Number(under.dur) || 1)), '-i', under.path,
      '-f', 'image2pipe', '-framerate', String(fpsN), '-c:v', 'png', '-i', '-',
      '-filter_complex', `[0:v]scale=${W}:${H},setsar=1,fps=${fpsN}[b];[1:v]format=rgba,scale=${W}:${H}[o];[b][o]overlay=0:0:eof_action=pass:format=auto[v]`,
      '-map', '[v]'].concat(under.sound ? ['-map', '0:a?', '-c:a', 'aac', '-b:a', '160k'] : ['-an'])
      .concat(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-t', String(Math.max(0.1, Number(under.dur) || 1)), '-movflags', '+faststart', '-f', 'mp4', part])
    : ['-hide_banner', '-y', '-f', 'image2pipe', '-framerate', String(fpsN), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(fpsN), '-movflags', '+faststart', '-f', 'mp4', part];
  const proc = require('child_process').spawn(ff, args, { windowsHide: true });
  const job = { proc, out, part, err: '', exited: false, overlay: !!overlay };
  job.done = new Promise(res => proc.on('close', code => { job.exited = true; res(code); }));
  proc.on('error', err => { job.err += String(err.message || err); });
  proc.stderr.on('data', d => { job.err = (job.err + d).slice(-3000); });
  proc.stdin.on('error', () => { /* reported through the exit code */ });
  v3job = job;
  return { ok: true, file: out };
});
ipcMain.handle('v3d-frame', async (e, bytes) => {
  const j = v3job; if (!j || j.exited) return false;
  if (!j.proc.stdin.write(Buffer.from(bytes))) await new Promise(res => { j.proc.stdin.once('drain', res); j.done.then(res); });
  return !j.exited;
});
ipcMain.handle('v3d-end', async (e, { cancel } = {}) => {
  const j = v3job; if (!j) return { ok: false, error: 'no 3D video in progress' };
  if (cancel) { v3Abort(); return { ok: false, cancelled: true }; }
  v3job = null;
  try { j.proc.stdin.end(); } catch (err) { /* ignore */ }
  const code = await j.done;
  if (code === 0 && fs.existsSync(j.part)) {
    fs.renameSync(j.part, j.out);
    if (j.overlay) annOverlays.add(path.resolve(j.out)); else allowedMedia.add(path.resolve(j.out));
    return { ok: true, file: j.out };
  }
  try { fs.rmSync(j.part, { force: true }); } catch (err) { /* ignore */ }
  const msg = (j.err || 'ffmpeg exit code ' + code).split('\n').filter(Boolean).slice(-3).join(' | ');
  logLine('error', '3d', 'video failed: ' + msg);
  return { ok: false, error: msg };
});

/* ------------------------------------------------------------------ LOG, DIAGNOSTICS, CRASH RECOVERY */
ipcMain.on('log', (e, o) => { if (o && o.msg) logLine(o.level === 'error' ? 'error' : o.level === 'warn' ? 'warn' : 'info', 'window', o.msg); });
ipcMain.handle('startup-info', async () => ({ crashed: startState.crashed, previous: startState.previous, rendererCrashes: startState.rendererCrashes, logDir: logDir(), userData: app.getPath('userData') }));
ipcMain.handle('crash-handled', async () => { startState.crashed = false; startState.rendererCrashes = 0; return true; });
ipcMain.handle('open-log-folder', async () => { fs.mkdirSync(logDir(), { recursive: true }); return shell.openPath(logDir()); });
// 3.8: the manuals (PDF) – resources/docs in the installed app, docs/ when run from the source folder
ipcMain.handle('open-manual', async (e, which) => {
  const name = which === 'docs' ? 'TACTIQ-ANALYST-Documentation.pdf' : 'TACTIQ-ANALYST-User-Guide.pdf';
  const f = [path.join(process.resourcesPath || '', 'docs', name), path.join(__dirname, 'docs', name)].find(x => { try { return fs.statSync(x).isFile(); } catch (err) { return false; } });
  if (!f) return 'not found';
  return shell.openPath(f);
});
ipcMain.handle('diagnostics', async () => {
  const os = require('os'); let gpu = {}, gpuInfo = null;
  try { gpu = app.getGPUFeatureStatus(); } catch (e) { /* ignore */ }
  try { const g = await app.getGPUInfo('basic'); gpuInfo = (g.gpuDevice || []).map(d => `${d.vendorString || d.vendorId} ${d.deviceString || d.deviceId}${d.active ? ' (active)' : ''}`).join('; '); } catch (e) { /* ignore */ }
  const mem = app.getAppMetrics().reduce((a, m) => a + m.memory.workingSetSize, 0) / 1024;
  return [
    `TACTIQ ANALYST ${app.getVersion()} (Electron ${process.versions.electron}, Chrome ${process.versions.chrome}, Node ${process.versions.node})`,
    `Windows/OS: ${process.platform} ${os.release()} ${process.arch} · ${Math.round(os.totalmem() / 1073741824 * 10) / 10} GB RAM (${Math.round(os.freemem() / 1073741824 * 10) / 10} GB free) · ${os.cpus().length} threads · ${(os.cpus()[0] || {}).model || ''}`,
    `Graphics: ${gpuInfo || 'unknown'} · WebGL ${gpu.webgl} · video decode ${gpu.video_decode}`,
    `App memory now: ${Math.round(mem)} MB · ffmpeg ${ffmpegPath() ? 'OK' : 'MISSING'} · voice model ${modelFile() ? 'OK' : 'MISSING'} · AI models ${aiModelPath('yolo11n.onnx') ? 'fast OK' : 'fast MISSING'}, ${aiModelPath('yolo11s.onnx') ? 'accurate OK' : 'accurate MISSING'}`,
    `Settings folder: ${app.getPath('userData')}`,
    `Previous session closed properly: ${startState.crashed ? 'NO' : 'yes'}`,
    '', '--- last log lines ---', ...readLogTail(80)
  ].join('\n');
});
// one write of a file at a time, and a rename that waits: on Windows an antivirus or OneDrive can hold a file for a moment
// (5.0 – Ctrl+S while the save every minute was still writing used the same temporary file)
const fileQueue = new Map();
function queued(key, fn) {
  const job = (fileQueue.get(key) || Promise.resolve()).catch(() => {}).then(fn);
  fileQueue.set(key, job); job.catch(() => {}).then(() => { if (fileQueue.get(key) === job) fileQueue.delete(key); });
  return job;
}
async function replaceFile(tmp, file) {
  for (let i = 1; ; i++) {
    try { await fs.promises.rename(tmp, file); return; }
    catch (e) { if (i >= 10 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code || '')) throw e; await new Promise(r => setTimeout(r, i * 100)); }
  }
}
// automatic crash copies of the work: <settings folder>/recovery/<key>.light.json (+ .tracks.json for tracking data)
const recDir = () => path.join(app.getPath('userData'), 'recovery');
const recBase = key => path.join(recDir(), require('crypto').createHash('sha1').update(String(key)).digest('hex').slice(0, 20));
const recNo = new Map();                             // a copy written at once (closing) is never replaced by an older one still on its way
function recWriteFile(file, text) { const tmp = file + '.now.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); }
ipcMain.handle('recovery-write', (e, { key, light, tracks }) => {
  const no = recNo.get(key) || 0;
  const put = async (file, text) => { await fs.promises.writeFile(file + '.tmp', text); if ((recNo.get(key) || 0) !== no) { await fs.promises.rm(file + '.tmp', { force: true }); return; } await replaceFile(file + '.tmp', file); };
  return queued('rec ' + key, async () => {
    fs.mkdirSync(recDir(), { recursive: true }); const b = recBase(key);
    if (tracks != null) await put(b + '.tracks.json', tracks);
    if (light != null) await put(b + '.light.json', light);
  }).catch(err => logLine('error', 'main', 'crash copy not written: ' + err.message)).then(() => true);
});
ipcMain.on('recovery-write-sync', (e, { key, light, tracks }) => {
  recNo.set(key, (recNo.get(key) || 0) + 1);
  try { fs.mkdirSync(recDir(), { recursive: true }); const b = recBase(key); if (tracks != null) recWriteFile(b + '.tracks.json', tracks); if (light != null) recWriteFile(b + '.light.json', light); }
  catch (err) { logLine('error', 'main', 'crash copy not written: ' + err.message); }
  e.returnValue = true;
});
ipcMain.handle('recovery-read', async (e, key) => {
  const b = recBase(key), rd = f => fs.promises.readFile(f, 'utf8').catch(() => null);
  const [light, tracks] = await Promise.all([rd(b + '.light.json'), rd(b + '.tracks.json')]);
  return light ? { light, tracks } : null;
});
ipcMain.handle('recovery-clear', async (e, key) => { const b = recBase(key); [b + '.light.json', b + '.tracks.json'].forEach(f => { try { fs.rmSync(f, { force: true }); } catch (err) { /* ignore */ } }); return true; });
ipcMain.handle('recovery-list', async () => {
  let files = []; try { files = fs.readdirSync(recDir()).filter(f => f.endsWith('.light.json')); } catch (e) { return []; }
  return files.map(f => {
    try { const o = JSON.parse(fs.readFileSync(path.join(recDir(), f), 'utf8')); return { key: o.key, savedAt: o.savedAt, projectFile: o.projectFile || null, projectName: o.projectName || '', events: (o.events || []).length, video: o.video && o.video.name || '', points: o.points || 0 }; }
    catch (e) { return null; }
  }).filter(x => x && x.key).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
});

/* ------------------------------------------------------------------ UPDATE CHECK (GitHub releases of this app) */
ipcMain.handle('check-update', async () => {
  const url = process.env.TACTIQ_UPDATE_URL || 'https://api.github.com/repos/AmartyaDasDip/voicetag/releases/latest';
  try {
    const { net } = require('electron');
    const r = await net.fetch(url, { headers: { 'User-Agent': 'TACTIQ-ANALYST/' + app.getVersion(), Accept: 'application/vnd.github+json' } });
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    const j = await r.json();
    const asset = (j.assets || []).find(a => /TACTIQ-ANALYST-Setup-([\d.]+)\.exe$/i.test(a.name));
    const latest = asset ? /Setup-([\d.]+)\.exe$/i.exec(asset.name)[1] : null;
    const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
    const res = { ok: true, current: app.getVersion(), latest, newer: !!latest && cmp(latest, app.getVersion()) > 0, page: j.html_url || 'https://github.com/AmartyaDasDip/voicetag/releases/latest', published: j.published_at };
    logLine('info', 'main', `update check: latest ${latest || '?'}${res.newer ? ' (newer than this version)' : ''}`);
    return res;
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('cancel-export', async () => { if (currentExport) exporter.cancel(currentExport); return true; });

/* ------------------------------------------------------------------ PROJECT FOLDERS */
const PROJECT_DIRS = ['videos', 'clips', 'tracking_data', 'calibration', 'reports', 'screenshots', 'backups'];
const safeDir = s => String(s || 'Match').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Match';
ipcMain.handle('choose-directory', async (e, title) => {
  const r = await dialog.showOpenDialog(win, { title: title || 'Choose a folder', properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('default-projects-dir', async () => path.join(app.getPath('documents'), 'TACTIQ ANALYST Projects'));
ipcMain.handle('create-project', async (e, { parentDir, name }) => {
  let dir = path.join(parentDir, safeDir(name)), n = 2;
  while (fs.existsSync(dir)) dir = path.join(parentDir, safeDir(name) + ' (' + (n++) + ')');
  fs.mkdirSync(dir, { recursive: true });
  PROJECT_DIRS.forEach(d => fs.mkdirSync(path.join(dir, d), { recursive: true }));
  return { dir, file: path.join(dir, 'project.tactiq') };
});
ipcMain.handle('write-project', (e, { file, text, backup }) => queued('project ' + file, async () => {
  const dir = path.dirname(file);
  PROJECT_DIRS.forEach(d => { try { fs.mkdirSync(path.join(dir, d), { recursive: true }); } catch (err) { /* ignore */ } });
  if (backup && fs.existsSync(file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const bdir = path.join(dir, 'backups');
    fs.copyFileSync(file, path.join(bdir, 'project-' + stamp + '.tactiq'));
    const old = fs.readdirSync(bdir).filter(f => f.endsWith('.tactiq')).sort();
    old.slice(0, Math.max(0, old.length - 20)).forEach(f => { try { fs.unlinkSync(path.join(bdir, f)); } catch (err) { /* ignore */ } });
  }
  const tmp = file + '.tmp';
  await fs.promises.writeFile(tmp, text, 'utf8');
  await replaceFile(tmp, file);   // atomic: a crash never leaves a half-written project
  return file;
}));
ipcMain.handle('read-project', async (e, file) => {
  try { return { path: file, text: await fs.promises.readFile(file, 'utf8') }; } catch (err) { return { path: file, error: String(err.message || err) }; }
});
ipcMain.handle('list-backups', async (e, file) => {
  const bdir = path.join(path.dirname(file), 'backups');
  try { return fs.readdirSync(bdir).filter(f => f.endsWith('.tactiq')).sort().reverse().map(f => path.join(bdir, f)); } catch (err) { return []; }
});
ipcMain.handle('path-exists', async (e, p) => { try { return !!p && fs.existsSync(p); } catch (err) { return false; } });
ipcMain.handle('write-binary', async (e, { file, base64 }) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(file, Buffer.from(base64, 'base64'));
  return file;
});
ipcMain.handle('write-text', async (e, { file, text }) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(file, text, 'utf8');
  return file;
});
ipcMain.handle('copy-into-project', async (e, { src, projectDir }) => {
  const dest = path.join(projectDir, 'videos', path.basename(src));
  if (path.resolve(src) !== path.resolve(dest)) await fs.promises.copyFile(src, dest);
  allowedMedia.add(path.resolve(dest));
  return dest;
});
ipcMain.handle('probe-video', async (e, p) => {
  const ff = ffmpegPath();
  if (!ff || !p) return null;
  const r = await exporter.probe(ff, p);
  const st = fs.statSync(p);
  const rot = /rotate\s*:\s*(-?\d+)/.exec(r.text) || /rotation of (-?[\d.]+)/.exec(r.text);
  return { duration: r.duration, width: r.width, height: r.height, fps: r.fps, vcodec: r.vcodec, acodec: r.acodec,
    rotation: rot ? Number(rot[1]) : 0, size: st.size, ok: !!r.vcodec, warning: /Invalid data|corrupt|moov atom not found|error while decoding/i.test(r.text) ? 'The file may be damaged or incomplete.' : '' };
});
// ---------- AI player detection & tracking (runs in a background process) ----------
function aiModelPath(name) {
  const c = [path.join(process.resourcesPath || '', 'ai-models', name), path.join(__dirname, 'engine', 'models', name)];
  return c.find(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }) || null;
}
let aiProc = null;
ipcMain.handle('ai-info', async () => {
  const os = require('os');
  const ramGB = os.totalmem() / 1073741824;
  return { fast: !!aiModelPath('yolo11n.onnx'), accurate: !!aiModelPath('yolo11s.onnx'), ffmpeg: !!ffmpegPath(),
    recommended: ramGB < 12 ? 'fast' : 'accurate', ramGB: Math.round(ramGB * 10) / 10, cores: os.cpus().length, gpu: process.platform === 'win32' };
});
ipcMain.handle('ai-analyse', async (e, o) => {
  if (aiProc) return { ok: false, error: 'An analysis is already running.' };
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'Video tools (ffmpeg) are missing.' };
  if (!o || !o.video || !allowedMedia.has(path.resolve(o.video))) return { ok: false, error: 'Open the video first.' };
  const model = aiModelPath(o.quality === 'accurate' ? 'yolo11s.onnx' : 'yolo11n.onnx') || aiModelPath('yolo11n.onnx');
  if (!model) return { ok: false, error: 'The AI model files are missing from this installation.' };
  const pr = await exporter.probe(ff, o.video);
  if (!pr.width || !pr.height) return { ok: false, error: 'Could not read the video size.' };
  const start = Math.max(0, Number(o.start) || 0);
  const duration = Math.max(0.5, Math.min(Number(o.duration) || (o.scan ? 1e9 : 10), (pr.duration || 1e9) - start));
  const script = path.join(__dirname, 'engine', 'worker.js').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  return new Promise(resolve => {
    let done = false;
    const finish = r => { if (done) return; done = true; try { aiProc && aiProc.kill(); } catch (er) { /* gone */ } aiProc = null;
      if (r && r.ok === false && !/cancel/i.test(r.error || '')) logLine('error', 'ai', (o.scan ? 'shot scan' : 'analysis') + ' failed: ' + r.error);
      else if (r && r.ok) logLine('info', 'ai', `${o.scan ? 'shot scan' : 'analysis'} ok · ${r.meta && r.meta.provider} · ${r.meta && r.meta.frames} frames in ${r.meta && r.meta.seconds} s`);
      resolve(r); };
    try { aiProc = utilityProcess.fork(script, [], { serviceName: 'TACTIQ AI engine', stdio: 'pipe' }); }
    catch (er) { aiProc = null; return resolve({ ok: false, error: 'Could not start the AI engine: ' + er.message }); }
    let errText = '';
    if (aiProc.stderr) aiProc.stderr.on('data', d => { errText = (errText + d).slice(-2000); });
    aiProc.on('message', m => {
      if (!m) return;
      if (m.type === 'progress') { try { e.sender.send('ai-progress', m); } catch (er) { /* window closed */ } }
      else if (m.type === 'result') finish(m.result);
      else if (m.type === 'error') finish({ ok: false, error: m.error });
    });
    aiProc.on('exit', code => finish({ ok: false, error: 'The AI engine stopped unexpectedly (code ' + code + '). ' + errText.slice(-400) }));
    aiProc.postMessage({ cmd: o.scan ? 'scan' : 'run', opts: { ffmpeg: ff, video: o.video, start, duration, srcW: pr.width, srcH: pr.height, fps: pr.fps || 25,
      model, stride: Math.max(1, Math.min(5, Number(o.stride) || 2)), prefer: o.cpuOnly ? 'cpu' : 'auto',
      ball: ['off', 'normal', 'zoom'].includes(o.ball) ? o.ball : 'normal', closer: !!o.closer, sampleEvery: Number(o.sampleEvery) || 2 } });
  });
});
// 3.4: follow one player from a click (manual tracking help). Its own background process, kept warm for a few
// minutes so the next click starts at once; points are sent to the window as they come.
let followProc = null, followIdle = null, followBusy = null;
const detectWait = new Map(); let detectSeq = 0;
// the model files for FOLLOW and the picture look: the small 640 x 384 model when installed
function followModel() { const small = aiModelPath('yolo11n_640.onnx'); return { model: small || aiModelPath('yolo11n.onnx'), inW: small ? 640 : 1280, inH: small ? 384 : 736 }; }
function followIdleTimer() {
  clearTimeout(followIdle);
  // stop the process after 5 idle minutes (it holds the model in memory)
  followIdle = setTimeout(() => { if (followProc && !followBusy && !detectWait.size) { try { followProc.kill(); } catch (er) { /* gone */ } followProc = null; } }, 5 * 60000);
}
function followProcess() {
  if (followProc) return followProc;
  const script = path.join(__dirname, 'engine', 'worker.js').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  followProc = utilityProcess.fork(script, [], { serviceName: 'TACTIQ follow', stdio: 'pipe' });
  let err = '';
  if (followProc.stderr) followProc.stderr.on('data', d => { err = (err + d).slice(-1500); });
  followProc.on('message', m => {
    if (m && m.type === 'ddone') { const d = detectWait.get(m.id); if (d) { detectWait.delete(m.id); d(m.result); } return; }
    if (!m || !followBusy) return;
    const b = followBusy;
    if (m.type === 'fpoints' || m.type === 'fprogress' || m.type === 'mpoints' || m.type === 'mprogress') { try { b.sender.send('ai-follow', m); } catch (e) { /* window closed */ } }
    else if (m.type === 'fdone' || m.type === 'mdone') { followBusy = null; b.resolve(m.result); }
  });
  followProc.on('exit', code => { followProc = null; detectWait.forEach(d => d({ ok: false, error: 'The AI engine stopped (code ' + code + ').' })); detectWait.clear(); if (followBusy) { const b = followBusy; followBusy = null; b.resolve({ ok: false, error: 'The AI engine stopped (code ' + code + '). ' + err.slice(-300) }); } });
  return followProc;
}
ipcMain.handle('ai-follow', async (e, o) => {
  if (followBusy) return { ok: false, error: 'Already following a player.' };
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'Video tools (ffmpeg) are missing.' };
  if (!o || !o.video || !allowedMedia.has(path.resolve(o.video))) return { ok: false, error: 'Open the video first.' };
  // the small 640 x 384 model looks at a window around the player (about 4x faster); the full model if it is missing
  const { model, inW, inH } = followModel();
  if (!model) return { ok: false, error: 'The AI model files are missing from this installation.' };
  const pr = await exporter.probe(ff, o.video);
  if (!pr.width || !pr.height) return { ok: false, error: 'Could not read the video size.' };
  clearTimeout(followIdle);
  let proc;
  try { proc = followProcess(); } catch (er) { return { ok: false, error: 'Could not start the AI engine: ' + er.message }; }
  const res = await new Promise(resolve => {
    followBusy = { sender: e.sender, resolve };
    proc.postMessage({ cmd: 'follow', opts: { ffmpeg: ff, video: o.video, t: Math.max(0, Number(o.t) || 0), x: Number(o.x), y: Number(o.y),
      stopAt: o.stopAt != null ? Number(o.stopAt) : null, maxSec: Math.max(1, Math.min(120, Number(o.maxSec) || 30)), srcW: pr.width, srcH: pr.height, fps: pr.fps || 25,
      model, inW, inH, stride: Math.max(1, Math.min(4, Number(o.stride) || 2)), prefer: o.cpuOnly ? 'cpu' : 'auto' } });
  });
  followIdleTimer();
  if (res && res.ok === false && res.error) logLine('error', 'ai', 'follow failed: ' + res.error);
  return res;
});
// 4.0: follow the chosen players (2 – 12) in one pass over the video
ipcMain.handle('ai-follow-many', async (e, o) => {
  if (followBusy) return { ok: false, error: 'The AI is already following a player – wait until it has finished.' };
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'Video tools (ffmpeg) are missing.' };
  if (!o || !o.video || !allowedMedia.has(path.resolve(o.video))) return { ok: false, error: 'Open the video first.' };
  const seeds = (Array.isArray(o.seeds) ? o.seeds : []).slice(0, 12).map(s => ({ id: String(s.id), x: Number(s.x), y: Number(s.y) })).filter(s => s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1);
  if (!seeds.length) return { ok: false, error: 'No players chosen.' };
  const { model, inW, inH } = followModel();
  if (!model) return { ok: false, error: 'The AI model files are missing from this installation.' };
  const pr = await exporter.probe(ff, o.video);
  if (!pr.width || !pr.height) return { ok: false, error: 'Could not read the video size.' };
  clearTimeout(followIdle);
  let proc;
  try { proc = followProcess(); } catch (er) { return { ok: false, error: 'Could not start the AI engine: ' + er.message }; }
  const res = await new Promise(resolve => {
    followBusy = { sender: e.sender, resolve };
    proc.postMessage({ cmd: 'followMany', opts: { ffmpeg: ff, video: o.video, t: Math.max(0, Number(o.t) || 0), seeds,
      maxSec: Math.max(1, Math.min(600, Number(o.maxSec) || 30)), srcW: pr.width, srcH: pr.height, fps: pr.fps || 25,
      model, inW, inH, stride: Math.max(1, Math.min(4, Number(o.stride) || 2)), prefer: o.cpuOnly ? 'cpu' : 'auto' } });
  });
  followIdleTimer();
  if (res && res.ok === false && res.error) logLine('error', 'ai', 'follow-many failed: ' + res.error);
  return res;
});
// 3.5: the pictures of the video, one after another, for saving annotated videos (players in front of the graphics,
// highlight, magnifier, zoom need the picture). ffmpeg reads them in order – much faster than moving a video element
// to every frame (measured ~260 ms a frame that way).
const frameJobs = new Map(); let frameSeq = 0;
ipcMain.handle('frames-open', async (e, o) => {
  const ff = ffmpegPath();
  if (!ff) return { ok: false, error: 'Video tools (ffmpeg) are missing.' };
  if (!o || !o.video || !allowedMedia.has(path.resolve(o.video))) return { ok: false, error: 'Open the video first.' };
  const w = Math.round(Number(o.w)) & ~1, h = Math.round(Number(o.h)) & ~1, fps = Math.max(1, Math.min(60, Number(o.fps) || 25));
  if (!(w >= 16 && h >= 16 && w <= 3840 && h <= 2160)) return { ok: false, error: 'Bad picture size.' };
  const t0 = Math.max(0, Number(o.t0) || 0), dur = Math.max(0.1, Math.min(4 * 3600, Number(o.dur) || 1));
  const args = ['-hide_banner', '-loglevel', 'error', '-ss', t0.toFixed(3), '-i', path.resolve(o.video), '-t', (dur + 0.5).toFixed(3),
    '-vf', `fps=${fps},scale=${w}:${h}:flags=bilinear`, '-an', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'];
  const proc = require('child_process').spawn(ff, args, { windowsHide: true });
  const job = { proc, size: w * h * 4, parts: [], len: 0, queue: [], waiters: [], ended: false, err: '' };
  proc.stdout.on('data', chunk => {
    job.parts.push(chunk); job.len += chunk.length;
    while (job.len >= job.size) {
      const all = job.parts.length === 1 ? job.parts[0] : Buffer.concat(job.parts), f = Buffer.from(all.subarray(0, job.size)), rest = all.subarray(job.size);
      job.parts = rest.length ? [rest] : []; job.len = rest.length;
      if (job.waiters.length) job.waiters.shift()(f); else job.queue.push(f);
    }
    if (job.queue.length > 4) proc.stdout.pause();
  });
  proc.stderr.on('data', d => { job.err = (job.err + d).slice(-1000); });
  proc.on('close', () => { job.ended = true; while (job.waiters.length) job.waiters.shift()(null); });
  proc.on('error', () => { job.ended = true; while (job.waiters.length) job.waiters.shift()(null); });
  const id = ++frameSeq; frameJobs.set(id, job);
  return { ok: true, id, w, h };
});
ipcMain.handle('frames-next', async (e, id) => {
  const j = frameJobs.get(id); if (!j) return null;
  if (j.queue.length) { const f = j.queue.shift(); if (j.queue.length < 3) j.proc.stdout.resume(); return f; }
  if (j.ended) return null;
  j.proc.stdout.resume();
  return new Promise(r => j.waiters.push(r));
});
ipcMain.handle('frames-close', async (e, id) => { const j = frameJobs.get(id); if (j) { try { j.proc.kill(); } catch (er) { /* gone */ } frameJobs.delete(id); } return true; });
app.on('will-quit', () => frameJobs.forEach(j => { try { j.proc.kill(); } catch (e) { /* gone */ } }));
// 3.5: every person on the pitch in the picture on the screen (the window sends the picture itself)
ipcMain.handle('ai-detect', async (e, o) => {
  const fm = followModel();
  if (!fm.model) return { ok: false, error: 'The AI model files are missing from this installation.' };
  const w = Math.round(Number(o && o.w)), h = Math.round(Number(o && o.h)), px = o && o.pixels;
  if (!(w > 16 && h > 16 && w <= 3840 && h <= 2160) || !px || px.length !== w * h * 4) return { ok: false, error: 'No picture to look at.' };
  let proc;
  try { proc = followProcess(); } catch (er) { return { ok: false, error: 'Could not start the AI engine: ' + er.message }; }
  followIdleTimer();
  const id = ++detectSeq;
  const res = await new Promise(resolve => {
    detectWait.set(id, resolve);
    proc.postMessage({ cmd: 'detect', id, opts: { pixels: px, w, h, model: fm.model, inW: fm.inW, inH: fm.inH, prefer: o.cpuOnly ? 'cpu' : 'auto' } });
    setTimeout(() => { if (detectWait.has(id)) { detectWait.delete(id); resolve({ ok: false, error: 'The AI engine did not answer in time.' }); } }, 60000);
  });
  followIdleTimer();
  if (res && res.ok === false && res.error) logLine('error', 'ai', 'picture look failed: ' + res.error);
  return res;
});
ipcMain.handle('ai-follow-cancel', async () => { if (followProc && followBusy) { try { followProc.postMessage({ cmd: 'fcancel' }); } catch (e) { /* gone */ } } return true; });
app.on('will-quit', () => { try { followProc && followProc.kill(); } catch (e) { /* gone */ } });
ipcMain.handle('ai-cancel', async () => { if (aiProc) { try { aiProc.postMessage({ cmd: 'cancel' }); } catch (e) { /* gone */ } setTimeout(() => { try { aiProc && aiProc.kill(); } catch (e) { /* gone */ } }, 1500); } return true; });

ipcMain.handle('system-info', async () => {
  const os = require('os');
  return { platform: process.platform, release: os.release(), arch: process.arch, ramGB: Math.round(os.totalmem() / 1073741824 * 10) / 10,
    freeRamGB: Math.round(os.freemem() / 1073741824 * 10) / 10, cpu: (os.cpus()[0] || {}).model || '', cores: os.cpus().length };
});
