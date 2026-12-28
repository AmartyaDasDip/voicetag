/* TACTIQ ANALYST – the TV graphics of 5.0.
   In the picture:  🪪 player card (number, name, his numbers so far or his running, tied to him) · 🆚 scoreboard with the
   match clock and a goal strip · 📊 match stats (bars from the tags) · 👥 line-up on a little pitch.
   On the grass:  🅰 text painted on the pitch · 💫 trail (where he has just run) · 🌡 heat map in flat colour bands.
   Analysis:  ☰ units (the lines of a team, its formation, the gaps between them) · 📦 packing (how many opponents a pass
   takes out) · 🤝 marking (who is marked, who is free).
   Everything comes in piece by piece – bars grow, numbers count up, letters are painted one after another – and leaves
   the way it came (annIn, annrender.js). The numbers are those of the tags and the tracking, nothing is made up. */
'use strict';

/* ---------------------------------------------------------------- the kinds, their options, where they lie */
Object.assign(ANN_TYPES, {
  card: { name: 'Player card', icon: '🪪', picks: 1, hint: 'Click a player – a card with his number, his name and his numbers so far (from the tags), or his speed and the top speed and metres of this run, stands beside him.' },
  score: { name: 'Scoreboard', icon: '🆚', picks: 0, now: true, hint: 'The score and the match clock in the corner, for the whole video; the score comes from your Goal tags.' },
  stats: { name: 'Match stats', icon: '📊', picks: 0, now: true, hint: 'A board with the numbers of both teams, from the tags.' },
  lineup: { name: 'Line-up', icon: '👥', picks: 0, now: true, hint: 'The starting eleven on a little pitch.' },
  pen: { name: 'Pen', icon: '✏', picks: 0, hint: 'Draw on the pitch with the mouse held down – the line lies on the grass in perspective, with an arrow at its end; drawn round something and back to its start it becomes a filled area.' },
  gtext: { name: 'Grass text', icon: '🅰', picks: 0, click: true, hint: 'Click on the pitch and type – the words are painted on the grass there and stay when the camera moves (⚙ size, direction).' },
  trail: { name: 'Trail', icon: '💫', picks: 1, hint: 'Click a player – a ribbon on the grass shows where he has just run (⚙ how long, metres).' },
  heat: { name: 'Heat map', icon: '🌡', picks: 1, hint: 'Click a player – where he has been so far, as a heat map on the grass (⚙ player, team; needs the tracking and the pitch calibration).' },
  units: { name: 'Units', icon: '☰', picks: 1, hint: 'Click any player of a team – its lines (defence, midfield, attack) are joined up, with the formation and the gaps between them (needs the pitch calibration).' },
  packing: { name: 'Packing', icon: '📦', picks: 2, hint: 'Click the passer, then the receiver – the opponents this pass takes out of the game are counted (needs the pitch calibration).' },
  marking: { name: 'Marking', icon: '🤝', picks: 1, hint: 'Click any player of the DEFENDING team – every attacker is joined to his nearest defender: marked, loose or free (needs the pitch calibration).' }
});
Object.assign(ANN_NAMES42, { score: 'Scoreboard', stats: 'Match stats', lineup: 'Line-up', gtext: 'Grass text' });
Object.assign(ANN_PAINT, { pen: 'apPenP', card: 'apCardP', score: 'apScoreP', stats: 'apStatsP', lineup: 'apLineupP', gtext: 'apGrassTextP', trail: 'apTrailP', heat: 'apHeatP', units: 'apUnitsP', packing: 'apPackingP', marking: 'apMarkingP' });
Object.assign(ANN_ORDER, { pen: 3.6, heat: -0.5, gtext: 0.2, units: 1.95, marking: 1.85, packing: 3.4, trail: 3.9, card: 6.5, lineup: 8.1, stats: 8.2, score: 8.4 });
['card', 'trail', 'heat'].forEach(k => ANN_NEEDS_PLAYER.add(k));
['units', 'marking'].forEach(k => ANN_TEAM_TYPES.add(k));
['heat', 'units', 'packing', 'marking'].forEach(k => ANN_NEEDS_CAL.add(k));
['pen', 'card', 'score', 'stats', 'lineup', 'gtext', 'trail', 'heat', 'units', 'packing', 'marking'].forEach(k => ANN_FX_TYPES.add(k));
ANN_TEAM_PICK.add('packing');
// kinds that lie on the picture, not on the pitch (the 3D view draws them over its own picture)
const ANN_SCREEN = new Set(['caption', 'timer', 'score', 'stats', 'lineup']);
const ANN_NOT3D = new Set(['caption', 'timer', 'score', 'stats', 'lineup', 'zoom', 'stop', 'slow', 'board']);
const SW_LEN = [[1.5, 'the last 1.5 s'], [3, 'the last 3 s'], [5, 'the last 5 s'], [8, 'the last 8 s'], [0, 'from the start of the graphic']];
Object.assign(ANN_OPTS, {
  card: [
    { k: 'rows', label: 'Numbers', type: 'sel', def: 'auto', choices: [['auto', 'his tags, otherwise his running'], ['tags', 'only from the tags'], ['run', 'speed and distance'], ['none', 'only the name']] },
    { k: 'upto', label: 'Tags', type: 'sel', def: 'now', choices: [['now', 'up to this moment'], ['all', 'of the whole match']] },
    { k: 'side', label: 'Side', type: 'sel', def: 'auto', choices: [['auto', 'automatic'], ['right', 'right of him'], ['left', 'left of him']] },
    { k: 'ring', label: 'Ring at his feet', type: 'sel', def: 'holo', choices: AP_RING_STYLES.concat([['none', 'no ring']]) }
  ],
  score: [
    { k: 'names', label: 'Names', type: 'sel', def: 'short', choices: [['short', 'three letters'], ['full', 'the whole name']] },
    { k: 'clock', label: 'Match clock (needs the kick-off)', type: 'bool', def: true },
    { k: 'goal', label: 'Strip when a goal falls', type: 'bool', def: true },
    { k: 'at', label: 'Where', type: 'sel', def: 'tl', choices: [['tl', 'top left'], ['tc', 'top middle'], ['tr', 'top right'], ['bl', 'bottom left'], ['br', 'bottom right']] }
  ],
  stats: [
    { k: 'upto', label: 'Tags', type: 'sel', def: 'now', choices: [['now', 'up to this moment'], ['all', 'of the whole match']] },
    { k: 'n', label: 'Rows', type: 'sel', def: 6, choices: [[3, '3'], [4, '4'], [5, '5'], [6, '6'], [8, '8']] },
    { k: 'side', label: 'Where', type: 'sel', def: 'centre', choices: [['left', 'left'], ['centre', 'middle'], ['right', 'right']] },
    { k: 'dim', label: 'Rest of the picture darker', type: 'bool', def: true }
  ],
  lineup: [
    { k: 'team', label: 'Team', type: 'sel', def: 'Home', field: true, choices: [['Home', 'home team'], ['Away', 'away team']] },
    { k: 'side', label: 'Where', type: 'sel', def: 'right', choices: [['left', 'left'], ['centre', 'middle'], ['right', 'right']] },
    { k: 'dim', label: 'Rest of the picture darker', type: 'bool', def: true }
  ],
  pen: [
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.6, 'thin'], [1, 'normal'], [1.6, 'wide']] },
    { k: 'end', label: 'End', type: 'sel', def: 'auto', choices: [['auto', 'arrow, or closed when it comes back'], ['line', 'only the line'], ['arrow', 'always an arrow']] },
    { k: 'flow', label: 'Chevrons running along it', type: 'bool', def: false }
  ],
  gtext: [
    { k: 'size', label: 'Size', type: 'sel', def: 3.6, choices: [[2, 'small – 2 m'], [3.6, 'normal – 3.6 m'], [5.5, 'big – 5.5 m'], [8, 'huge – 8 m']] },
    { k: 'dir', label: 'Direction', type: 'sel', def: 'cam', choices: [['cam', 'straight for the camera'], ['along', 'along the touchline'], ['across', 'across the pitch']] }
  ],
  trail: [
    { k: 'len', label: 'Trail', type: 'sel', def: 3, choices: SW_LEN },
    { k: 'width', label: 'Width', type: 'sel', def: 1, choices: [[0.7, 'thin'], [1, 'normal'], [1.5, 'wide']] },
    { k: 'flow', label: 'Chevrons running along it', type: 'bool', def: true },
    { k: 'meters', label: 'Metres he ran', type: 'bool', def: true },
    { k: 'ring', label: 'Ring at his feet', type: 'sel', def: 'holo', choices: AP_RING_STYLES.concat([['none', 'no ring']]) }
  ],
  heat: [
    { k: 'who', label: 'Whose', type: 'sel', def: 'player', choices: [['player', 'this player'], ['team', 'his whole team']] },
    { k: 'upto', label: 'Time', type: 'sel', def: 'all', choices: [['all', 'all the tracking'], ['now', 'up to this moment']] },
    { k: 'pal', label: 'Colours', type: 'sel', def: 'heat', choices: [['heat', 'blue – green – yellow – red'], ['one', 'in the colour of the graphic']] }
  ],
  units: [
    { k: 'lines', label: 'Lines', type: 'sel', def: 0, choices: [[0, 'automatic'], [3, 'three'], [4, 'four']] },
    { k: 'between', label: 'Space between the lines', type: 'sel', def: 'first', choices: [['first', 'behind the midfield'], ['all', 'everywhere'], ['none', 'not shaded']] },
    { k: 'gaps', label: 'Gaps in metres', type: 'bool', def: true },
    { k: 'name', label: 'Formation in a box', type: 'bool', def: true },
    { k: 'rings', label: 'Rings', type: 'sel', def: 'duo', choices: AP_RING_STYLES.concat([['none', 'no rings']]) }
  ],
  packing: [
    { k: 'band', label: 'The part of the pitch gained', type: 'bool', def: true },
    { k: 'count', label: 'The number in a box', type: 'bool', def: true },
    { k: 'lift', label: 'Pass', type: 'sel', def: 0, choices: [[0, 'on the grass'], [3, 'in the air'], [8, 'long ball']] }
  ],
  marking: [
    { k: 'area', label: 'Attackers', type: 'sel', def: 'half', choices: [['half', 'in the defending half'], ['all', 'everywhere']] },
    { k: 'labels', label: 'Distances in metres', type: 'bool', def: true },
    { k: 'free', label: 'Name the free men', type: 'bool', def: true }
  ]
});

