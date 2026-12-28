/* TACTIQ ANALYST – the TV look between clips (5.0).
   Animated title cards (slanted panels in the team colour sweep over the picture, the title comes in line by line, the
   panels sweep away and the next clip is there), a short sweep from clip to clip without a title, an opening title for
   the whole video, and the caption bar. One painter draws them all: frame by frame for the exported video, and over the
   picture while a playlist is watched in the app – both look the same. */
'use strict';
const CARD = { raf: 0, done: null };
const CARD_IN = 0.62, CARD_OUT = 0.58, CARD_STING = 0.8;
const cardOpts = () => { const g = config.general; return { title: $('#plTitle').checked, sting: $('#plSting').checked, intro: $('#plIntro').checked, introText: $('#plIntroText').value.trim(), dur: clamp(Number(g.titleDur) || 2.5, 1.6, 10) }; };

/* ---------------------------------------------------------------- what a card says */
function cardClip(e, i, n) {
  const code = VOC.codesById[e.codeId], p = e.playerId ? VOC.playersById[e.playerId] : null, team = e.team === 'Home' || e.team === 'Away' ? e.team : null, mc = matchClock(e.t);
  return { kind: 'clip', i: i + 1, n, color: (code && code.color) || (team ? teamColor(team) : '#3ea6ff'), team, tcol: team ? teamColor(team) : (code && code.color) || '#3ea6ff', title: e.code || e.name || 'Clip', outcome: e.outcome || '', good: e.success,
    num: p && p.num !== '' && p.num != null ? String(p.num) : e.num !== '' && e.num != null ? String(e.num) : '', name: p ? (p.name || p.pos || '') : (e.name && !e.clipId ? e.name : ''), pos: p && p.name ? p.pos || '' : '', tname: team ? swTeamName(team) : '',
    clock: mc ? mc : fmtTime(e.t), info: [match.info.opponent ? `${config.general.homeName} v ${match.info.opponent}` : '', match.info.competition || '', match.info.date || ''].filter(Boolean).join('   ·   '), note: e.note || '' };
}
function cardIntro(text) {
  const [a, b] = String(text || '').split('|').map(s => s.trim()), g = { h: goalTags('Home').length, a: goalTags('Away').length };
  return { kind: 'intro', home: swTeamName('Home'), away: match.info.opponent ? swTeamName('Away') : '', title: a || 'Match analysis', sub: b || [match.info.competition || '', match.info.date || ''].filter(Boolean).join('   ·   '), score: g.h + g.a > 0 ? `${g.h} – ${g.a}` : '', tcol: teamColor('Home'), acol: teamColor('Away') };
}

