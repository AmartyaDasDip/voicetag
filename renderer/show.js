/* TACTIQ ANALYST – 🎤 Show mode (5.0): the picture over the whole screen and a dock of tools, as the presenter's touch
   screen on TV. One click (or touch) on a player and his graphic comes in there and then, animated, and follows him
   when the video goes on; drag for arrows, circles and the ✏ pen, which writes on the grass in perspective. Graphics
   made here are for the moment: they leave after a few seconds, or with 🧹 – at the end you are asked whether to keep
   them in the project. With a playlist the title cards and sweeps run too, and each clip can wait for you at its end.
   Keys: 1–9, 0 tools · Space play · ← → a second (with Shift a frame) · N / P clip · C clear · Z take back · L laser ·
   H hide the dock · Esc out. */
'use strict';
const Show = { on: false, tool: 'ring', stay: 6, sec: 6, wait: true, laser: [], idle: 0, was: null, hover: null, dock: true, keepOpen: false };
const SHOW_TOOLS = [
  ['ring', '◎', 'Ring', '1'], ['spot', '🔦', 'Spotlight', '2'], ['label', '🏷', 'Name', '3'], ['card', '🪪', 'Card', '4'], ['link', '🔗', 'Link', '5'], ['trail', '💫', 'Trail', ''],
  null, ['arrow', '↗', 'Arrow', '6'], ['pen', '✏', 'Pen', '7'], ['zone:ellipse', '○', 'Circle', '8'], ['zone:rect', '▭', 'Area', ''],
  null, ['shape', '⬟', 'Shape', '9'], ['units', '☰', 'Units', ''], ['marking', '🤝', 'Marking', ''], ['offside', '⇥', 'Offside', ''], ['zoom', '🔍', 'Closer', '0'], ['auto', '🪄', 'Auto', 'W'],
  null, ['laser', '🔴', 'Laser', 'L'], ['hand', '👆', 'Hand', '`']
];
const SHOW_COLS = ['#ffd23b', '#ffffff', '#ff4757', '#2f9bff', '#2ee58a', '#ff8c1a'];
const showLive = () => (TR.anns || []).filter(a => a.live);

/* ---------------------------------------------------------------- the dock */
const showEl = (() => { const d = document.createElement('div'); d.id = 'showDock'; d.className = 'hidden'; $('#videoWrap').appendChild(d); return d; })();
function showRender() {
  showEl.innerHTML = `<div class="srow stools">${SHOW_TOOLS.map(x => !x ? '<span class="ssep"></span>' : `<button data-st="${x[0]}" class="${Show.tool === x[0] ? 'on' : ''}" title="${esc(x[2])}${x[3] ? ` (${x[3]})` : ''}"><span>${x[1]}</span><i>${esc(x[2])}</i>${x[3] ? `<kbd>${x[3]}</kbd>` : ''}</button>`).join('')}</div>
    <div class="srow sbar"><button data-sa="prev" title="Previous clip (P)">⏮</button><button data-sa="back" title="A second back (←)">⏪</button><button data-sa="play" class="splay" title="Play / pause (Space)">▶</button><button data-sa="fwd" title="A second on (→)">⏩</button><button data-sa="next" title="Next clip (N)">⏭</button>
      <select data-ss="speed" title="Speed">${[0.25, 0.5, 0.75, 1].map(v => `<option value="${v}" ${Math.abs(video.playbackRate - v) < 0.01 ? 'selected' : ''}>${v === 1 ? '1×' : v === 0.25 ? '¼×' : v === 0.5 ? '½×' : '¾×'}</option>`).join('')}</select>
      <input type="range" id="showSeek" min="0" max="1000" value="0" title="Where in the clip / the video"><span id="showTime"></span>
      <span class="scols">${SHOW_COLS.map(c => `<b data-sc="${c}" class="${Ann.color === c ? 'on' : ''}" style="background:${c}"></b>`).join('')}</span>
      <label class="sstay" title="How long a graphic stays when the video goes on – any number of seconds">stays <input type="number" data-ss="stay" min="0.5" max="600" step="any" value="${Show.stay || Show.sec}" ${Show.stay ? '' : 'disabled'}> s</label><button data-sa="ever" class="${Show.stay ? '' : 'on'}" title="A graphic stays until you clear it">∞</button>
      <button data-sa="wait" class="${Show.wait ? 'on' : ''}" title="Playlist: stop at the end of each clip until you go on">⏸ wait</button><button data-sa="undo" title="Take the last graphic back (Z)">↶</button><button data-sa="clear" title="All graphics out (C)">🧹 Clear</button><button data-sa="exit" title="Leave the show (Esc)">✕</button></div>`;
  showTick();
}
function showTick() {
  if (!Show.on) return; const c = PL.active && PL.queue[PL.idx], a = c ? c.start : 0, b = c ? c.end : video.duration || 1, s = $('#showSeek'); if (s && document.activeElement !== s) s.value = String(Math.round(clamp((video.currentTime - a) / Math.max(0.1, b - a), 0, 1) * 1000));
  const t = $('#showTime'); if (t) t.textContent = matchClock(video.currentTime) || fmtTime(video.currentTime); const p = showEl.querySelector('[data-sa=play]'); if (p) p.textContent = PL.hold ? '⏭' : video.paused ? '▶' : '⏸';
}
// how much of the picture (H pixels high) the dock covers at the bottom: a caption stands above it
function showDockH(H) { if (!Show.on || Ann.exporting || document.body.classList.contains('showhide')) return 0; const d = showEl.getBoundingClientRect(), v = annView.getBoundingClientRect(); return d.height && v.height ? clamp((v.bottom - d.top) / v.height, 0, 0.4) * H : 0; }
// the dock goes when the mouse rests while the video plays, and comes back with it
function showWake() { Show.idle = performance.now(); document.body.classList.remove('showidle'); }
setInterval(() => { if (Show.on && !video.paused && performance.now() - Show.idle > 2600 && !showEl.matches(':hover')) document.body.classList.add('showidle'); }, 400);

