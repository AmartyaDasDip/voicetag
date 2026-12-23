// "What's new in TACTIQ ANALYST 4.0 – 4.3" – a step-by-step tutorial filmed from the real app, frame by frame (25 a
// second): every frame is drawn by the app and photographed, so the graphics, the board and the 3D move smoothly however
// slowly this PC draws. The mouse is real (the app reacts to it) and shown as a cursor; English voice lines (Kokoro,
// ../tutorial-long/tts.py) and Bengali subtitles (with the English in small) in a band under the app. The code window
// on its own window is photographed too, alone or with the main window as two monitors side by side.
//   node film.js --lines lines.json                       the narration lines → python3 ../tutorial-long/tts.py …
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 3400x3900x24" node ../../tools/docs/tutorial-v4/film.js \
//        --film <voice dir> <out dir> [chapters, e.g. 3,5] [clip.mp4] [tracking.json from prep.js] [calibration.json]
//   python3 finish.py <out dir> <voice dir> <film.mp4>
// Every chapter sets up what it needs itself (before()), so one chapter can be filmed again alone.
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const W = 1600, H = 1000, BAND = 120, VH = H - BAND, FPS = 25, DPR = 2;
const CHAPTERS = require('./script.js');
const lid = (ci, li) => `c${String(ci).padStart(2, '0')}_${String(li).padStart(3, '0')}`;

