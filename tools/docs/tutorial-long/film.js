// The long tutorial ("How to use TACTIQ ANALYST"): the real app filmed with an English voice-over and Bengali subtitles.
//   node film.js --lines <out.json>                    the narration lines (for tts.py)
//   xvfb-run -a -s "-screen 0 1920x1200x24" node film.js --film <voice dir> <work dir> [clip.mp4] [chapter numbers, e.g. 0,1,2]
//   python3 assemble.py <work dir> <voice dir> <out.mp4>
// The app is filmed through Chromium's own screencast (a JPEG whenever the picture changes, with its time). Every
// narration line shows its Bengali subtitle in a band under the app and waits for its spoken length; long waits
// (AI analysis, video export) are cut out of the film afterwards.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const REPO = path.join(__dirname, '..', '..', '..');
const CHAPTERS = require(process.env.TQ_SCRIPT ? path.resolve(process.env.TQ_SCRIPT) : './script.js');

const mode = process.argv[2];
if (mode === '--lines') {
  const out = [];
  CHAPTERS.forEach((c, ci) => c.lines.forEach((l, li) => out.push({ id: `c${String(ci).padStart(2, '0')}_${String(li).padStart(3, '0')}`, en: l.say || l.en })));
  fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  console.log(out.length + ' lines, ' + out.reduce((s, l) => s + l.en.split(/\s+/).length, 0) + ' words');
  process.exit(0);
}
if (mode !== '--film') { console.error('usage: see the top of this file'); process.exit(2); }
const VOICE = process.argv[3], WORK = process.argv[4];
const CLIP = process.argv[5] || path.join(REPO, 'testdata', 'clips', '52_17_build-up_53_15_attacking_0.mp4');
const ONLY = process.argv[6] ? new Set(process.argv[6].split(',').map(Number)) : null;
const DUR = JSON.parse(fs.readFileSync(path.join(VOICE, 'durations.json'), 'utf8'));
const FR = path.join(WORK, 'frames');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
const { _electron: electron } = require(path.join(REPO, 'node_modules', 'playwright-core'));
const BN_FONT = fs.readFileSync(path.join(__dirname, 'NotoSansBengali-600.woff2')).toString('base64');
const W = 1600, H = 1000, BAND = 100;

