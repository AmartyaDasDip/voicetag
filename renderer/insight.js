/* TACTIQ ANALYST – what the tags tell (5.0): expected goals of every shot, the momentum of the match, the xG race, and
   the player report (one page per player).
   xG is an ESTIMATE from where the shot was taken: how far from goal and how wide the goal is seen from there. The
   numbers come from a fit on 9,774 shots of 420 matches (top five leagues, 2015/16) of the StatsBomb Open Data; on
   matches it had not seen it tells goals from misses with an AUC of 0.77 (StatsBomb's own model: 0.81). Penalties count
   0.79, direct free kicks 0.05. It knows nothing of defenders, the goalkeeper or the pass before. */
'use strict';
const XG_M = { any: [-1.4872, -0.1001, 1.0765], foot: [-0.9124, -0.133, 1.3588], head: [-2.3249, -0.133, 1.3588] };
const isShotTag = e => e.codeId === 'shot' || (/\bshots?\b|\bchances?\b/i.test(e.code || '') && e.type !== 'duration' && !/chances? created/i.test(e.code || ''));
function xgOf(e) {
  const words = [e.code, e.outcome, e.note, ...Object.values(e.labels || {})].join(' ').toLowerCase(); if (/\bpenalt(y|ies)\b/.test(words)) return 0.79; if (/direct free ?kick/.test(words)) return 0.05;
  const q = mxPlace(e); if (!q) return null; const { L, W } = pitchDims(); let x = (100 - q.x) / 100 * L, y = (q.y - 50) / 100 * W; if (x > L / 2) { x = L - x; y = -y; }   // clicked at the other end by mistake
  x = Math.max(0.3, x); const d = Math.hypot(x, y); let a = Math.atan2(7.32 * x, x * x + y * y - 3.66 * 3.66); if (a < 0) a += Math.PI;
  const m = /\bhead(er|ed)?\b/.test(words) ? XG_M.head : /\b(left|right)[- ]?foot/.test(words) ? XG_M.foot : XG_M.any; return 1 / (1 + Math.exp(-(m[0] + m[1] * d + m[2] * a)));
}
// the shots of a team in order, goals with them (a goal tagged only as “Goal” is a shot too)
function shotList(team) {
  const goals = goalTags(team), S = sortedEvents().filter(e => isShotTag(e) && teamOf(e) === team).map(e => ({ e, t: e.t, xg: xgOf(e), goal: goals.includes(e) }));
  goals.forEach(g => { if (S.some(s => s.e === g)) return; const s = S.find(q => Math.abs(q.t - g.t) < 20 && !q.goal); if (s) { s.goal = true; if (s.xg == null) s.xg = xgOf(g); return; } S.push({ e: g, t: g.t, xg: xgOf(g), goal: true }); });
  return S.sort((a, b) => a.t - b.t);
}
const xgSum = L => L.reduce((s, q) => s + (q.xg || 0), 0);

/* ---------------------------------------------------------------- the time of the match as one line: the halves without the breaks */
function storyAxis() {
  const P = PERIODS.filter(p => match.kickoffs[p] != null).sort((a, b) => match.kickoffs[a] - match.kickoffs[b]), end = Math.max(video.duration || 0, ...events.map(e => e.t), 1), S = [];
  P.forEach((p, i) => { const k = match.kickoffs[p], nx = i + 1 < P.length ? match.kickoffs[P[i + 1]] : end, evs = events.filter(e => evPeriod(e) === p), last = evs.length ? Math.max(...evs.map(e => e.end)) : 0; let b = match.ends && match.ends[p] > k ? match.ends[p] : Math.min(nx, Math.max(last, Math.min(k + PERIOD_LEN[p] * 60, end))); const a = Math.max(0, k); if (b > a) S.push({ p, a, b, m0: PERIOD_BASE[p] + (a - k) / 60 }); });
  if (!S.length) S.push({ p: '', a: 0, b: end, m0: 0 }); let x = 0; S.forEach(s => { s.x = x; x += s.b - s.a; });
  return { S, len: x, at: t => { for (const s of S) if (t <= s.b + 1e-6) return s.x + clamp(t, s.a, s.b) - s.a; return x; }, back: u => { for (const s of S) if (u <= s.x + s.b - s.a + 1e-6) return s.a + u - s.x; return S[S.length - 1].b; }, min: u => { for (const s of S) if (u <= s.x + s.b - s.a + 1e-6) return s.m0 + (u - s.x) / 60; return 0; } };
}
/* Momentum: how dangerous each team is, minute by minute, from the tags – a shot weighs more than an entry, an entry
   more than a pass – spread over the minutes around them. The bars show who is ahead and by how much. */
