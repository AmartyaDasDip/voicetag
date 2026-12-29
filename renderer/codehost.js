/* TACTIQ ANALYST – 4.3: the code windows in the main window. The windows (layouts) are kept in config.cw – with the
   codes, labels and players they point at, so they travel with the project and the settings. A button pressed here or
   in the window on the second monitor ends here: its links are worked out (⟷ exclusive and ⊣ deactivation stop the
   phases they point at, the button itself, then ⟶ activations), all at the same moment and as one undo step.
   The second window (codewin.html) gets the layout, the codes / labels and the state from here and sends presses,
   keys and edited layouts back (main.js passes the messages on). */
'use strict';
const CWH = { view: null, popped: false, sentWins: '', sentCat: '', sentState: '', reqs: 0 };
const CW_GROUP_COLS = ['#9b7bff', '#00bcd4', '#ffb020', '#e91e63', '#8bc34a', '#ff7043', '#26c6da', '#ab47bc'];
// the codes the football template adds when there are none like them
const CW_TPL_CODES = [
  { id: 'inposs', name: 'In Possession', type: 'duration', color: '#2f7bff', category: 'Possession', say: 'in possession, our ball', lead: 1, lag: 0 },
  { id: 'outposs', name: 'Out of Possession', type: 'duration', color: '#ff4d5a', category: 'Possession', say: 'out of possession, their ball', lead: 1, lag: 0 },
  { id: 'atttrans', name: 'Attacking Transition', type: 'duration', color: '#00d68f', category: 'Transitions', say: 'attacking transition', lead: 2, lag: 0 },
  { id: 'deftrans', name: 'Defensive Transition', type: 'duration', color: '#ff7a45', category: 'Transitions', say: 'defensive transition', lead: 2, lag: 0 },
  { id: 'throwin', name: 'Throw-in', type: 'instant', color: '#9ccc65', category: 'Set pieces', say: 'throw in', lead: 3, lag: 6 },
  { id: 'goalkick', name: 'Goal Kick', type: 'instant', color: '#c0ca33', category: 'Set pieces', say: 'goal kick', lead: 3, lag: 8 },
  { id: 'penalty', name: 'Penalty', type: 'instant', color: '#fdd835', category: 'Set pieces', say: 'penalty, penalty kick', lead: 5, lag: 8 }
];

/* ---------------------------------------------------------------- the windows in the settings */
function cwStore() {
  if (!config.cw || !Array.isArray(config.cw.windows)) {
    const w = cwTemplate(config, 'Match');
    config.cw = { windows: [w], active: w.id };
    cwConfigChanged(true);
  }
  if (config.cw.active !== 'classic' && !config.cw.windows.some(w => w.id === config.cw.active)) config.cw.active = config.cw.windows[0] ? config.cw.windows[0].id : 'classic';
  return config.cw;
}
function cwActive() { const s = cwStore(); return s.active === 'classic' ? null : s.windows.find(w => w.id === s.active) || null; }
// the window the second monitor shows (the classic lists cannot be shown there: then the first window)
function cwShown() { const s = cwStore(); return cwActive() || s.windows[0] || null; }
function cwConfigChanged(codes) {
  saveConfig();
  if (codes) { VOC = buildVocab(config); if (typeof Voice !== 'undefined' && Voice.refreshVocabulary) setTimeout(() => { try { Voice.refreshVocabulary(); } catch (e) { /* later */ } }, 0); }
  if (typeof markDirty === 'function') markDirty();
  if (typeof autosave === 'function') autosave();
}
const cwHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