(async () => {
  const UD = path.join(WORK, 'user');
  const app = await electron.launch({ executablePath: path.join(REPO, 'node_modules', 'electron', 'dist', 'electron'),
    args: ['--no-sandbox', '--force-device-scale-factor=1', REPO], env: Object.assign({}, process.env, { TACTIQ_USERDATA: UD, HOME: path.join(UD, 'home') }), timeout: 120000 });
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
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows()[0]; if (b.isMaximized()) b.unmaximize(); b.setContentSize(w, h); b.setPosition(0, 0); }, [W, H]);
  await page.setViewportSize({ width: W, height: H });
  await page.waitForTimeout(500);
  const vp = await page.evaluate(() => [innerWidth, innerHeight]);
  if (vp[1] !== H) console.log('  ! window is ' + vp.join('×') + ' – use a larger Xvfb screen (e.g. -screen 0 1920x1200x24)');
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const waitFor = async (fn, ms = 30000, a) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(fn, a)) return true; } catch (e) { /* */ } await wait(200); } return false; };
  await waitFor(() => typeof $ === 'function' && $('#dash') && !$('#dash').classList.contains('hidden'), 60000);

  // ---- the film's own layer: subtitle band, cursor, click rings, key caps, highlight boxes, chapter cards
  await ev(({ font, H, BAND }) => {
    const st = document.createElement('style');
    st.textContent = `@font-face{font-family:'TutBn';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}
      html,body{height:${H - BAND}px!important} #board.full{bottom:${BAND}px!important}
      #tutBand{position:fixed;left:0;right:0;top:${H - BAND}px;height:${BAND}px;z-index:2147483646;background:linear-gradient(#0b0f14,#070a0e);border-top:2px solid #1f2a36;
        display:flex;align-items:center;justify-content:center;padding:0 200px;box-sizing:border-box}
      #tutSub{color:#fff;font:600 25px/1.4 'TutBn','TQ Barlow',sans-serif;text-align:center;transition:opacity .2s}
      #tutChap{position:absolute;left:18px;top:50%;transform:translateY(-50%);font:700 14px/1.3 'TQ Barlow Condensed',sans-serif;color:#7f93a8;text-transform:uppercase;letter-spacing:.4px;max-width:170px}
      #tutChap b{display:block;color:#3ea6ff;font-size:22px}
      #tutLogo{position:absolute;right:18px;top:50%;transform:translateY(-50%);font:400 13px 'TQ Michroma',sans-serif;color:#9fb0c2}
      #tutLogo span{color:#3ea6ff}
      #tutCur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:30px;transform:translate(-2px,-1px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.7))}
      .tutRing{position:fixed;z-index:2147483645;width:40px;height:40px;margin:-20px 0 0 -20px;border:3px solid #ffd23b;border-radius:50%;pointer-events:none;animation:tutRing .55s ease-out forwards}
      @keyframes tutRing{from{transform:scale(.25);opacity:1}to{transform:scale(1.35);opacity:0}}
      .tutKey{position:fixed;z-index:2147483645;right:26px;bottom:${BAND + 24}px;min-width:54px;padding:8px 16px;background:#f4f6f8;color:#111;border-radius:9px;border-bottom:5px solid #9aa4ae;
        font:700 26px 'TQ Barlow',sans-serif;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:none;animation:tutKey 1.3s ease forwards}
      @keyframes tutKey{0%{transform:translateY(12px);opacity:0}12%{transform:none;opacity:1}80%{opacity:1}100%{opacity:0}}
      .tutHl{position:fixed;z-index:2147483640;border:3px solid #ff9f1a;border-radius:8px;box-shadow:0 0 0 3000px rgba(0,0,0,.28),0 0 18px #ff9f1a;pointer-events:none;transition:opacity .3s}
      .tutHl.noDim{box-shadow:0 0 18px #ff9f1a}
      .tutHl i{position:absolute;left:0;top:-34px;background:#ff9f1a;color:#111;font:700 15px 'TQ Barlow',sans-serif;padding:4px 10px;border-radius:5px;white-space:nowrap;font-style:normal}
      .tutHl i.below{top:auto;bottom:-34px}
      #tutCard{position:fixed;left:0;top:0;right:0;height:${H - BAND}px;z-index:2147483644;background:radial-gradient(circle at 30% 40%,#14202c,#0a0e13 70%);display:flex;flex-direction:column;justify-content:center;padding-left:150px;opacity:0;transition:opacity .45s;pointer-events:none}
      #tutCard.on{opacity:1}
      #tutCard .n{font:700 30px 'TQ Barlow Condensed',sans-serif;color:#3ea6ff;letter-spacing:1px}
      #tutCard .t{font:700 74px/1.05 'TQ Barlow Condensed',sans-serif;color:#fff;text-transform:uppercase;margin:6px 0 16px}
      #tutCard .b{font:600 34px 'TutBn',sans-serif;color:#b9c6d4}
      #tutCard .bar{display:flex;width:360px;height:10px;margin-top:34px}#tutCard .bar i{flex:1}`;
    document.head.appendChild(st);
    const band = document.createElement('div'); band.id = 'tutBand';
    band.innerHTML = '<div id="tutChap"></div><div id="tutSub"></div><div id="tutLogo">TACTIQ <span>ANALYST</span></div>'; document.body.appendChild(band);
    const cur = document.createElement('div'); cur.id = 'tutCur';
    cur.innerHTML = '<svg viewBox="0 0 26 30" width="26" height="30"><path d="M2 1 L2 23 L8 17.5 L12.5 27.5 L16.5 25.8 L12.2 16 L20.5 16 Z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);
    const move = e => { cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; };
    window.addEventListener('mousemove', move, true); window.addEventListener('pointermove', move, true);
    window.addEventListener('mousedown', e => { const r = document.createElement('div'); r.className = 'tutRing'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 600); }, true);
    const card = document.createElement('div'); card.id = 'tutCard'; document.body.appendChild(card);
    window.tut = {
      sub: t => { $('#tutSub').innerHTML = t || ''; },
      chap: (n, t) => { $('#tutChap').innerHTML = n === '' ? '' : `<b>${n}</b>${t}`; },
      card: (n, t, b) => { card.innerHTML = n === null ? '' : `<div class="n">${n}</div><div class="t">${t}</div><div class="b">${b}</div><div class="bar"><i style="background:#3ea6ff"></i><i style="background:#ffd23b"></i><i style="background:#ff9f1a"></i><i style="background:#2ecc71"></i><i style="background:#ff5a5f"></i></div>`; card.classList.toggle('on', n !== null); },
      key: k => { const d = document.createElement('div'); d.className = 'tutKey'; d.textContent = k; document.body.appendChild(d); setTimeout(() => d.remove(), 1350); },
      hl: (r, label, opt = {}) => { const d = document.createElement('div'); d.className = 'tutHl' + (opt.dim === false ? ' noDim' : ''); const p = opt.pad == null ? 6 : opt.pad;
        Object.assign(d.style, { left: (r.x - p) + 'px', top: (r.y - p) + 'px', width: (r.w + 2 * p) + 'px', height: (r.h + 2 * p) + 'px' });
        if (label) d.innerHTML = `<i class="${opt.below || r.y < 60 ? 'below' : ''}">${label}</i>`; document.body.appendChild(d); return d; },
      unhl: () => document.querySelectorAll('.tutHl').forEach(d => d.remove())
    };
  }, { font: BN_FONT, H, BAND });

  // ---- filming
  const cdp = await page.context().newCDPSession(page);
  const frames = [], marks = { lines: [], chapters: [], cuts: [], start: Date.now() };
  let n = 0;
  cdp.on('Page.screencastFrame', f => {
    const file = path.join(FR, String(n++).padStart(6, '0') + '.jpg');
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ f: file, t: Math.round(f.metadata.timestamp * 1000) });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  marks.start = Date.now();

  // ---- helpers for the script
  let cx = W / 2, cy = (H - BAND) / 2;
  const box = async sel => ev(s => { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }, sel);
  const ctx = {
    page, ev, wait, waitFor, app, W, H: H - BAND, CLIP, REPO, WORK,
    open: p => app.evaluate((_, p) => global.__open.push(p), p),
    save: p => app.evaluate((_, p) => global.__save.push(p), p),
    box,
    async move(x, y, ms = 450) { const steps = Math.max(6, Math.round(ms / 16)); await page.mouse.move(x, y, { steps }); cx = x; cy = y; },
    async clickAt(x, y, o = {}) { await ctx.move(x, y, o.ms || 450); await wait(120); await page.mouse.click(x, y, { button: o.button || 'left', clickCount: o.count || 1 }); await wait(o.after == null ? 250 : o.after); },
    async click(sel, o = {}) {
      const r = await box(sel); if (!r) { await page.click(sel, { timeout: 4000 }).catch(e => console.log('  (no ' + sel + ')')); return; }
      await ctx.clickAt(r.x + r.w * (o.fx == null ? 0.5 : o.fx), r.y + r.h * (o.fy == null ? 0.5 : o.fy), o);
    },
    async drag(a, b, ms = 900) { await ctx.move(a[0], a[1], 400); await page.mouse.down(); await wait(80); await ctx.move(b[0], b[1], ms); await wait(80); await page.mouse.up(); await wait(250); },
    async type(sel, text, delay = 70) { if (sel) await ctx.click(sel); await page.keyboard.type(text, { delay }); },
    async key(k, label) { await ev(t => tut.key(t), label || k); await page.keyboard.press(k); await wait(250); },
    async hl(sel, label, ms, opt) { const r = typeof sel === 'string' ? await box(sel) : sel; if (!r) return; await ev(([r, l, o]) => tut.hl(r, l, o), [r, label || '', opt || {}]); if (ms) { await wait(ms); await ev(() => tut.unhl()); } },
    unhl: () => ev(() => tut.unhl()),
    async closeAll() { await ev(() => tut.unhl()); for (let i = 0; i < 4; i++) { if (!(await ev(() => modalOpen()))) break; await page.keyboard.press('Escape'); await wait(250); } },
    // picture coordinates (0–1) → screen; pitch metres → screen (on the video)
    vid: (x, y) => ev(([x, y]) => { const r = [annView, trackView, video].map(e => e.getBoundingClientRect()).find(q => q.width); return [r.left + x * r.width, r.top + y * r.height]; }, [x, y]),
    at: (X, Y) => ev(([X, Y]) => { const t = video.currentTime, G = annGround(t, annView.width, annView.height), s = g2s(G, X, Y), r = annView.getBoundingClientRect(); return [r.left + s[0] * r.width / annView.width, r.top + s[1] * r.height / annView.height]; }, [X, Y]),
    at3: (X, Y) => ev(([X, Y]) => { const r = $('#p3canvas').getBoundingClientRect(), [wx, wz] = a3W([X, Y]), v = new V3.T.Vector3(wx, 0, wz).project(V3.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [X, Y]),
    // a track's feet on the screen now
    feet: id => ev(id => { const tk = TR.tracks.find(k => k.id === id); const p = tk && annPos(tk, video.currentTime); if (!p) return null; const r = [annView, trackView, video].map(e => e.getBoundingClientRect()).find(q => q.width); return [r.left + p.x * r.width, r.top + p.y * r.height]; }, id),
    // a long wait that is cut out of the film (only after the line's voice has ended)
    async cut(fn) { await ctx.afterVoice(); const a = Date.now(); try { await fn(); } finally { marks.cuts.push([a, Date.now()]); await wait(300); } },
    afterVoice: async () => { const left = curEnd - Date.now(); if (left > 0) await wait(left); },
    seek: t => ev(t => { video.pause(); video.currentTime = t; }, t),
    state: {}
  };
  let curEnd = 0;

  // ---- the chapters
  try {
    for (let ci = 0; ci < CHAPTERS.length; ci++) {
      const c = CHAPTERS[ci];
      if (ONLY && ci > Math.max(...ONLY)) break;
      if (ONLY && !ONLY.has(ci)) { if (c.setup) await c.setup(ctx); continue; }
      console.log(`chapter ${ci}: ${c.title}`);
      marks.chapters.push({ ci, title: c.title, t: Date.now() });
      await ev(([n, t]) => tut.chap(n, t), [ci === 0 ? '' : String(ci), c.title]);
      for (let li = 0; li < c.lines.length; li++) {
        const l = c.lines[li], id = `c${String(ci).padStart(2, '0')}_${String(li).padStart(3, '0')}`;
        const d = DUR[id]; if (d == null) throw new Error('no voice for ' + id);
        if (l.card) { const k = typeof l.card === 'object' ? l.card : { n: ci === 0 ? 'TUTORIAL' : 'CHAPTER ' + ci, t: c.title, b: c.bn }; await ev(([n, t, b]) => tut.card(n, t, b), [k.n, k.t, k.b]); }
        await ev(t => tut.sub(t), l.bn);
        const t0 = Date.now(); curEnd = t0 + d * 1000;
        marks.lines.push({ id, t: t0, d, en: l.en, bn: l.bn });
        let err = null;
        const act = l.act ? (async () => { try { await wait(l.delay == null ? 250 : l.delay); await l.act(ctx); } catch (e) { err = e; } })() : Promise.resolve();
        await Promise.all([act, wait(d * 1000 + (l.gap == null ? 450 : l.gap))]);
        if (err) console.log(`  ! ${id}: ${String(err.message || err).split('\n')[0]}`);
        if (l.card) await ev(() => tut.card(null));
      }
      await ev(() => tut.sub(''));
    }
  } catch (e) { console.error('FAILED', e); process.exitCode = 1; }
  await wait(800);
  await cdp.send('Page.stopScreencast').catch(() => {});
  marks.end = Date.now(); marks.frames = frames; marks.errors = errors;
  fs.writeFileSync(path.join(WORK, 'marks.json'), JSON.stringify(marks));
  console.log(`${frames.length} frames, ${((marks.end - marks.start) / 1000).toFixed(0)} s filmed, ${marks.cuts.length} cuts, page errors: ${errors.length}`);
  errors.slice(0, 5).forEach(e => console.log('  page error: ' + e));
  try { await app.close(); } catch (e) { /* */ }
})();
