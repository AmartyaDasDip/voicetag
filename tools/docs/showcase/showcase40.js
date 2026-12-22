// "What's new in 4.0" – a short showcase of the real app, filmed frame by frame: every frame (25 a second) is drawn
// by the app and then photographed, so the graphics, the board's flights and the 3D move smoothly however slowly
// this PC draws them. Bengali / English captions in a band under the app. No voice.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/showcase/showcase40.js <out dir> <clip.mp4> <calibration.json>
//   then:  ffmpeg -framerate 25 -i <out dir>/f/%05d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p showcase.mp4
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const OUT = path.resolve(process.argv[2] || '/tmp/showcase40'), CLIP = process.argv[3] || '/tmp/clips/c0.mp4', CAL = process.argv[4] || '/tmp/cal/c0_3.json';
const W = 1600, H = 1000, BAND = 100, FPS = 25;
const BN_FONT = fs.readFileSync(path.join(REPO, 'tools', 'docs', 'tutorial-long', 'NotoSansBengali-600.woff2')).toString('base64');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
  const h = await launch(); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: W, height: H });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(OUT, 'proj'), name: 'Spain v England' }))) throw new Error('no project');
    // pitch calibration, then the AI tracks everyone for a few seconds (the camera's movement comes with it)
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
    log('tracks', await ev(() => TR.tracks.filter(k => k.kind === 'player').length));

    // the caption band and a layer for full-frame pictures (title cards, the 3D frames)
    await ev(({ font, H, BAND }) => {
      const st = document.createElement('style');
      st.textContent = `@font-face{font-family:'ScBn';src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:600}
        html,body{height:${H - BAND}px!important} #board.full{bottom:${BAND}px!important}
        #scBand{position:fixed;left:0;right:0;top:${H - BAND}px;height:${BAND}px;z-index:2147483646;background:linear-gradient(#0b0f14,#06090d);border-top:2px solid #1f2a36;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
        #scBn{color:#fff;font:600 27px/1.35 'ScBn','TQ Barlow',sans-serif} #scEn{color:#8fa3b8;font:500 16px 'TQ Barlow','Segoe UI',sans-serif;letter-spacing:.3px}
        #scLogo{position:absolute;right:20px;top:50%;transform:translateY(-50%);font:400 13px 'TQ Michroma',sans-serif;color:#9fb0c2} #scLogo span{color:#3ea6ff}
        #scTag{position:absolute;left:20px;top:50%;transform:translateY(-50%);font:700 15px 'TQ Barlow Condensed',sans-serif;color:#3ef0ff;letter-spacing:1.5px}
        #scView{position:fixed;left:0;top:0;width:${1600}px;height:${H - BAND}px;z-index:2147483640;display:none;background:#05080d}
        #scCard{position:fixed;left:0;top:0;width:1600px;height:${H - BAND}px;z-index:2147483641;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;
          background:radial-gradient(circle at 30% 20%,#13263b,#05080d 65%);color:#fff;text-align:center}
        #scCard .k{font:700 18px 'TQ Barlow Condensed',sans-serif;letter-spacing:4px;color:#3ef0ff} #scCard .t{font:700 64px 'TQ Barlow Condensed',sans-serif;letter-spacing:1px}
        #scCard .b{font:600 30px 'ScBn',sans-serif;color:#d7e2ee} #scCard .l{width:220px;height:4px;background:linear-gradient(90deg,#3ef0ff,#ffd23b,#ff5a5f)}`;
      document.head.appendChild(st);
      const b = document.createElement('div'); b.id = 'scBand'; b.innerHTML = '<div id="scTag"></div><div id="scBn"></div><div id="scEn"></div><div id="scLogo">TACTIQ <span>ANALYST</span> 4.0</div>'; document.body.appendChild(b);
      const v = document.createElement('canvas'); v.id = 'scView'; v.width = 1600; v.height = H - BAND; document.body.appendChild(v);
      const c = document.createElement('div'); c.id = 'scCard'; document.body.appendChild(c);
    }, { font: BN_FONT, H, BAND });
    await wait(600);

    // ---- filming helpers
    let fn = 0;
    const snap = async (n = 1) => { const buf = await page.screenshot({ type: 'jpeg', quality: 92 }); for (let i = 0; i < n; i++) fs.writeFileSync(path.join(OUT, 'f', String(fn++).padStart(5, '0') + '.jpg'), buf); };
    const cap = (tag, bn, en) => ev(([tag, bn, en]) => { $('#scTag').textContent = tag; $('#scBn').textContent = bn; $('#scEn').textContent = en; }, [tag, bn, en]);
    const card = (k, t, b) => ev(([k, t, b]) => { const c = $('#scCard'); if (k == null) { c.style.display = 'none'; return; } c.innerHTML = `<div class="k">${k}</div><div class="t">${t}</div><div class="l"></div><div class="b">${b}</div>`; c.style.display = 'flex'; }, [k, t, b]);
    const seek = t => ev(async t => { video.currentTime = t; await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); setTimeout(r, 4000); }); paintAnnotations(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
    // the board, driven by hand: its loop stopped, one 1/25 s step a frame
    const brdHold = () => ev(() => { cancelAnimationFrame(BRD.raf); BRD.raf = -1; });
    const brdStep = async n => { for (let i = 0; i < n; i++) { const on = await ev(dt => { if (!BRD.on) return false; brdTick(dt); if (!BRD.on) return false; brdRender(); brdHud(); return true; }, 1 / FPS); await wait(30); await snap(); if (!on) return; } };

    // ---- 0: title
    await cap('', '', ''); await card('VERSION 4.0', "What's new", 'নতুন ট্যাকটিক বোর্ড · নতুন ব্রডকাস্ট লুক · বেছে নেওয়া প্লেয়ার ট্র্যাকিং'); await wait(300); await snap(FPS * 3); await card(null);

    // ---- 1: the new look on the video (the graphics come in with the video's time)
    log('scene 1');
    const ps = await ev(() => { const t = 3; return TR.tracks.filter(k => k.kind === 'player').map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, team: k.team, X: p.m[0], Y: p.m[1], x: p.x, y: p.y } : null; }).filter(p => p && p.y > 0.25 && p.y < 0.88 && p.x > 0.15 && p.x < 0.92).sort((a, b) => a.x - b.x); });
    if (ps.length < 6) throw new Error('too few players: ' + ps.length);
    await ev(ps => {
      const A = (o, i, t0) => Object.assign({ id: 'sc' + i, t0, t1: 30, color: '#ffd23b', text: '' }, o);
      const H2 = ps.filter(p => p.team === 'Home'), AW = ps.filter(p => p.team === 'Away'), q = (arr, i) => arr[Math.min(arr.length - 1, i)] || ps[i];
      TR.anns = [
        A({ type: 'ring', tracks: [q(H2, 1).id], color: '#3ef0ff' }, 1, 1.0),
        A({ type: 'chain', tracks: AW.slice(0, 4).map(p => p.id), color: '#ff5a5f' }, 2, 1.5),
        A({ type: 'zone', zone: [Math.round(q(H2, 2).X) + 2, Math.round(q(H2, 2).Y) - 8, Math.round(q(H2, 2).X) + 16, Math.round(q(H2, 2).Y) + 6], text: 'SPACE', color: '#2ecc71' }, 3, 2.0),
        A({ type: 'arrow', pts: [{ m: [q(H2, 0).X, q(H2, 0).Y] }, { m: [q(H2, 0).X + 15, q(H2, 0).Y - 8] }], color: '#ffffff', opt: { curve: 0.3 } }, 4, 2.5),
        A({ type: 'label', tracks: [q(H2, 1).id], color: '#e03131', text: '#9 · Morata' }, 5, 2.9),
        A({ type: 'caption', text: 'Build-up | Spain overload the middle', color: '#e03131' }, 6, 3.3)
      ];
      annChanged();
    }, ps);
    await cap('NEW LOOK', 'ভিডিওর প্রতিটা গ্রাফিক্স এখন আলো দিয়ে বানানো – টিভির মতো', 'Every graphic on the video is made of light, like on TV');
    for (let i = 0; i <= 105; i++) { await seek(0.8 + i / FPS); await snap(); }
    await snap(FPS);
    // a spotlight
    await ev(ps => { TR.anns = TR.anns.filter(a => a.type !== 'ring' && a.type !== 'caption'); TR.anns.push({ id: 'sc9', type: 'spot', tracks: [ps.filter(p => p.team === 'Home')[1].id], t0: 5.0, t1: 30, color: '#ffd23b', text: '' }); annChanged(); }, ps);
    await cap('SPOTLIGHT', 'স্পটলাইট বাকি ছবিটা অন্ধকার করে দেয়', 'A spotlight darkens the rest of the picture');
    for (let i = 0; i <= 30; i++) { await seek(4.9 + i / FPS); await snap(); }
    await snap(FPS);

    // ---- 2: the tactic board – out of the picture
    log('scene 2');
    await ev(() => { TR.anns = []; annChanged(); }); await seek(3.0); await snap(8);
    await cap('TACTIC BOARD', 'Board চাপলে ক্যামেরা টিভির ছবি থেকে বেরিয়ে স্টেডিয়ামে উড়ে যায়', 'Press Board: the camera flies out of the TV picture into the stadium');
    await snap(10);
    // the 3D engine first, so the board is drawn at full size here too (this PC has no graphics chip)
    await ev(async () => { await brdEngine(); V3.softGL = false; });
    await ev(() => { brdOpenHere(); });
    if (!(await h.waitFor(() => BRD.on && BRD.morph, 60000))) throw new Error('board did not open');
    await brdHold(); await ev(() => { BRD.morph.t = 0; });
    await brdStep(Math.round(FPS * 2.4));
    await brdStep(FPS);
    // drawings: a run, a dribble, a zone and a line through the back players
    const plan = await ev(() => {
      const P = BRD.lastPos, ppl = BRD.b.people.filter(p => p.team !== 'ref' && P[p.id]);
      const home = ppl.filter(p => p.team === 'Home').map(p => ({ id: p.id, q: P[p.id] })).sort((a, b) => a.q[0] - b.q[0]);
      const away = ppl.filter(p => p.team === 'Away').map(p => ({ id: p.id, q: P[p.id] })).sort((a, b) => a.q[0] - b.q[0]);
      return { home, away, n: ppl.length, from: BRD.b.from };
    });
    log('board', plan.from, plan.n, 'people');
    await cap('TACTIC BOARD', 'রান, ড্রিবল, জোন আর লাইন আঁকুন – প্রতিটা আঁকা তীর নিজে নিজে ফুটে ওঠে', 'Draw runs, dribbles, zones and lines – arrows draw themselves');
    await ev(pl => {
      const s0 = BRD.b.steps[0], it = o => Object.assign({ id: brdUid(), s0: 0, s1: 0 }, o), H2 = pl.home, AW = pl.away;
      const r1 = H2[Math.floor(H2.length / 2)] || H2[0], r2 = H2[Math.max(0, H2.length - 2)] || H2[0];
      s0.items.push(it({ k: 'arrow', style: 'run', pts: [r1.q, [r1.q[0] + 14, r1.q[1] - 8]], ctrl: null, who: r1.id, col: '#ffd23b' }));
      s0.items.push(it({ k: 'arrow', style: 'dribble', pts: [r2.q, [r2.q[0] + 10, r2.q[1] + 6]], ctrl: null, who: r2.id, col: '#ffffff' }));
      s0.items.push(it({ k: 'zone', shape: 'rect', pts: [[r1.q[0] + 8, r1.q[1] - 15], [r1.q[0] + 21, r1.q[1] - 2]], text: 'SPACE', col: '#2ecc71' }));
      if (AW.length >= 3) s0.items.push(it({ k: 'line', ids: AW.slice(-4).map(p => p.id), col: '#ff5a5f' }));
      brdSave(); brdAddStep(); BRD.step = 0; BRD.tau = 0; BRD.playing = true; BRD.posKey = ''; brdUi();
    }, plan);
    const tot = await ev(() => brdTotal());
    await brdStep(Math.round(FPS * (tot + 0.8)));
    await cap('TACTIC BOARD', '＋ Step পরের ধাপ বানায় – প্লে চাপলে প্লেয়াররা নিজেদের তীর ধরে দৌড়ায়', '+ Step makes the next step – the players run along their arrows');
    await ev(() => { BRD.step = 0; BRD.tau = 0; BRD.playing = true; });
    await brdStep(Math.round(FPS * (tot + 0.6)));
    // 2D
    await cap('2D', '2D-তে চেনা ট্যাকটিক বোর্ড – নম্বর লেখা টোকেন', 'In 2D: the classic tactic board with numbered tokens');
    await ev(() => { BRD.playing = false; brdSetView('top'); });
    await brdStep(Math.round(FPS * 1.1));
    await ev(() => { BRD.step = 0; BRD.tau = 0; BRD.playing = true; });
    await brdStep(Math.round(FPS * (tot + 0.6)));
    // TV view
    await cap('TV VIEW', 'টিভি ক্যামেরার মতো ভিউ – মাঠের পাশ থেকে', 'The TV view, from the side of the pitch');
    await ev(() => { BRD.playing = false; brdSetView('tv'); });
    await brdStep(Math.round(FPS * 1.1));
    await ev(() => { BRD.step = 0; BRD.tau = 0; BRD.playing = true; });
    await brdStep(Math.round(FPS * (tot + 0.4)));
    // back into the picture
    await cap('BACK TO VIDEO', '“Back to video” ক্যামেরাকে আবার টিভির ছবির ভেতরে ফিরিয়ে আনে', '“Back to video” flies back into the TV picture');
    await ev(() => { BRD.playing = false; brdClose(); });
    await brdStep(Math.round(FPS * 2.2));
    await ev(() => paintAnnotations()); await wait(200); await snap(FPS);

    // ---- 3: the 3D stadium (full frames from the 3D engine)
    log('scene 3');
    await cap('3D', '3D ভিউ এখন রাতের স্টেডিয়াম: ফ্লাডলাইট, এলইডি বোর্ড, গ্যালারি, আলো আর ছায়া', 'The 3D view: a stadium at night – floodlights, LED boards, stands, light and shadow');
    await ev(() => { TR.anns = (TR.anns || []).filter(a => a.type !== 'board'); annChanged(); });
    await page.click('#btn3D'); if (!(await h.waitFor(() => V3.open && V3.gl, 30000))) throw new Error('3D did not open');
    await ev(() => { cancelAnimationFrame(V3.raf); V3.raf = -1; v3SetCam('broadcast'); $('#scView').style.display = 'block'; });
    const v3 = async (t, dt, snapCam) => { await ev(([t, dt, s]) => { const c = v3Frame(1600, 900, t, dt, s); $('#scView').getContext('2d').drawImage(c, 0, 0); }, [t, dt, !!snapCam]); await wait(20); await snap(); };
    await v3(1.0, 0, true);
    for (let i = 1; i <= FPS * 5; i++) await v3(1.0 + i / FPS, 1 / FPS);
    await ev(() => v3SetCam('tactical'));
    for (let i = 1; i <= FPS * 3; i++) await v3(6.0 + i / FPS, 1 / FPS);
    await ev(() => { $('#scView').style.display = 'none'; v3Restore(); V3.raf = 0; });

    // ---- 4: chosen players (what it looks like; the tracking itself takes a while and is not filmed)
    log('scene 4');
    await ev(() => { $('#p3close') && $('#p3close').click(); });
    await seek(3.0);
    await cap('TRACK CHOSEN PLAYERS', 'শুধু ৩–৪ জন প্লেয়ার বেছে নিয়ে AI ট্র্যাকিং: Track ট্যাবে “Track chosen players”', 'AI tracking of only the 3 or 4 players you choose: Track tab → “Track chosen players”');
    await page.click('[data-tab="track"]').catch(() => {}); await wait(400);
    await ev(() => { const b = $('#aiChoose'); b && b.scrollIntoView({ block: 'center' }); }); await wait(300);
    await page.click('#aiChoose');
    await h.waitFor(() => CH.on && pickBoxes().length > 10, 60000);
    await wait(500); await snap(FPS);
    const pts = await ev(() => { const r = chView.getBoundingClientRect(); return pickBoxes().map(b => ({ h: b.h, x: r.left + (b.x + b.w / 2) * r.width, y: r.top + (b.y + b.h * 0.55) * r.height, cy: b.y, cx: b.x })).filter(q => q.cy > 0.25 && q.cy < 0.8 && q.cx > 0.25 && q.cx < 0.85).sort((a, b) => b.h - a.h).slice(0, 3); });
    for (const p of pts) { await page.mouse.click(p.x, p.y); await wait(250); await snap(Math.round(FPS * 0.8)); }
    await snap(FPS * 2);
    await ev(() => { if (typeof chooseEnd === 'function') chooseEnd(); });

    // ---- end
    await cap('', '', ''); await card('TACTIQ ANALYST 4.0', 'Enjoy your analysis', 'ভালো বিশ্লেষণ হোক!'); await wait(300); await snap(FPS * 3);
    log('frames', fn, 'errors', h.errors.length ? h.errors.join(' | ') : 0);
  } catch (e) { console.error('FAILED', e.stack || e.message); process.exitCode = 1; }
  await h.close();
})();
