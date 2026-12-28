// "TACTIQ ANALYST – the complete guide" – every feature, filmed from the real app frame by frame (25 a second): every
// frame is drawn by the app and photographed, so the graphics, the board and the 3D move smoothly however slowly this PC
// draws. The mouse is real (the app reacts to it) and shown as a cursor; English voice lines (Kokoro,
// ../tutorial-long/tts.py) and English captions in a band under the app. The code window on its own window is
// photographed too. Live recording parts are filmed in real time (the pictures follow the clock).
//   node film.js --lines lines.json                       the narration lines → python3 ../tutorial-long/tts.py …
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 3400x3900x24" node ../../tools/docs/tutorial-full/film.js \
//        --film <voice dir> <out dir> [chapters, e.g. 3,5] [clip.mp4] [tracking.json from ../tutorial-v4/prep.js] [calibration.json]
//   python3 finish.py <out dir> <voice dir> <film.mp4>
// Every chapter sets up what it needs itself (before()), so one chapter can be filmed again alone.
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const W = 1600, H = 1000, BAND = 120, VH = H - BAND, FPS = 25, DPR = 2, CARD_SEC = 2.6, GAP = 1.2;
// the chapters (and how a caption is spoken) of this guide, or of another one in TQ_SCRIPT_DIR (../tutorial-match)
const SDIR = process.env.TQ_SCRIPT_DIR ? path.resolve(process.env.TQ_SCRIPT_DIR) : __dirname;
const CHAPTERS = require(path.join(SDIR, 'script.js'));
const { spoken } = require(path.join(SDIR, 'common.js'));
const BRAND = CHAPTERS.brand || 'THE COMPLETE GUIDE · 4.4';
// TQ_DRAFT=10: only every 10th picture is drawn – a quick look at a whole chapter
const DRAFT = Number(process.env.TQ_DRAFT) || 1;
const lid = (ci, li) => `c${String(ci).padStart(2, '0')}_${String(li).padStart(3, '0')}`;

