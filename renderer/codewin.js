/* TACTIQ ANALYST – 4.3: the code window, after Hudl Sportscode. A free layout of buttons drawn on a stage of its own
   size (scaled to the place it is shown in): code buttons (an event with lead / lag, or a phase that runs until it is
   pressed again), label buttons (a label, a player, an outcome or the team for new tags), texts and frames.
   Links between buttons: ⟶ activation (pressing A presses B too), ⟷ exclusive (starting one stops the other),
   ⊣ deactivation (pressing A stops B). Edit mode: drag, resize, colours, shapes, links, undo; code mode: tag.
   The same view runs in the main window (the Code tab) and in its own window for a second monitor (codewin.html);
   everything it needs comes from a host:
     host.layout() the window shown · host.windows() [{id, name}] · host.activeId() · host.catalog() · host.state()
     host.press(itemId) · host.save(layout) · host.cmd(name, args) → Promise · host.mode 'docked' | 'popout' */
'use strict';
const CW_KINDS = { code: 'Code button', label: 'Label button', text: 'Text', frame: 'Frame' };
const CW_LINKS = { activate: { name: 'Activation', icon: '⟶', col: '#2ecc71', hint: 'pressing the first button presses the second too' },
  exclusive: { name: 'Exclusive', icon: '⟷', col: '#ff4d4d', hint: 'starting either one stops the other' },
  deactivate: { name: 'Deactivation', icon: '⊣', col: '#ffb020', hint: 'pressing the first button stops the second' } };
