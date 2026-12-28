// 3.7: zone shapes (as in LiveTag) – rectangle, circle, triangle, diamond, hexagon, polygon, free; drawn with the
// mouse on the video, edited with their handles, style options, without a calibration, 2D pitch and 3D
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj21' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      const pts = pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; });
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pts, H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3.0;
    }, { H: calH });
    await h.wait(900);
    await h.ev(() => annOpen()); await h.wait(300);
    // pitch metres → a point on the screen (and back)
    const at = async (X, Y) => h.ev(([X, Y]) => { const t = video.currentTime, G = annGround(t, annView.width, annView.height), s = g2s(G, X, Y), r = annView.getBoundingClientRect(); return { x: r.left + s[0] * r.width / annView.width, y: r.top + s[1] * r.height / annView.height }; }, [X, Y]);
    const answer = async (text) => { const ok = await h.waitFor(() => Dlg.isOpen(), 4000); if (ok) { await page.fill('#dlgBody input', text); await page.click('#dlgFoot .primary'); await h.wait(300); } return ok; };
    const drag = async (A, B, steps = 12) => { await page.mouse.move(A.x, A.y); await page.mouse.down(); await page.mouse.move(B.x, B.y, { steps }); await page.mouse.up(); await h.wait(250); };
    const click = async (P) => { await page.mouse.click(P.x, P.y); await h.wait(150); };
    const last = () => h.ev(() => { const a = TR.anns[TR.anns.length - 1]; return a ? JSON.parse(JSON.stringify({ id: a.id, type: a.type, shape: a.shape, zone: a.zone, img: a.img, poly: a.poly, ipoly: a.ipoly, text: a.text })) : null; });
    const near = (a, b, tol = 0.35) => a && b && a.length === b.length && a.every((v, i) => Array.isArray(v) ? near(v, b[i], tol) : Math.abs(v - b[i]) <= tol);

    // the shape buttons
    const nb = await h.ev(() => $$('#annBar [data-zshape]').length);
    check('8 zone shapes in the palette (4.2: + rounded box)', nb === 8, nb);
    await h.ev(() => annToolPage('zone')); await page.click('[data-zshape=ellipse]'); await h.wait(200);
    const st = await h.ev(() => ({ tool: Ann.tool, sh: Ann.zshape, on: $('#annBar [data-zshape=ellipse]').classList.contains('on'), icon: $('#annBar [data-ann=zone] span').textContent, hint: $('#annHint').textContent }));
    check('a shape button picks the zone tool with that shape', st.tool === 'zone' && st.sh === 'ellipse' && st.on && st.icon === '○' && /middle/.test(st.hint), JSON.stringify(st));

    // ▭ rectangle
    await page.click('[data-zshape=rect]'); await h.wait(150);
    await drag(await at(56, 30), await at(72, 46));
    check('rectangle: dialog', await answer('1'));
    let z = await last();
    check('rectangle from corner to corner (metres)', z && z.shape === 'rect' && near(z.zone, [56, 30, 72, 46]) && z.text === '1', JSON.stringify(z));
    // ◯ circle: middle, out to the edge
    await page.click('[data-zshape=ellipse]'); await h.wait(150);
    await drag(await at(64, 38), await at(70, 38));
    await answer('Space'); z = await last();
    check('circle: middle + radius (6 m)', z && z.shape === 'ellipse' && near(z.zone, [58, 32, 70, 44]), JSON.stringify(z));
    // △ triangle: three clicks
    await page.click('[data-zshape=tri]'); await h.wait(150);
    for (const p of [[52, 48], [64, 30], [76, 47]]) await click(await at(...p));
    await answer(''); z = await last();
    check('triangle: three clicks', z && z.shape === 'tri' && near(z.poly, [[52, 48], [64, 30], [76, 47]]), JSON.stringify(z));
    // ◇ diamond, ⬡ hexagon: across their box
    await page.click('[data-zshape=diamond]'); await h.wait(150);
    await drag(await at(54, 30), await at(76, 50)); await answer('Zone 14'); z = await last();
    check('diamond across its box', z && z.shape === 'diamond' && near(z.zone, [54, 30, 76, 50]), JSON.stringify(z));
    await page.click('[data-zshape=hex]'); await h.wait(150);
    await drag(await at(75, 48), await at(55, 32)); await answer('2'); z = await last();
    check('hexagon across its box (dragged backwards)', z && z.shape === 'hex' && near(z.zone, [55, 32, 75, 48]), JSON.stringify(z));
    // ⬠ polygon: clicks, Backspace takes one back, Enter finishes
    await page.click('[data-zshape=poly]'); await h.wait(150);
    for (const p of [[50, 44], [58, 30], [99, 10]]) await click(await at(...p));
    await page.keyboard.press('Backspace'); await h.wait(100);
    for (const p of [[70, 29], [78, 40], [66, 52]]) await click(await at(...p));
    const prev = await h.ev(() => Ann.zpts && Ann.zpts.length);
    await page.keyboard.press('Enter'); await answer('Overload'); z = await last();
    check('polygon: clicks, Backspace, Enter', prev === 5 && z && z.shape === 'poly' && near(z.poly, [[50, 44], [58, 30], [70, 29], [78, 40], [66, 52]]), JSON.stringify({ prev, z }));
    // closed by clicking its first corner
    for (const p of [[58, 52], [66, 52], [66, 58], [58, 58]]) await click(await at(...p));
    await click(await at(58.15, 52.1)); await answer(''); z = await last();
    check('polygon closed on its first corner', z && z.shape === 'poly' && z.poly && z.poly.length === 4, JSON.stringify(z));
    // ✎ free outline
    await page.click('[data-zshape=free]'); await h.wait(150);
    const ring = []; for (let i = 0; i <= 28; i++) { const an = i / 28 * Math.PI * 2; ring.push(await at(63 + Math.cos(an) * 8, 38 + Math.sin(an) * 8)); }
    await page.mouse.move(ring[0].x, ring[0].y); await page.mouse.down(); for (const p of ring) await page.mouse.move(p.x, p.y, { steps: 3 }); 
    const fp = await h.ev(() => Ann.drag && Ann.drag.path ? Ann.drag.path.length : -1);
    await page.mouse.up(); await h.wait(250);
    const fok = await answer('Press'); z = await last(); if (!fok) console.log('free: path', fp, 'tool', await h.ev(() => [Ann.tool, Ann.zshape, Dlg.isOpen()]));
    const fa = await h.ev(id => annPolyArea(annById(id).poly), z && z.id);
    check('free outline (area ≈ π·8²)', z && z.shape === 'free' && z.poly.length >= 6 && z.poly.length < 40 && Math.abs(fa - Math.PI * 64) < Math.PI * 64 * 0.2, JSON.stringify({ n: z && z.poly.length, fa }));
    // too small, and above the grass: nothing added
    const n0 = await h.ev(() => TR.anns.length);
    await page.click('[data-zshape=rect]'); await h.wait(150);
    const p0 = await at(60, 60); await drag(p0, { x: p0.x + 3, y: p0.y + 2 });
    const sky = await h.ev(() => { const r = annView.getBoundingClientRect(); return { a: { x: r.left + r.width * 0.3, y: r.top + r.height * 0.05 }, b: { x: r.left + r.width * 0.5, y: r.top + r.height * 0.4 } }; });
    await drag(sky.a, sky.b);
    const n1 = await h.ev(() => ({ n: TR.anns.length, dlg: Dlg.isOpen() }));
    check('no zone from a tiny drag or from the stands', n1.n === n0 && !n1.dlg, JSON.stringify({ n0, n1 }));
    await h.ev(() => annSetTool(null)); await h.wait(300);

    // every zone is drawn and can be clicked; handles per shape
    const hs = await h.ev(() => TR.anns.filter(a => a.type === 'zone').map(a => { const hh = Ann.hits.find(x => x.id === a.id); return [a.shape, hh ? hh.shapes.some(s => s.k === 'poly') : false, hh && hh.handles ? hh.handles.length : -1]; }));
    check('every zone is drawn (clickable outline)', hs.length === 8 && hs.every(x => x[1]), JSON.stringify(hs));
    // select the triangle, drag its first corner, then move it
    const tri = await h.ev(() => TR.anns.find(a => a.shape === 'tri').id);
    await h.ev(id => annSelect(id), tri); await h.wait(250);
    const sel = await h.ev(id => ({ sel: Ann.sel === id, handles: (Ann.hits.find(x => x.id === id) || {}).handles }), tri);
    check('triangle selected: a handle on each corner', sel.sel && sel.handles && sel.handles.length === 3, JSON.stringify(sel));
    await drag(await at(52, 48), await at(50, 52));
    let tp = await h.ev(id => annById(id).poly, tri);
    check('dragging a corner moves that corner only', near(tp, [[50, 52], [64, 30], [76, 47]]), JSON.stringify(tp));
    await drag(await at(64, 42), await at(66, 41));
    tp = await h.ev(id => annById(id).poly, tri);
    check('dragging inside moves the whole triangle', near(tp, [[52, 51], [66, 29], [78, 46]], 0.45), JSON.stringify(tp));
    // the circle: its right side handle makes it oval
    const cid = await h.ev(() => TR.anns.find(a => a.shape === 'ellipse').id);
    await h.ev(id => annSelect(id), cid); await h.wait(250);
    const ch = await h.ev(id => (Ann.hits.find(x => x.id === id) || {}).handles, cid);
    await drag(await at(70, 38), await at(74, 38));
    const cz = await h.ev(id => annById(id).zone, cid);
    check('circle: 4 side handles, the right one makes it oval', ch && ch.length === 4 && near(cz, [58, 32, 74, 44]), JSON.stringify({ n: ch && ch.length, cz }));
    await h.ev(() => annSelect(null));

    // style: the shape of a box zone can be changed; a triangle keeps its points; walls, sizes, edges, outline only
    const sty = await h.ev(() => {
      const r = TR.anns.find(a => a.shape === 'rect'), t = TR.anns.find(a => a.shape === 'tri');
      annStylePop(r); const sel = $('#annPop [data-aopt="shape"]'); const had = !!sel; if (sel) { sel.value = 'hex'; sel.onchange(); }
      annStylePop(t); const triHas = !!$('#annPop [data-aopt="shape"]'); $('#annPop').classList.add('hidden');
      return { had, now: r.shape, triHas };
    });
    check('⚙ shape of a box zone (rectangle → hexagon); not for a triangle', sty.had && sty.now === 'hex' && !sty.triHas, JSON.stringify(sty));
    const px = await h.ev(async () => {
      await document.fonts.ready;
      const t = video.currentTime, W = 1920, H = 1080, keep = TR.anns;
      const draw = (o, opt) => { TR.anns = [Object.assign({ id: 'q', type: 'zone', t0: t - 1, t1: t + 3, color: '#ffd23b', text: '', tracks: [] }, o, { opt })]; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); drawAnnotations(x, W, H, t, {}); const d = x.getImageData(0, 0, W, H).data; let n = 0, w = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 30) { n++; if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) w++; } } return { n, w }; };
      const poly = { shape: 'poly', poly: [[50, 44], [58, 30], [70, 29], [78, 40], [66, 52]] };
      const r = { plain: draw(poly, {}), wall: draw(poly, { wall: true }), sizes: draw(poly, { lengths: true }), noEdge: draw(poly, { edge: 'none' }), dashed: draw(poly, { edge: 'dashed' }), outline: draw(poly, { area: 'none' }), circle: draw({ shape: 'ellipse', zone: [58, 32, 70, 44] }, { lengths: true }), free: draw({ shape: 'free', poly: [[60, 30], [68, 31], [72, 38], [68, 45], [58, 46], [54, 39], [57, 32]] }, { lengths: true }) };
      TR.anns = keep; return r;
    });
    check('wall on the edge adds a see-through wall', px.wall.n > px.plain.n * 1.15, JSON.stringify([px.plain, px.wall]));
    check('sizes painted in metres', px.sizes.w > px.plain.w + 150 && px.circle.w > 150 && px.free.w > 80, JSON.stringify([px.plain.w, px.sizes.w, px.circle.w, px.free.w]));
    check('edge: none / dashed / outline only', px.noEdge.n < px.plain.n && px.dashed.n < px.plain.n && px.outline.n < px.plain.n * 0.6 && px.outline.n > 500, JSON.stringify([px.plain.n, px.noEdge.n, px.dashed.n, px.outline.n]));

    // the 2D pitch shows every shape; 3D builds them
    await page.click('#btn2D'); await h.wait(600);
    const svg = await h.ev(() => { const s = annSvg(video.currentTime); return { poly: (s.match(/<polygon /g) || []).length, txt: /Overload/.test(s) && /Press/.test(s) }; });
    check('2D pitch: every zone shape', svg.poly >= 8 * 2 && svg.txt, JSON.stringify(svg));
    await page.click('#p2close');
    // 3.8: every shape is painted into the 3D ground picture (hit shapes), the wall stands up as a mesh
    const g3 = await h.ev(async () => { await v3Load(); if (!V3.fx) V3.fx = new V3.T.Group(); const zs = TR.anns.filter(a => a.type === 'zone'); a3PaintGround(zs, video.currentTime, video.currentTime); const painted = zs.filter(a => (A3.hits || []).some(x => x.id === a.id)).length; let walls = 0, bad = []; zs.forEach(a => { const keep = a.opt; a.opt = Object.assign({}, a.opt, { wall: true }); const o = a3Build(a); if (o.parts.wall && o.parts.wall.geometry.attributes.position.count > 2) walls++; else bad.push(a.shape); a3Dispose(o); a.opt = keep; }); return { n: zs.length, painted, walls, bad }; });
    check('3D: every shape painted on the grass, with a wall when asked', g3.painted === 8 && g3.walls === 8, JSON.stringify(g3));

    // without a calibration: a circle in the picture stays round on the screen
    const nc = await h.ev(() => { const keep = TR.cals; TR.cals = []; return keep.length; });
    await page.click('[data-zshape=ellipse]'); await h.wait(150);
    const c0 = await h.ev(() => { const r = annView.getBoundingClientRect(); return { a: { x: r.left + r.width * 0.5, y: r.top + r.height * 0.6 }, b: { x: r.left + r.width * 0.5 + 80, y: r.top + r.height * 0.6 } }; });
    await drag(c0.a, c0.b); await answer(''); z = await last();
    const round = await h.ev(id => { const a = annById(id), r = annView.getBoundingClientRect(); return a && a.img ? [(a.img[2] - a.img[0]) * r.width, (a.img[3] - a.img[1]) * r.height] : null; }, z && z.id);
    check('no calibration: a circle in the picture, round on the screen', z && z.shape === 'ellipse' && z.img && round && Math.abs(round[0] - round[1]) < 4 && Math.abs(round[0] - 160) < 8, JSON.stringify({ z, round }));
    await h.ev(() => annSetTool(null)); await h.wait(300);
    const drawnImg = await h.ev(id => !!Ann.hits.find(x => x.id === id), z && z.id);
    check('…and it is drawn', drawnImg);
    await h.shot('/tmp/look/t21_live.jpg');
    // undo takes the last zone back
    const nU = await h.ev(() => TR.anns.length); await page.keyboard.press('Control+z'); await h.wait(300);
    check('Ctrl+Z takes a zone back', await h.ev(n => TR.anns.length === n - 1, nU));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
