// The chapters of the 4.0 – 4.3 film (../tutorial-v4/script.js) on Chelsea v Liverpool: the tactic board, the broadcast
// graphics, the 3D stadium, tracking chosen players, the analysis graphics, the zone shapes and the code window (4
// chapters). The moments and players come from moments.js; script.js uses them without their Bengali lines.
'use strict';
const S = (en, bn, act, o = {}) => Object.assign({ en, bn, act }, o);
const M = require('./moments.js');
const T0 = M.T0, S0 = M.S0;

// ---------------------------------------------------------------- the state
async function reset(c, o = {}) {
  await c.ev(async ([t, o]) => {
    if (typeof BRD !== 'undefined' && BRD.on) { try { brdFinish(); } catch (e) { /* closed */ } }
    if (typeof V3 !== 'undefined' && V3.open) v3Close();
    $('#pitch2d').classList.add('hidden');
    if (typeof CH !== 'undefined' && CH.on) chooseEnd();
    if (Ann.on) annClose();
    $('#annPop') && $('#annPop').classList.add('hidden');
    if (window.__full && o.tracks !== false) TR.tracks = window.__full.tracks.slice();
    if (o.tracks === false) TR.tracks = [];
    TR.anns = []; Ann.sel = null; annChanged();
    if (Dlg.isOpen()) $('#dlg').classList.add('hidden');
    TR.settings.overlay = false;
    video.pause();
    await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 3000); });
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    paintTracking(true); renderAll();
  }, [o.t == null ? T0 : o.t, o]);
  c.crop('full'); await c.wait(500);
}
const tab = (c, name) => c.clickSel(`#rightTabs [data-tab="${name}"]`, { after: 6 });

// ---------------------------------------------------------------- the graphics
async function palette(c) { await c.ev(() => { if (!Ann.on) annOpen(); annSetTool(null); }); await c.wait(600); }
const tool = async (c, name) => { await c.clickSel(`#annBar [data-ann="${name}"]`); await c.wait(200); };
const zshape = async (c, name) => { await c.clickSel(`#annBar [data-zshape="${name}"]`); await c.wait(200); };
async function boxes(c) { await c.h.waitFor(() => pickBoxes().length > 10, 60000); await c.wait(300); await c.hold(4); }
// the track nearest a spot on the pitch (metres) now; team 'Home' / 'Away' / '!<id>' (the other team than that track)
const near = (c, m, f) => c.ev(([m, f]) => {
  const t = video.currentTime; let best = null, bd = 1e9; const other = f && f[0] === '!' ? TR.tracks.find(k => k.id === f.slice(1)) : null;
  TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) return; if ((f === 'Home' || f === 'Away') && tk.team !== f) return; if (other && (tk.team === other.team || tk === other)) return; const p = annPos(tk, t); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - m[0], p.m[1] - m[1]); if (d < bd) { bd = d; best = tk; } });
  return best && best.id;
}, [m, f || null]);
const trackXY = (c, id) => c.ev(id => {
  const t = video.currentTime, tk = TR.tracks.find(k => k.id === id), r = annView.getBoundingClientRect();
  const b = pickBoxes().find(b => pickTrackOf(b, t) === tk); if (b) return [r.left + (b.x + b.w / 2) * r.width, r.top + (b.y + b.h * 0.55) * r.height];
  const q = tk && annPos(tk, t); return q ? [r.left + q.x * r.width, r.top + (q.y - 0.012) * r.height] : null;
}, id);
async function clickTrack(c, id, after = 7) { if (!id) { c.log('  no player'); return; } const p = await trackXY(c, id); if (!p) { c.log('  player not on the screen ' + id); return; } await c.clickAt(p[0], p[1]); await c.wait(200); await c.hold(after); }
const pitchXY = (c, m) => c.ev(m => { const t = video.currentTime, G = annGround(t, annView.width, annView.height), s = g2s(G, m[0], m[1]), r = annView.getBoundingClientRect(); return [r.left + s[0] * r.width / annView.width, r.top + s[1] * r.height / annView.height]; }, m);
async function clickPitch(c, m, after = 7) { const p = await pitchXY(c, m); await c.clickAt(p[0], p[1]); await c.wait(200); await c.hold(after); }
async function clickPic(c, x, y, after = 4) { const p = await c.ev(([x, y]) => { const b = annView.getBoundingClientRect(); return [b.left + x * b.width, b.top + y * b.height]; }, [x, y]); await c.clickAt(p[0], p[1]); await c.wait(250); await c.hold(after); }
async function dragPitch(c, A, B) { const a = await pitchXY(c, A), b = await pitchXY(c, B); await c.drag(a, b, 16, { after: 4 }); }
// a new graphic: back to the moment, the last ones kept by type (shown together later)
async function fresh(c, t = T0) {
  await c.ev(t => { window.__keep = window.__keep || {}; (TR.anns || []).forEach(a => { window.__keep[a.type] = a; }); TR.anns = []; annSelect(null); annSetTool(null); $('#annPop').classList.add('hidden'); video.currentTime = t; annChanged(); }, t);
  await c.h.waitFor(t => Math.abs(video.currentTime - t) < 0.01 && !video.seeking, 5000, t); await c.wait(300);
}
async function restore(c, types, t = T0) { await c.ev(([types, t]) => { window.__keep = window.__keep || {}; (TR.anns || []).forEach(a => { window.__keep[a.type] = a; }); TR.anns = types.map(k => window.__keep[k]).filter(Boolean); annSelect(null); video.currentTime = t; annChanged(); }, [types, t]); await c.wait(500); await c.hold(3); }
// the newest graphic selected (as a click on it does), its ⚙ style opened
async function styleOpen(c, type) {
  const r = await c.ev(type => { const a = (TR.anns || []).filter(a => !type || a.type === type).pop(); if (!a) return null; annSelect(a.id); return a.id; }, type || null);
  if (!r) { c.log('  nothing to select'); return; }
  await c.hold(6); await c.clickSel('#annSelStyle', { after: 8 });
}
const opt = (c, k, v) => typeof v === 'boolean' ? c.check(`#annPop [data-aopt="${k}"]`, v) : c.select(`#annPop [data-aopt="${k}"]`, String(v));
const styleClose = async c => { await c.clickSel('#aoClose', { after: 3 }); };
// who gets which graphic (players near the middle of the picture at T0) – as in the 4.1 how-to
const pickP = c => c.ev(t => {
  const ps = TR.tracks.filter(k => k.kind === 'player').map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, team: k.team, x: p.x, y: p.y, m: p.m } : null; }).filter(p => p && p.y > 0.3 && p.y < 0.85 && p.x > 0.22 && p.x < 0.85).sort((a, b) => a.x - b.x);
  const home = ps.filter(p => p.team === 'Home'), away = ps.filter(p => p.team === 'Away'), q = (a, i) => a[Math.min(a.length - 1, i)] || ps[i];
  const mid = q(home, Math.floor(home.length / 2)) || ps[3];
  const G = annGround(t, annView.width, annView.height), offs = ['Away', 'Home'].map(team => { const p = ps.find(p => p.team === team); if (!p) return null; const o = annOffside({ type: 'offside', team, tracks: [p.id] }, t); const sx = o && g2s(G, o.x, 34); return sx ? { id: p.id, x: sx[0] / annView.width } : null; }).filter(o => o && o.x > 0.25 && o.x < 0.9);
  return { ring: mid.id, spot: q(home, 1).id, tag: q(home, Math.max(0, home.length - 2)).id, line: away.slice(0, 4).map(p => p.id), dist: [q(home, 0).id, q(home, 2).id], off: (offs[0] || { id: q(away, 0).id }).id,
    zone: [[Math.round(mid.m[0]) + 3, Math.round(mid.m[1]) - 9], [Math.round(mid.m[0]) + 16, Math.round(mid.m[1]) + 4]], arrow: [[q(home, 0).m[0], q(home, 0).m[1]], [q(home, 0).m[0] + 15, q(home, 0).m[1] - 8]] };
}, T0);
// the camera closer on a graphic: a box round some points on the screen (not closer than twice, so it stays sharp)
async function closeUp(c, pts, o = {}) {
  pts = pts.filter(Boolean); if (!pts.length) return;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), mw = o.minW || 840;
  let x0 = Math.min(...xs) - (o.pad || 150), x1 = Math.max(...xs) + (o.pad || 150), y0 = Math.min(...ys) - (o.top || 160), y1 = Math.max(...ys) + (o.pad || 110);
  if (x1 - x0 < mw) { const m = (x0 + x1) / 2; x0 = m - mw / 2; x1 = m + mw / 2; }
  const P = c.PIC; x0 = Math.max(P[0], x0); x1 = Math.min(P[0] + P[2], x1); y0 = Math.max(P[1], y0); y1 = Math.min(P[1] + P[3], y1);
  await c.zoom([x0, y0, x1 - x0, y1 - y0], o.n || 12);
}
const tracksXY = (c, ids) => Promise.all(ids.map(id => trackXY(c, id)));
async function clickZone(c) {
  const r = await c.ev(() => { const a = (TR.anns || []).find(a => a.type === 'zone'); if (!a) return null; const Z = annZoneOutline(a), C = annPolyCentre(Z.P), G = annGround(video.currentTime, annView.width, annView.height), s = g2s(G, C[0], C[1]), b = annView.getBoundingClientRect(); return [b.left + s[0] * b.width / annView.width, b.top + s[1] * b.height / annView.height, a.id]; });
  if (!r) return; await c.clickAt(r[0], r[1]); await c.wait(200); await c.ev(id => { if (Ann.sel !== id) annSelect(id); }, r[2]); await c.hold(6);
}
// the analysis group of the palette (its title and tools)
const anaBox = c => c.ev(() => { const s = $$('#annBar .asub')[1], t = $$('#annBar .atools')[1]; const a = s.getBoundingClientRect(), b = t.getBoundingClientRect(); return [Math.min(a.left, b.left), a.top, Math.max(a.right, b.right) - Math.min(a.left, b.left), b.bottom - a.top]; });

