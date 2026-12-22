// "How to make the graphics" (4.1) – a short how-to film of the real app, made frame by frame: every frame (25 a
// second) is drawn by the app and then photographed, so the graphics move smoothly however slowly this PC draws.
// The mouse is real (the app reacts to it) and shown as a cursor; English voice lines (tts.py) and Bengali captions.
//   1) node howto41.js --lines lines.json   → python3 ../tutorial-long/tts.py lines.json <voice dir> <model> <voices> af_heart
//   2) cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 3400x2300x24" node ../../tools/docs/showcase/howto41.js --film <voice dir> <out dir> <clip> <calibration>
//   3) python3 finish_howto.py <out dir> <voice dir> <film.mp4>
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const W = 1600, H = 1000, BAND = 100, FPS = 25, DPR = 2;
const T0 = 3.0;                     // the moment every graphic is made at

// ---- the lines: English (voice), Bengali (caption), what happens
const L = (en, bn, act, o = {}) => Object.assign({ en, bn, act }, o);
const LINES = [
  L("How to make the graphics in Tactic Analyst four point one.", 'TACTIQ ANALYST ৪.১ – গ্রাফিক্স অ্যানিমেশন কিভাবে বানাবেন', async c => { await c.card('HOW TO', 'Make the graphics', 'গ্রাফিক্স অ্যানিমেশন কিভাবে বানাবেন'); await c.hold(FPS * 2); }, { cardOff: true }),
  L('Pause the video at the moment you want, and press the sparkle button under the video. The graphics palette opens.', 'ভিডিও যে মুহূর্তে চান সেখানে থামান, তারপর ভিডিওর নিচে ✨ বাটনে চাপ দিন – গ্রাফিক্স প্যালেট খুলবে।',
    async c => { c.crop('full'); await c.hold(10); await c.clickSel('#btnAnn'); await c.hold(12); await c.zoom('pic'); }),
  L('Choose a tool. The AI puts a box on every player, so you just click the player.', 'একটা টুল বেছে নিন। AI প্রত্যেক প্লেয়ারের গায়ে বক্স বসায় – শুধু প্লেয়ারে ক্লিক করুন।',
    async c => { await c.tool('ring'); await c.boxes(); await c.hold(10); }),
  L('Ring: one click on a player. The ring sits on the grass under him and follows him.', 'Ring: প্লেয়ারে এক ক্লিক – রিংটা মাঠে তার পায়ের নিচে বসে আর তাকে ফলো করে।',
    async c => { await c.clickPlayer(c.P.ring); await c.hold(8); }),
  L('Press play. Every graphic comes in with its own animation, and moves with the player.', 'প্লে চাপুন – প্রতিটা গ্রাফিক্স নিজের অ্যানিমেশনে আসে আর প্লেয়ারের সাথে চলে।',
    async c => { await c.keycap('Space'); await c.play(2.6); }),
  L('Spotlight: click a player. A column of light rises from the grass to the top of the picture, and the rest gets darker.', 'Spotlight: প্লেয়ারে ক্লিক করুন – মাঠ থেকে ছবির একদম উপর পর্যন্ত আলোর কলাম ওঠে, বাকিটা অন্ধকার হয়।',
    async c => { await c.fresh(); await c.tool('spot'); await c.boxes(); await c.clickPlayer(c.P.spot); await c.play(2.0); }),
  L('Tag: click a player and type his name. The name tag follows him.', 'Tag: প্লেয়ারে ক্লিক করে নাম লিখুন – নেম ট্যাগ তাকে ফলো করে।',
    async c => { await c.fresh(); await c.tool('label'); await c.boxes(); await c.zoom('wide'); await c.clickPlayer(c.P.tag); await c.dialogType('Morata'); await c.zoom('pic'); await c.play(1.8); }),
  L('Line: click several players one after another, then press Enter. The distances are painted on the grass.', 'Line: একজনের পর একজন কয়েকজন প্লেয়ারে ক্লিক করুন, তারপর Enter – মাঠে দূরত্ব লেখা হয়।',
    async c => { await c.fresh(); await c.tool('chain'); await c.boxes(); for (const id of c.P.line) await c.clickPlayer(id, 7); await c.keycap('Enter', true); await c.play(2.2); }),
  L('Distance: click two players. It shows how far apart they are, live, in metres.', 'Distance: দুজন প্লেয়ারে ক্লিক করুন – তাদের মাঝের দূরত্ব মিটারে লাইভ দেখায়।',
    async c => { await c.fresh(); await c.tool('link'); await c.boxes(); for (const id of c.P.dist) await c.clickPlayer(id, 7); await c.play(1.8); }),
  L('Zone: drag on the pitch, then type a name or a number for it. It stays on the grass when the camera moves, and more shapes are under the tools.', 'Zone: মাঠে টেনে আঁকুন, তারপর একটা নাম বা নম্বর লিখুন – ক্যামেরা নড়লেও জোন মাঠেই থাকে, আরো শেপ টুলের নিচে আছে।',
    async c => { await c.fresh(); await c.tool('zone'); await c.dragPitch(c.P.zone[0], c.P.zone[1]); await c.zoom('wide'); await c.dialogType('1'); await c.zoom('pic'); await c.play(2.0); await c.hl('#annBar .ashapes', 18); }),
  L('Arrow: drag from where to where, for a pass or a run. The gear button makes it curved, dashed or in the air.', 'Arrow: যেখান থেকে যেখানে টেনে আঁকুন – পাস বা রান। ⚙ দিয়ে বাঁকা, ড্যাশ বা হাওয়ায় করা যায়।',
    async c => { await c.fresh(); await c.tool('arrow'); await c.dragPitch(c.P.arrow[0], c.P.arrow[1]); await c.play(1.8); }),
  L('Offside: click any player of the defending team. The line follows their last defender.', 'Offside: ডিফেন্ড করা দলের যেকোনো প্লেয়ারে ক্লিক করুন – লাইনটা তাদের শেষ ডিফেন্ডারকে ফলো করে।',
    async c => { await c.fresh(); await c.tool('offside'); await c.boxes(); await c.clickPlayer(c.P.off); await c.play(2.0); }),
  L('Caption: click on the video and type a title. Text after a bar becomes a smaller second line.', 'Caption: ভিডিওতে ক্লিক করে টাইটেল লিখুন – “|” চিহ্নের পরের লেখা ছোট দ্বিতীয় লাইন হয়।',
    async c => { await c.fresh(); await c.tool('caption'); await c.zoom('wide'); await c.clickPic(0.5, 0.45); await c.dialogType('Build-up | Spain overload the middle'); await c.zoom('pic'); await c.play(1.8); }),
  L('Click a graphic to select it. Then click a colour to change it, or use the bar to change its start, its end, or delete it.', 'কোনো গ্রাফিক্সে ক্লিক করলে সিলেক্ট হয় – রং বদলাতে একটা রঙে ক্লিক করুন, বা বার থেকে শুরু-শেষ বদলান বা ডিলিট করুন।',
    async c => { await c.restore(['zone']); await c.zoom('wide'); await c.clickZone(); await c.hold(10); await c.clickSel('#annBar [data-acolor="#3ef0ff"]'); await c.hold(14); await c.hl('#annSel', 22); await c.esc(); }),
  L('Use several graphics together. They play with the video, and the export saves them into your clips.', 'কয়েকটা গ্রাফিক্স একসাথে ব্যবহার করুন – ভিডিওর সাথে চলে, আর এক্সপোর্ট করলে ক্লিপে সেভ হয়।',
    async c => { await c.zoom('pic'); await c.restore(['ring', 'chain', 'zone', 'arrow', 'caption']); await c.play(3.2); }),
  L('For a tactic board, press Board. Draw a run, press Plus Step, and press play to animate it.', 'ট্যাকটিক বোর্ডের জন্য Board চাপুন – একটা রান আঁকুন, “＋ Step” চাপুন, তারপর ▶ – অ্যানিমেশন হয়ে যাবে।',
    async c => { await c.fresh(); await c.zoom('full'); await c.ev(() => { BRD.raf = -1; }); await c.clickSel('#annBoard'); await c.boardIn(); await c.boardRun(); }, { say: 'For a tactic board, press Board. Draw a run, press plus step, and press play to animate it.' }),
  L('Back to video brings you back into the picture.', '“Back to video” আবার ভিডিওতে ফিরিয়ে আনে।',
    async c => { await c.boardBack(); }),
  L("That's how the graphics work. Enjoy your analysis.", 'এই হলো গ্রাফিক্স বানানোর নিয়ম। ভালো বিশ্লেষণ হোক!', async c => { c.crop('full'); await c.card('TACTIQ ANALYST 4.1', 'Enjoy your analysis', 'ভালো বিশ্লেষণ হোক!'); await c.hold(FPS); })
];