/* ---------------------------------------------------------------- shared */
const swCol = team => teamColor(team);
const swInk = col => luma(col) > 0.62 ? '#0d1320' : '#ffffff';
// a number inside a text counts up with k ("12/15", "27.4 km/h", "64%")
const swCount = (s, k) => k >= 1 ? String(s) : String(s).replace(/\d+(\.\d+)?/g, (m, d) => { const v = Number(m) * clamp(k, 0, 1); return d ? v.toFixed(d.length - 1) : String(Math.round(v)); });
// dark glass for a panel: soft shadow, a gradient, a fine light line on top. Leaves the path set for a clip
function swGlass(ctx, x, y, w, h, r, fs, o = {}) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = fs * 0.9; ctx.shadowOffsetY = fs * 0.2;
  const lg = ctx.createLinearGradient(0, y, 0, y + h); lg.addColorStop(0, o.top || 'rgba(26,34,50,0.96)'); lg.addColorStop(1, o.bottom || 'rgba(8,11,18,0.96)');
  roundRect(ctx, x, y, w, h, r); ctx.fillStyle = lg; ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + r, y, Math.max(0, w - 2 * r), Math.max(1, fs * 0.05));
}
function swText(ctx, tx, x, y, px, o = {}) {
  ctx.font = `${o.weight || 700} ${Math.max(6, Math.round(px))}px ${o.font || AR_FONT_COND}`; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = ((o.space || 0) * px).toFixed(1) + 'px';
  ctx.fillStyle = o.col || '#ffffff'; ctx.fillText(tx, x, y); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function swWidth(ctx, tx, px, o = {}) { ctx.font = `${o.weight || 700} ${Math.max(6, Math.round(px))}px ${o.font || AR_FONT_COND}`; return ctx.measureText(tx).width + String(tx).length * (o.space || 0) * px; }
// a text made smaller until it fits
function swFit(ctx, tx, px, w, o = {}) { let p = px; while (p > 7 && swWidth(ctx, tx, p, o) > w) p *= 0.94; return p; }
// three letters for a team: from its first real word (“AFC Wimbledon” → WIM)
function swShort(name) {
  const skip = /^(fc|afc|cf|sc|ac|as|the|club|football|academy|u\d+|under|\d+s?)$/i, w = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean), m = w.find(x => !skip.test(x)) || w[0] || '';
  return m.slice(0, 3).toUpperCase();
}
const swTeamName = team => team === 'Away' ? (match.info.opponent || config.general.awayName) : config.general.homeName;
// a point and the direction at distance d along a line of ground points
function swAlong(P, d) {
  for (let i = 1; i < P.length; i++) { const l = anD(P[i - 1], P[i]); if (d <= l || i === P.length - 1) { const f = l ? clamp(d / l, 0, 1) : 0; return { p: anLerp(P[i - 1], P[i], f), u: anUnit(P[i - 1], P[i]) }; } d -= l; }
  return { p: P[0], u: [1, 0] };
}
const swLength = P => { let L = 0; for (let i = 1; i < P.length; i++) L += anD(P[i - 1], P[i]); return L; };
// chevrons running along a ribbon: light arrowheads every `step` metres, faint at its start
function swFlow(g, P, w, col, clk, o = {}) {
  const L = swLength(P); if (L < 1.2 || w / g.px < 4) return;
  const step = o.step || 1.7, off = (clk * (o.speed || 2.6)) % step, h = w * 0.36;
  g.beginPath(); let n = 0;
  for (let d = off; d < L - 0.3; d += step) { const { p, u } = swAlong(P, d), q = [-u[1], u[0]], b = h * 0.75, th = h * 0.75; g.moveTo(p[0] + u[0] * b, p[1] + u[1] * b); g.lineTo(p[0] + q[0] * h - u[0] * b * 0.4, p[1] + q[1] * h - u[1] * b * 0.4); g.lineTo(p[0] + q[0] * h - u[0] * (b * 0.4 + th), p[1] + q[1] * h - u[1] * (b * 0.4 + th)); g.lineTo(p[0] + u[0] * (b - th), p[1] + u[1] * (b - th)); g.lineTo(p[0] - q[0] * h - u[0] * (b * 0.4 + th), p[1] - q[1] * h - u[1] * (b * 0.4 + th)); g.lineTo(p[0] - q[0] * h - u[0] * b * 0.4, p[1] - q[1] * h - u[1] * b * 0.4); g.closePath(); n++; }
  if (n) { g.fillStyle = hexA(lite(col, 0.7), o.alpha || 0.75); g.fill('nonzero'); }
}

/* ---------------------------------------------------------------- 🪪 player card */
// his numbers: the tags of the player (most telling first), otherwise how he runs
function swCardRows(S) {
  const { a, t, tk, G } = S, mode = annOpt(a, 'rows') || 'auto', out = []; if (mode === 'none') return out;
  const p = tk.playerId && VOC.playersById[tk.playerId];
  if (p && mode !== 'run') {
    const all = annOpt(a, 'upto') === 'all', by = new Map(), first = ['goal', 'assist', 'shot', 'keypass'];
    events.forEach(e => { if (e.playerId !== p.id || e.type === 'duration' || (!all && e.t > t + 0.5)) return; const r = by.get(e.codeId) || { id: e.codeId, name: e.code, n: 0, s: 0, r: 0 }; r.n++; if (e.success != null) { r.r++; r.s += e.success; } by.set(e.codeId, r); });
    const rank = r => { const i = first.indexOf(r.id); return i < 0 ? 100 - Math.min(90, r.n) : i; };
    [...by.values()].sort((x, y) => rank(x) - rank(y)).slice(0, 3).forEach(r => out.push([r.name, r.r === r.n && r.n > 1 ? `${r.s}/${r.n}` : String(r.n)]));
  }
  if (mode !== 'tags' && out.length < 2 && G.real) {
    out.length = Math.min(out.length, 1);
    // 5.0: from the start of the run he was on when the card came in (he walked or stood: the ten seconds before it) –
    // so the fastest moment and the metres belong to what is seen, and are never smaller than the speed beside them
    const [from, run] = Memo.get('swfrom|' + tk.id + '|' + a.t0, () => {
      let s0 = a.t0, slow = 0; for (let s = a.t0; s > a.t0 - 12 && s >= 0; s -= 0.2) { const u = annSpeedAt(tk, s); if (u == null) break; if (u < 3) { slow += 0.2; if (slow > 0.7) break; } else { slow = 0; s0 = s; } }
      if (a.t0 - s0 > 0.9) return [s0, true]; let s1 = a.t0; while (s1 > 0.2 && s1 > a.t0 - 10 && annSpeedAt(tk, s1 - 0.2) != null) s1 -= 0.2; return [s1, false];
    });
    const v = annSpeedAt(tk, t); let top = v || 0, d = 0; for (let s = from; s <= t + 1e-6; s += 0.2) { const u = annSpeedAt(tk, s); if (u != null) { top = Math.max(top, u); if (u > 0.4) d += u * 0.2; } }
    if (v != null) out.push(['Speed', annSpeedTxt(v, 'kmh')]); if (top > 0) out.push(['Top speed', annSpeedTxt(top, 'kmh')]);
    if (d > 1) out.push([run ? 'This run' : 'Last ' + Math.max(1, Math.round(t - from)) + ' s', Math.round(d) + ' m']);
  }
  return out.slice(0, 3);
}
function apCardP(S) {
  const { a, ctx, tk, fs, W, H, t } = S, P = apGround(S, tk); if (!P) return;
  const rs = annOpt(a, 'ring') || 'holo', col = tk.team === 'Home' || tk.team === 'Away' ? swCol(tk.team) : S.col, rc = a.color && a.color !== '#ffd23b' ? a.color : S.col;
  if (rs !== 'none') { const an = apRingAn(S); if (an) { apGlass(S, P, 1.0, rc, 0.8, ease.out(clamp((an.k - 0.45) / 0.55, 0, 1))); apGroundLayer(S, gBounds([P], 2.5), g => apRing(g, P, 1.15, rs, rc, null, 0, 'circle', an)); } }
  const b = apBody(S, P); if (!b || S.R.top) return;
  const p = tk.playerId && VOC.playersById[tk.playerId], [n1, n2] = apNames(tk), num = p && p.num !== '' && p.num != null ? String(p.num) : '';
  const name = String(a.text || n1).toUpperCase(), sub = [p && p.pos, tk.team === 'Home' || tk.team === 'Away' ? swTeamName(tk.team) : ''].filter(Boolean).join('  ·  ').toUpperCase() || String(n2 || '').toUpperCase(), rows = swCardRows(S);
  const f1 = fs * 1.24, f2 = fs * 0.68, hh = fs * 2.55, rh = fs * 1.5, pad = fs * 0.7, nb = num ? hh * 0.98 : fs * 0.32;
  const w = Math.max(nb + pad * 2 + Math.max(swWidth(ctx, name, f1, { space: 0.02 }), swWidth(ctx, sub, f2, { weight: 600, space: 0.05 })), fs * 9.5), h = hh + rows.length * rh + (rows.length ? fs * 0.35 : 0);
  const opt = annOpt(a, 'side') || 'auto', room = b.x + b.body * 0.6 + fs * 1.4 + w < W - 6, right = opt === 'right' || (opt === 'auto' && room);
  const x = clamp(right ? b.x + b.body * 0.55 + fs * 1.5 : b.x - b.body * 0.55 - fs * 1.5 - w, 6, W - w - 6), y = clamp(b.y - b.body * 1.0 - hh * 0.75, 6, H - h - 6);
  const k0 = ease.out(annIn(a, t, 0.3, 0.12)), k1 = ease.out(annIn(a, t, 0.42, 0.28)); if (k0 <= 0) return;
  // the leader: from his shoulder to the card
  const sx = b.x + (right ? 1 : -1) * b.body * 0.2, sy = b.y - b.body * 0.72, ex = right ? x : x + w, ey = clamp(sy, y + fs * 0.3, y + hh - fs * 0.3), mx = sx + (ex - sx) * 0.35;
  ctx.save(); ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = fs * 0.25; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, fs * 0.075);
  const l1 = Math.hypot(mx - sx, ey - sy), l2 = Math.abs(ex - mx), dd = (l1 + l2) * k0; ctx.beginPath(); ctx.moveTo(sx, sy);
  if (dd <= l1) ctx.lineTo(sx + (mx - sx) * dd / (l1 || 1), sy + (ey - sy) * dd / (l1 || 1)); else { ctx.lineTo(mx, ey); ctx.lineTo(mx + (ex - mx) * (dd - l1) / (l2 || 1), ey); }
  ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, fs * 0.14), 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.shadowColor = 'transparent';
  if (k1 <= 0) { ctx.restore(); return; }
  // the card unrolls from the leader's side, its rows follow one by one
  const cw = w * k1, cx = right ? x : x + w - cw, kr = rows.map((_, i) => ease.out(annIn(a, t, 0.36, 0.5 + i * 0.13))), hShown = hh + kr.reduce((q, v) => q + v * rh, 0) + (rows.length ? fs * 0.35 * kr[0] : 0);
  swGlass(ctx, cx, y, cw, hShown, Math.min(fs * 0.22, cw / 2), fs);
  roundRect(ctx, cx, y, cw, hShown, Math.min(fs * 0.22, cw / 2)); ctx.clip();
  const bg = ctx.createLinearGradient(x, 0, x + w, 0); bg.addColorStop(0, hexA(col, 0.95)); bg.addColorStop(1, hexA(shade(col, -0.35), 0.75)); ctx.fillStyle = bg; ctx.fillRect(x, y, w, hh);
  ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.fillRect(x, y, nb, hh); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x, y, w, hh * 0.08);
  const ink = swInk(col), tk1 = clamp((k1 - 0.35) / 0.65, 0, 1); ctx.save(); ctx.globalAlpha *= tk1;
  if (num) swText(ctx, num, x + nb / 2, y + hh * 0.53, hh * 0.62, { align: 'center', col: ink });
  swText(ctx, name, x + nb + pad, y + hh * (sub ? 0.38 : 0.53), f1, { space: 0.02, col: ink }); if (sub) swText(ctx, sub, x + nb + pad, y + hh * 0.79, f2, { weight: 600, space: 0.05, col: hexA(ink, 0.82) });
  ctx.restore();
  let ry = y + hh + (rows.length ? fs * 0.18 : 0);
  rows.forEach(([lb, v], i) => {
    const q = kr[i]; if (q > 0.02) {
      ctx.save(); ctx.globalAlpha *= clamp(q * 1.3 - 0.2, 0, 1); const dx = (1 - q) * fs * 1.6 * (right ? -1 : 1);
      if (i) { ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fillRect(x + pad, ry, w - pad * 2, 1); }
      ctx.fillStyle = col; ctx.fillRect(x + dx * 0, ry + rh * 0.22, fs * 0.14, rh * 0.56);
      const vt = swCount(v, annUp(a, t, 0.6, 0.55)), vw = swWidth(ctx, String(v).toUpperCase(), fs * 1.05), lp = swFit(ctx, String(lb).toUpperCase(), fs * 0.78, w - pad * 2.4 - vw, { weight: 600, space: 0.05 });
      swText(ctx, String(lb).toUpperCase(), x + pad + dx, ry + rh * 0.53, lp, { weight: 600, space: 0.05, col: 'rgba(226,234,246,0.72)' }); swText(ctx, vt.toUpperCase(), x + w - pad + dx, ry + rh * 0.53, fs * 1.05, { align: 'right' });
      ctx.restore();
    }
    ry += rh * q;
  });
  ctx.restore();
  apHitRect(S, { x, y, w, h: hShown });
}

