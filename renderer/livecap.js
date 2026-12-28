'use strict';
/* =====================================================================
   4.4 LIVE CAPTURE – tag a match while it is recorded
   Record a USB camera / capture card or a window / screen on this PC (a live stream) into the project's videos
   folder. Tags are made at the recording time, so when the recording stops it becomes the project's video with
   every tag in place – no sync. During the match: an instant replay of any tag, DVR-style rewind (←, Space,
   a click on the timeline) from the growing file while the recording goes on, and a pause for half-time.
   The data goes to the main process every second (capture.js), which writes it and keeps an index of the
   fragments; replays read byte ranges back and play them through MediaSource.
   ===================================================================== */
const CAP = {
  on: false, id: null, kind: 'mp4', mime: '', stream: null, rec: null, label: '', srcType: 'camera',
  t0: 0, pausedMs: 0, pausedAt: 0, paused: false, started: false,
  size: 0, initEnd: null, codecs: null, entries: [], chain: Promise.resolve(), pending: 0,
  out: '', name: '', dir: '', free: null, freeAt: 0, lastData: 0, failed: null, idxErr: null, finishing: false, warned: {}
};
const RP = { on: false, v: null, ms: null, sb: null, url: '', next: 0, until: null, gen: 0, q: Promise.resolve(), busy: false, tag: null, seenT: -1, seenAt: 0 };
const LC_Q = { '720': { w: 1280, h: 720, label: '720p HD', gbh: 1.4 }, '1080': { w: 1920, h: 1080, label: '1080p Full HD', gbh: 2.7 } };
const LC_GENERIC = new Set(['usb', 'video', 'audio', 'microphone', 'mic', 'input', 'device', 'digital', 'interface', 'default', 'communications', 'hd', 'capture', 'line', 'in', 'high', 'definition', 'array', 'stereo', 'mono', 'and', 'the']);

/* ---------------------------------------------------------------- CLOCK
   The file's timeline leaves out paused time (MediaRecorder pause), and so does this clock. */
function capTime() {
  if (!CAP.on || !CAP.started) return 0;
  const now = CAP.paused ? CAP.pausedAt : performance.now();
  return Math.max(0, (now - CAP.t0 - CAP.pausedMs) / 1000);
}
const capFmtGB = b => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.max(0, Math.round(b / 1048576)) + ' MB';
function capBusy(what) {
  if (!CAP.on && !CAP.finishing) return false;
  toast('⏺ A live match is being recorded – stop it first (■ Stop & finish) to ' + (what || 'do that'), 'bad', 4000);
  return true;
}

/* ---------------------------------------------------------------- ENTRY: the 🔴 Live button */
async function liveMenu() {
  if (CAP.on) { capPanelFocus(); return; }
  let pick = null;
  await Dlg.open('🔴 Live match', `<div class="lcmode">
      <button class="bigbtn" data-lm="rec"><b>📹 Record and tag</b><span>Record a USB camera / capture card, or a live stream playing on this PC, while you tag.
        Instant replays and rewind during the match, a pause for half-time – at the end the recording is the match video with every tag in place.</span></button>
      <button class="bigbtn" data-lm="clock"><b>⏱ Clock only – no video</b><span>Tag with a running clock (e.g. from the touchline) and line the tags up with the video later (📋 Match → Sync).</span></button>
    </div>`, [{ label: 'Cancel' }], { focus: false, onOpen: b => b.querySelectorAll('[data-lm]').forEach(x => { x.onclick = () => { pick = x.dataset.lm; $('#dlgX').click(); }; }) });
  if (pick === 'rec') return liveCaptureFlow();
  if (pick === 'clock') return liveClockToggle(true);
}

async function liveCaptureFlow() {
  if (!api.capStart || !window.MediaRecorder) { alert('Live capture works in the TACTIQ ANALYST app for Windows.'); return; }
  if (CAP.on || CAP.finishing) { capPanelFocus(); return; }
  if (typeof hideDashboard === 'function') hideDashboard();
  // a video is open → the live match goes into a new project
  if (hasVideo()) {
    const r = await Dlg.open('📹 Live capture', `<p>A video is open${project.info.name ? ' in <b>' + esc(project.info.name) + '</b>' : ''}. Live capture records a <b>new match video</b>, so it goes into a new project.</p>
      <p class="small muted">The current project stays as it is${project.file ? ' (it is saved now)' : ''}.</p>`, [{ label: 'Cancel' }, { label: '✚ New project for the live match', primary: true, value: 'new' }]);
    if (r !== 'new') return;
    if (project.file && dirty) { try { await writeProjectFile(true); } catch (e) { alert('Could not save the current project:\n' + fileTrouble(e)); return; } }
    capUnloadVideo();
    project = EMPTY_PROJECT();
    if (!(await openProjectForm('new', { live: true, fresh: true }))) { renderAll(); return; }
  } else if (!project.file) {
    if (!(await openProjectForm('new', { live: true }))) return;
  }
  if (!project.dir) { alert('Save the project first – the recording goes into its videos folder.'); return; }
  if (live.on) { live.on = false; live.running = false; }
  const sel = await capSourceDialog();
  if (!sel) { updateLiveClockUI(); renderAll(); return; }
  try { await capBegin(sel); }
  catch (e) { if (sel.stream) sel.stream.getTracks().forEach(t => t.stop()); capReset(); alert('The recording could not start:\n' + (e.message || e)); }
}
function capUnloadVideo() {
  try { video.pause(); } catch (e) { /* ignore */ }
  video.removeAttribute('src'); video.load();
  videoInfo = { path: '', name: '', size: 0, playPath: '' }; videoMeta = null;
}

