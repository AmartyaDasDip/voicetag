/* TACTIQ ANALYST – 4.3: the code window in its own window (for a second monitor). Everything it shows comes from the
   main window (the layout, the codes / labels, the state); presses, edited layouts and keys go back there. */
'use strict';
const POP = { cat: null, wins: [], active: '', layout: null, st: { running: {}, on: {}, target: '', now: 0 }, recvAt: 0, reqs: {}, n: 0 };
const popSend = m => api.cwToMain(m);
const EMPTY_CAT = { codes: {}, labels: {}, lists: { codes: [], labels: [], groups: [] }, v: '' };
const popHost = {
  mode: 'popout',
  layout: () => POP.layout, windows: () => POP.wins, activeId: () => POP.active,
  catalog: () => POP.cat || EMPTY_CAT,
  state: () => ({ running: POP.st.running || {}, on: POP.st.on || {}, target: POP.st.target, now: () => (POP.st.now || 0) + (POP.st.playing ? (performance.now() - POP.recvAt) / 1000 * (POP.st.rate || 1) : 0) }),
  press: id => popSend({ t: 'press', id }),
  // an edit here is shown at once; what the main window sends before it has this edit is not drawn over it
  save: lay => { POP.layout = lay; POP.rev = (POP.rev || 0) + 1; popSend({ t: 'save', layout: lay, rev: POP.rev }); },
  cmd: (name, args) => {
    if (name === 'ask') return popAsk(args || {});
    if (name === 'confirm') return popAsk(Object.assign({ confirm: true }, args || {}));
    return new Promise(res => {
      const id = ++POP.n; POP.reqs[id] = res; popSend({ t: 'req', id, cmd: name, args: args || {} });
      setTimeout(() => { if (POP.reqs[id]) { delete POP.reqs[id]; res(null); } }, 300000);
    });
  }
};
// a question in this window (a name, OK / Cancel)
function popAsk(o) {
  return new Promise(res => {
    const D = document.getElementById('cwDlg'), I = document.getElementById('cwDlgI');
    document.getElementById('cwDlgT').textContent = o.title || 'Code window';
    document.getElementById('cwDlgL').textContent = o.label || o.text || '';
    I.style.display = o.confirm ? 'none' : ''; I.value = o.value || '';
    D.classList.remove('hidden'); if (!o.confirm) { I.focus(); I.select(); }
    const done = v => { D.classList.add('hidden'); document.getElementById('cwDlgO').onclick = document.getElementById('cwDlgC').onclick = I.onkeydown = null; res(v); };
    document.getElementById('cwDlgO').onclick = () => done(o.confirm ? true : I.value.trim() || null);
    document.getElementById('cwDlgC').onclick = () => done(o.confirm ? false : null);
    I.onkeydown = e => { if (e.key === 'Enter') done(I.value.trim() || null); if (e.key === 'Escape') done(null); };
  });
}
const popDlgOpen = () => !document.getElementById('cwDlg').classList.contains('hidden');
const view = new CwView(document.getElementById('cw'), popHost);
api.onCwMsg(m => {
  if (!m || !m.t) return;
  if (m.t === 'windows') {
    if ((m.rev || 0) < (POP.rev || 0)) return;
    POP.wins = m.list || []; POP.active = m.active; POP.layout = m.layout || null;
    document.title = 'TACTIQ ANALYST – ' + (POP.layout ? POP.layout.name : 'Code window'); view.refresh();
  }
  else if (m.t === 'catalog') { POP.cat = m.cat; view.refresh(); }
  else if (m.t === 'state') { POP.st = m; POP.recvAt = performance.now(); view.tick(); }
  else if (m.t === 're') { const r = POP.reqs[m.id]; if (r) { delete POP.reqs[m.id]; r(m.result); } }
  else if (m.t === 'flash') view.flash(m.id);
});
popSend({ t: 'hello' });
// keys: the editor's own stay here; everything else works as in the main window (hotkeys, Space, arrows, Ctrl+Z …)
const keyMsg = (type, e) => ({ t: 'key', type, key: e.key, code: e.code, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey, repeat: e.repeat });
document.addEventListener('keydown', e => {
  if (popDlgOpen()) return;
  if (e.key === 'F11') { e.preventDefault(); api.cwFullscreen(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) { e.preventDefault(); view.setEdit(!view.edit); return; }
  if (view.key(e)) { e.preventDefault(); return; }
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (view.edit) return;
  if (e.key === ' ' || e.key.startsWith('Arrow') || e.key.length === 1 || e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && /^[zysZYS]$/.test(e.key))) e.preventDefault();
  popSend(keyMsg('keydown', e));
});
document.addEventListener('keyup', e => { if (!view.edit && !popDlgOpen()) popSend(keyMsg('keyup', e)); });
// timers of running phases go on between the messages
setInterval(() => view.tick(), 250);