/* ---------------------------------------------------------------- 🆚 scoreboard */
// the score at a moment: written by hand (“2-1” as the text of the graphic) or from the Goal tags
function swScore(a, t) {
  const m = /(\d+)\s*[-–:]\s*(\d+)/.exec(a.text || ''); if (m) return { h: +m[1], a: +m[2], last: null };
  const g = Memo.get('swgoals', () => ({ h: goalTags('Home'), a: goalTags('Away') })), H = g.h.filter(e => e.t <= t + 1e-6), A = g.a.filter(e => e.t <= t + 1e-6), l = [H[H.length - 1], A[A.length - 1]].filter(Boolean).sort((x, y) => y.t - x.t)[0];
  return { h: H.length, a: A.length, last: l || null, team: l && H.includes(l) ? 'Home' : 'Away' };
}
function apScoreP(S) {
  const { a, ctx, W, H, t } = S, fs = S.fs * 0.95, sc = swScore(a, t), full = annOpt(a, 'names') === 'full', k = ease.out(annIn(a, t, 0.5)); if (k <= 0) return;
  const nH = full ? String(swTeamName('Home')).toUpperCase() : swShort(swTeamName('Home')), nA = full ? String(swTeamName('Away')).toUpperCase() : swShort(swTeamName('Away')), cH = swCol('Home'), cA = swCol('Away');
  const clock = annOpt(a, 'clock') !== false ? matchClock(t) : '', f = fs * 1.12, h = fs * 1.9, pad = fs * 0.62;
  const wH = Math.max(swWidth(ctx, nH, f, { space: 0.03 }) + pad * 2, fs * 3), wA = Math.max(swWidth(ctx, nA, f, { space: 0.03 }) + pad * 2, fs * 3), wS = fs * 3.1, wC = clock ? Math.max(swWidth(ctx, '00:00', f * 0.88), swWidth(ctx, clock, f * 0.88)) + pad * 1.7 : 0, chip = fs * 0.34, w = wC + chip + wH + wS + wA + chip;
  const at = annOpt(a, 'at') || 'tl', mg = H * 0.04, x = at[1] === 'l' ? mg * 1.2 : at[1] === 'r' ? W - w - mg * 1.2 : W / 2 - w / 2, y = at[0] === 't' ? mg : H - mg - h;
  ctx.save(); const sw = w * k; swGlass(ctx, x, y, sw, h, Math.min(fs * 0.16, sw / 2), fs * 0.8);
  // the goal strip under it: “GOAL  9 NAME  26'”
  const u = sc.last && annOpt(a, 'goal') !== false ? t - sc.last.t : -1, gk = u >= 0 && u < 7 ? Math.min(ease.out(u / 0.5), ease.out((7 - u) / 0.45)) : 0;
  if (gk > 0) {
    const gc = sc.team === 'Home' ? cH : cA, e = sc.last, who = [e.num !== '' && e.num != null ? e.num : '', String(e.name || (e.playerId ? playerLabel(e) : '')).toUpperCase()].filter(x => x !== '').join('  '), mc = matchClock(e.t), min = mc ? (Number(mc.split(/[:+]/)[0]) + (mc.includes('+') ? 0 : 1)) + "'" : '';
    const tx = [who || String(swTeamName(sc.team)).toUpperCase(), min].filter(Boolean).join('   '), hs = fs * 1.7, dy = at[0] === 't' ? h : -hs, gy = y + dy;
    ctx.save(); ctx.beginPath(); ctx.rect(x, at[0] === 't' ? gy : gy + hs * (1 - gk), w, hs * gk); ctx.clip(); ctx.fillStyle = gc; ctx.fillRect(x, gy, w, hs);
    const sh = ((u * 0.9) % 1.6) * w * 1.4 - w * 0.3, sg = ctx.createLinearGradient(x + sh - fs * 3, 0, x + sh + fs * 3, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.45)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fillRect(x, gy, w, hs);
    const gi = swInk(gc), gw = swWidth(ctx, 'GOAL', f, { space: 0.08 }); swText(ctx, 'GOAL', x + pad, gy + hs * 0.53, f, { space: 0.08, col: gi });
    const ft = swFit(ctx, tx, f * 0.86, w - gw - pad * 3, { weight: 600 }); swText(ctx, tx, x + w - pad, gy + hs * 0.53, ft, { align: 'right', weight: 600, col: gi }); ctx.restore();
  }
  ctx.save(); roundRect(ctx, x, y, sw, h, Math.min(fs * 0.16, sw / 2)); ctx.clip(); let cx = x;
  if (wC) { ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(cx, y, wC, h); swText(ctx, clock, cx + wC / 2, y + h * 0.53, f * 0.88, { align: 'center' }); cx += wC; }
  ctx.fillStyle = cH; ctx.fillRect(cx, y, chip, h); cx += chip; swText(ctx, nH, cx + wH / 2, y + h * 0.53, f, { align: 'center', space: 0.03 }); cx += wH;
  const wg = ctx.createLinearGradient(0, y, 0, y + h); wg.addColorStop(0, '#ffffff'); wg.addColorStop(1, '#d5dce6'); ctx.fillStyle = wg; ctx.fillRect(cx, y, wS, h);
  // a digit that has just changed turns over
  const flip = (v, px, side) => { const q = u >= 0 && u < 0.6 && sc.team === side ? ease.out(u / 0.6) : 1; ctx.save(); ctx.translate(px, y + h * 0.53); ctx.scale(1, Math.max(0.05, q)); swText(ctx, String(v), 0, 0, f * 1.12, { align: 'center', col: '#0d1320' }); ctx.restore(); };
  flip(sc.h, cx + wS * 0.27, 'Home'); swText(ctx, '–', cx + wS * 0.5, y + h * 0.5, f, { align: 'center', col: 'rgba(13,19,32,0.55)' }); flip(sc.a, cx + wS * 0.73, 'Away'); cx += wS;
  swText(ctx, nA, cx + wA / 2, y + h * 0.53, f, { align: 'center', space: 0.03 }); cx += wA; ctx.fillStyle = cA; ctx.fillRect(cx, y, chip, h);
  ctx.restore(); ctx.restore();
  apHitRect(S, { x, y, w, h });
}

