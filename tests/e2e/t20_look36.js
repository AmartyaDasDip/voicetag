// 3.6: the broadcast look – fonts, the ground renderer in perspective, painted distances, offside shade and wall,
// focus grey, team shape and caption from the palette, old projects' options, speed, saved video
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj20' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      const pts = pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; });
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pts, H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3.0;
    }, { H: calH });
    await h.wait(900);

    // --- fonts (served by the app with the right type, really used)
    const fonts = await h.ev(async () => {
      const list = ['400 40px "TQ Michroma"', '500 40px "TQ Barlow"', '700 40px "TQ Barlow"', '600 40px "TQ Barlow Condensed"', '700 40px "TQ Barlow Condensed"'];
      await Promise.all(list.map(f => document.fonts.load(f)));
      const loaded = [...document.fonts].filter(f => /^"?TQ /.test(f.family) && f.status === 'loaded').length;
      const c = document.createElement('canvas').getContext('2d'), w = f => { c.font = f; return c.measureText('18.4m 1234').width; };
      return { loaded, mich: Math.round(w('400 40px "TQ Michroma"')), sans: Math.round(w('400 40px sans-serif')), cond: Math.round(w('700 40px "TQ Barlow Condensed"')) };
    });
    check('broadcast fonts load and are used', fonts.loaded >= 5 && Math.abs(fonts.mich - fonts.sans) > 20 && Math.abs(fonts.cond - fonts.sans) > 10, JSON.stringify(fonts));

    // --- players of this picture as tracks (two teams)
    await h.ev(() => { annOpen(); annSetTool('ring'); });
    check('boxes found', await h.waitFor(() => pickBoxes().length > 10, 40000));
    const ids = await h.ev(() => {
      const t = video.currentTime, boxes = pickBoxes().slice().sort((a, b) => b.h - a.h).filter(b => b.y > 0.2 && b.y < 0.85);
      const tks = boxes.slice(0, 10).map((b, i) => { const tm = pickTeamGuess(b.shirt); const tk = newTrack({ team: tm === 'Neutral' ? 'Home' : tm, label: 'P' + (i + 1) }); const [x, y] = pickFeet(b); [-1.2, -0.6, 0, 0.6, 1.2].forEach(d => setPoint(tk, t + d, { x: x + d * 0.01, y: y - d * 0.003, src: 'manual' })); return tk; });
      annSetTool(null); return tks.map(tk => tk.id);
    });
    const R = await h.ev(async (ids) => {
      await document.fonts.ready;
      const t = video.currentTime, W = 1920, H = 1080, G = annGround(t, W, H), tk = i => annTrack(ids[i]);
      const draw = (anns, o = {}) => {
        TR.anns = anns.map((a, i) => Object.assign({ id: 'x' + i, t0: t - 1.5, t1: t + 2, color: '#ffd23b', text: '', tracks: [] }, a));
        const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
        if (o.base) x.drawImage(video, 0, 0, W, H);
        const t0 = performance.now(); drawAnnotations(x, W, H, t, { frame: o.frame ? video : null }); const ms = performance.now() - t0;
        return { c, x, ms, px: (X, Y) => x.getImageData(Math.round(X), Math.round(Y), 1, 1).data };
      };
      const stats = (r, rect) => { const [x0, y0, w, h] = rect || [0, 0, W, H], d = r.x.getImageData(x0, y0, w, h).data; let n = 0, white = 0, bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 40) { n++; const p = i / 4, X = p % w, Y = (p / w) | 0; if (X < bx0) bx0 = X; if (X > bx1) bx1 = X; if (Y < by0) by0 = Y; if (Y > by1) by1 = Y; if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) white++; } } return { n, white, w: bx1 - bx0 + 1, h: by1 - by0 + 1 }; };
      const out = {};
      // a ring: an ellipse in perspective, drawn quickly (with the players keyed in front)
      let r = draw([{ type: 'ring', tracks: [ids[5]] }]); const s1 = stats(r); out.ring = { w: s1.w, h: s1.h, n: s1.n };
      draw([{ type: 'ring', tracks: [ids[5]] }], { frame: true }); r = draw([{ type: 'ring', tracks: [ids[5]] }], { frame: true }); out.ringMs = Math.round(r.ms);   // the first one also makes the layers and the mask of the pitch lines
      // a line through three players with the gaps painted on the grass (and without)
      const ch = [ids[7], ids[6], ids[5]];
      const on = stats(draw([{ type: 'chain', tracks: ch }])), off = stats(draw([{ type: 'chain', tracks: ch, opt: { labels: false } }]));
      out.chain = { on: on.white, off: off.white, n: on.n };
      r = draw([{ type: 'chain', tracks: ch }], { frame: true }); out.chainMs = Math.round(r.ms);
      // offside: the line of the second-last defender, a wall standing on it, the space behind it shaded, fading to goal
      const team = tk(5).team, oa = { type: 'offside', team, color: '#ff7a1a' };
      r = draw([oa]); const o = annOffside(TR.anns[0], t);
      if (o) {
        const dir = Math.sign(o.goal - o.x) || 1, near = g2s(G, o.x + dir * 4, 34), far = g2s(G, o.x + dir * 0.7 * Math.abs(o.goal - o.x), 34), foot = g2s(G, o.x, 34), u = gUpScale(G, o.x, 34);
        out.off = { x: +o.x.toFixed(1), goal: o.goal, near: near && r.px(near[0], near[1])[3], far: far && r.px(far[0], far[1])[3], wall: foot && u && r.px(foot[0], foot[1] - u * 1.2)[3], before: (() => { const q = g2s(G, o.x - dir * 6, 34); return q && r.px(q[0], q[1])[3]; })() };
      }
      // zone with focus: the rest of the picture turns grey, the zone keeps its colour
      const zr = draw([{ type: 'zone', zone: [56, 30, 72, 46], text: '1', color: '#2ecc71', opt: { focus: true } }], { base: true, frame: true });
      const outP = g2s(G, 40, 60), inP = g2s(G, 58.2, 44.6);
      const raw = document.createElement('canvas'); raw.width = W; raw.height = H; const rx = raw.getContext('2d'); rx.drawImage(video, 0, 0, W, H);
      const before = rx.getImageData(Math.round(outP[0]), Math.round(outP[1]), 1, 1).data, after = zr.px(outP[0], outP[1]), inside = zr.px(inP[0], inP[1]);
      out.focus = { before: [before[0], before[1], before[2]], after: [after[0], after[1], after[2]], inside: [inside[0], inside[1], inside[2]], ms: Math.round(zr.ms) };
      // team shape: block of the team, length and width
      const sh = stats(draw([{ type: 'shape', team }])); out.shape = sh.n;
      // caption: a lower third, bottom left
      r = draw([{ type: 'caption', text: 'Build-up | Through the middle', color: '#d62b2b' }]); out.caption = { all: stats(r).n, corner: stats(r, [0, Math.round(H * 0.7), Math.round(W * 0.45), Math.round(H * 0.3)]).n };
      // run with its head, ghost, vision, spot, label, speed, lens, highlight, arrows: all draw
      const kinds = [{ type: 'run', tracks: [ids[6]] }, { type: 'ghost', tracks: [ids[6]], pt: { m: [66, 50] } }, { type: 'vision', tracks: [ids[5]], pt: { m: [58, 30] } }, { type: 'spot', tracks: [ids[5]] }, { type: 'label', tracks: [ids[4]] }, { type: 'speed', tracks: [ids[8]] }, { type: 'lens', tracks: [ids[3]] }, { type: 'glow', tracks: [ids[2]], text: 'Free man' }, { type: 'arrow', pts: [{ m: [50, 52] }, { m: [66, 44] }], opt: { curve: 0.3 } }, { type: 'arrow', pts: [{ m: [48, 40] }, { m: [68, 30] }], opt: { lift: 3 } }, { type: 'arrow', pts: [{ m: [56, 60] }, { m: [72, 58] }], opt: { style: 'wavy' } }, { type: 'arrow', pts: [{ i: [0.3, 0.62], t: 3 }, { i: [0.5, 0.56], t: 3 }], opt: { pic: 1 } }, { type: 'zone', img: [0.4, 0.55, 0.6, 0.7], opt: { pic: 1 } }];
      out.each = kinds.map(a => { const q = draw([a], { frame: true }); return [a.type + (a.opt ? JSON.stringify(a.opt) : ''), stats(q).n, Math.round(q.ms)]; });
      // without a calibration: the same look on a flat stand-in
      const cals = TR.cals; TR.cals = [];
      out.flat = [stats(draw([{ type: 'ring', tracks: [ids[5]] }])).n, stats(draw([{ type: 'chain', tracks: ch }])).n, annGround(t, W, H).real];
      TR.cals = cals;
      // projects of 3.5: rings on/off were true/false
      out.compat = [annOpt({ type: 'chain', opt: { rings: false } }, 'rings'), annOpt({ type: 'chain', opt: { rings: true } }, 'rings'), annOpt({ type: 'ring' }, 'style'), annOpt({ type: 'link' }, 'rings')];
      TR.anns = [];
      return out;
    }, ids);
    check('a ring lies on the grass in perspective', R.ring.w > R.ring.h * 1.5 && R.ring.n > 150, JSON.stringify(R.ring));
    check('the gaps are painted on the grass', R.chain.on > R.chain.off + 40, JSON.stringify(R.chain));
    check('offside: shade behind the line, fading towards goal', R.off && R.off.near > 25 && R.off.near > (R.off.far || 0) + 8 && !(R.off.before > 10), JSON.stringify(R.off));
    check('offside: a wall stands on the line', R.off && R.off.wall > 20, JSON.stringify(R.off));
    const grey = c => Math.max(...c) - Math.min(...c);
    check('zone focus: the rest of the picture grey, the zone in colour', grey(R.focus.before) > 15 && grey(R.focus.after) < 6 && R.focus.inside[1] > R.focus.inside[0] + 25, JSON.stringify(R.focus));
    check('team shape draws', R.shape > 20000, R.shape);
    check('caption bar bottom left', R.caption.all > 5000 && R.caption.corner >= R.caption.all * 0.95, JSON.stringify(R.caption));
    check('every kind draws', R.each.every(e => e[1] > 150), JSON.stringify(R.each));
    check('fast enough (1080p)', R.ringMs < 60 && R.chainMs < 80 && R.each.every(e => e[2] < 120), JSON.stringify({ ring: R.ringMs, chain: R.chainMs, focus: R.focus.ms, each: R.each.map(e => e[2]) }));
    check('without a calibration: the same look, flat', R.flat[0] > 100 && R.flat[1] > 300 && R.flat[2] === false, JSON.stringify(R.flat));
    check('3.5 projects: rings true/false understood', R.compat[0] === 'none' && R.compat[1] === 'duo' && R.compat[2] === 'holo' && R.compat[3] === 'classic', JSON.stringify(R.compat));

    // --- the palette: Team shape on a player, Caption with its dialog
    await h.ev(() => { annOpen(); }); await h.ev(() => annToolPage('shape')); await page.click('[data-ann=shape]'); await h.wait(300);
    const pp = await h.ev(id => { const r = annView.getBoundingClientRect(), p = annPos(annTrack(id), video.currentTime); return { x: r.left + p.x * r.width, y: r.top + (p.y - 0.02) * r.height, team: annTrack(id).team }; }, ids[5]);
    await page.mouse.click(pp.x, pp.y); await h.wait(500);
    const shp = await h.ev(() => TR.anns.find(a => a.type === 'shape'));
    check('Team shape from the palette', shp && shp.team === pp.team, JSON.stringify(shp && { team: shp.team, want: pp.team }));
    await h.ev(() => annToolPage('caption')); await page.click('[data-ann=caption]'); await h.wait(300);
    const vr = await h.ev(() => { const r = annView.getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.5 }; });
    await page.mouse.click(vr.x, vr.y); await h.wait(400);
    const asked = await h.ev(() => Dlg.isOpen());
    if (asked) { await page.fill('#dlgBody input', 'Pressing | High block'); await page.click('#dlgFoot .primary'); await h.wait(400); }
    const cap = await h.ev(() => TR.anns.find(a => a.type === 'caption'));
    check('Caption from the palette with its dialog', asked && cap && cap.text === 'Pressing | High block', JSON.stringify(cap && cap.text));
    await h.ev(() => annSetTool(null)); await h.wait(300);
    await h.shot('/tmp/look/t20_live.jpg');
    const live = await h.ev(() => { const c = annView, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; });
    check('shown on the live picture', live > 10000, live);
    // the hits: the caption and the shape can be clicked (selected)
    const hits = await h.ev(() => Ann.hits.map(x => (TR.anns.find(a => a.id === x.id) || {}).type));
    check('shape and caption can be selected', hits.includes('shape') && hits.includes('caption'), hits.join());

    // --- saved video with the new look (frames of the video for keying)
    await h.save('/tmp/e2e/proj20/look36.mp4');
    const res = await h.ev(() => annRender(3.0, 4.0, { size: 720, sound: false }));
    check('saved video with the broadcast look', res && res.ok && fs.existsSync(res.file) && fs.statSync(res.file).size > 10000, JSON.stringify(res));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