/* ---------------------------------------------------------------- what the buttons can be */
function cwCatalog() {
  const codes = {}, labels = {}, lists = { codes: [], labels: [], groups: config.labelGroups.map(g => g.name) };
  config.codes.forEach(c => {
    codes[c.id] = { id: c.id, name: c.name, color: c.color, type: c.type, hotkey: c.hotkey || '', category: c.category || '', lead: c.lead, lag: c.lag };
    const k = c.category || (c.type === 'duration' ? 'Phases' : 'Events'); let g = lists.codes.find(x => x.title === k);
    if (!g) lists.codes.push(g = { title: k, ids: [] }); g.ids.push(c.id);
  });
  const teams = { title: 'Team for new tags', refs: [] };
  TEAMS.forEach(t => { const r = 'team:' + t; labels[r] = { name: teamName(t), color: t === 'Neutral' ? '#9aa4b0' : teamColor(t), sub: 'team for new tags', hotkey: '' }; teams.refs.push(r); });
  lists.labels.push(teams);
  const outs = { title: 'Outcome', refs: [] };
  config.outcomes.forEach(o => { const r = 'outcome:' + o.id; labels[r] = { name: o.name, color: o.type === 'neg' ? '#ff5a5f' : o.type === 'pos' ? '#2ecc71' : '#8b97a5', hotkey: o.hotkey || '' }; outs.refs.push(r); });
  lists.labels.push(outs);
  config.labelGroups.forEach((g, i) => {
    const L = { title: g.name, refs: [] };
    g.labels.forEach(l => { const r = 'label:' + g.id + '|' + l.id; labels[r] = { name: l.name, color: g.color || CW_GROUP_COLS[i % CW_GROUP_COLS.length], hotkey: l.hotkey || '', group: g.name }; L.refs.push(r); });
    lists.labels.push(L);
  });
  ['Home', 'Away'].forEach(t => {
    const P = { title: 'Players – ' + teamName(t), refs: [] };
    config.players.filter(p => (p.team || 'Home') === t).forEach(p => { const r = 'player:' + p.id, num = p.num !== '' && p.num != null; labels[r] = { name: num ? '#' + p.num : (p.name || p.pos || 'Player'), sub: num ? (p.name || p.pos || '') : '', color: teamColor(t), hotkey: p.hotkey || '' }; P.refs.push(r); });
    if (P.refs.length) lists.labels.push(P);
  });
  const cat = { codes, labels, lists };
  cat.v = cwHash(JSON.stringify(cat));
  return cat;
}
// what is going on: running phases, the labels of the tag the labels go to, the team for new tags
function cwState() {
  const running = {}; Object.keys(open).forEach(id => { running[id] = open[id].t; });
  const on = {}, tg = currentTarget();
  const lab = (gname, lname) => { const g = config.labelGroups.find(x => x.name === gname), l = g && g.labels.find(x => x.name === lname); if (l) on['label:' + g.id + '|' + l.id] = 1; };
  if (tg && tg.kind === 'event') { const ev = tg.ref; if (ev.playerId) on['player:' + ev.playerId] = 1; if (ev.outcomeId) on['outcome:' + ev.outcomeId] = 1; Object.entries(ev.labels || {}).forEach(([g, l]) => lab(g, l)); }
  if (tg && tg.kind === 'open') { const o = tg.ref; if (o.player) on['player:' + o.player.id] = 1; if (o.outcome) on['outcome:' + o.outcome.id] = 1; (o.labels || []).forEach(l => { on['label:' + l.group.id + '|' + l.label.id] = 1; }); }
  on['team:' + curTeam] = 1;
  return { running, on, target: targetText(), team: curTeam, now: () => curT() };
}

/* ---------------------------------------------------------------- pressing a button: its links, itself, what it activates */
function cwPressItem(itemId, how = 'button') {
  const lay = CWH.popped ? cwShown() : cwActive(); if (!lay) return null;
  const it = lay.items.find(i => i.id === itemId); if (!it || (it.kind !== 'code' && it.kind !== 'label')) return null;
  const t = timeFromSnap(videoSnap(), config.general.hotkeyOffset), done = [];
  History.checkpoint(); History.hold = (History.hold || 0) + 1;
  CWH.mainTarget = null; CWH.fired = [];
  try { cwFire(lay, it, t, new Set(), done, true); } finally { History.hold--; }
  // labels go to the tag of the button pressed, not to a phase its links started
  if (CWH.mainTarget) target = CWH.mainTarget;
  renderAll(); autosave();
  if (it.kind === 'code') beep(true);
  if (done.length) toast(done.join('  ·  '), it.kind === 'code' && done[0].startsWith('✓') ? 'ok' : 'info', 1500);
  if (it.kind === 'code' && VOC.codesById[it.ref]) flashCode(it.ref);
  cwFlashFired(how === 'key' ? CWH.fired : CWH.fired.filter(id => id !== it.id));
  return done;
}
// the buttons a press (or its links) worked: a short flash on them, here or over there
function cwFlashFired(ids) {
  [...new Set(ids)].forEach(id => { if (CWH.popped) cwPost({ t: 'flash', id }); else if (CWH.view) CWH.view.flash(id); });
}
function cwFire(lay, it, t, via, done, direct) {
  if (!it || via.has(it.id)) return;
  via.add(it.id);
  if (it.kind === 'code') {
    const c = VOC.codesById[it.ref];
    if (!c) { if (direct) toast('This button’s code is missing – ✎ Edit the window and choose one', 'bad', 2600); return; }
    if (c.type === 'duration' && open[c.id]) {
      // pressed again: the phase stops (that switches nothing else); an activation leaves a running phase as it is
      if (!direct) return;
      const r = toggleDuration(c, t, { source: 'button' }, 'stop'); if (r && r.ev) done.push('⏹ ' + c.name + ' ' + fmtDur(r.ev.end - r.ev.start));
      return;
    }
    cwLinkedOff(lay, it, t, done);
    if (c.type === 'duration') { toggleDuration(c, t, { source: 'button' }, 'start'); done.push('⏺ ' + c.name); }
    else { const ev = makeInstance(c, t, t - (Number(c.lead) || 0), t + (Number(c.lag) || 0), { source: 'button' }); done.push('✓ ' + eventText(ev)); }
    if (direct) CWH.mainTarget = Object.assign({}, target);
    if (CWH.fired) CWH.fired.push(it.id);
  } else if (it.kind === 'label') {
    const i = it.ref.indexOf(':'), kind = it.ref.slice(0, i), id = it.ref.slice(i + 1);
    if (kind === 'team') {
      if (!TEAMS.includes(id)) return;
      curTeam = id; const tg = currentTarget(); if (tg && tg.kind === 'open' && !tg.ref.player) tg.ref.team = curTeam;
      done.push('New tags: ' + teamName(id));
    } else {
      const item = labelItemFromIds(kind, id);
      if (!item) { if (direct) toast('This label is missing – ✎ Edit the window and choose one', 'bad', 2600); return; }
      if (!currentTarget()) { if (direct) toast('Tag a code first – labels go to the latest tag', 'bad', 2000); return; }
      if (applyLabel(item, true)) done.push('+ ' + labelItemText(item));
    }
    if (CWH.fired) CWH.fired.push(it.id);
  }
  (lay.links || []).filter(l => l.type === 'activate' && l.a === it.id).forEach(l => cwFire(lay, lay.items.find(x => x.id === l.b), t, via, done, false));
}
// ⟷ exclusive and ⊣ deactivation: the phases they point at stop when this one starts / is tagged
function cwLinkedOff(lay, it, t, done) {
  (lay.links || []).forEach(l => {
    let other = null;
    if (l.type === 'exclusive' && (l.a === it.id || l.b === it.id)) other = l.a === it.id ? l.b : l.a;
    else if (l.type === 'deactivate' && l.a === it.id) other = l.b;
    const o = other && lay.items.find(x => x.id === other); if (!o || o.kind !== 'code' || o.ref === it.ref) return;
    const c = VOC.codesById[o.ref];
    if (c && c.type === 'duration' && open[c.id]) { const r = toggleDuration(c, t, { source: 'button' }, 'stop'); if (r && r.ev) done.push('⏹ ' + c.name); }
  });
}
// a hotkey of a code / label that has a button on the window shown: pressed as that button (with its links)
function cwHotkey(kind, id) {
  const lay = CWH.popped ? cwShown() : cwActive(); if (!lay) return false;
  const ref = kind === 'code' ? id : kind + ':' + id, it = lay.items.find(i => i.kind === (kind === 'code' ? 'code' : 'label') && i.ref === ref);
  if (!it) return false;
  cwPressItem(it.id, 'key');
  return true;
}
// a code tagged by voice or typed: the links of its button on the code window work as when the button is pressed
// (in the same undo step as the tag; labels still go to the code said)
function cwAfterCode(code, t, msgs) {
  const lay = CWH.popped ? cwShown() : cwActive(); if (!lay || !code) return;
  const it = lay.items.find(i => i.kind === 'code' && i.ref === code.id); if (!it) return;
  if (!(lay.links || []).some(l => l.a === it.id || (l.type === 'exclusive' && l.b === it.id))) return;
  const done = [], keep = Object.assign({}, target), via = new Set([it.id]);
  History.hold = (History.hold || 0) + 1; CWH.fired = [];
  try {
    cwLinkedOff(lay, it, t, done);
    (lay.links || []).filter(l => l.type === 'activate' && l.a === it.id).forEach(l => cwFire(lay, lay.items.find(x => x.id === l.b), t, via, done, false));
  } finally { History.hold--; }
  target = keep;
  cwFlashFired(CWH.fired);
  if (done.length) { renderAll(); autosave(); if (msgs) msgs.push(done.join(' · ')); }
}