/* ---------------------------------------------------------------- 📊 match stats */
// rows of the board: possession from the phases, then the codes tagged most, goals and shots first
function swStatRows(t, all, n) {
  const upto = all ? Infinity : t + 0.5, key = 'swstats|' + (all ? 'all' : Math.round(t * 2)) + '|' + n;
  return Memo.get(key, () => {
    const out = [], dur = id => events.filter(e => e.codeId === id && e.start <= upto).reduce((s, e) => s + Math.max(0, Math.min(e.end, upto) - e.start), 0), ip = dur('inposs'), op = dur('outposs');
    if (ip + op > 30) out.push({ name: 'Possession', h: ip / (ip + op) * 100, a: op / (ip + op) * 100, pct: true });
    const by = new Map(); events.forEach(e => { if (e.type === 'duration' || e.t > upto || (e.team !== 'Home' && e.team !== 'Away')) return; const r = by.get(e.codeId) || { id: e.codeId, name: e.code, h: 0, a: 0, hs: 0, hr: 0, as: 0, ar: 0 }; const s = e.team === 'Home' ? 'h' : 'a'; r[s]++; if (e.success != null) { r[s + 'r']++; r[s + 's'] += e.success; } by.set(e.codeId, r); });
    by.delete('goal');   // the score stands in the head of the board
    const first = ['shot', 'keypass', 'corner', 'pass'], rank = r => { const i = first.indexOf(r.id); return i < 0 ? 1000 - Math.min(900, r.h + r.a) : i; };
    [...by.values()].sort((x, y) => rank(x) - rank(y)).forEach(r => { if (out.length < n) out.push(r); });
    const p = by.get('pass'); if (p && p.hr > 3 && p.ar > 3 && out.length < n) out.push({ name: 'Pass success', h: p.hs / p.hr * 100, a: p.as / p.ar * 100, pct: true });
    return out.slice(0, n);
  });
}
function apStatsP(S) {
  const { a, ctx, W, H, t } = S, fs = S.fs * 1.08, rows = swStatRows(t, annOpt(a, 'upto') === 'all', annOpt(a, 'n') || 6), k = ease.out(annIn(a, t, 0.5)); if (k <= 0) return;
  const w = Math.min(W * 0.46, fs * 26), hh = fs * 3.1, rh = fs * 2.3, h = hh + fs * 0.6 + Math.max(1, rows.length) * rh + fs * 0.7, side = annOpt(a, 'side') || 'centre';
  const x = side === 'left' ? W * 0.05 : side === 'right' ? W * 0.95 - w : W / 2 - w / 2, y = Math.max(H * 0.06, H * 0.5 - h / 2) + (1 - k) * H * 0.05, cH = swCol('Home'), cA = swCol('Away');
  if (annOpt(a, 'dim') !== false && !S.R.top) { ctx.save(); ctx.globalAlpha *= 0.42 * k; ctx.fillStyle = '#05080e'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.5, 0, 1); swGlass(ctx, x, y, w, h, fs * 0.3, fs); roundRect(ctx, x, y, w, h, fs * 0.3); ctx.clip();
  // the head: both teams in their colours, the score between them
  const sc = swScore(a, annOpt(a, 'upto') === 'all' ? Infinity : t), hw = w / 2 * ease.inOut(annIn(a, t, 0.5, 0.1));
  const gl = ctx.createLinearGradient(x, 0, x + w / 2, 0); gl.addColorStop(0, cH); gl.addColorStop(1, shade(cH, -0.5)); ctx.fillStyle = gl; ctx.fillRect(x + w / 2 - hw, y, hw, hh); const gr = ctx.createLinearGradient(x + w, 0, x + w / 2, 0); gr.addColorStop(0, cA); gr.addColorStop(1, shade(cA, -0.5)); ctx.fillStyle = gr; ctx.fillRect(x + w / 2, y, hw, hh);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, w, hh * 0.05); const nw = w / 2 - fs * 3.2, sH = String(swTeamName('Home')).toUpperCase(), sA = String(swTeamName('Away')).toUpperCase(), ka = clamp((annIn(a, t, 0.4, 0.35)), 0, 1);
  ctx.save(); ctx.globalAlpha *= ka; swText(ctx, sH, x + fs, y + hh * 0.53, swFit(ctx, sH, fs * 1.35, nw), { col: swInk(cH) }); swText(ctx, sA, x + w - fs, y + hh * 0.53, swFit(ctx, sA, fs * 1.35, nw), { align: 'right', col: swInk(cA) }); ctx.restore();
  roundRect(ctx, x + w / 2 - fs * 2.1, y + hh * 0.17, fs * 4.2, hh * 0.66, fs * 0.2); ctx.fillStyle = '#ffffff'; ctx.fill(); swText(ctx, `${sc.h} – ${sc.a}`, x + w / 2, y + hh * 0.52, fs * 1.5, { align: 'center', col: '#0d1320' });
  if (!rows.length) swText(ctx, 'NO TAGS YET', x + w / 2, y + hh + fs * 0.6 + rh * 0.5, fs, { align: 'center', col: 'rgba(226,234,246,0.7)', space: 0.06 });
  rows.forEach((r, i) => {
    const q = annIn(a, t, 0.7, 0.45 + i * 0.12), e = ease.out(q), y0 = y + hh + fs * 0.6 + i * rh, cy = y0 + rh * 0.36, by = y0 + rh * 0.76, tot = r.h + r.a, bw = w / 2 - fs * 1.3; if (q <= 0) return;
    const up = ease.out(annUp(a, t, 0.7, 0.45 + i * 0.12)), fm = v => r.pct ? Math.round(v * up) + '%' : String(Math.round(v * up)); ctx.save(); ctx.globalAlpha *= clamp(q * 2, 0, 1);
    const best = r.h === r.a ? 0 : r.h > r.a ? -1 : 1;
    swText(ctx, fm(r.h), x + fs, cy, fs * 1.32, { col: best <= 0 ? '#ffffff' : 'rgba(255,255,255,0.72)' }); swText(ctx, fm(r.a), x + w - fs, cy, fs * 1.32, { align: 'right', col: best >= 0 ? '#ffffff' : 'rgba(255,255,255,0.72)' });
    swText(ctx, String(r.name).toUpperCase(), x + w / 2, cy, swFit(ctx, String(r.name).toUpperCase(), fs * 0.95, w * 0.5, { weight: 600, space: 0.06 }), { align: 'center', weight: 600, space: 0.06, col: 'rgba(226,234,246,0.86)' });
    const bh = fs * 0.36, gap = fs * 0.12; ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x + fs, by, bw, bh); ctx.fillRect(x + w / 2 + fs * 0.3, by, bw, bh);
    const lh = tot ? bw * r.h / tot * e : 0, la = tot ? bw * r.a / tot * e : 0; ctx.fillStyle = cH; ctx.fillRect(x + fs + bw - lh, by, lh, bh); ctx.fillStyle = cA; ctx.fillRect(x + w / 2 + fs * 0.3, by, la, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + fs + bw - lh, by, lh, bh * 0.22); ctx.fillRect(x + w / 2 + fs * 0.3, by, la, bh * 0.22); void gap; ctx.restore();
  });
  ctx.restore();
  apHitRect(S, { x, y, w, h });
}

/* ---------------------------------------------------------------- 👥 line-up */
// where a position stands: depth (0 own goal – 1 the other goal) and side (0 left – 1 right as seen attacking upwards)
function swPos(pos, num) {
  const s = ' ' + String(pos || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ', has = (...w) => w.some(x => s.includes(' ' + x + ' '));
  const L = has('left', 'l', 'lb', 'lwb', 'lm', 'lw', 'lcb', 'lcm'), R = has('right', 'r', 'rb', 'rwb', 'rm', 'rw', 'rcb', 'rcm');
  if (has('gk', 'goalkeeper', 'keeper', 'goalie')) return [0.04, 0.5];
  if (has('lb', 'rb', 'lwb', 'rwb') || (has('back', 'fullback', 'wingback', 'full', 'wing') && has('back', 'fullback', 'wingback') && (L || R))) return [has('lwb', 'rwb', 'wing', 'wingback') ? 0.34 : 0.26, L ? 0.12 : 0.88];
  if (has('cb', 'lcb', 'rcb', 'centre', 'center', 'central') && has('cb', 'lcb', 'rcb', 'back', 'half', 'defender')) return [0.21, L ? 0.36 : R ? 0.64 : 0.5];
  if (has('defender', 'def', 'df')) return [0.22, L ? 0.2 : R ? 0.8 : 0.5];
  if (has('cdm', 'dm', 'holding', 'defensive', 'anchor')) return [0.4, L ? 0.36 : R ? 0.64 : 0.5];
  if (has('cam', 'am', 'attacking', 'playmaker')) return [0.68, L ? 0.3 : R ? 0.7 : 0.5];
  if (has('lm', 'rm') || (has('mid', 'midfielder', 'midfield') && (L || R) && !has('centre', 'center', 'central'))) return [0.56, L ? 0.12 : 0.88];
  if (has('cm', 'lcm', 'rcm', 'mid', 'midfielder', 'midfield', 'mf')) return [0.52, L ? 0.34 : R ? 0.66 : 0.5];
  if (has('lw', 'rw', 'winger', 'wing', 'wide')) return [0.78, L ? 0.14 : R ? 0.86 : 0.5];
  if (has('st', 'cf', 'striker', 'forward', 'fw', 'nine', 'centre', 'center')) return [0.88, L ? 0.36 : R ? 0.64 : 0.5];
  const byNum = { 1: [0.04, 0.5], 2: [0.26, 0.88], 3: [0.26, 0.12], 4: [0.21, 0.36], 5: [0.21, 0.64], 6: [0.4, 0.5], 7: [0.78, 0.86], 8: [0.52, 0.66], 9: [0.88, 0.5], 10: [0.66, 0.5], 11: [0.78, 0.14] };
  return byNum[num] || null;
}
function swEleven(team) {
  const all = config.players.filter(p => (p.team || 'Home') === team), st = all.filter(p => match.squad[p.id] === 'start');
  const list = (st.length ? st : all.filter(p => match.squad[p.id] !== 'out')).slice(0, 11), pts = list.map(p => ({ p, q: swPos(p.pos, Number(p.num)) }));
  const lost = pts.filter(o => !o.q); lost.forEach((o, i) => { o.q = [0.5, (i + 1) / (lost.length + 1)]; });
  // players of one line spread out evenly when they would stand on each other
  const rows = new Map(); pts.forEach(o => { const k = Math.round(o.q[0] * 12); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(o); });
  rows.forEach(r => { r.sort((x, y) => x.q[1] - y.q[1] || Number(x.p.num) - Number(y.p.num)); for (let i = 1; i < r.length; i++) if (r[i].q[1] - r[i - 1].q[1] < 0.19) { const n = r.length, sp = Math.min(0.3, 0.76 / Math.max(1, n - 1)), a0 = 0.5 - sp * (n - 1) / 2; r.forEach((o, j) => { o.q = [o.q[0], a0 + sp * j]; }); break; } });
  const cnt = (a, b) => pts.filter(o => o.q[0] >= a && o.q[0] < b).length, f = [cnt(0.1, 0.37), cnt(0.37, 0.47), cnt(0.47, 0.62), cnt(0.62, 0.74), cnt(0.74, 2)].filter(Boolean);
  // 4-1-2-3 is called 4-3-3: a holding midfielder counts with the midfield; a ten (4-2-3-1) with the wingers
  let form = f; { const d = cnt(0.1, 0.37), dm = cnt(0.37, 0.47), cm = cnt(0.47, 0.62), am = cnt(0.62, 0.74), fw = pts.filter(o => o.q[0] >= 0.74 && o.q[0] < 0.84).length, s = pts.filter(o => o.q[0] >= 0.84).length; form = am && fw && s && dm + cm ? [d, dm + cm, am + fw, s] : dm + cm && fw + s ? [d, dm + cm + (am && !fw ? am : 0), fw + s + (am && fw ? am : 0)] : f; }
  return { list: pts, form: pts.length >= 10 ? form.filter(Boolean).join('-') : '', starters: st.length > 0 };
}
function apLineupP(S) {
  const { a, ctx, W, H, t } = S, team = a.team === 'Away' ? 'Away' : 'Home', E = Memo.get('sw11|' + team, () => swEleven(team)), fs = S.fs, col = swCol(team), k = ease.out(annIn(a, t, 0.55)); if (k <= 0) return;
  const h = H * 0.86, w = h * 0.72, side = annOpt(a, 'side') || 'right', hh = fs * 2.7, x0 = side === 'left' ? W * 0.04 : side === 'centre' ? W / 2 - w / 2 : W * 0.96 - w, x = x0 + (side === 'left' ? -1 : 1) * (1 - k) * w * 0.35, y = H * 0.07;
  if (annOpt(a, 'dim') !== false && !S.R.top) { ctx.save(); ctx.globalAlpha *= 0.42 * k; ctx.fillStyle = '#05080e'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.6, 0, 1); swGlass(ctx, x, y, w, h, fs * 0.3, fs); roundRect(ctx, x, y, w, h, fs * 0.3); ctx.clip();
  const bg = ctx.createLinearGradient(x, 0, x + w, 0); bg.addColorStop(0, col); bg.addColorStop(1, shade(col, -0.45)); ctx.fillStyle = bg; ctx.fillRect(x, y, w, hh); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, w, hh * 0.05);
  const nm = String(a.text || swTeamName(team)).toUpperCase(), fw = E.form ? swWidth(ctx, E.form, fs * 1.35) + fs * 1.4 : 0; swText(ctx, nm, x + fs * 0.9, y + hh * 0.4, swFit(ctx, nm, fs * 1.4, w - fw - fs * 2), { col: swInk(col) }); swText(ctx, E.starters ? 'STARTING ELEVEN' : 'LINE-UP', x + fs * 0.9, y + hh * 0.78, fs * 0.68, { weight: 600, space: 0.1, col: hexA(swInk(col), 0.8) }); if (E.form) swText(ctx, E.form, x + w - fs * 0.9, y + hh * 0.53, fs * 1.35, { align: 'right', col: swInk(col) });
  // the pitch, seen from behind the own goal: narrower at the far end; its lines draw themselves
  const px = x + w * 0.07, pw = w * 0.86, py = y + hh + fs * 1.0, ph = h - hh - fs * 2.6, tp = 0.8, at = (d, s) => { const v = 1 - d, z = 1 / (1 + (1 / tp - 1) * d), yy = py + ph * (1 - (1 - v) * z / 1 * (1 / (1 / (1 + (1 / tp - 1))))), kx = z; return [px + pw / 2 + (s - 0.5) * pw * kx, yy]; };
  const kl = ease.inOut(annIn(a, t, 0.7, 0.2)), poly = (P, close) => { ctx.beginPath(); P.forEach(([u, v], i) => i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)); if (close) ctx.closePath(); };
  const gg = ctx.createLinearGradient(0, py, 0, py + ph); gg.addColorStop(0, '#1d5a2c'); gg.addColorStop(1, '#2f8a43'); poly([at(0, 0), at(0, 1), at(1, 1), at(1, 0)], true); ctx.fillStyle = gg; ctx.fill();
  for (let i = 0; i < 10; i += 2) { poly([at(i / 10, 0), at(i / 10, 1), at((i + 1) / 10, 1), at((i + 1) / 10, 0)], true); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill(); }
  ctx.save(); ctx.globalAlpha *= kl; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, fs * 0.06); ctx.lineJoin = 'round';
  [[at(0, 0), at(0, 1), at(1, 1), at(1, 0)], [at(0, 0.2), at(0.157, 0.2), at(0.157, 0.8), at(0, 0.8)], [at(1, 0.2), at(0.843, 0.2), at(0.843, 0.8), at(1, 0.8)]].forEach((P, i) => { poly(P, i === 0); ctx.stroke(); }); poly([at(0.5, 0), at(0.5, 1)]); ctx.stroke(); poly(Array.from({ length: 41 }, (_, i) => at(0.5 + Math.sin(i / 40 * Math.PI * 2) * 0.087, 0.5 + Math.cos(i / 40 * Math.PI * 2) * 0.135)), true); ctx.stroke(); ctx.restore();
  // the players, line by line from the goalkeeper
  const r = Math.min(fs * 1.05, pw * 0.06), order = E.list.slice().sort((u, v) => u.q[0] - v.q[0] || u.q[1] - v.q[1]);
  if (!order.length) swText(ctx, 'NO PLAYERS YET – SETTINGS → PLAYERS', x + w / 2, py + ph / 2, fs * 0.8, { align: 'center', col: 'rgba(255,255,255,0.8)' });
  order.forEach((o, i) => {
    const q = annIn(a, t, 0.4, 0.45 + i * 0.07); if (q <= 0) return; const e = ease.back(q), [cx, cy0] = at(clamp(o.q[0] * 0.94 + 0.02, 0.02, 0.95), o.q[1]), cy = cy0 - (1 - ease.out(q)) * fs * 1.6, z = 0.86 + 0.14 * (1 - o.q[0]), rr = r * z * e;
    ctx.save(); ctx.globalAlpha *= clamp(q * 2, 0, 1); ctx.beginPath(); ctx.ellipse(cx, cy0 + rr * 0.9, rr * 0.95, rr * 0.3, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    const c = o.q[0] < 0.1 ? '#f5b041' : col, tg = ctx.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr * 1.05); tg.addColorStop(0, lite(c, 0.4)); tg.addColorStop(1, shade(c, -0.18)); ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.5, rr), 0, Math.PI * 2); ctx.fillStyle = tg; ctx.fill(); ctx.lineWidth = Math.max(1.5, rr * 0.12); ctx.strokeStyle = '#ffffff'; ctx.stroke();
    swText(ctx, String(o.p.num != null ? o.p.num : ''), cx, cy + rr * 0.06, rr * 1.15, { align: 'center', col: swInk(c) });
    const nmx = String(surname(o.p.name) || o.p.pos || '').toUpperCase(); if (nmx && q > 0.5) { const f2 = swFit(ctx, nmx, fs * 0.74 * z, pw * 0.23, { space: 0.02 }), wn = swWidth(ctx, nmx, f2, { space: 0.02 }) + f2 * 0.9, kn = ease.out((q - 0.5) / 0.5), ny = cy + r * z * 1.72; ctx.fillStyle = 'rgba(8,12,20,0.82)'; ctx.fillRect(cx - wn / 2 * kn, ny - f2 * 0.68, wn * kn, f2 * 1.36); if (kn > 0.7) swText(ctx, nmx, cx, ny + f2 * 0.04, f2, { align: 'center', space: 0.02 }); }
    ctx.restore();
  });
  ctx.restore();
  apHitRect(S, { x, y, w, h });
}