const mode = process.argv[2];
if (mode === '--lines') {
  const out = [];
  CHAPTERS.forEach((c, ci) => c.lines.forEach((l, li) => out.push({ id: lid(ci, li), en: l.say || l.en })));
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
const BN_FONT = fs.readFileSync(path.join(REPO, 'tools', 'docs', 'tutorial-long', 'NotoSansBengali-600.woff2')).toString('base64');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// the film's own layer in a page: cursor, click ring, key cap, highlight (and in the main window the band and cards)
const LAYER = ({ font, H, VH, band }) => {
  const st = document.createElement('style');
  st.textContent = `@font-face{font-family:'ScBn';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}
    ${band ? `html,body{height:${VH}px!important} #board.full{bottom:${H - VH}px!important}
    #scBand{position:fixed;left:0;right:0;top:${VH}px;height:${H - VH}px;z-index:2147483646;background:linear-gradient(#0b0f14,#06090d);border-top:2px solid #1f2a36;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-sizing:border-box}
    #scBn{color:#fff;font:600 27px/1.36 'ScBn','TQ Barlow',sans-serif;text-align:center;padding:0 215px;max-height:76px;overflow:hidden}
    #scTag{position:absolute;left:20px;top:50%;transform:translateY(-50%);font:700 15px/1.25 'TQ Barlow Condensed',sans-serif;color:#7f93a8;letter-spacing:.6px;text-transform:uppercase;max-width:185px}
    #scTag b{display:block;color:#3ef0ff;font-size:13px;letter-spacing:2px}
    #scLogo{position:absolute;right:20px;top:50%;transform:translateY(-50%);font:400 13px 'TQ Michroma',sans-serif;color:#9fb0c2;text-align:right} #scLogo span{color:#3ea6ff}
    #scCard{position:fixed;left:0;top:0;right:0;height:${VH}px;z-index:2147483641;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 30% 20%,#13263b,#05080d 65%);color:#fff;text-align:center}
    #scCard .k{font:700 20px 'TQ Barlow Condensed',sans-serif;letter-spacing:5px;color:#3ef0ff} #scCard .t{font:700 70px/1.05 'TQ Barlow Condensed',sans-serif;max-width:1300px}
    #scCard .b{font:600 32px 'ScBn',sans-serif;color:#d7e2ee} #scCard .l{width:240px;height:4px;background:linear-gradient(90deg,#3ef0ff,#ffd23b,#ff5a5f)}
    #scCard ol{margin:10px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:9px 60px;text-align:left}
    #scCard li{font:600 21px 'ScBn','TQ Barlow',sans-serif;color:#cfdbe7} #scCard li i{font:700 16px 'TQ Barlow Condensed',sans-serif;color:#3ef0ff;font-style:normal;display:inline-block;width:34px}
    #scCard li small{font:500 15px 'TQ Barlow',sans-serif;color:#7f93a8;margin-left:8px}` : ''}
    #scCur{position:fixed;left:-50px;top:-50px;z-index:2147483647;pointer-events:none;width:24px;height:30px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.75))}
    #scRing{position:fixed;z-index:2147483645;pointer-events:none;border:3px solid #ffd23b;border-radius:50%;display:none}
    #scKey{position:fixed;z-index:2147483645;pointer-events:none;display:none;padding:8px 18px;border-radius:10px;background:rgba(10,14,20,.94);border:2px solid #3ef0ff;color:#fff;font:700 24px 'TQ Barlow',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.5);white-space:nowrap}
    #scHl{position:fixed;z-index:2147483643;pointer-events:none;display:none;border:3px solid #ffd23b;border-radius:10px;box-shadow:0 0 0 9999px rgba(0,0,0,.38),0 0 16px rgba(255,210,59,.6)}
    #scHl i{position:absolute;left:-3px;top:-34px;background:#ffd23b;color:#111;font:700 16px 'TQ Barlow','ScBn',sans-serif;padding:4px 10px;border-radius:6px;white-space:nowrap;font-style:normal}
    #scHl i.below{top:auto;bottom:-34px}`;
  document.head.appendChild(st);
  if (band) {
    const b = document.createElement('div'); b.id = 'scBand';
    b.innerHTML = '<div id="scTag"></div><div id="scBn"></div><div id="scLogo">TACTIQ <span>ANALYST</span><br>4.0 – 4.3</div>'; document.body.appendChild(b);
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
  const h = await launch({ userData: profile, args: ['--force-device-scale-factor=' + DPR] });
  const page = h.page, ev = h.ev, wait = h.wait;
  // the pictures at twice the size (sharp when the view zooms in): Playwright's own viewport keeps the scale at 1,
  // so the scale is set and the pictures are taken through the DevTools protocol
  const dpr = async (pg, w, hh) => { const s = await pg.context().newCDPSession(pg); await s.send('Emulation.setDeviceMetricsOverride', { width: w, height: hh, deviceScaleFactor: DPR, mobile: false }); return s; };
  const grab = async (s, f) => { const r = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); };
  let cdpMain = null, cdpPop = null;
  try {
    await h.app.evaluate(({ BrowserWindow }) => { const b = BrowserWindow.getAllWindows()[0]; if (b.isMaximized()) b.unmaximize(); b.setBounds({ x: 0, y: 0, width: 1640, height: 1040 }); });
    await page.setViewportSize({ width: W, height: H });
    cdpMain = await dpr(page, W, H);
    if (!(await makeProject(h, { video: CLIP, dir: path.join(OUT, 'proj'), name: 'Spain v England' }))) throw new Error('no project');
    // the tracking made once by prep.js (the AI on 9 s of the clip), Spain in red as the home side
    const data = JSON.parse(fs.readFileSync(CACHE, 'utf8')), calH = JSON.parse(fs.readFileSync(CAL, 'utf8')).H;
    await ev(({ data, H }) => {
      const sw = t => data.spainHome ? t : t === 'Home' ? 'Away' : t === 'Away' ? 'Home' : t;
      data.tracks.forEach(tk => { tk.team = sw(tk.team); });
      TR.tracks = data.tracks; TR.camera = data.camera; TR.shots = data.shots; TR.cuts = data.cuts;
      if (data.cals && data.cals.length) TR.cals = data.cals;
      else { const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]]; TR.cals = [{ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 }]; }
      const g = config.general; g.homeName = 'Spain'; g.awayName = 'England'; g.homeColor = '#ff4d5a'; g.awayColor = '#3ea6ff'; saveConfig();
      TR.settings.overlay = false; video.pause(); video.currentTime = 3;
      // the keeper of the goal in the picture
      let best = null, bd = 1e9; TR.tracks.forEach(tk => { if (tk.kind !== 'player') return; const p = annPos(tk, 3); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - 97, p.m[1] - 35); if (d < bd) { bd = d; best = tk; } });
      if (best && annPos(best, 3).m[0] > 90) best.label = 'GK';
      window.__full = { tracks: TR.tracks.slice() };
      renderAll(); paintTracking(true);
    }, { data, H: calH });
    log('tracks', await ev(() => TR.tracks.length));
    await ev(LAYER, { font: BN_FONT, H, VH, band: true });
    await ev(async () => { for (const f of ["600 26px 'ScBn'", "700 20px 'TQ Barlow Condensed'", "400 13px 'TQ Michroma'", "700 20px 'TQ Barlow'", "500 16px 'TQ Barlow'"]) await document.fonts.load(f); });
    await wait(600);

    // ---------------------------------------------------------------- the camera
    let sn = 0, film = null, chDir = '';
    let view = 'main', crop = [0, 0, W, VH], pcrop = [0, 0, W, VH], last = null, plast = null, bandDirty = true;
    const PIC = await ev(() => { const v = video.getBoundingClientRect(), vw = video.videoWidth || 16, vh = video.videoHeight || 9, s = Math.min(v.width / vw, v.height / vh), w = vw * s, hh = vh * s; return [v.left + (v.width - w) / 2, v.top + (v.height - hh) / 2, w, hh]; });
    const CROPS = { full: [0, 0, W, VH], pic: PIC, wide: (() => { const w = Math.min(W, PIC[2] * 1.3), hh = w * VH / W; return [Math.max(0, PIC[0] - 6), Math.max(0, Math.min(VH - hh, PIC[1] + PIC[3] / 2 - hh / 2 - 20)), w, hh]; })() };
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
    const push = (n = 1) => { for (let i = 0; i < n; i++) film.frames.push(view === 'main' ? { f: last, c: crop.slice() } : { f: last, c: crop.slice(), m: view, p: plast, pc: pcrop.slice() }); };
    const snap = async () => { await shot(); push(); };
    let cx = 800, cy = 440, pcx = 800, pcy = 440;
    const curAt = (pg, x, y) => pg.evaluate(([x, y]) => { const c = document.getElementById('scCur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [x, y]);
    const ctx = {
      ev, wait, page, h, W, VH, FPS, PIC, CROPS, pop: null, state: {},
      log,
      frames: () => film.frames.length,
      // ---- the view: the whole app, the picture, a box round something (zoomed in), the code window's own window
      crop(name) { crop = typeof name === 'string' ? CROPS[name].slice() : fit(name); },
      async zoom(name, n = 12) {
        const A = crop.slice(), B = typeof name === 'string' ? CROPS[name] : fit(name);
        if (!last) await shot();
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); crop = A.map((v, j) => v + (B[j] - v) * e); await shot(); push(); }
        crop = B.slice();
      },
      async box(sel, pg) { return (pg || page).evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; }, sel); },
      setView(v) { view = v; bandDirty = true; },
      get view() { return view; },
      async hold(n) { await shot(); push(n); },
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
        const ok = await pg.evaluate(([s, l, pad]) => { let b; if (typeof s === 'string') { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); b = [r.left, r.top, r.width, r.height]; } else b = s; const d = document.getElementById('scHl');
          Object.assign(d.style, { display: 'block', left: (b[0] - pad) + 'px', top: (b[1] - pad) + 'px', width: (b[2] + 2 * pad) + 'px', height: (b[3] + 2 * pad) + 'px' });
          d.innerHTML = l ? `<i class="${b[1] < 60 ? 'below' : ''}">${l}</i>` : ''; return true; }, [sel, label || '', o.pad == null ? 5 : o.pad]);
        if (!ok) { log('  no ' + sel); return; }
        if (n) { await ctx.hold(n); await ctx.unhl(o); }
      },
      async unhl(o = {}) { await (o.pop ? ctx.pop : page).evaluate(() => { document.getElementById('scHl').style.display = 'none'; }); },
      async card(k, t, b, list) { await ev(([k, t, b, list]) => { const c = $('#scCard'); c.innerHTML = `<div class="k">${k}</div><div class="t">${t}</div><div class="l"></div><div class="b">${b}</div>${list ? '<ol>' + list.map(([n, a, e]) => `<li><i>${n}</i>${a}<small>${e}</small></li>`).join('') + '</ol>' : ''}`; c.style.display = 'flex'; }, [k, t, b, list || null]); },
      async cardOff() { await ev(() => { $('#scCard').style.display = 'none'; }); },
      seek: t => ev(t => new Promise(r => { video.pause(); if (Math.abs(video.currentTime - t) < 1e-4) return r(); const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 5000); }), t),
      // the video plays, frame by frame: the graphics with their animation (as in a saved video), the 3D / 2D, the
      // tracking marks and the code window's timers follow it
      async play(sec, o = {}) {
        if (o.from != null) { await ctx.seek(o.from); await wait(150); }
        const t0 = await ev(() => video.currentTime), n = Math.round(sec * FPS);
        await ev(o => { if (o.ann !== false && typeof Ann !== 'undefined') { annSetTool && Ann.on && annSetTool(null); Ann.exporting = { film: true }; $('#annBar').classList.add('dim'); $('#annInfo').classList.add('dim'); } if (o.v3) V3.exporting = true; }, o);
        for (let i = 1; i <= n; i++) {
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
          await snap();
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
        await pop.evaluate(LAYER, { font: BN_FONT, H, VH, band: false });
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
      view = 'main'; crop = CROPS.full.slice(); last = null; bandDirty = true;
      try { if (C.before) await C.before(ctx); } catch (e) { log('  ! before: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
      await ev(([n, t]) => { $('#scTag').innerHTML = n ? `<b>${n}</b>${t}` : ''; $('#scBn').textContent = ''; }, [ci && ci < CHAPTERS.length - 1 ? 'CHAPTER ' + ci : '', C.tag || C.title]);
      for (let li = 0; li < C.lines.length; li++) {
        const l = C.lines[li], id = lid(ci, li), d = DUR[id]; if (d == null) throw new Error('no voice for ' + id);
        if (l.card) { if (l.card === true) await ctx.card('CHAPTER ' + ci, C.title, C.bn); else await ctx.card(...l.card); }
        const keepView = view; if (l.card && view !== 'main') { view = 'main'; }
        await ev(bn => { $('#scBn').innerHTML = bn; }, l.bn); bandDirty = true;
        const f0 = film.frames.length; film.lines.push({ id, f: f0, d, en: l.en, bn: l.bn.replace(/<br>/g, ' ') });
        log(' ', id, l.en.slice(0, 70));
        try { if (l.act) await l.act(ctx); } catch (e) { log('  ! ' + id + ': ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
        const need = Math.ceil((d + (l.gap == null ? 0.5 : l.gap)) * FPS) - (film.frames.length - f0); if (need > 0) await ctx.hold(need);
        if (l.card) { await ctx.cardOff(); view = keepView; bandDirty = true; }
        if (l.after) { try { await l.after(ctx); } catch (e) { log('  ! after ' + id + ': ' + e.message); } }
      }
      try { if (C.after) await C.after(ctx); } catch (e) { log('  ! after: ' + e.message); }
      fs.writeFileSync(path.join(OUT, `ch${String(ci).padStart(2, '0')}.json`), JSON.stringify(Object.assign(film, { dpr: DPR, w: W, h: H, band: BAND, fps: FPS })));
      log(`  ${film.frames.length} frames, ${(film.frames.length / FPS).toFixed(1)} s, ${sn} pictures so far`);
    }
    log('page errors:', h.errors.length ? h.errors.slice(0, 6).join(' | ') : 0);
  } catch (e) { console.error('FAILED', e.stack || e.message); process.exitCode = 1; }
  await h.close();
})();