/* ---------------------------------------------------------------- the painter */
// the picture behind the words: the next clip's first picture, blurred and dark (worked out once)
function cardBack(B, W, H) {
  const c = document.createElement('canvas'); c.width = Math.round(W / 4); c.height = Math.round(H / 4); const x = c.getContext('2d');
  x.fillStyle = '#0a0f17'; x.fillRect(0, 0, c.width, c.height);
  if (B) { x.filter = `blur(${Math.max(2, Math.round(H / 190))}px) saturate(1.3) brightness(0.8)`; x.drawImage(B, -8, -8, c.width + 16, c.height + 16); x.filter = 'none'; }
  return c;
}
// a slanted panel: everything between two slanted edges at x = a and x = b (measured at half height)
function cardBand(ctx, W, H, a, b, sl) { ctx.beginPath(); ctx.moveTo(a + sl / 2, 0); ctx.lineTo(b + sl / 2, 0); ctx.lineTo(b - sl / 2, H); ctx.lineTo(a - sl / 2, H); ctx.closePath(); }
// one of the panels that sweep over the picture, with its leading edge at x (dir 1: it lies to the left of it, −1: to the
// right): a shadow on what lies beside it, light on the edge, fine lines along it
function cardPanel(ctx, W, H, x, dir, sl, c) {
  const n = Math.hypot(H, sl), nx = H / n * dir, ny = sl / n * dir, d = H * 0.09, white = luma(c) > 0.85, line = (at, w, col) => { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(at + sl / 2, 0); ctx.lineTo(at - sl / 2, H); ctx.stroke(); };
  const sh = ctx.createLinearGradient(x, H / 2, x + nx * d, H / 2 + ny * d); sh.addColorStop(0, 'rgba(0,0,0,0.5)'); sh.addColorStop(0.35, 'rgba(0,0,0,0.2)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  cardBand(ctx, W, H, dir > 0 ? x : x - d * 1.3, dir > 0 ? x + d * 1.3 : x, sl); ctx.fillStyle = sh; ctx.fill();
  const g = ctx.createLinearGradient(x, H / 2, x - nx * W * 0.75, H / 2 - ny * W * 0.75); g.addColorStop(0, white ? '#ffffff' : lite(c, 0.16)); g.addColorStop(0.3, white ? '#f3f6fb' : c); g.addColorStop(1, white ? '#c9d3e2' : shade(c, -0.3));
  cardBand(ctx, W, H, dir > 0 ? -sl * 2 : x, dir > 0 ? x : W + sl * 2, sl); ctx.fillStyle = g; ctx.fill();
  for (let i = 1; i < 9; i++) line(x - dir * i * H * 0.055, Math.max(1, H * 0.0035), white ? `rgba(20,40,80,${(0.09 - i * 0.009).toFixed(3)})` : `rgba(255,255,255,${(0.13 - i * 0.013).toFixed(3)})`);
  line(x - dir * H * 0.002, Math.max(1, H * 0.004), 'rgba(255,255,255,0.75)');
}
// a line of text rising out of a slot (k 0–1)
function cardRise(ctx, tx, x, y, px, k, o = {}) {
  const e = ease.out(k); if (e <= 0) return 0; const w = swWidth(ctx, tx, px, o); ctx.save(); ctx.beginPath(); ctx.rect(x - px * 0.2, y - px * 0.62, w + px * 0.6, px * 1.26); ctx.clip();
  swText(ctx, tx, x, y + (1 - e) * px * 1.25, px, o); ctx.restore(); return w;
}
// u: seconds since the card began, D: its length, I: what it says (null = only the sweep), A / B: the pictures before / after
// I.flow: it follows straight on another card, whose panels uncover it – so it has no sweep of its own at the beginning
function paintCard(ctx, W, H, u, D, I, A, B, back) {
  const sl = H * 0.42, far = W + sl, col = (I && I.tcol) || teamColor('Home'), dark = shade(col, -0.55), cIn = I ? CARD_IN : D * 0.46, cOut = I ? CARD_OUT : D * 0.46;
  const paint = pic => { if (pic) ctx.drawImage(pic, 0, 0, W, H); else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); } };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  // where an edge is: coming in it runs from the left to the right, one after another; going out again
  const front = j => -sl + (far + sl * 0.6) * ease.inOut(clamp((u - j * 0.055 * cIn / 0.62) / (cIn * 0.72), 0, 1)), tail = j => -sl + (far + sl * 0.6) * ease.inOut(clamp((u - (D - cOut) - j * 0.055 * cOut / 0.58) / (cOut * 0.72), 0, 1));
  const out = u > D - cOut, layers = [['#ffffff', 0], [lite(col, 0.18), 0.6], [dark, 2]];
  paint(out ? B : A);
  const scene = () => { if (I) cardScene(ctx, W, H, u, D, I, back); else cardBlank(ctx, W, H, u / D, col, dark); };
  if (!out && I && I.flow) scene();
  else if (!out) {
    layers.forEach(([c, j]) => { const x1 = front(j); if (x1 > -sl * 0.9) cardPanel(ctx, W, H, x1, 1, sl, c); });
    const x1 = front(3.4); if (x1 > -sl * 0.9) { ctx.save(); cardBand(ctx, W, H, -sl * 2, x1, sl); ctx.clip(); scene(); ctx.restore(); }
  } else {
    // leaving: the words go first, then the panels, the next clip appears from the left
    layers.forEach(([c], i) => { const x0 = tail([3.4, 2.7, 1.2][i]); if (x0 < far) cardPanel(ctx, W, H, x0, -1, sl, c); });
    const x0 = tail(0); if (x0 < far) { ctx.save(); cardBand(ctx, W, H, x0, W + sl * 2, sl); ctx.clip(); scene(); ctx.restore(); }
  }
  ctx.restore();
}
// the sweep without words: the match on a panel of the team colour, for the moment it covers the picture
function cardBlank(ctx, W, H, k, col, dark) {
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, shade(col, -0.15)); g.addColorStop(1, dark); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const dr = (k - 0.5) * W * 0.05; for (let i = -6; i < 7; i++) { cardBand(ctx, W, H, W / 2 + i * H * 0.3 + dr, W / 2 + i * H * 0.3 + H * 0.12 + dr, H * 0.42); ctx.fillStyle = 'rgba(255,255,255,0.028)'; ctx.fill(); }
  const tx = match.info.opponent ? `${swShort(swTeamName('Home'))}  V  ${swShort(swTeamName('Away'))}` : String(swTeamName('Home')).toUpperCase(), f = swFit(ctx, tx, H * 0.17, W * 0.6, { space: 0.04 }); swText(ctx, tx, W / 2 + dr * 1.6, H / 2, f, { align: 'center', space: 0.04, col: swInk(shade(col, -0.35)) });
}
// how a card looks before its words come: what the card before it uncovers
function cardStart(I, D, pic, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; cardScene(c.getContext('2d', { alpha: false }), w, h, 0, D, I, cardBack(pic, w, h)); return c; }
function cardScene(ctx, W, H, u, D, I, back) {
  const fs = H / 36, z = 1.04 + 0.05 * clamp(u / D, 0, 1), t0 = I.flow ? 0.04 : CARD_IN * 0.55, k = (d, s = 0.45) => clamp((u - t0 - d) / s, 0, 1);
  ctx.save(); ctx.imageSmoothingQuality = 'high'; if (back) ctx.drawImage(back, W / 2 - W * z / 2, H / 2 - H * z / 2, W * z, H * z); else { ctx.fillStyle = '#0a0f17'; ctx.fillRect(0, 0, W, H); }
  const g = ctx.createLinearGradient(0, 0, W, 0), dk = I.kind === 'intro' ? [0.6, 0.6, 0.6] : [0.9, 0.6, 0.12]; dk.forEach((v, i) => g.addColorStop(i / 2, `rgba(5,8,14,${v})`)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (I.kind === 'intro') { cardIntroScene(ctx, W, H, fs, I, k, u); ctx.restore(); return; }
  // slanted panels of the team colour on the right, drifting
  const dr = u * H * 0.012; [[0.8, 0.13, 0.5], [0.955, 0.05, 0.28]].forEach(([x, w, al], i) => { const e = ease.out(k(0.02 + i * 0.08, 0.7)); ctx.save(); ctx.globalAlpha *= al * e; cardBand(ctx, W, H, W * x + (1 - e) * W * 0.3 + dr, W * (x + w) + (1 - e) * W * 0.3 + dr, H * 0.42); ctx.fillStyle = i ? '#ffffff' : I.tcol; ctx.fill(); ctx.restore(); });
  // the number of the clip, very large and faint
  { const e = ease.out(k(0.1, 0.8)); ctx.save(); ctx.globalAlpha *= 0.16 * e; ctx.font = `700 ${Math.round(H * 0.62)}px ${AR_FONT_COND}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(2, H * 0.004); ctx.strokeStyle = '#ffffff'; ctx.strokeText(String(I.i).padStart(2, '0'), W * 0.965 + (1 - e) * W * 0.06 - dr, H * 0.55); ctx.restore(); }
  const x = W * 0.085, big = Math.min(H * 0.145, H * 0.145 * (W * 0.72) / Math.max(1, swWidth(ctx, I.title.toUpperCase(), H * 0.145, { space: 0.01 }))), who = !!(I.name || I.num || I.tname); let y = who || I.note ? H * 0.4 : H * 0.48;
  // the bar grows down beside the words
  const full = big * 1.0 + (who ? fs * 3.6 : 0) + (I.note ? fs * 3 : 0), eb = ease.inOut(k(0, 0.55)); ctx.fillStyle = I.color; ctx.fillRect(x - fs * 1.3, y - big * 0.55, fs * 0.36, full * eb);
  // over the title: when it was, which match
  { const e = ease.out(k(0.06)); if (e > 0) { ctx.save(); ctx.globalAlpha *= e; const f = fs * 1.05, cw = swWidth(ctx, I.clock, f) + fs * 1.2, cy = y - big * 0.55 - fs * 1.75; roundRect(ctx, x, cy - fs * 0.85, cw * e, fs * 1.7, fs * 0.14); ctx.fillStyle = I.tcol; ctx.fill(); if (e > 0.6) swText(ctx, I.clock, x + cw / 2, cy + fs * 0.05, f, { align: 'center', col: swInk(I.tcol) }); swText(ctx, I.info.toUpperCase(), x + cw + fs * 0.9 + (1 - e) * fs * 2, cy + fs * 0.05, fs * 0.92, { weight: 600, space: 0.08, col: 'rgba(226,234,246,0.78)' }); ctx.restore(); } }
  const tw = cardRise(ctx, I.title.toUpperCase(), x, y, big, k(0.08, 0.5), { space: 0.01 });
  if (I.outcome) { const e = ease.out(k(0.28)); if (e > 0) { const f = big * 0.3, ow = swWidth(ctx, I.outcome.toUpperCase(), f, { space: 0.05 }) + f * 1.3, c = I.good === 1 ? '#2ee58a' : I.good === 0 ? '#ff5a5f' : '#ffffff', ox = Math.min(x + tw + big * 0.3, W - ow - fs); ctx.save(); ctx.globalAlpha *= e; roundRect(ctx, ox, y - f * 0.85, ow, f * 1.7, f * 0.2); ctx.fillStyle = c; ctx.fill(); swText(ctx, I.outcome.toUpperCase(), ox + ow / 2, y + f * 0.05, f, { align: 'center', space: 0.05, col: '#0d1320' }); ctx.restore(); } }
  y += big * 0.55 + fs * 2.1;
  if (who) {
    const e = ease.out(k(0.22)); let px = x; if (e > 0) {
      ctx.save(); ctx.globalAlpha *= e; ctx.translate((1 - e) * -fs * 2, 0);
      if (I.num) { const nb = fs * 2.9; ctx.fillStyle = I.tcol; ctx.fillRect(px, y - nb / 2, nb, nb); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(px, y - nb / 2, nb, nb * 0.07); swText(ctx, I.num, px + nb / 2, y + fs * 0.08, fs * 1.9, { align: 'center', col: swInk(I.tcol) }); px += nb + fs * 0.8; }
      const nm = (I.name || I.tname).toUpperCase(), w1 = swWidth(ctx, nm, fs * 2, { space: 0.02 }); swText(ctx, nm, px, y + fs * 0.05, fs * 2, { space: 0.02 }); const s2 = [I.pos, I.name ? I.tname : ''].filter(Boolean).join('  ·  ').toUpperCase(); if (s2) swText(ctx, s2, px + w1 + fs * 0.9, y + fs * 0.22, fs * 1.0, { weight: 600, space: 0.06, col: 'rgba(226,234,246,0.72)' });
      ctx.restore();
    }
    y += fs * 3.1;
  }
  if (I.note) { const e = ease.out(k(0.38)); if (e > 0) { ctx.save(); ctx.globalAlpha *= e; ctx.font = `italic 500 ${Math.round(fs * 1.35)}px ${AR_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffe08a'; wrapText(ctx, '“' + I.note + '”', W * 0.62).slice(0, 4).forEach((l, i) => ctx.fillText(l, x + (1 - e) * fs * 1.5, y + i * fs * 1.9)); ctx.restore(); } }
  // which clip of how many: a row of small bars along the bottom
  { const e = ease.out(k(0.2, 0.6)), n = Math.min(I.n, 60), gap = W * 0.004, bw = Math.min(W * 0.03, (W * 0.5) / n - gap), by = H * 0.93; ctx.save(); ctx.globalAlpha *= e; for (let i = 0; i < n; i++) { ctx.fillStyle = i < I.i - 1 ? 'rgba(255,255,255,0.5)' : i === I.i - 1 ? I.color : 'rgba(255,255,255,0.18)'; ctx.fillRect(x + i * (bw + gap), by, bw, fs * 0.2); } swText(ctx, `${I.i} / ${I.n}`, x + n * (bw + gap) + fs * 0.7, by + fs * 0.12, fs * 0.9, { weight: 600, col: 'rgba(226,234,246,0.75)' }); ctx.restore(); }
  ctx.restore();
}
function cardIntroScene(ctx, W, H, fs, I, k, u) {
  const e = ease.inOut(k(0, 0.6)), cy = H * 0.46, h = H * 0.17, sl = h * 0.42, half = W * 0.37 * e; void u;
  const box = (x0, x1, c, c2) => { ctx.beginPath(); ctx.moveTo(x0 + sl / 2, cy - h / 2); ctx.lineTo(x1 + sl / 2, cy - h / 2); ctx.lineTo(x1 - sl / 2, cy + h / 2); ctx.lineTo(x0 - sl / 2, cy + h / 2); ctx.closePath(); const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, c); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); };
  const mid = W / 2, two = !!I.away, name = (tx, x, al, max, ink, d) => { const f = swFit(ctx, tx, h * 0.5, max, { space: 0.02 }), q = ease.out(k(d, 0.45)); if (q <= 0) return; ctx.save(); ctx.globalAlpha *= q; swText(ctx, tx, x + (al === 'right' ? 1 : -1) * (1 - q) * fs * 2, cy + h * 0.02, f, { align: al, space: 0.02, col: ink }); ctx.restore(); };
  const m = I.score ? fs * 3.6 : fs * 1.7;
  if (two) { box(mid - m - half, mid - m, shade(I.tcol, -0.45), I.tcol); box(mid + m, mid + m + half, I.acol, shade(I.acol, -0.45)); name(I.home.toUpperCase(), mid - m - fs * 1.5, 'right', W * 0.32, swInk(I.tcol), 0.25); name(I.away.toUpperCase(), mid + m + fs * 1.5, 'left', W * 0.32, swInk(I.acol), 0.25); }
  else { box(mid - half, mid + half, shade(I.tcol, -0.3), I.tcol); name(I.home.toUpperCase(), mid, 'center', W * 0.62, swInk(I.tcol), 0.25); }
  if (two) { const q = ease.back(k(0.3, 0.5)); if (q > 0) { ctx.save(); ctx.translate(mid, cy); ctx.scale(q, q); if (I.score) { roundRect(ctx, -m * 0.86, -h * 0.36, m * 1.72, h * 0.72, fs * 0.2); ctx.fillStyle = '#ffffff'; ctx.fill(); swText(ctx, I.score, 0, h * 0.02, h * 0.42, { align: 'center', col: '#0d1320' }); } else swText(ctx, 'V', 0, h * 0.02, h * 0.36, { align: 'center', col: '#ffffff' }); ctx.restore(); } }
  const tx = I.title.toUpperCase(), f = swFit(ctx, tx, H * 0.062, W * 0.8, { space: 0.05 }), w = swWidth(ctx, tx, f, { space: 0.05 }), y = cy + h / 2 + H * 0.085; cardRise(ctx, tx, mid - w / 2, y, f, k(0.45, 0.5), { space: 0.05 });
  const l = ease.inOut(k(0.4, 0.6)); ctx.fillStyle = '#ffffff'; ctx.fillRect(mid - W * 0.06 * l, y + f * 0.85, W * 0.12 * l, Math.max(2, fs * 0.12)); if (I.sub) { const q = ease.out(k(0.65)); ctx.save(); ctx.globalAlpha *= q; swText(ctx, I.sub.toUpperCase(), mid, y + f * 1.6, fs * 1.15, { align: 'center', weight: 600, space: 0.1, col: 'rgba(226,234,246,0.8)' }); ctx.restore(); }
}

/* ---------------------------------------------------------------- the caption bar on a clip */
function captionPNG(e, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), fs = H / 36, I = cardClip(e, 0, 1), h = fs * 2.3, x = W * 0.035, y = H - h - H * 0.045, pad = fs * 0.8;
  const parts = [[I.clock, I.tcol, swInk(I.tcol), 700, 1.12], [I.title.toUpperCase() + (I.outcome ? '  –  ' + I.outcome.toUpperCase() : ''), null, '#ffffff', 700, 1.2]], who = [I.num, (I.name || '').toUpperCase()].filter(Boolean).join('  '); if (who) parts.push([who, null, 'rgba(226,234,246,0.86)', 600, 1.08]);
  const ws = parts.map(p => swWidth(ctx, p[0], fs * p[4], { weight: p[3], space: 0.02 }) + pad * 2), w = ws.reduce((a, b) => a + b, 0);
  swGlass(ctx, x, y, w, h, fs * 0.16, fs * 0.8); ctx.save(); roundRect(ctx, x, y, w, h, fs * 0.16); ctx.clip(); let px = x;
  parts.forEach((p, i) => { if (p[1]) { ctx.fillStyle = p[1]; ctx.fillRect(px, y, ws[i], h); } else if (i > 1) { ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(px, y + h * 0.24, Math.max(1, fs * 0.05), h * 0.52); } swText(ctx, p[0], px + pad, y + h * 0.53, fs * p[4], { weight: p[3], space: 0.02, col: p[2] }); px += ws[i]; });
  ctx.fillStyle = I.color; ctx.fillRect(x + ws[0], y + h - fs * 0.16, w - ws[0], fs * 0.16); ctx.restore();
  return c.toDataURL('image/png');
}