/* ---------------------------------------------------------------- the football template + my codes */
function cwTemplate(cfg, name = 'Match') {
  // the codes of the template the settings do not have yet (by their name)
  const byName = n => cfg.codes.find(c => c.name.toLowerCase() === n.toLowerCase());
  CW_TPL_CODES.forEach(d => {
    if (cfg.codes.some(c => c.id === d.id) || byName(d.name)) return;
    cfg.codes.push(Object.assign({ hotkey: '', outcomes: [], def: '', endLoc: false }, d));
  });
  const code = (id, nm) => cfg.codes.find(c => c.id === id) || byName(nm);
  const poss = [code('inposs', 'In Possession'), code('outposs', 'Out of Possession')].filter(Boolean);
  const isSP = c => /set ?piece/i.test(c.category || '');
  const frames = [[], [], []];
  const F = (col, title, colour, items, per, h, fs) => { if (items.length) frames[col].push({ title, colour, items, per, h, fs }); };
  F(0, 'Possession', '#2f7bff', poss.map(c => ({ kind: 'code', ref: c.id })), 2, 84, 24);
  F(0, 'Phases', '#00bcd4', cfg.codes.filter(c => c.type === 'duration' && !poss.includes(c) && !isSP(c)).map(c => ({ kind: 'code', ref: c.id })), 2, 54, 18);
  F(0, 'Set pieces', '#cddc39', cfg.codes.filter(isSP).map(c => ({ kind: 'code', ref: c.id })), 3, 48, 16);
  const cats = [];
  cfg.codes.filter(c => c.type !== 'duration' && !isSP(c)).forEach(c => { const k = c.category || 'Events'; let g = cats.find(x => x.title === k); if (!g) cats.push(g = { title: k, colour: c.color, items: [] }); g.items.push({ kind: 'code', ref: c.id }); });
  cats.forEach(g => F(1, g.title, g.colour, g.items, 3, 50, 16));
  F(2, 'Outcome', '#2ecc71', cfg.outcomes.map(o => ({ kind: 'label', ref: 'outcome:' + o.id })), 4, 36, 14);
  cfg.labelGroups.forEach((g, i) => F(2, g.name, g.color || CW_GROUP_COLS[i % CW_GROUP_COLS.length], g.labels.map(l => ({ kind: 'label', ref: 'label:' + g.id + '|' + l.id })), Math.min(3, Math.max(1, g.labels.length)), 36, 14));
  const home = cfg.players.filter(p => (p.team || 'Home') === 'Home');
  F(2, 'Players – ' + (cfg.general.homeName || 'Home'), cfg.general.homeColor || '#3ea6ff', home.map(p => ({ kind: 'label', ref: 'player:' + p.id })), 4, 40, 15);
  // three columns, frames one under the other
  const W = 1280, M = 16, cw = Math.floor((W - 4 * M) / 3), items = [], top = 64;
  const ys = [top, top, top];
  frames.forEach((list, ci) => list.forEach(f => {
    const x = M + ci * (cw + M), y = ys[ci], inner = cw - 20, iw = Math.floor((inner - (f.per - 1) * 8) / f.per), rows = Math.ceil(f.items.length / f.per), fh = 32 + rows * (f.h + 8) - 8 + 10;
    items.push({ id: cwUid(), kind: 'frame', text: f.title, x, y, w: cw, h: fh, col: f.colour, a: 0.07 });
    f.items.forEach((b, k) => items.push(Object.assign({ id: cwUid(), x: x + 10 + (k % f.per) * (iw + 8), y: y + 32 + Math.floor(k / f.per) * (f.h + 8), w: iw, h: f.h, fs: f.fs, shape: b.kind === 'label' ? 'pill' : 'round' }, b)));
    ys[ci] = y + fh + 12;
  }));
  const H = Math.max(800, Math.max(...ys) + 4);
  items.push({ id: cwUid(), kind: 'text', text: String(name).toUpperCase() + '  ·  CODE WINDOW', x: M, y: 16, w: 560, h: 34, fs: 24, tcol: '#e6ebf1', align: 'left' });
  ['Home', 'Away'].forEach((tm, i) => items.push({ id: cwUid(), kind: 'label', ref: 'team:' + tm, x: W - M - (2 - i) * 168 + 8, y: 14, w: 160, h: 38, fs: 16, shape: 'pill' }));
  // links that make sense in football (only between buttons that are there)
  const btn = id => { const c = code(id, ''); return c && items.find(i => i.kind === 'code' && i.ref === c.id); };
  const links = [], L = (type, a, b) => { const A = btn(a), B = btn(b); if (A && B) links.push({ id: cwUid(), type, a: A.id, b: B.id }); };
  L('exclusive', 'inposs', 'outposs');
  ['buildup', 'counter', 'atttrans'].forEach(k => L('activate', k, 'inposs'));
  ['highpress', 'midblock', 'lowblock', 'deftrans'].forEach(k => L('activate', k, 'outposs'));
  ['highpress', 'midblock', 'lowblock', 'deftrans'].forEach(k => L('deactivate', 'inposs', k));
  ['buildup', 'counter', 'atttrans'].forEach(k => L('deactivate', 'outposs', k));
  L('exclusive', 'highpress', 'midblock'); L('exclusive', 'midblock', 'lowblock'); L('exclusive', 'highpress', 'lowblock'); L('exclusive', 'buildup', 'counter');
  L('activate', 'turnover', 'deftrans'); L('activate', 'recovery', 'atttrans'); L('activate', 'intercept', 'atttrans'); L('activate', 'goal', 'shot');
  return { id: cwUid(), name, w: W, h: H, bg: '#0b0f14', items, links };
}

