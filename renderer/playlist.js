'use strict';
/* =====================================================================
   Playlist: watch selected clips back-to-back and export them
   (one video, separate clips, or one folder per player) with title
   cards, captions and freeze-frame drawings.
   ===================================================================== */
const PL = { codes: new Set(), excluded: new Set(), queue: [], idx: -1, active: false, job: null };
function playlistItems() {
  const pp = $('#plPlayer').value, po = $('#plOutcome').value, pl = $('#plLabel').value;
  if (typeof plSource === 'function' && plSource() === 'clips') return clipItems().filter(e => !pp || e.playerId === pp);
  const [lg, ll] = pl ? pl.split('|') : [];
  return sortedEvents().filter(e => (!PL.codes.size || PL.codes.has(e.codeId)) && (!pp || e.playerId === pp) && (!po || e.outcomeId === po) && (!pl || (e.labels || {})[lg] === ll));
}
function clipName(e) { return [e.playerId ? playerLabel(e) : '', e.code, e.outcome].filter(Boolean).join(' – '); }
function renderPlaylist() {
  const used = config.codes.filter(c => events.some(e => e.codeId === c.id));
  [...PL.codes].forEach(id => { if (!used.some(c => c.id === id)) PL.codes.delete(id); });
  const clipMode = typeof plSource === 'function' && plSource() === 'clips';
  $('#plCodes').innerHTML = clipMode ? '<span class="muted small">Clips you made with [ In / Out ] and ✂ Clip. Filters: player only.</span>' : used.length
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
$('#plTable').addEventListener('change', e => { const x = e.target.closest('[data-plx]'); if (!x) return; const id = /^c_/.test(x.dataset.plx) ? x.dataset.plx : Number(x.dataset.plx); x.checked ? PL.excluded.delete(id) : PL.excluded.add(id); renderPlaylist(); });
$('#plTable').addEventListener('click', e => {
  const dc = e.target.closest('[data-delclip]');
  if (dc) { if (confirm('Delete this clip?')) { checkpoint(); clips = clips.filter(c => c.id !== dc.dataset.delclip); renderAll(); autosave(); } return; }
  const g = e.target.closest('[data-plgo]'); if (!g) return;
  const key = g.dataset.plgo, items = selectedClips(); const i = items.findIndex(x => String(x.id) === key);
  if (i >= 0) startPlaylist(items, i); else { const ev = playlistItems().find(x => String(x.id) === key); if (ev && hasVideo()) video.currentTime = ev.start; }
});
const selectedClips = () => playlistItems().filter(e => !PL.excluded.has(e.id));
function startPlaylist(items, from = 0) {
  if (!hasVideo()) { toast('Open the video first', 'bad'); return; }
  if (!items.length) { toast('No clips selected', 'bad'); return; }
  PL.queue = items; PL.active = true; plGo(from);
}
function plGo(i) {
  if (i < 0 || i >= PL.queue.length) { plStop(); return; }
  PL.idx = i;
  const c = PL.queue[i];
  Draw.hideShow();
  video.currentTime = c.start; Draw.prevT = c.start; video.play();
  $('#plBanner').classList.remove('hidden');
  $('#plBanner').textContent = `▶ ${i + 1}/${PL.queue.length}  ${clipName(c)}  ·  ${matchClock(c.t) || fmtTime(c.t)}`;
  renderPlaylist();
}
HOOKS.tick.push(() => {
  if (!PL.active) return;
  const c = PL.queue[PL.idx];
  if (c && !video.seeking && !Draw.showing && (video.currentTime >= c.end || video.ended)) plGo(PL.idx + 1);   // 5.0: also when the video ends before the clip
});
function plStop() { PL.active = false; PL.idx = -1; Draw.hideShow(); video.pause(); $('#plBanner').classList.add('hidden'); renderPlaylist(); }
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
function titleCardPNG(e, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0e1621'); g.addColorStop(1, '#16283c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const code = VOC.codesById[e.codeId];
  ctx.fillStyle = code ? code.color : '#3ea6ff'; ctx.fillRect(W * 0.08, H * 0.3, W * 0.012, H * 0.4);
  const x = W * 0.11; let y = H * 0.38;
  ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(H * 0.085)}px "Segoe UI", Arial`; ctx.fillText(e.code + (e.outcome ? ' – ' + e.outcome : ''), x, y);
  y += H * 0.09;
  ctx.fillStyle = '#cfe3ff'; ctx.font = `600 ${Math.round(H * 0.055)}px "Segoe UI", Arial`;
  if (e.playerId) { ctx.fillText(playerLabel(e) + (e.name ? '  ·  ' + e.name : ''), x, y); y += H * 0.07; }
  ctx.fillStyle = '#8fa3b8'; ctx.font = `400 ${Math.round(H * 0.04)}px "Segoe UI", Arial`;
  const meta = [matchClock(e.t) ? "Match " + matchClock(e.t) : fmtTime(e.t), match.info.opponent ? 'vs ' + match.info.opponent : '', match.info.date].filter(Boolean).join('   ·   ');
  ctx.fillText(meta, x, y); y += H * 0.08;
  if (e.note) {
    ctx.fillStyle = '#ffd23b'; ctx.font = `italic 500 ${Math.round(H * 0.045)}px "Segoe UI", Arial`;
    wrapText(ctx, '“' + e.note + '”', W * 0.8).slice(0, 4).forEach(l => { ctx.fillText(l, x, y); y += H * 0.06; });
  }
  return c.toDataURL('image/png');
}
function captionPNG(e, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const bh = H * 0.075, by = H - bh - H * 0.04, fs = Math.round(bh * 0.5);
  ctx.font = `600 ${fs}px "Segoe UI", Arial`;
  const txt = clipName(e) + (matchClock(e.t) ? '   ' + matchClock(e.t) : '');
  const w = ctx.measureText(txt).width + bh * 1.2;
  ctx.globalAlpha = 0.82; ctx.fillStyle = '#0b0f14'; ctx.fillRect(W * 0.03, by, w, bh);
  ctx.globalAlpha = 1; const code = VOC.codesById[e.codeId]; ctx.fillStyle = code ? code.color : '#3ea6ff'; ctx.fillRect(W * 0.03, by, bh * 0.15, bh);
  ctx.fillStyle = '#fff'; ctx.fillText(txt, W * 0.03 + bh * 0.45, by + bh * 0.66);
  return c.toDataURL('image/png');
}

async function exportVideo(mode) {
  const clips = selectedClips();
  if (!clips.length) { toast('No clips selected', 'bad'); return; }
  if (!api.isDesktop) { alert('Video export only works in the installed desktop app.'); return; }
  if (!videoInfo.path) { alert('Open the match video first (the original file is needed to cut the clips).'); return; }
  const ff = await api.ffmpegInfo();
  if (!ff.available) { alert('The video tool (ffmpeg) is missing from this installation.'); return; }
  if (PL.job || (typeof Ann !== 'undefined' && Ann.exporting) || (typeof V3 !== 'undefined' && V3.exporting)) { toast('Another video is being saved – wait until it is finished', 'bad', 3000); return; }
  const fast = $('#plQuality').value === 'fast';
  const wantTitle = !fast && $('#plTitle').checked, wantCap = !fast && $('#plCaption').checked, wantDraw = !fast && $('#plDraw').checked;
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
    const layers = [];
    if (spans.some(Boolean)) {
      const pt = await api.exportTarget({ mode: xmode, defaultName });
      if (!pt || !pt.ok) return;
      const hh = Math.min(H, 1080), ww = Math.round(W * hh / H / 2) * 2, todo = spans.filter(Boolean).length;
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
      title: wantTitle ? titleCardPNG(c, W, H) : null,
      caption: wantCap ? captionPNG(c, W, H) : null,
      drawings: wantDraw ? (c.drawings || []).filter(d => d.t >= c.start && d.t <= c.end).map(d => ({ t: d.t, dur: d.dur || 3, png: drawingPNG(d.shapes, W, H) })) : [],
      overlay: layers[i] || null, pieces: pieces[i] ? pieces[i].list.map(p => p.hold ? { hold: p.hold, T: p.T } : { v0: p.v0, v1: p.v1, rate: p.rate }) : null
    }));
    const r = await api.exportClips({
      videoPath: videoInfo.playPath || videoInfo.path, mode: xmode, quality: fast ? 'fast' : 'accurate',
      titleDur: Number(config.general.titleDur) || 2.5, defaultName, useTarget: layers.some(Boolean),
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