/* ---------------------------------------------------------------- SOURCE DIALOG */
function capPrefs() { try { return JSON.parse(localStorage.getItem('tq_live_src') || '{}') || {}; } catch (e) { return {}; } }
async function capDevices() {
  let list = await navigator.mediaDevices.enumerateDevices();
  if (!list.some(d => d.kind === 'videoinput' && d.label)) {
    try { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(t => t.stop()); list = await navigator.mediaDevices.enumerateDevices(); } catch (e) { /* no camera, or blocked */ }
  }
  const mics = list.filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
  if (!mics.some(d => d.label)) {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); list = await navigator.mediaDevices.enumerateDevices(); } catch (e) { /* no microphone */ }
  }
  return { cams: list.filter(d => d.kind === 'videoinput'), mics: list.filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications') };
}
// a capture card's sound is a separate audio input with a similar name ("Cam Link 4K" ↔ "Digital Audio Interface (Cam Link 4K)")
function capMatchMic(camLabel, mics) {
  const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1 && !LC_GENERIC.has(w));
  const cw = new Set(words(camLabel)); let best = '', bestN = 0;
  mics.forEach(m => { const n = words(m.label).filter(w => cw.has(w)).length; if (n > bestN && m.deviceId !== 'default') { best = m.deviceId; bestN = n; } });
  return best;
}
async function capSourceDialog() {
  const pr = capPrefs(), win = (api.platform || '') === 'win32';
  const st = { type: pr.type === 'screen' ? 'screen' : 'camera', cam: pr.cam || '', mic: pr.mic, scr: '', scrAudio: pr.scrAudio != null ? pr.scrAudio : (win ? 'pc' : ''), quality: LC_Q[pr.quality] ? pr.quality : '720', prev: null, devs: null, sources: [] };
  const free = await api.capSpace(project.dir).catch(() => null);
  const hours = q => free && free.free ? Math.floor(free.free / (LC_Q[q].gbh * 1073741824)) : null;
  const tagsNote = events.length ? `<p class="small warn">This project already has ${events.length} tag${events.length > 1 ? 's' : ''} – they stay where they are; the recording starts at 00:00.</p>` : '';
  const html = `<div class="lc">
    <div class="lcsrc"><button data-lcsrc="camera">📷 Camera / capture card</button><button data-lcsrc="screen">🖥 Window or screen on this PC</button></div>
    <div id="lcCam">
      <div class="lcrow"><label>Camera</label><div class="lcline"><select id="lcCamSel"><option value="">Looking for cameras…</option></select><button class="small" id="lcCamRe" title="Look for cameras again (after plugging one in)">🔄</button></div></div>
      <div class="lcrow"><label>Sound</label><select id="lcMicSel"><option value="">No sound</option></select></div>
      <video id="lcPrev" autoplay muted playsinline></video>
      <p class="small muted">A capture card (Elgato Cam Link, AVerMedia, Magewell …) shows up here like a camera; its sound is chosen automatically when it has its own audio input.</p>
    </div>
    <div id="lcScr" class="hidden">
      <div class="lcline" style="margin-bottom:6px"><span class="small muted" style="flex:1">Choose the window that plays the match (a browser with the live stream, a player app …) or a whole screen.</span><button class="small" id="lcScrRe">🔄 Refresh</button></div>
      <div class="lcgrid" id="lcGrid"><div class="muted small">Looking for windows…</div></div>
      <div class="lcrow"><label>Sound</label><select id="lcScrAud"><option value="">No sound</option>${win ? '<option value="pc">PC sound – what you hear from the stream</option>' : ''}</select></div>
      <p class="small muted">Keep that window open while recording – it may be behind other windows, but not minimised. Turn off any pop-ups or notifications over it.</p>
    </div>
    <div class="lcrow"><label>Quality</label><select id="lcQual">${Object.entries(LC_Q).map(([k, q]) => `<option value="${k}">${q.label} – about ${q.gbh} GB an hour${k === '720' ? ' (recommended)' : ''}</option>`).join('')}</select></div>
    <div class="lcrow"><label>Saved in</label><span class="small"><b>${esc(project.info.name || 'this project')}</b> → videos${free && free.free ? ` · <span class="${hours('720') < 3 ? 'warn' : 'muted'}" id="lcFree">${capFmtGB(free.free)} free (about ${hours(st.quality)} hours)</span>` : ''}</span></div>
    ${tagsNote}
    <p class="small muted lchelp">During the match: tag as usual – voice, code window, hotkeys. <b>Click a tag</b> = instant replay · <b>←</b> rewinds · <b>Space</b> pauses the picture · <b>Esc</b> = back to live · <b>⏸ Pause</b> at half-time · <b>■ Stop &amp; finish</b> at the end. The recording itself never stops for a replay.</p>
  </div>`;
  let result = null;
  const stopPrev = () => { if (st.prev) { st.prev.getTracks().forEach(t => t.stop()); st.prev = null; } };
  const r = await Dlg.open('📹 Live capture – record while you tag', html, [{ label: 'Cancel' }, { label: '● Start recording', primary: true, value: 'ok', onClick: async () => {
    const btn = $('#dlgFoot .primary'); btn.disabled = true; btn.textContent = 'Starting…';
    try {
      const q = LC_Q[st.quality];
      let stream = null, label = '';
      if (st.type === 'camera') {
        const cam = (st.devs && st.devs.cams.find(c => c.deviceId === st.cam)) || null;
        if (!cam) { alert('Choose a camera (or plug one in and press 🔄).'); return false; }
        stopPrev();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: cam.deviceId }, width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: 25 } },
          audio: st.mic ? { deviceId: { exact: st.mic }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false
        });
        label = cam.label || 'Camera';
      } else {
        const s = st.sources.find(x => x.id === st.scr);
        if (!s) { alert('Choose the window or screen to record.'); return false; }
        const vc = { width: { max: q.w }, height: { max: q.h }, frameRate: { ideal: 25, max: 30 } }, snd = st.scrAudio === 'pc';
        await api.capPick({ id: s.id, audio: snd });
        try { stream = await navigator.mediaDevices.getDisplayMedia({ video: vc, audio: snd }); }
        catch (e) {   // no sound device to record from → the picture alone
          if (!snd) throw e;
          await api.capPick({ id: s.id, audio: false });
          stream = await navigator.mediaDevices.getDisplayMedia({ video: vc, audio: false });
        }
        if (snd && !stream.getAudioTracks().length) toast('The PC sound could not be recorded – recording the picture without sound', 'bad', 6000);
        label = s.name;
      }
      if (!stream || !stream.getVideoTracks().length) { alert('No picture from that source.'); return false; }
      try { localStorage.setItem('tq_live_src', JSON.stringify({ type: st.type, cam: st.cam, mic: st.mic || '', scrAudio: st.scrAudio, quality: st.quality })); } catch (e) { /* ignore */ }
      result = { stream, label, type: st.type, quality: st.quality };
    } catch (e) {
      alert('That source could not be opened:\n' + (e.message || e.name || e) + (st.type === 'camera' ? '\n\nIs the camera used by another program (Zoom, Teams, OBS …)? Close it and try again.' : ''));
      return false;
    } finally { btn.disabled = false; btn.textContent = '● Start recording'; }
  } }], { focus: false, onOpen: b => {
    const showType = () => {
      b.querySelectorAll('[data-lcsrc]').forEach(x => x.classList.toggle('on', x.dataset.lcsrc === st.type));
      b.querySelector('#lcCam').classList.toggle('hidden', st.type !== 'camera');
      b.querySelector('#lcScr').classList.toggle('hidden', st.type !== 'screen');
      if (st.type === 'camera') { if (!st.devs) loadCams(); else preview(); } else { stopPrev(); if (!st.sources.length) loadSources(); }
    };
    const preview = async () => {
      stopPrev();
      const v = b.querySelector('#lcPrev'); if (!st.cam) { v.srcObject = null; return; }
      try { st.prev = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: st.cam }, width: { ideal: 640 }, height: { ideal: 360 } } }); if (!b.isConnected || st.type !== 'camera') { stopPrev(); return; } v.srcObject = st.prev; }
      catch (e) { v.srcObject = null; toast('No picture from this camera: ' + (e.message || e.name), 'bad', 3500); }
    };
    const loadCams = async () => {
      const cs = b.querySelector('#lcCamSel'), ms = b.querySelector('#lcMicSel');
      st.devs = await capDevices().catch(() => ({ cams: [], mics: [] }));
      if (!st.devs.cams.length) { cs.innerHTML = '<option value="">No camera found – plug it in, then 🔄</option>'; st.cam = ''; }
      else {
        if (!st.devs.cams.some(c => c.deviceId === st.cam)) st.cam = st.devs.cams[0].deviceId;
        cs.innerHTML = st.devs.cams.map((c, i) => `<option value="${esc(c.deviceId)}">${esc(c.label || 'Camera ' + (i + 1))}</option>`).join(''); cs.value = st.cam;
      }
      ms.innerHTML = '<option value="">No sound</option>' + st.devs.mics.map((m, i) => `<option value="${esc(m.deviceId)}">${esc(m.label || 'Microphone ' + (i + 1))}</option>`).join('');
      const cam = st.devs.cams.find(c => c.deviceId === st.cam);
      if (st.mic == null || !st.devs.mics.some(m => m.deviceId === st.mic)) st.mic = cam ? capMatchMic(cam.label, st.devs.mics) : '';
      ms.value = st.mic || '';
      preview();
    };
    const loadSources = async () => {
      const g = b.querySelector('#lcGrid'); g.innerHTML = '<div class="muted small">Looking for windows…</div>';
      st.sources = await api.capSources().catch(e => { g.innerHTML = '<div class="bad small">' + esc(e.message || e) + '</div>'; return []; });
      if (!st.sources.length) { if (!g.querySelector('.bad')) g.innerHTML = '<div class="muted small">No window found. Start the stream (browser, player app), then 🔄 Refresh.</div>'; return; }
      st.sources.sort((x, y) => (x.kind === 'screen') - (y.kind === 'screen'));
      if (!st.sources.some(s => s.id === st.scr)) st.scr = '';
      g.innerHTML = st.sources.map(s => `<button data-lcid="${esc(s.id)}" class="${s.id === st.scr ? 'on' : ''}" title="${esc(s.name)}">${s.thumb ? `<img src="${s.thumb}" alt="">` : '<div class="lcnoimg">🖥</div>'}<span>${s.kind === 'screen' ? '🖥 ' : '🗔 '}${esc(s.name)}</span></button>`).join('');
      g.querySelectorAll('[data-lcid]').forEach(x => { x.onclick = () => { st.scr = x.dataset.lcid; g.querySelectorAll('[data-lcid]').forEach(y => y.classList.toggle('on', y === x)); }; x.ondblclick = () => $('#dlgFoot .primary').click(); });
    };
    b.querySelectorAll('[data-lcsrc]').forEach(x => { x.onclick = () => { st.type = x.dataset.lcsrc; showType(); }; });
    b.querySelector('#lcCamSel').onchange = e => { st.cam = e.target.value; const cam = st.devs && st.devs.cams.find(c => c.deviceId === st.cam); const m = cam ? capMatchMic(cam.label, st.devs.mics) : ''; if (m) { st.mic = m; b.querySelector('#lcMicSel').value = m; } preview(); };
    b.querySelector('#lcMicSel').onchange = e => { st.mic = e.target.value; };
    b.querySelector('#lcCamRe').onclick = () => { st.devs = null; loadCams(); };
    b.querySelector('#lcScrRe').onclick = loadSources;
    b.querySelector('#lcScrAud').value = st.scrAudio; b.querySelector('#lcScrAud').onchange = e => { st.scrAudio = e.target.value; };
    const qs = b.querySelector('#lcQual'); qs.value = st.quality;
    qs.onchange = e => { st.quality = e.target.value; const f = b.querySelector('#lcFree'); if (f && free) f.textContent = capFmtGB(free.free) + ' free (about ' + hours(st.quality) + ' hours)'; };
    showType();
  } });
  stopPrev();
  if (r !== 'ok' || !result) { if (result && result.stream) result.stream.getTracks().forEach(t => t.stop()); return null; }
  return result;
}

