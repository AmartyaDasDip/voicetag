/* TACTIQ ANALYST – 🪄 What stands out (5.0): the app looks at where the players stand and says what it sees – a free man
   between the lines, more attackers than defenders round the ball, a gap between the lines, a high line with space
   behind it, one against one on the wing, a run in behind, a stretched block, a press – and draws it. It also goes
   through the whole tracked video and lists these moments as clips.
   Everything is measured in metres from the tracking and the pitch calibration. It is a proposal: which of it matters
   for the match, the analyst decides. */
'use strict';
const MM = { found: null, kind: '', team: '', busy: false, stop: false, free: 8, gap: 15, look: null };
const MM_MIN = 40;   // going through a video, only moments at least this strong are listed
const MM_KINDS = {
  free: ['🙋', 'Free man'], over: ['➕', 'Overload'], behind: ['🏃', 'Run in behind'], wing: ['⚔', '1 v 1 on the wing'],
  gap: ['↕', 'Gap between the lines'], high: ['⇥', 'High line'], long: ['↔', 'Stretched block'], press: ['🔥', 'Press']
};

/* ---------------------------------------------------------------- the picture of a moment, in metres */
// who has the ball: from the ball and the players near it; without a tracked ball from the possession phases; else null
function mmPossession(t, segs) {
  const S = segs || (ballTrack() ? (possession(Math.max(0, t - 4), t + 1.5) || {}).segs : null), s = S && S.filter(q => q.t0 <= t + 0.05 && q.t1 >= t - 1.2).pop(); if (s) return s.team;
  const p = events.find(e => (e.codeId === 'inposs' || e.codeId === 'outposs') && e.start <= t && e.end >= t); return p ? (p.codeId === 'inposs' ? 'Home' : 'Away') : null;
}
// between the tag of a foul and the free kick after it the ball is not in play
function mmStopped(t) { const E = Memo.get('mmstops', () => sortedEvents().filter(e => /^foul/i.test(e.code || '') || e.codeId === 'freekick' || /free ?kick/i.test(e.code || '')).map(e => [e.t, /^foul/i.test(e.code || '')])); for (let i = 0; i + 1 < E.length; i++) if (E[i][1] && !E[i + 1][1] && E[i + 1][0] - E[i][0] < 90 && t > E[i][0] + 1.5 && t < E[i + 1][0] - 0.3) return true; return false; }
function mmScene(t, o = {}) {
  const { L, W } = pitchDims(), g = annGeo(t), P = []; if (!g) return null;
  TR.tracks.forEach(tk => {
    const q = tk.points; if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away') || !q.length || q[0].t > t + 0.6 || q[q.length - 1].t < t - 0.6) return;
    const p = annPos(tk, t); if (p && p.m && p.m[0] > -3 && p.m[0] < L + 3 && p.m[1] > -3 && p.m[1] < W + 3) P.push({ tk, team: tk.team, m: p.m, gk: isKeeper(tk) });
  });
  const b = ballTrack(), bp = b && ballAt(t, b), ball = bp ? toPitch(t, bp.x, bp.y) : null, own = o.own || { Home: annOwnGoal('Home', t), Away: annOwnGoal('Away', t) };
  // is this place in the picture? (a defender outside it would not be seen)
  const seen = (x, y) => { const q = annImg(g, clamp(x, 0, L), clamp(y, 0, W)); return !!q && q[0] > -0.01 && q[0] < 1.01 && q[1] > -0.01 && q[1] < 1.01; };
  // is the game stopped (a foul until its free kick, the ball out or lying still, everybody walking)? Only asked for while
  // going through a video
  let dead = false; if (o.segs !== undefined) {
    const at = u => { const q = b && ballAt(u, b); return q && toPitch(u, q.x, q.y); }, p0 = at(t - 1.2), p1 = at(t + 1.2), v = P.map(q => mmSpeed(q.tk, t)).filter(Boolean).map(q => Math.hypot(q[0], q[1])).sort((x, y) => x - y);
    dead = mmStopped(t) || (!!ball && ((!!p0 && !!p1 && anD(p0, ball) < 0.7 && anD(p1, ball) < 0.7) || ball[1] < -0.3 || ball[1] > W + 0.3 || ball[0] < -0.3 || ball[0] > L + 0.3)) || (v.length > 7 && v[v.length >> 1] < 0.45);
  }
  return { t, P, ball, own, L, W, seen, dead, poss: mmPossession(t, o.segs) };
}
const mmSpeed = (tk, t) => { const a = annPos(tk, t - 0.3), b = annPos(tk, t + 0.3); return a && b && a.m && b.m ? [(b.m[0] - a.m[0]) / 0.6, (b.m[1] - a.m[1]) / 0.6] : null; };