const mode = process.argv[2];
if (mode === '--lines') {
  const out = [];
  CHAPTERS.forEach((c, ci) => c.lines.forEach((l, li) => out.push({ id: lid(ci, li), en: l.say || spoken(l.en) })));
  fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  console.log(out.length + ' lines, ' + out.reduce((s, l) => s + l.en.split(/\s+/).length, 0) + ' words');
  process.exit(0);
}
if (mode !== '--film') { console.error('usage: see the top of this file'); process.exit(2); }
const VOICE = path.resolve(process.argv[3]), OUT = path.resolve(process.argv[4]);
const ONLY = process.argv[5] && process.argv[5] !== 'all' ? new Set(process.argv[5].split(',').map(Number)) : null;
const CLIP = process.argv[6] || '/tmp/clips/c0.mp4', CACHE = process.argv[7] || '/tmp/tut4/cache/track.json', CAL = process.argv[8] || '/tmp/cal/c0_3.json';
const DUR = JSON.parse(fs.readFileSync(path.join(VOICE, 'durations.json'), 'utf8'));
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// the film's own layer in a page: cursor, click ring, key cap, highlight (and in the main window the band and cards)
const LAYER = ({ H, VH, band, brand }) => {
  const st = document.createElement('style');
  st.textContent = `${band ? `html,body{height:${VH}px!important} #board.full{bottom:${H - VH}px!important}
    #scBand{position:fixed;left:0;right:0;top:${VH}px;height:${H - VH}px;z-index:2147483646;background:linear-gradient(#0b0f14,#06090d);border-top:2px solid #1f2a36;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-sizing:border-box}
    #scEn{color:#fff;font:600 27px/1.36 'TQ Barlow',sans-serif;text-align:center;padding:0 215px;max-height:76px;overflow:hidden}
    #scTag{position:absolute;left:20px;top:50%;transform:translateY(-50%);font:700 15px/1.25 'TQ Barlow Condensed',sans-serif;color:#7f93a8;letter-spacing:.6px;text-transform:uppercase;max-width:185px}
    #scTag b{display:block;color:#3ef0ff;font-size:13px;letter-spacing:2px}
    #scLogo{position:absolute;right:20px;top:50%;transform:translateY(-50%);font:400 13px 'TQ Michroma',sans-serif;color:#9fb0c2;text-align:right} #scLogo span{color:#3ea6ff}
    #scCard{pointer-events:none;position:fixed;left:0;top:0;right:0;height:${VH}px;z-index:2147483646;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 30% 20%,#13263b,#05080d 65%);color:#fff;text-align:center}
    #scCard .k{font:700 20px 'TQ Barlow Condensed',sans-serif;letter-spacing:5px;color:#3ef0ff} #scCard .t{font:700 70px/1.05 'TQ Barlow Condensed',sans-serif;max-width:1300px}
    #scCard .b{font:500 30px 'TQ Barlow',sans-serif;color:#d7e2ee;max-width:1250px} #scCard .l{width:240px;height:4px;background:linear-gradient(90deg,#3ef0ff,#ffd23b,#ff5a5f)}
    #scCard ol{margin:10px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:1fr 1fr 1fr;grid-auto-flow:column;gap:7px 48px;text-align:left}
    #scCard li{font:600 21px 'TQ Barlow',sans-serif;color:#cfdbe7} #scCard li i{font:700 16px 'TQ Barlow Condensed',sans-serif;color:#3ef0ff;font-style:normal;display:inline-block;width:34px}
    #scCard li small{font:500 15px 'TQ Barlow',sans-serif;color:#7f93a8;margin-left:8px}` : ''}
    #scCur{position:fixed;left:-50px;top:-50px;z-index:2147483647;pointer-events:none;width:24px;height:30px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.75))}
    #scRing{position:fixed;z-index:2147483645;pointer-events:none;border:3px solid #ffd23b;border-radius:50%;display:none}
    #scKey{position:fixed;z-index:2147483645;pointer-events:none;display:none;padding:8px 18px;border-radius:10px;background:rgba(10,14,20,.94);border:2px solid #3ef0ff;color:#fff;font:700 24px 'TQ Barlow',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.5);white-space:nowrap}
    #scHl{position:fixed;z-index:2147483643;pointer-events:none;display:none;border:3px solid #ffd23b;border-radius:10px;box-shadow:0 0 0 9999px rgba(0,0,0,.38),0 0 16px rgba(255,210,59,.6)}
    #scHl i{position:absolute;left:-3px;top:-34px;background:#ffd23b;color:#111;font:700 16px 'TQ Barlow',sans-serif;padding:4px 10px;border-radius:6px;white-space:nowrap;font-style:normal}
    #scHl i.below{top:auto;bottom:-34px}
    #scHl.nodim{box-shadow:0 0 16px rgba(255,210,59,.6)}`;
  document.head.appendChild(st);
  if (band) {
    const b = document.createElement('div'); b.id = 'scBand';
    b.innerHTML = '<div id="scTag"></div><div id="scEn"></div><div id="scLogo">TACTIQ <span>ANALYST</span><br>' + brand + '</div>'; document.body.appendChild(b);
    const c = document.createElement('div'); c.id = 'scCard'; document.body.appendChild(c);
  }
  const cur = document.createElement('div'); cur.id = 'scCur';
  cur.innerHTML = '<svg viewBox="0 0 24 30" width="24" height="30"><path d="M2 2 L2 23 L7.8 17.6 L11.6 26.6 L15.4 25 L11.6 16.4 L19.6 16.4 Z" fill="#fff" stroke="#111" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  document.body.appendChild(cur);
  ['scRing', 'scKey', 'scHl'].forEach(id => { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); });
};