/* ---------------------------------------------------------------- RECORDING */
function capFileBase() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const i = project.info || {}, vs = i.home && i.away ? ' ' + i.home + ' vs ' + i.away : '';
  return `Live ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}${vs}`;
}
function capReset() {
  Object.assign(CAP, { on: false, id: null, stream: null, rec: null, started: false, t0: 0, pausedMs: 0, pausedAt: 0, paused: false, size: 0, initEnd: null, codecs: null, entries: [], chain: Promise.resolve(), pending: 0, lastData: 0, failed: null, idxErr: null, warned: {} });
}
// sel: { stream, label, type, quality } – the test suite passes its own stream here too
async function capBegin(sel) {
  const stream = sel.stream;
  const pref = (localStorage.getItem('tq_live_fmt') || '').toLowerCase();   // 'webm' forces the other format (troubleshooting, tests)
  const types = pref === 'webm' ? ['video/webm;codecs=vp8,opus'] : ['video/mp4;codecs=avc1,opus', 'video/webm;codecs=vp8,opus'];
  const mimeType = types.find(t => MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new Error('this PC cannot record video (no MP4 or WebM recorder)');
  const kind = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
  const vt = stream.getVideoTracks()[0], set = vt ? vt.getSettings() : {};
  const px = (set.width || 1280) * (set.height || 720);
  const vbr = Math.round(clamp(px / (1280 * 720) * 3.2e6, 1.2e6, 8e6));
  const r = await api.capStart({ dir: project.dir, base: capFileBase(), kind, projectFile: project.file });
  capReset();
  Object.assign(CAP, { on: true, id: r.id, kind, mime: mimeType, stream, label: sel.label || '', srcType: sel.type || 'camera', out: r.out, name: r.name, dir: project.dir, lastData: performance.now(), quality: sel.quality || '720' });
  try {
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: vbr, audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 1000 });
    CAP.rec = rec;
    rec.ondataavailable = ev => { if (ev.data && ev.data.size) capSend(ev.data); };
    rec.onerror = ev => capFail(new Error((ev.error && (ev.error.message || ev.error.name)) || 'the recorder stopped'));
    // the source went away (camera unplugged, window closed)
    stream.getVideoTracks().forEach(t => { t.onended = () => { if (CAP.on && !CAP.finishing && CAP.stream === stream) capSourceLost(); }; });
    CAP.t0 = performance.now();
    await new Promise((res, rej) => { const tm = setTimeout(() => rej(new Error('the recorder did not start')), 8000); rec.onstart = () => { clearTimeout(tm); CAP.t0 = performance.now(); CAP.started = true; res(); }; try { rec.start(1000); } catch (e) { clearTimeout(tm); rej(e); } });
  } catch (e) {
    try { if (CAP.rec && CAP.rec.state !== 'inactive') CAP.rec.stop(); } catch (e2) { /* ignore */ }
    capReset(); await api.capDiscard(r.id).catch(() => {});
    throw e;
  }
  live.on = true; live.running = true; live.base = 0;
  const lv = $('#capLive'); lv.srcObject = stream; lv.muted = true; lv.classList.remove('hidden'); lv.play().catch(() => {});
  $('#drop').classList.add('hidden');
  capFreeSpace(true);
  updateLiveClockUI(); renderAll(); capRenderBar();
  if (typeof AppLog !== 'undefined') AppLog.send('info', 'live capture started: ' + CAP.label + ' ' + (set.width || '?') + 'x' + (set.height || '?') + ' ' + kind + ' ' + Math.round(vbr / 1000) + ' kbps');
  toast('● Recording – tag as usual. Click a tag for an instant replay', 'ok', 3500);
}
function capSend(blob) {
  CAP.pending++;
  const id = CAP.id;
  CAP.chain = CAP.chain.then(async () => {
    if (CAP.failed || CAP.id !== id) return;
    const buf = new Uint8Array(await blob.arrayBuffer());
    const rep = await api.capChunk(id, buf);
    capMerge(rep);
    CAP.lastData = performance.now();
  }).catch(err => capFail(err)).finally(() => { CAP.pending--; });
}
function capMerge(rep) {
  if (!rep) return;
  rep.entries.forEach((e, i) => { CAP.entries[rep.from + i] = e; });
  CAP.size = rep.size; CAP.initEnd = rep.initEnd; CAP.codecs = rep.codecs;
  if (rep.err && !CAP.idxErr) { CAP.idxErr = rep.err; toast('Instant replays are not available for this recording (' + rep.err + '). The recording itself goes on.', 'bad', 7000); }
}
async function capFail(err) {
  if (CAP.failed || !CAP.on) return;
  CAP.failed = String((err && err.message) || err);
  if (typeof AppLog !== 'undefined') AppLog.send('error', 'live capture: ' + CAP.failed);
  alert('The live recording stopped:\n' + CAP.failed + '\n\nThe video recorded so far is kept – it is finished now.');
  capStop(true);
}
function capSourceLost() {
  toast('⚠ The ' + (CAP.srcType === 'camera' ? 'camera' : 'window') + ' stopped sending a picture – the recording was finished', 'bad', 8000);
  capStop(true);
}
function capPause() {
  if (!CAP.on || CAP.paused || CAP.finishing) return;
  try { CAP.rec.pause(); } catch (e) { toast('Could not pause: ' + e.message, 'bad'); return; }
  CAP.pausedAt = performance.now(); CAP.paused = true; live.running = false;
  toast('⏸ Recording paused – the picture is not recorded now. Press ● Resume when play starts again', 'info', 5000);
  capRenderBar(); updateTime();
}
function capResume() {
  if (!CAP.on || !CAP.paused) return;
  try { CAP.rec.resume(); } catch (e) { toast('Could not resume: ' + e.message, 'bad'); return; }
  CAP.pausedMs += performance.now() - CAP.pausedAt; CAP.paused = false; live.running = true;
  CAP.lastData = performance.now();          // no data came during the pause: no “no data” warning right after it
  toast('● Recording again', 'ok', 2000);
  capRenderBar(); updateTime();
}
async function capAskStop() {
  if (!CAP.on || CAP.finishing) return;
  const r = await Dlg.open('■ Stop the recording?', `<p>The recording stops and is finished into the match video of <b>${esc(project.info.name || 'this project')}</b> – with all ${events.length} tag${events.length === 1 ? '' : 's'} in place.</p>
    <p class="small muted">Recorded ${fmtTime(capTime())}${CAP.paused ? ' (paused now)' : ''} · ${capFmtGB(CAP.size)}. A finished recording cannot be continued; for more, start a new live capture.</p>`,
  [{ label: 'Keep recording' }, { label: '■ Stop & finish', primary: true, value: 'stop' }]);
  if (r === 'stop') capStop(false);
}
async function capStop(forced) {
  if (!CAP.on || CAP.finishing) return;
  CAP.finishing = true;
  rpToLive();
  const endT = capTime();
  // running phases (start / end codes) end with the recording
  try { Object.keys(open).forEach(id => { const c = VOC.codesById[id]; if (c) toggleDuration(c, endT, {}, 'stop'); }); } catch (e) { /* ignore */ }
  const rec = CAP.rec;
  if (rec && rec.state !== 'inactive') {
    await new Promise(res => { const tm = setTimeout(res, 6000); rec.onstop = () => { clearTimeout(tm); res(); }; try { rec.stop(); } catch (e) { clearTimeout(tm); res(); } });
  }
  try { await CAP.chain; } catch (e) { /* reported */ }
  if (CAP.stream) CAP.stream.getTracks().forEach(t => t.stop());
  const lv = $('#capLive'); lv.srcObject = null; lv.classList.add('hidden'); lv.classList.remove('pip');
  live.on = true; live.running = false; live.base = endT;   // a tag made while finishing goes at the end
  CAP.on = false;
  capRenderBar();
  const box = $('#capFin'); box.classList.remove('hidden');
  $('#capFinBar').style.width = '0%'; $('#capFinTxt').textContent = 'Putting the recording together (no quality loss)…';
  const id = CAP.id;
  let res = null;
  try { res = await api.capFinish(id); } catch (e) { res = { ok: false, error: e.message || String(e) }; }
  box.classList.add('hidden');
  const n = events.length;
  if (res.ok) {
    live.on = false; live.base = 0;
    await loadVideo({ path: res.path, name: res.name, size: res.size }, true);
    markDirty();
    try { if (project.file) await writeProjectFile(true); } catch (e) { /* autosave tries again */ }
    if (typeof AppLog !== 'undefined') AppLog.send('info', 'live capture finished: ' + res.path + ' ' + Math.round(res.duration) + ' s');
    toast(`✔ The recording is now the match video – ${fmtTime(res.duration)}, ${n} tag${n === 1 ? '' : 's'} in place`, 'ok', 6000);
  } else if (res.raw) {
    const use = confirm('The recording could not be finished:\n' + res.error + '\n\nThe recorded data is kept here:\n' + res.raw + '\n\nOK = open it as it is (it plays, but jumping around may be slower)\nCancel = leave it (you can try again from the videos folder)');
    live.on = false; live.base = 0;
    if (use) { await loadVideo({ path: res.raw, name: res.raw.split(/[\\/]/).pop(), size: res.size || 0 }, true); markDirty(); try { if (project.file) await writeProjectFile(true); } catch (e) { /* ignore */ } }
  } else if (res.error !== 'nothing was recorded' || !forced) alert('The recording could not be finished:\n' + res.error);
  live.on = false; live.base = 0;
  capReset(); CAP.finishing = false;
  updateLiveClockUI(); renderAll(); capRenderBar();
}
async function capFreeSpace(force) {
  if (!CAP.on || (!force && performance.now() - CAP.freeAt < 30000)) return;
  CAP.freeAt = performance.now();
  const f = await api.capSpace(CAP.dir).catch(() => null);
  CAP.free = f && f.free != null ? f.free : null;
  if (CAP.free != null && CAP.free < 1073741824 && !CAP.warned.disk) { CAP.warned.disk = true; toast('⚠ Less than 1 GB free on the disk – the recording stops when it is full', 'bad', 9000); }
}
if (api.onCapProgress) api.onCapProgress(p => { $('#capFinBar').style.width = (p.percent || 0) + '%'; $('#capFinTxt').textContent = p.duration ? `${p.percent || 0}% – ${fmtTime(p.seconds || 0)} of ${fmtTime(p.duration)}` : 'Putting the recording together…'; });

