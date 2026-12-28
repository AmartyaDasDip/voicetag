// 5.0: the ring designs, the graphics as on TV (card, scoreboard, match stats, line-up, grass text, trail), the new
// analysis graphics (units, marking, packing, heat map), the ✏ pen, the pages of the palette, on the video, in 2D and in
// 3D, in the saved project; and the 🎤 show mode with its keys, the graphics of the moment, 🧹 and keeping them.
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  fs.rmSync('/tmp/e2e/home_t30_v50graphics', { recursive: true, force: true });
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p30', name: 'Graphics' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3; TR.settings.boxes = true; match.kickoffs['1'] = -600;
    }, { H: calH });
    await h.wait(700); await h.ev(() => { annOpen(); annSetTool('ring'); });
    check('players found on the picture', await h.waitFor(() => pickBoxes().length > 12, 40000));
    // two teams of ten that move a little, one of them a player of the squad with tags
    const nT = await h.ev(() => {
      const t = video.currentTime; pickBoxes().forEach((b, i) => { const tm = i % 2 ? 'Away' : 'Home', tk = newTrack({ team: tm, label: (tm === 'Home' ? 'H' : 'A') + (i + 1) }); const [x, y] = pickFeet(b); [-3, -1, 0, 1, 2, 4, 8].forEach(d => setPoint(tk, Math.max(0, t + d), { x: x + d * 0.006, y, src: 'manual' })); });
      annSetTool(null); const tk = TR.tracks.find(k => k.team === 'Home'); config.players.forEach((p, i) => { if ((p.team || 'Home') === 'Home') { p.name = ['Gio Keeper', 'Rui Right', 'Lee Left', 'Virgil van Dijk', 'Alexis Mac Allister', 'Sam Six', 'Eli Eight', 'Tom Ten', 'Sue Seven', 'Al Eleven', 'Nat Nine'][i] || p.name; match.squad[p.id] = 'start'; } });
      VOC = buildVocab(config); const p = config.players[7]; tk.playerId = p.id;
      const e = (c, n, s, tm = 'Home', q = p) => { for (let i = 0; i < n; i++) { const x = tagInstant(VOC.codesById[c], 1 + i * 0.1, { source: 'button' }); const ev = events[events.length - 1]; ev.team = tm; if (q) setPlayer(ev, q); ev.success = i < s ? 1 : 0; } }; e('pass', 6, 5); e('shot', 2, 1); e('pass', 9, 4, 'Away', null);
      events.push(Object.assign({}, events[0], { id: 9001, codeId: 'goal', code: 'Goal', t: 2, start: 1, end: 4, success: 1, outcome: '', outcomeId: '' })); return TR.tracks.length;
    });
    check('players tracked', nT > 12, nT);

    // ---- the palette
    const pal = await h.ev(() => { const b = $('#annBar'), pg = ['player', 'pitch', 'team', 'tv'].map(p => { annPage(p); return [p, $$(`#annBar .apage[data-apage="${p}"] [data-ann]`).length, b.scrollHeight <= b.clientHeight + 2]; }); return pg; });
    check('palette: four pages, each fits', pal.length === 4 && pal.every(p => p[1] >= 8 && p[2]), JSON.stringify(pal));
    check('choosing a tool by voice or key shows its page', await h.ev(() => { annSetTool('heat'); const ok = !$('#annBar [data-apage=team]').classList.contains('hidden'); annSetTool(null); return ok; }));

    // ---- every graphic paints something, coming in and leaving; nothing throws
    const res = await h.ev(() => {
      const t = video.currentTime, W = 1280, H = 720, home = TR.tracks.filter(k => k.team === 'Home').map(k => k.id), away = TR.tracks.filter(k => k.team === 'Away').map(k => k.id), byX = home.slice().sort((a, b) => annPos(annTrack(a), t).m[0] - annPos(annTrack(b), t).m[0]);
      const Z = { card: { tracks: [home[0]] }, cardrun: { type: 'card', tracks: [home[1]], opt: { rows: 'run' } }, score: {}, stats: {}, lineup: { team: 'Home' }, gtext: { text: 'Space', pt: { m: [60, 40] } }, trail: { tracks: [home[2]] }, heat: { tracks: [home[2]], opt: { who: 'team' } }, units: { team: 'Home' }, marking: { team: 'Away' }, packing: { tracks: [byX[1], byX[byX.length - 2]] }, pen: { pts: [[50, 30], [55, 33], [60, 30], [66, 28]].map(m => ({ m })) }, penloop: { type: 'pen', pts: [[60, 30], [68, 34], [62, 42], [54, 37], [59.8, 30.4]].map(m => ({ m })) } };
      AP_RING_STYLES.forEach(s => { Z['ring_' + s[0]] = { type: 'ring', tracks: [home[3]], opt: { style: s[0] } }; });
      const keep = TR.anns, out = {}; let warned = null; const ce = console.error; console.error = (...a) => { warned = a.map(String).join(' '); };
      Object.keys(Z).forEach(k => {
        const a = Object.assign({ id: 'z_' + k, type: k, tracks: [], text: '', color: '#ffd23b', t0: t - 2, t1: t + 3 }, Z[k]); TR.anns = [a]; Ann.exporting = { cancel: false }; const n = u => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); a.t0 = t - u; a.t1 = a.t0 + 5; drawAnnotations(x, W, H, t, { frame: video, clk: u }); const d = x.getImageData(0, 0, W, H).data; let p = 0; for (let i = 3; i < d.length; i += 16) p += d[i] / 255; return Math.round(p); };
        out[k] = [n(0.12), n(2.4), n(4.93)];
      });
      Ann.exporting = null; TR.anns = keep; console.error = ce; return { out, warned };
    });
    const bad = Object.entries(res.out).filter(([k, v]) => v[1] < 60); check(`all ${Object.keys(res.out).length} graphics and ring designs paint`, !bad.length && !res.warned, JSON.stringify(bad) + ' ' + (res.warned || ''));
    const anim = ['card', 'score', 'stats', 'lineup', 'gtext', 'trail', 'heat', 'units', 'marking', 'packing', 'pen'].filter(k => !(res.out[k][0] < res.out[k][1] * 0.92 && res.out[k][2] < res.out[k][1] * 0.98)); check('they come in piece by piece and leave', anim.length === 0, JSON.stringify(anim.map(k => [k, res.out[k]])));

    // ---- every kind of graphic, at every moment of its life: nothing throws (a radius below zero for one picture …)
    const life = await h.ev(() => {
      const t = video.currentTime, W = 960, H = 540, home = TR.tracks.filter(k => k.team === 'Home').map(k => k.id), away = TR.tracks.filter(k => k.team === 'Away').map(k => k.id), pt = { m: [62, 36] }, [h0, h1, h2, h3] = home;
      const Z = { spot: { tracks: [h0] }, label: { tracks: [h0] }, ring: { tracks: [h0] }, glow: { tracks: [h0] }, lens: { tracks: [h0] }, speed: { tracks: [h0] }, ghost: { tracks: [h0], pt }, vision: { tracks: [h0], pt }, scan: { tracks: [h0], pt }, run: { tracks: [h0] }, trail: { tracks: [h0] }, card: { tracks: [h0] }, arrow: { pts: [{ m: [50, 30] }, { m: [64, 40] }] }, pen: { pts: [[50, 30], [55, 33], [60, 30], [66, 28]].map(m => ({ m })) }, link: { tracks: [h0, h1] }, chain: { tracks: [h0, h1, h2], fill: true }, zone: { zone: [50, 20, 64, 40] }, gtext: { text: 'Space', pt }, shape: { team: 'Home', tracks: [h0] }, offside: { team: 'Away', tracks: [away[0]] }, backline: { team: 'Home', tracks: [h0] }, passes: { tracks: [h0] }, pressure: { tracks: [h0] }, cover: { tracks: [h0, away[0]] }, space: {}, units: { team: 'Home' }, marking: { team: 'Away' }, packing: { tracks: [h0, h3] }, heat: { tracks: [h0] }, shot: { tracks: [h0] }, freekick: { pt }, pitch: { team: 'Home' }, balltrail: {}, score: {}, stats: {}, lineup: { team: 'Away' }, caption: { text: 'A | b' }, timer: { pos: [0.8, 0.2] }, zoom: { tracks: [h0] } };
      const keep = TR.anns, bad = [], ce = console.error; Ann.exporting = { cancel: false }; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let n = 0;
      const opts = k => { const L = [{}]; (ANN_OPTS[k] || []).forEach(o => { if (o.field) return; if (o.type === 'bool') L.push({ [o.k]: !(o.def) }); else if (o.choices) o.choices.forEach(q => { if (q[0] !== o.def) L.push({ [o.k]: q[0] }); }); }); return L; };
      Object.keys(Z).forEach(k => { opts(k).forEach((opt, oi) => { const a = Object.assign({ id: 'l_' + k, type: k, tracks: [], text: '', color: '#ffd23b' }, Z[k], { opt }); TR.anns = [a]; (oi ? [0.04, 1.6] : [0.002, 0.012, 0.03, 0.055, 0.1, 0.17, 0.26, 0.45, 0.9, 2.2, 4.72, 4.86, 4.95, 4.985, 4.998]).forEach(u => { let w = null; console.error = (...e) => { w = e.map(String).join(' '); }; annDrawAnnotationsWarned = false; a.t0 = t - u; a.t1 = a.t0 + 5; try { drawAnnotations(x, W, H, t, { frame: video, clk: u }); } catch (e) { w = String(e); } n++; if (w) bad.push(`${k} ${JSON.stringify(opt)} @${u}: ${w.slice(0, 120)}`); }); }); });
      console.error = ce; Ann.exporting = null; TR.anns = keep; return { n, bad: bad.slice(0, 8), all: bad.length, kinds: Object.keys(ANN_PAINT).filter(k => !Z[k]) };
    });
    check(`every kind with every option at every moment: ${life.n} pictures without a fault`, life.all === 0, JSON.stringify(life.bad)); check('… and no kind left out', life.kinds.filter(k => !['stop', 'slow', 'board'].includes(k)).length === 0, life.kinds.join());

    // ---- the people stand in front of what lies on the grass – also those nobody follows
    const front = await h.ev(() => {
      const t = video.currentTime, W = 1920, H = 1080, B = pickBoxes().filter(b => b.y > 0.2 && b.y + b.h < 0.97 && b.h * H > 40), keep = TR.anns, tks = TR.tracks, { L, W: PW } = pitchDims(), inside = b => { const m = toPitch(t, b.x + b.w / 2, b.y + b.h); return m && m[0] > 2 && m[0] < L - 2 && m[1] > 2 && m[1] < PW - 2; };
      const pic = document.createElement('canvas'); pic.width = W; pic.height = H; const px = pic.getContext('2d'); px.drawImage(video, 0, 0, W, H); const F = px.getImageData(0, 0, W, H).data;
      const run = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(video, 0, 0, W, H); TR.anns = [{ id: 'fr', type: 'zone', zone: [0, 0, L, PW], tracks: [], text: '', color: '#ff2bd6', t0: t - 3, t1: t + 3, opt: { fill: 'flat', strength: 1 } }]; Ann.exporting = { cancel: false }; drawAnnotations(x, W, H, t, { frame: video, clk: 3 }); Ann.exporting = null; const D = x.getImageData(0, 0, W, H).data;
        // the middle of the shirts: as in the picture; the grass beside them: painted
        const out = B.filter(inside).map(b => { let n = 0, ok = 0; for (let v = 0.25; v < 0.5; v += 0.03) for (let u = 0.4; u < 0.61; u += 0.05) { const i = (Math.round((b.y + b.h * v) * H) * W + Math.round((b.x + b.w * u) * W)) * 4; if (arGrassy(F[i], F[i + 1], F[i + 2]) > 0.3) continue; n++; if (Math.abs(F[i] - D[i]) + Math.abs(F[i + 1] - D[i + 1]) + Math.abs(F[i + 2] - D[i + 2]) < 36) ok++; } return n > 8 ? ok / n : null; }).filter(q => q != null);
        let g = 0, gn = 0; for (let i = 0; i < 400; i++) { const X = Math.round((0.25 + 0.5 * ((i * 37) % 400) / 400) * W), Y = Math.round((0.45 + 0.35 * i / 400) * H), k = (Y * W + X) * 4; if (arGrassy(F[k], F[k + 1], F[k + 2]) < 0.95) continue; gn++; if (Math.abs(F[k] - D[k]) + Math.abs(F[k + 1] - D[k + 1]) + Math.abs(F[k + 2] - D[k + 2]) > 20) g++; } return { n: out.length, ok: out.filter(q => q > 0.7).length, grass: +(g / gn).toFixed(2) }; };
      const a = run(); TR.tracks = []; const b = run(); TR.tracks = tks; TR.anns = keep; return { followed: a, nobody: b };
    });
    check('the players stand in front of a zone', front.followed.n > 8 && front.followed.ok >= front.followed.n * 0.9 && front.followed.grass > 0.95, JSON.stringify(front.followed)); check('… also those nobody follows', front.nobody.ok >= front.nobody.n * 0.75 && front.nobody.grass > 0.95, JSON.stringify(front.nobody));
    const disc = await h.ev(() => { const n = 41, v = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v[j * n + i] = Math.max(0, 1 - Math.hypot(i - 20, j - 20) / 15) - Math.max(0, 1 - Math.hypot(i - 20, j - 20) / 5) * 2; const P = swContour(v, n, n, 0.3), ar = P.map(p => p.reduce((s, q, i) => { const o = p[(i + 1) % p.length]; return s + (q[0] * o[1] - o[0] * q[1]) / 2; }, 0)); return ar.map(x => Math.round(x)).sort((a, b) => a - b); });
    check('heat map outlines: a disc with a hole is two loops running the other way round', disc.length === 2 && Math.sign(disc[0]) !== Math.sign(disc[1]) && Math.abs(Math.max(...disc.map(Math.abs)) - 346) < 9, disc.join());

    // fifteen fine levels, each stronger than the one before; the maps have the lines of the pitch on top
    const ht = await h.ev(() => { const st = Array.from({ length: SW_HEAT_N }, (_, i) => swHeatStep(i)), one = Array.from({ length: SW_HEAT_N }, (_, i) => swHeatStep(i, '#ff0000')), B = swHeatBands([[30, 30], [31, 31], [32, 30], [70, 40]], 105, 68), svg = heatSVG([{ x: 30, y: 30 }, { x: 31, y: 32 }], '#fff');
      return { n: B.length, up: st.every((q, i) => !i || q[1] > st[i - 1][1]) && one.every((q, i) => !i || q[1] > one[i - 1][1]), cols: new Set(st.map(q => q[0])).size, lines: (svg.match(/class="ln"/g) || []).length, bad: /NaN|undefined/.test(svg) }; });
    check('heat map: fifteen levels from thin and blue to full and red, the lines of the pitch on top', ht.n === 15 && ht.up && ht.cols === 15 && ht.lines === 2 && !ht.bad, JSON.stringify(ht));

    // ---- the numbers of the card belong together: never a top speed below the speed, nothing runs back when it leaves
    const card = await h.ev(() => {
      const tk = newTrack({ team: 'Home', label: 'R' }); let x = 20; for (let t = 0; t <= 8.001; t += 0.1) { const v = t < 2 ? 1 : t < 5 ? 1 + (t - 2) * 2 : Math.max(1, 7 - (t - 5) * 3); x += v * 0.1; const p = applyH(annGround(t, 1, 1).Hi, x, 34); setPoint(tk, t, { x: p[0], y: p[1], src: 'manual' }); }
      const num = s => Number(String(s).replace(/[^\d.]/g, '')), G = annGround(3, 1280, 720), S = t => ({ a: { id: 'cd', type: 'card', tracks: [tk.id], t0: 4, t1: 8, opt: { rows: 'run' } }, t, tk, G }), rows = [4, 4.6, 5.2, 6, 7].map(t => swCardRows(S(t)));
      const ok = rows.every(r => r.length === 3 && num(r[1][1]) >= num(r[0][1])), grow = rows.every((r, i) => !i || (num(r[1][1]) >= num(rows[i - 1][1][1]) && num(r[2][1]) >= num(rows[i - 1][2][1]))), first = rows[0];
      const a = S(7.9).a; Ann.exporting = { cancel: false }; const up = [annUp(a, 4.7, 0.6, 0.55), annUp(a, 5.4, 0.6, 0.55), annUp(a, 7.95, 0.6, 0.55)], dn = annIn(a, 7.95, 0.6, 0.55); Ann.exporting = null;
      TR.tracks = TR.tracks.filter(k => k !== tk); return { ok, grow, first, last: rows[4], up, dn };
    });
    check('player card: top speed is never below the speed, top speed and metres only grow', card.ok && card.grow, JSON.stringify([card.first, card.last]));
    check('… counted from the start of his run, not from when the card came in', card.first[2][0] === 'This run' && Number(card.first[2][1].replace(/\D/g, '')) >= 5, JSON.stringify(card.first));
    check('numbers count up when a graphic comes in and do not run back when it leaves', card.up[0] > 0 && card.up[0] < 0.5 && card.up[1] === 1 && card.up[2] === 1 && card.dn < 0.5, JSON.stringify([card.up, card.dn]));

    // ---- numbers on the grass: letters set for the camera, none written over another, steady from picture to picture
    const nums = await h.ev(() => {
      const t = 3, W = 1920, H = 1080, G = annGround(t, W, H), out = {}, keep = TR.anns, old = gText; let Q = []; window.gText = (...q) => { const b = gTextQuad(q[0], q[1], q[2], q[3], q[4], q[5], q[7] || {}); if (b) Q.push([q[4], b, q[2], q[3]]); return old(...q); };
      const home = TR.tracks.filter(k => k.team === 'Home').map(k => k.id), draw = (anns, tt = t) => { Q = []; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); TR.anns = anns; Ann.exporting = { cancel: false }; drawAnnotations(x, W, H, tt, { frame: video, clk: 2.5 }); Ann.exporting = null; return Q; };
      const hit = L => { let n = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (quadHit(L[i][1], L[j][1])) n++; return n; }, A = o => Object.assign({ tracks: [], text: '', color: '#ffd23b', t0: t - 2.5, t1: t + 4 }, o);
      SAY.clear(); const all = draw([A({ id: 'p1', type: 'passes', tracks: [home[0]] }), A({ id: 'p2', type: 'pressure', tracks: [home[0]] }), A({ id: 'c1', type: 'chain', tracks: home.slice(0, 5) }), A({ id: 'm1', type: 'marking', team: 'Away' }), A({ id: 'b1', type: 'backline', team: 'Home' }), A({ id: 'u1', type: 'units', team: 'Home' })]);
      out.n = all.length; out.hits = hit(all);
      // two links on the same two players: the second number stands somewhere else
      SAY.clear(); const two = draw([A({ id: 'k1', type: 'link', tracks: [home[0], home[1]] }), A({ id: 'k2', type: 'link', tracks: [home[0], home[1]] })]); out.two = two.length; out.twoHit = hit(two);
      const again = draw([A({ id: 'k1', type: 'link', tracks: [home[0], home[1]] }), A({ id: 'k2', type: 'link', tracks: [home[0], home[1]] })], t + 0.04); out.steady = again.length === 2 && again.every((q, i) => Math.hypot(q[2] - two[i][2], q[3] - two[i][3]) < 0.5);
      window.gText = old; TR.anns = keep; const f = gFrame(G, 60, 40), k = gTextFit(G, 60, 40, f.right, f.up); out.fit = k.map(v => +v.toFixed(2)); out.flat = +(f.py / f.px).toFixed(2); out.top = gTextFit(Object.assign({}, G, { real: false }), 60, 40, f.right, f.up); return out;
    });
    check('numbers on the grass never lie on each other', nums.n >= 6 && nums.hits === 0 && nums.two === 2 && nums.twoHit === 0, JSON.stringify(nums));
    check('… and stay where they are from one picture to the next', nums.steady);
    check('letters on the grass are set taller as far as the camera squashes them', nums.flat < 0.66 ? nums.fit[1] > 1.05 && Math.abs(nums.fit[0] * nums.fit[1] - 1) < 0.02 && nums.top[0] === 1 : nums.fit[1] >= 0.75, JSON.stringify([nums.flat, nums.fit]));

    // made on a paused picture: there at once, wherever between two milliseconds the video stands
    check('a graphic made on a paused picture is there at once', await h.ev(async () => { const keep = TR.anns, out = []; for (const t of [3.0007, 3.2003, 3.40049, 3.6]) { video.currentTime = t; await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); setTimeout(f, 2000); }); TR.anns = []; const a = annAdd({ type: 'ring', tracks: [TR.tracks[0].id] }); out.push(annActive(video.currentTime).includes(a) && a.t0 <= video.currentTime); } TR.anns = keep; video.currentTime = 3; await new Promise(r => setTimeout(r, 400)); return out.every(Boolean); }));

    // ---- what they say
    const say = await h.ev(() => {
      const t = video.currentTime, tk = TR.tracks.find(k => k.playerId), a = { id: 'q', type: 'card', tracks: [tk.id], opt: {}, t0: t - 1, t1: t + 3 }, S = { a, t, tk, G: annGround(t, 1280, 720) }, E = swEleven('Home'), sc = swScore({}, t), man = swScore({ text: '2-1' }, t), rows = swStatRows(t, true, 6);
      return { rows: swCardRows(S), form: E.form, names: E.list.map(o => surname(o.p.name)), sc: [sc.h, sc.a, sc.team], man: [man.h, man.a], stats: rows.map(r => [r.name, Math.round(r.h), Math.round(r.a)]), short: [swShort('Chelsea FC'), swShort('AFC Wimbledon'), swShort('Barnet')] };
    });
    check('card: his tags with the successful ones', say.rows.some(r => r[0] === 'Pass' && r[1] === '5/6') && say.rows.some(r => r[0] === 'Shot'), JSON.stringify(say.rows));
    check('line-up: 4-3-3 with the surnames', say.form === '4-3-3' && say.names.includes('van Dijk') && say.names.includes('Mac Allister'), say.form + ' ' + say.names.join(', '));
    check('score from the Goal tag, or written by hand', say.sc[0] === 1 && say.sc[1] === 0 && say.sc[2] === 'Home' && say.man.join() === '2,1', JSON.stringify([say.sc, say.man]));
    check('match stats: passes of both teams', say.stats.some(r => r[0] === 'Pass' && r[1] === 6 && r[2] === 9), JSON.stringify(say.stats)); check('three letters', say.short.join() === 'CHE,WIM,BAR', say.short.join());
    const tac = await h.ev(() => { const L = [], mk = (x, y, team) => ({ m: [x, y], team }), H = [[20, 10], [21, 26], [20, 42], [22, 58], [36, 18], [37, 34], [36, 50], [52, 14], [54, 34], [52, 54]].map(p => mk(p[0], p[1], 'Home')); const U = swUnits(H, 0, 0); L.push(U.map(u => u.ps.length).join('-')); const M = swMarking([mk(70, 30, 'Home'), mk(80, 60, 'Home'), mk(71, 31, 'Away'), mk(74, 58, 'Away')], 'Away', 105, 'all', 105); L.push(M.map(m => m.st).sort().join()); return L; });
    check('units: 4-3-3 read from the places', tac[0] === '4-3-3', tac[0]); check('marking: one marked, one free', tac[1] === 'free,marked', tac[1]);

    // ---- made with the palette
    await h.ev(() => { TR.anns = []; annSetTool('score'); }); check('🆚 one scoreboard for the whole video', await h.ev(() => { const a = TR.anns[0]; annSetTool('score'); return TR.anns.length === 1 && a.type === 'score' && a.t0 === 0 && a.t1 > video.duration - 1; }));
    const g2s1 = (x, y) => h.ev(([x, y]) => { const q = annImg(annGeo(video.currentTime), x, y), r = annView.getBoundingClientRect(); return [r.left + q[0] * r.width, r.top + q[1] * r.height]; }, [x, y]);
    await h.ev(() => annSetTool('pen')); { const P = [[56, 36], [60, 40], [66, 41], [72, 38]]; for (let i = 0; i < P.length; i++) { const [x, y] = await g2s1(...P[i]); if (i) await page.mouse.move(x, y, { steps: 5 }); else { await page.mouse.move(x, y); await page.mouse.down(); } } await page.mouse.up(); await h.wait(200); }
    const pen = await h.ev(() => { const a = TR.anns.find(x => x.type === 'pen'); return a && { n: a.pts.length, a: a.pts[0].m, b: a.pts[a.pts.length - 1].m }; }); check('✏ the pen writes on the grass where the mouse was', pen && pen.n >= 6 && Math.hypot(pen.a[0] - 56, pen.a[1] - 36) < 1 && Math.hypot(pen.b[0] - 72, pen.b[1] - 38) < 1, JSON.stringify(pen));
    // ---- 2D and 3D
    check('2D pitch: every kind on the grass is drawn', await h.ev(() => { const t = video.currentTime, home = TR.tracks.filter(k => k.team === 'Home').map(k => k.id), keep = TR.anns; const L = [['trail', { tracks: [home[2]] }], ['card', { tracks: [home[0]] }], ['gtext', { text: 'Hi', pt: { m: [50, 30] } }], ['heat', { tracks: [home[2]] }], ['units', { team: 'Home' }], ['marking', { team: 'Away' }], ['packing', { tracks: [home[0], home[3]] }], ['pen', { pts: [{ m: [50, 30] }, { m: [55, 35] }] }]].filter(([k, o]) => { TR.anns = [Object.assign({ id: 'd', type: k, tracks: [], text: '', color: '#ffd23b', t0: t - 1, t1: t + 3 }, o)]; return annSvg(t).length < 60; }); TR.anns = keep; return L.length === 0 ? true : L.map(x => x[0]).join(); }) === true);
    const d3 = await h.ev(async () => { const t = video.currentTime, home = TR.tracks.filter(k => k.team === 'Home').map(k => k.id); TR.anns = [{ type: 'units', team: 'Home' }, { type: 'score' }, { type: 'pen', pts: [{ m: [50, 30] }, { m: [60, 36] }] }, { type: 'card', tracks: [home[0]] }, { type: 'marking', team: 'Away' }].map((a, i) => Object.assign({ id: 'e' + i, tracks: [], text: '', color: '#ffd23b', t0: t - 1, t1: t + 3 }, a)); await v3Open(); await new Promise(r => setTimeout(r, 2500)); const ok = V3.open; const c = $('#p3hud'); let n = 0; if (c.width) { const d = c.getContext('2d').getImageData(0, 0, c.width, Math.round(c.height * 0.2)).data; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; } v3Close(); return { ok, n }; });
    check('3D view with them: the scoreboard stands in its picture', d3.ok && d3.n > 200, JSON.stringify(d3));

    // ---- 🎤 show mode
    await h.ev(() => { TR.anns = []; annChanged(); annClose(); dirty = false; showOpen({ noFull: true }); }); await h.wait(500);
    check('show: the picture fills the window, the palette is away', await h.ev(() => { const r = $('#videoWrap').getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height >= innerHeight - 1 && $('#annBar').offsetParent === null && !$('#showDock').classList.contains('hidden'); }));
    const who = await h.ev(() => { const t = video.currentTime, r = annView.getBoundingClientRect(), d = $('#showDock').getBoundingClientRect(), k = TR.tracks.filter(k => k.kind === 'player').map(k => ({ id: k.id, p: annPos(k, t) })).filter(o => o.p && r.top + o.p.y * r.height < d.top - 40).sort((a, b) => b.p.y - a.p.y)[0]; return { id: k.id, x: r.left + k.p.x * r.width, y: r.top + k.p.y * r.height - 6 }; });
    await page.mouse.move(who.x, who.y); await h.wait(350); check('the player under the mouse lights up', await h.ev(() => !!Show.hover)); await page.mouse.click(who.x, who.y); await h.wait(200);
    const l1 = await h.ev(() => TR.anns.map(a => [a.type, a.live, a.tracks[0], +(a.t1 - a.t0).toFixed(1)])); check('one click: his ring, for the moment', l1.length === 1 && l1[0][0] === 'ring' && l1[0][1] === true && l1[0][2] === who.id && l1[0][3] === 6, JSON.stringify(l1));
    await page.keyboard.press('2'); await page.mouse.click(who.x, who.y); await h.wait(150); await page.keyboard.press('8'); { const [a, b] = await g2s1(64, 34), [c, d] = await g2s1(70, 34); await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(c, d, { steps: 5 }); await page.mouse.up(); await h.wait(250); }
    check('keys choose the tools; a circle without a question', await h.ev(() => TR.anns.map(a => a.type).join() === 'ring,spot,zone' && !Dlg.isOpen()), await h.ev(() => TR.anns.map(a => a.type).join()));
    await page.keyboard.press('z'); await h.wait(600); check('Z takes the last one back', await h.ev(() => TR.anns.length === 2)); check('the tag hotkeys rest', await h.ev(() => { const n = events.length; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true })); return events.length === n; }));
    await page.keyboard.press('l'); await page.mouse.move(who.x + 60, who.y - 60, { steps: 8 }); check('the laser follows the mouse', await h.ev(() => Show.laser.length > 2));
    await page.keyboard.press(' '); await h.wait(500); check('Space plays', await h.ev(() => !video.paused)); await page.keyboard.press(' '); await h.wait(150); await page.keyboard.press('c'); await h.wait(650); check('C clears', await h.ev(() => TR.anns.length === 0));
    // 🔍 closer: the picture zooms in on him; a click on the zoomed picture takes the player who is there; on to another one
    { const at = id => h.ev(id => { const p = annPos(annTrack(id), video.currentTime), r = annView.getBoundingClientRect(), z = Ann.zoomed, W = annView.width, H = annView.height; return { x: r.left + (z ? (p.x * W - z.x0) / z.cw : p.x) * r.width, y: r.top + (z ? (p.y * H - z.y0) / z.ch : p.y) * r.height - 6 }; }, id);
      await page.keyboard.press('0'); let m = await at(who.id); await page.mouse.click(m.x, m.y); await h.wait(1200);
      const z1 = await h.ev(() => Ann.zoomed && { f: +Ann.zoomed.f.toFixed(2), n: showLive().length, tool: Ann.tool }); check('🔍 closer: zoomed in while its tool is still in the hand', z1 && z1.f === 2 && z1.n === 1 && z1.tool === 'zoom', JSON.stringify(z1));
      const o = await h.ev(id => { const r = annView.getBoundingClientRect(), z = Ann.zoomed, W = annView.width, H = annView.height, top = $('#showDock').getBoundingClientRect().top, t = video.currentTime, L = TR.tracks.filter(k => k.kind === 'player' && k.id !== id).map(k => ({ id: k.id, p: annPos(k, t) })).filter(q => q.p).map(q => ({ id: q.id, u: (q.p.x * W - z.x0) / z.cw, v: (q.p.y * H - z.y0) / z.ch })).filter(q => q.u > 0.05 && q.u < 0.95 && q.v > 0.08 && r.top + q.v * r.height < top - 30).sort((a, b) => a.v - b.v); return L[0] && L[0].id; }, who.id);
      await page.keyboard.press('1'); m = await at(o); await page.mouse.click(m.x, m.y); await h.wait(300); check('… a click on the zoomed picture finds the player there', await h.ev(id => { const a = TR.anns.find(x => x.type === 'ring'); return !!a && a.tracks[0] === id; }, o));
      await page.keyboard.press('0'); m = await at(o); await page.mouse.click(m.x, m.y); await h.wait(1200); const z2 = await h.ev(id => { const z = Ann.zoomed, p = annPos(annTrack(id), video.currentTime); return z && { n: TR.anns.filter(a => a.type === 'zoom').length, f: +z.f.toFixed(2), on: z.a.tracks[0] === id, u: +((p.x * annView.width - z.x0) / z.cw).toFixed(2) }; }, o); check('… and straight over to him', z2 && z2.n === 1 && z2.on && z2.f === 2 && z2.u > 0.1 && z2.u < 0.9, JSON.stringify(z2)); await h.shot('/tmp/look/t30_closer.jpg');
      await page.keyboard.press('c'); await h.wait(700); check('… and out again', await h.ev(() => !Ann.zoomed && TR.anns.length === 0)); }
    await page.keyboard.press('1'); const w2 = await h.ev(id => { const p = annPos(annTrack(id), video.currentTime), r = annView.getBoundingClientRect(); return { x: r.left + p.x * r.width, y: r.top + p.y * r.height - 6 }; }, who.id); await page.mouse.click(w2.x, w2.y); await h.wait(200); check('what is made in the show is only for the moment', await h.ev(() => TR.anns.length === 1 && TR.anns[0].live === true), await h.ev(() => JSON.stringify(TR.anns.map(a => [a.type, a.live]))));
    await page.keyboard.press('Escape'); await h.waitFor(() => Dlg.isOpen(), 4000); check('leaving asks whether to keep them', await h.ev(() => /You made/.test($('#dlgBody').textContent))); await h.ev(() => [...document.querySelectorAll('#dlgFoot button')].find(b => /Keep/.test(b.textContent)).click()); await h.wait(400);
    check('kept: an ordinary annotation of the project', await h.ev(() => TR.anns.length === 1 && !TR.anns[0].live && dirty === true && !Show.on && !document.body.classList.contains('showmode')));
    // with a playlist: wait at the end of a clip, go on with Space
    await h.ev(() => { events.forEach((e, i) => { e.start = i ? 5 : 1; e.end = i ? 6 : 1.8; }); PL.excluded.clear(); $('#plTitle').checked = false; $('#plSting').checked = false; const L = sortedEvents().slice(0, 2); L[0].start = 1; L[0].end = 1.8; L[1].start = 5; L[1].end = 5.8; showOpen({ noFull: true }); startPlaylist(L, 0); });
    check('playlist in the show: it waits at the end of the clip', await h.waitFor(() => PL.hold && video.paused && PL.idx === 0, 8000)); await page.keyboard.press(' '); check('Space: the next clip', await h.waitFor(() => PL.idx === 1 && video.currentTime > 4.9, 5000)); await h.ev(() => showClose()); await h.wait(300);
    // ---- in the project file
    const f = await h.ev(async () => { TR.anns = [{ id: 'a', type: 'units', team: 'Home', tracks: [], t0: 1, t1: 3, text: '', color: '#fff' }, { id: 'b', type: 'ring', live: true, tracks: [], t0: 1, t1: 3, text: '', color: '#fff' }]; await writeProjectFile(true); return project.file; });
    await h.ev(f => openProjectFile(f), f); await h.waitFor(() => hasVideo() && video.readyState >= 2, 15000); check('saved and opened again; what was only for the show is gone', await h.ev(() => TR.anns.length === 1 && TR.anns[0].type === 'units'));
    check('typed: “units home”, “trail of …”, “freeze”', await h.ev(() => { annOpen(); const a = annCommand('units home'), c = annCommand('freeze'); return !!(a && a.ok && c && c.ok); }));
    // 5.0.1: the ⚙ style and the ☰ list are really to be seen (they were cut off by the palette)
    await h.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); video.pause(); if (!Ann.on) annOpen(); annSetTool(null); const a = annAdd({ type: 'arrow', tracks: [], pts: [{ m: [40, 30] }, { m: [50, 34] }], text: '' }); annSelect(a.id); }); await h.wait(200);
    const seen = sel => h.ev(s => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(), t = r && r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(t && (t === e || e.contains(t))); }, sel);
    await h.ev(() => $('#annSelStyle').click()); await h.wait(200); check('⚙ style: its options can be seen and clicked', await seen('#annPop select[data-aopt=style]') && await seen('#annPop #aoClose'));
    await h.ev(() => $('#aoClose').click()); await h.ev(() => $('#annList').click()); await h.wait(200); check('☰ the list of the graphics too', await seen('#annPop [data-ajump]')); await h.ev(() => $('#annPop').classList.add('hidden'));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