/* ---------------------------------------------------------------- in and out */
function showOpen(o = {}) {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return; } if (Show.on) return;
  if (typeof BRD !== 'undefined' && BRD.on) { toast('Close the tactic board first', 'info'); return; }
  if (typeof Draw !== 'undefined' && Draw.editing) Draw.close();
  Show.was = { ann: Ann.on, color: Ann.color, rate: video.playbackRate, trk: typeof TR !== 'undefined' && TR.on, tab: null }; if (Show.was.trk) { TR.on = false; if (typeof paintTracking === 'function') paintTracking(true); }
  Show.on = true; Show.keep = null; document.body.classList.add('showmode'); showEl.classList.remove('hidden'); if (!Ann.on) annOpen();
  if (!o.noFull && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().then(() => { Show.full = true; }).catch(() => { /* the window is enough */ });
  showTool(TR.tracks.some(k => k.kind === 'player' && k.points.length) ? 'ring' : 'arrow'); showWake(); showRender(); requestAnimationFrame(() => { annPlace(); paintAnnotations(); });
}
async function showClose() {
  if (!Show.on) return; Show.on = false; const live = showLive();
  document.body.classList.remove('showmode', 'showidle', 'showlaser'); showEl.classList.add('hidden'); Show.laser = []; showLaser(); Show.hover = null; PL.hold = false; if (PL.active) plStop();
  if (document.fullscreenElement) { Show.full = false; document.exitFullscreen().catch(() => {}); } video.playbackRate = Show.was.rate; annSetColour(Show.was.color); annSetTool(null); if (!Show.was.ann) annClose(); if (Show.was.trk) { TR.on = true; if (typeof paintTracking === 'function') paintTracking(true); }
  if (live.length) {
    let keep = false; await Dlg.open('🎤 Show finished', `<p>You made <b>${live.length}</b> graphic${live.length > 1 ? 's' : ''} in the show: ${esc([...new Set(live.map(a => ANN_TYPES[a.type].name))].join(', '))}.</p><p class="muted small">Kept graphics stay in the project at the moments where you made them – in the video, in 🎬 and in the clips you export.</p>`, [{ label: 'Throw them away', value: 'no' }, { label: 'Keep them', primary: true, value: 'yes', onClick: () => { keep = true; } }]);
    if (keep) { TR.anns = TR.anns.filter(a => !a.live); checkpoint(); live.forEach(a => { delete a.live; delete a.from; if ((!Show.stay && a.t1 - a.t0 > 60) || a.t1 <= a.t0) a.t1 = Math.round(Math.min(video.duration || 1e9, a.t0 + 6) * 1000) / 1000; TR.anns.push(a); }); } else TR.anns = (TR.anns || []).filter(a => !a.live);
    annChanged();
  }
  requestAnimationFrame(() => { annPlace(); paintAnnotations(); HOOKS.render.forEach(f => { try { f('resize'); } catch (e) { /* ignore */ } }); });
}
document.addEventListener('fullscreenchange', () => { if (Show.on && Show.full && !document.fullscreenElement) { Show.full = false; showClose(); } });

