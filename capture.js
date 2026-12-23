// TACTIQ ANALYST 4.4 – live capture, main-process side.
//   The window records a camera / capture card or a window / screen with MediaRecorder and sends the data here
//   every second. This module writes it to the project's videos folder, keeps an index of the growing file
//   (one entry a fragment / cluster: byte offset, time, keyframe) so the window can play instant replays from it
//   while the recording goes on, lists windows and screens to record, and at the end turns the recording into a
//   normal video file (ffmpeg, no re-encoding) that becomes the project's match video.
'use strict';
const fs = require('fs');
const path = require('path');

/* ================================================================== INDEX OF A GROWING RECORDING
   MP4  (MediaRecorder "video/mp4"):  ftyp moov (moof mdat)*      – a fragment starts at each keyframe
   WebM (MediaRecorder "video/webm"): EBML Segment[?] Info Tracks Cluster[?]*   ([?] = unknown size)
   push() takes the bytes in order, in pieces of any size; the media data itself is skipped, not kept. */
const MKV = {
  EBML: 0x1A45DFA3, SEGMENT: 0x18538067, INFO: 0x1549A966, SCALE: 0x2AD7B1, TRACKS: 0x1654AE6B, TRACK: 0xAE, TNUM: 0xD7, TTYPE: 0x83, CODEC: 0x86, CPRIV: 0x63A2,
  CLUSTER: 0x1F43B675, TIMECODE: 0xE7, SIMPLEBLOCK: 0xA3, BLOCKGROUP: 0xA0, BLOCK: 0xA1
};
const MKV_TOP = new Set([0x114D9B74, MKV.INFO, MKV.TRACKS, MKV.CLUSTER, 0x1C53BB6B, 0x1254C367, 0x1043A770, 0x1941A469]);
const hex2 = n => n.toString(16).padStart(2, '0');

class CapIndex {
  constructor(kind) {
    this.kind = kind === 'webm' ? 'webm' : 'mp4';
    this.size = 0;                         // bytes received
    this.buf = Buffer.alloc(0);            // bytes not parsed yet, from absolute offset bufPos
    this.bufPos = 0;
    this.pos = 0;                          // absolute offset of the next box / element to read
    this.initEnd = null;                   // where the first fragment / cluster starts (bytes before it = init segment)
    this.codecs = null;                    // e.g. ['avc1.42c01f', 'opus'] – for MediaSource
    this.entries = [];                     // { o: offset, t: seconds, e: end offset (null while unknown), k: starts with a keyframe }
    this.dirty = 0;                        // first entry added or changed since the last report
    this.err = null;
    this.mp4 = { tracks: {}, trexFlags: {}, video: null };
    this.mkv = { seg: false, scale: 1e6, tracks: {}, cl: null, inGroup: 0 };
  }
  push(chunk) {
    if (!chunk || !chunk.length) return;
    this.size += chunk.length;
    if (this.err) return;
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : Buffer.from(chunk);
    this._trim();
    try { if (this.kind === 'mp4') this._mp4(); else this._mkv(); }
    catch (e) { this.err = String(e && e.message || e); }
    this._trim();
  }
  // the recording ended: the last cluster ends with the file
  end() { const l = this.entries[this.entries.length - 1]; if (l && l.e == null) { l.e = this.size; this._touch(this.entries.length - 1); } }
  // entries added / changed since the last call (the window keeps its own copy)
  report() { const from = Math.min(this.dirty, this.entries.length); this.dirty = this.entries.length; return { size: this.size, initEnd: this.initEnd, codecs: this.codecs, from, entries: this.entries.slice(from), err: this.err }; }
  _touch(i) { if (i < this.dirty) this.dirty = i; }
  _trim() { const drop = Math.min(this.pos, this.size) - this.bufPos; if (drop > 0) { this.buf = this.buf.subarray(drop); this.bufPos += drop; } }
  _has(p, n) { return p >= this.bufPos && p + n <= this.size; }
  _sl(p, q) { return this.buf.subarray(p - this.bufPos, q - this.bufPos); }