const MOM_W = { goal: 4, shot: 3, keypass: 2.5, corner: 1.6, counter: 1.8, cross: 1.2, f3entry: 1, lbpass: 1, freekick: 0.7, dribble: 0.5, highpress: 0.6, pass: 0.06, recovery: 0.25, intercept: 0.25 };
function momWeight(e) {
  if (MOM_W[e.codeId] != null) return MOM_W[e.codeId] * (e.success === 0 && e.codeId !== 'shot' ? 0.4 : 1); const n = String(e.code || '').toLowerCase();
  return /goal(?!.?kick)/.test(n) && !/goalkeeper/.test(n) ? 4 : /shot|chance/.test(n) ? 3 : /box/.test(n) ? 2 : /corner/.test(n) ? 1.6 : /cross/.test(n) ? 1.2 : /final third|attack/.test(n) ? 1 : 0;
}
function momentum() {
  const X = storyAxis(), n = clamp(Math.round(X.len / 60), 24, 130), w = X.len / n, h = new Float64Array(n), a = new Float64Array(n), sg = Math.max(w * 1.3, Math.min(100, X.len / 40)); let any = 0;
  events.forEach(e => { const k = momWeight(e), tm = teamOf(e); if (!k || (tm !== 'Home' && tm !== 'Away')) return; any += k; const u = X.at(e.type === 'duration' ? (e.start + e.end) / 2 : e.t), A = tm === 'Home' ? h : a; for (let i = 0; i < n; i++) { const d = ((i + 0.5) * w - u) / sg; if (Math.abs(d) < 3.5) A[i] += k * Math.exp(-d * d / 2); } });
  return { X, n, w, net: Array.from(h, (v, i) => v - a[i]), any };
}