/* ---------------------------------------------------------------- tools */
function showTool(id) {
  if (id === 'auto') { mmShow(); return; }   // 🪄 what stands out here comes in at once (moments.js)
  Show.tool = id; Show.laser = []; showLaser(); const paused = video.paused;
  if (id === 'hand' || id === 'laser') { if (Ann.tool) annSetTool(null); } else if (id.startsWith('zone:')) { Ann.tool = null; annSetZoneShape(id.slice(5)); } else if (Ann.tool !== id) annSetTool(id);
  if (!paused && (id === 'laser' || id === 'hand')) video.play().catch(() => {});
  document.body.classList.toggle('showlaser', id === 'laser'); showEl.querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === id));
}
// a graphic made in the show: for the moment, staying as long as chosen (called by annAdd)
function showAdded(a) {
  a.live = true; const end = video.duration || a.t0 + 3600; a.t1 = Math.round((Show.stay ? Math.min(end, a.t0 + Show.stay) : end) * 1000) / 1000;
  // 🔍 on another player: the picture goes straight over to him
  if (a.type === 'zoom') { const z = Ann.zoomed, W = annView.width, H = annView.height; if (z) { a.from = { x0: z.x0 / W, y0: z.y0 / H, cw: z.cw / W, ch: z.ch / H }; TR.anns = TR.anns.filter(b => !(b.live && b.type === 'zoom' && b !== a)); } }
}
function showOut(list) {
  const gone = new Set(list.map(a => a.id)); if (!gone.size) return; const now = performance.now(), t = video.currentTime;
  const slow = !annStill() && list.some(a => a.type === 'zoom'); list.forEach(a => { if (annStill()) ANN_GONE.set(a.id, now); else a.t1 = Math.min(a.t1, t + (a.type === 'zoom' ? 0.8 : 0.32)); }); annKick(); paintAnnotations();
  setTimeout(() => { TR.anns = (TR.anns || []).filter(a => !gone.has(a.id)); gone.forEach(id => { ANN_GONE.delete(id); ANN_BORN.delete(id); }); paintAnnotations(); }, slow ? 950 : 420);
}
// the light of the pointer: a dot with a short tail, on a canvas of its own (nothing else is painted again for it)
const laserView = (() => { const c = document.createElement('canvas'); c.id = 'laserView'; const v = $('#annView'); v.parentNode.insertBefore(c, v.nextSibling); return c; })();
function showLaser() {
  Show.lraf = 0; const now = performance.now(), L = Show.laser = Show.laser.filter(p => now - p[2] < 420 || (Show.tool === 'laser' && p === Show.laser[Show.laser.length - 1])), r = annView.getBoundingClientRect(), k = devicePixelRatio || 1, W = Math.round(r.width * k), H = Math.round(r.height * k), c = laserView;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; Object.assign(c.style, { left: annView.style.left, top: annView.style.top, width: annView.style.width, height: annView.style.height }); } const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H); if (!L.length || !Show.on) return;
  const q = H * 0.011; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 1; i < L.length; i++) { const u = Math.max(0, 1 - (now - L[i][2]) / 420); ctx.strokeStyle = `rgba(255,40,40,${(0.5 * u).toFixed(3)})`; ctx.lineWidth = q * 1.5 * u + 1; ctx.beginPath(); ctx.moveTo(L[i - 1][0] * W, L[i - 1][1] * H); ctx.lineTo(L[i][0] * W, L[i][1] * H); ctx.stroke(); }
  const p = L[L.length - 1], g = ctx.createRadialGradient(p[0] * W, p[1] * H, 0, p[0] * W, p[1] * H, q * 3.4); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,70,70,1)'); g.addColorStop(0.35, 'rgba(255,30,30,0.55)'); g.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, q * 3.4, 0, Math.PI * 2); ctx.fill();
  if (L.length > 1 || now - p[2] < 420) Show.lraf = requestAnimationFrame(showLaser);
}
// what paintAnnotations draws on top in the show: the ring that lights up under the player the mouse is on
function showPaint(ctx, W, H, t) {
  const id = Ann.hover, busy = Ann.drag || !Ann.tool || annFreeClick(Ann.tool); if (!id || busy || Ann.picks.includes(id)) { Show.hover = null; return; }
  if (!Show.hover || Show.hover.id !== id) { Show.hover = { id, at: performance.now() }; } const u = clamp((performance.now() - Show.hover.at) / 260, 0, 1), team = ANN_TEAM_TYPES.has(Ann.tool), tk = annTrack(id); if (!tk) return;
  const ids = team ? TR.tracks.filter(k => k.kind === 'player' && k.team === tk.team && annPos(k, t)).map(k => k.id) : [id], keep = TR.anns; ids.forEach(i => ANN_BORN.set('hov' + i, performance.now() - u * 700));
  try { TR.anns = ids.map(i => ({ id: 'hov' + i, type: 'ring', tracks: [i], text: '', color: '#ffffff', t0: t, t1: t, opt: { style: 'classic', size: 0.9, glass: false, pointer: 'none', spin: false } })); ctx.save(); ctx.globalAlpha = 0.85; drawAnnotations(ctx, W, H, t, { frame: null, noZoom: true }); ctx.restore(); } finally { TR.anns = keep; }
  if (u < 1) requestAnimationFrame(() => paintAnnotations());
}

