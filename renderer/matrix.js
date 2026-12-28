/* TACTIQ ANALYST – ▦ Matrix and 🔎 Sequences (5.0).
   Matrix: any two things of a tag against each other – players, codes, outcomes, your label groups, halves, five-minute
   blocks, thirds, lanes … Every number is a button: a click lists its clips and plays them, Ctrl+click adds more cells.
   Sequences: one tag followed by another within so many seconds – ball won → shot within 15 s – with how often it
   happened (or did not), and each time is a clip. Both hand their clips to the Playlist (▶, export, title cards). */
'use strict';
const MX = { view: 'matrix', rows: 'player', cols: 'code', val: 'count', team: '', code: '', per: '', from: '', to: '', sel: new Set(), list: [], title: '', tab: null, not: false,
  steps: [{ code: '', out: '', team: '' }, { code: '', out: '', rel: 'same', sec: 15 }] };

/* ---------------------------------------------------------------- what a tag can be sorted by */
// the minute on the match clock (stoppage time counts to the last minute of its half); null without a kick-off
function mxMinute(t) { const p = periodOf(t); if (!p) return null; const el = (t - match.kickoffs[p]) / 60; return PERIOD_BASE[p] + clamp(el, 0, PERIOD_LEN[p] - 0.001); }
// where it was, seen by the team of the tag attacking to the right (locations are stored in the home team's direction)
function mxPlace(e) { if (e.x == null) return null; const a = teamOf(e) === 'Away'; return { x: a ? 100 - e.x : e.x, y: a ? 100 - e.y : e.y }; }
function mxBlock(n) { return e => { const m = mxMinute(e.t), v = m == null ? e.t / 60 : m, i = Math.floor(v / n + 1e-6); return { k: 'b' + i, n: `${i * n}–${i * n + n}`, o: i }; }; }
const mxWho = e => e.name ? (e.num !== '' && e.num != null ? '#' + e.num + ' ' : '') + e.name : playerLabel(e);
function mxDims() {
  const ord = id => { const i = config.codes.findIndex(c => c.id === id); return i < 0 ? 999 : i; }, no = n => ({ k: '-', n, o: 1e6 });
  const D = {
    player: ['Player', e => e.playerId ? { k: e.playerId, n: mxWho(e), o: (teamOf(e) === 'Away' ? 1000 : 0) + (Number(e.num) || 900), team: teamOf(e) } : { k: '-' + teamOf(e), n: teamName(teamOf(e)) + ' – no player', o: (teamOf(e) === 'Away' ? 1999 : 999), team: teamOf(e) }],
    code: ['Code', e => ({ k: e.codeId, n: e.code, o: ord(e.codeId) })],
    outcome: ['Outcome', e => e.outcomeId || e.outcome ? { k: e.outcomeId || e.outcome, n: e.outcome, o: config.outcomes.findIndex(o => o.id === e.outcomeId) } : no('no outcome')],
    success: ['Success', e => e.success === 1 ? { k: 's', n: '✓ successful', o: 0 } : e.success === 0 ? { k: 'f', n: '✗ unsuccessful', o: 1 } : no('not rated')],
    team: ['Team', e => ({ k: teamOf(e), n: teamName(teamOf(e)), o: TEAMS.indexOf(teamOf(e)) })],
    period: ['Half', e => { const p = evPeriod(e); return p ? { k: p, n: PERIOD_NAME[p], o: PERIODS.indexOf(p) } : no('no half'); }],
    min5: ['5 minutes', mxBlock(5)], min15: ['15 minutes', mxBlock(15)],
    third: ['Third of the pitch', e => { const q = mxPlace(e); if (!q) return no('no location'); const i = clamp(Math.floor(q.x / 33.334), 0, 2); return { k: 't' + i, n: ['Defensive third', 'Middle third', 'Final third'][i], o: i }; }],
    lane: ['Lane', e => { const q = mxPlace(e); if (!q) return no('no location'); const i = clamp(Math.floor(q.y / 20), 0, 4); return { k: 'l' + i, n: ['Left wing', 'Left half-space', 'Centre', 'Right half-space', 'Right wing'][i], o: i }; }]
  };
  config.labelGroups.forEach(g => { D['lab:' + g.name] = [g.name, e => { const v = (e.labels || {})[g.name]; return v ? { k: v, n: v, o: g.labels.findIndex(l => l.name === v) } : no('no ' + g.name.toLowerCase()); }]; });
  return D;
}
function mxFiltered() {
  const a = MX.from === '' ? -1 : Number(MX.from), b = MX.to === '' ? 1e9 : Number(MX.to);
  return sortedEvents().filter(e => (!MX.team || teamOf(e) === MX.team) && (!MX.code || e.codeId === MX.code) && (!MX.per || evPeriod(e) === MX.per) && ((a < 0 && b > 1e8) || (m => m >= a && m < b)(mxMinute(e.t) == null ? e.t / 60 : mxMinute(e.t))));
}
// the table: heads of the rows and columns in order, and the tags of every cell
function mxTable(list, rk, ck) {
  const D = mxDims(), fr = (D[rk] || D.player)[1], fc = (D[ck] || D.code)[1], R = new Map(), C = new Map(), cells = new Map();
  list.forEach(e => { const r = fr(e), c = fc(e); if (!R.has(r.k)) R.set(r.k, Object.assign({ list: [] }, r)); if (!C.has(c.k)) C.set(c.k, Object.assign({ list: [] }, c)); R.get(r.k).list.push(e); C.get(c.k).list.push(e); const k = r.k + '\u0001' + c.k; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); });
  const by = (a, b) => a.o - b.o || String(a.n).localeCompare(String(b.n)); return { rows: [...R.values()].sort(by), cols: [...C.values()].sort(by), cell: (r, c) => cells.get(r.k + '\u0001' + c.k) || [] };
}
const MX_VALS = { count: 'Number', pct: 'Success %', time: 'Time', p90: 'Per 90 min', share: '% of the row' };
function mxValue(l, how, row, mins) {
  if (!l.length) return null;
  if (how === 'pct') return pctOf(l); if (how === 'time') return l.reduce((s, e) => s + e.end - e.start, 0); if (how === 'share') return row ? l.length / row.length * 100 : 100;
  if (how === 'p90') { const m = row && row[0] && row[0].playerId ? mins[row[0].playerId] : null; return m ? l.length / m * 90 : l.length; } return l.length;
}
const mxShow = (v, how) => v == null ? '·' : how === 'pct' || how === 'share' ? Math.round(v) + '%' : how === 'time' ? fmtTime(v) : how === 'p90' ? String(Math.round(v * 10) / 10) : String(v);