(async () => {
  fs.mkdirSync(path.join(OUT, 's'), { recursive: true });
  const profile = path.join(OUT, 'profile'); fs.rmSync(profile, { recursive: true, force: true });
  const h = await launch({ userData: profile, args: ['--force-device-scale-factor=' + DPR, '--use-file-for-fake-video-capture=' + (process.env.TQ_CAM || '/tmp/live/clip720.mjpeg'), '--use-file-for-fake-audio-capture=' + (process.env.TQ_MIC || '/tmp/live/tone.wav')] });
  const page = h.page, ev = h.ev, wait = h.wait;
  // the pictures at twice the size (sharp when the view zooms in): Playwright's own viewport keeps the scale at 1,
  // so the scale is set and the pictures are taken through the DevTools protocol
  let curDpr = DPR;
  const dpr = async (pg, w, hh, d) => { const s = await pg.context().newCDPSession(pg); await s.send('Emulation.setDeviceMetricsOverride', { width: w, height: hh, deviceScaleFactor: d || curDpr, mobile: false }); return s; };
  const grab = async (s, f) => { const r = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); };
  let cdpMain = null, cdpPop = null;
  try {
    await h.app.evaluate(({ BrowserWindow }) => { const b = BrowserWindow.getAllWindows()[0]; if (b.isMaximized()) b.unmaximize(); b.setBounds({ x: 0, y: 0, width: 1640, height: 1040 }); });
    await page.setViewportSize({ width: W, height: H });
    cdpMain = await dpr(page, W, H);
    await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
    const layer = async () => { await ev(LAYER, { H, VH, band: true, brand: BRAND }); await ev(async () => { for (const f of ["600 27px 'TQ Barlow'", "700 20px 'TQ Barlow Condensed'", "400 13px 'TQ Michroma'", "700 20px 'TQ Barlow'", "500 16px 'TQ Barlow'"]) await document.fonts.load(f); }); };
    await layer();
    // the film's computer is Linux: the start screen would say "Windows 6.18…" (its kernel number); like the Windows
    // paths in the guide, it says Windows 11 instead (memory and threads stay the real ones)
    // and the recent projects on the start screen show Windows folders instead of the film's /tmp ones
    const fixSys = () => ev(() => {
      let n = 0; const f = () => { if (typeof sysInfo !== 'undefined' && sysInfo) { if (!/^1[01]\b/.test(String(sysInfo.release))) { sysInfo.release = '11'; if (typeof renderDashboard === 'function') renderDashboard(); } } else if (n++ < 60) setTimeout(f, 100); }; f();
      const box = document.getElementById('dRecent');
      if (box && !box.__film) {
        box.__film = true;
        const win = p => 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST Projects\\' + String(p).split(/[\\/]/).filter(Boolean).slice(-2).join('\\');
        const fix = () => box.querySelectorAll('.m').forEach(m => { if (/^\//.test(m.textContent)) m.textContent = win(m.textContent); });
        new MutationObserver(fix).observe(box, { childList: true, subtree: true }); fix();
      }
      // the film's own folder in a dialog (the details of the video): a Windows one
      const dl = document.getElementById('dlg');
      if (dl && !dl.__film) { dl.__film = true; new MutationObserver(() => { const w = document.createTreeWalker(dl, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/^\s*\/tmp\//.test(n.data) && !/mjpeg/.test(n.data)) n.data = 'D:\\Matches\\' + n.data.trim().split('/').pop(); }).observe(dl, { childList: true, subtree: true }); }
    });
    await fixSys();
    page.on('load', () => { layer().then(fixSys).catch(() => {}); });   // the page reloaded (a chapter does that on purpose)
    await wait(600);

    // ---------------------------------------------------------------- the camera
    let sn = 0, film = null, chDir = '';
    let view = 'main', crop = [0, 0, W, VH], pcrop = [0, 0, W, VH], last = null, plast = null, bandDirty = true;
    const PIC = [0, 0, W, VH];
    const CROPS = { full: [0, 0, W, VH], pic: PIC, wide: [0, 0, W, VH] };
    const picNow = async () => { const r = await ev(() => { const v = video.getBoundingClientRect(), vw = video.videoWidth || 16, vh = video.videoHeight || 9, s = Math.min(v.width / vw, v.height / vh), w = vw * s, hh = vh * s; return [v.left + (v.width - w) / 2, v.top + (v.height - hh) / 2, w, hh]; }); PIC.splice(0, 4, ...r); CROPS.wide = (() => { const w = Math.min(W, PIC[2] * 1.3), hh = w * VH / W; return [Math.max(0, PIC[0] - 6), Math.max(0, Math.min(VH - hh, PIC[1] + PIC[3] / 2 - hh / 2 - 20)), w, hh]; })(); };
    const fit = b => { // a box → the crop of the same shape as the view round it (16:8.8)
      let [x, y, w, hh] = b; const ar = W / VH;
      if (w / hh > ar) { const n = w / ar; y -= (n - hh) / 2; hh = n; } else { const n = hh * ar; x -= (n - w) / 2; w = n; }
      if (w > W) { w = W; hh = VH; } x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(VH - hh, y));
      return [x, y, w, hh];
    };
    const shot = async () => {
      if (view !== 'pop' || bandDirty || !last) { const f = path.join(chDir, String(sn++).padStart(5, '0') + '.jpg'); await grab(cdpMain, f); last = f; bandDirty = false; }
      if (view !== 'main' && ctx.pop) { const f = path.join(chDir, String(sn++).padStart(5, '0') + 'p.jpg'); await grab(cdpPop, f); plast = f; }
    };
    const push0 = (n = 1) => { for (let i = 0; i < n; i++) film.frames.push(view === 'main' ? { f: last, c: crop.slice() } : { f: last, c: crop.slice(), m: view, p: plast, pc: pcrop.slice() }); };
    // real time (live recording parts): every picture stays as long as it really took, so clocks run right
    let RT = false, rtAt = 0, cardOn = false, pendingCrop = null;
    const push = (n = 1) => { if (!RT) return push0(n); const now = Date.now(); const k = Math.max(1, Math.round((now - rtAt) / 40)); rtAt += k * 40; push0(k); };
    // clock(true): the app's own clock goes on 1/25 s a picture (what comes in while the video stands still – the show, title
    // cards – moves smoothly however long a picture takes); only the graphics' clock, the video is not touched
    let VC = false, dn = 0;
    const snap = async () => {
      if (VC) await ev(() => { window.__vt += 40; if (typeof paintAnnotations === 'function' && Show.on) paintAnnotations(); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
      if (DRAFT > 1 && last && dn++ % DRAFT) { push(); return; }
      if (!VC && ctx.paint) await ev(() => { if (window.__film && (Ann.on || Show.on) && !STOP.cur && !Ann.exporting) paintAnnotations(); });
      await shot(); push();
    };
    const rtHold = async sec => { const end = Date.now() + sec * 1000; while (Date.now() < end) { await shot(); push(); } };
    let cx = 800, cy = 440, pcx = 800, pcy = 440;
    const curAt = (pg, x, y) => pg.evaluate(([x, y]) => { const c = document.getElementById('scCur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [x, y]);
    const ctx = {
      ev, wait, page, h, W, VH, FPS, PIC, CROPS, pop: null, state: {}, CLIP, CACHE, CAL, OUT,
      log, picNow,
      open: f => h.open(f), save: f => h.save(f), waitFor: (fn, ms, arg) => h.waitFor(fn, ms, arg), makeProject: o => makeProject(h, o),
      // real time on / off (the pictures follow the clock: a recording's REC time, the live clock)
      async realtime(on) { if (on && !RT) { RT = true; rtAt = Date.now(); } else if (!on) RT = false; },
      get rt() { return RT; },
      async clock(on) {
        VC = on; await ev(on => {
          if (!window.__realNow) { const p = performance.now.bind(performance), st = window.setTimeout.bind(window); window.__realNow = p; performance.now = () => window.__vt != null ? window.__vt : p(); window.setTimeout = (f, ms, ...a) => st(f, window.__vt != null && ms >= 300 && ms < 1500 ? ms * 8 : ms, ...a); }
          window.__vt = on ? window.__realNow() : null;
        }, on);
      },
      view5: () => crop.slice(), paint: true, draft: DRAFT, rep: () => push(), snapNow: async () => { await shot(); push(); },
      // the pixel density of the pictures (1 = faster pictures, for real-time parts)
      async setDpr(d) { if (d === curDpr) return; curDpr = d; cdpMain = await dpr(page, W, H, d); await wait(500); last = null; },
      frames: () => film.frames.length,
      // ---- the view: the whole app, the picture, a box round something (zoomed in), the code window's own window
      crop(name) { const b = typeof name === 'string' ? CROPS[name].slice() : fit(name); if (cardOn) pendingCrop = b; else crop = b; },
      async cropPic(name) { await picNow(); if (cardOn) pendingCrop = CROPS[name].slice(); else crop = CROPS[name].slice(); },
      async zoom(name, n = 12) {
        if (name === 'pic' || name === 'wide') await picNow();
        if (cardOn) { pendingCrop = (typeof name === 'string' ? CROPS[name] : fit(name)).slice(); return; }
        const A = crop.slice(), B = typeof name === 'string' ? CROPS[name] : fit(name);
        if (!last) await shot();
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); crop = A.map((v, j) => v + (B[j] - v) * e); await shot(); push(); }
        crop = B.slice();
      },
      async box(sel, pg) { return (pg || page).evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; }, sel); },
      setView(v) { view = v; bandDirty = true; },
      get view() { return view; },
      async hold(n) { if (RT) return rtHold(n / FPS); if (!VC) await ev(() => { if (window.__film && (Ann.on || Show.on) && !STOP.cur) paintAnnotations(); }); if (VC) { for (let i = 0; i < n; i++) await snap(); return; } await shot(); push(n); },
      async snap() { await snap(); },
      // ---- the mouse in the main window
      async move(x, y, n) {
        const x0 = cx, y0 = cy, d = Math.hypot(x - x0, y - y0); n = n || Math.round(Math.min(18, Math.max(6, d / 50)));
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); cx = x0 + (x - x0) * e; cy = y0 + (y - y0) * e; await curAt(page, cx, cy); await page.mouse.move(cx, cy); await snap(); }
      },
      async ring(x, y, pg) { pg = pg || page; for (let i = 0; i < 6; i++) { await pg.evaluate(([x, y, k]) => { const r = document.getElementById('scRing'), s = 9 + k * 24; Object.assign(r.style, { display: 'block', left: (x - s) + 'px', top: (y - s) + 'px', width: 2 * s + 'px', height: 2 * s + 'px', opacity: String(1 - k) }); }, [x, y, i / 5]); await snap(); } await pg.evaluate(() => { document.getElementById('scRing').style.display = 'none'; }); },
      async clickAt(x, y, o = {}) { await ctx.move(x, y); if (o.dbl) await page.mouse.dblclick(x, y); else { await page.mouse.down(); await page.mouse.up(); } await wait(o.wait || 120); await ctx.ring(x, y); },
      async at(sel, fx = 0.5, fy = 0.5) { const r = await ev(s => { const e = document.querySelector(s); if (!e) return null; if (e.scrollIntoViewIfNeeded) e.scrollIntoViewIfNeeded(); const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.width, b.height] : null; }, sel); return r ? [r[0] + r[2] * fx, r[1] + r[3] * fy] : null; },
      async clickSel(sel, o = {}) { const p = await ctx.at(sel, o.fx, o.fy); if (!p) { log('  no ' + sel); return false; } await ctx.clickAt(p[0], p[1], o); if (o.after) await ctx.hold(o.after); return true; },
      async drag(a, b, n = 16, o = {}) {
        await ctx.move(a[0], a[1]); await page.mouse.down(); await snap();
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); cx = a[0] + (b[0] - a[0]) * e; cy = a[1] + (b[1] - a[1]) * e; await curAt(page, cx, cy); await page.mouse.move(cx, cy); if (o.each) await o.each(); await snap(); }
        await page.mouse.up(); await wait(200); await ctx.hold(o.after == null ? 6 : o.after);
      },
      async select(sel, value) { const p = await ctx.at(sel); if (p) { await ctx.move(p[0], p[1]); await ctx.ring(p[0], p[1]); } await page.selectOption(sel, value).catch(e => log('  select ' + sel + ': ' + e.message.split('\n')[0])); await wait(250); await ctx.hold(6); },
      async check(sel, on = true) { const p = await ctx.at(sel); if (p) { await ctx.move(p[0], p[1]); await ctx.ring(p[0], p[1]); } await ev(([s, on]) => { const e = document.querySelector(s); if (e && e.checked !== on) { e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); } }, [sel, on]); await wait(250); await ctx.hold(6); },
      // a key: its cap shown at the bottom right of what is seen, then pressed
      async key(label, key, o = {}) {
        const pg = o.pop ? ctx.pop : page, vb = o.pop ? pcrop : crop;
        await pg.evaluate(([k, x, y]) => { const d = document.getElementById('scKey'); d.textContent = k; Object.assign(d.style, { display: 'block', left: x + 'px', top: y + 'px' }); }, [label, vb[0] + vb[2] - 40 - 18 * label.length - 40, vb[1] + vb[3] - 80]);
        await ctx.hold(5); if (key) await pg.keyboard.press(key); await wait(o.wait || 300); await ctx.hold(o.after == null ? 9 : o.after);
        await pg.evaluate(() => { document.getElementById('scKey').style.display = 'none'; });
      },
      async type(text, o = {}) { const pg = o.pop ? ctx.pop : page; for (const ch of text) { await pg.keyboard.type(ch); await snap(); } },
      async dialogType(text) {
        if (!(await h.waitFor(() => Dlg.isOpen(), 5000))) { log('  no dialog'); return; }
        await ctx.hold(6);
        await ev(() => { const i = $('#dlg input, #dlg textarea'); if (i) { i.focus(); i.select(); } });
        await ctx.type(text); await ctx.hold(5); await ctx.key('Enter', 'Enter', { after: 4 });
      },
      // a box round an element (or a box) with a label; n frames, then it goes
      async hl(sel, n, label, o = {}) {
        const pg = o.pop ? ctx.pop : page;
        await pg.evaluate(v => { window.__nodim = v; }, o.dim === false);
        const ok = await pg.evaluate(([s, l, pad]) => { let b; if (typeof s === 'string') { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); b = [r.left, r.top, r.width, r.height]; } else b = s; const d = document.getElementById('scHl');
          Object.assign(d.style, { display: 'block', left: (b[0] - pad) + 'px', top: (b[1] - pad) + 'px', width: (b[2] + 2 * pad) + 'px', height: (b[3] + 2 * pad) + 'px' }); d.classList.toggle('nodim', !!window.__nodim);
          d.innerHTML = l ? `<i class="${b[1] < 60 ? 'below' : ''}">${l}</i>` : ''; return true; }, [sel, label || '', o.pad == null ? 5 : o.pad]);
        if (!ok) { log('  no ' + sel); return; }
        if (n) { await ctx.hold(n); await ctx.unhl(o); }
      },
      async unhl(o = {}) { await (o.pop ? ctx.pop : page).evaluate(() => { document.getElementById('scHl').style.display = 'none'; }); },
      async card(k, t, b, list) { cardOn = true; crop = CROPS.full.slice(); await ev(() => { const c = document.getElementById('scCur'); if (c) c.style.visibility = 'hidden'; }); await ev(([k, t, b, list]) => { const c = $('#scCard'); c.innerHTML = `<div class="k">${k}</div><div class="t">${t}</div><div class="l"></div><div class="b">${b}</div>${list ? '<ol>' + list.map(([n, a, e]) => `<li><i>${n}</i>${a}<small>${e}</small></li>`).join('') + '</ol>' : ''}`; const ol = c.querySelector('ol'); if (ol) ol.style.gridTemplateRows = `repeat(${Math.max(14, Math.ceil(list.length / 3))}, auto)`; c.style.display = 'flex'; }, [k, t, b, list || null]); },
      async cardOff() { cardOn = false; if (pendingCrop) { crop = pendingCrop; pendingCrop = null; } await ev(() => { $('#scCard').style.display = 'none'; const c = document.getElementById('scCur'); if (c) c.style.visibility = ''; }); },
      seek: t => ev(t => new Promise(r => { video.pause(); if (Math.abs(video.currentTime - t) < 1e-4) return r(); const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 5000); }), t),
      // the video plays, frame by frame: the graphics with their animation (as in a saved video), the 3D / 2D, the
      // tracking marks and the code window's timers follow it
      async play(sec, opts = {}) {
        const { each, ...o } = opts;   // each(share): called before every picture
        if (o.from != null) { await ctx.seek(o.from); await wait(150); }
        const t0 = await ev(() => video.currentTime), n = Math.round(sec * FPS);
        await ev(o => { if (o.ann !== false && typeof Ann !== 'undefined') { annSetTool && Ann.on && annSetTool(null); Ann.exporting = { film: true }; $('#annBar').classList.add('dim'); $('#annInfo').classList.add('dim'); } if (o.v3) V3.exporting = true; }, o);
        for (let i = 1; i <= n; i++) {
          if (DRAFT > 1 && i % DRAFT && i < n) { push(); continue; }
          await ev(async ([t, o]) => {
            await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 4000); });
            if (o.ann !== false) paintAnnotations();
            if (o.track) paintTracking(true);
            if (o.p2) render2D(true);
            if (o.v3 && V3.open) { V3.t = t; v3Update(t); v3CamStep(1 / 25, false); v3Render(); v3PaintHud(); }
            if (o.cw) { if (typeof CWH !== 'undefined') { if (CWH.popped) cwSync(); else if (CWH.view) CWH.view.tick(); } renderTimeline && renderTimeline(); }
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          }, [t0 + i / FPS, o]);
          if (o.cw && ctx.pop) await wait(25);
          if (each) await each(i / n);
          if (DRAFT > 1) { await shot(); push(); } else await snap();
        }
        await ev(o => { if (typeof Ann !== 'undefined') { Ann.exporting = null; $('#annBar').classList.remove('dim'); $('#annInfo').classList.remove('dim'); paintAnnotations(); } if (o.v3) V3.exporting = false; }, o);
      },
      // ---- the tactic board: its loop stopped, one 1/25 s step a frame
      async brd(n) { for (let i = 0; i < n; i++) { const on = await ev(dt => { if (!BRD.on) return false; brdTick(dt); if (!BRD.on) return false; brdRender(); brdHud(); return true; }, 1 / FPS); await snap(); if (!on) return; } },
      // ---- the code window's own window (the second monitor)
      async popOpen() {
        const pr = h.app.waitForEvent('window', { timeout: 30000 });
        await ctx.clickSel('#codeWindow .cwl-popbtn');
        const pop = await pr; await pop.waitForLoadState('domcontentloaded');
        await pop.setViewportSize({ width: W, height: VH }); cdpPop = await dpr(pop, W, VH);
        await h.app.evaluate(({ BrowserWindow }) => { const b = BrowserWindow.getAllWindows().find(w => /codewin\.html/.test(w.webContents.getURL())); if (b) { if (b.isMaximized()) b.unmaximize(); if (b.isFullScreen()) b.setFullScreen(false); b.setBounds({ x: 0, y: 1060, width: 1640, height: 940 }); } });
        await pop.evaluate(LAYER, { H, VH, band: false });
        await pop.waitForTimeout(1200);
        ctx.pop = pop; pcx = 800; pcy = 440; await curAt(pop, -50, -50);
        pop.on('pageerror', e => log('  pop error: ' + e.message));
        return pop;
      },
      async pmove(x, y, n) {
        const x0 = pcx, y0 = pcy, d = Math.hypot(x - x0, y - y0); n = n || Math.round(Math.min(18, Math.max(6, d / 50)));
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); pcx = x0 + (x - x0) * e; pcy = y0 + (y - y0) * e; await curAt(ctx.pop, pcx, pcy); await ctx.pop.mouse.move(pcx, pcy); await snap(); }
      },
      async pat(sel, fx = 0.5, fy = 0.5) { const r = await ctx.pop.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.width, b.height] : null; }, sel); return r ? [r[0] + r[2] * fx, r[1] + r[3] * fy] : null; },
      async pclickAt(x, y, o = {}) { await ctx.pmove(x, y); await ctx.pop.mouse.down(); await ctx.pop.mouse.up(); await wait(o.wait || 150); await ctx.ring(x, y, ctx.pop); },
      async pclick(sel, o = {}) { const p = await ctx.pat(sel, o.fx, o.fy); if (!p) { log('  pop: no ' + sel); return false; } await ctx.pclickAt(p[0], p[1], o); if (o.after) await ctx.hold(o.after); return true; },
      async pdrag(a, b, n = 16, o = {}) {
        await ctx.pmove(a[0], a[1]); await ctx.pop.mouse.down(); await snap();
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); pcx = a[0] + (b[0] - a[0]) * e; pcy = a[1] + (b[1] - a[1]) * e; await curAt(ctx.pop, pcx, pcy); await ctx.pop.mouse.move(pcx, pcy); await snap(); }
        await ctx.pop.mouse.up(); await wait(250); await ctx.hold(o.after == null ? 6 : o.after);
      },
      async pselect(sel, value) { const p = await ctx.pat(sel); if (p) { await ctx.pmove(p[0], p[1]); await ctx.ring(p[0], p[1], ctx.pop); } await ctx.pop.selectOption(sel, value).catch(e => log('  pop select: ' + e.message.split('\n')[0])); await wait(250); await ctx.hold(6); },
      cursorOff: pg => curAt(pg || page, -50, -50),
      async popClose() { if (ctx.pop) { try { await ctx.pop.close(); } catch (e) { /* gone */ } ctx.pop = null; cdpPop = null; } view = 'main'; }
    };

    // ---------------------------------------------------------------- the chapters
    for (let ci = 0; ci < CHAPTERS.length; ci++) {
      if (ONLY && !ONLY.has(ci)) continue;
      const C = CHAPTERS[ci];
      log(`chapter ${ci}: ${C.title}`);
      chDir = path.join(OUT, 's', String(ci).padStart(2, '0')); fs.rmSync(chDir, { recursive: true, force: true }); fs.mkdirSync(chDir, { recursive: true });
      film = { ci, title: C.title, frames: [], lines: [] };
      view = 'main'; crop = CROPS.full.slice(); last = null; bandDirty = true; RT = false;
      if ((C.dpr || DPR) !== curDpr) await ctx.setDpr(C.dpr || DPR);
      try { if (C.before) await C.before(ctx); } catch (e) { log('  ! before: ' + (e.stack || e.message).split('\n').slice(0, 3).map(x => x.slice(0, 160)).join(' | ')); }
      await ev(([n, t]) => { if (!$('#scTag')) return; $('#scTag').innerHTML = n ? `<b>${n}</b>${t}` : ''; $('#scEn').textContent = ''; }, [ci && ci < CHAPTERS.length - 1 ? 'CHAPTER ' + ci : '', C.tag || C.title]);
      for (let li = 0; li < C.lines.length; li++) {
        const l = C.lines[li], id = lid(ci, li), d = DUR[id]; if (d == null) throw new Error('no voice for ' + id);
        // a chapter's title card stands alone for a moment (no voice), so the first line's action is seen;
        // other cards (welcome, chapter list, keys, thank you) stay up while their line is spoken
        if (l.card === true) {
          const kv = view; view = 'main';
          await ctx.card('CHAPTER ' + ci, C.title, C.sub || ''); await ctx.hold(Math.round(CARD_SEC * FPS)); await ctx.cardOff();
          view = kv; bandDirty = true;
        } else if (l.card) await ctx.card(...l.card);
        const ownCard = l.card && l.card !== true;
        const keepView = view; if (ownCard && view !== 'main') { view = 'main'; }
        await ev(([en, n, t]) => { if (!$('#scEn')) return; $('#scEn').innerHTML = en; $('#scTag').innerHTML = n ? `<b>${n}</b>${t}` : ''; }, [l.cap || l.en, ci && ci < CHAPTERS.length - 1 ? 'CHAPTER ' + ci : '', C.tag || C.title]); bandDirty = true;
        const f0 = film.frames.length; film.lines.push({ id, f: f0, d, en: (l.cap || l.en).replace(/<br>/g, ' ') });
        log(' ', id, l.en.slice(0, 70));
        try { if (l.act) await l.act(ctx); } catch (e) { log('  ! ' + id + ': ' + (e.stack || e.message).split('\n').slice(0, 3).map(x => x.slice(0, 160)).join(' | ')); }
        const need = Math.ceil((d + (l.gap == null ? GAP : l.gap)) * FPS) - (film.frames.length - f0); if (need > 0) await ctx.hold(need);
        if (film.frames.length - f0 > Math.ceil((d + 2.5) * FPS)) log('  (long: ' + ((film.frames.length - f0) / FPS).toFixed(1) + ' s for ' + d.toFixed(1) + ' s of voice)');
        if (ownCard) { await ctx.cardOff(); view = keepView; bandDirty = true; }
        if (l.after) { try { await l.after(ctx); } catch (e) { log('  ! after ' + id + ': ' + e.message); } }
      }
      try { if (C.after) await C.after(ctx); } catch (e) { log('  ! after: ' + e.message); }
      RT = false;
      fs.writeFileSync(path.join(OUT, `ch${String(ci).padStart(2, '0')}.json`), JSON.stringify(Object.assign(film, { dpr: DPR, w: W, h: H, band: BAND, fps: FPS })));
      log(`  ${film.frames.length} frames, ${(film.frames.length / FPS).toFixed(1)} s, ${sn} pictures so far`);
    }
    log('page errors:', h.errors.length ? h.errors.slice(0, 6).join(' | ') : 0);
  } catch (e) { console.error('FAILED', e.stack || e.message); process.exitCode = 1; }
  await h.close();
})();