/* ---------------------------------------------------------------- what stands out in it */
// → [{ kind, team, score 0–100, title, text, who: the player it is about, ids: the players in it, draw: () => graphics }]
function mmLook(S) {
  const out = []; if (!S || S.P.length < 6 || S.dead) return out; const { L, W, ball } = S, near = (o, l) => l.map(q => [anD(o.m, q.m), q]).sort((a, b) => a[0] - b[0]);
  const side = (y, dir) => { const v = dir > 0 ? y : W - y; return v < W * 0.33 ? 'on the left' : v > W * 0.67 ? 'on the right' : 'in the middle'; }, r1 = v => Math.round(v * 10) / 10;
  for (const A of S.poss ? [S.poss] : ['Home', 'Away']) {
    const D = A === 'Home' ? 'Away' : 'Home', goal = S.own[D], dir = goal === 0 ? -1 : 1, att = S.P.filter(o => o.team === A && !o.gk), def = S.P.filter(o => o.team === D && !o.gk), dep = o => Math.abs(o.m[0] - goal);
    if (att.length < 2 || def.length < 4) continue; const U = def.length >= 7 ? swUnits(def, goal) : null, known = !!S.poss, line = def.concat(S.P.filter(o => o.team === D && o.gk)).map(dep).sort((a, b) => a - b), last = line.length > 1 ? line[1] : line[0];
    const noGk = !S.P.some(o => o.team === D && o.gk), inGoal = o => noGk && anD(o.m, [goal, W / 2]) < 15 && !S.P.some(q => q !== o && dep(q) < dep(o));   // alone nearest the goal, no goalkeeper known: that is the goalkeeper
    const holder = ball ? near({ m: ball }, att).filter(q => q[0] < 2.6).map(q => q[1])[0] : null, add = (kind, score, title, text, x) => out.push(Object.assign({ kind, team: A, t: S.t, score: Math.round(clamp(score * (known ? 1 : 0.6), 1, 100)), title, text, ids: [] }, x));
    // a free man: room round him that can be seen, near enough to the goal, not offside; between two lines counts most
    att.map(o => ({ o, d: near(o, def)[0][0], q: dep(o), g: anD(o.m, [goal, W / 2]) })).filter(x => x.d >= MM.free && x.g < 52 && !inGoal(x.o) && x.q > last - 0.7 && !(x.q < 6 && Math.abs(x.o.m[1] - W / 2) > W / 2 - 6) && [0, 1, 2, 3, 4, 5, 6, 7].filter(i => S.seen(x.o.m[0] + Math.cos(i * 0.785) * x.d, x.o.m[1] + Math.sin(i * 0.785) * x.d)).length >= 6).forEach(x => {
      const lines = U && U.length > 1 && x.q > U[0].d + 1 && x.q < U[1].d - 1 && Math.abs(x.o.m[1] - W / 2) < 18; if (!lines && x.g > 40) return;
      add('free', clamp((x.d - MM.free) * 5, 0, 30) + (lines ? 38 : 14) + clamp(50 - x.g, 0, 32), lines ? 'Free man between the lines' : 'Free man ' + side(x.o.m[1], dir), `${trackLabel(x.o.tk)}: ${r1(x.d)} m of room, ${Math.round(x.g)} m from goal`, { who: x.o.tk.id, ids: [x.o.tk.id], draw: () => mmFree(x, holder, A) });
    });
    // more attackers than defenders round the ball, past the first third
    if (ball && known && Math.abs(ball[0] - goal) < 66) {
      const C = [9, 12, 15].map(R => ({ R, a: att.filter(o => anD(o.m, ball) <= R), b: def.filter(o => anD(o.m, ball) <= R) })).filter(c => c.a.length >= 2 && c.a.length <= 5 && c.b.length >= 1 && c.a.length > c.b.length).sort((p, q) => (q.a.length - q.b.length) - (p.a.length - p.b.length) || p.R - q.R)[0];
      if (C && Math.min(...def.filter(o => !C.b.includes(o)).map(o => anD(o.m, ball)).concat(99)) > C.R + 2) add('over', 26 + (C.a.length - C.b.length) * 14 + clamp((66 - Math.abs(ball[0] - goal)) * 0.7, 0, 36), `${C.a.length} v ${C.b.length} ${side(ball[1], dir)}`, `${C.a.length} attackers, ${C.b.length} defender${C.b.length > 1 ? 's' : ''} within ${C.R} m of the ball`, { ids: C.a.concat(C.b).map(o => o.tk.id), draw: () => mmOver(C, A) });
    }
    // one against one on the wing: the second defender is far away
    if (known) att.forEach(o => {
      const y = Math.min(o.m[1], W - o.m[1]), n = near(o, def); if (y > 15 || dep(o) > 42 || (ball && anD(o.m, ball) > 3.2) || n[0][0] > 8 || !n[1] || n[1][0] < 11.5) return;
      add('wing', 40 + (42 - dep(o)) * 0.9 + (n[1][0] - 11.5) * 2, '1 v 1 ' + side(o.m[1], dir), `${trackLabel(o.tk)} against ${trackLabel(n[0][1].tk)}, the next defender ${Math.round(n[1][0])} m away`, { who: o.tk.id, ids: [o.tk.id, n[0][1].tk.id], draw: () => [{ type: 'link', tracks: [o.tk.id, n[0][1].tk.id], color: '#ffffff' }, { type: 'ring', tracks: [o.tk.id], color: teamColor(A), opt: { style: 'way' } }] });
    });
    // a run in behind: fast towards the goal, at the line or just past it
    if (known) att.forEach(o => {
      const q = dep(o); if (q > 50 || q < last - 7 || q > last + 6 || inGoal(o) || (holder && holder.tk === o.tk)) return; const v = mmSpeed(o.tk, S.t), sp = annSpeedAt(o.tk, S.t); if (!v || sp == null || sp < 5 || v[0] * dir < 4.2) return; const kmh = sp * 3.6;
      add('behind', 30 + (kmh - 17) * 2.4 + clamp(50 - q, 0, 25), 'Run in behind ' + side(o.m[1], dir), `${trackLabel(o.tk)} at ${Math.round(kmh)} km/h, ${r1(q - last) >= 0 ? Math.abs(r1(q - last)) + ' m before' : Math.abs(r1(q - last)) + ' m past'} the last line`, { who: o.tk.id, ids: [o.tk.id], draw: () => [{ type: 'trail', tracks: [o.tk.id], color: teamColor(A) }, { type: 'speed', tracks: [o.tk.id], color: '#ffd23b' }, { type: 'offside', tracks: [def[0].tk.id], team: D, text: 'Last line', color: '#ff4757' }] });
    });
    if (U && U.length > 1 && U[0].ps.length >= 3) {
      const g = U[1].d - U[0].d, inside = att.filter(o => dep(o) > U[0].d + 1 && dep(o) < U[1].d - 1), ys = U[0].ps.concat(U[1].ps);
      // a gap between the back line and the midfield, with somebody in it
      if (U[1].ps.length >= 2 && g >= MM.gap && U[0].d < 48 && inside.length) add('gap', 22 + (g - MM.gap) * 5 + inside.length * 10, 'Gap between the lines', `${r1(g)} m between ${teamName(D)}’s back line and midfield, ${inside.length} of ${teamName(A)} in it`, { team: D, ids: ys.concat(inside).map(o => o.tk.id), draw: () => [{ type: 'units', team: D, tracks: [], color: teamColor(D), opt: { between: 'first' } }].concat(inside.slice(0, 3).map(o => ({ type: 'ring', tracks: [o.tk.id], color: '#ffd23b', opt: { style: 'pro' } }))) });
      // a high line: how much is behind it
      const my = U[0].ps.reduce((a, o) => a + o.m[1], 0) / U[0].ps.length, open = [my - 12, my, my + 12].filter(y => S.seen(goal - dir * (U[0].d - 9), y)).length >= 2;
      const bd = ball ? Math.abs(ball[0] - goal) - U[0].d : null;   // how far in front of the line the ball is: near enough for a pass in behind
      if (U[0].d >= 40 && known && open && bd != null && bd > -1 && bd < 26) add('high', 30 + clamp((U[0].d - 40) * 2, 0, 26) + (26 - bd) * 0.8, 'High line', `${teamName(D)}’s back line ${Math.round(U[0].d)} m from its goal`, { team: D, ids: U[0].ps.map(o => o.tk.id), draw: () => [{ type: 'offside', team: D, tracks: [U[0].ps[0].tk.id], text: 'Back line', color: teamColor(D) }, { type: 'gtext', tracks: [], text: `${Math.round(U[0].d)} m`, pt: { m: [goal - dir * (U[0].d - 6), clamp(my, 14, W - 14)] }, color: '#ffffff' }] });
      // a stretched block
      const d = def.map(dep), len = Math.max(...d) - Math.min(...d); if (def.length >= 9 && len >= 45 && open) add('long', 18 + (len - 45) * 3, 'Stretched block', `${teamName(D)}: ${Math.round(len)} m from the last to the first player`, { team: D, ids: def.map(o => o.tk.id), draw: () => [{ type: 'units', team: D, tracks: [], color: teamColor(D), opt: { between: 'all' } }] });
    }
    // a press: the ball in the attackers' own third, three or more defenders round it
    if (ball && known && Math.abs(ball[0] - S.own[A]) < 36) { const n = def.filter(o => anD(o.m, ball) <= 10); if (n.length >= 3) add('press', 22 + (n.length - 2) * 16, `Press ${side(ball[1], dir)}`, `${n.length} of ${teamName(D)} within 10 m of the ball`, { team: D, ids: n.map(o => o.tk.id), draw: () => [{ type: 'zone', shape: 'ellipse', zone: mmBox(ball, 10), text: `${n.length} press`, tracks: [], color: '#ff8c1a' }].concat(n.map(o => ({ type: 'ring', tracks: [o.tk.id], color: teamColor(D), opt: { style: 'duo' } }))) }); }
  }
  // the best of a kind and team only (two free men are two)
  const cnt = {}; return out.sort((a, b) => b.score - a.score).filter(f => { const k = f.kind + f.team; cnt[k] = (cnt[k] || 0) + 1; return cnt[k] <= (f.kind === 'free' ? 2 : 1); });
}
const mmBox = (c, r) => [c[0] - r, c[1] - r, c[0] + r, c[1] + r].map(v => Math.round(v * 10) / 10);
function mmFree(x, holder, A) {
  const L = [{ type: 'zone', shape: 'ellipse', zone: mmBox(x.o.m, Math.min(x.d - 0.4, 9)), text: '', tracks: [], color: '#2ee58a' }, { type: 'ring', tracks: [x.o.tk.id], color: teamColor(A), opt: { style: 'sonar' } }, { type: 'label', tracks: [x.o.tk.id], text: `FREE · ${Math.round(x.d)} m`, color: '#2ee58a' }];
  if (holder && holder.tk.id !== x.o.tk.id && anD(holder.m, x.o.m) > 6) L.push({ type: 'arrow', tracks: [], pts: [{ m: holder.m.map(v => Math.round(v * 10) / 10) }, { m: x.o.m.map(v => Math.round(v * 10) / 10) }], color: '#ffffff' });
  return L;
}
function mmOver(C, A) {
  const all = C.a.concat(C.b), cx = all.reduce((s, o) => s + o.m[0], 0) / all.length, cy = all.reduce((s, o) => s + o.m[1], 0) / all.length, r = Math.max(5, ...all.map(o => anD([cx, cy], o.m))) + 1.6, D = A === 'Home' ? 'Away' : 'Home';
  return [{ type: 'zone', shape: 'ellipse', zone: mmBox([cx, cy], r), text: `${C.a.length} v ${C.b.length}`, tracks: [], color: teamColor(A) }].concat(C.a.map(o => ({ type: 'ring', tracks: [o.tk.id], color: teamColor(A), opt: { style: 'duo' } })), C.b.map(o => ({ type: 'ring', tracks: [o.tk.id], color: teamColor(D), opt: { style: 'classic' } })));
}