  /* ---------------- MP4 */
  _mp4() {
    for (;;) {
      const p = this.pos;
      if (!this._has(p, 8)) return;
      const h = this._sl(p, Math.min(this.size, p + 16));
      let sz = h.readUInt32BE(0), hl = 8;
      const ty = h.toString('latin1', 4, 8);
      if (sz === 1) { if (h.length < 16) return; sz = Number(h.readBigUInt64BE(8)); hl = 16; }
      else if (sz === 0) sz = Infinity;
      if (sz < hl) throw new Error('damaged recording (box ' + JSON.stringify(ty) + ' at ' + p + ')');
      if (ty === 'moov' || ty === 'moof') {
        if (!this._has(p, sz)) return;                 // wait for the whole box (they are small)
        const box = this._sl(p, p + sz);
        if (ty === 'moov') this._moov(box); else this._moof(box, p);
      } else if (ty === 'mdat') {
        const i = this.entries.length - 1, l = this.entries[i];
        if (l && l.e == null) { l.e = p + sz; this._touch(i); }
        if (sz === Infinity) { this.pos = Infinity; return; }
      }
      this.pos = p + sz;                               // ftyp, mdat payload, free … are skipped
    }
  }
  _kids(b, a, z) {   // child boxes of b[a, z)
    const out = [];
    while (a + 8 <= z) { let sz = b.readUInt32BE(a); const ty = b.toString('latin1', a + 4, a + 8); let hl = 8; if (sz === 1) { sz = Number(b.readBigUInt64BE(a + 8)); hl = 16; } if (sz === 0) sz = z - a; if (sz < hl || a + sz > z) break; out.push({ ty, a, z: a + sz, hl }); a += sz; }
    return out;
  }
  _moov(b) {
    const M = this.mp4, codecs = [];
    const kids = this._kids(b, 8, b.length);
    for (const k of kids) {
      if (k.ty === 'mvex') this._kids(b, k.a + 8, k.z).filter(x => x.ty === 'trex').forEach(x => { M.trexFlags[b.readUInt32BE(x.a + 12)] = b.readUInt32BE(x.a + 28); });
      if (k.ty !== 'trak') continue;
      const tr = this._kids(b, k.a + 8, k.z);
      const tkhd = tr.find(x => x.ty === 'tkhd'), mdia = tr.find(x => x.ty === 'mdia');
      if (!tkhd || !mdia) continue;
      const id = b.readUInt32BE(tkhd.a + (b[tkhd.a + 8] === 1 ? 28 : 20));
      const md = this._kids(b, mdia.a + 8, mdia.z);
      const mdhd = md.find(x => x.ty === 'mdhd'), hdlr = md.find(x => x.ty === 'hdlr'), minf = md.find(x => x.ty === 'minf');
      const scale = mdhd ? b.readUInt32BE(mdhd.a + (b[mdhd.a + 8] === 1 ? 28 : 20)) : 1000;
      const kind = hdlr ? b.toString('latin1', hdlr.a + 16, hdlr.a + 20) : '';
      M.tracks[id] = { scale: scale || 1000, kind };
      if (kind === 'vide' && M.video == null) M.video = id;
      // sample description → codec string
      const stbl = minf && this._kids(b, minf.a + 8, minf.z).find(x => x.ty === 'stbl');
      const stsd = stbl && this._kids(b, stbl.a + 8, stbl.z).find(x => x.ty === 'stsd');
      if (!stsd) continue;
      const ent = this._kids(b, stsd.a + 16, stsd.z)[0];
      if (!ent) continue;
      if (ent.ty === 'avc1' || ent.ty === 'avc3') {
        const avcC = this._kids(b, ent.a + 86, ent.z).find(x => x.ty === 'avcC');
        codecs.push(avcC ? ent.ty + '.' + hex2(b[avcC.a + 9]) + hex2(b[avcC.a + 10]) + hex2(b[avcC.a + 11]) : ent.ty);
      } else if (ent.ty === 'Opus') codecs.push('opus');
      else if (ent.ty === 'mp4a') codecs.push('mp4a.40.2');
      else if (ent.ty === 'vp09') codecs.push('vp09.00.10.08');
      else codecs.push(ent.ty.trim());
    }
    this.codecs = codecs;
  }
  _moof(b, p) {
    const M = this.mp4;
    let tv = null, tmin = Infinity, key = null;
    for (const tf of this._kids(b, 8, b.length).filter(x => x.ty === 'traf')) {
      const ch = this._kids(b, tf.a + 8, tf.z);
      const tfhd = ch.find(x => x.ty === 'tfhd'), tfdt = ch.find(x => x.ty === 'tfdt'), trun = ch.find(x => x.ty === 'trun');
      if (!tfhd || !tfdt) continue;
      const id = b.readUInt32BE(tfhd.a + 12), tk = M.tracks[id] || { scale: 1000 };
      const t = (b[tfdt.a + 8] === 1 ? Number(b.readBigUInt64BE(tfdt.a + 12)) : b.readUInt32BE(tfdt.a + 12)) / tk.scale;
      tmin = Math.min(tmin, t);
      if (id !== M.video) continue;
      tv = t;
      // is the first video sample a keyframe? (trun first-sample flags, its own flags, the tfhd or the trex default)
      const hf = b.readUInt32BE(tfhd.a + 8) & 0xFFFFFF;
      let o = tfhd.a + 16, defFlags = M.trexFlags[id];
      if (hf & 1) o += 8; if (hf & 2) o += 4; if (hf & 8) o += 4; if (hf & 0x10) o += 4; if (hf & 0x20) defFlags = b.readUInt32BE(o);
      let fl = defFlags;
      if (trun) {
        const rf = b.readUInt32BE(trun.a + 8) & 0xFFFFFF; let q = trun.a + 16;
        if (rf & 1) q += 4;
        if (rf & 4) fl = b.readUInt32BE(q);
        else if (rf & 0x400) { if (rf & 0x100) q += 4; if (rf & 0x200) q += 4; fl = b.readUInt32BE(q); }
      }
      key = fl == null ? true : !((fl >>> 16) & 1);
    }
    if (tmin === Infinity) return;
    if (this.initEnd == null) this.initEnd = p;
    this.entries.push({ o: p, t: tv != null ? tv : tmin, e: null, k: tv != null ? key : false });
    this._touch(this.entries.length - 1);
  }

