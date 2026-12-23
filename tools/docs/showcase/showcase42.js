// "What's new in 4.2" – the analysis graphics on a real clip: the AI tracks everyone (and the ball), then each scene is
// filmed frame by frame (25 a second): the video's own frame at that moment with the graphics drawn by the app over it,
// so they follow the moving players exactly. Bengali / English captions in a band under the picture. No voice.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/showcase/showcase42.js <out dir> <clip.mp4> <calibration.json>
//   then:  ffmpeg -framerate 25 -i <out dir>/f/%05d.jpg -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p showcase.mp4
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const OUT = path.resolve(process.argv[2] || '/tmp/showcase42'), CLIP = process.argv[3] || '/tmp/clips/c0.mp4', CAL = process.argv[4] || '/tmp/cal/c0_3.json';
const W = 1600, PH = 900, BAND = 100, FPS = 25;
// a re-shoot of some scenes only: SC_ONLY=space,count (title, palette and end card left out); SC_PREV=<frame.jpg> the
// picture the first of them fades in from
const ONLY = process.env.SC_ONLY ? process.env.SC_ONLY.split(',') : null, PREV = process.env.SC_PREV || null;
const BN_FONT = fs.readFileSync(path.join(REPO, 'tools', 'docs', 'tutorial-long', 'NotoSansBengali-600.woff2')).toString('base64');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
  const h = await launch({ userData: path.join(OUT, 'profile') }); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: W, height: 1000 });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(OUT, 'proj'), name: 'Spain v England' }))) throw new Error('no project');
    const calH = JSON.parse(fs.readFileSync(CAL, 'utf8')).H;
    await ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3;
    }, { H: calH });
    // ---- the AI tracks everyone and the ball for 9 s (the camera's movement comes with it)
    log('AI tracking …');
    await ev(() => aiRun({ start: 0.4, duration: 9.2, quality: 'fast', stride: 2, cpuOnly: false, closer: false, ball: 'normal', wideOnly: false }));
    if (!(await h.waitFor(() => Dlg.isOpen() && /AI results/.test($('#dlgTitle').textContent), 2400000))) throw new Error('AI did not finish');
    await wait(500);
    await ev(() => { const b = $('#aiBall'); if (b && !b.disabled) b.checked = true; });
    await page.click('#dlgFoot .primary'); await wait(800);
    for (let i = 0; i < 4; i++) { if (!(await ev(() => Dlg.isOpen()))) break; await page.keyboard.press('Escape'); await wait(300); }
    await ev(() => { TR.settings.overlay = false; paintTracking(true); });
    // the teams by their shirts: the side in red is Spain (its colour red), the other England
    await ev(async () => {
      video.currentTime = 3; await new Promise(r => setTimeout(r, 800));
      const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, 0, 0, 480, 270);
      const red = tm => { let s = 0, n = 0; TR.tracks.filter(tk => tk.kind === 'player' && tk.team === tm).forEach(tk => { const p = annPos(tk, 3); if (!p) return; const d = x.getImageData(Math.round(p.x * 480) - 1, Math.round(p.y * 270) - 7, 3, 4).data; for (let i = 0; i < d.length; i += 4) { s += d[i] - (d[i + 1] + d[i + 2]) / 2; n++; } }); return n ? s / n : 0; };
      const spainHome = red('Home') >= red('Away'), g = config.general;
      g.homeName = spainHome ? 'Spain' : 'England'; g.awayName = spainHome ? 'England' : 'Spain';
      g.homeColor = spainHome ? '#ff4d5a' : '#3ea6ff'; g.awayColor = spainHome ? '#3ea6ff' : '#ff4d5a';
    });
    log('tracks', JSON.stringify(await ev(() => ({ players: TR.tracks.filter(k => k.kind === 'player').length, ball: (TR.tracks.find(k => k.kind === 'ball') || { points: [] }).points.length }))));

    // ---- the palette, photographed for the first scene (the analysis group and the zone shapes lit up)
    await ev(() => { annOpen(); annSetTool(null); });
    await wait(700);
    const box = await ev(() => { const v = annView.getBoundingClientRect(), r = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; };
      const tools = $$('#annBar .atools')[1], subs = $$('#annBar .asub');
      return { crop: [0, Math.max(0, v.top - 6), v.right + 4, v.bottom + 6], ana: [r(subs[1]), r(tools)], shp: [r(subs[0]), r($('#annBar .ashapes'))] }; });
    const pal = (await page.screenshot({ type: 'png' })).toString('base64');
    await ev(() => annClose());

    // ---- the frame maker in the page: the video at t, the graphics, the caption band, title cards, cross-fades
    await ev(({ font, W, PH, BAND, pal, box }) => {
      const st = document.createElement('style'); st.textContent = `@font-face{font-family:'ScBn';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}`; document.head.appendChild(st);
      const mk = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; };
      window.SC = { c: mk(W, PH + BAND), pic: mk(1920, 1080), prev: mk(W, PH + BAND), pal: new Image(), box };
      SC.pal.src = 'data:image/png;base64,' + pal;
      SC.band = (x, tag, bn, en) => {
        const y = PH, g = x.createLinearGradient(0, y, 0, y + BAND); g.addColorStop(0, '#0b0f14'); g.addColorStop(1, '#06090d');
        x.fillStyle = g; x.fillRect(0, y, W, BAND); x.fillStyle = '#1f2a36'; x.fillRect(0, y, W, 2);
        x.textBaseline = 'middle'; x.textAlign = 'left';
        x.font = "700 16px 'TQ Barlow Condensed', sans-serif"; x.fillStyle = '#3ef0ff'; if ('letterSpacing' in x) x.letterSpacing = '1.5px'; x.fillText(tag || '', 24, y + BAND / 2);
        if ('letterSpacing' in x) x.letterSpacing = '0px';
        x.font = "600 29px 'ScBn', 'TQ Barlow', sans-serif"; x.fillStyle = '#ffffff'; x.fillText(bn || '', 190, y + 38);
        x.font = "500 17px 'TQ Barlow', 'Segoe UI', sans-serif"; x.fillStyle = '#8fa3b8'; x.fillText(en || '', 190, y + 72);
        x.textAlign = 'right'; x.font = "400 13px 'TQ Michroma', sans-serif"; x.fillStyle = '#9fb0c2'; x.fillText('TACTIQ ANALYST 4.2', W - 22, y + BAND / 2);
      };
      SC.card = (x, k, t, b, al) => {
        x.save(); x.globalAlpha = al;
        const g = x.createRadialGradient(W * 0.3, PH * 0.2, 10, W * 0.5, PH * 0.5, W * 0.8); g.addColorStop(0, 'rgba(19,38,59,0.97)'); g.addColorStop(1, 'rgba(5,8,13,0.97)');
        x.fillStyle = g; x.fillRect(0, 0, W, PH);
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = "700 20px 'TQ Barlow Condensed', sans-serif"; x.fillStyle = '#3ef0ff'; if ('letterSpacing' in x) x.letterSpacing = '5px'; x.fillText(k, W / 2, PH * 0.36);
        if ('letterSpacing' in x) x.letterSpacing = '1px'; x.font = "700 78px 'TQ Barlow Condensed', sans-serif"; x.fillStyle = '#ffffff'; x.fillText(t, W / 2, PH * 0.46);
        const lg = x.createLinearGradient(W / 2 - 130, 0, W / 2 + 130, 0); lg.addColorStop(0, '#3ef0ff'); lg.addColorStop(0.5, '#ffd23b'); lg.addColorStop(1, '#ff5a5f'); x.fillStyle = lg; x.fillRect(W / 2 - 130, PH * 0.53, 260, 4);
        if ('letterSpacing' in x) x.letterSpacing = '0px'; x.font = "600 32px 'ScBn', sans-serif"; x.fillStyle = '#d7e2ee'; x.fillText(b, W / 2, PH * 0.61);
        x.restore();
      };
      SC.seek = t => new Promise(r => { if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return r(); const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 5000); });
      // one frame: o = { t, tag, bn, en, card: [k, t, b, alpha], palette: k (0–1 glow phase), fade: 0–1 (cross-fade from the last scene) }
      SC.frame = async o => {
        const x = SC.c.getContext('2d'), p = SC.pic.getContext('2d');
        if (o.palette != null) {
          const [x0, y0, x1, y1] = SC.box.crop, sw = x1 - x0, sh = y1 - y0, s = Math.min(W / sw, PH / sh), dw = sw * s, dh = sh * s, ox = (W - dw) / 2, oy = (PH - dh) / 2;
          x.fillStyle = '#05080d'; x.fillRect(0, 0, W, PH); x.drawImage(SC.pal, x0, y0, sw, sh, ox, oy, dw, dh);
          const ring = (q, col) => { const [a, b, c, d] = q; x.save(); x.strokeStyle = col; x.lineWidth = 4; x.shadowColor = col; x.shadowBlur = 18 + 10 * Math.sin(o.palette * 6.28); roundRect(x, ox + (a - x0) * s - 6, oy + (b - y0) * s - 6, (c - a) * s + 12, (d - b) * s + 12, 12); x.stroke(); x.restore(); };
          const U = (A, B) => [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
          if (o.lit !== 'shapes') ring(U(...SC.box.ana), '#ffd23b');
          if (o.lit !== 'analysis') ring(U(...SC.box.shp), '#3ef0ff');
        } else {
          await SC.seek(o.t);
          p.drawImage(video, 0, 0, 1920, 1080);
          drawAnnotations(p, 1920, 1080, o.t, { frame: video });
          x.drawImage(SC.pic, 0, 0, W, PH);
        }
        if (o.card) SC.card(x, ...o.card);
        SC.band(x, o.tag, o.bn, o.en);
        if (o.fade != null && o.fade < 1) { x.save(); x.globalAlpha = 1 - o.fade; x.drawImage(SC.prev, 0, 0); x.restore(); }
        return SC.c.toDataURL('image/jpeg', 0.9);
      };
      SC.keep = () => SC.prev.getContext('2d').drawImage(SC.c, 0, 0);
    }, { font: BN_FONT, W, PH, BAND, pal, box });
    await ev(async () => { await document.fonts.load("600 29px 'ScBn'"); await document.fonts.load("700 20px 'TQ Barlow Condensed'"); await document.fonts.load("400 13px 'TQ Michroma'"); await document.fonts.load("700 20px 'TQ Barlow'"); });
    await wait(500);

    let fn = 0;
    const put = url => fs.writeFileSync(path.join(OUT, 'f', String(fn++).padStart(5, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
    const frame = async o => { const url = await ev(o => SC.frame(o), o); put(url); };
    const keep = () => ev(() => SC.keep());
    // a scene: the annotations set up by setup() (in the page, t0 = start), filmed from start for dur seconds
    const scene = async (name, start, dur, cap, setup, arg) => {
      if (ONLY && !ONLY.includes(name)) return;
      log('scene', name);
      const ok = await ev(([src, arg, start, dur]) => { Ann.exporting = { film: true }; const f = new Function('arg', 'start', 'dur', src); const r = f(arg, start, dur); annChanged(); return r !== false; }, [setup, arg, start, dur]);
      if (!ok) { log('  skipped'); return; }
      const n = Math.round(dur * FPS);
      for (let k = 0; k < n; k++) await frame(Object.assign({ t: start + k / FPS, fade: k < 6 ? (k + 1) / 7 : null }, cap));
      await keep();
    };

    // the players at a moment: nearest to a pitch spot, the GK of the right-hand goal marked
    await ev(() => {
      window.scNear = (m, t, f = () => true) => { let best = null, bd = 1e9; TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away') || !f(tk)) return; const p = annPos(tk, t); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - m[0], p.m[1] - m[1]); if (d < bd) { bd = d; best = tk; } }); return best; };
      const gk = scNear([97, 35], 3); if (gk && annPos(gk, 3).m[0] > 90) gk.label = 'GK';
      window.scA = (o, i, t0, t1) => Object.assign({ id: 'sc' + i, t0, t1, color: '#ffd23b', text: '' }, o);
      // the team attacking the right-hand goal (the one in the picture)
      window.scAtt = t => ['Home', 'Away'].find(tm => anGoal(tm, t).x > 52.5) || 'Home';
    });

    if (PREV) await ev(src => new Promise(r => { const im = new Image(); im.onload = () => { SC.prev.getContext('2d').drawImage(im, 0, 0); r(); }; im.onerror = r; im.src = src; }), 'data:image/jpeg;base64,' + fs.readFileSync(PREV).toString('base64'));
    // ---- 0: title
    log('title');
    if (!ONLY) for (let k = 0; k < Math.round(2.6 * FPS); k++) await frame({ t: 3.0, card: ['VERSION 4.2', "What's new: analysis graphics", 'ভিশন · স্ক্যানিং · পাস অপশন · প্রেসার · কভার শ্যাডো · স্পেস · শট · ফ্রি কিক', Math.min(1, 0.4 + k / 10)], tag: '', bn: '', en: '' });
    await ev(() => { TR.anns = []; annChanged(); });
    await keep();
    // ---- 1: the palette
    if (!ONLY) for (let k = 0; k < Math.round(3.2 * FPS); k++) await frame({ palette: k / FPS, lit: 'analysis', fade: k < 6 ? (k + 1) / 7 : null, tag: 'PALETTE', bn: '✨ প্যালেটে নতুন গ্রুপ: 📊 Analysis – ১০টা নতুন টুল', en: 'A new 📊 Analysis group in the ✨ palette – ten new tools' });
    await keep();
    if (!ONLY) for (let k = 0; k < Math.round(2.4 * FPS); k++) await frame({ palette: k / FPS, lit: 'shapes', fade: k < 6 ? (k + 1) / 7 : null, tag: 'ZONE SHAPES', bn: 'জোনের আকার এখন আলাদা সারিতে: ▭ ▢ ○ △ ◇ ⬡ ⬠ ✎', en: 'Zone shapes in their own row: rectangle, rounded, circle, triangle, rhombus, hexagon, polygon, free' });
    await keep();

    // ---- the graphics
    const S0 = 2.6;
    await scene('vision', S0, 4.2, { tag: 'VISION', bn: '👁 Vision: কাঁচের কোন, পাশের দৃষ্টি, দূরত্বের আর্ক – আর পেছনে ব্লাইন্ড সাইড', en: 'Vision: a glass cone, side vision, distance arcs – and the blind side behind him' }, `
      const a = scNear([67.5, 37.8], start), b = scNear([53.9, 39.6], start, tk => tk.team === a.team && tk !== a) || scNear([53.9, 39.6], start, tk => tk !== a);
      TR.anns = [scA({ type: 'vision', tracks: [a.id, b.id], color: '#3ef0ff', opt: { blind: true } }, 1, start + 0.15, start + 30)];`);
    await scene('scan', S0, 5.0, { tag: 'SCAN', bn: '👀 Scan: কাঁধের ওপর দিয়ে চারপাশ দেখা – প্রতিটা চেক গোনা হয়', en: 'Scanning: his checks over both shoulders, swept round him and counted' }, `
      const a = scNear([69.6, 53], start);
      TR.anns = [scA({ type: 'scan', tracks: [a.id], pt: { m: [56, 40] }, color: '#3ef0ff', opt: { n: 2 } }, 1, start + 0.15, start + 5.2)];`);
    await scene('passes', S0, 4.2, { tag: 'PASS OPTIONS', bn: '🔀 Passes: সবুজ খোলা, হলুদ ঝুঁকির, লাল কাটা – সেরা পাসটা জ্বলে ওঠে', en: 'Pass options: green open, amber tight, red cut out – the best one pulses' }, `
      const a = scNear([60.2, 43.6], start);
      TR.anns = [scA({ type: 'passes', tracks: [a.id] }, 1, start + 0.15, start + 30)];`);
    await scene('pressure', S0, 3.8, { tag: 'PRESSURE', bn: '🔥 Pressure: ১০ মিটারের মধ্যে প্রতিপক্ষ – যত কাছে, তত লাল আর মোটা', en: 'Pressure: the opponents within 10 m – the closer, the redder and wider' }, `
      const all = TR.tracks.filter(tk => tk.kind === 'player' && (tk.team === 'Home' || tk.team === 'Away') && annPos(tk, start) && annPos(tk, start).m);
      const n = tk => all.filter(o => o.team !== tk.team && Math.hypot(annPos(o, start).m[0] - annPos(tk, start).m[0], annPos(o, start).m[1] - annPos(tk, start).m[1]) < 10).length;
      const a = all.slice().sort((p, q) => n(q) - n(p))[0];
      TR.anns = [scA({ type: 'pressure', tracks: [a.id] }, 1, start + 0.15, start + 30)];`);
    await scene('cover', S0, 4.0, { tag: 'COVER SHADOW', bn: '🌓 Cover shadow: প্রেসারের পেছনের ছায়া – কে কাটা পড়ল', en: 'Cover shadow: the area the presser hides from the ball – and who it cuts off' }, `
      const p = scNear([61.4, 30], start), b = scNear(annPos(p, start).m, start, tk => tk.team !== p.team);
      TR.anns = [scA({ type: 'cover', tracks: [p.id, b.id], color: '#ff4fd8' }, 1, start + 0.15, start + 30)];`);
    await scene('space', S0, 4.4, { tag: 'SPACE CONTROL', bn: '🧩 Space: প্রত্যেক খেলোয়াড়ের জায়গা – দুই দলের সীমারেখা সাদা, ওপরে কার কত %', en: 'Space control: every player’s cell, the front line in white, each team’s share' }, `
      TR.anns = [scA({ type: 'space', tracks: [] }, 1, start + 0.15, start + 30)];`);
    await scene('shot', S0, 3.8, { tag: 'SHOT ANGLE', bn: '🥅 Shot: পোস্ট পর্যন্ত কোণ, দূরত্ব – গোলের কতটা খোলা (সবুজ) আর কতটা আটকানো (লাল)', en: 'Shot angle: the angle, the distance – how much of the goal is open (green) or blocked (red)' }, `
      const att = scAtt(start);
      const all = TR.tracks.filter(tk => tk.kind === 'player' && tk.team === att && tk.label !== 'GK' && annPos(tk, start) && annPos(tk, start).m);
      const a = all.sort((p, q) => annPos(q, start).m[0] - annPos(p, start).m[0])[0];
      if (!a) return false;
      TR.anns = [scA({ type: 'shot', tracks: [a.id] }, 1, start + 0.15, start + 30)];`);
    await scene('freekick', 3.0, 4.0, { tag: 'FREE KICK', bn: '🧱 Free kick: ৯.১৫ মিটারের বৃত্ত, দেয়াল, কোণ আর গোলের দূরত্ব', en: 'Free kick: the 9.15 m circle, the wall, the angle and the distance to goal' }, `
      TR.anns = [scA({ type: 'freekick', tracks: [], pt: { m: [84, 40] }, color: '#2f7bff' }, 1, start + 0.15, start + 30)];`);
    await scene('grid', S0, 4.0, { tag: 'PITCH GRID', bn: '▦ Grid: থার্ড, পাঁচটা লেন আর হাফ-স্পেস – নাম মাঠের ওপর লেখা', en: 'Pitch grid: thirds, five lanes and the half-spaces – named on the grass' }, `
      TR.anns = [scA({ type: 'pitch', tracks: [], team: scAtt(start) }, 1, start + 0.15, start + 30)];`);
    await scene('zones18', S0, 3.0, { tag: '18 ZONES', bn: '▦ ১৮টা জোন – জোন ১৪ আলোকিত', en: 'The 18 zones – zone 14 lit up' }, `
      TR.anns = [scA({ type: 'pitch', tracks: [], team: scAtt(start), color: '#3ef0ff', opt: { grid: 'zones18', hi: 'zone14' } }, 1, start + 0.15, start + 30)];`);
    await scene('timer', S0, 6.2, { tag: 'TIMER', bn: '⏱ Timer: কাউন্টার-প্রেসের ৫ সেকেন্ড – সময় পার হলে লাল', en: 'Timer: the 5-second counter-press – red once it is over' }, `
      const all = TR.tracks.filter(tk => tk.kind === 'player' && (tk.team === 'Home' || tk.team === 'Away') && annPos(tk, start) && annPos(tk, start).m);
      const n = tk => all.filter(o => o.team !== tk.team && Math.hypot(annPos(o, start).m[0] - annPos(tk, start).m[0], annPos(o, start).m[1] - annPos(tk, start).m[1]) < 10).length;
      const a = all.slice().sort((p, q) => n(q) - n(p))[0];
      TR.anns = [scA({ type: 'timer', tracks: [], pos: [0.86, 0.15], text: 'Counter-press' }, 1, start + 0.15, start + 30), scA({ type: 'pressure', tracks: [a.id], opt: { circle: false } }, 2, start + 0.3, start + 30)];`);
    // the ball's trail: the 3 s in which the ball travels furthest (if the AI found it)
    // the longest stretch in which the ball is found all the time and never jumps (a wrong find would break the trail)
    const bw = await ev(() => {
      const b = TR.tracks.find(tk => tk.kind === 'ball' && tk.points.length > 10); if (!b) return null;
      let best = null, cur = null, last = null;
      for (let q = 0.5; q <= 9.5; q += 0.04) {
        const p = annPos(b, q), m = p && p.m, j = m && last ? Math.hypot(m[0] - last[0], m[1] - last[1]) : null;
        if (m && j != null && j <= AN_BALL_JUMP) { cur.t1 = q; cur.d += j; } else if (m) cur = { t0: q, t1: q, d: 0 }; else cur = null;
        last = m || null;
        if (cur && cur.d > 6 && (!best || cur.d > best.d)) best = Object.assign({}, cur);
      }
      return best && best.t1 - best.t0 >= 0.8 ? best : null;
    });
    log('ball window', JSON.stringify(bw));
    if (bw) await scene('balltrail', Math.max(0.5, bw.t0 - 0.2), Math.min(4, bw.t1 - bw.t0 + 1.4), { tag: 'BALL TRAIL', bn: '☄ Ball trail: বলের পথ জ্বলন্ত রেখায়', en: 'Ball trail: the ball’s path as a glowing comet' }, `
      TR.anns = [scA({ type: 'balltrail', tracks: [], opt: { len: 2 } }, 1, start, start + 30)];`);
    await scene('zones', S0, 4.6, { tag: 'ZONES', bn: 'জোন যেকোনো আকারে: ○ বৃত্ত, ◇ রম্বস, ⬡ ষড়ভুজ, ▢ গোল কোণার বাক্স, △ ত্রিভুজ', en: 'Zones in any shape: circle, rhombus, hexagon, rounded box, triangle' }, `
      TR.anns = [
        scA({ type: 'zone', tracks: [], shape: 'ellipse', zone: [53, 37, 65, 49], color: '#3ef0ff' }, 1, start + 0.15, start + 30),
        scA({ type: 'zone', tracks: [], shape: 'diamond', zone: [70, 18, 82, 30], color: '#ffd23b' }, 2, start + 0.5, start + 30),
        scA({ type: 'zone', tracks: [], shape: 'hex', zone: [40, 24, 52, 36], color: '#ff4fd8' }, 3, start + 0.85, start + 30),
        scA({ type: 'zone', tracks: [], shape: 'rounded', zone: [72, 44, 86, 56], color: '#2ecc71' }, 4, start + 1.2, start + 30),
        scA({ type: 'zone', tracks: [], shape: 'tri', poly: [[44, 46], [55, 56], [42, 60]], color: '#ff8c1a' }, 5, start + 1.55, start + 30)];`);
    await scene('count', S0, 3.8, { tag: '3 V 2', bn: '⚙ Players inside: জোনের ভেতরে কোন দলের কতজন – গুনে দেখায়', en: 'Players inside a zone: each team counted, home v away' }, `
      const a = scNear([62, 40], start), m = annPos(a, start).m;
      TR.anns = [scA({ type: 'zone', tracks: [], shape: 'rounded', zone: [Math.round(m[0] - 9), Math.round(m[1] - 7), Math.round(m[0] + 9), Math.round(m[1] + 7)], text: 'Overload', color: '#2ecc71', opt: { count: true } }, 1, start + 0.15, start + 30)];`);
    // ---- end card
    log('end');
    await ev(() => { TR.anns = []; Ann.exporting = null; annChanged(); });
    if (!ONLY) for (let k = 0; k < Math.round(2.6 * FPS); k++) await frame({ t: 3.0, card: ['TACTIQ ANALYST 4.2', 'build ready', '✨ প্যালেট → 📊 Analysis – প্রতিটা টুলের ⚙ দিয়ে স্টাইল বদলানো যায়', Math.min(1, 0.4 + k / 10)], tag: '', bn: '', en: '', fade: k < 6 ? (k + 1) / 7 : null });
    log('frames', fn);
    fs.writeFileSync(path.join(OUT, 'done.txt'), String(fn));
  } catch (e) { log('ERROR', e.stack); }
  await h.close();
})();
