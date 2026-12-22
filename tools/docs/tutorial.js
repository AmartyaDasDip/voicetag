// Tutorial video "What's new in 3.8" – filmed from the real app (Playwright + Electron), captions laid over the window.
//   xvfb-run -a -s "-screen 0 1700x1000x24" node tools/docs/tutorial.js [clip.mp4] [out.mp4]
// Frames are taken continuously with their time stamps and put together at 25 fps by ffmpeg (from ffmpeg-static).
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const REPO = path.join(__dirname, '..', '..');
const { _electron: electron } = require(path.join(REPO, 'node_modules', 'playwright-core'));
const FF = require(path.join(REPO, 'node_modules', 'ffmpeg-static'));
const CLIP = process.argv[2] || path.join(REPO, 'testdata', 'clips', '52_17_build-up_53_15_attacking_0.mp4');
const OUTV = process.argv[3] || path.join(REPO, 'docs', 'TACTIQ-ANALYST-3.8-tutorial.mp4');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'tq-tut-')), FR = path.join(WORK, 'frames');
const CAL = JSON.parse(fs.readFileSync(path.join(__dirname, 'clip0-calibration.json'), 'utf8')).H;
fs.mkdirSync(FR, { recursive: true });

(async () => {
  const UD = path.join(WORK, 'user');
  const app = await electron.launch({ executablePath: path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron'),
    args: ['--no-sandbox', '--force-device-scale-factor=1', REPO], env: Object.assign({}, process.env, { TACTIQ_USERDATA: UD, HOME: path.join(UD, 'home') }), timeout: 120000 });
  await app.evaluate(({ dialog, shell }) => {
    shell.showItemInFolder = () => {}; shell.openPath = async () => ''; global.__open = [];
    dialog.showOpenDialog = async () => { const p = global.__open.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  const page = await app.firstWindow();
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.setViewportSize({ width: 1600, height: 900 });
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 30000, a) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(fn, a)) return true; } catch (e) { /* */ } await wait(250); } return false; };
  const openNext = p => app.evaluate((_, p) => global.__open.push(p), p);

  // ---- set up (not filmed): project, calibration, ten tracked players of the home team
  await waitFor(() => !$('#dash').classList.contains('hidden'), 60000);
  const dir = path.join(WORK, 'projects'); fs.mkdirSync(dir);
  await page.click('#dNew'); await wait(400);
  await page.fill('#pfName', 'Spain v England'); await page.fill('#pfHome', 'Spain'); await page.fill('#pfAway', 'England');
  await openNext(dir); await page.click('#pfDirBtn'); await wait(300);
  await openNext(CLIP); await page.click('#pfVidBtn'); await wait(400);
  await page.click('#dlgFoot .primary');
  await waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000);
  await ev(({ H }) => {
    const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
    TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
    video.pause(); video.currentTime = 3.0;
  }, { H: CAL });
  await wait(900);
  await ev(() => { annOpen(); annSetTool('ring'); $('#toast').style.visibility = 'hidden'; });
  await waitFor(() => pickBoxes().length > 10, 60000);
  await ev(() => {
    const boxes = pickBoxes().slice().sort((a, b) => b.h - a.h).filter(b => b.y > 0.2 && b.y < 0.85).slice(0, 10);
    // the home squad gets names, and every track is one of them (so “nine” finds his track)
    const names = { 2: 'Carvajal', 3: 'Cucurella', 4: 'Le Normand', 5: 'Laporte', 6: 'Rodri', 7: 'Yamal', 8: 'Ruiz', 9: 'Morata', 10: 'Pedri', 11: 'Williams' };
    config.players.forEach(p => { if (p.team === 'Home' && names[p.num]) { p.name = names[p.num]; p.say = autoSay(p); } });
    saveConfig(); VOC = buildVocab(config);
    boxes.forEach((b, i) => { const p = config.players.find(q => q.team === 'Home' && Number(q.num) === i + 2); const tk = newTrack({ team: 'Home', playerId: p ? p.id : '', label: p ? p.name : 'H' + (i + 2) }); const [x, y] = pickFeet(b); for (let s = 0; s <= 30; s += 0.5) setPoint(tk, s, { x, y, src: 'manual' }); });
    annSetTool(null); annClose(); $('#toast').style.visibility = '';
    // the caption bar and the click marks of the film
    const st = document.createElement('style');
    st.textContent = `#tutCap{position:fixed;left:50%;bottom:118px;transform:translateX(-50%);z-index:99999;background:rgba(14,18,23,.94);border-left:6px solid #3ea6ff;
      color:#fff;font:600 27px/1.25 'TQ Barlow Condensed',sans-serif;padding:12px 26px 13px;border-radius:4px;box-shadow:0 8px 28px rgba(0,0,0,.55);max-width:1200px;text-align:left;transition:opacity .35s;pointer-events:none}
      #tutCap small{display:block;font:500 18px/1.35 'TQ Barlow',sans-serif;color:#b9c6d4;margin-top:3px}
      #tutCap.top{bottom:auto;top:70px}
      .tutDot{position:fixed;z-index:99998;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #ffd23b;border-radius:50%;pointer-events:none;animation:tutDot .6s ease-out forwards}
      @keyframes tutDot{from{transform:scale(.3);opacity:1}to{transform:scale(1.3);opacity:0}}`;
    document.head.appendChild(st);
    const c = document.createElement('div'); c.id = 'tutCap'; c.style.opacity = 0; document.body.appendChild(c);
    window.tutCap = (t, s, top) => { c.innerHTML = t ? t + (s ? '<small>' + s + '</small>' : '') : ''; c.style.opacity = t ? 1 : 0; c.classList.toggle('top', !!top); };
    window.tutDot = (x, y) => { const d = document.createElement('div'); d.className = 'tutDot'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 700); };
  });
  await wait(600);

  // ---- filming: the window's own screencast (JPEG frames with time stamps, whenever the picture changes)
  const cdp = await page.context().newCDPSession(page);
  const frames = []; let n = 0, last = null;
  cdp.on('Page.screencastFrame', async f => {
    const file = path.join(FR, String(n++).padStart(5, '0') + '.jpg');
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ f: file, t: f.metadata.timestamp * 1000 }); last = Date.now();
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1600, maxHeight: 900, everyNthFrame: 1 });
  const film = { stop: async () => { await wait(400); await cdp.send('Page.stopScreencast').catch(() => {}); frames.push({ f: frames[frames.length - 1].f, t: Date.now() }); } };
  const cap = (t, s, top) => ev(([t, s, top]) => tutCap(t, s, top), [t, s, top]);
  const typeCmd = async (txt) => {
    await page.click('#cmdInput'); await page.keyboard.type(txt, { delay: 75 }); await wait(350);
    await page.keyboard.press('Enter'); await wait(300);
    if (await ev(() => Dlg.isOpen())) { await page.keyboard.press('Enter'); await wait(200); }
  };
  const answer = async (txt) => { if (!(await waitFor(() => Dlg.isOpen(), 4000))) return; await wait(500); const inp = page.locator('#dlgBody input').first(); await inp.click(); await page.keyboard.type(txt, { delay: 80 }); await wait(400); await page.click('#dlgFoot .primary'); await wait(300); };
  const colour = c => ev(c => { Ann.color = c; }, c);
  const click = async (x, y) => { await ev(([x, y]) => tutDot(x, y), [x, y]); await page.mouse.click(x, y); await wait(450); };
  try {
    await cap('TACTIQ ANALYST 3.8 – what is new', 'The 3D view with the broadcast look · zones drawn in 3D · annotations by voice and typing'); await wait(4200);
    // 1 · annotations said / typed
    await cap('Say or type your annotations', 'With the ✨ palette open: the same words work with 🎤 voice (F9) or in the command box'); await wait(3000);
    await ev(() => { annOpen(); $('#toast').style.visibility = 'hidden'; }); await wait(800);
    await cap('“circle around nine”', 'A circle zone round the player – 8 m, or say the radius: “circle nine twelve metres”');
    await colour('#3ef0ff'); await typeCmd('circle around nine'); await wait(2600);
    await cap('“triangle nine four seven”', 'A triangle between three players, with its sides in metres (⚙ sizes)');
    await colour('#ffd23b'); await typeCmd('triangle nine four seven'); await ev(() => { const a = TR.anns[TR.anns.length - 1]; a.opt = Object.assign({}, a.opt, { lengths: true }); annChanged(); }); await wait(2800);
    await cap('“zone between three … and eleven”', 'Three or more players make a polygon round them');
    await colour('#ff9f1a'); await typeCmd('zone between three five and eleven'); await wait(2600);
    await cap('“arrow from nine to four”', 'An arrow from one player to another');
    await colour('#ffffff'); await typeCmd('arrow from nine to four'); await wait(2400);
    await cap('“team shape home”', 'The team’s block with its length and width in metres');
    await colour('#3ea6ff'); await typeCmd('team shape home'); await wait(2800);
    await cap('“caption …” – typed text keeps its capitals', '“Title | smaller line” gives a second bar');
    await typeCmd('caption Build-up | Spain overload the left side'); await wait(3600);
    // 2 · the 3D view
    await ev(() => { TR.anns = TR.anns.filter(a => a.type !== 'shape'); annSelect(null); annChanged(); });
    await cap('The 3D view – the same graphics as on the video', 'Everything on the grass is painted by the video’s own painters; walls and callouts stand up', true);
    await page.click('#btn3D'); await wait(3500);
    await ev(() => { const s = $('#p3size'); s.value = 'l'; s.dispatchEvent(new Event('change')); }); await wait(3500);
    // turn the camera a little (a drag switches to the free camera)
    const box = await ev(() => { const r = $('#p3canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const cx = box.x + box.w * 0.55, cy = box.y + box.h * 0.55;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 260, cy - 30, { steps: 40 }); await page.mouse.up(); await wait(1500);
    await page.mouse.move(cx - 100, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 20, { steps: 40 }); await page.mouse.up(); await wait(2500);
    // 3 · drawing in 3D
    await cap('Draw zones in 3D: △ triangle', 'Choose the shape in the palette and click three corners on the grass', true);
    await colour('#2ecc71'); await page.click('[data-zshape=tri]').catch(() => ev(() => annSetZoneShape('tri'))); await wait(800);
    // back to the TV camera, and draw next to the players, right of the palette
    await ev(() => { const c = $('#p3cam'); c.value = 'broadcast'; c.dispatchEvent(new Event('change')); }); await wait(1500);
    const at3 = (X, Y) => ev(([X, Y]) => { const r = $('#p3canvas').getBoundingClientRect(), [wx, wz] = a3W([X, Y]), v = new V3.T.Vector3(wx, 0, wz).project(V3.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [X, Y]);
    // where the players are (pitch metres) and the first spot right of the palette
    const base = await ev(() => {
      const ps = TR.tracks.map(k => annPos(k, video.currentTime)).filter(p => p && p.m).map(p => p.m);
      const c = ps.reduce((q, p) => [q[0] + p[0] / ps.length, q[1] + p[1] / ps.length], [0, 0]);
      const r = $('#p3canvas').getBoundingClientRect(), pal = $('#annBar').getBoundingClientRect();
      const scr = (X, Y) => { const [wx, wz] = a3W([X, Y]), v = new V3.T.Vector3(wx, 0, wz).project(V3.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
      const ok = (X, Y) => { const [x, y] = scr(X, Y); return x > pal.right + 30 && x < r.right - 30 && y > r.top + 90 && y < r.bottom - 60; };
      for (let dx = -20; dx <= 30; dx += 2) if ([[0, 0], [10, -8], [16, 6], [24, 0], [30, 8], [26, 16]].every(([a, b]) => ok(c[0] + dx + a, c[1] - 10 + b))) return [c[0] + dx, c[1] - 10];
      return [c[0], c[1] - 10];
    });
    const B = (a, b) => [base[0] + a, base[1] + b];
    for (const p of [B(0, 4), B(8, -6), B(12, 8)]) { const [x, y] = await at3(...p); await click(x, y); await wait(500); }
    await answer('Press');
    await wait(2500);
    await cap('⬠ Polygon: click the corners, Enter to finish', 'Backspace takes a corner back, Esc starts again', true);
    await colour('#ff5a5f'); await page.click('[data-zshape=poly]').catch(() => ev(() => annSetZoneShape('poly'))); await wait(700);
    for (const p of [B(18, 2), B(25, -4), B(31, 4), B(28, 14), B(20, 12)]) { const [x, y] = await at3(...p); await click(x, y); await wait(350); }
    await wait(500); await page.keyboard.press('Enter');
    await answer('Overload');
    await wait(2500);
    await ev(() => annSetTool(null));
    await cap('Click an annotation in 3D to select it', 'Then change its colour, ⚙ style, start and end – or delete it', true);
    const zc = await at3(...B(25, 6)); await click(zc[0], zc[1]); await wait(3200);
    await ev(() => annSelect(null));
    for (let i = 0; i < 3 && await ev(() => Dlg.isOpen()); i++) { await page.click('#dlgFoot .primary').catch(() => {}); await wait(300); }
    await page.click('#p3close'); await wait(800);
    // 4 · the manuals
    await ev(() => annClose());
    await cap('The User Guide and the Documentation', 'Help tab → 📘 User Guide (PDF) · 📗 Documentation (PDF)');
    await page.click('[data-tab="help"]'); await wait(600);
    const hb = await ev(() => { const r = $('#hlpGuide').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await ev(([x, y]) => tutDot(x, y), hb); await wait(3500);
    await cap('TACTIQ ANALYST 3.8', 'Electron 44.13.3 · every tab and window checked again'); await wait(3500);
  } catch (e) { console.error('FAILED', e); process.exitCode = 1; }
  await film.stop();
  try { await app.close(); } catch (e) { /* */ }
  // ---- put the film together: every frame shown until the next one was taken, 25 fps
  const list = frames.map((fr, i) => `file '${fr.f}'\nduration ${(((frames[i + 1] || fr).t - fr.t) / 1000 || 0.04).toFixed(3)}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`;
  fs.writeFileSync(path.join(WORK, 'list.txt'), list);
  execFileSync(FF, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(WORK, 'list.txt'), '-vf', 'fps=25,scale=1600:900:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-movflags', '+faststart', OUTV]);
  console.log(`${OUTV}: ${frames.length} frames, ${((frames[frames.length - 1].t - frames[0].t) / 1000).toFixed(1)} s`);
  fs.rmSync(WORK, { recursive: true, force: true });
})();
