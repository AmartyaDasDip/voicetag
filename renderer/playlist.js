'use strict';
/* =====================================================================
   Playlist: watch selected clips back-to-back and export them
   (one video, separate clips, or one folder per player) with title
   cards, captions and freeze-frame drawings.
   ===================================================================== */
const PL = { codes: new Set(), excluded: new Set(), queue: [], idx: -1, active: false, job: null, run: 0, card: false, shown: false, pick: [], pickName: '' };
function playlistItems() {
  const pp = $('#plPlayer').value, po = $('#plOutcome').value, pl = $('#plLabel').value;
  if (typeof plSource === 'function' && plSource() === 'clips') return clipItems().filter(e => !pp || e.playerId === pp);
  if (typeof plSource === 'function' && plSource() === 'pick') return pickItems().filter(e => !pp || e.playerId === pp);   // 5.0: chosen in the matrix
  const [lg, ll] = pl ? pl.split('|') : [];
  return sortedEvents().filter(e => (!PL.codes.size || PL.codes.has(e.codeId)) && (!pp || e.playerId === pp) && (!po || e.outcomeId === po) && (!pl || (e.labels || {})[lg] === ll));
}
function clipName(e) { return [e.playerId ? playerLabel(e) : '', e.code, e.outcome].filter(Boolean).join(' – '); }
function renderPlaylist() {
  const used = config.codes.filter(c => events.some(e => e.codeId === c.id));
  [...PL.codes].forEach(id => { if (!used.some(c => c.id === id)) PL.codes.delete(id); });
  const clipMode = typeof plSource === 'function' && plSource() !== 'events', pickMode = clipMode && plSource() === 'pick';
  $('#plCodes').innerHTML = pickMode ? `<span class="muted small">Chosen in the Matrix tab: ${esc(PL.pickName || '')}. Untick what you do not want.</span>` : clipMode ? '<span class="muted small">Clips you made with [ In / Out ] and ✂ Clip. Filters: player only.</span>' : used.length
    ? used.map(c => `<span class="chip ${PL.codes.has(c.id) ? 'on' : ''}" data-plc="${esc(c.id)}"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)} <span class="muted">${events.filter(e => e.codeId === c.id).length}</span></span>`).join('')
    : '<span class="muted small">Tag something first. Then pick codes here (none picked = all).</span>';
  const items = playlistItems();
  const playing = PL.active ? PL.queue[PL.idx] : null;
  $('#plTable tbody').innerHTML = items.map(e => `<tr data-id="${e.id}" class="${playing && playing.id === e.id ? 'playing' : ''}">
    <td><input type="checkbox" data-plx="${e.id}" ${PL.excluded.has(e.id) ? '' : 'checked'}></td>
    <td><span class="tlink" data-plgo="${e.id}">${esc(matchClock(e.t) || fmtTime(e.start))}</span></td>
    <td>${esc(clipName(e))}${(e.drawings || []).length ? ' ✏' : ''}${e.note ? ' 📝' : ''}${Object.values(e.labels || {}).length ? ' <span class="muted small">' + esc(Object.values(e.labels).join(', ')) + '</span>' : ''}</td>
    <td class="muted small">${fmtDur(e.end - e.start)}${e.clipId ? ` <button class="small danger" data-delclip="${esc(e.clipId)}" title="Delete clip">✕</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${clipMode ? 'No saved clips yet. Set [ In and Out ] under the video, then press ✂ Clip.' : 'No clips match.'}</td></tr>`;
  const sel = items.filter(e => !PL.excluded.has(e.id));
  $('#plInfo').textContent = sel.length + ' clip(s), ' + fmtTime(sel.reduce((s, e) => s + e.end - e.start, 0)) + ' total';
}
HOOKS.render.push(tab => { if (tab === 'playlist' || (!tab && !$('#tab-playlist').classList.contains('hidden'))) renderPlaylist(); });
$('#plCodes').addEventListener('click', e => {
  const c = e.target.closest('[data-plc]'); if (!c) return;
  const id = c.dataset.plc; PL.codes.has(id) ? PL.codes.delete(id) : PL.codes.add(id);
  renderPlaylist();
});
['#plPlayer', '#plOutcome', '#plLabel'].forEach(s => $(s).onchange = renderPlaylist);
$('#plAll').onchange = e => { playlistItems().forEach(x => e.target.checked ? PL.excluded.delete(x.id) : PL.excluded.add(x.id)); renderPlaylist(); };
$('#plTable').addEventListener('change', e => { const x = e.target.closest('[data-plx]'); if (!x) return; const id = /^[cs]_/.test(x.dataset.plx) ? x.dataset.plx : Number(x.dataset.plx); x.checked ? PL.excluded.delete(id) : PL.excluded.add(id); renderPlaylist(); });
$('#plTable').addEventListener('click', e => {
  const dc = e.target.closest('[data-delclip]');
  if (dc) { if (confirm('Delete this clip?')) { checkpoint(); clips = clips.filter(c => c.id !== dc.dataset.delclip); renderAll(); autosave(); } return; }
  const g = e.target.closest('[data-plgo]'); if (!g) return;
  const key = g.dataset.plgo, items = selectedClips(); const i = items.findIndex(x => String(x.id) === key);
  if (i >= 0) startPlaylist(items, i); else { const ev = playlistItems().find(x => String(x.id) === key); if (ev && hasVideo()) video.currentTime = ev.start; }
});
const selectedClips = () => playlistItems().filter(e => !PL.excluded.has(e.id));
// cards: with the title cards and sweeps – in the show (🎤 Present); just watching goes from clip to clip at once
function startPlaylist(items, from = 0, cards = typeof Show !== 'undefined' && Show.on) {
  if (!hasVideo()) { toast('Open the video first', 'bad'); return; }
  if (!items.length) { toast('No clips selected', 'bad'); return; }
  PL.queue = items; PL.active = true; PL.shown = false; PL.cards = cards; plGo(from);
}
function plGo(i) {
  if (i < 0 || i >= PL.queue.length) { plStop(); return; }
  PL.idx = i;
  const c = PL.queue[i], first = !PL.shown; PL.shown = true;
  Draw.hideShow(); if (typeof cardStop === 'function') cardStop();
  // 5.0: in the show the title card or the sweep comes over the picture first, as in the exported video
  const o = PL.cards && typeof cardOpts === 'function' ? cardOpts() : {}, run = ++PL.run, go = () => { if (!PL.active || PL.run !== run) return; if (Math.abs(video.currentTime - c.start) > 0.05) video.currentTime = c.start; Draw.prevT = c.start; PL.card = false; video.play(); };
  const open = first && i === 0 && !!o.intro, I = o.title ? Object.assign(cardClip(c, i, PL.queue.length), { flow: open }) : null;
  Draw.prevT = c.start; PL.card = !!(o.title || open || (o.sting && !first));
  const card = () => { if (!PL.active || PL.run !== run) return; if (I) cardShow(I, o.dur, c.start).then(go); else go(); };
  if (open) cardShow(cardIntro(o.introText), Math.max(3.4, o.dur), c.start, I && { I, D: o.dur }).then(card); else if (I) card(); else if (PL.card) cardShow(null, CARD_STING, c.start).then(go); else { video.currentTime = c.start; video.play(); }
  $('#plBanner').classList.remove('hidden');
  $('#plBanner').textContent = `▶ ${i + 1}/${PL.queue.length}  ${clipName(c)}  ·  ${matchClock(c.t) || fmtTime(c.t)}`;
  renderPlaylist();
}
HOOKS.tick.push(() => {
  if (!PL.active) return;
  const c = PL.queue[PL.idx];
  if (c && !PL.card && !video.seeking && !Draw.showing && (video.currentTime >= c.end || video.ended)) {   // 5.0: also when the video ends before the clip
    if (typeof Show !== 'undefined' && Show.on && Show.wait) { if (!PL.hold) { PL.hold = true; video.pause(); const n = PL.queue[PL.idx + 1]; $('#plBanner').textContent = n ? `⏭ Space: next – ${clipName(n)}` : '⏭ Space: end of the playlist'; showTick(); } } else plGo(PL.idx + 1);
  }
});
function plStop() { PL.hold = false; PL.active = false; PL.idx = -1; PL.shown = false; PL.card = false; PL.run++; if (typeof cardStop === 'function') cardStop(); Draw.hideShow(); video.pause(); $('#plBanner').classList.add('hidden'); renderPlaylist(); }
$('#plPlay').onclick = () => startPlaylist(selectedClips(), 0);
$('#plStop').onclick = plStop;
$('#plNext').onclick = () => { if (PL.active) plGo(PL.idx + 1); };
$('#plPrev').onclick = () => { if (PL.active) plGo(Math.max(0, PL.idx - 1)); };

/* ---- images for title cards and captions (made here, burned in by ffmpeg) ---- */
function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\s+/), lines = []; let line = '';
  words.forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
  if (line) lines.push(line);
  return lines;
}
// 5.0: the title cards, the sweeps between clips and the caption bar are drawn in cards.js

async function exportVideo(mode) {
  const clips = selectedClips();
  if (!clips.length) { toast('No clips selected', 'bad'); return; }
  if (!api.isDesktop) { alert('Video export only works in the installed desktop app.'); return; }
  if (!videoInfo.path) { alert('Open the match video first (the original file is needed to cut the clips).'); return; }
  const ff = await api.ffmpegInfo();
  if (!ff.available) { alert('The video tool (ffmpeg) is missing from this installation.'); return; }
  if (PL.job || (typeof Ann !== 'undefined' && Ann.exporting) || (typeof V3 !== 'undefined' && V3.exporting)) { toast('Another video is being saved – wait until it is finished', 'bad', 3000); return; }
  const fast = $('#plQuality').value === 'fast';
  const co = cardOpts(), wantCards = !fast && (co.title || (mode === 'single' && (co.intro || (co.sting && clips.length > 1)))), wantCap = !fast && $('#plCaption').checked, wantDraw = !fast && $('#plDraw').checked;
  const wantAnn = !fast && $('#plAnn').checked && typeof annSpan === 'function' && (TR.anns || []).length > 0;
  const W = video.videoWidth || 1280, H = video.videoHeight || 720;
  $('#plProgress').classList.remove('hidden'); $('#plBar').style.width = '0%'; $('#plProgText').textContent = 'Preparing…';
  const btns = ['#plExportOne', '#plExportSep', '#plExportPlayer'].map(s => $(s)); btns.forEach(b => b.disabled = true);
  const job = PL.job = { cancel: false };
  try {
    const xmode = mode === 'player' ? 'separate' : mode;
    const defaultName = inProj('clips', (videoInfo.name || 'match').replace(/\.[^.]+$/, '') + ' - ' + [...new Set(clips.map(c => c.code))].join('+') + '.mp4');
    // 3.3: the annotations are drawn into the clips – first where to save, then the annotation layers, then the cut
    // 5.0: a clip with ⏸ stops or 🐌 slow motion is exported piece by piece; its annotation layer covers all of it
    const pieces = clips.map(c => { if (!wantAnn || !stopsOn()) return null; const s0 = Math.max(0, c.start); if (annPieces(s0, c.end).plain) return null; return annPieces(s0, c.end, wantDraw ? (c.drawings || []).filter(d => d.t >= s0 && d.t < c.end) : []); });
    const spans = clips.map((c, i) => !wantAnn ? null : pieces[i] ? [Math.max(0, c.start), c.end] : annSpan(Math.max(0, c.start), c.end));
    const layers = []; let cards = null;
    if (spans.some(Boolean) || wantCards) { const pt = await api.exportTarget({ mode: xmode, defaultName }); if (!pt || !pt.ok) return; }
    const hh = Math.min(H, 1080), ww = Math.round(W * hh / H / 2) * 2;
    if (wantCards) {
      cards = await cardFiles(clips, co, xmode, ww, Math.round(hh / 2) * 2, clamp(Math.round(1 / frameDur()), 20, 30), job, pieces, wantAnn, (k, n) => { $('#plBar').style.width = Math.round(k / n * 100) + '%'; $('#plProgText').textContent = `🎬 Title cards – ${Math.min(n, Math.floor(k) + 1)} of ${n}`; });
      if (!cards || job.cancel) { api.annOverlaysDrop(); toast('Export cancelled', 'bad'); return; }
    }
    if (spans.some(Boolean)) {
      const todo = spans.filter(Boolean).length;
      let done = 0;
      for (let i = 0; i < clips.length; i++) {
        if (!spans[i]) continue;
        const lay = await annOverlayFile(spans[i][0], spans[i][1], ww, hh, (k, n) => {
          $('#plBar').style.width = Math.round((done + k / n) / todo * 100) + '%';
          $('#plProgText').textContent = `✨ Drawing the annotations – clip ${done + 1} of ${todo} (${Math.round(k / n * 100)}%)`;
        }, job, pieces[i]);
        if (!lay || job.cancel) { api.annOverlaysDrop(); toast('Export cancelled', 'bad'); return; }
        layers[i] = lay; done++;
      }
      $('#plBar').style.width = '0%';
    }
    const payload = clips.map((c, i) => ({
      start: Math.max(0, c.start), end: c.end, name: clipName(c),
      folder: mode === 'player' ? (c.playerId ? playerLabel(c) + (c.name ? ' ' + c.name : '') : 'No player') : '',
      cards: cards ? cards[i] : [],
      caption: wantCap ? captionPNG(c, W, H) : null,
      drawings: wantDraw ? (c.drawings || []).filter(d => d.t >= c.start && d.t <= c.end).map(d => ({ t: d.t, dur: d.dur || 3, png: drawingPNG(d.shapes, W, H) })) : [],
      overlay: layers[i] || null, pieces: pieces[i] ? pieces[i].list.map(p => p.hold ? { hold: p.hold, T: p.T } : { v0: p.v0, v1: p.v1, rate: p.rate }) : null
    }));
    const r = await api.exportClips({
      videoPath: videoInfo.playPath || videoInfo.path, mode: xmode, quality: fast ? 'fast' : 'accurate',
      titleDur: co.dur, defaultName, useTarget: layers.some(Boolean) || wantCards,
      clips: payload
    });
    if (r.ok) { toast('Video export finished' + (layers.some(Boolean) ? ' – with the annotations' : ''), 'ok', 3000); if (r.path) api.showInFolder(r.path); }
    else if (!r.canceled) alert('Export failed:\n\n' + r.error);
  } catch (e) {
    api.annOverlaysDrop && api.annOverlaysDrop();
    alert('Export failed:\n\n' + (e && e.message || e));
  } finally {
    PL.job = null;
    $('#plProgress').classList.add('hidden');
    btns.forEach(b => b.disabled = false);
  }
}
api.onExportProgress(p => {
  $('#plBar').style.width = p.percent + '%';
  $('#plProgText').textContent = p.stage === 'joining' ? 'Joining clips…' : `Clip ${Math.min(p.index + 1, p.count)} of ${p.count} – ${p.percent}%`;
});
$('#plExportOne').onclick = () => exportVideo('single');
$('#plExportSep').onclick = () => exportVideo('separate');
$('#plExportPlayer').onclick = () => exportVideo('player');
$('#plCancel').onclick = () => { if (PL.job) PL.job.cancel = true; api.cancelExport(); };
