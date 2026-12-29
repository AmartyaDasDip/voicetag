// VoiceTag – video tools (uses ffmpeg): clip export with extras, and import conversion
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function createJob() { return { cancelled: false, proc: null }; }
function cancel(job) { job.cancelled = true; if (job.proc) { try { job.proc.kill('SIGKILL'); } catch (e) { /* ignore */ } } }

function runFfmpeg(ffmpeg, args, job, onSeconds) {
  return new Promise((resolve, reject) => {
    if (job.cancelled) return reject(new Error('cancelled'));
    const proc = spawn(ffmpeg, args, { windowsHide: true });
    job.proc = proc;
    let tail = '';
    proc.stderr.on('data', d => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(s);
      if (m && onSeconds) onSeconds(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
    });
    proc.on('error', reject);
    proc.on('close', code => {
      job.proc = null;
      if (job.cancelled) return reject(new Error('cancelled'));
      if (code === 0) resolve();
      else reject(new Error('ffmpeg failed (code ' + code + '):\n' + tail.split('\n').slice(-6).join('\n')));
    });
  });
}

function safeName(s) { return String(s || '').replace(/#/g, '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'clip'; }
function mmss(t) { t = Math.max(0, t); return String(Math.floor(t / 60)).padStart(2, '0') + '-' + String(Math.floor(t % 60)).padStart(2, '0'); }

function probe(ffmpeg, file) {
  return new Promise(resolve => {
    const p = spawn(ffmpeg, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', d => { err += d.toString(); });
    // dead: ffmpeg itself did not run (blocked by an antivirus, missing) or crashed – not a fault of the video
    p.on('error', e => resolve({ text: '', dead: String((e && (e.code || e.message)) || 'not started') }));
    p.on('close', (code, signal) => {
      const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
      const v = /Stream #[^\n]*Video:\s*([a-z0-9_]+)([^\n]*)/i.exec(err);
      const a = /Stream #[^\n]*Audio:\s*([a-z0-9_]+)/i.exec(err);
      const wh = v ? /[ ,](\d{2,5})x(\d{2,5})[ ,\[]/.exec(v[2]) : null;
      const fps = v ? /([\d.]+) fps/.exec(v[2]) || /([\d.]+) tbr/.exec(v[2]) : null;
      const dead = v ? '' : signal ? String(signal) : code > 255 ? 'stopped with code ' + code : '';
      resolve({
        text: err, dead,
        duration: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : 0,
        vcodec: v ? v[1].toLowerCase() : '', vinfo: v ? v[2] : '', acodec: a ? a[1].toLowerCase() : '',
        width: wh ? Number(wh[1]) : 0, height: wh ? Number(wh[2]) : 0, fps: fps ? Number(fps[1]) : 0
      });
    });
  });
}

/* ------------------------------------------------------------------ simple clips (no extras) */
function clipArgs(videoPath, clip, out, quality) {
  const start = Math.max(0, clip.start), dur = Math.max(0.1, clip.end - clip.start);
  if (quality === 'fast') {
    return ['-hide_banner', '-y', '-ss', start.toFixed(3), '-i', videoPath, '-t', dur.toFixed(3),
      '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-avoid_negative_ts', 'make_zero', out];
  }
  return ['-hide_banner', '-y', '-ss', start.toFixed(3), '-i', videoPath, '-t', dur.toFixed(3),
    '-map', '0:v:0', '-map', '0:a:0?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', out];
}
function outFileFor(target, c, i, ext) {
  const dir = c.folder ? path.join(target, safeName(c.folder)) : target;
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, String(i + 1).padStart(3, '0') + ' ' + safeName(c.name) + ' ' + mmss(c.start) + ext);
}
async function concatFiles(ffmpeg, files, out, workDir, job) {
  const list = path.join(workDir, 'list-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.txt');
  fs.writeFileSync(list, files.map(f => "file '" + f.replace(/\\/g, '/').replace(/'/g, "'\\''") + "'").join('\n'), 'utf8');
  await runFfmpeg(ffmpeg, ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out], job);
}

/* ------------------------------------------------------------------ clips with title cards / captions / drawings */
function writePng(dataUrl, file) {
  fs.writeFileSync(file, Buffer.from(String(dataUrl).replace(/^data:image\/png;base64,/, ''), 'base64'));
  return file;
}
// 5.0: pieces of a video one after another – { v0, v1, rate } plays that part (slower with rate < 1), { hold, T } stands
// on the picture of T – as an ffmpeg filter over input 0, which starts at t0. Ends in [pv] (and [pa])
function atempo(r) { const out = []; let x = r; while (x < 0.5 - 1e-9) { out.push('atempo=0.5'); x /= 0.5; } out.push('atempo=' + x.toFixed(4)); return out.join(','); }
function piecesFilter(list, t0, fmt) {
  const { W, H, F, audio } = fmt, parts = [], names = [], n = v => Math.max(0, v).toFixed(4);
  list.forEach((p, i) => {
    if (p.hold) {
      // the picture shown at T: the last one that began at or before it
      parts.push(`[0:v]trim=start=${n(p.T - t0 - 0.6 / F)}:end=${n(p.T - t0 + 1.6 / F)},setpts=PTS-STARTPTS,scale=${W}:${H},setsar=1,fps=${F},trim=end_frame=1,tpad=stop_mode=clone:stop_duration=${n(p.hold)},setpts=N/${F}/TB,trim=duration=${n(p.hold)},format=yuv420p[v${i}]`);
      if (audio) parts.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${n(p.hold)}[a${i}]`);
    } else {
      const r = Math.max(0.05, Number(p.rate) || 1), d = (p.v1 - p.v0) / r;
      parts.push(`[0:v]trim=start=${n(p.v0 - t0)}:end=${n(p.v1 - t0)},setpts=(PTS-STARTPTS)/${r},scale=${W}:${H},setsar=1,fps=${F},format=yuv420p[v${i}]`);
      if (audio) parts.push(`[0:a]atrim=start=${n(p.v0 - t0)}:end=${n(p.v1 - t0)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo${r !== 1 ? ',' + atempo(r) : ''},apad,atrim=duration=${n(d)}[a${i}]`);
    }
    names.push(`[v${i}]` + (audio ? `[a${i}]` : ''));
  });
  return { filter: parts.join(';') + `;${names.join('')}concat=n=${list.length}:v=1:a=${audio ? 1 : 0}[pv]${audio ? '[pa]' : ''}`, audio };
}
function encArgs(fmt) {
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-video_track_timescale', '90000',
    ...(fmt.audio ? ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2'] : ['-an'])];
}
// the annotation layer (3.3, a transparent .mov drawn in the window from ov.t0 to ov.t1) for the part s–e of the video:
// seek into it when it began earlier, or delay it when it begins later
function annLayer(ov, s, e) {
  if (!ov || !ov.path || !(ov.t1 > s + 0.02) || !(ov.t0 < e - 0.02)) return null;
  const seek = Math.max(0, s - ov.t0), delay = Math.max(0, ov.t0 - s);
  return { args: [...(seek > 0.001 ? ['-ss', seek.toFixed(3)] : []), '-i', ov.path], delay };
}
function videoSegArgs(src, s, e, caption, out, fmt, ov) {
  const { W, H, F } = fmt;
  const ins = ['-ss', s.toFixed(3), '-i', src], chain = [`[0:v]scale=${W}:${H},setsar=1,fps=${F}[v0]`];
  let cur = 'v0', k = 1;
  const lay = annLayer(ov, s, e);
  if (lay) {   // the annotations under the caption
    ins.push(...lay.args);
    chain.push(`[${k}:v]format=rgba,scale=${W}:${H},setpts=PTS-STARTPTS+${lay.delay.toFixed(3)}/TB[a${k}]`, `[${cur}][a${k}]overlay=0:0:eof_action=pass:format=auto[v${k}]`);
    cur = 'v' + k; k++;
  }
  if (caption) { ins.push('-i', caption); chain.push(`[${k}:v]scale=${W}:${H}[c]`, `[${cur}][c]overlay=0:0[v${k}]`); cur = 'v' + k; k++; }
  chain.push(`[${cur}]format=yuv420p[v]`);
  return ['-hide_banner', '-y', ...ins, '-t', Math.max(0.05, e - s).toFixed(3),
    '-filter_complex', chain.join(';'), '-map', '[v]', ...(fmt.audio ? ['-map', '0:a:0'] : []), ...encArgs(fmt), out];
}
// one still picture of the video at t (with the annotations of that moment when there is a layer)
function frameArgs(src, t, ov, out, fmt) {
  const lay = ov && ov.path && t >= ov.t0 - 0.001 && t < ov.t1 ? Math.max(0, t - ov.t0) : null;
  if (lay == null) return ['-hide_banner', '-y', '-ss', t.toFixed(3), '-i', src, '-frames:v', '1', '-vf', `scale=${fmt.W}:${fmt.H}`, out];
  // both from 0, so the first picture of the video meets the first picture of the layer
  return ['-hide_banner', '-y', '-ss', t.toFixed(3), '-i', src, '-ss', lay.toFixed(3), '-i', ov.path,
    '-filter_complex', `[0:v]scale=${fmt.W}:${fmt.H},setsar=1,setpts=PTS-STARTPTS[b];[1:v]format=rgba,scale=${fmt.W}:${fmt.H},setpts=PTS-STARTPTS[a];[b][a]overlay=0:0:format=auto[v]`, '-map', '[v]', '-frames:v', '1', out];
}
// 5.0: a whole clip with stops / slow motion in one go: its pieces, the annotation layer over them (as long as the clip is
// seen), the caption on top
function pieceClipArgs(src, c, cap, out, fmt) {
  const { W, H } = fmt, t0 = Math.max(0, c.start), P = piecesFilter(c.pieces, t0, fmt), total = c.pieces.reduce((s, p) => s + (p.hold || (p.v1 - p.v0) / (p.rate || 1)), 0);
  const ins = ['-ss', t0.toFixed(3), '-t', (c.end - t0 + 0.2).toFixed(3), '-i', src], chain = [P.filter]; let cur = 'pv', k = 1;
  if (c.overlay && c.overlay.path) { ins.push('-i', c.overlay.path); chain.push(`[${k}:v]format=rgba,scale=${W}:${H},setpts=PTS-STARTPTS[a1]`, `[${cur}][a1]overlay=0:0:eof_action=pass:format=auto[o1]`); cur = 'o1'; k++; }
  if (cap) { ins.push('-i', cap); chain.push(`[${k}:v]scale=${W}:${H}[c]`, `[${cur}][c]overlay=0:0[o2]`); cur = 'o2'; k++; }
  chain.push(`[${cur}]format=yuv420p[v]`);
  return { args: ['-hide_banner', '-y', ...ins, '-filter_complex', chain.join(';'), '-map', '[v]', ...(P.audio ? ['-map', '[pa]'] : []), '-t', total.toFixed(3), ...encArgs(fmt), out], total };
}
function stillSegArgs(basePng, overPng, dur, out, fmt) {
  const { W, H, F } = fmt;
  const ins = ['-loop', '1', '-framerate', String(F), '-t', dur.toFixed(3), '-i', basePng];
  if (overPng) ins.push('-loop', '1', '-framerate', String(F), '-t', dur.toFixed(3), '-i', overPng);
  const aIdx = overPng ? 2 : 1;
  if (fmt.audio) ins.push('-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
  const filter = overPng
    ? `[0:v]scale=${W}:${H},setsar=1[b];[1:v]scale=${W}:${H}[o];[b][o]overlay=0:0,fps=${F},format=yuv420p[v]`
    : `[0:v]scale=${W}:${H},setsar=1,fps=${F},format=yuv420p[v]`;
  return ['-hide_banner', '-y', ...ins, '-filter_complex', filter, '-map', '[v]', ...(fmt.audio ? ['-map', aIdx + ':a'] : []),
    '-t', dur.toFixed(3), ...encArgs(fmt), out];
}

// 5.0: a title card or a sweep drawn in the window (cards.js), with silence
function cardSegArgs(file, dur, out, fmt) {
  const { W, H, F } = fmt, ins = ['-i', file]; if (fmt.audio) ins.push('-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
  return ['-hide_banner', '-y', ...ins, '-filter_complex', `[0:v]scale=${W}:${H},setsar=1,fps=${F},format=yuv420p[v]`, '-map', '[v]', ...(fmt.audio ? ['-map', '1:a'] : []), '-t', dur.toFixed(3), ...encArgs(fmt), out];
}

async function exportWithExtras(opts) {
  const { ffmpeg, videoPath, clips, mode, target, job, onProgress } = opts;
  const titleDur = Number(opts.titleDur) || 2.5;
  const info = await probe(ffmpeg, videoPath);
  const even = n => Math.max(2, Math.round(n / 2) * 2);
  const fmt = { W: even(info.width || 1280), H: even(info.height || 720), F: info.fps && info.fps < 121 ? Math.round(info.fps * 1000) / 1000 : 25, audio: !!info.acodec };
  const work = fs.mkdtempSync(path.join(opts.tempRoot, 'voicetag-'));
  // plan all segments first so progress is accurate
  const plan = clips.map((c, i) => {
    const segs = [];
    if (c.title) segs.push({ kind: 'still', dur: titleDur, base: writePng(c.title, path.join(work, `t${i}.png`)) });
    (c.cards || []).forEach(k => segs.push({ kind: 'card', path: k.path, dur: Math.max(0.1, Number(k.dur) || titleDur) }));   // 5.0: animated title cards and sweeps
    const cap = c.caption ? writePng(c.caption, path.join(work, `c${i}.png`)) : null;
    if (Array.isArray(c.pieces) && c.pieces.length) { segs.push({ kind: 'pieces', cap, dur: c.pieces.reduce((s, p) => s + (p.hold || (p.v1 - p.v0) / (p.rate || 1)), 0) }); return { c, segs }; }
    let cur = Math.max(0, c.start);
    const ov = c.overlay && c.overlay.path ? { path: c.overlay.path, t0: Number(c.overlay.t0) || 0, t1: Number(c.overlay.t1) || 0 } : null;
    (c.drawings || []).filter(d => d.t >= c.start && d.t <= c.end).sort((a, b) => a.t - b.t).forEach((d, k) => {
      if (d.t - cur > 0.04) segs.push({ kind: 'video', s: cur, e: d.t, cap, ov });
      segs.push({ kind: 'freeze', t: d.t, dur: Math.max(0.5, Number(d.dur) || 3), over: writePng(d.png, path.join(work, `d${i}_${k}.png`)), ov });
      cur = d.t;
    });
    if (c.end - cur > 0.04) segs.push({ kind: 'video', s: cur, e: c.end, cap, ov });
    return { c, segs };
  });
  const total = plan.reduce((s, p) => s + p.segs.reduce((a, g) => a + (g.kind === 'video' ? g.e - g.s : g.dur), 0), 0) || 1;
  let done = 0, n = 0;
  const report = (i, cur) => onProgress && onProgress({ index: i, count: clips.length, percent: Math.min(99, Math.round((done + cur) / total * 100)) });
  const allSegs = [], outputs = [];
  try {
    for (let i = 0; i < plan.length; i++) {
      const files = [];
      for (const g of plan[i].segs) {
        const out = path.join(work, `seg${String(n++).padStart(5, '0')}.mp4`);
        const len = g.kind === 'video' ? g.e - g.s : g.dur;
        if (g.kind === 'video') await runFfmpeg(ffmpeg, videoSegArgs(videoPath, g.s, g.e, g.cap, out, fmt, g.ov), job, s => report(i, Math.min(s, len)));
        else if (g.kind === 'pieces') await runFfmpeg(ffmpeg, pieceClipArgs(videoPath, plan[i].c, g.cap, out, fmt).args, job, s => report(i, Math.min(s, len)));
        else if (g.kind === 'card') await runFfmpeg(ffmpeg, cardSegArgs(g.path, g.dur, out, fmt), job);
        else if (g.kind === 'still') await runFfmpeg(ffmpeg, stillSegArgs(g.base, null, g.dur, out, fmt), job);
        else {
          const frame = path.join(work, `f${n}.png`);
          await runFfmpeg(ffmpeg, frameArgs(videoPath, g.t, g.ov, frame, fmt), job);
          await runFfmpeg(ffmpeg, stillSegArgs(frame, g.over, g.dur, out, fmt), job);
        }
        done += len; report(i, 0);
        files.push(out);
      }
      if (mode === 'single') allSegs.push(...files);
      else if (files.length) {
        const out = outFileFor(target, plan[i].c, i, '.mp4');
        if (files.length === 1) fs.copyFileSync(files[0], out); else await concatFiles(ffmpeg, files, out, work, job);
        outputs.push(out);
      }
    }
    if (mode === 'single') {
      onProgress && onProgress({ index: clips.length, count: clips.length, percent: 99, stage: 'joining' });
      await concatFiles(ffmpeg, allSegs, target, work, job);
      return target;
    }
    return outputs[0] || target;
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
}

/**
 * opts: { ffmpeg, videoPath, clips:[{start,end,name,folder,cards:[{path,dur}],title,caption,drawings,overlay:{path,t0,t1}}], mode:'single'|'separate',
 *         quality:'accurate'|'fast', target, tempRoot, job, onProgress, titleDur }
 */
async function exportClips(opts) {
  const { ffmpeg, videoPath, clips, mode, quality, target, job, onProgress } = opts;
  if (!clips || !clips.length) throw new Error('No clips selected');
  const extras = quality !== 'fast' && clips.some(c => c.title || (c.cards && c.cards.length) || c.caption || (c.drawings && c.drawings.length) || c.overlay || (c.pieces && c.pieces.length));
  if (extras) return exportWithExtras(opts);
  const total = clips.reduce((s, c) => s + Math.max(0.1, c.end - c.start), 0);
  let done = 0;
  const report = (i, cur) => onProgress && onProgress({ index: i, count: clips.length, percent: Math.min(100, Math.round((done + cur) / total * 100)) });
  const ext = quality === 'fast' ? path.extname(videoPath) || '.mp4' : '.mp4';
  const workDir = mode === 'single' ? fs.mkdtempSync(path.join(opts.tempRoot, 'voicetag-')) : null;
  const files = [];
  try {
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const out = mode === 'single' ? path.join(workDir, 'part' + String(i).padStart(4, '0') + ext) : outFileFor(target, c, i, ext);
      await runFfmpeg(ffmpeg, clipArgs(videoPath, c, out, quality), job, s => report(i, Math.min(s, c.end - c.start)));
      done += Math.max(0.1, c.end - c.start);
      report(i, 0);
      files.push(out);
    }
    if (mode === 'single') {
      onProgress && onProgress({ index: clips.length, count: clips.length, percent: 100, stage: 'joining' });
      await concatFiles(ffmpeg, files, target, workDir, job);
      return target;
    }
    return files[0] || target;
  } finally {
    if (workDir) { try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* ignore */ } }
  }
}

/* ------------------------------------------------------------------ clips out of several videos (5.2)
   The videos can have different sizes, speeds and sound: every clip is brought to one format (the biggest height up to
   1080, bars where the shape differs), then joined. Gives back where each clip really stands in the joined video. */
async function exportMulti({ ffmpeg, clips, target, tempRoot, job, onProgress }) {
  if (!clips || !clips.length) throw new Error('No clips selected');
  const info = {}; for (const c of clips) if (!info[c.src]) { info[c.src] = await probe(ffmpeg, c.src); if (!info[c.src].vcodec) throw new Error('This video could not be read: ' + c.src); }
  const V = Object.values(info), big = V.slice().sort((a, b) => b.height - a.height)[0], even = n => Math.max(2, Math.round(n / 2) * 2), H = even(Math.min(1080, big.height || 720)), W = even((big.width || 1280) * H / (big.height || 720));
  const F = Math.max(...V.map(v => v.fps && v.fps < 61 ? Math.round(v.fps * 1000) / 1000 : 25)), fmt = { W, H, F, audio: true }, work = fs.mkdtempSync(path.join(tempRoot, 'voicetag-'));
  const total = clips.reduce((s, c) => s + Math.max(0.1, c.end - c.start), 0), files = [], starts = [], durs = []; let done = 0, at = 0;
  try {
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i], I = info[c.src], s = Math.max(0, c.start), e = I.duration ? Math.min(c.end, I.duration) : c.end, d = Math.max(0.2, e - s), out = path.join(work, 'm' + String(i).padStart(5, '0') + '.mp4');
      const rep = x => onProgress && onProgress({ index: i, count: clips.length, percent: Math.min(99, Math.round((done + x) / total * 100)) });
      const ins = ['-ss', s.toFixed(3), '-i', c.src]; let k = 1, cap = '', a;
      const fit = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${F}[b]`;
      if (c.caption) { ins.push('-i', writePng(c.caption, path.join(work, `c${i}.png`))); cap = `;[${k}:v]scale=${W}:${H}[c];[b][c]overlay=0:0,format=yuv420p[v]`; k++; } else cap = ';[b]format=yuv420p[v]';
      if (I.acodec) a = ';[0:a:0]aresample=48000,aformat=channel_layouts=stereo,apad[a]'; else { ins.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'); a = `;[${k}:a]anull[a]`; }
      rep(0); await runFfmpeg(ffmpeg, ['-hide_banner', '-y', ...ins, '-filter_complex', fit + cap + a, '-map', '[v]', '-map', '[a]', '-t', d.toFixed(3), ...encArgs(fmt), out], job, x => rep(Math.min(x, d)));
      // the joined video moves on by the length of the file, a hair more than was asked for
      const real = (await probe(ffmpeg, out)).duration || d; starts.push(Math.round(at * 100) / 100); durs.push(Math.round(Math.min(d, real) * 100) / 100); at += real; done += Math.max(0.1, c.end - c.start); files.push(out);
    }
    onProgress && onProgress({ index: clips.length, count: clips.length, percent: 99, stage: 'joining' });
    await concatFiles(ffmpeg, files, target, work, job); return { starts, durs, width: W, height: H, fps: F };
  } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { /* ignore */ } }
}

/* ------------------------------------------------------------------ IMPORT CONVERSION */
async function convertToMp4({ ffmpeg, input, output, job, onProgress }) {
  const info = await probe(ffmpeg, input);
  if (!info.vcodec && info.dead) throw new Error(`The converter inside the app (ffmpeg) did not run: ${info.dead}.\nThe video itself may be fine. An antivirus often stops it: allow TACTIQ ANALYST there, or install the app again.`);
  if (!info.vcodec) throw new Error('No video stream found in this file (or the format is not supported).\n' + info.text.split('\n').slice(-4).join('\n'));
  const tenBit = /p10|p12|10le|12le/.test(info.vinfo);
  const canCopyVideo = info.vcodec === 'h264' && !tenBit;
  const part = output + '.part.mp4';
  const report = s => onProgress && onProgress({ percent: info.duration ? Math.min(99, Math.round(s / info.duration * 100)) : 0, seconds: s, duration: info.duration });
  const audioArgs = info.acodec === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '160k', '-ac', '2'];
  const encodeArgs = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p'];
  const build = videoArgs => ['-hide_banner', '-y', '-fflags', '+genpts', '-i', input, '-map', '0:v:0', '-map', '0:a:0?',
    ...videoArgs, ...audioArgs, '-movflags', '+faststart', '-f', 'mp4', part];
  try {
    if (canCopyVideo) {
      try { await runFfmpeg(ffmpeg, build(['-c:v', 'copy']), job, report); }
      catch (e) { if (job.cancelled) throw e; await runFfmpeg(ffmpeg, build(encodeArgs), job, report); }
    } else {
      await runFfmpeg(ffmpeg, build(encodeArgs), job, report);
    }
    fs.renameSync(part, output);
    onProgress && onProgress({ percent: 100, duration: info.duration });
    return { output, remuxed: canCopyVideo, vcodec: info.vcodec };
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch (err) { /* ignore */ }
    throw e;
  }
}

module.exports = { createJob, cancel, exportClips, exportMulti, clipArgs, probe, convertToMp4, runFfmpeg, piecesFilter };