  /* ---------------- WebM / Matroska */
  _head(p) {   // element id + size at p (null: not all here yet)
    if (!this._has(p, 1)) return null;
    const b0 = this.buf[p - this.bufPos];
    let il = 1; while (il <= 4 && !(b0 & (0x80 >> (il - 1)))) il++;
    if (il > 4) throw new Error('damaged recording (element at ' + p + ')');
    if (!this._has(p, il + 1)) return null;
    let id = 0; for (let i = 0; i < il; i++) id = id * 256 + this.buf[p - this.bufPos + i];
    const s0 = this.buf[p - this.bufPos + il];
    let sl = 1; while (sl <= 8 && !(s0 & (0x80 >> (sl - 1)))) sl++;
    if (sl > 8) throw new Error('damaged recording (size at ' + p + ')');
    if (!this._has(p, il + sl)) return null;
    let v = s0 & (0xFF >> sl), all = v === (0xFF >> sl);
    for (let i = 1; i < sl; i++) { const x = this.buf[p - this.bufPos + il + i]; v = v * 256 + x; if (x !== 0xFF) all = false; }
    return { id, hl: il + sl, size: all ? -1 : v };
  }
  _uint(b, a, n) { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[a + i]; return v; }
  _els(b, a, z) {   // child elements of a whole element held in b[a, z)
    const out = [];
    while (a < z) {
      const b0 = b[a]; let il = 1; while (il <= 4 && !(b0 & (0x80 >> (il - 1)))) il++;
      const s0 = b[a + il]; let sl = 1; while (sl <= 8 && !(s0 & (0x80 >> (sl - 1)))) sl++;
      if (il > 4 || sl > 8 || a + il + sl > z) break;
      const id = this._uint(b, a, il); let v = s0 & (0xFF >> sl); for (let i = 1; i < sl; i++) v = v * 256 + b[a + il + i];
      const d = a + il + sl; if (d + v > z) break;
      out.push({ id, d, z: d + v }); a = d + v;
    }
    return out;
  }
  _endCluster(p) { const K = this.mkv; if (!K.cl) return; const i = K.cl.i, l = this.entries[i]; if (l && l.e == null) { l.e = p; this._touch(i); } K.cl = null; K.inGroup = 0; }
  _mkv() {
    const K = this.mkv;
    for (;;) {
      const p = this.pos;
      if (K.cl && K.cl.end != null && p >= K.cl.end) this._endCluster(K.cl.end);
      if (K.inGroup && p >= K.inGroup) K.inGroup = 0;
      const h = this._head(p); if (!h) return;
      const body = p + h.hl;
      if (!K.seg) {
        if (h.id === MKV.SEGMENT) { K.seg = true; this.pos = body; continue; }
        if (h.size < 0) throw new Error('damaged recording (header)');
        this.pos = body + h.size; continue;
      }
      if (K.cl && K.cl.end == null && (MKV_TOP.has(h.id) || h.id === MKV.SEGMENT)) this._endCluster(p);
      if (h.id === MKV.CLUSTER) {
        if (this.initEnd == null) this.initEnd = p;
        this.entries.push({ o: p, t: null, e: null, k: null });
        K.cl = { i: this.entries.length - 1, end: h.size >= 0 ? body + h.size : null };
        this._touch(K.cl.i);
        this.pos = body; continue;
      }
      if (h.id === MKV.INFO || h.id === MKV.TRACKS) {
        if (h.size < 0) throw new Error('damaged recording (unknown size)');
        if (!this._has(p, h.hl + h.size)) return;
        const b = this._sl(body, body + h.size);
        if (h.id === MKV.INFO) { const s = this._els(b, 0, b.length).find(x => x.id === MKV.SCALE); if (s) K.scale = this._uint(b, s.d, s.z - s.d) || 1e6; }
        else this._tracks(b);
        this.pos = body + h.size; continue;
      }
      if (K.cl) {
        if (h.id === MKV.TIMECODE) {
          if (!this._has(p, h.hl + h.size)) return;
          const l = this.entries[K.cl.i]; l.t = this._uint(this.buf, body - this.bufPos, h.size) * K.scale / 1e9; this._touch(K.cl.i);
          this.pos = body + h.size; continue;
        }
        if (h.id === MKV.BLOCKGROUP) { K.inGroup = body + h.size; this.pos = body; continue; }
        if (h.id === MKV.SIMPLEBLOCK || h.id === MKV.BLOCK) {
          if (!this._has(body, 4)) return;
          const b = this._sl(body, Math.min(this.size, body + 12));
          let tl = 1; while (tl <= 8 && !(b[0] & (0x80 >> (tl - 1)))) tl++;
          if (b.length < tl + 3) return;
          let tn = b[0] & (0xFF >> tl); for (let i = 1; i < tl; i++) tn = tn * 256 + b[i];
          const l = this.entries[K.cl.i];
          if (l.k == null && K.tracks[tn] === 'video') { l.k = h.id === MKV.SIMPLEBLOCK ? !!(b[tl + 2] & 0x80) : null; this._touch(K.cl.i); }
          this.pos = body + h.size; continue;
        }
      }
      if (h.size < 0) throw new Error('damaged recording (unknown size)');
      this.pos = body + h.size;                        // SeekHead, Cues, Tags, Void … skipped
    }
  }
  _tracks(b) {
    const K = this.mkv, codecs = [];
    for (const te of this._els(b, 0, b.length).filter(x => x.id === MKV.TRACK)) {
      const f = this._els(b, te.d, te.z), g = id => f.find(x => x.id === id);
      const num = g(MKV.TNUM) ? this._uint(b, g(MKV.TNUM).d, g(MKV.TNUM).z - g(MKV.TNUM).d) : 0;
      const type = g(MKV.TTYPE) ? b[g(MKV.TTYPE).d] : 0;
      const codec = g(MKV.CODEC) ? b.toString('latin1', g(MKV.CODEC).d, g(MKV.CODEC).z).replace(/\0+$/, '') : '';
      K.tracks[num] = type === 1 ? 'video' : type === 2 ? 'audio' : 'other';
      if (codec === 'V_VP8') codecs.push('vp8');
      else if (codec === 'V_VP9') codecs.push('vp9');
      else if (codec === 'V_MPEG4/ISO/AVC') { const cp = g(MKV.CPRIV); codecs.push(cp ? 'avc1.' + hex2(b[cp.d + 1]) + hex2(b[cp.d + 2]) + hex2(b[cp.d + 3]) : 'avc1'); }
      else if (codec === 'A_OPUS') codecs.push('opus');
      else if (codec === 'A_VORBIS') codecs.push('vorbis');
      else if (codec) codecs.push(codec.toLowerCase());
    }
    this.codecs = codecs;
  }
}