/* ---------------------------------------------------------------- sequences */
const mxAt = e => e.type === 'duration' ? e.start : e.t;
function mxStep(e, s) { return (!s.code || e.codeId === s.code) && (!s.out || (s.out === '+' ? e.success === 1 : s.out === '-' ? e.success === 0 : e.outcomeId === s.out)); }
// every tag of the first step, with the tags that followed it (null: they did not)
function mxSequences(steps, evs = sortedEvents()) {
  const [a, ...rest] = steps, out = [];
  evs.forEach(e => {
    if (!mxStep(e, a) || (a.team && teamOf(e) !== a.team)) return;
    const chain = [e]; let ok = true;
    for (const s of rest) {
      const p = chain[chain.length - 1], t0 = mxAt(p), lim = (p.type === 'duration' ? p.end : p.t) + Number(s.sec || 15);
      const n = evs.find(x => x !== p && !chain.includes(x) && mxAt(x) >= t0 - 1e-6 && (mxAt(x) > t0 + 1e-6 || x.id > p.id) && mxAt(x) <= lim && mxStep(x, s) && (s.rel === 'any' || (s.rel === 'other' ? teamOf(x) !== teamOf(e) : teamOf(x) === teamOf(e))));
      if (!n) { ok = false; break; } chain.push(n);
    }
    out.push({ e, chain: ok ? chain : null });
  });
  return out;
}
function mxSeqItems(res, steps, not) {
  return res.filter(r => not ? !r.chain : r.chain).map(r => { const L = r.chain || [r.e], l = L[L.length - 1], p = r.e.playerId ? VOC.playersById[r.e.playerId] : null; return { id: 's_' + L.map(x => x.id).join('_'), codeId: r.e.codeId, code: L.map(x => x.code).join(' → ') + (not ? ' (no ' + (codeById(steps[steps.length - 1].code) || { name: 'follow-up' }).name + ')' : ''), type: 'seq', t: r.e.t, start: r.e.start, end: Math.max(r.e.end, l.end), team: teamOf(r.e), playerId: r.e.playerId, num: p ? p.num : r.e.num, name: r.e.name, pos: r.e.pos, outcome: l !== r.e ? l.outcome || '' : '', outcomeId: '', success: l.success, labels: {}, note: '', drawings: [] }; });
}
const codeById = id => VOC.codesById[id];
function mxPresets() {
  const has = id => config.codes.some(c => c.id === id), P = [];
  if (has('recovery') && has('shot')) P.push(['Ball won → shot in 15 s', [{ code: 'recovery' }, { code: 'shot', rel: 'same', sec: 15 }]]);
  if (has('intercept') && has('shot')) P.push(['Interception → shot in 15 s', [{ code: 'intercept' }, { code: 'shot', rel: 'same', sec: 15 }]]);
  if (has('turnover') && has('shot')) P.push(['Ball lost → their shot in 15 s', [{ code: 'turnover' }, { code: 'shot', rel: 'other', sec: 15 }]]);
  if (has('turnover') && has('recovery')) P.push(['Ball lost → won back in 5 s', [{ code: 'turnover' }, { code: 'recovery', rel: 'same', sec: 5 }]]);
  if (has('corner') && has('shot')) P.push(['Corner → shot in 10 s', [{ code: 'corner' }, { code: 'shot', rel: 'same', sec: 10 }]]);
  if (has('cross') && has('shot')) P.push(['Cross → shot in 6 s', [{ code: 'cross' }, { code: 'shot', rel: 'same', sec: 6 }]]);
  if (has('f3entry') && has('shot')) P.push(['Final third entry → shot in 20 s', [{ code: 'f3entry' }, { code: 'shot', rel: 'same', sec: 20 }]]);
  return P;
}