/* ---------------------------------------------------------------- 🅰 text painted on the grass */
function apGrassTextP(S) {
  const { a, t, G, col } = S, q = annPointAt(a.pt, t, annGeo(t)); if (!q) return; const P = gpt(G, q); if (!P) return;
  const text = String(a.text || 'Text').slice(0, 60), size = (annOpt(a, 'size') || 3.6) * (G.real ? 1 : 0.9), dirO = annOpt(a, 'dir') || 'cam', f = gFrame(G, P[0], P[1]); if (!f) return;
  let r = dirO === 'along' && G.real ? [1, 0] : dirO === 'across' && G.real ? [0, 1] : f.right.slice(); if (r[0] * f.right[0] + r[1] * f.right[1] < 0) r = [-r[0], -r[1]];
  let u = [-r[1], r[0]]; if (u[0] * f.up[0] + u[1] * f.up[1] < 0) u = [-u[0], -u[1]];
  const white = !a.color || a.color === '#ffd23b' ? '#ffffff' : col, u0 = annAge(a, t), left = annLeft(a, t), ks = 0.01, fsz = size / ks, [fw, fh] = gTextFit(G, P[0], P[1], r, u); let box = null;
  apGroundLayer(S, [P[0] - size * 4, P[1] - size * 2, P[0] + size * 4, P[1] + size * 2], g => {
    g.save(); g.transform(r[0] * ks * fw, r[1] * ks * fw, -u[0] * ks * fh, -u[1] * ks * fh, P[0], P[1]); g.font = `700 ${fsz}px ${AR_FONT_COND}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const T = text.toUpperCase(), wAll = g.measureText(T).width, x0 = -wAll / 2; box = [wAll * ks * fw, size * fh];
    // the letters are painted one after another, each one settling onto the grass
    for (let i = 0; i < T.length; i++) {
      const st = 0.05 * i, k = Math.min(clamp((u0 - st) / 0.32, 0, 1), clamp((left - 0.02 * (T.length - i) * 0.5) / 0.3, 0, 1)); if (k <= 0 || T[i] === ' ') continue; const e = ease.out(k), cx = x0 + g.measureText(T.slice(0, i)).width, lift = (1 - e) * fsz * 0.55;
      g.save(); g.globalAlpha *= clamp(k * 1.6, 0, 1); g.fillStyle = `rgba(0,0,0,${0.42 * e})`; g.fillText(T[i], cx + fsz * 0.035 + lift * 0.1, fsz * 0.05); g.fillStyle = white; g.fillText(T[i], cx, -lift); g.restore();
    }
    g.restore();
  });
  if (box) { const [bw, bh] = box, c = (sx, sy) => [P[0] + r[0] * bw / 2 * sx + u[0] * bh / 2 * sy, P[1] + r[1] * bw / 2 * sx + u[1] * bh / 2 * sy]; apHitGround(S, [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)]); }
}

/* ---------------------------------------------------------------- ✏ pen: a line drawn by hand, on the grass */
// the points of the hand made even and smooth (any units; n = how many points it may keep)
function swSmooth(P, n = 60) {
  if (P.length < 3) return P.map(p => p.slice()); const L = swLength(P), m = clamp(Math.round(P.length / 2), 6, n), Q = []; for (let i = 0; i <= m; i++) Q.push(swAlong(P, L * i / m).p); const loop = anD(Q[0], Q[m]) < L * 0.16;
  for (let r = 0; r < 2; r++) { const o = Q.map(q => q.slice()); for (let i = 0; i <= m; i++) { const a = o[i - 1] || (loop ? o[m - 1] : null), b = o[i + 1] || (loop ? o[1] : null); if (a && b) Q[i] = [(a[0] + 2 * o[i][0] + b[0]) / 4, (a[1] + 2 * o[i][1] + b[1]) / 4]; } }
  return Q;
}
function apPenP(S) {
  const { a, t, col, G } = S, geo = annGeo(t), P = (a.pts || []).map(p => gpt(G, annPointAt(p, t, geo))).filter(Boolean); if (P.length < 2) return;
  const L = swLength(P), w = 0.42 * (annOpt(a, 'width') || 1), end = annOpt(a, 'end') || 'auto', loop = end === 'auto' && anD(P[0], P[P.length - 1]) < Math.max(1.6, L * 0.16) && L > 5, k = ease.inOut(annIn(a, t, clamp(L * 0.035, 0.35, 1.2))); if (k <= 0.01) return;
  const path = [P[0]]; let left = L * k; for (let i = 1; i < P.length && left > 0; i++) { const d = anD(P[i - 1], P[i]); path.push(d <= left ? P[i] : anLerp(P[i - 1], P[i], left / d)); left -= d; } if (loop && k >= 1) path.push(P[0]);
  apGroundLayer(S, gBounds(P, 3), g => {
    if (loop) { const kf = ease.out(annIn(a, t, 0.4, clamp(L * 0.035, 0.35, 1.2) * 0.8)); if (kf > 0) { gPath(g, P); g.fillStyle = hexA(col, 0.24 * kf); g.fill(); } gRibbon(g, path, w, col, {}); }
    else if (end === 'line') gRibbon(g, path, w, col, {}); else apPlateArrow(g, S, path, w, col, { taper: 0, wid: 1 });
    if (annOpt(a, 'flow') === true && k >= 1) swFlow(g, path, w * 1.4, col, S.clk);
  });
  apHitGround(S, loop ? P : path, !loop);
}

/* ---------------------------------------------------------------- 💫 trail: where he has just run */
function swPath(S, tk, s0, s1) {
  const raw = []; for (let s = s0; s <= s1 + 1e-6; s += 0.1) { const p = gpt(S.G, annPos(tk, Math.min(s, s1))); if (p) raw.push(p); }
  return raw.map((_, k) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, k - 3); j <= Math.min(raw.length - 1, k + 3); j++) { x += raw[j][0]; y += raw[j][1]; n++; } return [x / n, y / n]; });
}
function apTrailP(S) {
  const { a, t, col, G, tk } = S, P = apGround(S, tk); if (!P) return;
  const len = Number(annOpt(a, 'len')), k = ease.out(annIn(a, t, 0.6)), s0 = Math.max(0, len > 0 ? t - len * k : a.t0), pts = swPath(S, tk, s0, t); if (pts.length) pts.push(P);
  const L = pts.length > 1 ? swLength(pts) : 0, w = 0.62 * (annOpt(a, 'width') || 1), rs = annOpt(a, 'ring') || 'holo', an = rs !== 'none' ? apRingAn(S) : null;
  // the ribbon ends at the edge of the ring
  if (an && L > 1.6) { let d = 0; while (pts.length > 2 && anD(pts[pts.length - 2], P) < 1.12) pts.pop(); const q = pts[pts.length - 2]; d = anD(q, P); if (d > 1.12) pts[pts.length - 1] = anLerp(P, q, 1.12 / d); }
  if (an) apGlass(S, P, 1.0, col, 0.8, ease.out(clamp((an.k - 0.45) / 0.55, 0, 1)));
  apGroundLayer(S, gBounds(pts.concat([P]), 2.5), g => {
    if (L > 0.6) {
      gRibbon(g, pts, w, col, { grad: [pts[0], pts[pts.length - 1]], taper: Math.min(3, L * 0.5), th: 0.03 });
      if (annOpt(a, 'flow') !== false) swFlow(g, pts, w, col, S.clk);
      if (annOpt(a, 'meters') !== false && G.real && L > 4 && k >= 1) { const m = swAlong(pts, L * 0.45), tw = apToward(S, m.p[0], m.p[1]), at = f => { const q = swAlong(pts, L * f); let n = [-q.u[1], q.u[0]]; if (n[0] * tw[0] + n[1] * tw[1] < 0) n = [-n[0], -n[1]]; return [q.p[0] + n[0] * (w / 2 + 1.5), q.p[1] + n[1] * (w / 2 + 1.5)]; }; gSay(g, G, a.id + ':m', [0.45, 0.6, 0.3, 0.72].map(at), Math.round(L) + ' m', 1.9, '#ffffff', { dir: m.u, outline: 'rgba(8,12,18,0.5)' }); }
    }
    if (an) apRing(g, P, 1.15, rs, col, null, 0, 'circle', an);
  });
  if (pts.length > 1) apHitGround(S, pts, true); apHitGround(S, apShapePts(P, 1.3, 'circle', 0, 16));
}

/* ---------------------------------------------------------------- 🌡 heat map on the grass */
// samples (metres) → polygons of the levels: smoothed on a grid, each level cut out cell by cell along its edge
const SW_HEAT_N = 15;
function swHeatBands(P, L, W, cell = 1.25, sig = 3.1) {
  const nx = Math.ceil(L / cell) + 1, ny = Math.ceil(W / cell) + 1, v = new Float32Array(nx * ny), R = Math.ceil(sig * 2.6 / cell);
  P.forEach(([x, y, w = 1]) => { const ci = Math.round(x / cell), cj = Math.round(y / cell); for (let j = Math.max(0, cj - R); j <= Math.min(ny - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(nx - 1, ci + R); i++) { const d2 = (i * cell - x) ** 2 + (j * cell - y) ** 2; v[j * nx + i] += w * Math.exp(-d2 / (2 * sig * sig)); } });
  let max = 0; for (const x of v) if (x > max) max = x; if (!(max > 0)) return [];
  return Array.from({ length: SW_HEAT_N }, (_, i) => 0.07 + i * 0.06).map(q => swContour(v, nx, ny, q * max).map(P => swRound(swRound(P)).map(([x, y]) => [clamp(x * cell, 0, L), clamp(y * cell, 0, W)])));
}
// the outlines of everything at or above th on a grid: closed loops, the inside always on the same side (so holes come
// out as holes when they are filled together)
function swContour(v, nx, ny, th) {
  const at = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? 0 : v[j * nx + i], w = nx + 3, next = new Map(), pos = new Map();
  for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], z = c.map(([a, b]) => at(a, b)), n = z.reduce((s, x) => s + (x >= th ? 1 : 0), 0); if (!n || n === 4) continue;
    const go = [], come = [];
    for (let e = 0; e < 4; e++) {
      const A = c[e], B = c[(e + 1) % 4], za = z[e], zb = z[(e + 1) % 4]; if ((za >= th) === (zb >= th)) continue;
      const lo = [Math.min(A[0], B[0]), Math.min(A[1], B[1])], id = ((lo[1] + 1) * w + lo[0] + 1) * 2 + (A[0] === B[0] ? 1 : 0), f = (th - za) / (zb - za); pos.set(id, [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]); (za >= th ? go : come).push([e, id]);
    }
    // two corners across from each other: joined when the middle of the cell belongs to it
    if (go.length === 2) { const mid = (z[0] + z[1] + z[2] + z[3]) / 4 >= th; go.forEach(([e, id]) => { const o = come.slice().sort((p, q) => ((p[0] - e + 4) % 4) - ((q[0] - e + 4) % 4)); next.set(id, o[mid ? 0 : 1][1]); }); } else next.set(go[0][1], come[0][1]);
  }
  const loops = [];
  while (next.size) { const s = next.keys().next().value, P = []; let k = s, n = 0; while (next.has(k) && n++ < 1e5) { P.push(pos.get(k)); const t = next.get(k); next.delete(k); k = t; } if (P.length > 2) loops.push(P); }
  return loops;
}
// a closed outline with its corners cut off (Chaikin)
const swRound = P => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } return o; };
// from cool to hot: where, colour, strength – the edge is thin and blue, the middle red and full
const SW_RAMP = [[0, '#1c4be0', 0.12], [0.15, '#1f86ff', 0.32], [0.31, '#18c6ea', 0.46], [0.46, '#31db78', 0.56], [0.61, '#ffe648', 0.66], [0.79, '#ff972a', 0.74], [1, '#ff2a1f', 0.82]];
const swMix = (a, b, k) => { const p = h => { const v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }, x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
// colour and strength of level i; one: a single colour, only its strength grows
function swHeatStep(i, one) {
  const q = i / (SW_HEAT_N - 1); if (one) return [lite(one, 0.45 * q), 0.1 + 0.62 * q];
  let j = 1; while (j < SW_RAMP.length - 1 && q > SW_RAMP[j][0]) j++; const [q0, c0, a0] = SW_RAMP[j - 1], [q1, c1, a1] = SW_RAMP[j], k = clamp((q - q0) / (q1 - q0), 0, 1); return [swMix(c0, c1, k), a0 + (a1 - a0) * k];
}
// on the picture: painted small on a sheet of its own (soft when it is brought up to size, and quick), every level takes
// the place of the one below it – painted over each other the colours would add up to mud
function swHeatPaint(g, R, B, k, one) {
  const z = R.top ? 0.5 : clamp(640 / R.W, 0.25, 1), w = Math.max(2, Math.round(R.W * z)), h = Math.max(2, Math.round(R.H * z)), C = afxLayer('swHeat', w, h), x = C.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); x.setTransform(w / R.W, 0, 0, h / R.H, 0, 0);
  B.forEach((polys, i) => {
    const q = ease.out(clamp((k - i / SW_HEAT_N * 0.6) / 0.4, 0, 1)); if (q <= 0 || !polys.length) return;
    g.beginPath(); polys.forEach(P => { P.forEach(([a, b], j) => j ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); }); const S = g._screen(true); if (!S.length) return; g._note(S, 3);
    x.beginPath(); for (const s of S) { s.pts.forEach(([a, b], j) => j ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); }
    const [c, al] = swHeatStep(i, one);
    if (i) { x.globalCompositeOperation = 'destination-out'; x.globalAlpha = q; x.fillStyle = '#000'; x.fill('nonzero'); x.globalCompositeOperation = 'source-over'; }
    x.globalAlpha = q * al; x.fillStyle = c; x.fill('nonzero');
  });
  const c = g.c; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(C, 0, 0, w, h, 0, 0, R.W, R.H); c.restore();
}
// on a drawn pitch (Maps, Positions, reports, 2D): the levels cover each other in one group, a level's strength is mixed
// into its colour (grass: the colour of the drawn pitch); marks: the lines of the pitch, once more on top
function swHeatSVG(B, one, marks = '', grass = '#1f5f33') {
  const d = polys => polys.map(p => 'M' + p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L') + 'Z').join(''), op = marks ? 0.92 : 0.7;
  const s = B.map((polys, i) => { if (!polys.length) return ''; const [c, al] = swHeatStep(i, one); return `<path d="${d(polys)}" fill="${swMix(grass, c, Math.min(1, al * 1.12 / op))}"/>`; }).join(''); return s ? `<g opacity="${op}">${s}</g>${marks ? `<g opacity=".7">${marks}</g>` : ''}` : '';
}
function swHeatOf(a, t) {
  const tk = annTrack(a.tracks[0]); if (!tk) return [];
  const team = annOpt(a, 'who') === 'team', now = annOpt(a, 'upto') === 'now', { L, W } = pitchDims(), turned = homeFrame(t, [0, 0])[0] > 1;
  return Memo.get(`swheat|${tk.id}|${team}|${now ? Math.round(t / 2) : 'all'}|${turned}`, () => {
    let sm = trackingSamples({ team: tk.team, notKind: 'ball' }); if (!team) sm = sm.filter(o => tk.playerId ? o.tk.playerId === tk.playerId : o.tk === tk); else sm = sm.filter(o => !isKeeper(o.tk)); if (now) sm = sm.filter(o => o.t <= t + 1);
    // the samples are turned so that the home team attacks to the right: back to the way it is played now
    return swHeatBands(sm.map(o => { const m = [o.x / 100 * L, o.y / 100 * W]; return turned ? [L - m[0], W - m[1]] : m; }), L, W);
  });
}
function apHeatP(S) {
  const { a, t, G, col } = S; if (!G.real) return; const B = swHeatOf(a, t), { L, W } = pitchDims(); if (!B.length) return;
  const one = annOpt(a, 'pal') === 'one', k = annIn(a, t, 0.9);
  apGroundLayer(S, [0, 0, L, W], g => {
    g.save(); gPath(g, [[0, 0], [L, 0], [L, W], [0, W]]); g.clip();
    swHeatPaint(g, S.R, B, k, one ? col : null);
    g.restore();
  });
  if (S.tk) { const P = apGround(S, S.tk), an = P && apRingAn(S); if (an) apGroundLayer(S, gBounds([P], 2), g => apRing(g, P, 1.0, 'classic', col, null, 0, 'circle', an)); if (P) { apHitGround(S, apShapePts(P, 1.4, 'circle', 0, 16)); if (a.text) { const b = anHead(S, P, 1.4); if (b) apHitRect(S, apPill(S, b.x, b.y, a.text)); } } }
}

/* ---------------------------------------------------------------- ☰ units: the lines of a team */
// the outfield players cut into 3 or 4 lines by how far they stand from their own goal (the cut with the least spread)
function swUnits(ps, goal, want) {
  const o = ps.map(p => ({ p, d: Math.abs(p.m[0] - goal) })).sort((x, y) => x.d - y.d), n = o.length; if (n < 4) return null;
  const sse = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += o[k].d; const m = s / (j - i); let e = 0; for (let k = i; k < j; k++) e += (o[k].d - m) ** 2; return e; };
  const best = K => { let b = null; const go = (cuts, from) => { if (cuts.length === K - 1) { const c = [0, ...cuts, n]; let e = 0; for (let i = 1; i < c.length; i++) { const z = c[i] - c[i - 1]; e += sse(c[i - 1], c[i]) + (z === 1 && i < c.length - 1 ? 40 : 0) + (z > 5 ? 200 * (z - 5) : 0); } if (!b || e < b.e) b = { e, c }; return; } for (let x = from; x < n; x++) go(cuts.concat([x]), x + 1); }; go([], 1); return b; };
  let b = best(want === 4 ? 4 : 3); if (!want && n >= 9) { const b4 = best(4); if (b4 && b4.e < b.e * 0.38) b = b4; }
  if (!b) return null; const L = []; for (let i = 1; i < b.c.length; i++) { const l = o.slice(b.c[i - 1], b.c[i]); L.push({ ps: l.map(x => x.p).sort((x, y) => x.m[1] - y.m[1]), d: l.reduce((s, x) => s + x.d, 0) / l.length }); }
  return L;
}
function apUnitsP(S) {
  const { a, t, G, col } = S; if (!G.real) return; const goal = annOwnGoal(a.team, t), ps = anPlayers(S).filter(o => o.team === a.team && !o.gk), U = swUnits(ps, goal, Number(annOpt(a, 'lines')) || 0); if (!U) return;
  const rings = annOpt(a, 'rings') || 'duo', bt = annOpt(a, 'between') || 'first', dir = goal === 0 ? 1 : -1;
  apGroundLayer(S, gBounds(ps.map(o => o.m), 5), g => {
    for (let i = 0; i + 1 < U.length; i++) {
      const A = U[i].ps.map(o => o.m), B = U[i + 1].ps.map(o => o.m), kB = ease.out(annIn(a, t, 0.5, 0.45 + i * 0.2)), show = bt === 'all' || (bt === 'first' && i === 0); if (kB <= 0) continue;
      const Q = A.concat(B.slice().reverse()); if (show && Q.length >= 3) { gPath(g, Q); g.fillStyle = `rgba(255,255,255,${(0.26 * kB).toFixed(3)})`; g.fill(); }
      if (annOpt(a, 'gaps') !== false && kB >= 1) { const y = Q.reduce((s, q) => s + q[1], 0) / Q.length, gap = U[i + 1].d - U[i].d, xm = goal + dir * (U[i].d + gap / 2); gSay(g, G, a.id + ':' + i, [0, 5, -5, 10, -10].map(v => [xm, y + v]), gap.toFixed(1) + ' m', clamp(gap * 0.22, 1.5, 2.6), '#ffffff', { outline: 'rgba(8,12,18,0.5)' }); }
    }
    U.forEach((l, i) => {
      const P = l.ps.map(o => o.m), kL = ease.inOut(annIn(a, t, 0.55, i * 0.22)), tot = swLength(P); if (kL <= 0) return; let left = tot * kL;
      for (let j = 1; j < P.length && left > 0; j++) { const d = anD(P[j - 1], P[j]), u = anUnit(P[j - 1], P[j]), r0 = rings === 'none' ? 0 : 0.95, e = Math.min(d - r0, left), A = [P[j - 1][0] + u[0] * r0, P[j - 1][1] + u[1] * r0]; if (e > r0 + 0.1) gRibbon(g, [A, [P[j - 1][0] + u[0] * e, P[j - 1][1] + u[1] * e]], 0.6, i === 0 || U.length < 3 ? col : i === 1 ? lite(col, 0.35) : '#ffffff', {}); left -= d; }
      if (rings !== 'none') l.ps.forEach((o, j) => { const an = apRingAn(S, i * 0.22 + j * 0.06, { ripple: false }); if (an) apRing(g, o.m, 0.95, rings, col, null, 0, 'circle', an); });
    });
  });
  U.forEach(l => { if (l.ps.length > 1) apHitGround(S, l.ps.map(o => o.m), true); l.ps.forEach(o => apHitGround(S, apShapePts(o.m, 1.1, 'circle', 0, 12))); });
  if (annOpt(a, 'name') !== false && annIn(a, t, 0.3, 0.9) > 0) { const last = U[U.length - 1].d - U[0].d, top = ps.map(o => apScreen(S, o.m)).filter(Boolean); if (top.length) { const x = top.reduce((s, q) => s + q[0], 0) / top.length, y = Math.min(...top.map(q => q[1])) - S.fs * 4.2; S.ctx.save(); S.ctx.globalAlpha *= annIn(a, t, 0.3, 0.9); apHitRect(S, apPill(S, x, Math.max(S.fs * 1.2, y), a.text || `${teamName(a.team)}${ps.length >= 9 ? ' ' + U.map(l => l.ps.length).join('-') : ''} · ${Math.round(last)} m first to last line`)); S.ctx.restore(); } }
}

/* ---------------------------------------------------------------- 📦 packing: who a pass takes out */
function swPacking(S) {
  const { a, G } = S, p = annTrack(a.tracks[0]), q = annTrack(a.tracks[1]); if (!p || !q) return null;
  const A = apGround(S, p, a.t0) || apGround(S, p), B = apGround(S, q, a.t0) || apGround(S, q); if (!A || !B || !G.real) return null;
  const at = Object.assign({}, S, { t: a.t0 }), opp = anPlayers(at, a.t0).filter(o => o.team !== p.team), dir = anGoal(p.team, a.t0).dir;
  return { A, B, dir, out: opp.filter(o => dir * (o.m[0] - A[0]) > 0.3 && dir * (B[0] - o.m[0]) > 0.3).sort((x, y) => dir * (x.m[0] - y.m[0])), opp };
}
function apPackingP(S) {
  const { a, t, G, col } = S, K = swPacking(S); if (!K) return; const { A, B, out } = K, { W } = pitchDims(), k = ease.inOut(annIn(a, t, 0.9, 0.15)), lift = Number(annOpt(a, 'lift')) || 0, here = new Map(anPlayers(S).map(o => [o.tk.id, o.m])), d = anD(A, B) || 1, fwd = K.dir * (B[0] - A[0]) > 0.5;
  apGroundLayer(S, gBounds([A, B].concat(out.map(o => o.m)), 4), g => {
    if (annOpt(a, 'band') !== false && fwd) {
      // the part of the pitch gained: a band across it from the passer to where the ball is now
      const x1 = A[0] + (B[0] - A[0]) * k, kb = clamp(k * 2, 0, 1), lg = g.createLinearGradient(A[0], 0, B[0], 0); lg.addColorStop(0, hexA(col, 0.04)); lg.addColorStop(1, hexA(col, 0.34 * kb)); if (Math.abs(x1 - A[0]) > 0.1) { g.fillStyle = lg; g.fillRect(Math.min(A[0], x1), 0, Math.abs(x1 - A[0]), W); }
      gRibbon(g, [[x1, 0], [x1, W]], 0.16, '#ffffff', { flat: true, shadow: false }); gRibbon(g, [[A[0], 0], [A[0], W]], 0.1, '#ffffff', { flat: true, shadow: false, edge: false });
    }
    [A, B].forEach((P, i) => { const an = apRingAn(S, i * 0.9, { ripple: false }); if (an) apRing(g, P, i ? 1.1 : 0.95, i ? 'holo' : 'classic', col, null, 0, 'circle', an); });
    if (lift <= 0 && k > 0.02) { const u = anUnit(A, B), S0 = [A[0] + u[0] * 1.05, A[1] + u[1] * 1.05], E = [A[0] + (B[0] - A[0]) * k - u[0] * 1.2, A[1] + (B[1] - A[1]) * k - u[1] * 1.2]; if (anD(S0, E) > 0.5) apPlateArrow(g, S, [S0, anLerp(S0, E, 0.5), E], 0.7, '#ffffff', { taper: 1 }); }
    // each opponent left behind: his ring goes out with a cross when the ball passes him
    out.forEach(o => { const f = fwd ? (o.m[0] - A[0]) / (B[0] - A[0]) : 0.5, kk = clamp((k - f) / 0.12, 0, 1), P = here.get(o.tk.id) || o.m; if (kk <= 0) return; apRing(g, P, 0.95, 'classic', AN_CUT, null, 0, 'circle', apRingK(kk)); const s = 0.62 * ease.back(kk); gRibbon(g, [[P[0] - s, P[1] - s], [P[0] + s, P[1] + s]], 0.2, '#ffffff', { flat: true }); gRibbon(g, [[P[0] - s, P[1] + s], [P[0] + s, P[1] - s]], 0.2, '#ffffff', { flat: true }); });
  });
  if (lift > 0 && k > 0.02) apArrowP(Object.assign({}, S, { a: Object.assign({}, a, { type: 'arrow', pts: [{ m: A }, { m: B }], text: '', opt: { lift } }) }));
  apHitGround(S, [A, B], true); [A, B].forEach(P => apHitGround(S, apShapePts(P, 1.2, 'circle', 0, 12)));
  if (annOpt(a, 'count') !== false) { const n = Math.round(out.length * clamp(k * 1.05, 0, 1)), h = anHead(S, B, 1.5), kt = annIn(a, t, 0.3, 0.35); if (h && kt > 0) { S.ctx.save(); S.ctx.globalAlpha *= kt; apHitRect(S, apPill(S, h.x, h.y, a.text || (fwd ? `${n} opponent${n === 1 ? '' : 's'} out of the game` : 'No forward pass'), { col: n >= 3 ? AN_OPEN : S.col })); S.ctx.restore(); } }
  void d;
}

/* ---------------------------------------------------------------- 🤝 marking: who is marked, who is free */
const SW_MARK = [2.5, 5];
function swMarking(ps, team, goal, area, L) {
  const def = ps.filter(o => o.team === team && !o.gk), att = ps.filter(o => o.team !== team && !o.gk && (area === 'all' || Math.abs(o.m[0] - goal) < L / 2 + 4));
  return att.map(o => { let b = null, bd = 1e9; def.forEach(q => { const d = anD(o.m, q.m); if (d < bd) { bd = d; b = q; } }); return b ? { o, b, d: bd, st: bd < SW_MARK[0] ? 'marked' : bd < SW_MARK[1] ? 'loose' : 'free' } : null; }).filter(Boolean).sort((x, y) => y.d - x.d);
}
const SW_MARK_COL = { marked: AN_OPEN, loose: AN_TIGHT, free: AN_CUT };
function apMarkingP(S) {
  const { a, t, G } = S; if (!G.real) return; const { L } = pitchDims(), M = swMarking(anPlayers(S), a.team, annOwnGoal(a.team, t), annOpt(a, 'area') || 'half', L); if (!M.length) return;
  const lab = annOpt(a, 'labels') !== false, far = m => clamp(m.d - 0.5, 0, 9);
  const note = (g, m, spots, dir, sz) => gSay(g, G, a.id + ':' + m.o.tk.id, spots, m.d.toFixed(1) + ' m', sz, '#ffffff', Object.assign({ outline: 'rgba(8,12,18,0.55)' }, dir ? { dir } : {}));
  apGroundLayer(S, gBounds(M.flatMap(m => [m.o.m, m.b.m]), 10), g => {
    // the room a free man has: a disc out to the nearest defender (9 m at most)
    M.forEach((m, i) => {
      if (m.st !== 'free') return; const k = ease.out(annIn(a, t, 0.7, 0.15 + i * 0.05)), r = far(m) * k, c = SW_MARK_COL.free; if (r < 1.2) return;
      const rg = g.createRadialGradient(m.o.m[0], m.o.m[1], 0, m.o.m[0], m.o.m[1], r); rg.addColorStop(0, hexA(c, 0.06)); rg.addColorStop(0.7, hexA(c, 0.17)); rg.addColorStop(1, hexA(c, 0.36));
      g.beginPath(); g.arc(m.o.m[0], m.o.m[1], r, 0, Math.PI * 2); g.fillStyle = rg; g.fill(); apBand(g, m.o.m, r - 0.13, r, 'circle', 0, hexA(lite(c, 0.35), 0.9));
    });
    M.forEach((m, i) => {
      if (m.st === 'free') return; const c = SW_MARK_COL[m.st], kl = ease.inOut(annIn(a, t, 0.45, 0.1 + i * 0.05)), u = anUnit(m.o.m, m.b.m), r0 = 0.95, len = m.d - r0 - 0.35;
      if (kl > 0 && len > 0.25) { const A = [m.o.m[0] + u[0] * r0, m.o.m[1] + u[1] * r0], B = [A[0] + u[0] * len * kl, A[1] + u[1] * len * kl]; if (m.st === 'marked') gRibbon(g, [A, B], 0.32, c, {}); else anDashPlate(g, A, B, 0.32, c, 0.8, 0.5); }
      if (kl > 0) apBand(g, m.b.m, 0.42 * kl, 0.64 * kl, 'circle', 0, hexA(teamColor(a.team), 0.95));
    });
    M.forEach((m, i) => {
      const c = SW_MARK_COL[m.st], an = apRingAn(S, 0.05 + i * 0.05, { ripple: m.st === 'free', pulse: 0 }); if (an) apRing(g, m.o.m, 0.95, m.st === 'free' ? 'holo' : 'classic', c, null, 0, 'circle', an);
      if (!lab || m.st === 'marked' || annIn(a, t, 0.4, 0.35 + i * 0.05) < 1) return; const u = anUnit(m.o.m, m.b.m), q = m.st === 'free' ? m.o.m : anLerp(m.o.m, m.b.m, 0.5), tw = apToward(S, q[0], q[1]);
      if (m.st === 'free') { const sd = [-tw[1], tw[0]]; note(g, m, [[2.6, 0], [3.8, 0], [2.6, 3.4], [2.6, -3.4], [-3.6, 0]].map(([f, w]) => [q[0] + tw[0] * f + sd[0] * w, q[1] + tw[1] * f + sd[1] * w]), null, 1.9); return; }
      note(g, m, gBeside(m.o.m, m.b.m, 1.2, tw, [0.5, 0.3, 0.7]), u, 1.5);
    });
  });
  M.forEach(m => { apHitGround(S, apShapePts(m.o.m, 1.1, 'circle', 0, 12)); });
  if (annOpt(a, 'free') !== false) M.filter(m => m.st === 'free').slice(0, 5).sort((x, y) => x.o.m[1] - y.o.m[1]).forEach((m, i) => { const kt = annIn(a, t, 0.3, 0.55 + i * 0.12), h = anHead(S, m.o.m, 1.3); if (h && kt > 0) { S.ctx.save(); S.ctx.globalAlpha *= kt; apHitRect(S, apPill(S, h.x, h.y, 'Free', { col: AN_CUT })); S.ctx.restore(); } });
}

/* ---------------------------------------------------------------- making them */
const SW_WHOLE = () => ({ t0: 0, t1: Math.round((video.duration || 5400) * 1000) / 1000 });
function swAdd(type) {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return null; }
  if (type === 'score') {
    const old = (TR.anns || []).find(a => a.type === 'score'); if (old) { annSelect(old.id); toast('The scoreboard is there already – ⚙ changes it, 🗑 takes it away', 'info', 2600); return old; }
    const a = annAdd(Object.assign({ type, tracks: [], text: '' }, SW_WHOLE())); annSelect(a.id);
    toast('🆚 The scoreboard is on for the whole video. The score comes from your Goal tags (or ✎ text: 2-1), the clock from the kick-off', 'ok', 5000); return a;
  }
  if (type === 'lineup') { const a = annAdd({ type, tracks: [], team: curTeam === 'Away' ? 'Away' : 'Home', text: '' }); annSelect(a.id); return a; }
  const a = annAdd({ type, tracks: [], text: '' }); annSelect(a.id); return a;
}
// the words painted on the grass: where he clicked
async function swAddText(m, pic, t) {
  const text = await Dlg.ask('Grass text', 'What should be painted on the pitch here?', ''); if (text == null || !text.trim()) { paintAnnotations(); return null; }
  return annAdd({ type: 'gtext', tracks: [], text: text.trim().slice(0, 60), pt: m ? { m: m.map(v => Math.round(v * 100) / 100) } : annStorePoint(pic[0], pic[1], t) });
}

/* ---------------------------------------------------------------- the 2D pitch versions */
function annSvgShow(a, t, al, col) {
  const f2 = v => v.toFixed(2), P2 = P => P.map(q => f2(q[0]) + ',' + f2(q[1])).join(' '), { L, W } = pitchDims(), S = { t, a, G: { real: true, view: true }, R: { top: true } };
  const pm = (id, s = t) => { const p = annPos(annTrack(id), s); return p && p.m ? p.m : null; }, ps = s => { const out = []; TR.tracks.forEach(tk => { if (tk.kind !== 'player' || (tk.team !== 'Home' && tk.team !== 'Away')) return; const p = annPos(tk, s); if (p && p.m) out.push({ tk, team: tk.team, m: p.m, gk: isKeeper(tk) }); }); return out; };
  const line = (A, B, c, w = 0.5, dash = '') => `<line x1="${f2(A[0])}" y1="${f2(A[1])}" x2="${f2(B[0])}" y2="${f2(B[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`, ring = (m, c, r = 1.9) => `<circle cx="${f2(m[0])}" cy="${f2(m[1])}" r="${r}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width=".42"/>`, txt = (m, s, sz = 2.1, c = '#fff') => `<text x="${f2(m[0])}" y="${f2(m[1])}" font-size="${sz}" text-anchor="middle" fill="${c}" font-weight="700" stroke="#000" stroke-width=".35" paint-order="stroke">${esc(s)}</text>`;
  let s = '';
  if (a.type === 'pen') { const P = (a.pts || []).filter(p => p.m).map(p => p.m); if (P.length > 1) s = `<polyline points="${P2(P)}" fill="none" stroke="${col}" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round"/>`; }
  else if (a.type === 'trail') { const tk = annTrack(a.tracks[0]), len = Number(annOpt(a, 'len')), pts = []; for (let q = Math.max(0, len > 0 ? t - len : a.t0); q <= t + 1e-6; q += 0.1) { const m = pm(a.tracks[0], q); if (m) pts.push(m); } if (tk && pts.length > 1) s = `<polyline points="${P2(pts)}" fill="none" stroke="${col}" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>` + ring(pts[pts.length - 1], col); }
  else if (a.type === 'card') { const m = pm(a.tracks[0]); if (m) s = ring(m, col, 2.4) + txt([m[0], m[1] - 3.2], a.text || trackLabel(annTrack(a.tracks[0])), 2.1, col); }
  else if (a.type === 'gtext') { const m = a.pt && a.pt.m; if (m) s = txt([m[0], m[1] + 1], String(a.text || '').toUpperCase(), Math.min(6, annOpt(a, 'size') || 3.6)); }
  else if (a.type === 'heat') s += swHeatSVG(swHeatOf(a, t), annOpt(a, 'pal') === 'one' ? col : null);
  else if (a.type === 'units') { const goal = annOwnGoal(a.team, t), U = swUnits(ps(t).filter(o => o.team === a.team && !o.gk), goal, Number(annOpt(a, 'lines')) || 0); if (U) U.forEach((l, i) => { s += `<polyline points="${P2(l.ps.map(o => o.m))}" fill="none" stroke="${i ? '#fff' : col}" stroke-width=".7" stroke-linejoin="round"/>` + l.ps.map(o => ring(o.m, col)).join(''); }); }
  else if (a.type === 'marking') swMarking(ps(t), a.team, annOwnGoal(a.team, t), annOpt(a, 'area') || 'half', L).forEach(m => { const c = SW_MARK_COL[m.st]; s += line(m.o.m, m.b.m, c, 0.45, m.st === 'marked' ? '' : '1 .7') + ring(m.o.m, c); });
  else if (a.type === 'packing') { const A = pm(a.tracks[0], a.t0) || pm(a.tracks[0]), B = pm(a.tracks[1], a.t0) || pm(a.tracks[1]), tk = annTrack(a.tracks[0]); if (A && B && tk) { const dir = anGoal(tk.team, a.t0).dir, out = ps(a.t0).filter(o => o.team !== tk.team && dir * (o.m[0] - A[0]) > 0.3 && dir * (B[0] - o.m[0]) > 0.3); s = `<rect x="${f2(Math.min(A[0], B[0]))}" y="0" width="${f2(Math.abs(B[0] - A[0]))}" height="${W}" fill="${col}" fill-opacity=".14"/>` + line(A, B, '#fff', 0.7) + ring(A, col) + ring(B, col, 2.4) + out.map(o => ring(o.m, AN_CUT)).join('') + txt([B[0], B[1] - 3.4], `${out.length} out`, 2.3); } }
  void S; return s ? `<g opacity="${al}">${s}</g>` : '';
}