/* ================================================================== RECORDINGS (IPC) */
function stampName() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `Live ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}`;
}
const safeBase = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || stampName();

function register({ ipcMain, app, session, desktopCapturer, getWins, allowedMedia, ffmpegPath, exporter, logLine }) {
  const caps = new Map();
  let seq = 0, pick = null;
  const regFile = () => path.join(app.getPath('userData'), 'live-captures.json');
  const regRead = () => { try { return JSON.parse(fs.readFileSync(regFile(), 'utf8')) || []; } catch (e) { return []; } };
  const regWrite = list => { try { fs.writeFileSync(regFile(), JSON.stringify(list, null, 1)); } catch (e) { /* ignore */ } };
  const regDrop = raw => regWrite(regRead().filter(r => r.raw !== raw));
  const log = (lvl, m) => { try { logLine(lvl, 'live', m); } catch (e) { /* ignore */ } };

  /* ---------- windows and screens to record */
  // screens and windows are listed apart: a slow window list must not lose the screens
  const getList = (type, thumb) => desktopCapturer.getSources({ types: [type], thumbnailSize: thumb ? { width: 320, height: 180 } : { width: 0, height: 0 }, fetchWindowIcons: false }).catch(err => { log('warn', 'listing ' + type + 's failed: ' + (err.message || err)); return []; });
  ipcMain.handle('cap-sources', async () => {
    const own = new Set(getWins().map(w => { try { return w.getMediaSourceId(); } catch (e) { return ''; } }));
    // one after the other: two lists asked for at the same time can come back empty
    let scrs = await getList('screen', true);
    if (!scrs.length) { await new Promise(r => setTimeout(r, 400)); scrs = await getList('screen', true); }
    const wins = await getList('window', true);
    const list = wins.concat(scrs);
    return list.filter(s => !own.has(s.id) && s.name && !(s.id.startsWith('window') && s.thumbnail.isEmpty()))
      .map(s => ({ id: s.id, name: s.name, kind: s.id.startsWith('screen') ? 'screen' : 'window', display: s.display_id || '', thumb: s.thumbnail.isEmpty() ? '' : 'data:image/jpeg;base64,' + s.thumbnail.toJPEG(70).toString('base64') }));
  });
  // the window asks for getDisplayMedia() right after choosing a source here
  ipcMain.handle('cap-pick', async (e, p) => { pick = p && p.id ? { id: String(p.id), audio: !!p.audio, at: Date.now() } : null; return true; });
  session.defaultSession.setDisplayMediaRequestHandler((req, callback) => {
    const p = pick; pick = null;
    if (!p || Date.now() - p.at > 20000) { callback({}); return; }
    getList(p.id.startsWith('screen') ? 'screen' : 'window', false).then(list => {
      const s = list.find(x => x.id === p.id);
      if (!s) { callback({}); return; }
      const r = { video: s };
      if (p.audio && process.platform === 'win32') r.audio = 'loopback';
      callback(r);
    }).catch(() => callback({}));
  });

  ipcMain.handle('cap-space', async (e, dir) => {
    try { fs.mkdirSync(dir, { recursive: true }); const s = await fs.promises.statfs(dir); return { free: s.bavail * s.bsize }; } catch (err) { return null; }
  });

  /* ---------- start / data / replay reads / finish */
  ipcMain.handle('cap-start', async (e, { dir, base, kind, projectFile }) => {
    kind = kind === 'webm' ? 'webm' : 'mp4';
    const vdir = path.join(dir, 'videos');
    fs.mkdirSync(vdir, { recursive: true });
    const ext = '.' + kind;
    let b = safeBase(base), n = 2;
    while (fs.existsSync(path.join(vdir, b + ext)) || fs.existsSync(path.join(vdir, b + '.recording' + ext))) b = safeBase(base) + ' (' + (n++) + ')';
    const raw = path.join(vdir, b + '.recording' + ext), out = path.join(vdir, b + ext);
    const fh = await fs.promises.open(raw, 'w');
    const id = 'c' + (++seq) + '_' + Date.now().toString(36);
    const c = { id, kind, raw, out, fh, rfh: null, idx: new CapIndex(kind), chain: Promise.resolve(), started: new Date().toISOString(), projectFile: projectFile || '', bytes: 0, failed: null };
    caps.set(id, c);
    regWrite(regRead().filter(r => r.raw !== raw).concat([{ raw, out, kind, started: c.started, projectFile: c.projectFile }]));
    log('info', 'recording started: ' + raw);
    return { id, raw, out, name: path.basename(out) };
  });
  ipcMain.handle('cap-chunk', async (e, { id, data }) => {
    const c = caps.get(id); if (!c) throw new Error('no such recording');
    if (c.failed) throw new Error(c.failed);
    const buf = Buffer.from(data.buffer ? data.buffer : data, data.byteOffset || 0, data.byteLength != null ? data.byteLength : data.length);
    // writes one after another, in the order they came
    c.chain = c.chain.then(async () => {
      let o = 0; while (o < buf.length) { const r = await c.fh.write(buf, o, buf.length - o, c.bytes + o); o += r.bytesWritten; }
      c.bytes += buf.length;
      c.idx.push(buf);
    });
    try { await c.chain; } catch (err) { c.failed = 'Could not write the recording: ' + (err.code === 'ENOSPC' ? 'the disk is full' : err.message); log('error', c.failed); throw new Error(c.failed); }
    return c.idx.report();
  });
  ipcMain.handle('cap-read', async (e, { id, from, to }) => {
    const c = caps.get(id); if (!c) return null;
    from = Math.max(0, Math.floor(from)); to = Math.min(c.bytes, Math.floor(to));
    if (!(to > from) || to - from > 64 * 1048576) return null;
    if (!c.rfh) c.rfh = await fs.promises.open(c.raw, 'r');
    const buf = Buffer.alloc(to - from);
    let o = 0; while (o < buf.length) { const r = await c.rfh.read(buf, o, buf.length - o, from + o); if (!r.bytesRead) break; o += r.bytesRead; }
    return o === buf.length ? buf : buf.subarray(0, o);
  });
  // the recording stopped: close the file, remux it into the finished video (no re-encoding)
  async function finishFile({ raw, out, kind }, onProgress, duration) {
    const ff = ffmpegPath();
    if (!ff) throw new Error('ffmpeg is missing from this build');
    const ext = path.extname(out), part = out.slice(0, -ext.length) + '.part' + ext;
    const tail = kind === 'webm' ? ['-f', 'webm', part] : ['-movflags', '+faststart', '-f', 'mp4', part];
    const job = exporter.createJob();
    const prog = s => { try { onProgress && onProgress({ percent: duration ? Math.min(99, Math.round(s / duration * 100)) : 0, seconds: s, duration }); } catch (e) { /* ignore */ } };
    try { await exporter.runFfmpeg(ff, ['-hide_banner', '-y', '-i', raw, '-map', '0', '-c', 'copy', ...tail], job, prog); }
    catch (e1) {
      log('warn', 'remux failed, trying again tolerant: ' + String(e1.message || e1).split('\n').slice(-2).join(' '));
      await exporter.runFfmpeg(ff, ['-hide_banner', '-y', '-fflags', '+genpts+discardcorrupt', '-err_detect', 'ignore_err', '-i', raw, '-map', '0', '-c', 'copy', ...tail], job, prog);
    }
    const info = await exporter.probe(ff, part);
    if (!info.vcodec || !(info.duration > 0)) { try { fs.rmSync(part, { force: true }); } catch (e) { /* ignore */ } throw new Error('the finished video could not be read'); }
    fs.renameSync(part, out);
    try { fs.rmSync(raw, { force: true }); } catch (e) { /* ignore */ }
    regDrop(raw);
    allowedMedia.add(path.resolve(out));
    const st = fs.statSync(out);
    log('info', 'recording finished: ' + out + ' (' + Math.round(info.duration) + ' s, ' + Math.round(st.size / 1048576) + ' MB)');
    return { ok: true, path: out, name: path.basename(out), size: st.size, duration: info.duration, vcodec: info.vcodec, acodec: info.acodec, width: info.width, height: info.height };
  }
  async function closeCap(c) {
    try { await c.chain; } catch (e) { /* reported already */ }
    try { await c.fh.close(); } catch (e) { /* ignore */ }
    try { if (c.rfh) await c.rfh.close(); } catch (e) { /* ignore */ }
    c.rfh = null; caps.delete(c.id);
  }
  ipcMain.handle('cap-finish', async (e, { id }) => {
    const c = caps.get(id); if (!c) return { ok: false, error: 'no such recording' };
    await closeCap(c);
    c.idx.end();
    const last = c.idx.entries[c.idx.entries.length - 1], dur = last && last.t != null ? last.t + 1 : 0;
    if (!c.bytes) { try { fs.rmSync(c.raw, { force: true }); } catch (err) { /* ignore */ } regDrop(c.raw); return { ok: false, error: 'nothing was recorded' }; }
    try { return await finishFile(c, p => { try { e.sender.send('cap-progress', p); } catch (err) { /* ignore */ } }, dur); }
    catch (err) { log('error', 'finishing failed: ' + (err.message || err)); allowedMedia.add(path.resolve(c.raw)); return { ok: false, error: String(err.message || err), raw: c.raw, size: c.bytes }; }
  });
  ipcMain.handle('cap-discard', async (e, { id }) => {
    const c = caps.get(id); if (c) await closeCap(c);
    const raw = c ? c.raw : null;
    if (raw) { try { fs.rmSync(raw, { force: true }); } catch (err) { /* ignore */ } regDrop(raw); log('info', 'recording discarded: ' + raw); }
    return true;
  });
  // recordings that were not finished (the app was closed or crashed while recording)
  ipcMain.handle('cap-pending', async () => {
    const live = new Set([...caps.values()].map(c => c.raw));
    const list = regRead().filter(r => !live.has(r.raw));
    const keep = list.filter(r => { try { return fs.statSync(r.raw).size > 0; } catch (e) { return false; } });
    if (keep.length !== list.length) regWrite(regRead().filter(r => live.has(r.raw) || keep.some(k => k.raw === r.raw)));
    return keep.map(r => Object.assign({}, r, { size: fs.statSync(r.raw).size }));
  });
  ipcMain.handle('cap-recover', async (e, { raw, action }) => {
    const r = regRead().find(x => x.raw === raw); if (!r) return { ok: false, error: 'not found' };
    if (action === 'discard') { try { fs.rmSync(raw, { force: true }); } catch (err) { /* ignore */ } regDrop(raw); return { ok: true }; }
    try { return await finishFile(r, p => { try { e.sender.send('cap-progress', p); } catch (err) { /* ignore */ } }, 0); }
    catch (err) { allowedMedia.add(path.resolve(raw)); return { ok: false, error: String(err.message || err), raw }; }
  });

  return {
    active: () => caps.size > 0,
    // the app is closing while recording: keep the file (it is finished the next time the app starts)
    async abandon() { for (const c of [...caps.values()]) { log('warn', 'app closed while recording: ' + c.raw); await closeCap(c); } }
  };
}

module.exports = { CapIndex, register };