/* ---------------------------------------------------------------- the windows: new, template, duplicate, rename, delete, export, import */
async function cwCmd(name, a = {}) {
  const s = cwStore(), cur = cwShown();
  const add = w => { s.windows.push(w); s.active = w.id; cwConfigChanged(true); cwRefresh(); return w.id; };
  switch (name) {
    case 'setActive': if (a.id === 'classic' || s.windows.some(w => w.id === a.id)) { s.active = a.id; cwConfigChanged(false); cwRefresh(); } return s.active;
    case 'new': return add({ id: cwUid(), name: a.name || 'New window', w: 1280, h: 800, bg: '#0b0f14', items: [], links: [] });
    case 'template': return add(cwTemplate(config, a.name || 'Match ' + (s.windows.length + 1)));
    case 'duplicate': if (!cur) return null; return add(Object.assign(cwCopy(cur), { id: cwUid(), name: cur.name + ' (copy)' }));
    case 'rename': if (cur && a.name) { cur.name = String(a.name).slice(0, 60); cwConfigChanged(false); cwRefresh(); } return true;
    case 'delete':
      if (!cur) return false;
      s.windows = s.windows.filter(w => w.id !== cur.id);
      if (!s.windows.length) s.windows.push(cwTemplate(config, 'Match'));
      s.active = s.windows[0].id; cwConfigChanged(true); cwRefresh(); return true;
    case 'export': return cwExport(cur);
    case 'import': return cwImportFile();
    case 'newCode': return cwNewCode(a);
    case 'timing': return codeTimingSet(a.id, a);
    case 'timingAll': return codeTimingDialog();
    case 'newLabel': return cwNewLabel(a);
    case 'ask': return Dlg.ask(a.title || 'Code window', a.label || '', a.value || '');
    case 'confirm': return (await Dlg.open('Code window', `<p>${esc(a.text || '')}</p>`, [{ label: 'Cancel' }, { label: 'OK', primary: true, value: 'ok' }])) === 'ok';
    case 'popout': return cwPopOut();
    case 'dock': return cwDock();
  }
  return null;
}
function cwRefresh() { if (CWH.view) CWH.view.refresh(); renderCodeWindow(); cwSync(); }
function cwSaveLayout(lay) {
  const s = cwStore(), i = s.windows.findIndex(w => w.id === lay.id); if (i < 0) return;
  s.windows[i] = lay; cwConfigChanged(false);
  if (CWH.view) CWH.view.refresh(); cwSync();
}
function cwNewCode(a) {
  const base = String(a.name || 'Code').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'code'; let id = base, n = 2;
  while (VOC.codesById[id] || config.codes.some(c => c.id === id)) id = base + n++;
  const type = a.type === 'duration' ? 'duration' : 'instant';
  let hotkey = String(a.hotkey || '').slice(0, 1).toUpperCase(); if (hotkey && VOC.hotkeys[hotkey]) hotkey = '';
  config.codes.push({ id, name: String(a.name).slice(0, 40), type, hotkey, say: String(a.name).toLowerCase(), outcomes: [], def: '', color: a.color || '#3ea6ff', category: 'Code window', endLoc: false, lead: a.lead != null ? codeSec(a.lead) : type === 'duration' ? 2 : 5, lag: a.lag != null ? codeSec(a.lag) : type === 'duration' ? 0 : 5 });
  cwConfigChanged(true); cwSync(); return id;
}
function cwNewLabel(a) {
  const gname = String(a.group || 'Labels').slice(0, 30);
  let g = config.labelGroups.find(x => x.name.toLowerCase() === gname.toLowerCase());
  if (!g) { g = { id: 'g' + uid().slice(0, 6), name: gname, labels: [] }; config.labelGroups.push(g); }
  let l = g.labels.find(x => x.name.toLowerCase() === String(a.name).toLowerCase());
  if (!l) { l = { id: 'l' + uid().slice(0, 6), name: String(a.name).slice(0, 30), say: String(a.name).toLowerCase(), hotkey: '' }; g.labels.push(l); }
  cwConfigChanged(true); cwSync(); return 'label:' + g.id + '|' + l.id;
}
// a window as a file: its layout with the codes, labels and outcomes it points at (players stay out – each team its own)
function cwPack(w) {
  const refs = new Set(w.items.map(i => i.ref).filter(Boolean));
  return { tqcw: 1, app: 'TACTIQ ANALYST ' + APP_VERSION, window: cwCopy(w),
    codes: config.codes.filter(c => refs.has(c.id)).map(cwCopy),
    labelGroups: config.labelGroups.map(g => ({ id: g.id, name: g.name, labels: g.labels.filter(l => refs.has('label:' + g.id + '|' + l.id)).map(cwCopy) })).filter(g => g.labels.length),
    outcomes: config.outcomes.filter(o => refs.has('outcome:' + o.id)).map(cwCopy) };
}
/* ---------------------------------------------------------------- 5.1 ⏱ tag timing: how long the clip of a tag is
   A moment (pass, shot): one click, the clip runs from so many seconds before it to so many after it.
   Continuous (build-up, counter): the first click starts it, the second one stops it; the clip starts so many seconds
   before the first click and ends at the second one (or some seconds after it). */