/* ---------------------------------------------------------------- the two charts (dark in the app, light on paper) */
const STORY_T = { app: { ink: '#e6ebf1', mut: '#8b97a5', line: '#2b3440' }, paper: { ink: '#1b2430', mut: '#6b7c8f', line: '#d5dde6' } };
function storyTicks(X, x, y0, y1, C) {
  let s = ''; const step = X.len > 3000 ? 15 : X.len > 1200 ? 5 : X.len > 420 ? 2 : 1;
  X.S.forEach((q, i) => { if (i) s += `<line x1="${x(q.x)}" y1="${y0}" x2="${x(q.x)}" y2="${y1}" stroke="${C.mut}" stroke-width="1" stroke-dasharray="3 3"/>`; const m1 = q.m0 + (q.b - q.a) / 60; for (let m = Math.ceil(q.m0 / step) * step; m <= m1 + 1e-6; m += step) { const u = q.x + (m - q.m0) * 60; if (i && m - q.m0 < step * 0.4) continue; s += `<text x="${x(u)}" y="${y1 + 13}" font-size="10" text-anchor="middle" fill="${C.mut}">${m}'</text>`; } }); return s;
}
function momentumSVG(theme = 'app', wide = 640) {
  const M = momentum(); if (M.any < 6) return ''; const C = STORY_T[theme], W = wide, H = 150, pl = 8, pr = 8, mid = 66, amp = 48, max = Math.max(...M.net.map(Math.abs), 1e-6), x = u => +(pl + u / M.X.len * (W - pl - pr)).toFixed(1), bw = (W - pl - pr) / M.n; let s = '';
  M.net.forEach((v, i) => { const h = Math.max(0.8, Math.abs(v) / max * amp), col = v >= 0 ? teamColor('Home') : teamColor('Away'), t = M.X.back((i + 0.5) * M.w); s += `<rect x="${(pl + i * bw + 0.7).toFixed(1)}" y="${(v >= 0 ? mid - h - 1 : mid + 1).toFixed(1)}" width="${Math.max(1, bw - 1.4).toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(2, bw / 4).toFixed(1)}" fill="${esc(col)}" data-story="${t.toFixed(1)}"><title>${esc(teamName(v >= 0 ? 'Home' : 'Away'))} on top – ${Math.floor(M.X.min((i + 0.5) * M.w))}'</title></rect>`; });
  ['Home', 'Away'].forEach((tm, k) => goalTags(tm).forEach(g => { const u = x(M.X.at(g.t)), y = k ? mid + amp + 9 : mid - amp - 9; s += `<line x1="${u}" y1="${mid}" x2="${u}" y2="${k ? y - 5 : y + 5}" stroke="${C.ink}" stroke-width="1"/><circle cx="${u}" cy="${y}" r="5" fill="#ffffff" stroke="${esc(teamColor(tm))}" stroke-width="2" data-story="${g.start}"><title>Goal ${esc(teamName(tm))} ${esc(matchClock(g.t) || '')}${g.name ? ' – ' + esc(g.name) : ''}</title></circle>`; }));
  return `<svg class="story" viewBox="0 0 ${W} ${H}" role="img" aria-label="Momentum">${storyTicks(M.X, x, 6, mid + amp + 14, C)}<line x1="${pl}" y1="${mid}" x2="${W - pr}" y2="${mid}" stroke="${C.line}" stroke-width="1"/>${s}<text x="${pl}" y="11" font-size="11" font-weight="600" fill="${C.ink}">▲ ${esc(teamName('Home'))}</text><text x="${pl}" y="${mid + amp + 12}" font-size="11" font-weight="600" fill="${C.ink}">▼ ${esc(teamName('Away'))}</text></svg>`;
}
function xgRaceSVG(theme = 'app', wide = 640) {
  const h = shotList('Home'), a = shotList('Away'); if (!h.concat(a).some(s => s.xg != null)) return ''; const C = STORY_T[theme], X = storyAxis(), W = wide, H = 190, pl = 26, pr = 116, pt = 14, pb = 20, max = Math.max(0.5, xgSum(h), xgSum(a)) * 1.08, x = u => +(pl + u / X.len * (W - pl - pr)).toFixed(1), y = v => +(H - pb - v / max * (H - pb - pt)).toFixed(1); let s = '';
  const st = max > 3 ? 1 : max > 1.2 ? 0.5 : max > 0.55 ? 0.2 : 0.1; for (let v = 0; v <= max + 1e-6; v += st) s += `<line x1="${pl}" y1="${y(v)}" x2="${W - pr}" y2="${y(v)}" stroke="${C.line}" stroke-width="1"/><text x="${pl - 5}" y="${y(v) + 3.5}" font-size="10" text-anchor="end" fill="${C.mut}">${+v.toFixed(1)}</text>`;
  const ends = []; [['Home', h], ['Away', a]].forEach(([tm, L]) => {
    let v = 0, d = `M${x(0)},${y(0)}`, dots = ''; L.forEach(q => { const u = x(X.at(q.t)); d += `L${u},${y(v)}`; v += q.xg || 0; d += `L${u},${y(v)}`; dots += `<circle cx="${u}" cy="${y(v)}" r="${q.goal ? 5.5 : 3.6}" fill="${q.goal ? '#ffffff' : esc(teamColor(tm))}" stroke="${esc(teamColor(tm))}" stroke-width="${q.goal ? 2.4 : 0}" data-story="${q.e.start}"><title>${esc(matchClock(q.t) || fmtTime(q.t))} ${esc(teamName(tm))}${q.e.name ? ' – ' + esc(q.e.name) : ''}: ${q.goal ? 'GOAL' : esc(q.e.outcome || 'shot')}${q.xg != null ? ' · xG ' + q.xg.toFixed(2) : ' · no location'}</title></circle>`; }); d += `L${x(X.len)},${y(v)}`;
    s += `<path d="${d}" fill="none" stroke="${esc(teamColor(tm))}" stroke-width="2" stroke-linejoin="round"/>${dots}`; ends.push({ tm, v, y: y(v) });
  });
  ends.sort((p, q) => p.y - q.y); if (ends[1].y - ends[0].y < 26) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = Math.max(18, m - 13); ends[1].y = ends[0].y + 26; }
  ends.forEach(e => { s += `<circle cx="${W - pr + 10}" cy="${e.y - 4}" r="4" fill="${esc(teamColor(e.tm))}"/><text x="${W - pr + 18}" y="${e.y}" font-size="11" font-weight="600" fill="${C.ink}">${esc(String(teamName(e.tm)).slice(0, 13))}</text><text x="${W - pr + 18}" y="${e.y + 12}" font-size="11" fill="${C.mut}">${e.v.toFixed(2)} xG · ${goalTags(e.tm).length} goal${goalTags(e.tm).length === 1 ? '' : 's'}</text>`; });
  return `<svg class="story" viewBox="0 0 ${W} ${H}" role="img" aria-label="Expected goals over the match">${s}${storyTicks(X, x, pt, H - pb, C)}</svg>`;
}
const XG_NOTE = 'xG is an estimate from the place of the shot (distance and angle, fitted on 9,774 shots of the StatsBomb Open Data); it does not see defenders or the goalkeeper.';
function shotsTable(paper) {
  const L = ['Home', 'Away'].flatMap(t => shotList(t).map(s => Object.assign({ team: t }, s))).sort((a, b) => a.t - b.t); if (!L.length) return '';
  return `<table class="${paper ? '' : 'sum'}"><thead><tr><th>Time</th><th>Team</th><th>Player</th><th>Result</th><th>xG</th></tr></thead><tbody>${L.map(s => `<tr><td>${paper ? esc(matchClock(s.t) || fmtTime(s.t)) : `<span class="tlink" data-story="${s.e.start}">${esc(matchClock(s.t) || fmtTime(s.t))}</span>`}</td><td>${esc(teamName(s.team))}</td><td>${s.e.playerId ? esc(playerLabel(s.e) + (s.e.name ? ' ' + s.e.name : '')) : '—'}</td><td>${s.goal ? '<b>Goal</b>' : esc(s.e.outcome || '—')}</td><td>${s.xg == null ? '—' : s.xg.toFixed(2)}</td></tr>`).join('')}</tbody></table>`;
}
function renderStory() {
  const el = $('#storyBox'); if (!el) return; const wide = Math.max(420, el.clientWidth || 540), m = momentumSVG('app', wide), x = xgRaceSVG('app', wide), n = shotList('Home').concat(shotList('Away')), miss = n.filter(s => s.xg == null).length;
  el.innerHTML = (m ? `<h4 style="margin-top:2px">Momentum <span class="muted small">who was on top, from the tags – click a bar to go there</span></h4>${m}` : '') + (x ? `<h4>Expected goals <span class="muted small">estimate</span></h4>${x}<details class="small"><summary class="muted">${n.length} shot${n.length === 1 ? '' : 's'} one by one</summary>${shotsTable(false)}<p class="muted">${esc(XG_NOTE)}</p></details>` : '') + (miss ? `<p class="muted small">${miss} shot${miss > 1 ? 's have' : ' has'} no place on the pitch yet – click the pitch when tagging (or ✎ the tag) and ${miss > 1 ? 'their' : 'its'} xG is worked out.</p>` : '');
}
$('#storyBox').addEventListener('click', e => { const x = e.target.closest('[data-story]'); if (x && hasVideo()) { video.currentTime = Math.max(0, Number(x.dataset.story)); if (x.classList.contains('tlink') || x.tagName.toLowerCase() === 'circle') video.play(); } });
HOOKS.render.push(tab => { if (tab === 'summary' || (!tab && !$('#tab-summary').classList.contains('hidden'))) renderStory(); });