/* ---------------------------------------------------------------- the tab */
function mxRender() {
  const el = $('#tab-matrix'); if (!el) return; const scr = el.querySelector('.mxwrap'), keep = scr ? [scr.scrollLeft, scr.scrollTop] : null;
  if (!events.length && MX.view !== 'mom') { el.innerHTML = '<p class="muted">Tag the match first – then this table shows any two things against each other, and every number plays its clips.</p><p><button class="small" data-mxv="mom">🪄 Moments</button> <span class="muted small">works without tags: found from the tracking</span></p>'; return; }
  const opt = (v, n, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(n)}</option>`, used = config.codes.filter(c => events.some(e => e.codeId === c.id));
  const head = `<div class="mxsw"><button class="small ${MX.view === 'matrix' ? 'on' : ''}" data-mxv="matrix">▦ Matrix</button><button class="small ${MX.view === 'seq' ? 'on' : ''}" data-mxv="seq">🔎 Sequences</button><button class="small ${MX.view === 'mom' ? 'on' : ''}" data-mxv="mom" title="The app finds moments by itself, from where the players stand">🪄 Moments</button><span class="grow"></span><button class="small" id="mxWide" title="Wider / narrower side panel">⇔</button></div>`;
  el.innerHTML = head + (MX.view === 'mom' ? mmHTML() : MX.view === 'seq' ? mxSeqHTML(opt, used) : mxMatrixHTML(opt, used)) + mxListHTML();
  const s2 = el.querySelector('.mxwrap'); if (s2 && keep) { s2.scrollLeft = keep[0]; s2.scrollTop = keep[1]; }
}
function mxMatrixHTML(opt, used) {
  const D = mxDims(), dims = cur => Object.entries(D).map(([k, d]) => opt(k, d[0], cur)).join(''), list = mxFiltered(), T = mxTable(list, MX.rows, MX.cols), how = MX.val, mins = how === 'p90' ? minutesPlayed() || {} : {};
  MX.T = T; let max = 0; T.rows.forEach(r => T.cols.forEach(c => { const v = mxValue(T.cell(r, c), how, r.list, mins); if (v != null && v > max) max = v; }));
  const td = (l, row, k, cls = '') => { const v = mxValue(l, how, row, mins), a = v == null || !max ? 0 : 0.08 + 0.62 * Math.sqrt(v / max); return `<td class="${l.length ? 'mxc' : 'mx0'} ${MX.sel.has(k) ? 'sel' : ''} ${cls}" ${l.length ? `data-mxc="${esc(k)}"` : ''} style="${!cls && a ? `background:rgba(62,166,255,${a.toFixed(3)})` : ''}">${mxShow(v, how)}</td>`; };
  const rowHead = r => `<th class="mxr ${MX.sel.has(r.k + '\u0001*') ? 'sel' : ''}" data-mxc="${esc(r.k + '\u0001*')}" title="All clips of this row">${r.team ? `<span class="swatch" style="background:${esc(teamColor(r.team))}"></span> ` : ''}${esc(r.n)}</th>`;
  return `<div class="toolbar small mxbar"><label>Rows <select data-mx="rows">${dims(MX.rows)}</select></label><button class="small" id="mxSwap" title="Swap rows and columns">⇄</button><label>Columns <select data-mx="cols">${dims(MX.cols)}</select></label><label>Show <select data-mx="val">${Object.entries(MX_VALS).map(([k, n]) => opt(k, n, how)).join('')}</select></label></div>
    <div class="toolbar small mxbar"><select data-mx="team" title="Team">${opt('', 'Both teams', MX.team)}${TEAMS.map(t => opt(t, teamName(t), MX.team)).join('')}</select><select data-mx="code" title="Only this code">${opt('', 'All codes', MX.code)}${used.map(c => opt(c.id, c.name, MX.code)).join('')}</select><select data-mx="per" title="Half">${opt('', 'Whole match', MX.per)}${PERIODS.filter(p => match.kickoffs[p] != null).map(p => opt(p, PERIOD_NAME[p], MX.per)).join('')}</select>
      <label title="Match minutes, e.g. 15 to 30">min <input type="number" data-mx="from" value="${esc(MX.from)}" min="0" max="130" placeholder="0" style="width:52px">–<input type="number" data-mx="to" value="${esc(MX.to)}" min="0" max="130" placeholder="90" style="width:52px"></label><span class="grow"></span><button class="small" id="mxXls" title="This table as an Excel file">⬇ Excel</button></div>
    <div class="mxwrap"><table class="mx"><thead><tr><th class="mxr mxcorner">${esc((D[MX.rows] || D.player)[0])} <span class="muted">× ${esc((D[MX.cols] || D.code)[0])}</span></th>${T.cols.map(c => `<th class="${MX.sel.has('*\u0001' + c.k) ? 'sel' : ''}" data-mxc="${esc('*\u0001' + c.k)}" title="All clips of this column"><span>${esc(c.n)}</span></th>`).join('')}<th class="mxt">All</th></tr></thead>
      <tbody>${T.rows.map(r => `<tr>${rowHead(r)}${T.cols.map(c => td(T.cell(r, c), r.list, r.k + '\u0001' + c.k)).join('')}${td(r.list, r.list, r.k + '\u0001*', 'mxt')}</tr>`).join('') || '<tr><td class="muted">No tags with these filters.</td></tr>'}
      ${T.rows.length ? `<tr class="mxsum"><th class="mxr">All</th>${T.cols.map(c => td(c.list, list, '*\u0001' + c.k, 'mxt')).join('')}${td(list, list, '*\u0001*', 'mxt')}</tr>` : ''}</tbody></table></div>`;
}
function mxSeqHTML(opt, used) {
  const outs = cur => opt('', 'any outcome', cur) + opt('+', '✓ successful', cur) + opt('-', '✗ unsuccessful', cur) + config.outcomes.map(o => opt(o.id, o.name, cur)).join(''), codes = cur => opt('', '— choose a code —', cur) + used.map(c => opt(c.id, c.name, cur)).join('');
  const ready = MX.steps.every(s => s.code), res = ready ? mxSequences(MX.steps) : [], n = res.length, y = res.filter(r => r.chain).length; MX.res = res;
  const by = new Map(); if (ready) res.forEach(r => { const k = r.e.playerId || '-' + teamOf(r.e); if (!by.has(k)) by.set(k, { e: r.e, n: 0, y: 0, ids: [] }); const b = by.get(k); b.n++; if (r.chain) b.y++; });
  const P = mxPresets();
  return `${P.length ? `<div class="mxpre">${P.map((p, i) => `<span class="chip" data-mxp="${i}">${esc(p[0])}</span>`).join('')}</div>` : ''}
    <div class="mxsteps">${MX.steps.map((s, i) => `<div class="mxstep"><b>${i ? 'then' : 'First'}</b><select data-st="${i}" data-k="code">${codes(s.code)}</select><select data-st="${i}" data-k="out">${outs(s.out)}</select>${i ? `<select data-st="${i}" data-k="rel">${opt('same', 'same team', s.rel)}${opt('other', 'other team', s.rel)}${opt('any', 'either team', s.rel)}</select><label class="small">within <input type="number" data-st="${i}" data-k="sec" value="${esc(s.sec)}" min="1" max="600" style="width:56px"> s</label>${MX.steps.length > 2 ? `<button class="small danger" data-stdel="${i}" title="Take this step away">✕</button>` : ''}` : `<select data-st="0" data-k="team">${opt('', 'both teams', s.team)}${TEAMS.map(t => opt(t, teamName(t), s.team)).join('')}</select>`}</div>`).join('')}
      ${MX.steps.length < 5 ? '<button class="small" id="mxAdd">+ then …</button>' : ''}</div>
    ${!ready ? '<p class="muted small">Choose a code for every step, or take one of the examples above.</p>' : `<div class="mxres"><div class="mxbig"><b>${y}</b> of ${n}<span>${n ? Math.round(y / n * 100) : 0}%</span></div><div class="mxbar2"><i style="width:${n ? y / n * 100 : 0}%"></i></div>
      <div class="toolbar small"><label><input type="radio" name="mxnot" value="0" ${MX.not ? '' : 'checked'}> the ${y} times it happened</label><label><input type="radio" name="mxnot" value="1" ${MX.not ? 'checked' : ''}> the ${n - y} times it did not</label></div></div>
      ${by.size > 1 ? `<table class="sum mxby"><thead><tr><th>${esc((codeById(MX.steps[0].code) || {}).name || '')} by</th><th>Times</th><th>Followed</th><th></th></tr></thead><tbody>${[...by.values()].sort((a, b) => b.y - a.y || b.n - a.n).slice(0, 14).map(b => `<tr><td>${b.e.playerId ? esc(mxWho(b.e)) : `<span class="muted">${esc(teamName(teamOf(b.e)))} – no player</span>`}</td><td>${b.n}</td><td>${b.y}</td><td>${Math.round(b.y / b.n * 100)}%</td></tr>`).join('')}</tbody></table>` : ''}`}`;
}
// the clips of the cells chosen (or of the sequence)
function mxListHTML() {
  if (MX.view === 'seq') { MX.list = MX.res && MX.steps.every(s => s.code) ? mxSeqItems(MX.res, MX.steps, MX.not) : []; MX.title = MX.steps.map(s => (codeById(s.code) || {}).name || '?').join(' → ') + (MX.not ? ' – not followed' : ''); }
  else if (MX.view !== 'mom') {   // the 🪄 moments bring their own list (moments.js)
    const T = MX.T, seen = new Map(), names = []; MX.sel.forEach(k => { const [r, c] = k.split('\u0001'), rr = T.rows.find(x => x.k === r), cc = T.cols.find(x => x.k === c); if ((r !== '*' && !rr) || (c !== '*' && !cc)) { MX.sel.delete(k); return; } (r === '*' && c === '*' ? T.rows.flatMap(x => x.list) : r === '*' ? cc.list : c === '*' ? rr.list : T.cell(rr, cc)).forEach(e => seen.set(e.id, e)); names.push([rr && rr.n, cc && cc.n].filter(Boolean).join(' · ') || 'All'); });
    MX.list = [...seen.values()].sort((a, b) => a.start - b.start); MX.title = names.slice(0, 3).join(', ') + (names.length > 3 ? ' …' : '');
  }
  const L = MX.list; if (!L.length) return MX.view !== 'matrix' ? '' : '<p class="muted small">Click a number: its clips are listed here and you can play them. Ctrl+click adds more cells; the names of rows and columns work too.</p>';
  return `<div class="mxlist"><div class="toolbar"><b>${esc(MX.title)}</b> <span class="muted small">${L.length} clip${L.length > 1 ? 's' : ''} · ${fmtTime(L.reduce((s, e) => s + e.end - e.start, 0))}</span></div>
    <div class="toolbar"><button class="primary" id="mxPlay">▶ Play</button><button id="mxPick" title="Put these clips in the Playlist tab – to sort out, to export as a video">➜ Playlist</button><button id="mxSave" title="Keep them as saved clips of the project">✂ Save as clips</button></div>
    <div class="mxclips">${L.slice(0, 300).map((e, i) => `<div class="mxclip" data-mxg="${i}"><span class="tlink">${esc(matchClock(e.t) || fmtTime(e.start))}</span><span class="dot" style="background:${esc(MX.view === 'mom' ? teamColor(e.team) : (VOC.codesById[e.codeId] || {}).color || '#8b97a5')}"></span><span class="t">${MX.view === 'mom' ? `${esc(e.code)} <span class="muted small">${esc(e.note)}</span>` : esc(clipName(e)) + (e.note ? ' 📝' : '')}</span><span class="muted small">${fmtDur(e.end - e.start)}</span></div>`).join('')}${L.length > 300 ? `<p class="muted small">… and ${L.length - 300} more</p>` : ''}</div></div>`;
}
// clips handed to the playlist: they stay there until others are chosen
function mxPick() { PL.pick = MX.list.map(e => e.type === 'seq' ? e : e.id); PL.pickName = MX.title; PL.excluded.clear(); const r = document.querySelector('input[name=plSrc][value=pick]'); if (r) r.checked = true; mxPickCount(); $('[data-tab=playlist]').click(); renderPlaylist(); }
function mxPickCount() { const w = $('#plPickWrap'); if (!w) return; const n = (PL.pick || []).length; w.classList.toggle('hidden', !n); $('#pickCount').textContent = n ? `(${n}) ${PL.pickName || ''}` : ''; if (!n && plSource() === 'pick') document.querySelector('input[name=plSrc][value=events]').checked = true; }
function pickItems() { const by = new Map(events.map(e => [e.id, e])); return (PL.pick || []).map(x => typeof x === 'object' ? x : by.get(x)).filter(Boolean); }

$('#tab-matrix').addEventListener('change', e => {
  const k = e.target.dataset.mx; if (k) { MX[k] = e.target.value; if (k !== 'val') MX.sel.clear(); mxRender(); return; }
  if (e.target.dataset.st != null) { const s = MX.steps[Number(e.target.dataset.st)], q = e.target.dataset.k; s[q] = q === 'sec' ? clamp(Number(e.target.value) || 15, 1, 600) : e.target.value; mxRender(); return; }
  if (e.target.name === 'mxnot') { MX.not = e.target.value === '1'; mxRender(); }
});
$('#tab-matrix').addEventListener('click', async e => {
  const q = s => e.target.closest(s); let x;
  if ((x = q('[data-mxv]'))) { MX.view = x.dataset.mxv; mxRender(); return; }
  if (q('#mxWide')) { const m = document.querySelector('main'), w = parseInt(m.style.getPropertyValue('--sideW'), 10) || 560, big = Math.round(window.innerWidth * 0.58); m.style.setProperty('--sideW', (w < big - 40 ? big : 560) + 'px'); window.dispatchEvent(new Event('resize')); return; }
  if (q('#mxSwap')) { [MX.rows, MX.cols] = [MX.cols, MX.rows]; MX.sel.clear(); mxRender(); return; }
  if ((x = q('[data-mxc]'))) { const k = x.dataset.mxc, had = MX.sel.has(k); if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { const only = had && MX.sel.size === 1; MX.sel.clear(); if (!only) MX.sel.add(k); } else if (had) MX.sel.delete(k); else MX.sel.add(k); mxRender(); return; }
  if ((x = q('[data-mxp]'))) { const s = mxPresets()[Number(x.dataset.mxp)][1]; MX.steps = s.map((o, i) => i ? Object.assign({ code: '', out: '', rel: 'same', sec: 15 }, o) : Object.assign({ code: '', out: '', team: '' }, o)); MX.not = false; mxRender(); return; }
  if (q('#mxAdd')) { MX.steps.push({ code: '', out: '', rel: 'same', sec: 15 }); mxRender(); return; }
  if ((x = q('[data-stdel]'))) { MX.steps.splice(Number(x.dataset.stdel), 1); mxRender(); return; }
  if (q('#mxPlay')) { startPlaylist(MX.list, 0); return; }
  if ((x = q('[data-mxg]'))) { startPlaylist(MX.list, Number(x.dataset.mxg)); return; }
  if (q('#mxPick')) { mxPick(); return; }
  if (q('#mxSave')) {
    checkpoint(); MX.list.forEach(c => clips.push({ id: uid(), name: clipName(c), start: c.start, end: c.end, team: c.team || 'Home', playerId: c.playerId || '', num: c.num, pname: c.name || '', pos: c.pos || '', eventId: c.type === 'seq' ? '' : c.id, desc: c.note || '' }));
    renderAll(); autosave(); toast(`✂ ${MX.list.length} clips saved – Playlist → Saved clips`, 'ok', 2600); return;
  }
  if (q('#mxXls')) {
    const T = MX.T, D = mxDims(), how = MX.val, mins = how === 'p90' ? minutesPlayed() || {} : {}, num = v => v == null ? '' : Math.round(v * 10) / 10, all = mxFiltered();
    const rows = [[`${D[MX.rows][0]} × ${D[MX.cols][0]} (${MX_VALS[how]})`, ...T.cols.map(c => c.n), 'All']].concat(T.rows.map(r => [r.n, ...T.cols.map(c => num(mxValue(T.cell(r, c), how, r.list, mins))), num(mxValue(r.list, how, r.list, mins))]), [['All', ...T.cols.map(c => num(mxValue(c.list, how, all, mins))), num(mxValue(all, how, all, mins))]]);
    const p = await api.saveFile({ defaultName: inProj('reports', matchBase() + ' matrix.xlsx'), filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }], data: buildXlsx([{ name: 'Matrix', rows, widths: [28].concat(T.cols.map(() => 13), [9]) }]), encoding: 'binary' }); if (p) toast('Saved Excel file', 'info');
  }
});
HOOKS.render.push(tab => { if (tab === 'matrix' || (!tab && !$('#tab-matrix').classList.contains('hidden'))) mxRender(); mxPickCount(); });