const mode = process.argv[2];
if (mode === '--lines') {
  const out = LINES.map((l, i) => ({ id: 'h' + String(i).padStart(2, '0'), en: l.say || l.en }));
  fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1)); console.log(out.length + ' lines');
  process.exit(0);
}
if (mode !== '--film') { console.error('usage: see the top of this file'); process.exit(2); }
const VOICE = path.resolve(process.argv[3]), OUT = path.resolve(process.argv[4]), CLIP = process.argv[5] || '/tmp/clips/c0.mp4', CAL = process.argv[6] || '/tmp/cal/c0_3.json';
const DUR = JSON.parse(fs.readFileSync(path.join(VOICE, 'durations.json'), 'utf8'));
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const BN_FONT = fs.readFileSync(path.join(REPO, 'tools', 'docs', 'tutorial-long', 'NotoSansBengali-600.woff2')).toString('base64');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 's'), { recursive: true });
  // a fresh profile every time (a run that was stopped would leave the app's "did not close properly" question)
  const h = await launch({ userData: path.join(OUT, 'profile'), args: ['--force-device-scale-factor=' + DPR] }); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  const film = { frames: [], lines: [] };
  try {
    await page.setViewportSize({ width: W, height: H });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(OUT, 'proj'), name: 'Spain v England' }))) throw new Error('no project');
    const calH = JSON.parse(fs.readFileSync(CAL, 'utf8')).H;
    await ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3;
    }, { H: calH });
    log('AI tracking …');
    await ev(() => aiRun({ start: 0.5, duration: 7.5, quality: 'fast', stride: 2, cpuOnly: false, closer: false, ball: 'off', wideOnly: false }));
    if (!(await h.waitFor(() => Dlg.isOpen() && /AI results/.test($('#dlgTitle').textContent), 1500000))) throw new Error('AI did not finish');
    await wait(500); await page.click('#dlgFoot .primary'); await wait(800);
    for (let i = 0; i < 4; i++) { if (!(await ev(() => Dlg.isOpen()))) break; await page.keyboard.press('Escape'); await wait(300); }
    await ev(() => { TR.settings.overlay = false; paintTracking(true); V3.quality = 'high'; });

    // the film's layer: caption band, cursor, click ring, key cap, highlight, cards
    await ev(({ font, H, BAND }) => {
      const st = document.createElement('style');
      st.textContent = `@font-face{font-family:'ScBn';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}
        html,body{height:${H - BAND}px!important} #board.full{bottom:${BAND}px!important}
        #scBand{position:fixed;left:0;right:0;top:${H - BAND}px;height:${BAND}px;z-index:2147483646;background:linear-gradient(#0b0f14,#06090d);border-top:2px solid #1f2a36;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
        #scBn{color:#fff;font:600 27px/1.35 'ScBn','TQ Barlow',sans-serif;text-align:center;padding:0 150px} #scEn{color:#8fa3b8;font:500 16px 'TQ Barlow','Segoe UI',sans-serif;letter-spacing:.3px}
        #scLogo{position:absolute;right:20px;top:50%;transform:translateY(-50%);font:400 13px 'TQ Michroma',sans-serif;color:#9fb0c2} #scLogo span{color:#3ea6ff}
        #scCard{position:fixed;left:0;top:0;width:1600px;height:${H - BAND}px;z-index:2147483641;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 30% 20%,#13263b,#05080d 65%);color:#fff;text-align:center}
        #scCard .k{font:700 18px 'TQ Barlow Condensed',sans-serif;letter-spacing:4px;color:#3ef0ff} #scCard .t{font:700 64px 'TQ Barlow Condensed',sans-serif} #scCard .b{font:600 30px 'ScBn',sans-serif;color:#d7e2ee} #scCard .l{width:220px;height:4px;background:linear-gradient(90deg,#3ef0ff,#ffd23b,#ff5a5f)}
        #scCur{position:fixed;left:0;top:0;z-index:2147483645;pointer-events:none;width:22px;height:28px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.7))}
        #scRing{position:fixed;z-index:2147483644;pointer-events:none;border:3px solid #ffd23b;border-radius:50%;display:none}
        #scKey{position:fixed;z-index:2147483644;pointer-events:none;display:none;padding:8px 18px;border-radius:10px;background:rgba(10,14,20,.92);border:2px solid #3ef0ff;color:#fff;font:700 24px 'TQ Barlow',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.5)}
        #scHl{position:fixed;z-index:2147483643;pointer-events:none;display:none;border:3px solid #ffd23b;border-radius:10px;box-shadow:0 0 0 9999px rgba(0,0,0,.35)}`;
      document.head.appendChild(st);
      const b = document.createElement('div'); b.id = 'scBand'; b.innerHTML = '<div id="scBn"></div><div id="scEn"></div><div id="scLogo">TACTIQ <span>ANALYST</span> 4.1</div>'; document.body.appendChild(b);
      const c = document.createElement('div'); c.id = 'scCard'; document.body.appendChild(c);
      const cur = document.createElement('div'); cur.id = 'scCur'; cur.innerHTML = '<svg viewBox="0 0 22 28" width="22" height="28"><path d="M2 2 L2 22 L7.5 17 L11 25.5 L14.5 24 L11 15.8 L18.5 15.8 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>'; document.body.appendChild(cur);
      ['scRing', 'scKey', 'scHl'].forEach(id => { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); });
    }, { font: BN_FONT, H, BAND });
    await wait(500);

    // ---- frames
    let sn = 0, crop = 'full', cropBox = null, last = null;
    const boxes = await ev(() => { const v = video.getBoundingClientRect(), vw = video.videoWidth || 16, vh = video.videoHeight || 9, s = Math.min(v.width / vw, v.height / vh), w = vw * s, hh = vh * s; return { x: v.left + (v.width - w) / 2, y: v.top + (v.height - hh) / 2, w, h: hh }; });
    const PIC = [boxes.x, boxes.y, boxes.w, boxes.h], FULL = [0, 0, 1600, 900];
    const WIDE = (() => { const w = Math.min(1600, PIC[2] * 1.3), hh = w * 9 / 16; return [Math.max(0, PIC[0] - 6), Math.max(0, PIC[1] + PIC[3] / 2 - hh / 2 - 20), w, hh]; })();
    const CROPS = { full: FULL, pic: PIC, wide: WIDE };
    cropBox = FULL;
    log('picture', PIC.map(Math.round).join(','));
    const shot = async () => { const f = path.join(OUT, 's', String(sn++).padStart(5, '0') + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 92 }); last = f; return f; };
    const push = (n = 1) => { for (let i = 0; i < n; i++) film.frames.push({ f: last, c: cropBox.slice() }); };
    const snap = async () => { await shot(); push(); };
    let cx = 800, cy = 450;
    const ctx = {
      P: null, ev,
      crop(name) { crop = name; cropBox = CROPS[name].slice(); },
      async zoom(name, n = 12) { const A = cropBox.slice(), B = CROPS[name]; crop = name; if (!last) await shot(); for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); cropBox = A.map((v, j) => v + (B[j] - v) * e); push(); } cropBox = B.slice(); },
      async hold(n) { if (!last) await shot(); else await shot(); push(n); },
      async move(x, y, n) {
        const x0 = cx, y0 = cy, d = Math.hypot(x - x0, y - y0); n = n || Math.round(Math.min(18, Math.max(7, d / 45)));
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); cx = x0 + (x - x0) * e; cy = y0 + (y - y0) * e; await ev(([x, y]) => { const c = $('#scCur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [cx, cy]); await page.mouse.move(cx, cy); await snap(); }
      },
      async ring(x, y) { for (let i = 0; i < 7; i++) { await ev(([x, y, k]) => { const r = $('#scRing'), s = 10 + k * 26; Object.assign(r.style, { display: 'block', left: (x - s) + 'px', top: (y - s) + 'px', width: 2 * s + 'px', height: 2 * s + 'px', opacity: String(1 - k) }); }, [x, y, i / 6]); await snap(); } await ev(() => { $('#scRing').style.display = 'none'; }); },
      async clickAt(x, y) { await ctx.move(x, y); await page.mouse.down(); await page.mouse.up(); await wait(150); await ctx.ring(x, y); },
      async clickSel(sel) { const r = await ev(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView && e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); if (!r) { log('  no ' + sel); return; } await ctx.clickAt(r[0], r[1]); },
      async tool(name) { await ctx.clickSel(`#annBar [data-ann="${name}"]`); await wait(200); },
      async boxes() { await h.waitFor(() => pickBoxes().length > 10, 60000); await wait(300); await ctx.hold(6); },
      // a player's box on the screen (from his track at T0)
      async clickPlayer(id, after = 10) {
        const p = await ev(([id, t]) => { const tk = TR.tracks.find(k => k.id === id), r = annView.getBoundingClientRect(); const b = pickBoxes().find(b => pickTrackOf(b, t) === tk); if (b) return [r.left + (b.x + b.w / 2) * r.width, r.top + (b.y + b.h * 0.55) * r.height]; const q = annPos(tk, t); return q ? [r.left + q.x * r.width, r.top + (q.y - 0.03) * r.height] : null; }, [id, T0]);
        if (!p) { log('  player not found ' + id); return; }
        await ctx.clickAt(p[0], p[1]); await wait(250); await ctx.hold(after);
      },
      async clickPic(x, y) { const r = await ev(([x, y]) => { const b = annView.getBoundingClientRect(); return [b.left + x * b.width, b.top + y * b.height]; }, [x, y]); await ctx.clickAt(r[0], r[1]); await wait(300); },
      async dragPitch(A, B) {
        const sc = q => ev(([X, Y, t]) => { const G = annGround(t, annView.width, annView.height), s = g2s(G, X, Y), r = annView.getBoundingClientRect(); return [r.left + s[0] * r.width / annView.width, r.top + s[1] * r.height / annView.height]; }, [q[0], q[1], T0]);
        const a = await sc(A), b = await sc(B);
        await ctx.move(a[0], a[1]); await page.mouse.down(); await snap();
        const n = 16; for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); cx = a[0] + (b[0] - a[0]) * e; cy = a[1] + (b[1] - a[1]) * e; await ev(([x, y]) => { const c = $('#scCur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [cx, cy]); await page.mouse.move(cx, cy); await snap(); }
        await page.mouse.up(); await wait(300); await ctx.hold(8);
      },
      async dialogType(text) {
        if (!(await h.waitFor(() => Dlg.isOpen(), 5000))) { log('  no dialog'); return; }
        await ctx.hold(6);
        await ev(() => { const i = $('#dlg input, #dlg textarea'); if (i) { i.focus(); i.select(); } });
        for (const ch of text) { await page.keyboard.type(ch); await snap(); }
        await ctx.hold(6); await ctx.keycap('Enter', true); await wait(300);
      },
      async keycap(k, press) {
        const r = await ev(() => { const b = annView.getBoundingClientRect(); return [b.left + b.width - 150, b.top + b.height - 70]; });
        await ev(([k, x, y]) => { const d = $('#scKey'); d.textContent = k; Object.assign(d.style, { display: 'block', left: x + 'px', top: y + 'px' }); }, [k, r[0], r[1]]);
        await ctx.hold(6); if (press) await page.keyboard.press(k); await wait(250); await ctx.hold(8);
        await ev(() => { $('#scKey').style.display = 'none'; });
      },
      async hl(sel, n) { const ok = await ev(s => { const e = document.querySelector(s); if (!e) return false; const b = e.getBoundingClientRect(), d = $('#scHl'); Object.assign(d.style, { display: 'block', left: (b.left - 5) + 'px', top: (b.top - 5) + 'px', width: (b.width + 10) + 'px', height: (b.height + 10) + 'px' }); return true; }, sel); if (ok) { await ctx.hold(n); await ev(() => { $('#scHl').style.display = 'none'; }); } },
      async esc() { await page.keyboard.press('Escape'); await wait(200); await ctx.hold(4); },
      // the video plays (frame by frame, the graphics with their animation as in a saved video)
      async play(sec) {
        await ev(() => { annSetTool(null); Ann.exporting = { film: true }; $('#annBar').classList.add('dim'); $('#annInfo').classList.add('dim'); });
        const n = Math.round(sec * FPS);
        for (let i = 0; i <= n; i++) { await ev(async t => { video.currentTime = t; await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); setTimeout(r, 4000); }); paintAnnotations(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, T0 + i / FPS); await snap(); }
        await ev(() => { Ann.exporting = null; $('#annBar').classList.remove('dim'); $('#annInfo').classList.remove('dim'); });
      },
      // a new graphic: back to the moment, the last one kept for later (shown together at the end), palette open
      saved: {},
      async fresh() {
        await ev(t => { (TR.anns || []).forEach(a => { window.__keep = window.__keep || {}; window.__keep[a.type] = a; }); TR.anns = []; annSelect && annSelect(null); video.currentTime = t; annChanged(); }, T0);
        await h.waitFor(() => Math.abs(video.currentTime - 3) < 0.01 && !video.seeking, 5000); await wait(300);
      },
      async restore(types) { await ev(([types, t]) => { (TR.anns || []).forEach(a => { window.__keep = window.__keep || {}; window.__keep[a.type] = a; }); TR.anns = types.map(k => window.__keep && window.__keep[k]).filter(Boolean); video.currentTime = t; annChanged(); }, [types, T0]); await wait(500); await ctx.hold(4); },
      async clickZone() { const r = await ev(() => { const a = (TR.anns || []).find(a => a.type === 'zone'); if (!a) return null; const Z = annZoneOutline(a), C = annPolyCentre(Z.P), G = annGround(video.currentTime, annView.width, annView.height), s = g2s(G, C[0], C[1]), b = annView.getBoundingClientRect(); return [b.left + s[0] * b.width / annView.width, b.top + s[1] * b.height / annView.height + 12]; }); if (r) await ctx.clickAt(r[0], r[1]); },
      async card(k, t, b) { await ev(([k, t, b]) => { const c = $('#scCard'); c.innerHTML = `<div class="k">${k}</div><div class="t">${t}</div><div class="l"></div><div class="b">${b}</div>`; c.style.display = 'flex'; }, [k, t, b]); },
      async cardOff() { await ev(() => { $('#scCard').style.display = 'none'; }); },
      // the board: its loop stopped, one 1/25 s step a frame
      async brd(n) { for (let i = 0; i < n; i++) { const on = await ev(dt => { if (!BRD.on) return false; brdTick(dt); if (!BRD.on) return false; brdRender(); brdHud(); return true; }, 1 / FPS); await snap(); if (!on) return; } },
      async boardIn() {
        if (!(await h.waitFor(() => BRD.on && BRD.morph, 90000))) throw new Error('the board did not open');
        await ev(() => { if (BRD.raf > 0) cancelAnimationFrame(BRD.raf); BRD.raf = -1; BRD.morph.t = 0; V3.gl.setPixelRatio(1); V3.gl.setSize(BRD.sw, BRD.sh, false); v3ComposerSize(); });
        await ctx.brd(Math.round(FPS * 2.4)); await ctx.brd(8);
      },
      async boardRun() {
        await ctx.clickSel('[data-btool="run"]'); await ctx.brd(4);
        const pl = await ev(() => { const P = BRD.lastPos, ids = BRD.b.people.filter(p => p.team === 'Home' && P[p.id]).map(p => p.id).sort((a, b) => P[a][0] - P[b][0]); const id = ids[Math.floor(ids.length / 2)]; return { id, q: P[id] }; });
        const scr = q => ev(([X, Y]) => { const s = brdToScreen(X, Y), cv = $('#brdHud'), r = cv.getBoundingClientRect(); return [r.left + s[0] / (cv.width / r.width), r.top + s[1] / (cv.height / r.height)]; }, q);
        const a = await scr(pl.q), b = await scr([pl.q[0] + 14, pl.q[1] - 8]);
        // drag with the board drawn every frame
        await ctx.move(a[0], a[1]); await page.mouse.down(); await ctx.brd(1);
        for (let i = 1; i <= 16; i++) { const k = i / 16, e = k * k * (3 - 2 * k); cx = a[0] + (b[0] - a[0]) * e; cy = a[1] + (b[1] - a[1]) * e; await ev(([x, y]) => { const c = $('#scCur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [cx, cy]); await page.mouse.move(cx, cy); await ctx.brd(1); }
        await page.mouse.up(); await ctx.brd(8);
        await ctx.clickSel('#brdAddStep'); await ctx.brd(8);
        await ctx.clickSel('#brdRestart'); await ev(() => { BRD.step = 0; BRD.tau = 0; BRD.playing = true; });
        const tot = await ev(() => brdTotal()); await ctx.brd(Math.round(FPS * (tot + 0.5)));
      },
      async boardBack() { await ctx.clickSel('#brdBack'); await ev(() => { BRD.morph && (BRD.morph.t = 0); }); await ctx.brd(Math.round(FPS * 2)); await ev(() => { if (BRD.on) brdFinish(); paintAnnotations(); }); await ctx.hold(10); }
    };
    // who gets which graphic: players near the middle of the picture at T0
    ctx.P = await ev(t => {
      const ps = TR.tracks.filter(k => k.kind === 'player').map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, team: k.team, x: p.x, y: p.y, m: p.m } : null; }).filter(p => p && p.y > 0.3 && p.y < 0.85 && p.x > 0.2 && p.x < 0.85).sort((a, b) => a.x - b.x);
      const home = ps.filter(p => p.team === 'Home'), away = ps.filter(p => p.team === 'Away'), q = (a, i) => a[Math.min(a.length - 1, i)] || ps[i];
      const mid = q(home, Math.floor(home.length / 2)) || ps[3];
      const G = annGround(t, annView.width, annView.height), offs = ['Home', 'Away'].map(team => { const p = ps.find(p => p.team === team); if (!p) return null; const o = annOffside({ type: 'offside', team, tracks: [p.id] }, t); const sx = o && g2s(G, o.x, 34); return sx ? { id: p.id, x: sx[0] / annView.width } : null; }).filter(o => o && o.x > 0.25 && o.x < 0.95).sort((a, b) => b.x - a.x);
      return { ring: mid.id, spot: q(home, 1).id, tag: q(home, Math.max(0, home.length - 2)).id, line: away.slice(0, 4).map(p => p.id), dist: [q(home, 0).id, q(home, 2).id], off: (offs[0] || { id: q(away, 0).id }).id,
        zone: [[Math.round(mid.m[0]) + 3, Math.round(mid.m[1]) - 9], [Math.round(mid.m[0]) + 16, Math.round(mid.m[1]) + 4]], arrow: [[q(home, 0).m[0], q(home, 0).m[1]], [q(home, 0).m[0] + 15, q(home, 0).m[1] - 8]], n: ps.length };
    }, T0);
    log('players', JSON.stringify(ctx.P));
    await ev(t => { video.currentTime = t; }, T0); await wait(800);
    await ev(() => { const c = $('#scCur'); c.style.left = '800px'; c.style.top = '450px'; });

    // ---- the lines
    for (let i = 0; i < LINES.length; i++) {
      const l = LINES[i], id = 'h' + String(i).padStart(2, '0'), d = DUR[id]; if (d == null) throw new Error('no voice for ' + id);
      await ev(([bn, en]) => { $('#scBn').textContent = bn; $('#scEn').textContent = en; }, [l.bn, l.en]);
      const f0 = film.frames.length; film.lines.push({ id, f: f0, d, en: l.en, bn: l.bn });
      log('line', id, l.en.slice(0, 50));
      try { await l.act(ctx); } catch (e) { log('  ! ' + id + ': ' + String(e.message || e).split('\n')[0]); }
      const need = Math.ceil((d + 0.45) * FPS) - (film.frames.length - f0); if (need > 0) await ctx.hold(need);
      if (l.cardOff) await ctx.cardOff();
    }
    fs.writeFileSync(path.join(OUT, 'film.json'), JSON.stringify(Object.assign(film, { dpr: DPR, w: W, h: H, band: BAND, fps: FPS })));
    log('frames', film.frames.length, (film.frames.length / FPS).toFixed(1) + ' s', 'shots', sn, 'errors', h.errors.length ? h.errors.join(' | ') : 0);
  } catch (e) { console.error('FAILED', e.stack || e.message); process.exitCode = 1; }
  await h.close();
})();
