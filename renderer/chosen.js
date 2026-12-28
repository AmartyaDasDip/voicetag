/* TACTIQ ANALYST – 🎯 AI tracking of only the players you choose (4.0).
   Not everyone needs tracking: the analyst clicks the 2 – 8 players he wants on the picture (the AI puts a box on
   every person), chooses for how long, and the AI follows exactly those players in one pass over the video
   (engine/worker.js → followMany). Each one gets his own track (an existing track is carried on); a player who is lost
   stops on his own while the others go on – click him again later (tracking mode) to carry him on. */
'use strict';
const CH = { on: false, picks: [], dur: 30, run: null, hover: -1 };
const CH_MAX = 8;
const chView = $('#chooseView');

const chooseAvailable = () => !!(api.aiFollowMany && api.aiDetect && hasVideo() && videoInfo && (videoInfo.playPath || videoInfo.path));
function chooseStart(o = {}) {
  if (!hasVideo()) { toast('Open a video first', 'bad'); return; }
  if (!chooseAvailable()) { toast('🎯 Tracking chosen players works in the installed desktop app', 'bad', 4000); return; }
  if (typeof FOL !== 'undefined' && FOL.on) { toast('🎯 The AI is following a player – wait until it has finished (or press Esc)', 'bad', 4000); return; }
  if (CH.run) return;
  if (typeof Ann !== 'undefined' && Ann.on) annClose();
  video.pause();
  CH.on = true; CH.picks = []; CH.hover = -1; if (o.dur) CH.dur = o.dur;
  chView.classList.remove('hidden');
  pickRefresh(true);
  chooseBar(); choosePaint();
}
function chooseEnd() {
  CH.on = false; CH.picks = []; CH.hover = -1;
  chView.classList.add('hidden');
  if (!CH.run) $('#chooseBar').classList.add('hidden');
  pickRefresh();
}
// the boxes of the picture, the chosen ones numbered
function choosePaint() {
  if (!CH.on) return;
  const r = frameRect(), c = chView;
  c.style.left = r.left + 'px'; c.style.top = r.top + 'px'; c.style.width = r.w + 'px'; c.style.height = r.h + 'px';
  const w = Math.round(r.w * devicePixelRatio), h = Math.round(r.h * devicePixelRatio);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d'), W = c.width, H = c.height, lw = Math.max(1.2, W / 900);
  ctx.clearRect(0, 0, W, H);
  const boxes = pickBoxes();
  if (!boxes.length) {
    const fs = Math.max(12, Math.round(H * 0.024)), s = PK.err ? '👥 The players could not be found here: ' + PK.err : '👥 looking for the players…';
    ctx.font = `600 ${fs}px "TQ Barlow", "Segoe UI", sans-serif`; const tw = ctx.measureText(s).width + fs * 1.4;
    ctx.fillStyle = 'rgba(8,12,18,.85)'; ctx.fillRect(W / 2 - tw / 2, fs * 0.8, tw, fs * 1.9); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, W / 2, fs * 1.75);
    return;
  }
  boxes.forEach((b, i) => {
    const x = b.x * W, y = b.y * H, bw = b.w * W, bh = b.h * H, k = CH.picks.findIndex(p => p.b === b), hov = i === CH.hover;
    if (k >= 0) {
      // chosen: a cyan frame with corner marks, a glow, his number in the order of choosing
      ctx.save(); ctx.shadowColor = '#3ef0ff'; ctx.shadowBlur = lw * 8; ctx.lineWidth = lw * 2.4; ctx.strokeStyle = '#3ef0ff'; ctx.strokeRect(x, y, bw, bh); ctx.restore();
      ctx.fillStyle = 'rgba(62,240,255,.12)'; ctx.fillRect(x, y, bw, bh);
      const fs = Math.max(11, Math.min(18, Math.round(bh * 0.26))), s = String(k + 1);
      ctx.beginPath(); ctx.arc(x + bw / 2, y - fs * 0.95, fs * 0.8, 0, Math.PI * 2); ctx.fillStyle = '#3ef0ff'; ctx.fill();
      ctx.font = `700 ${fs}px "TQ Barlow Condensed", "Arial Narrow", sans-serif`; ctx.fillStyle = '#03121a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x + bw / 2, y - fs * 0.92);
    } else {
      ctx.setLineDash(hov ? [] : [lw * 4, lw * 3]); ctx.lineWidth = hov ? lw * 2.2 : lw * 1.2;
      ctx.strokeStyle = hov ? '#ff4fd8' : 'rgba(255,255,255,.75)'; ctx.strokeRect(x, y, bw, bh); ctx.setLineDash([]);
      if (hov) { ctx.fillStyle = 'rgba(255,79,216,.12)'; ctx.fillRect(x, y, bw, bh); }
    }
  });
}
function chooseBar() {
  const bar = $('#chooseBar');
  bar.classList.remove('hidden');
  if (CH.run) {
    const r = CH.run, done = r.final;
    const chips = r.ids.map((id, i) => {
      const tk = TR.tracks.find(x => x.id === id), st = r.status.get(id) || {};
      const say = st.reason ? ({ lost: 'lost', unsure: 'unsure', out: 'left the picture', cut: 'camera cut', noplayer: 'not found', end: 'to the end', limit: '✓', stopped: 'stopped', keyframe: '✓' }[st.reason] || st.reason) : '';
      return `<span class="chchip ${st.reason && !['limit', 'end', 'keyframe'].includes(st.reason) ? 'warn' : ''}"><b>${i + 1}</b> ${esc(tk ? trackLabel(tk) : '?')} <i>${st.last != null ? fmtTime(st.last) : '…'}${say ? ' · ' + esc(say) : ''}</i></span>`;
    }).join('');
    bar.innerHTML = `<span class="chtitle">🎯 ${done ? 'TRACKED' : 'TRACKING'} ${r.ids.length} PLAYERS</span>${chips}
      ${done ? '<button class="small" id="chOk">OK</button>' : `<span class="small muted">${fmtTime(r.now || r.t0)}</span><button class="small danger" id="chStop" title="Stop (Esc) – what is tracked so far stays">Stop</button>`}`;
    const s = bar.querySelector('#chStop'); if (s) s.onclick = () => api.aiFollowCancel();
    const ok = bar.querySelector('#chOk'); if (ok) ok.onclick = () => { CH.run = null; bar.classList.add('hidden'); };
    return;
  }
  const names = CH.picks.map((p, i) => { const tk = pickTrackOf(p.b); return `<span class="chchip"><b>${i + 1}</b> ${tk ? esc(trackLabel(tk)) : esc(teamName(pickTeamGuess(p.b.shirt, p.b.kit)))}</span>`; }).join('');
  bar.innerHTML = `<span class="chtitle">🎯 TRACK CHOSEN PLAYERS</span><span class="small muted">${CH.picks.length ? '' : 'click 2–8 players on the picture (click again to un-choose)'}</span>${names}
    <label class="small">for <select id="chDur" class="small">${[[10, '10 s'], [20, '20 s'], [30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min']].concat(clipIO.out != null && clipIO.out > video.currentTime + 1 ? [['out', 'to OUT ' + fmtTime(clipIO.out)]] : []).map(([v, n]) => `<option value="${v}" ${String(v) === String(CH.dur) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <button class="small primary" id="chGo" ${CH.picks.length ? '' : 'disabled'} title="The AI follows these players from this picture on">▶ Track ${CH.picks.length || ''} ${CH.picks.length === 1 ? 'player' : 'players'}</button>
    <button class="small" id="chCancel" title="Cancel (Esc)">Cancel</button>`;
  bar.querySelector('#chDur').onchange = e => { CH.dur = e.target.value === 'out' ? 'out' : Number(e.target.value); };
  bar.querySelector('#chGo').onclick = chooseRun;
  bar.querySelector('#chCancel').onclick = chooseEnd;
}
chView.addEventListener('mousemove', e => {
  if (!CH.on) return;
  const r = chView.getBoundingClientRect(), i = pickBoxAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  if (i !== CH.hover) { CH.hover = i; chView.style.cursor = i >= 0 ? 'pointer' : 'default'; choosePaint(); }
});
chView.addEventListener('mousedown', e => {
  if (!CH.on || e.button !== 0) return;
  const r = chView.getBoundingClientRect(), i = pickBoxAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  if (i < 0) return;
  const b = pickBoxes()[i], k = CH.picks.findIndex(p => p.b === b);
  if (k >= 0) CH.picks.splice(k, 1);
  else if (CH.picks.length >= CH_MAX) { toast(`🎯 At most ${CH_MAX} players at a time`, 'info'); return; }
  else CH.picks.push({ b });
  chooseBar(); choosePaint();
});

// the run: tracks for the chosen players (existing ones carried on), the engine follows them all at once
async function chooseRun() {
  if (!CH.picks.length || CH.run) return;
  const t = video.currentTime, maxSec = CH.dur === 'out' ? Math.max(1, clipIO.out - t) : Number(CH.dur) || 30;
  checkpoint();
  const seeds = [], ids = [];
  CH.picks.forEach(p => {
    const [x, y] = pickFeet(p.b);
    let tk = pickTrackOf(p.b, t);
    if (tk) setPoint(tk, t, { x, y, src: 'manual', vis: 'v' }); else tk = pickNewTrack(p.b, t);
    if (ids.includes(tk.id)) return;
    seeds.push({ id: tk.id, x, y }); ids.push(tk.id);
  });
  chooseEnd();
  // their markers on the video, so the analyst sees them being followed
  if (!TR.settings.overlay && !TR.on) TR.settings.overlay = true;
  autosave(); renderTrackTab(); if (typeof paintTracking === 'function') paintTracking(true);
  const run = CH.run = { t0: t, ids, status: new Map(), now: t, final: false }, no = workNo;
  chooseBar();
  const byId = id => TR.tracks.find(x => x.id === id);
  api.onAiFollow(m => {
    if (CH.run !== run || no !== workNo) return;
    if (m.type === 'mpoints') {
      Object.entries(m.points).forEach(([id, pts]) => { const tk = byId(id); if (tk && pts.length) { addFollowPoints(tk, pts, t); const st = run.status.get(id) || {}; st.last = pts[pts.length - 1].t; run.status.set(id, st); } });
      run.now = Math.max(run.now, ...Object.values(m.points).map(p => p.length ? p[p.length - 1].t : 0));
      if (typeof paintTracking === 'function') paintTracking(true); if (typeof render2D === 'function') render2D(true); chooseBar();
    } else if (m.type === 'mprogress') { run.now = Math.max(run.now, m.t); chooseBar(); }
  });
  let r;
  try { r = await api.aiFollowMany({ video: videoInfo.playPath || videoInfo.path, t, seeds, maxSec, stride: 2 }); }
  catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
  if (no !== workNo) { CH.run = null; $('#chooseBar').classList.add('hidden'); return r; }      // another match is open now
  if (!r || r.ok === false) { CH.run = null; $('#chooseBar').classList.add('hidden'); toast('🎯 Tracking the chosen players did not work: ' + ((r && r.error) || 'unknown error'), 'bad', 6000); renderTrackTab(); return r; }
  // the final, smoothed points (camera movement taken out) replace the ones shown while it ran
  (r.targets || []).forEach(q => { const tk = byId(q.id); if (tk) { addFollowPoints(tk, q.points || [], t); run.status.set(q.id, { last: q.last, reason: q.reason }); } });
  addFollowCamera(r.camera);
  run.final = true;
  autosave(); renderTrackTab(); if (typeof paintTracking === 'function') paintTracking(true); if (typeof render2D === 'function') render2D(true);
  if (typeof V3 !== 'undefined') V3.dirty = true;
  chooseBar();
  const bad = (r.targets || []).filter(q => !['limit', 'end', 'keyframe'].includes(q.reason));
  toast(bad.length ? `🎯 ${ids.length - bad.length} of ${ids.length} players tracked to the end – the others stopped where they were lost (click them again in tracking mode to go on)` : `🎯 All ${ids.length} players tracked`, bad.length ? 'info' : 'ok', 5500);
  setTimeout(() => { if (CH.run === run) { CH.run = null; $('#chooseBar').classList.add('hidden'); } }, 15000);
  return r;
}

/* ---------------------------------------------------------------- wiring */
HOOKS.key.unshift(e => {
  if (!CH.on && !(CH.run && !CH.run.final)) return false;
  if (e.key === 'Escape') { e.preventDefault(); if (CH.on) chooseEnd(); else api.aiFollowCancel(); return true; }
  if (e.key === 'Enter' && CH.on && CH.picks.length) { e.preventDefault(); chooseRun(); return true; }
  return false;
});
HOOKS.render.push(tab => { if (CH.on && (tab === 'resize' || !tab)) choosePaint(); });
video.addEventListener('seeked', () => { if (CH.on) { CH.picks = []; chooseBar(); choosePaint(); } });
video.addEventListener('play', () => { if (CH.on) chooseEnd(); });