// ---------------------------------------------------------------- the tactic board
async function boardIn(c) {
  if (!(await c.h.waitFor(() => BRD.on && BRD.morph, 90000))) throw new Error('the board did not open');
  await c.ev(() => { if (BRD.raf > 0) cancelAnimationFrame(BRD.raf); BRD.raf = -1; BRD.morph.t = 0; V3.gl.setPixelRatio(1.6); V3.gl.setSize(BRD.sw, BRD.sh, false); v3ComposerSize(); });
  await c.brd(Math.round(c.FPS * 2.4)); await c.brd(8);
}
const brdXY = (c, q) => c.ev(([X, Y]) => { const s = brdToScreen(X, Y), cv = $('#brdHud'), r = cv.getBoundingClientRect(); return s ? [r.left + s[0] / (cv.width / r.width), r.top + s[1] / (cv.height / r.height)] : null; }, q);
async function brdDrag(c, a, b) {
  await c.move(a[0], a[1]); await c.page.mouse.down(); await c.brd(1);
  for (let i = 1; i <= 16; i++) { const k = i / 16, e = k * k * (3 - 2 * k), x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e; await c.ev(([x, y]) => { const d = document.getElementById('scCur'); d.style.left = x + 'px'; d.style.top = y + 'px'; }, [x, y]); await c.page.mouse.move(x, y); await c.brd(1); }
  await c.page.mouse.up(); await c.brd(6);
}

// ---------------------------------------------------------------- the code window
const cwId = (c, ref) => c.ev(ref => { const L = cwActive() || cwShown(); const it = L && L.items.find(i => i.ref === ref); return it ? it.id : null; }, ref);
async function cwPress(c, ref, after = 6) { const id = await cwId(c, ref); if (!id) { c.log('  no button ' + ref); return; } await c.clickSel(`#codeWindow .cwl-it[data-id="${id}"]`); await c.hold(after); }
const cwBox = async (c, ref) => { const id = await cwId(c, ref); return id ? c.box(`#codeWindow .cwl-it[data-id="${id}"]`) : null; };
const frameId = (c, title, pop) => (pop ? c.pop : c.page).evaluate(t => { const L = typeof POP !== 'undefined' ? POP.layout : (cwActive() || cwShown()); const it = L && L.items.find(i => i.kind === 'frame' && i.text === t); return it ? it.id : null; }, title);
const pId = (c, ref) => c.pop.evaluate(ref => { const it = POP.layout && POP.layout.items.find(i => i.ref === ref); return it ? it.id : null; }, ref);
async function pPress(c, ref, after = 6) { const id = await pId(c, ref); if (!id) { c.log('  pop: no button ' + ref); return; } await c.pclick(`[data-id="${id}"]`); await c.hold(after); }
const playerRef = (c, n) => c.ev(n => { const p = config.players.find(p => String(p.num) === String(n) && (p.team || 'Home') === 'Home'); return p ? 'player:' + p.id : null; }, n);
const outcomeRef = (c, name) => c.ev(n => { const o = config.outcomes.find(o => o.name === n); return o ? 'outcome:' + o.id : null; }, name);
async function codeView(c) {   // the code window in view, the camera on it
  await c.ev(() => { const w = $('#codeWindow'); if (w) w.scrollIntoView({ block: 'start' }); });
  await c.wait(400);
  const b = await c.box('#codeWindow .cwl-root'); if (!b) return null;
  return [b[0] - 8, b[1] - 8, b[2] + 16, Math.min(b[3] + 16, c.VH - b[1] + 8)];
}
async function cwClean(c) {   // no tags, nothing running, the docked code window
  await c.ev(async () => {
    if (typeof CWH !== 'undefined' && CWH.popped) await cwDock();
    events = []; open = {}; undoStack = []; History.past = []; History.future = []; curTeam = 'Home';
    target = { kind: null, id: null, seq: 0 };
    // a fresh template window (its frame of players named after the home team)
    delete config.cw; cwStore(); saveConfig();
    renderAll();
  });
  await c.wait(500);
}