/* ---------------------------------------------------------------- 👤 the player report: one page per player */
function reportPlayers() { const ids = new Set(events.filter(e => e.playerId).map(e => e.playerId)); return config.players.filter(p => ids.has(p.id)).sort((a, b) => ((a.team || 'Home') === 'Away') - ((b.team || 'Home') === 'Away') || (Number(a.num) || 999) - (Number(b.num) || 999)); }
// his actions along the match: a dot per tag on the line of its code, green / red by success
function playerTimeline(evs, codes) {
  const X = storyAxis(), W = 720, rh = 17, pl = 118, H = codes.length * rh + 24, x = t => +(pl + X.at(t) / X.len * (W - pl - 14)).toFixed(1); let s = '';
  codes.forEach((c, i) => { const y = 10 + i * rh; s += `<text x="${pl - 8}" y="${y + 3.5}" font-size="10.5" text-anchor="end" fill="#1b2430">${esc(String(c.name).slice(0, 20))}</text><line x1="${pl}" y1="${y}" x2="${W - 14}" y2="${y}" stroke="#e3e9ef" stroke-width="1"/>`; evs.filter(e => e.codeId === c.id).forEach(e => { s += e.type === 'duration' ? `<line x1="${x(e.start)}" y1="${y}" x2="${Math.max(x(e.end), x(e.start) + 2)}" y2="${y}" stroke="#6b7c8f" stroke-width="5" stroke-linecap="round"/>` : `<circle cx="${x(e.t)}" cy="${y}" r="4.2" fill="${e.success === 1 ? '#1e9e57' : e.success === 0 ? '#d63c41' : '#5b6b7d'}" stroke="#ffffff" stroke-width="1"/>`; }); });
  return `<svg viewBox="0 0 ${W} ${H}">${storyTicks(X, u => +(pl + u / X.len * (W - pl - 14)).toFixed(1), 2, H - 18, STORY_T.paper)}${s}</svg>`;
}
function playerPage(p, last) {
  const team = p.team || 'Home', col = teamColor(team), ink = swInk(col), evs = sortedEvents().filter(e => e.playerId === p.id), mins = (minutesPlayed() || {})[p.id], teamEv = events.filter(e => teamOf(e) === team && e.playerId), n = evs.filter(e => e.type !== 'duration').length, pc = pctOf(evs);
  const codes = config.codes.filter(c => evs.some(e => e.codeId === c.id)), shots = shotList(team).filter(s => s.e.playerId === p.id), xg = xgSum(shots), goals = shots.filter(s => s.goal).length, loc = evs.filter(e => e.x != null), passes = loc.filter(e => e.x2 != null || ['pass', 'cross', 'keypass', 'lbpass'].includes(e.codeId)), notes = evs.filter(e => e.note);
  const mv = typeof hasPositionalData === 'function' && hasPositionalData() ? (teamMovement(team) || []).find(o => o.key === 'p:' + p.id) : null, r = l => Math.round(l), tile = (v, l, sub) => `<div class="tile"><b>${v}</b><span>${esc(l)}</span>${sub ? `<i>${esc(sub)}</i>` : ''}</div>`, T = [];
  if (mins != null) T.push(tile(mins, 'minutes')); T.push(tile(n, 'actions', mins ? `${r(n / mins * 90)} per 90` : '')); if (pc != null) T.push(tile(Math.round(pc) + '%', 'successful', `${rated(evs).filter(e => e.success === 1).length} of ${rated(evs).length}`));
  const ps = evs.filter(e => e.codeId === 'pass'); if (ps.length) T.push(tile(ps.length, 'passes', pctOf(ps) != null ? Math.round(pctOf(ps)) + '% complete' : '')); if (shots.length) T.push(tile(goals ? `${goals} ⚽` : shots.length, goals ? `goal${goals > 1 ? 's' : ''} from ${shots.length} shot${shots.length > 1 ? 's' : ''}` : `shot${shots.length > 1 ? 's' : ''}`, `${xg.toFixed(2)} xG`));
  const du = evs.filter(e => ['gduel', 'aduel', 'tackle'].includes(e.codeId)); if (du.length) T.push(tile(`${du.filter(e => e.success === 1).length}/${du.length}`, 'duels won')); const won = evs.filter(e => ['recovery', 'intercept'].includes(e.codeId)).length; if (won) T.push(tile(won, 'balls won')); const lost = evs.filter(e => e.codeId === 'turnover').length; if (lost) T.push(tile(lost, 'balls lost')); if (mv) { T.push(tile((mv.dist / 1000).toFixed(1), 'km tracked', `${r(mv.perMin)} m/min`)); T.push(tile((mv.maxV * 3.6).toFixed(1), 'km/h top speed', `${mv.sprints} sprint${mv.sprints === 1 ? '' : 's'}`)); }
  const half = q => l => l.filter(e => evPeriod(e) === q), cell = l => l.length ? `${l.length}${pctOf(l) != null ? ` <small>${Math.round(pctOf(l))}%</small>` : ''}` : '·';
  const rows = codes.map(c => { const l = evs.filter(e => e.codeId === c.id), tm = teamEv.filter(e => e.codeId === c.id).length; return `<tr><td>${esc(c.name)}</td><td><b>${cell(l)}</b></td><td>${cell(half('1')(l))}</td><td>${cell(half('2')(l))}</td>${mins ? `<td>${Math.round(l.length / mins * 900) / 10}</td>` : ''}<td><div class="sh"><i style="width:${tm ? r(l.length / tm * 100) : 0}%;background:${esc(col)}"></i></div>${tm ? r(l.length / tm * 100) : 0}%</td></tr>`; }).join('');
  const mine = typeof trackingSamples === 'function' && mv ? trackingSamples({ playerId: p.id, notKind: 'ball' }) : [], flip = l => team === 'Away' ? l.map(e => Object.assign({}, e, { x: 100 - e.x, y: 100 - e.y }, e.x2 != null ? { x2: 100 - e.x2, y2: 100 - e.y2 } : {})) : l;
  const maps = [loc.length ? ['Where he acted', pitchMapSVG(flip(loc), 'events'), `${loc.length} actions with a place · green successful, red not`] : null, passes.length > 2 ? ['Passes and crosses', pitchMapSVG(flip(passes.filter(e => e.x2 != null)), 'events'), 'start → end'] : null, mine.length > 20 ? ['Where he was', pitchMapSVG(flip(mine), 'heat'), 'from the tracking'] : loc.length > 11 ? ['Most active zones', pitchMapSVG(flip(loc), 'heat'), 'from the tags'] : null].filter(Boolean).slice(0, 3);
  const best = evs.filter(e => e.success === 1 && ['goal', 'shot', 'keypass', 'lbpass', 'dribble', 'tackle', 'cross'].includes(e.codeId)).slice(0, 5), work = evs.filter(e => e.success === 0).slice(0, 5), li = e => `<li><b>${esc(matchClock(e.t) || fmtTime(e.t))}</b> ${esc(e.code)}${e.outcome ? ' – ' + esc(e.outcome) : ''}${e.note ? ` <small>${esc(e.note)}</small>` : ''}</li>`;
  return `<section class="page ${last ? 'last' : ''}"><header style="background:linear-gradient(100deg,${esc(shade(col, -0.5))},${esc(col)});color:${ink}"><div class="no">${esc(p.num !== '' && p.num != null ? p.num : '–')}</div><div class="who"><h1>${esc(p.name || p.pos || 'Player')}</h1><p>${esc([p.name ? p.pos : '', swTeamName(team)].filter(Boolean).join(' · '))}</p></div><div class="mt"><b>${esc(config.general.homeName)} ${goalTags('Home').length}–${goalTags('Away').length} ${esc(match.info.opponent || config.general.awayName)}</b><br>${esc([match.info.competition, match.info.date].filter(Boolean).join(' · '))}</div></header>
    <div class="tiles">${T.slice(0, 8).join('')}</div>
    <div class="maps m${maps.length}">${maps.map(m => `<div><h3>${esc(m[0])} <small>attacking →</small></h3>${m[1]}<small>${esc(m[2])}</small></div>`).join('')}</div>
    <div class="two"><div><h3>Actions</h3><table><tr><th></th><th>Match</th><th>1st half</th><th>2nd half</th>${mins ? '<th>Per 90</th>' : ''}<th>Share of the team</th></tr>${rows}</table></div>
      <div>${best.length ? `<h3>Good moments</h3><ul>${best.map(li).join('')}</ul>` : ''}${work.length ? `<h3>To look at again</h3><ul>${work.map(li).join('')}</ul>` : ''}${notes.length ? `<h3>Notes</h3><ul>${notes.slice(0, 6).map(e => `<li><b>${esc(matchClock(e.t) || fmtTime(e.t))}</b> ${esc(e.note)}</li>`).join('')}</ul>` : ''}</div></div>
    ${codes.length ? `<h3>Through the match</h3>${playerTimeline(evs, codes.slice(0, 9))}` : ''}
    <footer>${esc(APP_NAME || 'TACTIQ ANALYST')} ${APP_VERSION} · ${new Date().toLocaleDateString('en-GB')}${shots.length ? ' · xG: an estimate from distance and angle' : ''}</footer></section>`;
}
function playerReportHTML(ids) {
  const P = ids.map(id => config.players.find(p => p.id === id)).filter(Boolean);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Player report</title><style>
  @page{size:A4;margin:10mm}*{box-sizing:border-box}body{font-family:"Segoe UI",Arial,sans-serif;color:#1b2430;margin:0;font-size:11px;-webkit-print-color-adjust:exact}
  .page{page-break-after:always;position:relative}.page.last{page-break-after:auto}
  header{border-radius:10px;padding:14px 18px;display:flex;align-items:center;gap:16px}.no{font-size:46px;font-weight:800;line-height:1;min-width:58px;text-align:center}.who{flex:1}.who h1{margin:0;font-size:25px;line-height:1.1}.who p{margin:3px 0 0;opacity:.85;font-size:13px}.mt{text-align:right;font-size:11px;opacity:.95;line-height:1.5}.mt b{font-size:13px}
  .tiles{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}.tile{flex:1;min-width:76px;background:#f3f6f9;border-radius:8px;padding:8px 10px}.tile b{display:block;font-size:20px;line-height:1.1}.tile span{display:block;color:#3c4a5a;font-size:10.5px}.tile i{display:block;color:#6b7c8f;font-size:10px;font-style:normal}
  h3{font-size:12px;margin:10px 0 5px}h3 small{font-weight:400}small{color:#6b7c8f}.maps{display:grid;gap:10px}.m3{grid-template-columns:1fr 1fr 1fr}.m2{grid-template-columns:1fr 1fr}.m1{grid-template-columns:1fr 1fr}
  svg{width:100%;display:block;border-radius:5px}.pitchsvg .grass{fill:#2a7d45}.pitchsvg .ln{fill:none;stroke:rgba(255,255,255,.85);stroke-width:.35}
  .two{display:grid;grid-template-columns:1.55fr 1fr;gap:16px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e3e9ef;padding:3.5px 5px;text-align:center}th{color:#6b7c8f;font-weight:600;font-size:10px}td:first-child{text-align:left}td:last-child{display:flex;gap:6px;align-items:center;justify-content:flex-end}
  .sh{flex:1;height:6px;background:#e8edf2;border-radius:3px;overflow:hidden;min-width:40px}.sh i{display:block;height:6px}ul{margin:0;padding-left:14px}li{margin:2.5px 0}
  footer{color:#8a99aa;font-size:9.5px;text-align:center;margin-top:8px}</style></head><body>${P.map((p, i) => playerPage(p, i === P.length - 1)).join('')}</body></html>`;
}
$('#btnPlayerReport').onclick = async () => {
  const P = reportPlayers(); if (!P.length) { toast('No tags with a player yet', 'bad'); return; } let ids = null; const cnt = p => events.filter(e => e.playerId === p.id).length;
  await Dlg.open('👤 Player report', `<p class="muted small">One page per player: his numbers, where he acted, his passes, his halves, his share of the team, good moments and moments to look at again, your notes.</p><div class="toolbar"><button class="small" id="prAll">All</button><button class="small" id="prNone">None</button></div><div class="prlist">${P.map(p => `<label class="blk"><input type="checkbox" data-pr="${esc(p.id)}" ${(p.team || 'Home') === 'Home' ? 'checked' : ''}> <span class="swatch" style="background:${esc(teamColor(p.team || 'Home'))}"></span> ${esc(playerLabel(p))} ${esc(p.name || '')} <span class="muted small">${cnt(p)} tags</span></label>`).join('')}</div>`,
    [{ label: 'Cancel' }, { label: '⬇ PDF', primary: true, value: 'ok', onClick: () => { ids = [...document.querySelectorAll('#dlgBody [data-pr]:checked')].map(x => x.dataset.pr); if (!ids.length) { toast('Choose at least one player', 'bad'); return false; } } }],
    { onOpen: b => { const all = v => b.querySelectorAll('[data-pr]').forEach(x => { x.checked = v; }); b.querySelector('#prAll').onclick = () => all(true); b.querySelector('#prNone').onclick = () => all(false); } });
  if (!ids) return; const one = ids.length === 1 ? VOC.playersById[ids[0]] : null, name = [config.general.homeName, 'vs', match.info.opponent || config.general.awayName, match.info.date].filter(Boolean).join(' ') + (one ? ' - ' + (one.name || playerLabel(one)) : ' - players') + '.pdf';
  const p = await api.exportPdf({ html: playerReportHTML(ids), defaultName: inProj('reports', name.replace(/#/g, '')) }); if (p) toast('Player report saved', 'ok');
};
