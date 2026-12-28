// Shared helpers of the 5.0 editorial: the tracked Chelsea v Liverpool project of 5.0, one helper that makes a graphic the
// way a person does (tool, clicks) and then plays it, and plays with ⏸ stops and 🐌 slow motion as a saved video shows them.
'use strict';
const path = require('path'), fs = require('fs');
const B = require('../tutorial-match/common.js');
const spoken = t => B.spoken(String(t).replace(/xG/g, 'X.G.').replace(/\b1 v 1\b/g, 'one versus one').replace(/\b2-1\b/g, 'two one').replace(/\b9\.15 m\b/g, 'nine point one five metres').replace(/\b5\.0\b/g, 'five point oh'));

const SRC = process.env.TQ_PROJECT || '/tmp/v5/proj5k';
async function open(c) {
  if (await c.ev(() => !!(project.file && hasVideo()))) return;
  const dir = path.join(c.OUT, 'project-' + Date.now()); fs.cpSync(SRC, dir, { recursive: true });
  await c.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
  await c.ev(f => openProjectFile(f), path.join(dir, 'project.tactiq'));
  await c.waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000);
  await c.ev(async () => {
    config.general.homeColor = '#1d5fd1'; config.general.awayColor = '#d3213f'; TR.anns = []; TR.settings.overlay = false; video.muted = true;
    // the film paints every picture itself; players are found by their tracks (no detection while the video stands)
    window.annKick = () => {}; window.pickRefresh = () => {}; window.pickWanted = () => false; window.__film = true;
    // only the film's own mouse counts (the desktop's pointer sends moves of its own)
    window.addEventListener('mousemove', e => { const k = document.getElementById('scCur'); if (k && Math.hypot(parseFloat(k.style.left) - e.clientX, parseFloat(k.style.top) - e.clientY) > 5) e.stopImmediatePropagation(); }, true); await document.fonts.ready; renderAll();
    const st = document.createElement('style'); st.textContent = `body.showmode #videoWrap{bottom:120px!important} #trackBar{display:none!important} #toast{visibility:hidden!important} body.filmclean #annBar,body.filmclean #annInfo,body.filmclean #trackBar,body.filmclean #showDock{opacity:0!important;transition:none!important}
      #edName{position:fixed;z-index:2147483600;display:none;pointer-events:none;align-items:stretch;font-family:'TQ Barlow Condensed',sans-serif;filter:drop-shadow(0 4px 12px rgba(0,0,0,.55))}
      #edName i{font-style:normal;font-size:23px;background:#e9f1f9;color:#111;padding:5px 11px;border-left:6px solid #ffd23b;display:flex;align-items:center} #edName b{font-size:25px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#fff;background:rgba(9,14,21,.93);padding:5px 16px 5px 13px}`;
    document.head.appendChild(st); const d = document.createElement('div'); d.id = 'edName'; document.body.appendChild(d);
  });
  await c.wait(600);
}
// the name of the graphic at the bottom left of the picture
const name = (c, icon, text) => c.ev(([i, t]) => { const d = $('#edName'); if (!t) { d.style.display = 'none'; return; } const v = video.getBoundingClientRect(), s = Math.min(v.width / 16, v.height / 9), w = s * 16, h = s * 9, l = v.left + (v.width - w) / 2, tp = v.top + (v.height - h) / 2; d.innerHTML = `<i>${i}</i><b>${t}</b>`; Object.assign(d.style, { display: 'flex', left: l + w * 0.016 + 'px', top: '0px' }); d.style.top = tp + h - d.offsetHeight - h * 0.028 + 'px'; }, [icon, text || '']);
const clean = (c, on) => c.ev(on => document.body.classList.toggle('filmclean', on), on);
const clear = c => c.ev(() => { if (Dlg.isOpen()) $('#dlgX').click(); TR.anns = []; Ann.sel = null; Ann.picks = []; Ann.stage = null; annSelect(null); if (Ann.on) annSetTool(null); STOP.cur = null; annChanged(); });
// the view while a graphic is made: the whole palette and the picture
async function desk(c, zoom) { await c.picNow(); const b = await c.ev(() => { const v = video.getBoundingClientRect(), s = Math.min(v.width / 16, v.height / 9), h = s * 9, w = s * 16, r = v.left + (v.width + w) / 2, a = $('#annBar').getBoundingClientRect(), x = Math.min(a.left - 6, v.left + (v.width - w) / 2); return [x, v.top + (v.height - h) / 2, r - x, h]; }); if (zoom) await c.zoom(b, zoom); else c.crop(b); }
// where a player is while the video plays, smoothed: the view goes with him (w: how wide, of 1920)
async function follow(c, x, y, tm, t0, sec, w) {
  const id = await at(c, x, y, tm); const P = await c.ev(([id, t0, n]) => { const k = annTrack(id), o = []; for (let i = 0; i <= n; i++) { const p = annPos(k, t0 + i / 25); o.push(p ? [p.x, p.y] : o[o.length - 1]); } return o; }, [id, t0, Math.round(sec * 25)]);
  const S = P.map((_, i) => { const a = P.slice(Math.max(0, i - 20), i + 21).filter(Boolean); return [0, 1].map(j => a.reduce((s, q) => s + q[j], 0) / a.length); }), R = c.PIC, k = w / 1920;
  return u => { const q = S[Math.min(S.length - 1, Math.round(u * (S.length - 1)))], e = Math.min(1, u * 5), z = 1 - (1 - k) * e * e * (3 - 2 * e), W = R[2] * z, H = W * c.VH / c.W; return [Math.max(R[0], Math.min(R[0] + R[2] - W, R[0] + q[0] * R[2] - W * 0.5)), Math.max(R[1], Math.min(R[1] + R[3] - H, R[1] + q[1] * R[3] - H * 0.56)), W, H]; };
}
// a fixed part of the picture (its middle and width, of 1920), reached slowly
const region = (c, [x, y, w]) => u => { const R = c.PIC, e = Math.min(1, u * 5), q = e * e * (3 - 2 * e), W = R[2] * (1 - (1 - w / 1920) * q), H = W * c.VH / c.W; return [Math.max(R[0], Math.min(R[0] + R[2] - W, R[0] + x / 1920 * R[2] - W / 2)), Math.max(R[1], Math.min(R[1] + R[3] - H, R[1] + y / 1080 * R[3] - H / 2)), W, H]; };
const chipAt = (c, b) => c.ev(([x, y, w, h, k, up]) => { const d = $('#edName'); if (d.style.display === 'none') return; Object.assign(d.style, { transformOrigin: '0 0', transform: `scale(${k})`, left: x + w * 0.018 + 'px', top: (up ? y + h * 0.13 : y + h - d.offsetHeight * k - h * 0.035) + 'px' }); }, [...b, b[2] / c.PIC[2], !!c.state.chipUp]);
// a chapter of graphics: the palette open on the picture
async function studio(c, t) {
  await open(c); await c.ev(() => { if (Show.on) { TR.anns = []; showClose(); } if (Dlg.isOpen()) $('#dlgX').click(); }); await clear(c); await c.seek(t || 27.4);
  await c.ev(() => { if (!Ann.on) annOpen(); annSetTool(null); $('#annDur').value = '6'; }); await clean(c, false); await c.wait(700); await desk(c);
}
// the player nearest a place of the picture (1920 × 1080)
const at = (c, x, y, tm) => c.ev(([x, y, tm]) => { const t = video.currentTime, L = TR.tracks.filter(k => k.kind === 'player' && (!tm || k.team === tm)).map(k => ({ k, p: annPos(k, t) })).filter(o => o.p && o.p.m).sort((a, b) => Math.hypot(a.p.x * 1920 - x, a.p.y * 1080 - y) - Math.hypot(b.p.x * 1920 - x, b.p.y * 1080 - y)); return L[0] && L[0].k.id; }, [x, y, tm || null]);
const px = (c, x, y) => c.ev(([x, y]) => { const r = annView.getBoundingClientRect(); return [r.left + x / 1920 * r.width, r.top + y / 1080 * r.height]; }, [x, y]);
// a click on a player (px, py: where he is) – on him when he is found, otherwise straight on the place
async function player(c, x, y, tm) {
  const id = await at(c, x, y, tm), n = () => c.ev(() => [Show.on, TR.anns.length]), a = await n();
  const p = await c.ev(([id]) => { const k = annTrack(id), q = k && annPos(k, video.currentTime), r = annView.getBoundingClientRect(); return q && [r.left + q.x * r.width, r.top + q.y * r.height - r.height * 0.013]; }, [id]);
  await c.clickAt(...(p || await px(c, x, y)));
  const b = await n(); if (a[0] && b[1] <= a[1] && await c.ev(() => Show.tool !== 'zoom')) { c.log('  player picked by the script'); await c.ev(id => annPickTrack(annTrack(id)), id); }
}
async function opt(c, o, type) { await c.ev(([o, ty]) => { const L = TR.anns.filter(a => !ty || a.type === ty), a = L[L.length - 1]; if (!a) return; const { color, text, t0, t1, ...r } = o; if (color) a.color = color; if (text != null) a.text = text; if (t0 != null) a.t0 = t0; if (t1 != null) a.t1 = t1; a.opt = Object.assign({}, a.opt, r); annChanged(); }, [o, type || null]); }
// one graphic as a person makes it: the tool, the clicks; then the video plays with it from its first moment
// g: { t, tool, icon, name, clicks: [[x, y, team] | { px: [x, y] } | { drag: [[x,y],…] }], enter, ask, opt, sec, keep, more }
async function G(c, g) {
  if (!g.keep) await clear(c); await clean(c, false); await name(c, '', '');
  if (g.t != null) await c.seek(g.t); await c.wait(150); await desk(c);
  await c.ev(tool => annToolPage(tool), g.tool); if (g.shape) await c.ev(() => annPage('pitch'));
  await c.clickSel(g.shape ? `#annBar [data-zshape="${g.shape}"]` : `#annBar [data-ann="${g.tool}"]`); await c.wait(150);
  for (const k of g.clicks || []) {
    if (k.drag) { const P = []; for (const q of k.drag) P.push(await px(c, ...q)); await c.move(...P[0]); await c.page.mouse.down(); for (let i = 1; i < P.length; i++) await c.move(P[i][0], P[i][1], Math.max(4, Math.round(22 / P.length))); await c.page.mouse.up(); await c.wait(150); }
    else if (k.px) { const q = await px(c, ...k.px); await c.clickAt(...q); } else await player(c, ...k);
    await c.wait(120);
  }
  if (g.enter) { await c.page.keyboard.press('Enter'); await c.wait(150); }
  if (g.ask != null) { await c.waitFor(() => Dlg.isOpen(), 3000); if (g.ask) await c.dialogType(g.ask); else await c.ev(() => $('#dlgFoot .primary').click()); await c.wait(200); }
  if (!(await c.ev(ty => TR.anns.some(a => a.type === ty), g.tool))) c.log('  ! not made: ' + (g.name || g.tool));
  if (g.opt) await opt(c, g.opt, g.tool);
  if (g.more) await g.more(c);
  await playG(c, g);
}
// the video plays with the graphics there are now, under the name of g
async function playG(c, g) {
  await c.cursorOff(); await clean(c, true); await name(c, g.icon, g.name); await c.ev(() => annSelect(null));
  c.state.chipUp = !!g.top; await c.picNow(); const f = g.box ? region(c, g.box) : g.follow ? await follow(c, g.follow[0], g.follow[1], g.follow[2], g.t, g.sec || 4, g.follow[3] || 1150) : null, full = c.PIC.slice();
  if (!f) { const H = full[2] * c.VH / c.W; full[1] = full[1] + (full[3] - H) / 2; full[3] = H; }
  const from = c.view5();
  await c.play(g.sec || 4, { from: g.t, each: async u => { let b = f ? f(u) : full; const e = Math.min(1, u * (g.sec || 4) / 0.5), q = e * e * (3 - 2 * e); b = b.map((v, i) => from[i] + (v - from[i]) * q); c.crop(b); await chipAt(c, b); } });
  await name(c, '', '');
}
// the video from a to b as somebody watching a saved video sees it: stops with their graphics, slow stretches
async function shown(c, a, b) {
  await c.picNow(); await chipAt(c, c.view5()); await c.seek(a); const n = await c.ev(([a, b]) => { if (Ann.on) annSetTool(null); Ann.exporting = { film: true }; window.__back = annClockSave(); window.__P = annPieces(a, b); return Math.round(__P.total * 25); }, [a, b]);
  for (let i = 0; i < n; i++) {
    if (c.draft > 1 && i % c.draft) { c.rep(); continue; }
    await c.ev(async o => { const T = annPieceSet(__P, o); if (Math.abs(video.currentTime - T) > 0.012) await new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = T; setTimeout(r, 4000); }); paintAnnotations(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, i / 25);
    await c.snapNow();
  }
  await c.ev(() => { __back(); Ann.exporting = null; paintAnnotations(); });
}
// graphics put in by the script (scenes, not lessons)
const put = (c, list) => c.ev(list => { list.forEach(a => TR.anns.push(Object.assign({ id: uid(), tracks: [], text: '', color: '#ffd23b' }, a))); annChanged(); }, list);
// the whole screen as in the show, without its dock (for scenes)
const big = async (c, dock) => { await c.ev(() => { if (!Show.on) showOpen({ noFull: true }); showTool('hand'); }); await clean(c, !dock); await c.wait(500); await c.ev(() => { annPlace(); paintAnnotations(); }); c.crop('full'); if (!dock) await c.cursorOff(); };
const bigOff = async c => { await c.ev(() => { TR.anns = []; if (Show.on) showClose(); }); await clean(c, false); await c.wait(300); };
module.exports = Object.assign({}, B, { spoken, open, name, clean, clear, studio, at, px, player, opt, G, playG, shown, put, big, bigOff, desk, chipAt, region });