// ---------------------------------------------------------------- chapters
module.exports = [
{ title: 'Introduction', tag: '', bn: 'শুরু', before: async c => { await reset(c); }, lines: [
  S('This is TACTIQ ANALYST, versions four point zero to four point three. In this video we go through everything new, step by step.',
    'এটা TACTIQ ANALYST, ভার্সন ৪.০ থেকে ৪.৩। এই ভিডিওতে আমরা সব নতুন জিনিস ধাপে ধাপে দেখব।', null,
    { card: ['TUTORIAL', 'What’s new in 4.0 – 4.3', 'সব নতুন জিনিস, ধাপে ধাপে'], say: 'This is Tactic Analyst, versions four point zero to four point three. In this video we go through everything new, step by step.' }),
  S('The tactic board, the broadcast graphics, the 3D stadium, tracking the players you choose, the analysis graphics, the zone shapes, and the new code window, also on a second monitor.',
    'ট্যাকটিক বোর্ড, ব্রডকাস্ট গ্রাফিক্স, 3D স্টেডিয়াম, বাছাই করা প্লেয়ারের ট্র্যাকিং, অ্যানালাইসিস গ্রাফিক্স, জোনের আকার, আর নতুন কোডিং উইন্ডো – দ্বিতীয় মনিটরেও।', null,
    { card: ['CONTENTS', 'In this video', 'এই ভিডিওতে যা আছে', [['1', 'ট্যাকটিক বোর্ড', '4.0'], ['2', 'ব্রডকাস্ট গ্রাফিক্স', '4.0 – 4.1'], ['3', '3D স্টেডিয়াম আর 2D', '4.0'], ['4', 'বাছাই করা প্লেয়ারের AI ট্র্যাকিং', '4.0'], ['5', 'অ্যানালাইসিস গ্রাফিক্স', '4.2'], ['6', 'জোনের আকার আর 3 v 2', '4.2'], ['7', 'কোডিং উইন্ডো', '4.3'], ['8', 'দুই মনিটরে', '4.3'], ['9', 'কোডিং উইন্ডো এডিট', '4.3'], ['10', 'একাধিক উইন্ডো', '4.3']]] }),
  S('Everything is shown in the real app, on a clip of Spain against England. The players were tracked by the AI, and the pitch is calibrated.',
    'সবকিছু আসল অ্যাপে দেখানো – স্পেন বনাম ইংল্যান্ডের একটা ক্লিপে। প্লেয়ারদের AI দিয়ে ট্র্যাক করা, আর পিচ ক্যালিব্রেট করা আছে।',
    async c => { c.crop('full'); await c.hold(20); await c.hl(c.PIC, 40, 'Spain v England'); })
] },

// ================================================================ 1  the tactic board
{ title: 'Tactic board', tag: 'TACTIC BOARD', bn: 'ট্যাকটিক বোর্ড', before: async c => { await reset(c, { t: M.board }); await c.ev(() => { BRD.raf = -1; }); }, lines: [
  S('The tactic board turns any moment of the video into a 3D board, with every player standing exactly where he is.',
    'ট্যাকটিক বোর্ড ভিডিওর যেকোনো মুহূর্তকে 3D বোর্ডে বদলে দেয় – প্রত্যেক প্লেয়ার ঠিক যেখানে আছে সেখানেই দাঁড়িয়ে।', null, { card: true }),
  S('Pause the video at the moment you want, and press Board, under the video.',
    'যে মুহূর্তটা চান সেখানে ভিডিও থামান, তারপর ভিডিওর নিচে Board চাপুন।',
    async c => { await c.hl('#btnBoard', 18, 'Board'); await c.ev(() => { BRD.raf = -1; }); await c.clickSel('#btnBoard'); await boardIn(c); }),
  S('With the pitch calibration, the camera flies out of the TV picture itself, so the board starts exactly on the picture.',
    'পিচ ক্যালিব্রেশন থাকলে ক্যামেরা টিভির ছবি থেকেই উড়ে বেরোয় – তাই বোর্ডটা ঠিক ছবির ওপর থেকেই শুরু হয়।', async c => { await c.brd(10); }),
  S('The tracked players, the ball and the referee stand where they were. Without tracking, both teams start in a formation.',
    'ট্র্যাক করা প্লেয়ার, বল আর রেফারি যেখানে ছিল সেখানেই থাকে। ট্র্যাকিং না থাকলে দুই দল একটা ফরমেশনে শুরু করে।', async c => { await c.brd(4); }),
  S('On the left are the tools: move, pass, run, dribble, zones, a line through players, distance, highlight, text, add a player, and delete.',
    'বামে টুলগুলো: Move, Pass, Run, Dribble, জোন, প্লেয়ারদের মধ্যে লাইন, Distance, Highlight, Text, প্লেয়ার যোগ আর Delete।',
    async c => { await c.hl('#brdTools', 0, 'Tools'); await c.hold(Math.round(c.FPS * 7)); await c.unhl(); }),
  S('Choose Run, and drag from a player to where he runs.',
    'Run বেছে নিন, তারপর একজন প্লেয়ার থেকে টেনে আনুন – যেখানে সে দৌড়াবে।',
    async c => {
      await c.clickSel('[data-btool="run"]'); await c.brd(4);
      const pl = await c.ev(() => { const P = BRD.lastPos, ids = BRD.b.people.filter(p => p.team === 'Home' && P[p.id]).map(p => p.id).sort((a, b) => P[a][0] - P[b][0]); const id = ids[Math.floor(ids.length / 2)]; return { id, q: P[id] }; });
      c.state.run = [pl.q[0] + 14, pl.q[1] - 8];
      const a = await brdXY(c, pl.q), b = await brdXY(c, c.state.run);
      // the camera closer on the move: the runner, where he runs and the ball
      const ball = await c.ev(() => BRD.lastPos.ball || null), bb = ball ? await brdXY(c, ball) : a;
      const xs = [a[0], b[0], bb[0]], ys = [a[1], b[1], bb[1]], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      c.state.bz = [x0 - 260, y0 - 170, x1 - x0 + 520, y1 - y0 + 340];
      await c.zoom(c.state.bz, 14); await brdDrag(c, a, b);
    }),
  S('Choose Pass, and drag from the ball to where it goes. Here, to the end of the run.',
    'Pass বেছে নিন, তারপর বল থেকে টেনে আনুন – বল যেখানে যাবে। এখানে, রানের শেষ মাথায়।',
    async c => {
      await c.clickSel('[data-btool="pass"]'); await c.brd(4);
      const ball = await c.ev(() => BRD.lastPos.ball || null); if (!ball) { c.log('  no ball on the board'); return; }
      const a = await brdXY(c, ball), b = await brdXY(c, c.state.run); await brdDrag(c, a, b);
    }),
  S('Press plus step. In the next step, whoever has an arrow goes to its end, and the ball follows the pass.',
    '＋ Step চাপুন – পরের স্টেপে যার অ্যারো আছে সে অ্যারোর মাথায় যায়, আর বল পাসের পথে যায়।',
    async c => { await c.clickSel('#brdAddStep'); await c.brd(12); }, { say: 'Press plus step. In the next step, whoever has an arrow goes to its end, and the ball follows the pass.' }),
  S('Press play. The players run along their arrows, the ball flies with a hop, and the arrows draw themselves.',
    '▶ চাপুন – প্লেয়াররা অ্যারো ধরে দৌড়ায়, বল লাফিয়ে উড়ে যায়, আর অ্যারোগুলো নিজে নিজেই আঁকা হয়।',
    async c => { await c.clickSel('#brdRestart'); await c.ev(() => { BRD.step = 0; BRD.tau = 0; BRD.playing = true; }); const tot = await c.ev(() => brdTotal()); await c.brd(Math.round(c.FPS * (tot + 0.6))); }),
  S('At the bottom, set how long each step moves and holds, the speed, and the loop.',
    'নিচে ঠিক করুন প্রতিটা স্টেপ কতক্ষণ নড়বে আর থামবে, স্পিড আর লুপ।', async c => { await c.zoom('full', 12); await c.hl('#board .bbottom', 0); await c.hold(Math.round(c.FPS * 4.5)); await c.unhl(); }),
  S('At the top, change the view: 3D, 2D from above, the TV camera, or behind either goal.',
    'ওপরে ভিউ বদলান: 3D, ওপর থেকে 2D, টিভি ক্যামেরা, বা যেকোনো গোলের পেছন থেকে।',
    async c => { await c.clickSel('[data-bview="top"]'); await c.brd(45); await c.clickSel('[data-bview="tactical"]'); await c.brd(45); }),
  S('Formation puts a team into four three three, four four two, and other shapes. Undo and redo are next to it.',
    '⚑ Formation দিয়ে একটা দলকে ৪-৩-৩, ৪-৪-২ বা অন্য ফরমেশনে বসানো যায়। পাশেই Undo আর Redo।',
    async c => { await c.hl('#brdForm', 50, '⚑ Formation'); const u = await c.box('#brdUndo'), r = await c.box('#brdRedo'); if (u && r) await c.hl([u[0], u[1], r[0] + r[2] - u[0], u[3]], 40, 'Undo · Redo'); }),
  S('The board is kept in the project at its moment. With stop the video here, the video stops there, plays the board, and carries on.',
    'বোর্ডটা প্রজেক্টে ওই মুহূর্তেই সেভ থাকে। “stop the video here” দিলে ভিডিও সেখানে থেমে বোর্ড চালায়, তারপর আবার চলে।',
    async c => { const b = await c.ev(() => { const e = $('#brdStop').closest('label').getBoundingClientRect(); return [e.left, e.top, e.width, e.height]; }); await c.hl(b, 0, 'stop the video here'); await c.hold(Math.round(c.FPS * 6)); await c.unhl(); }),
  S("And MP4 saves the board's animation as a video.",
    'আর 🎬 MP4 বোর্ডের অ্যানিমেশনটা ভিডিও হিসেবে সেভ করে।', async c => { await c.hl('#brdVideo', 45, '🎬 MP4'); }),
  S('Back to video flies the camera back into the picture.',
    '◀ Back to video – ক্যামেরা আবার ছবির ভেতরে উড়ে ফিরে আসে।',
    async c => { await c.clickSel('#brdBack'); await c.ev(() => { BRD.morph && (BRD.morph.t = 0); }); await c.brd(Math.round(c.FPS * 2)); await c.ev(() => { if (BRD.on) brdFinish(); paintAnnotations(); }); await c.hold(8); })
] },

// ================================================================ 2  the broadcast graphics
{ title: 'Broadcast graphics', tag: 'GRAPHICS', bn: 'ব্রডকাস্ট গ্রাফিক্স', before: async c => { await reset(c); await c.ev(() => { window.__keep = {}; }); }, lines: [
  S('The graphics on the video now look like a TV broadcast: thin glossy plates on the grass, with light and shadow.',
    'ভিডিওর ওপরের গ্রাফিক্স এখন টিভি ব্রডকাস্টের মতো – মাঠের ওপর পাতলা চকচকে প্লেট, আলো আর ছায়াসহ।', null, { card: true }),
  S('Pause the video and press the sparkle button under it. The graphics palette opens, and the AI puts a box on every player.',
    'ভিডিও থামিয়ে নিচের ✨ বাটন চাপুন – গ্রাফিক্স প্যালেট খোলে, আর AI প্রত্যেক প্লেয়ারের গায়ে একটা বক্স বসায়।',
    async c => { await c.clickSel('#btnAnn'); await c.hold(8); await c.zoom('wide'); c.state.P = await pickP(c); c.log('  players ' + JSON.stringify(c.state.P)); }),
  S('Ring: choose it and click a player. The ring lies on the grass under him and follows him.',
    'Ring: টুলটা বেছে প্লেয়ারে ক্লিক করুন – রিংটা মাঠে তার পায়ের নিচে বসে আর তাকে ফলো করে।',
    async c => { await tool(c, 'ring'); await boxes(c); await clickTrack(c, c.state.P.ring); await closeUp(c, await tracksXY(c, [c.state.P.ring])); await c.play(2.4); }),
  S('Select it, and the gear button gives its look: halo, two colours, target or disc, its size, and a marker over his head.',
    'সিলেক্ট করে ⚙ চাপলে এর চেহারা: halo, দুই রং, target বা disc, সাইজ, আর মাথার ওপর মার্কার।',
    async c => { await c.zoom('wide', 10); await styleOpen(c, 'ring'); await opt(c, 'style', 'duo'); await opt(c, 'pointer', 'arrow'); await c.hold(10); await styleClose(c); await c.seek(T0 + 0.4); await closeUp(c, await tracksXY(c, [c.state.P.ring])); await c.play(1.6); }),
  S('Spotlight: click a player. A column of light rises from the grass to the top of the picture, and the rest gets darker.',
    'Spotlight: প্লেয়ারে ক্লিক করুন – মাঠ থেকে ছবির একদম ওপর পর্যন্ত আলোর কলাম ওঠে, বাকিটা অন্ধকার হয়ে যায়।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'spot'); await boxes(c); await clickTrack(c, c.state.P.spot); await c.play(2.2); }),
  S('Tag: click a player and type his name. The name tag follows him.',
    'Tag: প্লেয়ারে ক্লিক করে নাম লিখুন – নেম ট্যাগ তাকে ফলো করে।',
    async c => { await fresh(c); await tool(c, 'label'); await boxes(c); const gk = await c.ev(t => { const k = TR.tracks.find(tk => tk.team === 'Home' && /^GK$/i.test(tk.label || '') && annPos(tk, t)); return k ? k.id : null; }, T0); const id = gk || c.state.P.tag; await clickTrack(c, id, 3); await c.zoom('full', 8); await c.dialogType(gk ? 'Martínez' : 'Chelsea'); await closeUp(c, await tracksXY(c, [id]), { top: 230 }); await c.play(1.8); }),
  S('Line: click several players one after another, then press Enter. The distances between them are painted on the grass.',
    'Line: একজনের পর একজন কয়েকজন প্লেয়ারে ক্লিক করুন, তারপর Enter – তাদের মাঝের দূরত্ব মাঠে আঁকা হয়।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'chain'); await boxes(c); for (const id of c.state.P.line) await clickTrack(c, id, 3); await c.key('Enter', 'Enter'); await closeUp(c, await tracksXY(c, c.state.P.line)); await c.play(2.2); }),
  S('Distance: click two players. How far apart they are shows live, in metres.',
    'Distance: দুজন প্লেয়ারে ক্লিক করুন – তাদের মাঝের দূরত্ব মিটারে লাইভ দেখায়।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'link'); await boxes(c); for (const id of c.state.P.dist) await clickTrack(c, id, 3); await closeUp(c, await tracksXY(c, c.state.P.dist)); await c.play(2.0); }),
  S('Zone: drag on the pitch, then give it a name or a number. It stays on the grass when the camera moves.',
    'Zone: মাঠে টেনে আঁকুন, তারপর একটা নাম বা নম্বর দিন – ক্যামেরা নড়লেও জোনটা মাঠেই থাকে।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'zone'); await dragPitch(c, c.state.P.zone[0], c.state.P.zone[1]); await c.zoom('full', 8); await c.dialogType('1'); const z = c.state.P.zone; await closeUp(c, [await pitchXY(c, z[0]), await pitchXY(c, z[1]), await pitchXY(c, [z[0][0], z[1][1]]), await pitchXY(c, [z[1][0], z[0][1]])]); await c.play(2.2); }),
  S('Arrow: drag from where to where, for a pass or a run. In the gear options it can be curved, dashed, wavy, or in the air.',
    'Arrow: যেখান থেকে যেখানে টেনে আঁকুন – পাস বা রান। ⚙ অপশনে বাঁকা, ড্যাশ, ঢেউ খেলানো বা হাওয়ায় করা যায়।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'arrow'); await dragPitch(c, c.state.P.arrow[0], c.state.P.arrow[1]); await c.play(1.6); await styleOpen(c, 'arrow'); await opt(c, 'lift', 3); await opt(c, 'curve', 0.3); await styleClose(c); await c.seek(T0 + 0.3); await closeUp(c, [await pitchXY(c, c.state.P.arrow[0]), await pitchXY(c, c.state.P.arrow[1])], { top: 220 }); await c.play(1.6); }),
  S('Offside: click any player of the defending team. A wall of light follows their last defender.',
    'Offside: ডিফেন্ড করা দলের যেকোনো প্লেয়ারে ক্লিক করুন – আলোর দেয়াল তাদের শেষ ডিফেন্ডারকে ফলো করে।',
    async c => { await c.zoom('wide', 10); await fresh(c); await tool(c, 'offside'); await boxes(c); await clickTrack(c, c.state.P.off); await c.play(2.2); }),
  S('Caption: click on the video and type a title. Text after a bar becomes a smaller second line.',
    'Caption: ভিডিওতে ক্লিক করে টাইটেল লিখুন – “|” চিহ্নের পরের লেখা ছোট দ্বিতীয় লাইন হয়।',
    async c => { await fresh(c); await tool(c, 'caption'); await c.zoom('full', 8); await clickPic(c, 0.5, 0.45); await c.dialogType(M.caption); await c.zoom('wide', 8); await c.play(1.8); }),
  S('Click a graphic to select it. Then click a colour to change it, or use the bar to change its start and end, or delete it.',
    'কোনো গ্রাফিক্সে ক্লিক করলে সিলেক্ট হয় – তারপর রঙে ক্লিক করে রং বদলান, বা বার থেকে শুরু-শেষ বদলান, বা মুছে ফেলুন।',
    async c => { await restore(c, ['zone']); await c.zoom('full', 8); await clickZone(c); await c.clickSel('#annBar [data-acolor="#3ef0ff"]', { after: 10 }); await c.hl('#annSel', 30, 'start · end · delete'); await c.ev(() => annSelect(null)); }),
  S('Use several together. While the video plays, the palette fades, so you can see the graphics under it.',
    'কয়েকটা একসাথে ব্যবহার করুন। ভিডিও চলার সময় প্যালেট ঝাপসা হয়ে যায়, যাতে নিচের গ্রাফিক্স দেখা যায়।',
    async c => { await c.zoom('wide', 8); await restore(c, ['ring', 'chain', 'zone', 'arrow', 'caption']); await c.play(3.4); }),
  S('Everything you draw is saved with the project, and goes into your clips and exported videos.',
    'যা আঁকেন সব প্রজেক্টে সেভ হয়, আর ক্লিপ ও এক্সপোর্ট করা ভিডিওতে চলে যায়।', async c => { await c.zoom('full', 10); await c.hold(10); })
] },

// ================================================================ 3  3D and 2D
{ title: '3D stadium and 2D pitch', tag: '3D · 2D', bn: '3D স্টেডিয়াম আর 2D পিচ', before: async c => { await reset(c, { t: M.t3d }); await c.ev(() => { V3.quality = 'high'; const q = $('#p3quality'); if (q) q.value = 'high'; }); }, lines: [
  S('The 3D view is now a stadium at night: mowed grass, LED boards with the team names, stands, floodlights, and soft shadows.',
    '3D ভিউ এখন রাতের স্টেডিয়াম – কাটা ঘাস, দলের নামসহ LED বোর্ড, গ্যালারি, ফ্লাডলাইট আর নরম ছায়া।', null, { card: true }),
  S('Press 3D under the video.', 'ভিডিওর নিচে 3D চাপুন।',
    async c => {
      await c.clickSel('#btn3D'); await c.h.waitFor(() => V3.open && V3.gl, 60000);
      await c.ev(() => { V3.exporting = true; V3.quality = 'high'; v3SetSize('l'); $('#p3size').value = 'l'; });
      await c.wait(700); await c.ev(() => { V3.gl.setPixelRatio(2); v3Resize(); v3ComposerSize && v3ComposerSize(); const t = video.currentTime; V3.t = t; v3Update(t); v3CamStep(0, true); v3Render(); v3PaintHud(); });
      await c.hold(6); const b = await c.box('#p3d'); c.state.p3 = [b[0] - 10, b[1] - 10, b[2] + 20, b[3] + 20]; await c.zoom(c.state.p3, 14);
    }),
  S("The players are figures in their team's kits, and they run with the speed of the tracking data.",
    'প্লেয়াররা নিজের দলের জার্সি পরা ফিগার – ট্র্যাকিং ডেটার গতিতেই দৌড়ায়।', async c => { await c.play(3.4, { v3: true, ann: false }); }),
  S('Choose the camera here. Replay saves a moment, from any camera, as a video.',
    'এখান থেকে ক্যামেরা বেছে নিন। 🎬 Replay যেকোনো ক্যামেরা থেকে একটা মুহূর্ত ভিডিও হিসেবে সেভ করে।',
    async c => { await c.hl('#p3cam', 40, 'Camera'); await c.hl('#p3replayBtn', 40, '🎬 Replay'); }),
  S('On a PC without a graphics card, choose Light quality. It runs smoothly on eight gigabyte computers.',
    'গ্রাফিক্স কার্ড ছাড়া পিসিতে Light কোয়ালিটি বেছে নিন – ৮ জিবি কম্পিউটারেও মসৃণ চলে।', async c => { await c.hl('#p3quality', 50, 'Light'); }),
  S("The 2D pitch shows the players as tokens in their team's colour, with trails that fade out.",
    '2D পিচে প্লেয়াররা দলের রঙের টোকেন, পেছনে মিলিয়ে যাওয়া ট্রেইলসহ।',
    async c => {
      await c.clickSel('#p3close'); await c.ev(() => { V3.exporting = false; }); await c.zoom('full', 10); await c.seek(M.t3d);
      await c.clickSel('#btn2D', { after: 4 }); await c.ev(() => render2D(true));
      const b = await c.box('#pitch2d'); if (b) await c.zoom([b[0] - 30, b[1] - 30, b[2] + 60, b[3] + 60], 12);
      await c.play(3.4, { p2: true, ann: false });
    }),
  S('Close each view with its cross.', 'প্রতিটা ভিউ তার ✕ দিয়ে বন্ধ করুন।', async c => { await c.clickSel('#p2close', { after: 6 }); await c.zoom('full', 10); })
] },

// ================================================================ 4  tracking the players you choose
{ title: 'Tracking the players you choose', tag: 'AI TRACKING', bn: 'বাছাই করা প্লেয়ারের AI ট্র্যাকিং',
  before: async c => { await c.h.waitFor(() => !(typeof AI !== 'undefined' && AI.running), 1200000); await reset(c, { tracks: false }); },
  after: async c => { await c.ev(() => { TR.settings.overlay = false; if (window.__full) TR.tracks = window.__full.tracks.slice(); paintTracking(true); renderAll(); }); },
  lines: [
  S('You do not always need everyone tracked. The AI can now track only the players you choose.',
    'সবসময় সবাইকে ট্র্যাক করার দরকার নেই – AI এখন শুধু আপনার বেছে নেওয়া প্লেয়ারদের ট্র্যাক করতে পারে।', null, { card: true }),
  S('Open the Track tab, and press Track chosen players.',
    'Track ট্যাব খুলুন, তারপর “🎯 Track chosen players (AI)” চাপুন।',
    async c => { await tab(c, 'track'); await c.hl('#aiChoose', 22, '🎯 Track chosen players'); await c.clickSel('#aiChoose', { after: 4 }); }),
  S('The AI puts a box on every person. Click the two to eight players you want. Each one gets a number.',
    'AI প্রত্যেকের গায়ে বক্স বসায়। যে ২ থেকে ৮ জন প্লেয়ার চান তাদের ক্লিক করুন – প্রত্যেকে একটা নম্বর পায়।',
    async c => {
      await c.h.waitFor(() => CH.on && pickBoxes().length > 8, 60000); await c.wait(400);
      const pts = await c.ev(() => { const r = $('#chooseView').getBoundingClientRect(), bs = pickBoxes().filter(b => b.y > 0.32 && b.y + b.h < 0.86 && b.x > 0.3 && b.x < 0.75).sort((a, b) => Math.abs(a.x + a.w / 2 - 0.55) - Math.abs(b.x + b.w / 2 - 0.55)); const out = []; bs.forEach(b => { const x = b.x + b.w / 2, y = b.y + b.h / 2; if (out.length < 3 && out.every(o => Math.hypot(o.x - x, o.y - y) > 0.09)) out.push({ x, y }); }); return out.map(o => [r.left + o.x * r.width, r.top + o.y * r.height]); });
      await c.zoom('pic', 10);
      for (const p of pts) { await c.clickAt(p[0], p[1]); await c.hold(6); }
    }),
  S('Choose for how long: from ten seconds up to five minutes, or up to the OUT point.',
    'কতক্ষণ বেছে নিন: ১০ সেকেন্ড থেকে ৫ মিনিট, বা OUT পয়েন্ট পর্যন্ত।',
    async c => { await c.zoom('full', 10); await c.hl('#chDur', 20, 'for …'); await c.select('#chDur', '10'); }),
  S("Press Track. The AI follows all of them in one pass, and shows each player's progress.",
    '▶ Track চাপুন – AI একবারেই সবাইকে ফলো করে, আর প্রত্যেক প্লেয়ারের অগ্রগতি দেখায়।',
    async c => {
      await c.clickSel('#chGo'); await c.hold(14);
      await c.h.waitFor(() => CH.run && CH.run.final, 900000);     // the AI's work is not filmed
      await c.wait(500); await c.hold(6);
    }),
  S('When it is done, each player has his own track. One who is lost stops on his own, and the others go on.',
    'শেষ হলে প্রত্যেকের নিজের ট্র্যাক থাকে। কেউ হারিয়ে গেলে শুধু সে থামে, বাকিরা চলতে থাকে।',
    async c => { await c.hl('#chooseBar', 60, '🎯 TRACKED'); await c.clickSel('#chOk', { after: 4 }); }),
  S('Play the video: the chosen players are followed, ready for graphics, the 2D pitch, and the 3D view.',
    'ভিডিও চালান – বাছাই করা প্লেয়াররা ফলো হচ্ছে, গ্রাফিক্স, 2D আর 3D-র জন্য তৈরি।',
    async c => { await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await c.zoom('pic', 10); await c.play(3.6, { track: true, ann: false }); await c.zoom('full', 10); })
] },

// ================================================================ 5  analysis graphics
{ title: 'Analysis graphics', tag: 'ANALYSIS', bn: 'অ্যানালাইসিস গ্রাফিক্স',
  before: async c => {
    await reset(c, { t: S0 }); await palette(c); c.crop('wide');
    // the 3 s in which the tracked ball travels furthest without a jump (for the ball trail)
    c.state.bw = await c.ev(S0 => { const b = TR.tracks.find(tk => tk.kind === 'ball' && tk.points.length > 10); if (!b) return null; let best = null, cur = null, last = null;
      for (let q = S0 - 2; q <= S0 + 7; q += 0.04) { const p = annPos(b, q), m = p && p.m, j = m && last ? Math.hypot(m[0] - last[0], m[1] - last[1]) : null; if (m && j != null && j <= AN_BALL_JUMP) { cur.t1 = q; cur.d += j; } else if (m) cur = { t0: q, t1: q, d: 0 }; else cur = null; last = m || null; if (cur && cur.d > 6 && (!best || cur.d > best.d)) best = Object.assign({}, cur); }
      return best && best.t1 - best.t0 >= 0.8 ? best : null; }, S0);
    c.log('  ball window ' + JSON.stringify(c.state.bw));
  },
  lines: [
  S('Version four point two adds a whole group of analysis graphics, worked out from where the players are.',
    '৪.২-এ এসেছে অ্যানালাইসিস গ্রাফিক্সের পুরো একটা গ্রুপ – প্লেয়াররা কোথায় আছে তা থেকে হিসাব করা।', null, { card: true }),
  S('They are in the palette, under Analysis. Most of them need the pitch calibration, because they work in metres.',
    'এগুলো প্যালেটে, 📊 Analysis-এর নিচে। বেশিরভাগের জন্য পিচ ক্যালিব্রেশন লাগে, কারণ এগুলো মিটারে হিসাব করে।',
    async c => { await c.hold(6); await c.hl(await anaBox(c), 70, '📊 Analysis'); }),
  S('Vision: click a player, then where he looks, a spot or a team-mate. A glass cone opens from his eyes, with his side vision and distance arcs.',
    'Vision: একজন প্লেয়ারে ক্লিক করুন, তারপর সে কোথায় তাকাচ্ছে – একটা জায়গা বা সতীর্থ। চোখ থেকে কাঁচের কোন খোলে, পাশের দৃষ্টি আর দূরত্বের আর্কসহ।',
    async c => { await tool(c, 'vision'); await boxes(c); const a = await near(c, M.ana.vision[0]); const tm = await c.ev(id => TR.tracks.find(k => k.id === id).team, a); const b = await near(c, M.ana.vision[1], tm); await clickTrack(c, a, 4); await clickTrack(c, b, 4); await c.play(2.8); }),
  S('In the gear options, show his blind side: a dark striped fan behind him.',
    '⚙ অপশনে তার ব্লাইন্ড সাইড দেখান – পেছনে কালো ডোরাকাটা পাখা।',
    async c => { await styleOpen(c, 'vision'); await opt(c, 'blind', true); await c.hold(8); await styleClose(c); await c.play(1.8, { from: S0 + 1.2 }); }),
  S('Scan: click a player, then where he faces. His checks over both shoulders sweep round him on a dial, and they are counted.',
    'Scan: একজন প্লেয়ারে ক্লিক করুন, তারপর সে কোনদিকে মুখ করে আছে। কাঁধের ওপর দিয়ে তার চেকগুলো ডায়ালে ঘুরে দেখায়, আর গোনা হয়।',
    async c => { await fresh(c, S0); await tool(c, 'scan'); await boxes(c); await clickTrack(c, await near(c, M.ana.scan[0]), 4); await clickPitch(c, M.ana.scan[1], 4); await c.play(5.0); }),
  S('Passes: click the player on the ball. Green lanes are open, amber are tight, red are cut out, and the best option pulses.',
    'Passes: বল যার পায়ে তাকে ক্লিক করুন – সবুজ লেন খোলা, হলুদ ঝুঁকির, লাল কাটা পড়া, আর সেরা অপশনটা জ্বলে ওঠে।',
    async c => { await fresh(c, S0); await tool(c, 'passes'); await boxes(c); await clickTrack(c, await near(c, M.ana.passes), 4); await c.play(3.4); }),
  S('Pressure: click a player. The opponents within ten metres close him down, redder and wider the closer they are.',
    'Pressure: একজন প্লেয়ারে ক্লিক করুন – ১০ মিটারের মধ্যের প্রতিপক্ষরা তাকে চাপ দেয়, যত কাছে তত লাল আর মোটা।',
    async c => {
      await fresh(c, S0); await tool(c, 'pressure'); await boxes(c);
      const id = await c.ev(() => { const t = video.currentTime, all = TR.tracks.filter(tk => tk.kind === 'player' && (tk.team === 'Home' || tk.team === 'Away') && annPos(tk, t) && annPos(tk, t).m && annPos(tk, t).y > 0.3 && annPos(tk, t).x > 0.25); const n = tk => all.filter(o => o.team !== tk.team && Math.hypot(annPos(o, t).m[0] - annPos(tk, t).m[0], annPos(o, t).m[1] - annPos(tk, t).m[1]) < 10).length; return (all.slice().sort((p, q) => n(q) - n(p))[0] || {}).id; });
      c.state.pressed = id; await clickTrack(c, id, 4); await c.play(3.2);
    }),
  S('Shadow: click the pressing player, then the player on the ball. You see the cover shadow behind the presser, and who it cuts off.',
    'Shadow: প্রেস করা প্লেয়ারে ক্লিক করুন, তারপর বল যার পায়ে – প্রেসারের পেছনের কভার শ্যাডো, আর কে কাটা পড়ল।',
    async c => { await fresh(c, S0); await tool(c, 'cover'); await boxes(c); const p = await near(c, M.ana.shadow[0]); const b = await near(c, M.ana.shadow[1], '!' + p); await clickTrack(c, p, 4); await clickTrack(c, b, 4); await c.play(3.2); }),
  S("Space: click the pitch. Every player's space appears in his team's colour, the front line between the teams in white, and each team's share at the top.",
    'Space: মাঠে ক্লিক করুন – প্রত্যেক প্লেয়ারের জায়গা দলের রঙে, দুই দলের সীমারেখা সাদায়, আর ওপরে কোন দলের কত ভাগ।',
    async c => { await fresh(c, S0); await tool(c, 'space'); await clickPitch(c, M.ana.space, 3); await c.play(3.8); }),
  S('Shot: click the shooter. You see his angle to the posts, the distance, and how much of the goal is open or blocked.',
    'Shot: যে শট নিচ্ছে তাকে ক্লিক করুন – পোস্ট পর্যন্ত কোণ, দূরত্ব, আর গোলের কতটা খোলা বা আটকানো।',
    async c => {
      await fresh(c, S0); await tool(c, 'shot'); await boxes(c);
      const id = await c.ev(() => { const t = video.currentTime, att = ['Home', 'Away'].find(tm => anGoal(tm, t).x > 52.5) || 'Home'; const all = TR.tracks.filter(tk => tk.kind === 'player' && tk.team === att && tk.label !== 'GK' && annPos(tk, t) && annPos(tk, t).m && annPos(tk, t).x < 0.92); return (all.sort((p, q) => annPos(q, t).m[0] - annPos(p, t).m[0])[0] || {}).id; });
      await clickTrack(c, id, 4); await c.play(3.2);
    }),
  S('Free kick: click where the ball lies. You get the nine point one five metre circle, the wall, the angle, and the distance to goal.',
    'Free kick: বল যেখানে আছে সেখানে ক্লিক করুন – ৯.১৫ মিটারের বৃত্ত, দেয়াল, কোণ আর গোলের দূরত্ব।',
    async c => { await fresh(c, T0); await tool(c, 'freekick'); await clickPitch(c, M.ana.freekick, 3); await c.play(3.4); }),
  S('Grid: click the pitch. Thirds, the five lanes and the half-spaces, named on the grass.',
    'Grid: মাঠে ক্লিক করুন – থার্ড, পাঁচটা লেন আর হাফ-স্পেস, নামগুলো মাঠের ওপর লেখা।',
    async c => { await fresh(c, S0); await tool(c, 'pitch'); await clickPitch(c, M.ana.grid, 3); await c.play(2.8); }),
  S('In the gear options, choose the eighteen zones, and light up zone fourteen.',
    '⚙ অপশনে ১৮টা জোন বেছে নিন, আর জোন ১৪ আলোকিত করুন।',
    async c => { await styleOpen(c, 'pitch'); await opt(c, 'grid', 'zones18'); await opt(c, 'hi', 'zone14'); await c.hold(6); await styleClose(c); await c.hold(20); }),
  S('Timer: click where the clock goes, and give it a text. It counts the seconds to a target, and turns red after it.',
    'Timer: ঘড়ি যেখানে বসবে সেখানে ক্লিক করুন, একটা লেখা দিন – টার্গেট পর্যন্ত সেকেন্ড গোনে, তারপর লাল হয়ে যায়।',
    async c => { await fresh(c, S0); await tool(c, 'timer'); await clickPic(c, 0.84, 0.16); await c.zoom('full', 8); await c.dialogType('Counter-press'); await c.zoom('wide', 8); await c.play(6.4); }),
  S('Ball trail: when the ball is tracked, its path shows as a glowing comet.',
    'Ball trail: বল ট্র্যাক করা থাকলে তার পথটা জ্বলন্ত ধূমকেতুর মতো দেখায়।',
    async c => { const bw = c.state.bw; const t = bw ? Math.max(0.5, bw.t0 - 0.2) : S0; await fresh(c, t); await tool(c, 'balltrail'); await clickPic(c, 0.5, 0.55, 3); await c.play(bw ? Math.min(4, bw.t1 - bw.t0 + 1.2) : 3); }),
  S('You can also type them, or say them: space control, pitch grid, pressure nine, passing options four.',
    'টাইপ করে বা মুখে বলেও দেওয়া যায়: “space control”, “pitch grid”, “pressure nine”, “passing options four”।',
    async c => { await fresh(c, S0); await c.zoom('full', 10); await c.clickSel('#cmdInput'); await c.type('space control'); await c.key('Enter', 'Enter'); await c.ev(() => { document.activeElement && document.activeElement.blur(); }); await c.zoom('wide', 10); await c.play(2.4); })
] },

// ================================================================ 6  zones
{ title: 'Zone shapes', tag: 'ZONES', bn: 'জোনের আকার', before: async c => { await reset(c, { t: S0 }); await palette(c); c.crop('wide'); }, lines: [
  S('Zones can now be any shape, and they can count the players inside.',
    'জোন এখন যেকোনো আকারের হতে পারে, আর ভেতরের প্লেয়ারদের গুনতেও পারে।', null, { card: true }),
  S('The shapes have their own row under the tools: rectangle, rounded box, circle, triangle, diamond, hexagon, polygon, and free.',
    'টুলগুলোর নিচে আকারের আলাদা সারি: আয়তক্ষেত্র, গোল কোণার বাক্স, বৃত্ত, ত্রিভুজ, রম্বস, ষড়ভুজ, বহুভুজ আর ফ্রি।',
    async c => { await c.hold(4); await c.hl('#annBar .ashapes', 75, 'Zone shapes'); }),
  S('Circle: choose it, press in the middle, and drag out to the edge. Its handles make it an oval.',
    'বৃত্ত: বেছে নিয়ে মাঝখানে চাপুন, কিনারা পর্যন্ত টেনে আনুন – হ্যান্ডেল টেনে ডিম্বাকার করা যায়।',
    async c => { await zshape(c, 'ellipse'); await dragPitch(c, M.zones.circle[0], M.zones.circle[1]); if (await c.ev(() => Dlg.isOpen())) { await c.zoom('full', 8); await c.dialogType('A'); await c.zoom('wide', 8); } await c.play(1.8); }),
  S('Diamond, hexagon and the rounded box: drag across their box.',
    'রম্বস, ষড়ভুজ আর গোল কোণার বাক্স: বাক্সের এক কোণা থেকে আরেক কোণায় টানুন।',
    async c => {
      for (const [s, A, B, n] of [['diamond', M.zones.diamond[0], M.zones.diamond[1], 'B'], ['hex', M.zones.hex[0], M.zones.hex[1], 'C']]) {
        await c.seek(S0); await zshape(c, s); await dragPitch(c, A, B);
        if (await c.ev(() => Dlg.isOpen())) { await c.zoom('full', 6); await c.dialogType(n); await c.zoom('wide', 6); }
      }
      await c.seek(S0); await c.play(1.6);
    }),
  S('A drawn box zone can change its shape later, in the gear options.',
    'আঁকা বাক্স-জোনের আকার পরে ⚙ অপশনে বদলানো যায়।',
    async c => { await c.ev(() => { const a = TR.anns.find(a => a.shape === 'diamond') || TR.anns[TR.anns.length - 1]; if (a) { TR.anns = TR.anns.filter(x => x !== a).concat([a]); } }); await styleOpen(c, 'zone'); await opt(c, 'shape', 'rounded'); await c.hold(8); await styleClose(c); await c.hold(10); }),
  S('Players inside counts the players of each team standing in the zone, for example three against two.',
    '“Players inside” জোনের ভেতরে প্রতিটা দলের কতজন দাঁড়িয়ে আছে গোনে – যেমন ৩ বনাম ২।',
    async c => {
      await fresh(c, S0); await zshape(c, 'rounded');
      const m = await c.ev(Z => { const t = video.currentTime; let best = null, bd = 1e9; TR.tracks.forEach(tk => { if (tk.kind !== 'player') return; const p = annPos(tk, t); if (!p || !p.m) return; const d = Math.hypot(p.m[0] - Z.overload[0], p.m[1] - Z.overload[1]); if (d < bd) { bd = d; best = p.m; } }); return best; }, M.zones);
      await dragPitch(c, [Math.round(m[0] - 9), Math.round(m[1] - 7)], [Math.round(m[0] + 9), Math.round(m[1] + 7)]);
      if (await c.ev(() => Dlg.isOpen())) { await c.zoom('full', 6); await c.dialogType('Overload'); await c.zoom('wide', 6); }
      await styleOpen(c, 'zone'); await opt(c, 'count', true); await styleClose(c); await c.play(2.4, { from: S0 });
    })
] },

// ================================================================ 7  the code window
{ title: 'The code window', tag: 'CODE WINDOW', bn: 'কোডিং উইন্ডো',
  before: async c => { await reset(c, { t: M.cw[0] - 1 }); await cwClean(c); await c.ev(() => { document.querySelector('#rightTabs [data-tab="code"]').click(); const m = $('#right').parentElement; m.style.removeProperty('--sideW'); try { localStorage.removeItem('vt_sideW'); } catch (e) { /* */ } window.dispatchEvent(new Event('resize')); }); await c.wait(800); },
  lines: [
  S('Version four point three brings a code window like Sportscode: your own layout of big buttons for tagging.',
    '৪.৩ এনেছে Sportscode-এর মতো কোডিং উইন্ডো – ট্যাগ করার জন্য বড় বড় বাটনের নিজের লেআউট।', null, { card: true }),
  S('It is in the Code tab, and it starts from a football template, with your own codes.',
    'এটা Code ট্যাবে আছে, আর শুরু হয় ফুটবল টেমপ্লেট থেকে – আপনার নিজের কোডগুলো দিয়ে।',
    async c => { await c.hold(4); await c.hl('#codeWindow .cwl-root', 60, 'Code window'); }),
  S('To see it bigger, drag the left edge of the panel. A double-click gives the normal width back.',
    'বড় করে দেখতে প্যানেলের বাম কিনারা টেনে আনুন। ডাবল-ক্লিক করলে আগের মাপে ফেরে।',
    async c => {
      const g = await c.box('#sideGrip'); const a = [g[0] + 4, g[1] + 330], b = [g[0] - 420, g[1] + 330];
      await c.drag(a, b, 18, { each: () => c.ev(() => window.dispatchEvent(new Event('resize'))), after: 4 });
      await c.ev(() => window.dispatchEvent(new Event('resize'))); await c.wait(600);
      c.state.cv = await codeView(c); await c.hold(4); await c.zoom(c.state.cv, 14);
    }),
  S('The frames hold Possession, Phases and Set pieces, the events by category, the outcomes, your label groups, and the home players. At the top are the two teams.',
    'ফ্রেমগুলোতে আছে Possession, Phases, Set pieces, ক্যাটাগরি অনুযায়ী ইভেন্ট, outcome, আপনার লেবেল গ্রুপ আর হোম প্লেয়াররা। ওপরে দুই দল।',
    async c => {
      for (const t of ['Possession', 'Phases', 'Set pieces', 'In possession', 'Outcome', 'Players – Chelsea']) { const id = await frameId(c, t); if (id) await c.hl(`#codeWindow [data-id="${id}"]`, 20, t); }
      const a = await cwBox(c, 'team:Home'), b = await cwBox(c, 'team:Away'); if (a && b) await c.hl([a[0], a[1], b[0] + b[2] - a[0], a[3]], 24, 'Chelsea · Liverpool');
    }),
  S('An event button tags at once, with its lead and lag time. Press Pass.',
    'ইভেন্ট বাটন সাথে সাথে ট্যাগ করে, lead আর lag সময়সহ। Pass চাপুন।', async c => { await c.seek(M.cw[0]); await cwPress(c, 'pass', 12); }),
  S('Then its outcome, and the player. They go to the latest tag, and they light up.',
    'তারপর এর outcome, আর প্লেয়ার চাপুন – এগুলো শেষ ট্যাগে যায়, আর জ্বলে ওঠে।',
    async c => { await cwPress(c, await outcomeRef(c, M.cwOutcome), 10); await cwPress(c, await playerRef(c, M.cwPlayer), 14); }),
  S('Phase buttons, with the stopwatch sign, run until you press them again. A running phase glows with its timer.',
    '⏱ চিহ্নের phase বাটন আবার না চাপা পর্যন্ত চলতে থাকে – চলমান phase টাইমারসহ জ্বলে থাকে।',
    async c => { await cwPress(c, 'buildup', 4); await c.play(2.6, { cw: true, ann: false }); }),
  S('Links connect the buttons. Build-up has an activation link to In possession, so pressing Build-up started In possession as well.',
    'লিংক বাটনগুলোকে জুড়ে দেয়। Build-up থেকে In Possession-এ activation লিংক আছে – তাই Build-up চাপায় In Possession-ও চালু হয়েছে।',
    async c => { await c.hold(10); await c.hl(await cwBox(c, 'inposs'), 70, '⟶ activation'); }),
  S('Now press High press. It activates Out of possession. That one is exclusive with In possession, so In possession stops, and it also deactivates Build-up.',
    'এবার High Press চাপুন – এটা Out of Possession চালু করে। ওটা In Possession-এর সাথে exclusive, তাই In Possession থামে, আর Build-up-ও বন্ধ করে।',
    async c => { await c.play(1.4, { cw: true, ann: false }); await cwPress(c, 'highpress', 10); const id = await frameId(c, 'Possession'), p = await frameId(c, 'Phases'); if (id) await c.hl(`#codeWindow [data-id="${id}"]`, 40, '⟷ exclusive'); if (p) await c.hl(`#codeWindow [data-id="${p}"]`, 40, '⊣ deactivation'); }),
  S('Everything happens at the same moment, and one Control Z undoes the whole press, links included.',
    'সবকিছু একই মুহূর্তে ঘটে, আর একটা Ctrl+Z লিংকসহ পুরো চাপটা ফিরিয়ে নেয়।',
    async c => { await c.ev(() => { document.activeElement && document.activeElement.blur(); }); await c.hold(8); await c.key('Ctrl + Z', 'Control+z', { after: 26 }); await c.key('Ctrl + Y', 'Control+y', { after: 20 }); }),
  S('The timeline shows the phases as bars, and the events as short tags.',
    'টাইমলাইনে phase-গুলো বার হিসেবে, আর ইভেন্টগুলো ছোট ট্যাগ হিসেবে দেখা যায়।',
    async c => { const t = await c.box('#timeline'); await c.zoom([t[0], t[1] - 30, t[2], t[3] + 40], 12); await c.hold(60); await c.zoom(c.state.cv, 12); }),
  S('The team buttons choose the team for the new tags.',
    'দলের বাটন দিয়ে বেছে নিন নতুন ট্যাগ কোন দলের হবে।', async c => { await cwPress(c, 'team:Away', 18); await cwPress(c, 'team:Home', 10); }),
  S('Hotkeys work through the links too: the letters on the buttons. Press M for Mid block, and High press stops.',
    'হটকিও লিংক মেনে কাজ করে – বাটনের কোণার অক্ষরগুলো। Mid Block-এর জন্য M চাপুন, High Press থেমে যায়।',
    async c => { await c.play(1.0, { cw: true, ann: false }); await c.ev(() => { document.activeElement && document.activeElement.blur(); }); await c.key('M', 'm', { after: 24 }); }),
  S('And so do voice and typed commands. Type counter attack, and In possession starts with it.',
    'ভয়েস আর টাইপ করা কমান্ডও তাই। “counter attack” টাইপ করুন – সাথে In Possession-ও চালু হয়।',
    async c => { await c.play(1.0, { cw: true, ann: false }); await c.zoom('full', 10); await c.clickSel('#cmdInput'); await c.type('counter attack'); await c.key('Enter', 'Enter', { after: 4 }); await c.ev(() => { document.activeElement && document.activeElement.blur(); }); await c.zoom(c.state.cv, 10); await c.hold(20); })
] },

// ================================================================ 8  on a second monitor
{ title: 'On a second monitor', tag: 'TWO MONITORS', bn: 'দুই মনিটরে',
  before: async c => {
    await c.ev(async () => { if (typeof CWH !== 'undefined' && CWH.popped) await cwDock(); document.querySelector('#rightTabs [data-tab="code"]').click(); video.pause(); });
    if (c.pop) await c.popClose(); c.setView('main'); c.crop('full'); await c.wait(600);
    await c.ev(() => { const w = $('#codeWindow'); if (w) w.scrollIntoView({ block: 'start' }); });
  },
  lines: [
  S('With two monitors, keep the video on one, and the code window on the other.',
    'দুটো মনিটর থাকলে একটায় ভিডিও, আরেকটায় কোডিং উইন্ডো রাখুন।', null, { card: true }),
  S('Press Pop out. The code window opens in its own window: on the second monitor when there is one, and next time where you left it.',
    '⧉ Pop out চাপুন – কোডিং উইন্ডো নিজের আলাদা উইন্ডোতে খোলে; দ্বিতীয় মনিটর থাকলে সেখানেই, আর পরের বার যেখানে রেখেছিলেন সেখানে।',
    async c => { await c.hl('#codeWindow .cwl-popbtn', 20, '⧉ Pop out'); await c.popOpen(); await c.cursorOff(); c.setView('dual'); await c.hold(12); }),
  S('Here are the two monitors: the video, the timeline and everything else stay on the first, and the buttons are on the second.',
    'এই হলো দুই মনিটর – ভিডিও, টাইমলাইন আর বাকি সব প্রথমটায়, আর বাটনগুলো দ্বিতীয়টায়।', async c => { await c.hold(30); }),
  S('The Code tab says where it is, with a button to bring it back.',
    'Code ট্যাব জানিয়ে দেয় উইন্ডোটা কোথায়, আর ফিরিয়ে আনার বাটনও থাকে।',
    async c => { c.setView('main'); const b = await c.box('#codeWindow .cwl-away'); if (b) { await c.zoom([b[0] - 60, b[1] - 80, b[2] + 120, b[3] + 160], 12); await c.hl('#codeWindow .cwl-away', 40); await c.zoom('full', 10); } }),
  S('On the second monitor, press the buttons just as before. The tags go into the main window.',
    'দ্বিতীয় মনিটরে আগের মতোই বাটন চাপুন – ট্যাগগুলো মূল উইন্ডোতে চলে যায়।',
    async c => { c.setView('pop'); await c.hold(6); await c.seek(M.cw[1]); await pPress(c, 'pass', 8); await pPress(c, await outcomeRef(c, 'Successful'), 8); await pPress(c, 'outposs', 10); }),
  S('Running phases glow with their timers there too, and the labels of the latest tag light up.',
    'সেখানেও চলমান phase টাইমারসহ জ্বলে, আর শেষ ট্যাগের লেবেলগুলো জ্বলে ওঠে।', async c => { await c.play(3.0, { cw: true, ann: false }); }),
  S('The keys work there as in the main window: the hotkeys, Space to play and pause, the arrows, and Control Z. F11 fills the screen with the buttons.',
    'সেখানে কী-বোর্ডও মূল উইন্ডোর মতোই কাজ করে – হটকি, প্লে/পজের জন্য Space, অ্যারো কী আর Ctrl+Z। F11 চাপলে বাটনগুলো পুরো স্ক্রিন জুড়ে যায়।',
    async c => { c.setView('dual'); await c.key('T', 't', { pop: true, after: 14 }); await c.key('Space', null, { pop: true, after: 0 }); await c.play(1.6, { cw: true, ann: false }); await c.key('Space', null, { pop: true, after: 6 }); c.setView('pop'); await c.key('F11', null, { pop: true, after: 10 }); })
] },

// ================================================================ 9  edit mode (in its own window)
{ title: 'Editing the code window', tag: 'EDIT MODE', bn: 'কোডিং উইন্ডো এডিট',
  before: async c => {
    if (!c.pop) { await c.ev(async () => { if (typeof CWH !== 'undefined' && CWH.popped) await cwDock(); document.querySelector('#rightTabs [data-tab="code"]').click(); }); await c.wait(500); await c.ev(() => { const w = $('#codeWindow'); if (w) w.scrollIntoView({ block: 'start' }); }); await c.popOpen(); }
    await c.cursorOff(); c.setView('pop');
    await c.pop.evaluate(() => { if (view.edit) view.setEdit(false); });
  },
  lines: [
  S('Everything in the code window can be changed. Press Edit, or Control E. It works the same here and in the Code tab.',
    'কোডিং উইন্ডোর সবকিছুই বদলানো যায় – ✎ Edit চাপুন, বা Ctrl+E। এখানে আর Code ট্যাবে একইভাবে কাজ করে।', null, { card: true }),
  S('In edit mode the buttons do not tag. On the right, a panel shows the properties of what you select.',
    'এডিট মোডে বাটন চাপলে ট্যাগ হয় না। ডানে একটা প্যানেলে সিলেক্ট করা জিনিসের প্রপার্টি দেখা যায়।',
    async c => { await c.pclick('.cwl-editbtn', { after: 10 }); await c.hl('.cwl-props', 40, 'Properties', { pop: true }); await c.hl('.cwl-ebar', 36, 'Edit bar', { pop: true }); }),
  S('Drag a button to move it. It snaps to a grid. Drag its corner to make it bigger.',
    'বাটন টেনে সরান – গ্রিডে বসে যায়। কোণা টেনে বড় করুন।',
    async c => {
      const id = await pId(c, 'save'); const a = await c.pat(`[data-id="${id}"]`), b = await c.pat(`[data-id="${id}"]`, 1, 1);
      await c.pdrag(a, [a[0] + 130, a[1]], 16, { after: 6 });
      const h = await c.pat(`[data-id="${id}"] .cwl-h`); if (h) await c.pdrag(h, [h[0] + 50, h[1] + 14], 12, { after: 8 });
      void b;
    }),
  S('In the properties, change its colour, its shape, its text size, or which code it tags.',
    'প্রপার্টিতে বদলান রং, আকার, লেখার সাইজ, বা কোন কোড ট্যাগ করবে।',
    async c => {
      await c.pselect('.cwl-props [data-p="shape"]', 'pill'); await c.hold(6);
      const p = await c.pat('.cwl-props [data-p="fs"]'); if (p) { await c.pclickAt(p[0], p[1]); await c.pop.evaluate(() => { const i = document.querySelector('.cwl-props [data-p="fs"]'); i.value = '21'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await c.hold(8); }
      const q = await c.pat('.cwl-props [data-p="col"]'); if (q) { await c.pclickAt(q[0], q[1]); await c.pop.evaluate(() => { const i = document.querySelector('.cwl-props [data-p="col"]'); i.value = '#a78bfa'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await c.hold(10); }
    }),
  S('Shift-click, or drag across the empty space, to select several buttons. Then align them, spread them out, or colour them together.',
    'Shift চেপে ক্লিক করে, বা খালি জায়গায় টেনে, কয়েকটা বাটন একসাথে সিলেক্ট করুন – তারপর একসাথে সাজান, সমান দূরত্বে ছড়ান, বা রং দিন।',
    async c => {
      const a = await pId(c, 'gduel'), b = await pId(c, 'aduel');
      if (a && b) { await c.pclick(`[data-id="${a}"]`, { after: 4 }); await c.key('Shift', null, { pop: true, after: 0 }); await c.pop.keyboard.down('Shift'); await c.pclick(`[data-id="${b}"]`, { after: 6 }); await c.pop.keyboard.up('Shift'); }
      await c.hl('.cwl-props', 44, 'Two selected', { pop: true });
    }),
  S('Plus Code places one of your codes, or makes a new one right here: a name, event or phase, a colour, and a key.',
    '＋ Code দিয়ে আপনার কোনো কোড বসান, বা এখানেই নতুন একটা বানান – নাম, event না phase, রং আর কী।',
    async c => {
      await c.pop.keyboard.press('Escape'); await c.pclick('[data-add="code"]', { after: 12 });
      const n = await c.pat('.cwl-pick [data-nf="name"]'); if (n) { await c.pclickAt(n[0], n[1]); await c.type('Overload', { pop: true }); }
      await c.pselect('.cwl-pick [data-nf="type"]', 'duration'); await c.hold(6);
    }),
  S('Make it. The new code is saved in your settings, and its button appears in a free place.',
    'বানিয়ে ফেলুন – নতুন কোডটা সেটিংসে সেভ হয়, আর এর বাটন একটা খালি জায়গায় বসে।',
    async c => { await c.pclick('.cwl-pick [data-pk="newcode"]', { after: 14 }); const id = await pId(c, await c.ev(() => (config.codes.find(x => x.name === 'Overload') || {}).id)); if (id) await c.hl(`[data-id="${id}"]`, 40, 'Overload', { pop: true }); }),
  S('Plus Label does the same for labels, players, outcomes and the team buttons. Plus Frame and Plus Text group them and give them titles.',
    '＋ Label লেবেল, প্লেয়ার, outcome আর দলের বাটনের জন্য একই কাজ করে। ＋ Frame আর ＋ Text দিয়ে গ্রুপ করে টাইটেল দিন।',
    async c => { await c.hl('[data-add="label"]', 40, '＋ Label', { pop: true }); const a = await c.box('[data-add="frame"]', c.pop), b = await c.box('[data-add="text"]', c.pop); if (a && b) { const x = Math.min(a[0], b[0]); await c.hl([x, a[1], Math.max(a[0] + a[2], b[0] + b[2]) - x, a[3]], 40, '＋ Text · ＋ Frame', { pop: true }); } }),
  S('To draw a link, choose its kind: activation, exclusive, or deactivation. Then click one button, and then the other.',
    'লিংক আঁকতে এর ধরন বেছে নিন: activation, exclusive বা deactivation। তারপর একটা বাটনে, তারপর অন্যটায় ক্লিক করুন।',
    async c => {
      await c.pclick('[data-link="activate"]', { after: 6 });
      const o = await pId(c, await c.ev(() => (config.codes.find(x => x.name === 'Overload') || {}).id)), i = await pId(c, 'inposs');
      if (o && i) { await c.pclick(`[data-id="${o}"]`, { after: 4 }); const p = await c.pat(`[data-id="${i}"]`); await c.pmove(p[0], p[1]); await c.ring(p[0], p[1], c.pop); await c.pop.mouse.down(); await c.pop.mouse.up(); await c.hold(12); }
      await c.pop.keyboard.press('Escape'); await c.hold(4);
    }),
  S('Now Overload starts In possession whenever it is pressed. Point at a button to see its links.',
    'এখন Overload চাপলেই In Possession চালু হবে। কোনো বাটনের ওপর মাউস রাখলে তার লিংকগুলো দেখা যায়।',
    async c => { const i = await pId(c, 'highpress'); const p = await c.pat(`[data-id="${i}"]`); if (p) { await c.pmove(p[0], p[1]); await c.hold(40); } }),
  S('The properties list the links of the selected button, and the cross removes one.',
    'সিলেক্ট করা বাটনের লিংকগুলো প্রপার্টিতে তালিকা আকারে থাকে, আর ✕ দিয়ে একটা মুছে ফেলা যায়।',
    async c => { const i = await pId(c, 'highpress'); await c.pclick(`[data-id="${i}"]`, { after: 8 }); await c.hl('.cwl-props', 46, 'Links', { pop: true }); }),
  S('Control Z undoes a change, and Done leaves edit mode. Every change is saved at once.',
    'Ctrl+Z একটা পরিবর্তন ফিরিয়ে নেয়, আর ✓ Done এডিট মোড থেকে বের করে। প্রতিটা পরিবর্তন সাথে সাথে সেভ হয়।',
    async c => { await c.hl('[data-act="undo"]', 20, 'Ctrl+Z', { pop: true }); await c.pclick('[data-act="done"]', { after: 14 }); }),
  S('Press the new Overload button: it starts, and In possession runs with it.',
    'নতুন Overload বাটন চাপুন – এটা চালু হয়, আর সাথে In Possession-ও চলে।',
    async c => { await c.seek(M.cw[2]); const ref = await c.ev(() => (config.codes.find(x => x.name === 'Overload') || {}).id); await pPress(c, ref, 6); await c.play(1.6, { cw: true, ann: false }); })
] },

// ================================================================ 10  several windows
{ title: 'Several code windows', tag: 'WINDOWS', bn: 'একাধিক উইন্ডো',
  before: async c => {
    if (!c.pop) { await c.ev(async () => { if (typeof CWH !== 'undefined' && CWH.popped) await cwDock(); document.querySelector('#rightTabs [data-tab="code"]').click(); }); await c.wait(500); await c.ev(() => { const w = $('#codeWindow'); if (w) w.scrollIntoView({ block: 'start' }); }); await c.popOpen(); }
    await c.cursorOff(); c.setView('pop'); await c.pop.evaluate(() => { if (view.edit) view.setEdit(false); });
  },
  lines: [
  S('You can keep several code windows, for example one for the match, and one for set pieces.',
    'একাধিক কোডিং উইন্ডো রাখা যায় – যেমন একটা ম্যাচের জন্য, আরেকটা সেট পিসের জন্য।', null, { card: true }),
  S('The three dots menu makes a new empty window, a new one from the football template, or a copy of this one. It also renames and deletes.',
    '⋯ মেনু থেকে নতুন খালি উইন্ডো, ফুটবল টেমপ্লেট থেকে নতুন, বা এটার কপি বানান – নাম বদল আর মুছে ফেলাও এখানে।',
    async c => { await c.pclick('.cwl-menubtn', { after: 8 }); await c.hl('.cwl-menu', 60, '⋯', { pop: true }); }),
  S('Choose a copy, and give it a name.', 'কপি বেছে নিন, আর একটা নাম দিন।',
    async c => {
      await c.pclick('.cwl-menu [data-cmd="duplicate"]', { after: 14 });
      await c.pclick('.cwl-menubtn', { after: 6 }); await c.pclick('.cwl-menu [data-cmd="rename"]', { after: 8 });
      const i = await c.pat('#cwDlgI'); if (i) { await c.pclickAt(i[0], i[1]); await c.pop.keyboard.press('Control+a'); await c.type('Set pieces', { pop: true }); await c.hold(6); await c.pclick('#cwDlgO', { after: 12 }); }
    }),
  S('The list at the top switches between your windows.', 'ওপরের তালিকা থেকে উইন্ডোগুলোর মধ্যে বদলান।',
    async c => { const ids = await c.ev(() => cwStore().windows.map(w => w.id)); await c.pselect('.cwl-win', ids[0]); await c.hold(14); await c.pselect('.cwl-win', ids[ids.length - 1]); await c.hold(8); await c.pselect('.cwl-win', ids[0]); }),
  S('Export saves a window as a file, with the codes and labels it uses. Import brings it into another computer, matching the codes by name.',
    'Export একটা উইন্ডো ফাইল হিসেবে সেভ করে, এর কোড আর লেবেলসহ। Import অন্য কম্পিউটারে আনে – কোডগুলো নাম দেখে মিলিয়ে।',
    async c => { await c.pclick('.cwl-menubtn', { after: 6 }); const a = await c.box('.cwl-menu [data-cmd="export"]', c.pop), b = await c.box('.cwl-menu [data-cmd="import"]', c.pop); if (a && b) await c.hl([a[0], a[1], Math.max(a[2], b[2]), b[1] + b[3] - a[1]], 60, '⬇ Export · ⬆ Import', { pop: true }); await c.pop.mouse.click(5, 870); await c.hold(4); }),
  S('Back to the main window, or closing this window, puts the code window back into the Code tab.',
    '“⇲ Back to the main window” চাপলে বা উইন্ডোটা বন্ধ করলে কোডিং উইন্ডো আবার Code ট্যাবে ফিরে আসে।',
    async c => {
      c.setView('dual'); await c.hold(6);
      const p = await c.pat('.cwl-popbtn'); await c.pmove(p[0], p[1]); await c.ring(p[0], p[1], c.pop);
      await c.pop.evaluate(() => { document.querySelector('.cwl-popbtn').click(); }).catch(() => {});
      await c.wait(1200); c.pop = null; c.setView('main');
      await c.ev(() => { const w = $('#codeWindow'); if (w) w.scrollIntoView({ block: 'start' }); }); await c.wait(500);
      c.state.cv = await codeView(c); await c.hold(6); if (c.state.cv) await c.zoom(c.state.cv, 12);
    }),
  S('In the Code tab, the list also has Classic, which shows the old button lists.',
    'Code ট্যাবের তালিকায় “Classic”-ও আছে – এটা পুরনো বাটনের লিস্ট দেখায়।',
    async c => { await c.select('#codeWindow .cwl-win', 'classic'); await c.hold(Math.round(c.FPS * 3.6)); const id = await c.ev(() => cwStore().windows[0].id); await c.select('#codeWindow .cwl-win', id); await c.hold(6); }),
  S('The windows are saved in your settings and in the project, so they are there the next time.',
    'উইন্ডোগুলো সেটিংসে আর প্রজেক্টে সেভ থাকে – পরের বারও পাবেন।', async c => { await c.zoom('full', 12); await c.hold(10); })
] },

// ================================================================ 11  the end
{ title: 'The end', tag: '', bn: 'শেষ', before: async c => { c.crop('full'); }, lines: [
  S("That's everything new in four point zero to four point three. Enjoy your analysis.",
    '৪.০ থেকে ৪.৩-এর সব নতুন জিনিস এই। ভালো বিশ্লেষণ হোক!', null, { card: ['TACTIQ ANALYST 4.3', 'Enjoy your analysis', 'ভালো বিশ্লেষণ হোক!'], gap: 1.2 })
] }
];