/* ---------------------------------------------------------------- drawing it */
// the graphics of a finding at its moment, one after another while the picture stands (stop: seconds, 0 = no ⏸)
function mmGraphics(f, stop = 5) {
  const t0 = Math.floor(f.t * 1000) / 1000, t1 = Math.min(video.duration || t0 + 3, t0 + 2.6), L = f.draw().map(a => Object.assign({ id: uid(), text: '', tracks: [], color: '#ffd23b', t0, t1 }, a));
  L.push({ id: uid(), type: 'caption', tracks: [], text: `${f.title} | ${f.text}`, color: teamColor(f.team), t0, t1 }); if (stop) L.push({ id: uid(), type: 'stop', tracks: [], text: '', color: '#ffd23b', t0, t1: Math.min(video.duration || t0 + 0.2, t0 + 0.2), hold: stop, opt: { order: 'one' } });
  return L;
}
function mmDraw(list, stop = 5) {
  checkpoint(); TR.anns = TR.anns || []; let n = 0; list.forEach(f => { if (TR.anns.some(a => a.mm === f.kind && Math.abs(a.t0 - f.t) < 0.4)) return; mmGraphics(f, stop).forEach(a => { a.mm = f.kind; TR.anns.push(a); }); n++; });
  annChanged(); return n;
}
const mmReady = () => { const c = TR.cals.some(q => q.type !== 'none'), p = TR.tracks.some(k => k.kind === 'player' && (k.team === 'Home' || k.team === 'Away') && k.points.length); return c && p ? '' : !p ? 'It needs the players on the pitch: Track tab → 🤖 Auto-detect.' : 'It needs a pitch calibration (Track tab).'; };
// 🪄 in the palette: what stands out at this moment, one click draws it
function mmAuto() {
  const why = hasVideo() ? mmReady() : 'Open a video first'; if (why) { toast('🪄 ' + why, 'bad', 3600); return; } video.pause(); const L = mmLook(mmScene(video.currentTime));
  if (!L.length) { toast('🪄 Nothing stands out here – go on a little, or let it go through the video (Matrix tab → 🪄 Moments)', 'info', 4200); return; }
  Dlg.open('🪄 What stands out here', `<div class="mmcards">${L.map((f, i) => `<div class="mmcard" data-mmi="${i}"><span class="i">${MM_KINDS[f.kind][0]}</span><span class="t"><b>${esc(f.title)}</b><i style="color:${esc(teamColor(f.team))}">${esc(teamName(f.team))}</i><br><span class="muted small">${esc(f.text)}</span></span><button class="small primary" data-mmd="${i}">✨ Draw it</button></div>`).join('')}</div><p class="muted small">Measured from the tracking. “Draw it” puts the graphics here with a ⏸ freeze of 5 s; everything can be changed afterwards.</p>`, [{ label: 'Close', value: 'no' }]);
  $('#dlgBody').querySelectorAll('[data-mmd]').forEach(b => { b.onclick = () => { const f = L[Number(b.dataset.mmd)]; mmDraw([f]); if (Dlg.cur) Dlg.cur.done('drawn'); toast(`🪄 ${f.title} – drawn. ▶ shows it`, 'ok', 3200); }; });
}
// 🪄 in the show: the strongest finding comes in at once; again: the next one
function mmShow() {
  const why = mmReady(); if (why) { toast('🪄 ' + why, 'bad', 3600); return; } const t = video.currentTime; video.pause(); if (!MM.look || Math.abs(MM.look.t - t) > 0.05) MM.look = { t, L: mmLook(mmScene(t)), i: 0 };
  const { L } = MM.look; if (!L.length) { toast('🪄 Nothing stands out here', 'info', 2000); return; } showOut(showLive()); const f = L[MM.look.i++ % L.length]; mmGraphics(f, 0).forEach((a, i) => { const x = Object.assign({}, a); delete x.id; delete x.t0; delete x.t1; const y = annAdd(x); ANN_BORN.set(y.id, performance.now() + i * 260); }); annKick();
}