function codeSec(v) { return clamp(Math.round((Number(v) || 0) * 10) / 10, 0, 600); }
// events: also the tags already made with this code – those whose clip was not cut by hand
function codeTimingSet(id, o, events_) {
  const c = config.codes.find(x => x.id === id); if (!c) return false;
  const type = o.type === 'duration' || o.type === 'instant' ? o.type : c.type, was = { lead: Number(c.lead) || 0, lag: Number(c.lag) || 0 };
  if (type !== c.type && open[id]) { toast('“' + c.name + '” is running – stop it first', 'bad', 2600); return false; }
  c.type = type; if (o.lead != null) c.lead = codeSec(o.lead); if (o.lag != null) c.lag = codeSec(o.lag);
  if (events_) codeTimingEvents(c, was);
  if (!o.quiet) { cwConfigChanged(true); cwSync(); if (CWH.view) CWH.view.refresh(); else renderCodeWindow(); }
  return true;
}
function codeTimingEvents(c, was) {
  const near = (a, b) => Math.abs(a - b) < 0.02, r2 = v => Math.round(v * 100) / 100; let n = 0;
  events.forEach(e => {
    if (e.codeId !== c.id || e.type !== c.type || !near(e.start, Math.max(0, e.t - was.lead))) return;
    if (e.type !== 'duration' && !near(e.end, e.t + was.lag)) return;
    const s = r2(Math.max(0, e.t - c.lead)), x = r2(Math.max(e.t + 0.1, e.type === 'duration' ? e.end - was.lag + c.lag : e.t + c.lag));
    if (s !== e.start || x !== e.end) { e.start = s; e.end = x; n++; }
  });
  return n;
}
async function codeTimingDialog() {
  const kind = (t, a) => `<select ${a}><option value="instant" ${t !== 'duration' ? 'selected' : ''}>● Moment</option><option value="duration" ${t === 'duration' ? 'selected' : ''}>⏯ Continuous</option></select>`;
  const num = (v, a) => `<input class="num" type="number" min="0" max="600" step="any" value="${esc(v)}" ${a}>`;
  const row = c => `<tr data-ct="${esc(c.id)}" data-t0="${c.type}"><td><span class="chip" style="background:${esc(c.color || '#888')}"></span> ${esc(c.name)}</td><td>${kind(c.type, 'data-k="type"')}</td><td>${num(c.lead, 'data-k="lead"')}</td><td>${num(c.lag, 'data-k="lag"')}</td><td class="muted small" data-say></td></tr>`;
  const cats = []; config.codes.forEach(c => { const k = c.category || 'Other'; let g = cats.find(x => x.k === k); if (!g) cats.push(g = { k, l: [] }); g.l.push(c); });
  let box = null;
  await Dlg.open('⏱ Tag timing', `<p class="muted"><b>● Moment</b> (pass, shot …): one click – the clip runs from some seconds before the click to some seconds after it. <b>⏯ Continuous</b> (build-up, counter …): one click starts it, the next one stops it – the clip starts some seconds before the first click and ends at the second one (0), or some seconds after it.</p>
    <div class="ctall"><span>All <b>● moments</b>: ${num(3, 'id="ctM0"')} s before, ${num(3, 'id="ctM1"')} s after <button class="small" data-all="instant">Set all</button></span><span>All <b>⏯ continuous</b>: ${num(5, 'id="ctC0"')} s before the first click, ${num(0, 'id="ctC1"')} s after the second <button class="small" data-all="duration">Set all</button></span></div>
    <div class="ctlist"><table><thead><tr><th>Tag</th><th>How it is tagged</th><th>Seconds before</th><th>Seconds after</th><th>The clip</th></tr></thead><tbody>${cats.map(g => `<tr class="ctcat"><td colspan="5">${esc(g.k)}</td></tr>` + g.l.map(row).join('')).join('')}</tbody></table></div>
    <label class="small"><input type="checkbox" id="ctOld"> Also change the ${events.length} tags already made (clips you have cut yourself stay as they are)</label>`, [{ label: 'Cancel' }, { label: 'Save', primary: true, value: 'ok', onClick: () => {
    const rows = [...box.querySelectorAll('[data-ct]')], old = box.querySelector('#ctOld').checked, val = (r, k) => r.querySelector(`[data-k="${k}"]`).value;
    const run = rows.find(r => val(r, 'type') !== r.dataset.t0 && open[r.dataset.ct]); if (run) { codeTimingSet(run.dataset.ct, { type: val(run, 'type') }); return false; }
    if (old) checkpoint();
    rows.forEach(r => codeTimingSet(r.dataset.ct, { type: val(r, 'type'), lead: val(r, 'lead'), lag: val(r, 'lag'), quiet: true }, old));
    cwConfigChanged(true); renderAll(); cwSync(); toast('Tag timing saved', 'ok');
  } }], { wide: true, focus: false, onOpen: b => {
    box = b;
    const say = r => { const v = k => r.querySelector(`[data-k="${k}"]`).value; r.querySelector('[data-say]').textContent = codeTimingText({ type: v('type'), lead: codeSec(v('lead')), lag: codeSec(v('lag')) }); };
    b.querySelectorAll('[data-ct]').forEach(say);
    b.oninput = e => {
      const r = e.target.closest('[data-ct]'); if (!r) return;
      if (e.target.dataset.k === 'type') r.querySelector('[data-k="lag"]').value = e.target.value === 'duration' ? 0 : r.querySelector('[data-k="lead"]').value || 3;
      say(r);
    };
    b.onclick = e => {
      const a = e.target.closest('[data-all]'); if (!a) return; const m = a.dataset.all === 'instant';
      b.querySelectorAll('[data-ct]').forEach(r => { if (r.querySelector('[data-k="type"]').value !== a.dataset.all) return; r.querySelector('[data-k="lead"]').value = b.querySelector(m ? '#ctM0' : '#ctC0').value; r.querySelector('[data-k="lag"]').value = b.querySelector(m ? '#ctM1' : '#ctC1').value; say(r); });
    };
  } });
  if (box) box.oninput = box.onclick = null;
}
$('#btnTiming').onclick = () => codeTimingDialog();
// the classic lists: the right button on a code opens the same list, at that code
$('#codeWindow').addEventListener('contextmenu', e => { const b = e.target.closest('.cbtn[data-code]'); if (!b) return; e.preventDefault(); codeTimingDialog(); const r = document.querySelector(`#dlgBody [data-ct="${CSS.escape(b.dataset.code)}"]`); if (r) { r.classList.add('cthit'); r.scrollIntoView({ block: 'center' }); } });