/* ---------------------------------------------------------------- playing */
function showPlay() { if (CARD.done) { cardStop(); return; } if (PL.active && PL.hold) { PL.hold = false; plGo(PL.idx + 1); return; } togglePlay(); setTimeout(showTick, 60); }
function showClip(d) { if (PL.active) { PL.hold = false; plGo(d > 0 ? PL.idx + 1 : Math.max(0, PL.idx - 1)); return; } const t = video.currentTime, L = sortedEvents(), n = d > 0 ? L.find(e => e.start > t + 0.3) : L.filter(e => e.start < t - 1.2).pop(); if (n) { video.currentTime = n.start; toast(eventText(n), 'info', 1600); } }
function showStaySave() { try { localStorage.setItem('tq_showstay', String(Show.stay)); localStorage.setItem('tq_showsec', String(Show.sec)); } catch (err) { /* ignore */ } }
function showAct(a) {
  if (a === 'play') showPlay(); else if (a === 'back' || a === 'fwd') { video.currentTime = clamp(video.currentTime + (a === 'fwd' ? 1 : -1), 0, video.duration || 0); PL.hold = false; } else if (a === 'next' || a === 'prev') showClip(a === 'next' ? 1 : -1);
  else if (a === 'clear') showOut(showLive()); else if (a === 'undo') { const l = showLive(); if (Ann.picks.length) { Ann.picks = []; paintAnnotations(); } else if (l.length) showOut([l[l.length - 1]]); } else if (a === 'exit') showClose(); else if (a === 'ever') { Show.stay = Show.stay ? 0 : Show.sec; showStaySave(); showRender(); } else if (a === 'wait') { Show.wait = !Show.wait; showRender(); } showTick();
}
showEl.addEventListener('click', e => { const x = e.target.closest('[data-st],[data-sa],[data-sc]'); if (!x) return; showWake(); if (x.dataset.st) showTool(x.dataset.st); else if (x.dataset.sa) showAct(x.dataset.sa); else { annSetColour(x.dataset.sc); showEl.querySelectorAll('[data-sc]').forEach(b => b.classList.toggle('on', b.dataset.sc === Ann.color)); } if (x.blur) x.blur(); });
showEl.addEventListener('change', e => { const s = e.target.dataset.ss; if (s === 'speed') video.playbackRate = Number(e.target.value); else if (s === 'stay') { Show.stay = Show.sec = annSec(e.target.value, Show.sec); e.target.value = Show.stay; showStaySave(); } e.target.blur(); });
showEl.addEventListener('input', e => { if (e.target.id !== 'showSeek') return; const c = PL.active && PL.queue[PL.idx], a = c ? c.start : 0, b = c ? c.end : video.duration || 0; video.currentTime = a + (b - a) * Number(e.target.value) / 1000; });
$('#videoWrap').addEventListener('mousemove', e => { if (!Show.on) return; showWake(); if (Show.tool === 'laser') { const m = annMouse(e, true); Show.laser.push([m.x, m.y, performance.now()]); if (!Show.lraf) Show.lraf = requestAnimationFrame(showLaser); } });
// the hand: a click on a graphic takes it out, a click beside it plays / pauses. The right button takes a graphic out with any tool
annView.addEventListener('click', e => { if (!Show.on || Show.tool !== 'hand') return; const h = annHitAnn(e), a = h && annById(h.h.id); if (a && a.live) showOut([a]); else showPlay(); });
annView.addEventListener('contextmenu', e => { if (!Show.on) return; e.preventDefault(); const h = annHitAnn(e), a = h && annById(h.h.id); if (a && a.live) showOut([a]); });
HOOKS.tick.push(showTick); video.addEventListener('pause', () => { if (Show.on) { showWake(); showTick(); } }); video.addEventListener('play', () => { if (Show.on) showTick(); }); video.addEventListener('seeked', () => { if (Show.on) showTick(); });
HOOKS.key.unshift(e => {
  if (!Show.on || e.altKey || e.metaKey) return false; if (e.target && e.target.dataset && e.target.dataset.ss === 'stay') { showWake(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); } return true; } const k = e.key, dl = document.querySelector('.modal:not(.hidden)'); if (dl) return false; showWake();
  if (e.ctrlKey) { if (k.toLowerCase() === 'z') { e.preventDefault(); showAct('undo'); return true; } return false; }
  const tl = SHOW_TOOLS.find(x => x && x[3] && x[3].toLowerCase() === k.toLowerCase());
  if (tl) showTool(tl[0]); else if (k === ' ') showPlay(); else if (k === 'Escape') { if (Ann.picks.length || Ann.stage || (Ann.zpts && Ann.zpts.length)) { Ann.picks = []; Ann.stage = null; Ann.zpts = null; paintAnnotations(); } else showClose(); }
  else if (k === 'ArrowRight' || k === 'ArrowLeft') { const d = k === 'ArrowRight' ? 1 : -1; PL.hold = false; if (e.shiftKey) { video.pause(); stepFrame(d); } else showAct(d > 0 ? 'fwd' : 'back'); } else if (/^[np]$/i.test(k) || k === 'PageDown' || k === 'PageUp') showClip(/n/i.test(k[0]) || k === 'PageDown' ? 1 : -1);
  else if (/^c$/i.test(k)) showAct('clear'); else if (/^z$/i.test(k) || k === 'Backspace') showAct('undo'); else if (/^h$/i.test(k)) document.body.classList.toggle('showhide'); else if (k === 'Enter' && Ann.tool === 'chain') annFinishChain(); else if (k === 'Delete') showAct('undo'); else return k.length === 1;   // the tag hotkeys rest in the show
  e.preventDefault(); return true;
});
try { const v = localStorage.getItem('tq_showstay'); if (v != null) Show.stay = Number(v) || 0; Show.sec = Show.stay || Number(localStorage.getItem('tq_showsec')) || 6; } catch (e) { /* default */ }
$('#btnShow').onclick = () => showOpen();
$('#plPresent').onclick = () => { const L = selectedClips(); if (!hasVideo()) { toast('Open the video first', 'bad'); return; } if (!L.length) { toast('No clips selected', 'bad'); return; } showOpen(); startPlaylist(L, 0); };