const CW_SHAPES = [['round', 'rounded'], ['rect', 'square corners'], ['pill', 'pill'], ['circle', 'circle']];
const CW_SIZES = [[1280, 800], [1600, 900], [1920, 1080], [1024, 768], [1440, 900]];
const cwEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cwUid = () => 'c' + Math.random().toString(36).slice(2, 9);
const cwClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cwLuma = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0.5; const v = parseInt(m[1], 16); return ((v >> 16 & 255) * 0.299 + (v >> 8 & 255) * 0.587 + (v & 255) * 0.114) / 255; };
const cwFmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const cwCopy = o => JSON.parse(JSON.stringify(o));
const cwHexA = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const v = m ? parseInt(m[1], 16) : 0x3ea6ff; return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`; };

/* ---------------------------------------------------------------- what a button shows */
// its text, colour, hotkey and whether it is a phase – from the catalog (codes, labels, players, outcomes, teams)
function cwInfo(cat, it) {
  if (it.kind === 'code') {
    const c = cat.codes[it.ref];
    return c ? { name: it.text || c.name, col: it.col || c.color || '#3ea6ff', hk: c.hotkey, phase: c.type === 'duration', missing: false }
      : { name: it.text || '(code missing)', col: '#555b66', hk: '', phase: false, missing: true };
  }
  if (it.kind === 'label') {
    const l = cat.labels[it.ref];
    return l ? { name: it.text || l.name, col: it.col || l.color || '#8b97a5', hk: l.hotkey, sub: l.sub || '', missing: false }
      : { name: it.text || '(label missing)', col: '#555b66', hk: '', missing: true };
  }
  return { name: it.text || '', col: it.col || '#3ea6ff' };
}
// the next free place for a new button of w × h (the first gap scanning rows from the top left)
// where a new button goes: a free place outside the frames, else a free place inside one (below its title)
function cwFreeSpot(lay, w, h) {
  const busy = lay.items.filter(i => i.kind !== 'frame'), frames = lay.items.filter(i => i.kind === 'frame');
  const hit = (x, y, b, m) => x < b.x + b.w + m && x + w + m > b.x && y < b.y + b.h + m && y + h + m > b.y;
  const inside = (x, y, f) => x >= f.x + 6 && x + w <= f.x + f.w - 6 && y >= f.y + 30 && y + h <= f.y + f.h - 6;
  for (const pass of [0, 1]) {
    for (let y = 16; y + h <= lay.h - 8; y += 8) for (let x = 16; x + w <= lay.w - 8; x += 8) {
      if (busy.some(b => hit(x, y, b, 6))) continue;
      if (frames.some(f => hit(x, y, f, pass ? 0 : 6) && (!pass || !inside(x, y, f)))) continue;
      return { x, y };
    }
  }
  return { x: Math.round(lay.w / 2 - w / 2), y: Math.round(lay.h / 2 - h / 2) };
}

/* ---------------------------------------------------------------- the view */
// 5.1: what a code does, in words, and the fields to change it
function codeTimingText(c) {
  const a = Number(c.lead) || 0, b = Number(c.lag) || 0;
  return c.type === 'duration' ? `On / off: from ${a ? a + ' s before ' : ''}the first click to ${b ? b + ' s after ' : ''}the second` : `${a} s before the click, ${b} s after it (${Math.round((a + b) * 10) / 10} s)`;
}
function cwTimingHtml(c) {
  const d = c.type === 'duration', n = (k, v) => `<input type="number" min="0" max="600" step="any" data-tm="${k}" value="${Number(v) || 0}">`;
  return `<label>Tagged as <select data-tm="type"><option value="instant" ${d ? '' : 'selected'}>● a moment</option><option value="duration" ${d ? 'selected' : ''}>⏯ continuous (on / off)</option></select></label>
    <label>${d ? 'Starts, s before the first click' : 'Seconds before'} ${n('lead', c.lead)}</label><label>${d ? 'Ends, s after the second click' : 'Seconds after'} ${n('lag', c.lag)}</label><p class="cwl-mut">${cwEsc(codeTimingText(c))}</p>`;
}
class CwView {
  constructor(root, host) {
    this.root = root; this.host = host; this.edit = false; this.sel = new Set(); this.selLink = null; this.linkType = null; this.linkFrom = null;
    this.undoList = []; this.redoList = []; this.snap = true; this.scale = 1; this.lay = null; this.sig = ''; this.drag = null; this.clip = null;
    root.classList.add('cwl-root', 'cwl-' + host.mode);
    root.innerHTML = `
      <div class="cwl-bar">
        <select class="cwl-win" title="The code window shown – each one is a layout of its own (templates)"></select>
        <div class="cwl-menuwrap"><button class="cwl-b cwl-menubtn" title="Code windows: new, from the template, duplicate, rename, delete, export, import">⋯</button>
          <div class="cwl-menu hidden">
            <button data-cmd="new">＋ New empty window</button><button data-cmd="template">＋ New from the football template + my codes</button>
            <button data-cmd="duplicate">⧉ Duplicate this window</button><button data-cmd="rename">✎ Rename…</button><button data-cmd="delete">🗑 Delete this window</button>
            <hr><button data-cmd="export">⬇ Export this window (file)…</button><button data-cmd="import">⬆ Import a window (file)…</button>
          </div></div>
        <span class="cwl-status"></span>
        <span class="cwl-grow"></span>
        <button class="cwl-b cwl-editbtn" title="Edit mode: move, resize, colour the buttons, add new ones, draw links (Ctrl+E)">✎ Edit</button>
        <button class="cwl-b cwl-popbtn"></button>
      </div>
      <div class="cwl-ebar hidden">
        <button class="cwl-b" data-add="code" title="A code button: a moment (set seconds before and after the click) or continuous (one click on, the next one off)">＋ Code</button>
        <button class="cwl-b" data-add="label" title="A label button: a label, a player, an outcome or the team for new tags">＋ Label</button>
        <button class="cwl-b" data-add="text" title="A text (a title)">＋ Text</button>
        <button class="cwl-b" data-add="frame" title="A frame to group buttons">＋ Frame</button>
        <span class="cwl-sep"></span>
        ${Object.entries(CW_LINKS).map(([k, L]) => `<button class="cwl-b cwl-link" data-link="${k}" title="${L.name} link: ${L.hint}. Click one button, then the other." style="--lc:${L.col}">${L.icon} ${L.name}</button>`).join('')}
        <span class="cwl-sep"></span>
        <label class="cwl-chk" title="Snap to an 8 px grid"><input type="checkbox" class="cwl-snap" checked> ▦ Snap</label>
        <select class="cwl-size" title="The size the window is designed at (it is scaled to the screen)">${CW_SIZES.map(([w, h]) => `<option value="${w}x${h}">${w} × ${h}</option>`).join('')}<option value="custom">custom…</option></select>
        <span class="cwl-grow"></span>
        <button class="cwl-b" data-act="dup" title="Duplicate the selected (Ctrl+D)">⧉</button>
        <button class="cwl-b" data-act="del" title="Delete the selected (Delete)">🗑</button>
        <button class="cwl-b" data-act="undo" title="Undo (Ctrl+Z)">↶</button>
        <button class="cwl-b" data-act="redo" title="Redo (Ctrl+Y)">↷</button>
        <button class="cwl-b cwl-done" data-act="done">✓ Done</button>
      </div>
      <div class="cwl-hint hidden"></div>
      <div class="cwl-view"><div class="cwl-stage"><svg class="cwl-links"></svg><div class="cwl-items"></div><svg class="cwl-links cwl-links-top"></svg><div class="cwl-band hidden"></div></div></div>
      <div class="cwl-props hidden"></div>
      <div class="cwl-pick hidden"></div>
      <div class="cwl-tm hidden"></div>`;
    const q = s => root.querySelector(s);
    this.el = { win: q('.cwl-win'), menu: q('.cwl-menu'), status: q('.cwl-status'), edit: q('.cwl-editbtn'), pop: q('.cwl-popbtn'), ebar: q('.cwl-ebar'), hint: q('.cwl-hint'),
      view: q('.cwl-view'), stage: q('.cwl-stage'), svg: q('.cwl-links'), svg2: q('.cwl-links-top'), items: q('.cwl-items'), band: q('.cwl-band'), props: q('.cwl-props'), pick: q('.cwl-pick'), tm: q('.cwl-tm'), size: q('.cwl-size'), snap: q('.cwl-snap') };
    this.el.pop.textContent = host.mode === 'popout' ? '⇲ Back to the main window' : '⧉ Pop out';
    this.el.pop.title = host.mode === 'popout' ? 'Close this window – the code window goes back into the Code tab' : 'Open the code window in its own window – drag it to the second monitor (it opens there when there is one)';
    this.wire();
    if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.el.view); }
    // the buttons' font arrives a moment later: names are fitted again with it
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (this.lay && !this.gone) { this.build(); this.fit(); this.tick(); } });
    this.refresh(true);
  }
  /* ------------------------------------------------ wiring */
  wire() {
    const E = this.el;
    E.win.onchange = () => this.host.cmd('setActive', { id: E.win.value });
    this.root.querySelector('.cwl-menubtn').onclick = e => { e.stopPropagation(); E.menu.classList.toggle('hidden'); };
    E.menu.onclick = e => { const b = e.target.closest('[data-cmd]'); if (!b) return; E.menu.classList.add('hidden'); this.menuCmd(b.dataset.cmd); };
    const doc = this.root.ownerDocument; this.docOn = [];
    const on = (type, fn) => { doc.addEventListener(type, fn); this.docOn.push([type, fn]); };
    on('click', e => { if (!e.target.closest || !e.target.closest('.cwl-menuwrap')) E.menu.classList.add('hidden'); });
    E.edit.onclick = () => this.setEdit(!this.edit);
    E.pop.onclick = () => this.host.cmd(this.host.mode === 'popout' ? 'dock' : 'popout');
    E.ebar.onclick = e => {
      const a = e.target.closest('[data-add]'), l = e.target.closest('[data-link]'), x = e.target.closest('[data-act]');
      if (a) this.add(a.dataset.add);
      else if (l) this.setLinkTool(this.linkType === l.dataset.link ? null : l.dataset.link);
      else if (x) ({ dup: () => this.duplicate(), del: () => this.removeSel(), undo: () => this.undo(), redo: () => this.redo(), done: () => this.setEdit(false) })[x.dataset.act]();
    };
    E.snap.onchange = () => { this.snap = E.snap.checked; };
    E.size.onchange = async () => {
      let v = E.size.value;
      if (v === 'custom') { const r = await this.host.cmd('ask', { title: 'Size of the code window', label: 'Width × height in pixels (it is scaled to the screen):', value: `${this.lay.w}x${this.lay.h}` }); if (!r) { this.syncSize(); return; } v = r; }
      const m = /(\d+)\s*[x×*]\s*(\d+)/.exec(v); if (!m) { this.syncSize(); return; }
      this.change(L => { L.w = cwClamp(+m[1], 400, 4000); L.h = cwClamp(+m[2], 300, 3000); });
    };
    // the stage: pressing in code mode, selecting / dragging / linking in edit mode
    E.stage.addEventListener('pointerdown', e => this.down(e));
    // 5.1: the right button on a code button: its timing
    E.stage.addEventListener('contextmenu', e => { const el = e.target.closest('.cwl-code'), it = el && this.item(el.dataset.id); if (!it) return; e.preventDefault(); this.showTiming(it.ref, el); });
    E.tm.addEventListener('click', e => { const b = e.target.closest('[data-tb]'); if (!b) return; E.tm.classList.add('hidden'); if (b.dataset.tb === 'all') this.host.cmd('timingAll'); });
    E.tm.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.target.blur) e.target.blur(); E.tm.classList.add('hidden'); } });
    on('pointerdown', e => { if (!E.tm.contains(e.target)) { if (E.tm.contains(doc.activeElement)) doc.activeElement.blur(); E.tm.classList.add('hidden'); } });
    this.root.addEventListener('change', e => this.timingInput(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    // in edit mode, the links of the button under the pointer are shown on top
    E.stage.addEventListener('pointerover', e => {
      if (!this.edit || (this.drag && !this.drag.band)) return;
      const el = e.target.closest && e.target.closest('.cwl-it'), id = el && !el.classList.contains('cwl-frame') && !el.classList.contains('cwl-text') ? el.dataset.id : null;
      if (id !== this.hov) { this.hov = id; this.drawLinks(); }
    });
    E.svg.addEventListener('pointerdown', e => { const p = e.target.closest('[data-lk]'); if (!p || !this.edit) return; e.stopPropagation(); this.selLink = p.dataset.lk; this.sel.clear(); this.paintSel(); this.showProps(); });
    E.props.addEventListener('input', e => this.propInput(e, false));
    E.props.addEventListener('change', e => this.propInput(e, true));
    E.props.addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (b) this.propAction(b.dataset.pa, b.dataset.v); });
    E.pick.addEventListener('click', e => this.pickClick(e));
    E.pick.addEventListener('input', e => { if (e.target.classList.contains('cwl-search')) this.filterPick(e.target.value); });
  }
  // keys while editing (the host sends them here first); true = used
  // a view that is not used any more lets go of the page
  destroy() {
    this.gone = true; if (this.ro) this.ro.disconnect();
    const doc = this.root.ownerDocument; (this.docOn || []).forEach(([t, f]) => doc.removeEventListener(t, f)); this.docOn = [];
  }
  key(e) {
    if (!this.edit) return false;
    const tag = (e.target && e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'select' || tag === 'textarea') return false;
    const k = e.key, c = e.ctrlKey || e.metaKey;
    if (c && (k === 'z' || k === 'Z') && !e.shiftKey) { this.undo(); return true; }
    if (c && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && e.shiftKey))) { this.redo(); return true; }
    if (c && (k === 'c' || k === 'C')) { this.copy(); return true; }
    if (c && (k === 'v' || k === 'V')) { this.paste(); return true; }
    if (c && (k === 'd' || k === 'D')) { this.duplicate(); return true; }
    if (c && (k === 'a' || k === 'A')) { this.lay.items.forEach(i => this.sel.add(i.id)); this.paintSel(); this.showProps(); return true; }
    if (k === 'Delete' || k === 'Backspace') { this.removeSel(); return true; }
    if (k === 'Escape') { if (this.linkType) this.setLinkTool(null); else { this.sel.clear(); this.selLink = null; this.paintSel(); this.showProps(); } return true; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k] && this.sel.size) { const s = e.shiftKey ? 10 : 1, [dx, dy] = arrows[k]; this.change(L => L.items.forEach(i => { if (this.sel.has(i.id)) { i.x += dx * s; i.y += dy * s; } })); return true; }
    return k.length === 1 && !c;   // letters do not tag while editing
  }
  /* ------------------------------------------------ data */
  refresh(force) {
    const lay = this.host.layout(), cat = this.host.catalog();
    const sig = JSON.stringify([lay, cat && cat.v, this.edit]);
    // the window selector
    const wins = this.host.windows(), act = this.host.activeId();
    const opts = wins.map(w => `<option value="${cwEsc(w.id)}" ${w.id === act ? 'selected' : ''}>${cwEsc(w.name)}</option>`).join('') + (this.host.mode === 'docked' ? `<option value="classic" ${act === 'classic' ? 'selected' : ''}>Classic – every button in lists</option>` : '');
    if (this.el.win.dataset.sig !== opts) { this.el.win.innerHTML = opts; this.el.win.dataset.sig = opts; }
    this.el.edit.disabled = !lay;
    if (!force && sig === this.sig) { this.tick(); return; }
    this.sig = sig;
    this.lay = lay ? cwCopy(lay) : null;
    if (this.lay) { const ids = new Set(this.lay.items.map(i => i.id)); [...this.sel].forEach(id => { if (!ids.has(id)) this.sel.delete(id); }); if (this.selLink && !(this.lay.links || []).some(l => l.id === this.selLink)) this.selLink = null; }
    this.build(); this.fit(); this.tick(); this.syncSize();
    if (this.edit) this.showProps();
  }
  syncSize() { if (!this.lay) return; const v = `${this.lay.w}x${this.lay.h}`; this.el.size.value = CW_SIZES.some(([w, h]) => `${w}x${h}` === v) ? v : 'custom'; }
  // a change of the layout in edit mode: kept for undo, drawn, saved
  change(fn, keepRedo) {
    if (!this.lay) return;
    this.undoList.push(JSON.stringify(this.lay)); if (this.undoList.length > 80) this.undoList.shift();
    if (!keepRedo) this.redoList = [];
    fn(this.lay);
    this.commit();
  }
  commit() { this.sig = JSON.stringify([this.lay, this.host.catalog().v, this.edit]); this.build(); this.fit(); this.tick(); this.showProps(); this.host.save(cwCopy(this.lay)); }
  undo() { if (!this.undoList.length) return; this.redoList.push(JSON.stringify(this.lay)); this.lay = JSON.parse(this.undoList.pop()); this.commit(); }
  redo() { if (!this.redoList.length) return; this.undoList.push(JSON.stringify(this.lay)); this.lay = JSON.parse(this.redoList.pop()); this.commit(); }
  /* ------------------------------------------------ drawing */
  build() {
    const E = this.el, L = this.lay, cat = this.host.catalog();
    this.root.classList.toggle('cwl-editing', this.edit);
    this.root.classList.toggle('cwl-none', !L);
    if (!L) { E.items.innerHTML = ''; E.svg.innerHTML = E.svg2.innerHTML = ''; return; }
    E.stage.style.width = L.w + 'px'; E.stage.style.height = L.h + 'px'; E.stage.style.background = L.bg || '#0b0f14';
    const order = it => it.kind === 'frame' ? 0 : it.kind === 'text' ? 1 : 2;
    E.items.innerHTML = L.items.slice().sort((a, b) => order(a) - order(b)).map(it => this.itemHtml(it, cat)).join('');
    this.drawLinks();
    this.paintSel();
    this.needShrink = true; this.shrink();
  }
  // a name too long for its button: its font gets smaller (down to 55 %) rather than the name being cut
  // (measured with a running timer shown, so a button does not change when its phase runs)
  shrink() {
    if (!this.needShrink || !this.el.view.clientWidth) return;
    this.needShrink = false;
    const els = [...this.el.items.querySelectorAll('.cwl-code,.cwl-label')];
    els.forEach(el => { const tm = el.querySelector('.cwl-timer'); if (tm) tm.textContent = '● 0:00'; });
    let todo = els.map(el => ({ el, n: el.querySelector('.cwl-name'), f0: parseFloat(el.style.fontSize) || 16, k: 1 })).filter(o => o.n);
    for (let r = 0; r < 9 && todo.length; r++) {
      const over = todo.filter(o => o.n.scrollWidth > o.n.clientWidth + 1 || o.el.scrollHeight > o.el.clientHeight + 1);
      over.forEach(o => { o.k = Math.max(0.55, o.k - 0.06); o.el.style.fontSize = (o.f0 * o.k).toFixed(1) + 'px'; });
      todo = over.filter(o => o.k > 0.55);
    }
    this.tick();
  }
  itemHtml(it, cat) {
    const inf = cwInfo(cat, it), fs = it.fs || (it.kind === 'text' ? 16 : 16), pos = `left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;`;
    if (it.kind === 'frame') return `<div class="cwl-it cwl-frame" data-id="${it.id}" style="${pos}--c:${cwEsc(it.col || '#3ea6ff')};background:${cwHexA(it.col || '#3ea6ff', it.a != null ? it.a : 0.07)}">${it.text ? `<span class="cwl-ftitle">${cwEsc(it.text)}</span>` : ''}<i class="cwl-h"></i></div>`;
    if (it.kind === 'text') return `<div class="cwl-it cwl-text" data-id="${it.id}" style="${pos}font-size:${fs}px;color:${cwEsc(it.tcol || '#c9d6e3')};justify-content:${it.align === 'center' ? 'center' : it.align === 'right' ? 'flex-end' : 'flex-start'};font-weight:${it.bold === false ? 600 : 700}">${cwEsc(it.text || '')}<i class="cwl-h"></i></div>`;
    const col = inf.col, tc = it.tcol || (cwLuma(col) > 0.6 ? '#0b1118' : '#ffffff'), shape = it.shape || (it.kind === 'label' ? 'pill' : 'round');
    const hk = it.hk !== false && inf.hk ? `<span class="cwl-hk">${cwEsc(String(inf.hk).toUpperCase())}</span>` : '';
    const cls = it.kind === 'code' ? 'cwl-code' + (inf.phase ? ' cwl-phase' : '') : 'cwl-label cwl-lk-' + String(it.ref || '').split(':')[0];
    return `<div class="cwl-it ${cls} cwl-s-${shape}${inf.missing ? ' cwl-missing' : ''}${hk ? ' cwl-hk-on' : ''}" data-id="${it.id}"${it.kind === 'code' && cat.codes[it.ref] ? ` title="${cwEsc(codeTimingText(cat.codes[it.ref]))} – right-click: change"` : ''} style="${pos}--c:${cwEsc(col)};--tc:${tc};font-size:${fs}px">
      <span class="cwl-name">${cwEsc(inf.name)}</span>${inf.sub ? `<span class="cwl-sub">${cwEsc(inf.sub)}</span>` : ''}${inf.phase ? `<span class="cwl-timer" data-t="${cwEsc(it.ref)}"></span><span class="cwl-ph">⏱</span>` : ''}${hk}<i class="cwl-h"></i></div>`;
  }
  // the links: lines between the buttons' edges, coloured by kind (only shown while editing)
  drawLinks() {
    const L = this.lay, E = this.el; if (!L) return;
    [E.svg, E.svg2].forEach(v => { v.setAttribute('width', L.w); v.setAttribute('height', L.h); v.setAttribute('viewBox', `0 0 ${L.w} ${L.h}`); });
    if (!this.edit) { E.svg.innerHTML = E.svg2.innerHTML = ''; return; }
    const byId = Object.fromEntries(L.items.map(i => [i.id, i]));
    const edge = (r, tx, ty) => { const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = tx - cx, dy = ty - cy; const k = Math.min(Math.abs(dx) > 1e-6 ? (r.w / 2 + 3) / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? (r.h / 2 + 3) / Math.abs(dy) : 1e9, 1); return [cx + dx * k, cy + dy * k]; };
    const defs = Object.entries(CW_LINKS).map(([k, l]) => `<marker id="cwm-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="${k === 'deactivate' ? 'M8,0 L10,0 L10,10 L8,10 Z M0,2 L8,5 L0,8 Z' : 'M0,0 L10,5 L0,10 Z'}" fill="${l.col}"/></marker>`).join('');
    // the links run under the buttons; those of the selected / pointed-at button (and the selected link) on top
    const focus = new Set([...this.sel, this.hov, this.linkFrom].filter(Boolean));
    let s = `<defs>${defs}</defs>`, top = '';
    (L.links || []).forEach(l => {
      const A = byId[l.a], B = byId[l.b]; if (!A || !B) return;
      const p = edge(A, B.x + B.w / 2, B.y + B.h / 2), q = edge(B, A.x + A.w / 2, A.y + A.h / 2), col = CW_LINKS[l.type].col, on = this.selLink === l.id, hot = on || focus.has(l.a) || focus.has(l.b);
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = -(q[1] - p[1]), ny = q[0] - p[0], nl = Math.hypot(nx, ny) || 1, bend = 14;
      const d = `M${p[0].toFixed(1)},${p[1].toFixed(1)} Q${(mx + nx / nl * bend).toFixed(1)},${(my + ny / nl * bend).toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`;
      const line = (w, op) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${l.type === 'exclusive' ? 'stroke-dasharray="7 5" marker-start="url(#cwm-exclusive)"' : ''} marker-end="url(#cwm-${l.type})" opacity="${op}" pointer-events="none"/>`;
      s += `<path d="${d}" class="cwl-lhit" data-lk="${l.id}"/>` + (hot ? '' : line(2.2, focus.size ? 0.3 : 0.75));
      if (hot) top += (on ? `<path d="${d}" fill="none" stroke="#fff" stroke-width="8" opacity=".35" pointer-events="none"/>` : '') + line(on ? 4 : 3, 1);
    });
    if (this.linkFrom && byId[this.linkFrom] && this.cursor) { const A = byId[this.linkFrom], p = edge(A, this.cursor[0], this.cursor[1]); top += `<line x1="${p[0]}" y1="${p[1]}" x2="${this.cursor[0]}" y2="${this.cursor[1]}" stroke="${CW_LINKS[this.linkType].col}" stroke-width="2.5" stroke-dasharray="4 4" pointer-events="none"/>`; }
    E.svg.innerHTML = s; E.svg2.innerHTML = top;
  }
  fit() {
    const L = this.lay, E = this.el; if (!L) return;
    if (this.needShrink) this.shrink();
    // in the window of its own, edit mode keeps the right side for the properties
    const pw = this.host.mode === 'popout' && this.edit && !E.props.classList.contains('hidden') ? (E.props.offsetWidth || 270) + 24 : 0;
    const vw = Math.max(200, (E.view.clientWidth || 300) - pw), vh = E.view.clientHeight || 300;
    const s = this.host.mode === 'popout' ? Math.min(vw / L.w, vh / L.h) : Math.min(1.25, vw / L.w);
    this.scale = Math.max(0.1, s);
    E.stage.style.transform = `scale(${this.scale})`;
    E.stage.style.left = this.host.mode === 'popout' ? Math.max(0, (vw - L.w * this.scale) / 2) + 'px' : '0px';
    E.stage.style.top = this.host.mode === 'popout' ? Math.max(0, (vh - L.h * this.scale) / 2) + 'px' : '0px';
    if (this.host.mode !== 'popout') E.view.style.height = Math.ceil(L.h * this.scale) + 'px';
  }
  // the moving parts: running phases (and their time), labels of the tag the labels go to, the team for new tags
  tick() {
    if (!this.lay) return;
    const st = this.host.state() || {}, run = st.running || {}, on = st.on || {}, now = typeof st.now === 'function' ? st.now() : st.now || 0;
    this.el.items.querySelectorAll('.cwl-code').forEach(el => {
      const it = this.item(el.dataset.id); if (!it) return;
      const r = run[it.ref]; el.classList.toggle('cwl-run', r != null);
      const tm = el.querySelector('.cwl-timer'); if (tm) tm.textContent = r != null ? '● ' + cwFmt(now - r) : '';
    });
    this.el.items.querySelectorAll('.cwl-label').forEach(el => { const it = this.item(el.dataset.id); if (it) el.classList.toggle('cwl-on', !!on[it.ref]); });
    if (this.host.mode === 'popout') this.el.status.textContent = st.target ? 'Labels go to: ' + st.target : '';
  }
  flash(id) { const el = this.el.items.querySelector(`[data-id="${id}"]`); if (!el) return; el.classList.remove('cwl-flash'); void el.offsetWidth; el.classList.add('cwl-flash'); setTimeout(() => el.classList.remove('cwl-flash'), 260); }
  item(id) { return this.lay && this.lay.items.find(i => i.id === id); }
  /* ------------------------------------------------ edit mode */
  setEdit(on) {
    if (!this.lay && on) return;
    this.edit = !!on; this.linkType = null; this.linkFrom = null; this.sel.clear(); this.selLink = null;
    this.el.ebar.classList.toggle('hidden', !this.edit); this.el.edit.classList.toggle('on', this.edit);
    this.el.pick.classList.add('hidden'); this.hint(this.edit ? 'Edit mode – drag buttons to move them, the corner to resize; ＋ adds buttons; a link: choose its kind, click one button, then the other. Ctrl+Z undoes.' : '');
    this.el.props.classList.toggle('hidden', !this.edit);
    this.hov = null; this.sig = ''; this.refresh(true); this.showProps();
  }
  hint(t) { this.el.hint.textContent = t || ''; this.el.hint.classList.toggle('hidden', !t); }
  setLinkTool(k) {
    this.linkType = k; this.linkFrom = null;
    this.el.ebar.querySelectorAll('[data-link]').forEach(b => b.classList.toggle('on', b.dataset.link === k));
    this.hint(k ? `${CW_LINKS[k].icon} ${CW_LINKS[k].name} link – ${CW_LINKS[k].hint}. Click the first button.` : 'Edit mode – drag buttons to move them, the corner to resize; ＋ adds buttons. Ctrl+Z undoes.');
    this.drawLinks();
  }
  pt(e) { const r = this.el.stage.getBoundingClientRect(); return [(e.clientX - r.left) / this.scale, (e.clientY - r.top) / this.scale]; }
  down(e) {
    if (e.button !== 0) return;
    // a text box keeps the keys otherwise (the press does not take the focus): hotkeys work again after a click here
    const ae = this.root.ownerDocument.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) ae.blur();
    const el = e.target.closest('.cwl-it'), it = el && this.item(el.dataset.id);
    if (!this.edit) {
      if (it && (it.kind === 'code' || it.kind === 'label')) { e.preventDefault(); this.flash(it.id); this.host.press(it.id); }
      return;
    }
    e.preventDefault(); this.el.pick.classList.add('hidden');
    const p = this.pt(e);
    if (this.linkType) {
      if (!it || it.kind === 'frame' || it.kind === 'text') return;
      if (!this.linkFrom) { this.linkFrom = it.id; this.cursor = p; this.hint(`${CW_LINKS[this.linkType].icon} Now click the button it ${this.linkType === 'activate' ? 'presses' : this.linkType === 'exclusive' ? 'excludes' : 'stops'}. (Esc = stop linking)`); this.paintSel(); this.drawLinks(); return; }
      if (this.linkFrom === it.id) return;
      const a = this.linkFrom, b = it.id, type = this.linkType;
      const dup = (this.lay.links || []).some(l => l.type === type && ((l.a === a && l.b === b) || (type === 'exclusive' && l.a === b && l.b === a)));
      if (!dup) this.change(L => { L.links = L.links || []; L.links.push({ id: cwUid(), type, a, b }); });
      this.linkFrom = null; this.cursor = null; this.setLinkTool(type);
      return;
    }
    this.selLink = null;
    if (!it) { if (!e.shiftKey) this.sel.clear(); this.drag = { band: true, p0: p, p1: p, add: new Set(this.sel) }; this.paintSel(); this.showProps(); return; }
    if (e.shiftKey) { if (this.sel.has(it.id)) this.sel.delete(it.id); else this.sel.add(it.id); }
    else if (!this.sel.has(it.id)) { this.sel.clear(); this.sel.add(it.id); }
    const resize = e.target.classList.contains('cwl-h');
    this.drag = { p0: p, resize: resize ? it.id : null, before: JSON.stringify(this.lay), start: Object.fromEntries(this.lay.items.filter(i => this.sel.has(i.id) || (resize && i.id === it.id)).map(i => [i.id, { x: i.x, y: i.y, w: i.w, h: i.h }])), moved: false };
    // a frame drags the buttons standing on it along
    if (!resize && it.kind === 'frame' && this.sel.size === 1) this.lay.items.forEach(i => { if (i !== it && i.x >= it.x && i.y >= it.y && i.x + i.w <= it.x + it.w && i.y + i.h <= it.y + it.h) this.drag.start[i.id] = { x: i.x, y: i.y, w: i.w, h: i.h }; });
    this.paintSel(); this.showProps();
  }
  move(e) {
    if (this.linkFrom && this.edit) { this.cursor = this.pt(e); this.drawLinks(); }
    const d = this.drag; if (!d) return;
    const p = this.pt(e), g = this.snap && !e.altKey ? 8 : 1, sn = v => Math.round(v / g) * g;
    if (d.band) {
      d.p1 = p; const x0 = Math.min(d.p0[0], p[0]), y0 = Math.min(d.p0[1], p[1]), x1 = Math.max(d.p0[0], p[0]), y1 = Math.max(d.p0[1], p[1]);
      Object.assign(this.el.band.style, { left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px' }); this.el.band.classList.remove('hidden');
      this.sel = new Set(d.add); this.lay.items.forEach(i => { if (i.x < x1 && i.x + i.w > x0 && i.y < y1 && i.y + i.h > y0 && i.kind !== 'frame') this.sel.add(i.id); });
      this.paintSel(); return;
    }
    const dx = p[0] - d.p0[0], dy = p[1] - d.p0[1]; if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    if (d.resize) { const it = this.item(d.resize), s = d.start[d.resize]; it.w = Math.max(24, sn(s.x + s.w + dx) - s.x); it.h = Math.max(18, sn(s.y + s.h + dy) - s.y); }
    else Object.entries(d.start).forEach(([id, s]) => { const it = this.item(id); it.x = cwClamp(sn(s.x + dx), -it.w + 10, this.lay.w - 10); it.y = cwClamp(sn(s.y + dy), -it.h + 10, this.lay.h - 10); });
    // move the elements themselves (quick), redraw the links
    Object.keys(d.start).forEach(id => { const it = this.item(id), el = this.el.items.querySelector(`[data-id="${id}"]`); if (el) Object.assign(el.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px' }); });
    this.drawLinks();
  }
  up() {
    const d = this.drag; this.drag = null; if (!d) return;
    if (d.band) { this.el.band.classList.add('hidden'); this.showProps(); return; }
    if (!d.moved) return;
    this.undoList.push(d.before); this.redoList = [];
    this.commit();
  }
  paintSel() {
    this.el.items.querySelectorAll('.cwl-it').forEach(el => { el.classList.toggle('cwl-sel', this.sel.has(el.dataset.id)); el.classList.toggle('cwl-from', this.linkFrom === el.dataset.id); });
  }
  /* ------------------------------------------------ adding, removing, copying */
  add(kind) {
    if (kind === 'code' || kind === 'label') { this.showPick(kind); return; }
    const w = kind === 'frame' ? 300 : 220, h = kind === 'frame' ? 180 : 32, at = cwFreeSpot(this.lay, w, h);
    const it = kind === 'frame' ? { id: cwUid(), kind, text: 'Group', x: at.x, y: at.y, w, h, col: '#3ea6ff', a: 0.07 } : { id: cwUid(), kind, text: 'TITLE', x: at.x, y: at.y, w, h, fs: 18, tcol: '#c9d6e3', align: 'left' };
    this.change(L => L.items.push(it)); this.sel = new Set([it.id]); this.paintSel(); this.showProps();
  }
  addRef(kind, ref) {
    const cat = this.host.catalog(), w = kind === 'code' ? 150 : 120, h = kind === 'code' ? 56 : 40, at = cwFreeSpot(this.lay, w, h);
    const it = { id: cwUid(), kind, ref, x: at.x, y: at.y, w, h, fs: kind === 'code' ? 17 : 15, shape: kind === 'code' ? 'round' : 'pill' };
    void cat; this.change(L => L.items.push(it)); this.sel = new Set([it.id]); this.paintSel(); this.showProps(); return it;
  }
  removeSel() {
    if (this.selLink) { const id = this.selLink; this.selLink = null; this.change(L => { L.links = (L.links || []).filter(l => l.id !== id); }); return; }
    if (!this.sel.size) return;
    const ids = new Set(this.sel); this.sel.clear();
    this.change(L => { L.items = L.items.filter(i => !ids.has(i.id)); L.links = (L.links || []).filter(l => !ids.has(l.a) && !ids.has(l.b)); });
  }
  copy() { if (!this.sel.size) return; const ids = this.sel; this.clip = { items: cwCopy(this.lay.items.filter(i => ids.has(i.id))), links: cwCopy((this.lay.links || []).filter(l => ids.has(l.a) && ids.has(l.b))) }; }
  paste(off = 24) {
    if (!this.clip) return;
    const map = {}, items = this.clip.items.map(i => { const n = Object.assign(cwCopy(i), { id: cwUid(), x: i.x + off, y: i.y + off }); map[i.id] = n.id; return n; });
    const links = this.clip.links.map(l => Object.assign(cwCopy(l), { id: cwUid(), a: map[l.a], b: map[l.b] }));
    this.change(L => { L.items.push(...items); L.links = (L.links || []).concat(links); });
    this.sel = new Set(items.map(i => i.id)); this.clip = { items: cwCopy(items), links: cwCopy(links) }; this.paintSel(); this.showProps();
  }
  duplicate() { const keep = this.clip; this.copy(); this.paste(16); this.clip = keep; }
  /* ------------------------------------------------ pickers: which code / label a new button is */
  showPick(kind) {
    const cat = this.host.catalog(), P = this.el.pick, on = new Set(this.lay.items.filter(i => i.kind === kind).map(i => i.ref));
    let h = `<div class="cwl-phd"><b>${kind === 'code' ? '＋ Code button' : '＋ Label button'}</b><input class="cwl-search" placeholder="search…"><button class="cwl-b" data-pk="close">✕</button></div><div class="cwl-plist">`;
    if (kind === 'code') {
      h += `<div class="cwl-pnew"><b>New code</b> <input data-nf="name" placeholder="name, e.g. Press trigger"> <select data-nf="type"><option value="instant">● moment</option><option value="duration">⏯ continuous (on / off)</option></select> <input data-nf="lead" type="number" min="0" step="any" value="3" title="Seconds before the click" style="width:46px"> s before <input data-nf="lag" type="number" min="0" step="any" value="3" title="Seconds after the click (continuous: after the click that stops it)" style="width:46px"> s after
        <input data-nf="color" type="color" value="#3ea6ff"> <input data-nf="hotkey" maxlength="1" placeholder="key" style="width:44px"> <button class="cwl-b" data-pk="newcode">＋ Make it</button></div>`;
      (cat.lists.codes || []).forEach(g => { h += `<div class="cwl-pg">${cwEsc(g.title)}</div>` + g.ids.map(id => { const c = cat.codes[id]; return `<button class="cwl-pi${on.has(id) ? ' cwl-has' : ''}" data-pk="code" data-ref="${cwEsc(id)}" style="--c:${cwEsc(c.color || '#3ea6ff')}">${cwEsc(c.name)}${c.type === 'duration' ? ' ⏱' : ''}${c.hotkey ? ` <small>${cwEsc(c.hotkey)}</small>` : ''}</button>`; }).join(''); });
    } else {
      h += `<div class="cwl-pnew"><b>New label</b> <input data-nf="group" placeholder="group, e.g. Pressing" list="cwl-groups"> <datalist id="cwl-groups">${(cat.lists.groups || []).map(g => `<option value="${cwEsc(g)}">`).join('')}</datalist> <input data-nf="lname" placeholder="label, e.g. Trap"> <button class="cwl-b" data-pk="newlabel">＋ Make it</button></div>`;
      (cat.lists.labels || []).forEach(g => { h += `<div class="cwl-pg">${cwEsc(g.title)}</div>` + g.refs.map(r => { const l = cat.labels[r]; return `<button class="cwl-pi${on.has(r) ? ' cwl-has' : ''}" data-pk="label" data-ref="${cwEsc(r)}" style="--c:${cwEsc(l.color || '#8b97a5')}">${cwEsc(l.name)}${l.hotkey ? ` <small>${cwEsc(l.hotkey)}</small>` : ''}</button>`; }).join(''); });
    }
    P.innerHTML = h + '</div>'; P.classList.remove('hidden'); P.dataset.kind = kind;
    const s = P.querySelector('.cwl-search'); if (s) s.focus();
  }
  filterPick(q) { q = q.toLowerCase(); this.el.pick.querySelectorAll('.cwl-pi').forEach(b => { b.style.display = !q || b.textContent.toLowerCase().includes(q) ? '' : 'none'; }); }
  async pickClick(e) {
    const b = e.target.closest('[data-pk]'); if (!b) return;
    const P = this.el.pick, k = b.dataset.pk, f = n => (P.querySelector(`[data-nf="${n}"]`) || {}).value || '';
    if (k === 'close') { P.classList.add('hidden'); return; }
    if (k === 'code' || k === 'label') { this.addRef(k, b.dataset.ref); P.classList.add('hidden'); return; }
    if (k === 'newcode') {
      if (!f('name').trim()) return;
      const id = await this.host.cmd('newCode', { name: f('name').trim(), type: f('type'), lead: f('lead'), lag: f('lag'), color: f('color'), hotkey: f('hotkey').trim().toUpperCase() });
      if (id) { await this.waitCatalog(c => c.codes[id]); this.addRef('code', id); } P.classList.add('hidden'); return;
    }
    if (k === 'newlabel') {
      if (!f('lname').trim()) return;
      const ref = await this.host.cmd('newLabel', { group: f('group').trim() || 'Labels', name: f('lname').trim() });
      if (ref) { await this.waitCatalog(c => c.labels[ref]); this.addRef('label', ref); } P.classList.add('hidden');
    }
  }
  // (in its own window the catalog comes back a moment after a new code / label is made)
  waitCatalog(ok) { return new Promise(r => { let n = 0; const t = () => { if (ok(this.host.catalog()) || ++n > 40) r(); else setTimeout(t, 50); }; t(); }); }
  /* ------------------------------------------------ properties of the selected */
  showProps() {
    const P = this.el.props; if (!this.edit || !this.lay) { P.classList.add('hidden'); return; }
    P.classList.remove('hidden');
    const cat = this.host.catalog(), L = this.lay;
    if (this.selLink) {
      const l = (L.links || []).find(x => x.id === this.selLink); if (!l) { P.innerHTML = ''; return; }
      const nm = id => { const it = this.item(id); return it ? cwInfo(cat, it).name : '?'; };
      P.innerHTML = `<div class="cwl-pt">${CW_LINKS[l.type].icon} ${CW_LINKS[l.type].name} link</div><p>${cwEsc(nm(l.a))} ${CW_LINKS[l.type].icon} ${cwEsc(nm(l.b))}</p><p class="cwl-mut">${cwEsc(CW_LINKS[l.type].hint)}.</p><button class="cwl-b" data-pa="dellink">🗑 Delete the link</button>`;
      return;
    }
    const sel = L.items.filter(i => this.sel.has(i.id));
    if (!sel.length) {
      P.innerHTML = `<div class="cwl-pt">${cwEsc(L.name)}</div><label>Name <input data-p="lname" value="${cwEsc(L.name)}"></label><label>Background <input type="color" data-p="lbg" value="${cwEsc(L.bg || '#0b0f14')}"></label>
        <p class="cwl-mut">${L.items.filter(i => i.kind === 'code').length} code buttons · ${L.items.filter(i => i.kind === 'label').length} label buttons · ${(L.links || []).length} links</p>
        <p class="cwl-mut">Click a button to change it; drag across the empty space to select several. Links: ⟶ green activation, ⟷ red exclusive, ⊣ orange deactivation.</p>`;
      return;
    }
    if (sel.length > 1) {
      P.innerHTML = `<div class="cwl-pt">${sel.length} selected</div>
        <div class="cwl-row"><button class="cwl-b" data-pa="align" data-v="left">⫷ left</button><button class="cwl-b" data-pa="align" data-v="top">⫠ top</button><button class="cwl-b" data-pa="align" data-v="size">▭ same size</button></div>
        <div class="cwl-row"><button class="cwl-b" data-pa="spread" data-v="x">↔ spread</button><button class="cwl-b" data-pa="spread" data-v="y">↕ spread</button></div>
        <label>Colour <input type="color" data-p="col" value="${cwEsc(sel[0].col || cwInfo(cat, sel[0]).col || '#3ea6ff')}"></label>
        <label>Text size <input type="number" min="8" max="72" data-p="fs" value="${sel[0].fs || 16}"></label>`;
      return;
    }
    const it = sel[0], inf = cwInfo(cat, it), links = (L.links || []).filter(l => l.a === it.id || l.b === it.id);
    let h = `<div class="cwl-pt">${cwEsc(CW_KINDS[it.kind])}</div>`;
    if (it.kind === 'code') h += `<label>Code <select data-p="ref">${(cat.lists.codes || []).map(g => `<optgroup label="${cwEsc(g.title)}">${g.ids.map(id => `<option value="${cwEsc(id)}" ${id === it.ref ? 'selected' : ''}>${cwEsc(cat.codes[id].name)}${cat.codes[id].type === 'duration' ? ' ⏱' : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>
      ${cat.codes[it.ref] ? `<div class="cwl-tbox" data-tc="${cwEsc(it.ref)}">${cwTimingHtml(cat.codes[it.ref])}</div>` : ''}`;
    if (it.kind === 'label') h += `<label>Label <select data-p="ref">${(cat.lists.labels || []).map(g => `<optgroup label="${cwEsc(g.title)}">${g.refs.map(r => `<option value="${cwEsc(r)}" ${r === it.ref ? 'selected' : ''}>${cwEsc(cat.labels[r].name)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
    if (it.kind === 'code' || it.kind === 'label') h += `<label>Text <input data-p="text" value="${cwEsc(it.text || '')}" placeholder="${cwEsc(inf.name)}"></label>
      <label>Colour <input type="color" data-p="col" value="${cwEsc(inf.col)}"> <button class="cwl-b" data-pa="nocol" title="Back to the code's own colour">↺</button></label>
      <label>Shape <select data-p="shape">${CW_SHAPES.map(([k, n]) => `<option value="${k}" ${(it.shape || (it.kind === 'label' ? 'pill' : 'round')) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Text size <input type="number" min="8" max="72" data-p="fs" value="${it.fs || 16}"></label>
      <label class="cwl-chk"><input type="checkbox" data-p="hk" ${it.hk !== false ? 'checked' : ''}> show the hotkey</label>`;
    if (it.kind === 'text') h += `<label>Text <input data-p="text" value="${cwEsc(it.text || '')}"></label><label>Size <input type="number" min="8" max="96" data-p="fs" value="${it.fs || 16}"></label>
      <label>Colour <input type="color" data-p="tcol" value="${cwEsc(it.tcol || '#c9d6e3')}"></label><label>Align <select data-p="align">${['left', 'center', 'right'].map(a => `<option ${a === (it.align || 'left') ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`;
    if (it.kind === 'frame') h += `<label>Title <input data-p="text" value="${cwEsc(it.text || '')}"></label><label>Colour <input type="color" data-p="col" value="${cwEsc(it.col || '#3ea6ff')}"></label>
      <label>Fill <input type="range" min="0" max="0.4" step="0.01" data-p="a" value="${it.a != null ? it.a : 0.07}"></label>`;
    h += `<div class="cwl-row cwl-xy">${['x', 'y', 'w', 'h'].map(k => `<label>${k.toUpperCase()} <input type="number" data-p="${k}" value="${Math.round(it[k])}"></label>`).join('')}</div>`;
    if (it.kind === 'code' || it.kind === 'label') {
      h += `<div class="cwl-pt2">Links</div>` + (links.length ? links.map(l => { const o = this.item(l.a === it.id ? l.b : l.a); const dir = l.type === 'exclusive' ? '⟷' : l.a === it.id ? CW_LINKS[l.type].icon : '⟵'; return `<div class="cwl-lrow" style="--lc:${CW_LINKS[l.type].col}"><span>${dir} ${cwEsc(o ? cwInfo(cat, o).name : '?')}</span><small>${CW_LINKS[l.type].name}</small><button class="cwl-b" data-pa="unlink" data-v="${l.id}">✕</button></div>`; }).join('') : '<p class="cwl-mut">none – choose a link kind above, then click this button and another one.</p>');
    }
    P.innerHTML = h;
  }
  propInput(e, final) {
    const k = e.target.dataset.p; if (!k) return;
    let v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (['fs', 'x', 'y', 'w', 'h', 'a'].includes(k)) { v = Number(v); if (!Number.isFinite(v)) return; }
    const apply = L => {
      if (k === 'lname') { L.name = v || L.name; return; }
      if (k === 'lbg') { L.bg = v; return; }
      L.items.forEach(i => { if (!this.sel.has(i.id)) return; if (k === 'hk') i.hk = v; else i[k] = v; });
    };
    // typing, dragging a colour or a slider: shown at once; kept (one undo step, saved) when the field is left
    if (!this.typing) this.typing = JSON.stringify(this.lay);
    apply(this.lay);
    if (!final) { this.build(); this.fit(); this.tick(); return; }
    this.undoList.push(this.typing); this.typing = null; this.redoList = []; this.commit();
  }
  // 5.1: the timing of a code – in the properties and in the small window of the right button
  showTiming(ref, el) {
    const c = this.host.catalog().codes[ref], T = this.el.tm; if (!c) return;
    T.innerHTML = `<div class="cwl-pt">⏱ ${cwEsc(c.name)}</div><div class="cwl-tbox" data-tc="${cwEsc(ref)}">${cwTimingHtml(c)}</div><div class="cwl-row"><button class="cwl-b" data-tb="ok">✓ Done</button>${this.host.mode === 'popout' ? '' : '<button class="cwl-b" data-tb="all">All tags…</button>'}</div>`;
    T.classList.remove('hidden'); T.style.left = T.style.top = '0px';
    const r = el.getBoundingClientRect(), b = T.getBoundingClientRect(), doc = this.root.ownerDocument.documentElement;
    T.style.left = Math.max(6, Math.min(r.left, doc.clientWidth - b.width - 6)) + 'px'; T.style.top = (r.bottom + b.height + 8 < doc.clientHeight ? r.bottom + 4 : Math.max(6, r.top - b.height - 4)) + 'px';
  }
  async timingInput(e) {
    const k = e.target.dataset.tm, box = k && e.target.closest('[data-tc]'); if (!box) return; e.stopPropagation();
    const v = n => box.querySelector(`[data-tm="${n}"]`).value, c = { type: v('type'), lead: Math.max(0, Number(v('lead')) || 0), lag: Math.max(0, Number(v('lag')) || 0) };
    if (k === 'type') c.lag = c.type === 'duration' ? 0 : c.lead || 3;   // continuous ends at the click; a moment gets as much after it as before
    const ok = await this.host.cmd('timing', Object.assign({ id: box.dataset.tc }, c));
    if (box.isConnected) box.innerHTML = cwTimingHtml(ok ? c : this.host.catalog().codes[box.dataset.tc] || c);
  }
  propAction(a, v) {
    const sel = this.lay.items.filter(i => this.sel.has(i.id));
    if (a === 'dellink' && this.selLink) { const id = this.selLink; this.selLink = null; this.change(L => { L.links = L.links.filter(l => l.id !== id); }); }
    if (a === 'unlink') this.change(L => { L.links = L.links.filter(l => l.id !== v); });
    if (a === 'nocol') this.change(L => L.items.forEach(i => { if (this.sel.has(i.id)) delete i.col; }));
    if (a === 'align' && sel.length > 1) this.change(() => { const f = sel[0]; sel.forEach(i => { if (v === 'left') i.x = f.x; if (v === 'top') i.y = f.y; if (v === 'size') { i.w = f.w; i.h = f.h; } }); });
    if (a === 'spread' && sel.length > 2) this.change(() => {
      const k = v === 'x' ? 'x' : 'y', s = v === 'x' ? 'w' : 'h', o = sel.slice().sort((p, q) => p[k] - q[k]), a0 = o[0][k], a1 = o[o.length - 1][k] + o[o.length - 1][s];
      const tot = o.reduce((m, i) => m + i[s], 0), gap = (a1 - a0 - tot) / (o.length - 1); let at = a0; o.forEach(i => { i[k] = Math.round(at); at += i[s] + gap; });
    });
  }
  /* ------------------------------------------------ windows (templates) */
  async menuCmd(c) {
    const W = this.root.ownerDocument.defaultView;
    if (c === 'rename') { const n = await this.host.cmd('ask', { title: 'Rename the code window', label: 'Name:', value: this.lay ? this.lay.name : '' }); if (n) this.host.cmd('rename', { name: n }); return; }
    if (c === 'delete') { const ok = await this.host.cmd('confirm', { text: `Delete the code window “${this.lay ? this.lay.name : ''}”? (Its codes and tags stay.)` }); if (ok) this.host.cmd('delete', {}); return; }
    if (c === 'new') { const n = await this.host.cmd('ask', { title: 'New code window', label: 'Name:', value: 'New window' }); if (n) this.host.cmd('new', { name: n }); return; }
    void W; this.host.cmd(c, {});
  }
}