async function cwExport(w) {
  if (!w) return null;
  const name = (w.name || 'Code window').replace(/[\\/:*?"<>|]+/g, '-') + '.tqcw';
  const p = await api.saveFile({ defaultName: typeof inProj === 'function' ? inProj('reports', name) : name, filters: [{ name: 'TACTIQ code window', extensions: ['tqcw', 'json'] }], data: JSON.stringify(cwPack(w), null, 1) });
  if (p) toast('⬇ Code window saved: ' + p, 'ok', 3000);
  return p;
}
async function cwImportFile() {
  const f = await api.openTextFile({ filters: [{ name: 'TACTIQ code window', extensions: ['tqcw', 'json'] }] });
  if (!f || !f.text) return null;
  try { const id = cwImport(JSON.parse(f.text)); toast('⬆ Code window imported', 'ok', 2500); return id; }
  catch (e) { toast('That file is not a TACTIQ code window: ' + e.message, 'bad', 4000); return null; }
}
// a window from a file: its codes / labels / outcomes matched by name (made when missing), players by number
function cwImport(o) {
  if (!o || !o.window || !Array.isArray(o.window.items)) throw new Error('no window in it');
  const w = cwCopy(o.window), map = {};
  (o.codes || []).forEach(c => {
    let mine = config.codes.find(x => x.name.toLowerCase() === String(c.name).toLowerCase()) || config.codes.find(x => x.id === c.id && x.name === c.name);
    if (!mine) { let id = c.id, n = 2; while (config.codes.some(x => x.id === id)) id = c.id + n++; mine = Object.assign(cwCopy(c), { id }); if (mine.hotkey && VOC.hotkeys[String(mine.hotkey).toUpperCase()]) mine.hotkey = ''; config.codes.push(mine); }
    map[c.id] = mine.id;
  });
  (o.outcomes || []).forEach(x => { let mine = config.outcomes.find(y => y.name.toLowerCase() === String(x.name).toLowerCase()); if (!mine) { mine = Object.assign(cwCopy(x), { id: config.outcomes.some(y => y.id === x.id) ? 'o' + uid().slice(0, 6) : x.id }); config.outcomes.push(mine); } map['outcome:' + x.id] = 'outcome:' + mine.id; });
  (o.labelGroups || []).forEach(g => {
    let mg = config.labelGroups.find(y => y.name.toLowerCase() === String(g.name).toLowerCase());
    if (!mg) { mg = { id: config.labelGroups.some(y => y.id === g.id) ? 'g' + uid().slice(0, 6) : g.id, name: g.name, labels: [] }; config.labelGroups.push(mg); }
    g.labels.forEach(l => { let ml = mg.labels.find(y => y.name.toLowerCase() === String(l.name).toLowerCase()); if (!ml) { ml = Object.assign(cwCopy(l), { id: mg.labels.some(y => y.id === l.id) ? 'l' + uid().slice(0, 6) : l.id }); mg.labels.push(ml); } map['label:' + g.id + '|' + l.id] = 'label:' + mg.id + '|' + ml.id; });
  });
  w.items.forEach(i => { if (i.ref && map[i.ref]) i.ref = map[i.ref]; });
  w.id = cwUid(); if (cwStore().windows.some(x => x.name === w.name)) w.name += ' (imported)';
  const s = cwStore(); s.windows.push(w); s.active = w.id; cwConfigChanged(true); cwRefresh();
  return w.id;
}

/* ---------------------------------------------------------------- the Code tab */
const CW_HOST = {
  mode: 'docked',
  layout: () => cwActive(), windows: () => cwStore().windows.map(w => ({ id: w.id, name: w.name })), activeId: () => cwStore().active,
  catalog: () => cwCatalog(), state: () => cwState(), press: id => cwPressItem(id), save: lay => cwSaveLayout(lay), cmd: (n, a) => cwCmd(n, a)
};
// called by renderCodeWindow: true when the code window drew the Code tab (false: the classic lists)
function cwRenderDocked() {
  const s = cwStore(), box = $('#codeWindow');
  if (CWH.popped) {
    if (CWH.view) { CWH.view.destroy(); CWH.view = null; }
    if (!box.querySelector('.cwl-away')) box.innerHTML = `<div class="cwl-away"><b>⧉ The code window is open in its own window</b><span>Drag it to the second monitor (it opens there when there is one). Tags, links and hotkeys work from both windows.</span><button id="cwBack">⇲ Bring it back here</button></div>`;
    const b = $('#cwBack'); if (b) b.onclick = () => cwDock();
    cwSync(); return true;
  }
  if (s.active === 'classic') { if (CWH.view) CWH.view.destroy(); CWH.view = null; return false; }
  if (!CWH.view || !box.contains(CWH.view.root)) { if (CWH.view) CWH.view.destroy(); box.innerHTML = ''; const root = document.createElement('div'); box.appendChild(root); CWH.view = new CwView(root, CW_HOST); }
  else CWH.view.refresh();
  return true;
}
// above the classic lists: the window selector, so another window can be chosen again
function cwClassicBar() {
  const s = cwStore(), box = $('#codeWindow'); if (CWH.popped || s.active !== 'classic') return;
  const bar = document.createElement('div'); bar.className = 'cwl-root cwl-docked';
  bar.innerHTML = `<div class="cwl-bar"><select class="cwl-win">${s.windows.map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}<option value="classic" selected>Classic – every button in lists</option></select><span class="cwl-status">a code window: choose it here</span><span class="cwl-grow"></span><button class="cwl-b" id="cwPopClassic">⧉ Pop out</button></div>`;
  box.prepend(bar);
  bar.querySelector('.cwl-win').onchange = e => cwCmd('setActive', { id: e.target.value });
  bar.querySelector('#cwPopClassic').onclick = () => cwPopOut();
}
HOOKS.key.push(e => {
  if (CWH.popped || !CWH.view) return false;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E') && !$('#tab-code').classList.contains('hidden')) { e.preventDefault(); CWH.view.setEdit(!CWH.view.edit); return true; }
  if (CWH.view.key(e)) { e.preventDefault(); return true; }
  return false;
});

/* ---------------------------------------------------------------- the window on the second monitor */
async function cwPopOut() {
  if (!api.cwOpen) { toast('A second window needs the desktop app', 'bad'); return false; }
  const r = await api.cwOpen();
  if (!r || !r.ok) { toast('The code window could not be opened', 'bad'); return false; }
  CWH.popped = true; if (!r.again) CWH.popRev = 0; CWH.sentWins = CWH.sentCat = CWH.sentState = '';
  renderCodeWindow();
  if (!r.again) toast(r.onOther ? '⧉ The code window is on the second monitor' : '⧉ The code window has its own window' + (r.displays > 1 ? ' – drag it to the second monitor' : ''), 'ok', 3200);
  return true;
}
async function cwDock() { if (api.cwClose) await api.cwClose(); CWH.popped = false; renderCodeWindow(); return true; }
const cwPost = m => { if (CWH.popped && api.cwToWin) api.cwToWin(m); };
// what the second window shows: the windows and the layout, the codes / labels, the state (only what changed)
function cwSync(force) {
  if (!CWH.popped) return;
  const s = cwStore(), lay = cwShown();
  const wins = JSON.stringify({ list: s.windows.map(w => ({ id: w.id, name: w.name })), active: lay ? lay.id : '', layout: lay, rev: CWH.popRev || 0 });
  if (force || wins !== CWH.sentWins) { CWH.sentWins = wins; cwPost(Object.assign({ t: 'windows' }, JSON.parse(wins))); }
  const cat = cwCatalog(); if (force || cat.v !== CWH.sentCat) { CWH.sentCat = cat.v; cwPost({ t: 'catalog', cat }); }
  const st = cwState(), key = JSON.stringify([st.running, st.on, st.target]), playing = hasVideo() && !video.paused;
  if (force || key !== CWH.sentState || playing || Object.keys(st.running).length) { CWH.sentState = key; cwPost({ t: 'state', running: st.running, on: st.on, target: st.target, team: st.team, now: curT(), playing, rate: hasVideo() ? video.playbackRate || 1 : 1 }); }
}
function cwFromWin(m) {
  if (!m || !m.t) return;
  if (m.t === 'hello') { cwSync(true); return; }
  if (m.t === 'press') { cwPressItem(m.id); return; }
  if (m.t === 'save' && m.layout) { CWH.popRev = Math.max(CWH.popRev || 0, m.rev || 0); cwSaveLayout(m.layout); return; }
  if (m.t === 'key') {
    // the keys pressed over there work as here: tagging hotkeys, Space, arrows, Ctrl+Z …
    const e = new KeyboardEvent(m.type === 'keyup' ? 'keyup' : 'keydown', { key: m.key, code: m.code, ctrlKey: !!m.ctrl, shiftKey: !!m.shift, altKey: !!m.alt, metaKey: !!m.meta, repeat: !!m.repeat, bubbles: true, cancelable: true });
    document.dispatchEvent(e); return;
  }
  if (m.t === 'req') Promise.resolve().then(() => cwCmd(m.cmd, m.args || {})).catch(e => { console.error(e); return null; }).then(r => cwPost({ t: 're', id: m.id, result: r === undefined ? null : r }));
}
if (typeof api !== 'undefined' && api.onCwFromWin) {
  api.onCwFromWin(cwFromWin);
  api.onCwClosed(() => { CWH.popped = false; renderCodeWindow(); });
}
// the timers of running phases, here and over there
setInterval(() => {
  if (CWH.popped) cwSync();
  else if (CWH.view && Object.keys(open).length) CWH.view.tick();
}, 400);

/* ---------------------------------------------------------------- the right panel's width: its left edge can be dragged */
(function cwSideGrip() {
  const R = $('#right'); if (!R) return;
  const main = R.parentElement, g = document.createElement('div');
  g.id = 'sideGrip'; g.title = 'Drag to make the panel wider or narrower (double-click: normal width)'; R.appendChild(g);
  const clamp = w => Math.round(Math.max(420, Math.min(w, window.innerWidth - 560)));
  const set = (w, keep) => { const v = clamp(w); main.style.setProperty('--sideW', v + 'px'); if (keep) { try { localStorage.setItem('vt_sideW', String(v)); } catch (e) { /* not kept */ } } };
  const relayout = () => window.dispatchEvent(new Event('resize'));
  let saved = 0; try { saved = parseInt(localStorage.getItem('vt_sideW'), 10) || 0; } catch (e) { /* none */ }
  if (saved) set(saved);
  let drag = null, raf = 0;
  g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); drag = { x: e.clientX, w: R.getBoundingClientRect().width }; g.classList.add('on'); });
  g.addEventListener('pointermove', e => { if (!drag) return; set(drag.w + (drag.x - e.clientX)); if (!raf) raf = requestAnimationFrame(() => { raf = 0; relayout(); }); });
  const up = () => { if (!drag) return; drag = null; g.classList.remove('on'); set(R.getBoundingClientRect().width, true); relayout(); };
  g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  g.addEventListener('dblclick', () => { main.style.removeProperty('--sideW'); try { localStorage.removeItem('vt_sideW'); } catch (e) { /* none */ } relayout(); });
  window.addEventListener('resize', () => { const w = parseInt(main.style.getPropertyValue('--sideW'), 10); if (w && w !== clamp(w)) main.style.setProperty('--sideW', clamp(w) + 'px'); });
})();
