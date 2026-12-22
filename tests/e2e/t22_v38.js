// 3.8: zones, shapes, arrows and captions said / typed; the 3D view painted like the video (ground picture, walls,
// callouts, captions), clicking ground annotations in 3D, drawing a triangle, a polygon and a free zone in 3D
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs');
(async () => {
  const h = await launch(); const page = h.page;
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/proj22' }));
    const calH = JSON.parse(fs.readFileSync('/tmp/cal/c0_3.json', 'utf8')).H;
    await h.ev(({ H }) => {
      const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
      const pts = pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; });
      TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pts, H, blend: false, w: 1920, h: 1080 });
      video.pause(); video.currentTime = 3.0;
    }, { H: calH });
    await h.wait(900);
    await h.ev(() => { annOpen(); annSetTool('ring'); });
    check('boxes found', await h.waitFor(() => pickBoxes().length > 10, 40000));
    // players H2…H11 (the home team), standing still
    const ids = await h.ev(() => {
      const boxes = pickBoxes().slice().sort((a, b) => b.h - a.h).filter(b => b.y > 0.2 && b.y < 0.85).slice(0, 10);
      const tks = boxes.map((b, i) => { const tk = newTrack({ team: 'Home', label: 'H' + (i + 2) }); const [x, y] = pickFeet(b); for (let s = 0; s <= 8; s += 0.5) setPoint(tk, s, { x, y, src: 'manual' }); return tk; });
      annSetTool(null); return tks.map(tk => tk.id);
    });
    const say = (txt) => h.ev(txt => { const n0 = TR.anns.length; const snap = { t: curT(), playing: false, rate: 1 }; handleParsed(parseUtterance(txt), () => snap, 'typed'); const a = TR.anns.length > n0 ? TR.anns[TR.anns.length - 1] : null; return a ? JSON.parse(JSON.stringify(a)) : { none: true, log: $('#voiceLog') ? $('#voiceLog').textContent.slice(0, 200) : '' }; }, txt);
    const posOf = (lab) => h.ev(lab => { const tk = TR.tracks.find(k => k.label === lab); const p = annPos(tk, video.currentTime); return p.m; }, lab);
    const near = (a, b, tol = 0.15) => Math.abs(a - b) <= tol;

    // said / typed
    let a = await say('circle around nine'); const p9 = await posOf('H9');
    check('“circle around nine”: a circle of 8 m round him', a.type === 'zone' && a.shape === 'ellipse' && near((a.zone[0] + a.zone[2]) / 2, p9[0], 0.1) && near(a.zone[2] - a.zone[0], 16, 0.25), JSON.stringify({ zone: a.zone, p9 }));
    a = await say('circle nine twelve metres');
    check('“circle nine twelve metres”: radius 12', a.type === 'zone' && near(a.zone[2] - a.zone[0], 24, 0.25), JSON.stringify(a.zone));
    a = await say('triangle nine four seven'); const P = [await posOf('H9'), await posOf('H4'), await posOf('H7')];
    check('“triangle nine four seven”: through their feet', a.type === 'zone' && a.shape === 'tri' && a.poly.length === 3 && P.every(p => a.poly.some(q => near(q[0], p[0], 0.1) && near(q[1], p[1], 0.1))), JSON.stringify({ poly: a.poly, P }));
    a = await say('zone between nine four seven and eleven');
    check('“zone between nine four seven and eleven”: polygon of 4', a.type === 'zone' && a.shape === 'poly' && a.poly.length === 4, JSON.stringify(a.poly));
    a = await say('team shape home');
    check('“team shape home”', a.type === 'shape' && a.team === 'Home', JSON.stringify(a));
    a = await say('arrow nine to four'); const p4 = await posOf('H4');
    check('“arrow nine to four”: from his feet to the other’s', a.type === 'arrow' && near(a.pts[0].m[0], p9[0], 0.1) && near(a.pts[1].m[0], p4[0], 0.1), JSON.stringify(a.pts));
    a = await say('caption Build-up | Through the Middle');
    check('typed caption keeps its capitals', a.type === 'caption' && a.text === 'Build-up | Through the Middle', JSON.stringify(a.text));
    const n0 = await h.ev(() => TR.anns.length);
    a = await say('triangle nine four');
    check('“triangle nine four” is refused (three players)', a.none && await h.ev(n => TR.anns.length === n, n0), JSON.stringify(a));
    const gw = await h.ev(() => { const open = grammarWords(); annClose(); const closed = grammarWords(); annOpen(); return { open: ['circle', 'triangle', 'polygon', 'shape'].every(w => open.includes(w)), closed: ['circle', 'triangle', 'polygon', 'shape'].some(w => closed.includes(w)) }; });
    check('the new words are listened for only with the palette open', gw.open && !gw.closed, JSON.stringify(gw));

    // the 3D view: the grass painted like the video
    await h.ev(() => { TR.anns = TR.anns.filter(x => x.type !== 'caption'); annChanged(); });
    await h.ev(ids => {
      const k = i => ids[i], A = o => Object.assign({ id: 'q' + Math.random().toString(36).slice(2, 7), text: '', tracks: [], t0: 1, t1: 7, color: '#ffd23b' }, o);
      TR.anns.push(A({ type: 'zone', shape: 'poly', poly: [[66, 40], [76, 36], [84, 44], [74, 52]], text: 'Overload', color: '#ff4fd8', opt: { area: 'flat', wall: true } }),
        A({ type: 'offside', team: 'Home', color: '#ff8c1a' }), A({ type: 'label', tracks: [k(4)], color: '#ff8c1a' }), A({ type: 'arrow', pts: [{ m: [50, 40] }, { m: [78, 50] }], color: '#ffffff', opt: { lift: 3 } }),
        A({ type: 'spot', tracks: [k(2)] }), A({ type: 'caption', text: 'Pressing | High block', color: '#d62b2b' }));
      annChanged();
    }, ids);
    await page.click('#btn3D'); await h.wait(4500);
    const g3 = await h.ev(() => {
      const t0 = performance.now(); v3Anns(video.currentTime); const ms = performance.now() - t0;
      const gr = A3.ground, c = gr && gr.c, d = c ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : [];
      let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 30) n++;
      const parts = [...A3.objs.values()].map(o => [o.a.type, Object.keys(o.parts).join('+'), !!o.label]);
      return { ms: Math.round(ms), vis: !!(gr && gr.mesh.visible), w: c && c.width, h: c && c.height, n, hits: A3.hits.length, parts };
    });
    check('3D: the grass picture painted (zones, lines, rings, metres)', g3.vis && g3.n > 3000 && g3.hits >= 8, JSON.stringify({ vis: g3.vis, w: g3.w, h: g3.h, n: g3.n, hits: g3.hits }));
    const pt = (ty) => g3.parts.find(p => p[0] === ty && p[1]) || g3.parts.find(p => p[0] === ty) || [];
    check('3D: walls (zone, offside), the air pass, callouts', /wall/.test(pt('zone').join()) && /wall/.test(pt('offside')[1] || '') && /path/.test(pt('arrow')[1] || '') && pt('label')[2] && pt('offside')[2], JSON.stringify(g3.parts));
    check('3D: fast enough', g3.ms < 250, g3.ms + ' ms');
    // clicking a zone that lies on the grass selects it
    const ev = await h.ev(() => { const cv = $('#p3canvas'), r = cv.getBoundingClientRect(); return { r: [r.left, r.top, r.width, r.height] }; });
    const at3 = (X, Y) => h.ev(([X, Y]) => { const cv = $('#p3canvas'), r = cv.getBoundingClientRect(), [wx, wz] = a3W([X, Y]), v = new V3.T.Vector3(wx, 0, wz).project(V3.camera); return { clientX: r.left + (v.x + 1) / 2 * r.width, clientY: r.top + (1 - v.y) / 2 * r.height, button: 0, detail: 1 }; }, [X, Y]);
    const tri = await h.ev(() => TR.anns.find(x => x.text === 'Overload').id);
    const c3 = await h.ev(id => annPolyCentre(annById(id).poly), tri);
    await h.ev(() => { TR.anns = TR.anns.filter(x => !(x.type === 'arrow' && x.opt && x.opt.lift) && x.type !== 'offside'); annChanged(); v3Anns(video.currentTime); });
    const e3 = await at3(c3[0], c3[1]);
    const sel = await h.ev(([e, id]) => { annSetTool(null); annSelect(null); const used = annotate3dPointer('click', e, $('#p3canvas')); const s = annById(Ann.sel); return { used, sel: Ann.sel === id, got: s && (s.type + ':' + (s.text || s.shape || '')), trk: TR.sel && (annTrack(TR.sel) || {}).label }; }, [e3, tri]);
    check('3D: a click on a zone painted on the grass selects it', sel.used && sel.sel, JSON.stringify(sel));
    // drawing zones on the 3D grass: a triangle (3 clicks), a polygon (4 clicks + Enter), a free outline
    const pointer = (type, e) => h.ev(([type, e]) => annotate3dPointer(type, e, $('#p3canvas')), [type, e]);
    await h.ev(() => { annSelect(null); annSetZoneShape('tri'); });
    for (const p of [[40, 30], [48, 22], [52, 34]]) await pointer('down', await at3(...p));
    await h.wait(300); let ok = await h.waitFor(() => Dlg.isOpen(), 3000); if (ok) { await page.fill('#dlgBody input', 'T3'); await page.click('#dlgFoot .primary'); await h.wait(300); }
    let z = await h.ev(() => JSON.parse(JSON.stringify(TR.anns[TR.anns.length - 1])));
    check('3D: a triangle from three clicks on the grass', z.shape === 'tri' && z.text === 'T3' && z.poly.every((q, i) => Math.hypot(q[0] - [[40, 30], [48, 22], [52, 34]][i][0], q[1] - [[40, 30], [48, 22], [52, 34]][i][1]) < 0.4), JSON.stringify(z.poly));
    await h.ev(() => annSetZoneShape('poly'));
    for (const p of [[40, 40], [50, 40], [52, 48], [42, 50]]) await pointer('down', await at3(...p));
    await page.keyboard.press('Enter'); ok = await h.waitFor(() => Dlg.isOpen(), 3000); if (ok) { await page.fill('#dlgBody input', ''); await page.click('#dlgFoot .primary'); await h.wait(300); }
    z = await h.ev(() => JSON.parse(JSON.stringify(TR.anns[TR.anns.length - 1])));
    check('3D: a polygon of four clicks and Enter', z.shape === 'poly' && z.poly.length === 4, JSON.stringify(z.poly));
    await h.ev(() => annSetZoneShape('free'));
    const ring = []; for (let i = 0; i <= 24; i++) { const an = i / 24 * Math.PI * 2; ring.push(await at3(60 + Math.cos(an) * 6, 20 + Math.sin(an) * 6)); }
    await pointer('down', ring[0]); for (const p of ring) await pointer('drag', p); await pointer('up', ring[ring.length - 1]);
    ok = await h.waitFor(() => Dlg.isOpen(), 3000); if (ok) { await page.fill('#dlgBody input', ''); await page.click('#dlgFoot .primary'); await h.wait(300); }
    z = await h.ev(() => { const a = TR.anns[TR.anns.length - 1]; return { shape: a.shape, n: (a.poly || []).length, area: a.poly ? annPolyArea(a.poly) : 0 }; });
    check('3D: a free outline drawn on the grass (≈ π·6²)', z.shape === 'free' && z.n >= 5 && Math.abs(z.area - Math.PI * 36) < Math.PI * 36 * 0.25, JSON.stringify(z));
    await h.ev(() => annSetTool(null)); await h.wait(800);
    await page.locator('#p3d').screenshot({ path: '/tmp/look/t22_3d.png' });
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