/* ---------------------------------------------------------------- cards as video files, for the export */
// the picture of the video at t, w × h
async function cardFrame(t, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), src = videoInfo && (videoInfo.playPath || videoInfo.path); t = clamp(t, 0, Math.max(0, (video.duration || t) - 0.08));
  let job = null; if (api.framesOpen && src) { try { job = await api.framesOpen({ video: src, t0: t, dur: 0.4, fps: 25, w, h }); } catch (e) { job = null; } }
  if (job && job.ok) { let b = null; try { b = await api.framesNext(job.id); } finally { try { await api.framesClose(job.id); } catch (e) { /* gone */ } } if (b) { const k = document.createElement('canvas'); k.width = job.w; k.height = job.h; const kx = k.getContext('2d'), im = kx.createImageData(job.w, job.h); im.data.set(b instanceof Uint8Array ? b : new Uint8Array(b)); kx.putImageData(im, 0, 0); x.drawImage(k, 0, 0, w, h); return c; } }
  try { x.drawImage(await annFrameAt(t), 0, 0, w, h); return c; } catch (e) { return null; }
}
// the pictures a clip begins and ends with, with its annotations on them (P: its pieces, when it has stops)
async function cardEdge(c, end, P, ann, w, h) {
  const s0 = Math.max(0, c.start), tEnd = Math.max(s0, c.end - 0.05), t = end ? tEnd : s0, pic = await cardFrame(t, w, h); if (!pic || !ann) return pic;
  const back = annClockSave(), was = Ann.exporting; Ann.exporting = { cancel: false };
  if (!P) { STOP.cur = null; STOP.passed = new Set(); STOP.from = s0; }
  try { const T = P ? annPieceSet(P, end ? P.total - 0.05 : 0) : t, key = document.createElement('canvas'); key.width = w; key.height = h; key.getContext('2d').drawImage(pic, 0, 0); drawAnnotations(pic.getContext('2d'), w, h, T, { frame: key, clk: end ? (P ? P.total : tEnd - s0) : 0 }); } catch (e) { /* the bare picture will do */ } finally { Ann.exporting = was; back(); }
  return pic;
}
// draws one card and gives back its file { path, dur }, or null when cancelled
async function cardFile(I, D, A, B, w, h, fps, job, onFrame, pic) {
  const n = Math.max(2, Math.round(D * fps)), b = await api.v3dBegin({ overlay: true, card: true, fps, w, h }); if (!b || !b.ok) throw new Error((b && b.error) || 'the title card could not be started');
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d', { alpha: false }), back = I ? cardBack(pic || B || A, w, h) : null;
  try {
    for (let k = 0; k < n; k++) {
      if (job && job.cancel) { await api.v3dEnd({ cancel: true }); return null; }
      paintCard(ctx, w, h, k / fps, D, I, A, B, back);
      const blob = await new Promise(rs => c.toBlob(rs, 'image/jpeg', 0.94)); if (!(await api.v3dFrame(new Uint8Array(await blob.arrayBuffer())))) break; if (onFrame && k % 5 === 0) onFrame(k / n);
    }
  } catch (e) { await api.v3dEnd({ cancel: true }); throw e; }
  const r = await api.v3dEnd({}); if (!r || !r.ok) throw new Error((r && r.error) || 'the title card failed'); return { path: r.file, dur: n / fps };
}
// all the cards of an export: before each clip (o.title), only a sweep between two clips (o.sting), the opening title
async function cardFiles(clipsL, o, mode, w, h, fps, job, pieces, ann, onStep) {
  const out = clipsL.map(() => []), one = mode === 'single', jobs = [];
  clipsL.forEach((c, i) => {
    const open = one && i === 0 && o.intro, I = o.title ? Object.assign(cardClip(c, i, clipsL.length), { flow: open }) : null;
    if (open) jobs.push({ i, I: cardIntro(o.introText), D: Math.max(3.4, o.dur), prev: null, next: I });
    if (I) jobs.push({ i, I, D: o.dur, prev: one && i ? i - 1 : null }); else if (o.sting && one && i) jobs.push({ i, I: null, D: CARD_STING, prev: i - 1 });
  });
  for (let q = 0; q < jobs.length; q++) {
    const J = jobs[q]; if (job && job.cancel) return null;
    const A = J.prev != null ? await cardEdge(clipsL[J.prev], true, pieces[J.prev], ann, w, h) : null, B0 = await cardEdge(clipsL[J.i], false, pieces[J.i], ann, w, h);
    // the opening title uncovers the card of the first clip
    const B = J.next ? cardStart(J.next, o.dur, B0, w, h) : B0;
    const f = await cardFile(J.I, J.D, A, B, w, h, fps, job, k => onStep && onStep(q + k, jobs.length), B0); if (!f) return null; out[J.i].push(f);
  }
  return out;
}