/* ---------------------------------------------------------------- CAPTURE BAR */
function capPanelFocus() { const b = $('#capBar'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
// narrow video area: shorter bars, the small live picture below the REC bar
function capLayout() {
  const w = $('#videoWrap'), narrow = w.clientWidth < 980;
  w.classList.toggle('capnarrow', narrow);
  const bar = $('#capBar'), pip = $('#capLive'), tag = $('#capPipTag');
  if (!pip.classList.contains('pip')) { pip.style.top = ''; tag.style.top = ''; return; }
  const pipW = Math.min(w.clientWidth * 0.28, 360);
  const clash = !bar.classList.contains('hidden') && bar.offsetLeft + bar.offsetWidth + 12 > w.clientWidth - 12 - pipW;
  const top = clash ? bar.offsetTop + bar.offsetHeight + 8 : 22;
  tag.style.top = top + 'px'; pip.style.top = (top + 22) + 'px';
}
window.addEventListener('resize', () => { if (CAP.on) capLayout(); });
function capRenderBar() {
  const bar = $('#capBar');
  bar.classList.toggle('hidden', !CAP.on);
  $('#videoWrap').classList.toggle('capturing', CAP.on);   // messages go under the REC bar
  if (CAP.on) capLayout();
  if (!CAP.on) { bar.innerHTML = ''; bar.dataset.k = ''; return; }
  const k = (CAP.paused ? 'p' : 'r');
  if (bar.dataset.k !== k) {
    bar.dataset.k = k;
    bar.innerHTML = `<span class="rec" id="capRecT"></span>
      ${CAP.paused ? '<button class="small primary" id="capResume" title="Record again (2nd half)">● Resume recording</button>' : '<button class="small" id="capPause" title="Half-time: stop recording for a while – the clock waits too">⏸ Pause</button>'}
      <button class="small danger" id="capStopB" title="End the recording – it becomes the match video">■ Stop &amp; finish</button>
      <button class="small" id="capSnd" title="Listen to the live sound">${$('#capLive').muted ? '🔈' : '🔊'}</button>
      <span class="small muted" id="capInfo"></span>`;
    const pb = bar.querySelector('#capPause'), rb = bar.querySelector('#capResume');
    if (pb) pb.onclick = capPause; if (rb) rb.onclick = capResume;
    bar.querySelector('#capStopB').onclick = capAskStop;
    bar.querySelector('#capSnd').onclick = e => { const lv = $('#capLive'); lv.muted = !lv.muted; e.target.textContent = lv.muted ? '🔈' : '🔊'; };
  }
  bar.classList.toggle('paused', CAP.paused);
  const t = bar.querySelector('#capRecT'); if (t) t.textContent = (CAP.paused ? 'PAUSED ' : 'REC ') + fmtTime(capTime());
  const set = CAP.stream && CAP.stream.getVideoTracks()[0] ? CAP.stream.getVideoTracks()[0].getSettings() : {};
  const stalled = !CAP.paused && CAP.started && performance.now() - CAP.lastData > 6000;
  const info = bar.querySelector('#capInfo');
  if (info) {
    info.innerHTML = (stalled ? '<span class="bad">⚠ no data arriving – check the source</span> · ' : '') + esc((CAP.label || '').slice(0, 38)) + (set.width ? ` · ${set.width}×${set.height}` : '') + ` · ${capFmtGB(CAP.size)}` + (CAP.free != null ? ` · ${capFmtGB(CAP.free)} free` : '');
  }
}

/* ---------------------------------------------------------------- REPLAY / DVR (MediaSource from the growing file) */
function rpMime() { return CAP.codecs && CAP.codecs.length ? (CAP.kind === 'mp4' ? 'video/mp4' : 'video/webm') + '; codecs="' + CAP.codecs.join(', ') + '"' : ''; }
function rpComplete() {   // entries whose data is all on disk (from the start)
  const E = CAP.entries; let n = E.length;
  while (n > 0 && !(E[n - 1] && E[n - 1].e != null && E[n - 1].e <= CAP.size && E[n - 1].t != null)) n--;
  return n;
}
function rpEdge() {        // the latest moment that can be replayed now
  const E = CAP.entries, n = rpComplete(); if (!n) return 0;
  return n < E.length && E[n].t != null ? E[n].t : E[n - 1].t + 0.9;
}
const rpWait = sb => new Promise((res, rej) => { const ok = () => { sb.removeEventListener('error', bad); res(); }; const bad = () => { sb.removeEventListener('updateend', ok); rej(new Error('the replay data could not be read')); }; sb.addEventListener('updateend', ok, { once: true }); sb.addEventListener('error', bad, { once: true }); });
async function rpAppend(bytes) { const sb = RP.sb; if (!sb) return; if (sb.updating) await rpWait(sb); sb.appendBuffer(bytes); await rpWait(sb); }
async function rpRemove(a, b) { const sb = RP.sb; if (!sb || !(b > a)) return; if (sb.updating) await rpWait(sb); sb.remove(a, b); await rpWait(sb); }
function rpBufEnd() { const sb = RP.sb, v = RP.v; if (!sb || !v) return 0; const t = v.currentTime; for (let i = 0; i < sb.buffered.length; i++) if (t >= sb.buffered.start(i) - 0.3 && t <= sb.buffered.end(i) + 0.05) return sb.buffered.end(i); return t; }
function rpQueue(fn) { RP.q = RP.q.then(fn).catch(err => { console.error(err); toast('Replay: ' + (err.message || err), 'bad', 4000); rpToLive(); }); return RP.q; }
async function rpOpen(g) {
  const mime = rpMime();
  if (!mime || !window.MediaSource || !MediaSource.isTypeSupported(mime)) throw new Error('replays are not possible for this recording format (' + (mime || 'unknown') + ')');
  const v = $('#capReplay'), ms = new MediaSource(), url = URL.createObjectURL(ms);
  v.src = url;
  await new Promise((res, rej) => { const tm = setTimeout(() => rej(new Error('the replay player did not start')), 5000); ms.addEventListener('sourceopen', () => { clearTimeout(tm); res(); }, { once: true }); });
  if (g !== RP.gen) { URL.revokeObjectURL(url); return false; }
  const sb = ms.addSourceBuffer(mime); sb.mode = 'segments';
  Object.assign(RP, { v, ms, sb, url, on: true, next: 0 });
  v.volume = video.volume; v.muted = video.muted;
  const init = await api.capRead(CAP.id, 0, CAP.initEnd);
  if (g !== RP.gen) return false;
  await rpAppend(init);
  return true;
}
async function rpFeed(g) {
  if (!RP.on || g !== RP.gen) return;
  const E = CAP.entries;
  for (let guard = 0; guard < 10; guard++) {
    const n = rpComplete(), v = RP.v;
    if (RP.next >= n) break;
    if (rpBufEnd() - v.currentTime > 9) break;
    if (RP.until != null && E[RP.next].t > RP.until + 1.5) break;
    let j = RP.next; const o = E[j].o; let e = E[j].e;
    while (j + 1 < n && E[j + 1].t - E[RP.next].t < 3 && E[j + 1].e - o < 16e6) { j++; e = E[j].e; }
    const bytes = await api.capRead(CAP.id, o, e);
    if (!bytes || g !== RP.gen || !RP.on) return;
    try { await rpAppend(bytes); }
    catch (err) {
      if (err && err.name === 'QuotaExceededError') { await rpRemove(0, Math.max(0, v.currentTime - 4)); if (g !== RP.gen) return; await rpAppend(bytes); }
      else throw err;
    }
    RP.next = j + 1;
  }
  const sb = RP.sb, v = RP.v;
  if (sb && sb.buffered.length && v.currentTime - sb.buffered.start(0) > 45) await rpRemove(0, v.currentTime - 15);
}
// play the recording from t (until: back to live at that moment; paused: show the picture and wait)
function rpGo(t, opts = {}) {
  if (!CAP.on) return Promise.resolve();
  const n = rpComplete();
  if (!n || CAP.initEnd == null || CAP.idxErr) { toast(CAP.idxErr ? 'Replays are not available for this recording' : 'Replays are ready a few seconds after the recording starts', 'info', 2500); return Promise.resolve(); }
  const g = ++RP.gen;
  RP.until = opts.until != null ? opts.until : null; RP.tag = opts.tag || null;
  return rpQueue(async () => {
    if (g !== RP.gen) return;
    const E = CAP.entries, edge = rpEdge();
    t = clamp(t, E[0].t, Math.max(E[0].t, edge - 0.45));
    if (!RP.on) { if (!(await rpOpen(g))) return; rpShow(true); }
    const v = RP.v, sb = RP.sb;
    const inBuf = [...Array(sb.buffered.length)].some((_, i) => t >= sb.buffered.start(i) && t < sb.buffered.end(i) - 0.15);
    if (!inBuf) {
      if (sb.buffered.length) await rpRemove(0, Infinity);
      if (g !== RP.gen) return;
      let k = 0; const m = rpComplete();
      for (let i = 0; i < m; i++) { if (E[i].t > t + 0.001) break; if (E[i].k) k = i; }
      RP.next = k;
      await rpFeed(g);
      if (g !== RP.gen) return;
    }
    v.currentTime = t;
    if (opts.paused) v.pause(); else v.play().catch(() => {});
    rpRender();
  });
}
function rpShow(on) {
  $('#capReplay').classList.toggle('hidden', !on);
  $('#capLive').classList.toggle('pip', on);
  $('#capPipTag').classList.toggle('hidden', !on);
  $('#capRpBar').classList.toggle('hidden', !on);
  $('#tlRpHead').classList.toggle('hidden', !on);
  if (on) { RP.liveMuted = $('#capLive').muted; $('#capLive').muted = true; }
  else if (RP.liveMuted != null) { $('#capLive').muted = RP.liveMuted; RP.liveMuted = null; }
  capRenderBar(); capLayout();
}
function rpToLive(why) {
  RP.gen++;
  if (!RP.on) return;
  RP.on = false;
  const v = RP.v;
  try { v.pause(); } catch (e) { /* ignore */ }
  if (v) { v.removeAttribute('src'); v.load(); }
  if (RP.url) URL.revokeObjectURL(RP.url);
  Object.assign(RP, { ms: null, sb: null, url: '', next: 0, until: null, tag: null });
  rpShow(false);
  if (why === 'done') toast('● Back to live', 'info', 1300);
  if (why === 'edge') toast('● Caught up – live again', 'info', 1300);
}
// 5.0: a replay that stands still although it should run is pushed on – over a hole in the recording (the PC was busy for
// a moment) or, when the data is there, by a small step
function rpStuck(v) {
  const now = performance.now(), t = v.currentTime;
  if (v.paused || v.seeking || Math.abs(t - RP.seenT) > 0.002) { RP.seenT = t; RP.seenAt = now; return; }
  if (now - RP.seenAt < 1200 || !RP.sb) return;
  const b = RP.sb.buffered; let to = null;
  for (let i = 0; i < b.length && to == null; i++) { if (t >= b.start(i) - 0.05 && t < b.end(i) - 0.3) to = t + 0.04; else if (b.start(i) > t) to = b.start(i) + 0.01; }
  RP.seenAt = now; if (to == null) return;
  AppLog.send('warn', `replay stood still at ${t.toFixed(2)} s (state ${v.readyState}) – on to ${to.toFixed(2)} s`);
  v.currentTime = to; v.play().catch(() => {});
}
// called from the clock tick: end of a tag replay, caught up with the recording, feeding more data
function rpTick() {
  if (!RP.on || !RP.v) return;
  const v = RP.v;
  rpStuck(v);
  if (RP.until != null && !v.paused && v.currentTime >= RP.until - 0.05) { rpToLive('done'); return; }
  if (!v.paused && !v.seeking && RP.next >= rpComplete() && rpBufEnd() - v.currentTime < 0.35 && capTime() - v.currentTime < 4) { rpToLive('edge'); return; }
  if (!RP.busy) { RP.busy = true; const g = RP.gen; rpQueue(() => rpFeed(g)).finally(() => { RP.busy = false; }); }
}
function rpRender() {
  const bar = $('#capRpBar');
  if (!RP.on || !RP.v) return;
  if (!bar.dataset.ready) {
    bar.dataset.ready = '1';
    bar.innerHTML = `<span class="rpt" id="rpT"></span>
      <button class="small" id="rpBack" title="Back 5 s (←)">⏪ 5 s</button><button class="small" id="rpPlay" title="Play / pause the replay (Space)">⏸</button><button class="small" id="rpFwd" title="Forward 5 s (→)">5 s ⏩</button>
      <button class="small primary" id="rpLive" title="Back to the live picture (Esc)">● LIVE</button>
      <span class="small muted rpnote">new tags still go at the live time</span>`;
    bar.querySelector('#rpBack').onclick = () => capSeek(-5);
    bar.querySelector('#rpFwd').onclick = () => capSeek(5);
    bar.querySelector('#rpPlay').onclick = () => capSpace();
    bar.querySelector('#rpLive').onclick = () => rpToLive();
  }
  const v = RP.v, behind = Math.max(0, capTime() - v.currentTime);
  $('#rpT').textContent = $('#videoWrap').classList.contains('capnarrow')
    ? '⟲ ' + fmtTime(v.currentTime) + ' · −' + fmtTime(behind)
    : (RP.tag ? '⟲ ' + RP.tag + ' ' : '⟲ REPLAY ') + fmtTime(v.currentTime) + '  ·  ' + fmtTime(behind) + ' behind live' + (RP.until != null ? '  ·  then live' : '');
  $('#rpPlay').textContent = v.paused ? '▶' : '⏸';
  $('#capPipTag').textContent = '● LIVE ' + fmtTime(capTime()) + (CAP.paused ? ' (paused)' : '');
}

/* ---------------------------------------------------------------- what the app's controls do while recording */
function capSpace() {   // Space / ▶: pause the picture (DVR) or play / pause the replay – never the recording
  if (!CAP.on) return;
  if (RP.on && RP.v) { const v = RP.v; if (v.paused) v.play().catch(() => {}); else v.pause(); rpRender(); return; }
  rpGo(rpEdge() - 0.45, { paused: true });
}
function capSeek(d) {   // ← / →: rewind into the recording; forward up to live
  if (!CAP.on) return;
  if (RP.on && RP.v) {
    const t = RP.v.currentTime + d;
    if (d > 0 && t >= rpEdge() - 0.6) { rpToLive('edge'); return; }
    rpGo(t, { paused: RP.v.paused }); return;
  }
  if (d < 0) rpGo(capTime() + d);
}
function capStep(n) { if (!RP.on || !RP.v) return; RP.v.pause(); rpGo(RP.v.currentTime + n * 0.04, { paused: true }); }
function capReplayTag(ev) { if (!CAP.on || !ev) return; rpGo(ev.start, { until: Math.max(ev.end, ev.start + 1.5), tag: ev.code || '' }); }
function capReplayFrom(t) { if (!CAP.on) return; rpGo(t); }
function capToLive() { if (RP.on) rpToLive(); }
function capVoice(cmd) {   // voice "pause" / "play" never stop the recording
  if (cmd === 'pause') { if (RP.on && RP.v && !RP.v.paused) { RP.v.pause(); toast('Replay paused', 'info'); } else toast('The live recording keeps going – use ⏸ Pause at half-time', 'info', 2500); return; }
  if (cmd === 'play') { if (RP.on && RP.v && RP.v.paused) { RP.v.play().catch(() => {}); toast('Playing the replay', 'info'); } else toast('Live', 'info'); }
}

/* ---------------------------------------------------------------- keys, clock tick, timeline head */
HOOKS.key.push(e => {
  if (!CAP.on || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.key === 'Escape' || e.key === 'End') { if (RP.on) { e.preventDefault(); rpToLive(); return true; } return false; }
  if (e.key === ',' || e.key === '.') { if (RP.on) { e.preventDefault(); capStep(e.key === ',' ? -1 : 1); return true; } return false; }
  return false;   // Space and the arrows reach togglePlay() / seek(), which call capSpace() / capSeek()
});
let capTickN = 0;
HOOKS.tick.push(() => {
  if (!CAP.on && !RP.on) return;
  capTickN++;
  if (capTickN % 6 === 0) { const pb = $('#btnPlay'), lbl = RP.on && RP.v && !RP.v.paused ? '⏸ Pause' : '▶ Play'; if (pb.textContent !== lbl) pb.textContent = lbl; }   // ▶ / ⏸ show the replay
  if (RP.on) {
    if (capTickN % 6 === 0) { rpTick(); rpRender(); }
    const h = $('#tlRpHead'); if (h && RP.v) h.style.left = (TL_NAME + RP.v.currentTime * tlPps()) + 'px';
  }
  if (CAP.on && capTickN % 15 === 0) { capRenderBar(); capFreeSpace(false); }
});
$('#capPipTag').onclick = () => rpToLive();
$('#capLive').addEventListener('click', () => { if (RP.on) rpToLive(); else capSpace(); });
$('#capReplay').addEventListener('click', () => capSpace());
$('#volRange').addEventListener('input', () => { if (RP.v) { RP.v.volume = video.volume; RP.v.muted = video.muted; } });
$('#btnMute').addEventListener('click', () => { if (RP.v) RP.v.muted = video.muted; });
const dLiveBtn = $('#dLive'); if (dLiveBtn) dLiveBtn.onclick = () => { hideDashboard(); liveMenu(); };

/* ---------------------------------------------------------------- unfinished recordings (app closed while recording) */
async function capCheckPending() {
  if (!api.capPending) return;
  const list = await api.capPending().catch(() => []);
  for (const r of list) {
    while (Dlg.isOpen()) await new Promise(res => setTimeout(res, 700));
    const name = String(r.out || '').split(/[\\/]/).pop(), when = new Date(r.started).toLocaleString();
    const a = await Dlg.open('📹 Unfinished live recording', `<p>A live recording from <b>${esc(when)}</b> (${capFmtGB(r.size)}) was not finished – the app was closed while it was recording.</p>
      <p>Finish it now? It becomes <b>${esc(name)}</b>${r.projectFile ? ', the video of its project' : ''}.</p><p class="small muted">${esc(r.raw)}</p>`,
    [{ label: 'Later' }, { label: '🗑 Delete it', danger: true, value: 'del' }, { label: '✔ Finish the video', primary: true, value: 'fin' }]);
    if (a === 'del') { if (confirm('Delete the unfinished recording?\n' + r.raw + '\n\nThis cannot be undone.')) await api.capRecover(r.raw, 'discard'); continue; }
    if (a !== 'fin') continue;
    const box = $('#capFin'); box.classList.remove('hidden'); $('#capFinBar').style.width = '0%'; $('#capFinTxt').textContent = 'Putting the recording together…';
    CAP.finishing = true;
    const res = await api.capRecover(r.raw, 'finish').catch(e => ({ ok: false, error: e.message }));
    CAP.finishing = false; box.classList.add('hidden');
    if (!res.ok) { alert('The recording could not be finished:\n' + res.error + (res.raw ? '\n\nThe data is kept here:\n' + res.raw : '')); continue; }
    const vid = { path: res.path, name: res.name, size: res.size };
    if (r.projectFile && project.file === r.projectFile) {
      if (!hasVideo()) { await loadVideo(vid, true); markDirty(); try { await writeProjectFile(true); } catch (e) { /* ignore */ } toast('✔ The recording is now the video of this project', 'ok', 5000); }
      else toast('✔ Saved: ' + res.path, 'ok', 6000);
    } else if (r.projectFile && api.readProject) {
      // link it to its project (only when that project has no video yet)
      let linked = false;
      try {
        const pr = await api.readProject(r.projectFile);
        if (!pr.error) { const p = JSON.parse(pr.text); if (!p.video || !p.video.path) { p.video = Object.assign({}, p.video || {}, vid); await api.writeProject({ file: r.projectFile, text: JSON.stringify(p), backup: true }); linked = true; } }
      } catch (e) { /* not linked */ }
      toast(linked ? '✔ Finished – open its project to see the video with the tags' : '✔ Saved: ' + res.path, 'ok', 7000);
    } else toast('✔ Saved: ' + res.path, 'ok', 7000);
  }
}
window.addEventListener('DOMContentLoaded', () => { setTimeout(() => { capCheckPending().catch(e => console.error(e)); }, 3500); });