/* ---------------------------------------------------------------- going through the whole tracked video */
async function mmScan() {
  const why = mmReady(); if (why) { toast('🪄 ' + why, 'bad', 3600); return; } if (MM.busy) { MM.stop = true; return; }
  const T = TR.tracks.filter(k => k.kind === 'player' && k.points.length), a = Math.min(...T.map(k => k.points[0].t)), b = Math.max(...T.map(k => k.points[k.points.length - 1].t)), step = b - a > 1500 ? 1 : 0.5; MM.busy = true; MM.stop = false; const run = [], done = [];
  const bar = v => { const e = $('#mmBar'); if (e) e.style.width = Math.round(v * 100) + '%'; }; mxRender(); await new Promise(r => setTimeout(r, 30));
  try {
    const segs = ballTrack() ? (possession() || {}).segs || null : null; let own = null, ownT = -99, last = performance.now();
    const close = q => { if (q.f.score >= MM_MIN && q.n * step >= (q.kind === 'behind' ? 0.5 : 1) - 1e-6) done.push(q); };
    for (let t = a; t <= b && !MM.stop; t += step) {
      if (t - ownT > 10) { own = { Home: annOwnGoal('Home', t), Away: annOwnGoal('Away', t) }; ownT = t; }
      const F = mmLook(mmScene(t, { own, segs })); for (let i = run.length - 1; i >= 0; i--) if (t - run[i].b > 2.2) close(run.splice(i, 1)[0]);
      F.forEach(f => { const q = run.find(x => x.kind === f.kind && x.team === f.team && (!f.who || x.who === f.who)); if (q) { q.b = t; q.n++; if (f.score > q.f.score) q.f = f; } else run.push({ kind: f.kind, team: f.team, who: f.who, a: t, b: t, n: 1, f }); });
      if (performance.now() - last > 60) { bar((t - a) / Math.max(1, b - a)); await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
    }
    run.forEach(close); MM.found = done.sort((p, q) => p.f.t - q.f.t).map((q, i) => Object.assign({ i, a: q.a, b: q.b }, q.f));
  } finally { MM.busy = false; mxRender(); }
  toast(`🪄 ${MM.found.length} moments found`, 'ok', 2600);
}
const mmList = () => (MM.found || []).filter(f => (!MM.kind || f.kind === MM.kind) && (!MM.team || f.team === MM.team));
function mmItems(L) {
  return L.map(f => { const tk = f.who && annTrack(f.who), p = tk && tk.playerId ? VOC.playersById[tk.playerId] : null; return { id: 'm_' + f.i, codeId: '', code: f.title, type: 'seq', t: f.t, start: Math.max(0, f.a - 2), end: Math.min(video.duration || 1e9, f.b + 2.5), team: f.team, playerId: p ? p.id : '', num: p ? p.num : '', name: p ? p.name : '', pos: p ? p.pos : '', outcome: '', outcomeId: '', success: null, labels: {}, note: f.text, drawings: [] }; });
}

/* ---------------------------------------------------------------- the view in the Matrix tab */
function mmHTML() {
  const why = mmReady(), now = !why && hasVideo() && video.paused ? mmLook(mmScene(video.currentTime)).slice(0, 5) : null, F = MM.found || [], L = mmList(), n = k => F.filter(f => f.kind === k && (!MM.team || f.team === MM.team)).length; MM.now = now || [];
  MX.list = mmItems(L); MX.title = `🪄 ${MM.kind ? MM_KINDS[MM.kind][1] : 'Moments'}${MM.team ? ' ' + teamName(MM.team) : ''}`;
  if (why) return `<p class="muted">🪄 The app finds moments by itself – a free man, an overload, a gap between the lines, a high line, one against one, runs in behind, a press – from where the players stand. ${esc(why)}</p>`;
  return `<h4 class="mmh">Here, at ${esc(matchClock(video.currentTime) || fmtTime(video.currentTime))}</h4>
    ${now == null ? '<p class="muted small">Pause the video to see what stands out at that moment.</p>' : now.length ? `<div class="mmcards">${now.map((f, i) => `<div class="mmcard"><span class="i">${MM_KINDS[f.kind][0]}</span><span class="t"><b>${esc(f.title)}</b><i style="color:${esc(teamColor(f.team))}">${esc(teamName(f.team))}</i><br><span class="muted small">${esc(f.text)}</span></span><button class="small" data-mmnow="${i}">✨ Draw</button></div>`).join('')}</div>` : '<p class="muted small">Nothing stands out at this moment.</p>'}
    <h4 class="mmh">The whole tracked video</h4>
    <div class="toolbar small"><button class="small ${MM.busy ? '' : 'primary'}" id="mmScan">${MM.busy ? '■ Stop' : MM.found ? '↻ Go through it again' : '🔍 Go through it'}</button><label title="How much room counts as free">free from <input type="number" id="mmFree" min="4" max="15" step="1" value="${MM.free}"> m</label><label title="Between the back line and the midfield">gap from <input type="number" id="mmGap" min="10" max="25" step="1" value="${MM.gap}"> m</label>
      <select id="mmTeam"><option value="">Both teams</option><option value="Home" ${MM.team === 'Home' ? 'selected' : ''}>${esc(teamName('Home'))}</option><option value="Away" ${MM.team === 'Away' ? 'selected' : ''}>${esc(teamName('Away'))}</option></select></div>
    ${MM.busy ? '<div class="mmprog"><i id="mmBar"></i></div>' : ''}
    ${F.length ? `<div class="mxpre"><span class="chip ${MM.kind ? '' : 'on'}" data-mmk="">All ${F.filter(f => !MM.team || f.team === MM.team).length}</span>${Object.entries(MM_KINDS).filter(([k]) => n(k)).map(([k, v]) => `<span class="chip ${MM.kind === k ? 'on' : ''}" data-mmk="${k}">${v[0]} ${esc(v[1])} ${n(k)}</span>`).join('')}</div>
    ${L.length ? `<p class="small"><button class="small" id="mmAll" title="A ⏸ freeze with graphics and a caption at the best picture of each of these moments – then export them as a video">🪄 Draw on all ${L.length}</button> <span class="muted">measured from the tracking – look through them, not every one matters</span></p>` : ''}` : MM.found ? '<p class="muted">No moment found with these settings.</p>' : ''}`;
}
$('#tab-matrix').addEventListener('click', e => {
  const q = s => e.target.closest(s); let x;
  if ((x = q('[data-mmnow]'))) { const f = MM.now[Number(x.dataset.mmnow)]; if (f) { mmDraw([f]); toast(`🪄 ${f.title} – drawn here with a ⏸ freeze. ▶ shows it`, 'ok', 3200); } }
  else if ((x = q('[data-mmk]'))) { MM.kind = x.dataset.mmk; mxRender(); } else if (q('#mmScan')) mmScan();
  else if (q('#mmAll')) { const n = mmDraw(mmList()); toast(`🪄 ${n} moment${n === 1 ? '' : 's'} drawn – ➜ Playlist → 🎞 One video saves them`, 'ok', 4200); }
});
$('#tab-matrix').addEventListener('change', e => { if (e.target.id === 'mmTeam') { MM.team = e.target.value; mxRender(); } else if (e.target.id === 'mmFree') { MM.free = clamp(Number(e.target.value) || 7, 4, 15); MM.look = null; mxRender(); } else if (e.target.id === 'mmGap') { MM.gap = clamp(Number(e.target.value) || 15, 10, 25); MM.look = null; mxRender(); } });
// the first part follows the video while it stands still
{ let w = 0; const again = () => { if (MX.view !== 'mom' || $('#tab-matrix').classList.contains('hidden') || MM.busy) return; clearTimeout(w); w = setTimeout(() => mxRender(), 160); }; ['seeked', 'pause', 'play'].forEach(ev => video.addEventListener(ev, again)); }
$('#annAuto').onclick = mmAuto;