/* ---------------------------------------------------------------- the same cards while a playlist is watched */
const cardView = (() => { const c = document.createElement('canvas'); c.id = 'cardView'; c.className = 'hidden'; const v = $('#annView'); v.parentNode.insertBefore(c, v.nextSibling); return c; })();
function cardStop() { if (CARD.raf) cancelAnimationFrame(CARD.raf); CARD.raf = 0; cardView.classList.add('hidden'); const d = CARD.done; CARD.done = null; if (d) d(false); }
function cardGrab() { if (video.readyState < 2) return null; const c = document.createElement('canvas'), r = frameRect(), k = devicePixelRatio || 1; c.width = Math.max(2, Math.round(r.w * k)); c.height = Math.max(2, Math.round(r.h * k)); const x = c.getContext('2d'); x.drawImage(video, 0, 0, c.width, c.height); if (!annView.classList.contains('hidden') && annView.width > 1) x.drawImage(annView, 0, 0, c.width, c.height); return c; }
// shows a card over the picture: A stays up while the video goes to `to`, then the card runs; true when it ran to its end
// next: { I, D } of the card that follows straight on this one
async function cardShow(I, D, to, next) {
  cardStop(); if (!hasVideo()) return false; const A = I && I.flow ? null : cardGrab(), r = frameRect(); Object.assign(cardView.style, { left: r.left + 'px', top: r.top + 'px', width: r.w + 'px', height: r.h + 'px' });
  const W = cardView.width = Math.max(2, Math.round(r.w * (devicePixelRatio || 1))), H = cardView.height = Math.max(2, Math.round(r.h * (devicePixelRatio || 1))), ctx = cardView.getContext('2d', { alpha: false }); if (A) ctx.drawImage(A, 0, 0, W, H); else { ctx.fillStyle = '#0a0f17'; ctx.fillRect(0, 0, W, H); }
  cardView.classList.remove('hidden'); video.pause(); let ok = true; const p = new Promise(rs => { CARD.done = v => { ok = v; rs(v); }; });
  if (Math.abs(video.currentTime - to) > 0.01) { const seen = new Promise(rs => { const f = () => { video.removeEventListener('seeked', f); rs(); }; video.addEventListener('seeked', f); setTimeout(f, 2500); }); video.currentTime = to; await seen; }
  if (!ok) return false; paintAnnotations(); const pic = cardGrab(), B = next ? cardStart(next.I, next.D, pic, W, H) : pic, back = I ? cardBack(pic || A, W, H) : null, s = performance.now();
  const step = () => { const u = (performance.now() - s) / 1000; if (u >= D) { CARD.raf = 0; cardView.classList.add('hidden'); const d = CARD.done; CARD.done = null; if (d) d(true); return; } try { paintCard(ctx, W, H, u, D, I, A, B, back); } catch (e) { cardStop(); return; } CARD.raf = requestAnimationFrame(step); };
  step(); return p;
}
['#plSting', '#plIntro', '#plIntroText', '#plTitle'].forEach(s => { const el = $(s), k = 'tq_' + s.slice(1); try { const v = localStorage.getItem(k); if (v != null) { if (el.type === 'checkbox') el.checked = v === '1'; else el.value = v; } } catch (e) { /* default */ } el.addEventListener('change', () => { try { localStorage.setItem(k, el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value); } catch (e) { /* ignore */ } }); });
cardView.onclick = () => { if (PL.active) cardStop(); };
