// t26 – 4.4 live capture: record a camera / a screen while tagging, instant replay, DVR rewind, half-time pause,
// stop → the recording is the project's video with the tags in place (checked frame-exact with a clock picture),
// WebM fallback, and finishing a recording after the app was closed while recording.
const { launch, check, summary } = require('./harness');
const fs = require('fs');
const path = require('path');
const TEST_HOME = '/tmp/e2e/home_t26_live';
fs.rmSync(TEST_HOME, { recursive: true, force: true });
const ROOT = '/tmp/e2e/t26proj';
fs.rmSync(ROOT, { recursive: true, force: true }); fs.mkdirSync(ROOT, { recursive: true });
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// the fake camera plays /tmp/live/clip720.mjpeg (any 1280×720 MJPEG; made from a test picture when missing) with /tmp/live/tone.wav
{
  const FF = require(path.join(__dirname, '..', '..', 'node_modules', 'ffmpeg-static'));
  const { execFileSync } = require('child_process');
  fs.mkdirSync('/tmp/live', { recursive: true });
  if (!fs.existsSync('/tmp/live/clip720.mjpeg')) execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25:duration=20', '-q:v', '5', '-f', 'mjpeg', '/tmp/live/clip720.mjpeg']);
  if (!fs.existsSync('/tmp/live/tone.wav')) execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=20', '/tmp/live/tone.wav']);
}

(async () => {
  const h = await launch({ userData: TEST_HOME, args: ['--use-file-for-fake-video-capture=/tmp/live/clip720.mjpeg', '--use-file-for-fake-audio-capture=/tmp/live/tone.wav'] });
  const page = h.page;
  const S = {};
  const dlgTitle = () => h.ev(() => Dlg.isOpen() ? $('#dlgTitle').textContent : '');
  const waitDlg = (re, ms = 15000) => h.waitFor(r => Dlg.isOpen() && new RegExp(r).test($('#dlgTitle').textContent), ms, re);
  const blur = () => h.ev(() => { if (document.activeElement) document.activeElement.blur(); });
  // a new live project through the app's own dialogs
  async function liveProject(name, fromVideo) {
    await page.click('#btnLive'); await waitDlg('Live match');
    await page.click('[data-lm="rec"]');
    if (fromVideo) { await waitDlg('Live capture'); check(name + ': a video is open → asks for a new project', /new project for the live match/i.test(await h.ev(() => $('#dlgFoot').textContent))); await page.click('#dlgFoot .primary'); }
    await waitDlg('New project for the live match');
    const dir = path.join(ROOT, name.replace(/\W+/g, '_'));
    fs.mkdirSync(dir, { recursive: true });
    check(name + ': project form for a live match (no video picker, source = Live capture)', await h.ev(() => !$('#pfVidBtn') && $('#pfSource').value === 'Live capture'));
    await page.fill('#pfName', name); await page.fill('#pfHome', 'Barnet'); await page.fill('#pfAway', 'Rivals');
    await h.open(dir); await page.click('#pfDirBtn'); await h.wait(300);
    await page.click('#dlgFoot .primary');
    await waitDlg('Live capture – record while you tag');
    return dir;
  }
  async function hotkeyTag() {
    const k = await h.ev(() => { const e = Object.entries(VOC.hotkeys).find(([k, v]) => v.kind === 'code' && v.item.type !== 'duration' && /^[A-Z]$/.test(k)); return e ? e[0] : null; });
    await blur();
    const n0 = await h.ev(() => events.length);
    const before = await h.ev(() => capTime());
    await page.keyboard.press(k.toLowerCase());
    await h.waitFor(n => events.length > n, 3000, n0);
    return h.ev(([b]) => { const ev = events[events.length - 1]; return { id: ev.id, t: ev.t, start: ev.start, end: ev.end, code: ev.code, before: b, after: capTime() }; }, [before]);
  }
  try {
    await h.waitFor(() => !document.querySelector('#dash').classList.contains('hidden'), 60000);
    check('dashboard has 🔴 Live match', await h.ev(() => !!$('#dLive')));
    // ------------------------------------------------------------ 0: the clock-only live mode is still there
    await page.click('#dLive'); await waitDlg('Live match');
    check('live menu: record or clock only', await h.ev(() => !!document.querySelector('[data-lm="rec"]') && !!document.querySelector('[data-lm="clock"]')));
    await page.click('[data-lm="clock"]'); await h.wait(300);
    check('clock only: live mode with the big clock', await h.ev(() => live.on && !CAP.on && !$('#liveClock').classList.contains('hidden') && $('#dash').classList.contains('hidden')));
    await blur(); await page.keyboard.press(' '); await h.wait(1200);
    check('clock only: Space runs the clock', await h.ev(() => live.running && liveTime() > 0.9 && liveTime() < 2.5), await h.ev(() => liveTime()));
    await page.click('#btnLive'); await h.wait(300);
    check('clock only: 🔴 Live again turns it off', await h.ev(() => !live.on && !Dlg.isOpen()));
    // ------------------------------------------------------------ A: camera (MP4)
    await page.click('#btnLive'); await waitDlg('Live match');
    await page.click('[data-lm="rec"]');
    await waitDlg('New project for the live match');
    const dirA = path.join(ROOT, 'A'); fs.mkdirSync(dirA, { recursive: true });
    await page.fill('#pfName', 'Live A'); await page.fill('#pfHome', 'Barnet'); await page.fill('#pfAway', 'Rivals');
    await h.open(dirA); await page.click('#pfDirBtn'); await h.wait(300);
    await page.click('#dlgFoot .primary');
    check('source dialog opens after the project is made', await waitDlg('Live capture – record while you tag'));
    check('camera list has the camera', await h.waitFor(() => $('#lcCamSel').options.length && $('#lcCamSel').value, 15000));
    check('camera preview plays', await h.waitFor(() => $('#lcPrev').videoWidth > 0, 15000));
    const mics = await h.ev(() => [...$('#lcMicSel').options].map(o => o.value + '|' + o.textContent));
    check('sound list has the inputs (+ no sound)', mics.length >= 2, mics.join(', '));
    await h.ev(() => { const s = $('#lcMicSel'); s.value = s.options[1].value; s.dispatchEvent(new Event('change')); });
    check('free disk space shown', await h.ev(() => /free/.test($('#dlgBody').textContent)));
    await h.shot('/tmp/e2e/t26_source.jpg');
    await page.click('#dlgFoot .primary');
    check('recording starts', await h.waitFor(() => CAP.on && CAP.started && !Dlg.isOpen(), 15000));
    S.fmt = await h.ev(() => ({ kind: CAP.kind, mime: CAP.mime, audio: CAP.stream.getAudioTracks().length, set: CAP.stream.getVideoTracks()[0].getSettings() }));
    check('records MP4 (H.264 + Opus) with sound', S.fmt.kind === 'mp4' && S.fmt.audio === 1, JSON.stringify(S.fmt));
    check('1280×720 from the camera', S.fmt.set.width === 1280 && S.fmt.set.height === 720, JSON.stringify(S.fmt.set));
    check('live picture shown, REC bar, no clock cover', await h.waitFor(() => $('#capLive').videoWidth === 1280 && !$('#capLive').classList.contains('hidden') && !$('#capBar').classList.contains('hidden') && /REC/.test($('#capBar').textContent) && $('#liveClock').classList.contains('hidden'), 8000));
    check('Live button / timeline use the recording clock', await h.ev(() => live.on && Math.abs(curT() - capTime()) < 0.02 && Math.abs(liveTime() - capTime()) < 0.02));
    check('the open-video / open-project buttons are blocked', await h.ev(async () => { await openVideo(); return /being recorded/.test($('#toast').textContent); }));
    await h.wait(2800);
    const e1 = await hotkeyTag();
    check('hotkey tag lands at the recording time', e1.t >= e1.before - 0.05 && e1.t <= e1.after + 0.05 && e1.t > 2.5, JSON.stringify(e1));
    await h.wait(400);
    const ix = await h.ev(() => ({ n: CAP.entries.length, init: CAP.initEnd, codecs: CAP.codecs, size: CAP.size, k: CAP.entries.filter(e => e.k).length }));
    check('index of the growing file (fragments, codecs)', ix.n >= 2 && ix.init > 0 && ix.codecs.some(c => c.startsWith('avc1.')) && ix.codecs.includes('opus') && ix.k >= 2, JSON.stringify(ix));
    await h.wait(5500);
    // instant replay of the tag (click its time in the tags table)
    await page.click('button[data-tab="events"]'); await h.wait(400);
    const tagRow = `#evTable tr[data-id="${e1.id}"] [data-seek]`;
    check('tag row has a time link', await h.ev(s => !!document.querySelector(s), tagRow));
    await page.click(tagRow);
    check('instant replay plays', await h.waitFor(() => RP.on && RP.v.readyState >= 2 && !RP.v.paused && RP.v.currentTime > 0, 8000));
    S.rp = await h.ev(() => ({ t: RP.v.currentTime, w: RP.v.videoWidth, pip: $('#capLive').classList.contains('pip'), bar: !$('#capRpBar').classList.contains('hidden'), until: RP.until, head: !$('#tlRpHead').classList.contains('hidden') }));
    check('replay starts at the tag', near(S.rp.t, e1.start, 1.2) && S.rp.w === 1280, JSON.stringify(S.rp) + ' tag ' + e1.start);
    check('live picture small in the corner, replay bar, cyan timeline head', S.rp.pip && S.rp.bar && S.rp.head);
    await h.shot('/tmp/e2e/t26_replay.jpg');
    const recWhile = await h.ev(() => CAP.rec.state);
    check('the recording goes on during the replay', recWhile === 'recording');
    const e2 = await hotkeyTag();
    check('a tag during a replay goes at the live time', near(e2.t, e2.before, 0.3) && e2.t > S.rp.t + 2, JSON.stringify(e2));
    check('replay ends at the tag end → back to live', await h.waitFor(() => !RP.on, (e1.end - e1.start + 6) * 1000));
    check('live picture full size again', await h.ev(() => !$('#capLive').classList.contains('pip') && $('#capReplay').classList.contains('hidden')));
    // DVR: ← rewinds, Space pauses / plays, → and Esc back to live
    await blur();
    let live0 = await h.ev(() => capTime());
    await page.keyboard.press('ArrowLeft');
    check('← = replay from 5 s ago', await h.waitFor(() => RP.on && RP.v.readyState >= 2, 6000));
    let r1 = await h.ev(() => RP.v.currentTime);
    check('… at live − 5 s', near(r1, live0 - 5, 1.6), r1 + ' vs ' + live0);
    await page.keyboard.press('ArrowLeft'); await h.wait(900);
    let r2 = await h.ev(() => RP.v.currentTime);
    check('← again goes 5 s further back', near(r2, r1 - 5 + 0.9, 1.6), r1 + ' → ' + r2);
    await page.keyboard.press(' '); await h.wait(500);
    const p1 = await h.ev(() => ({ paused: RP.v.paused, t: RP.v.currentTime, rec: CAP.rec.state, run: live.running }));
    await h.wait(700);
    const p2 = await h.ev(() => RP.v.currentTime);
    check('Space pauses the replay – not the recording', p1.paused && near(p1.t, p2, 0.05) && p1.rec === 'recording' && p1.run, JSON.stringify(p1));
    await page.keyboard.press(' '); await h.wait(600);
    check('Space plays it again', await h.ev(() => RP.on && !RP.v.paused));
    await page.keyboard.press('Escape');
    check('Esc = back to live', await h.waitFor(() => !RP.on, 3000));
    // 5.0: a hole in the recording (the PC was busy for a moment) – the replay goes over it
    await h.ev(async () => { await rpGo(0.2, { until: 7.5 }); await new Promise(r => setTimeout(r, 300)); await rpQueue(() => rpRemove(1, 3.5)); });
    const hole = await h.ev(() => [...Array(RP.sb.buffered.length)].map((_, i) => [RP.sb.buffered.start(i), RP.sb.buffered.end(i)]));
    check('a hole in the recording: the replay goes over it', hole.length >= 2 && await h.waitFor(() => RP.on && RP.v.currentTime > 4.2, 9000), JSON.stringify(hole) + ' ' + await h.ev(() => RP.v && RP.v.currentTime));
    await h.ev(() => rpToLive()); await h.waitFor(() => !RP.on, 3000);
    // Space while live freezes the picture (DVR pause), → plays up to live
    await page.keyboard.press(' ');
    check('Space while live = picture paused', await h.waitFor(() => RP.on && RP.v.paused && RP.v.readyState >= 2, 6000));
    S.frz = await h.ev(() => capTime() - RP.v.currentTime);
    check('… a moment behind live', S.frz > 0 && S.frz < 3.5, String(S.frz));
    await page.keyboard.press('ArrowRight'); await h.wait(300);
    check('→ at the live edge = live again', await h.waitFor(() => !RP.on, 3000));
    // a click on the timeline = replay from there (the clock does not move)
    const clk = await h.ev(() => {
      const rows = [...document.querySelectorAll('#tlRows .tlrow')].filter(r => !r.querySelector('[data-bar]'));
      const row = rows[0] || document.querySelector('#tlRows'), rr = row.getBoundingClientRect(), r = $('#tlInner').getBoundingClientRect();
      return { x: r.left + TL_NAME + 1.5 * tlPps(), y: rr.top + Math.min(rr.height / 2, 8), t: capTime() };
    });
    await page.mouse.click(clk.x, clk.y);
    check('timeline click = replay from that moment', await h.waitFor(() => RP.on && RP.v.readyState >= 2, 6000));
    S.tl = await h.ev(() => ({ rp: RP.v.currentTime, live: capTime() }));
    check('… at the clicked time, live clock untouched', near(S.tl.rp, 1.5, 1.2) && S.tl.live >= clk.t, JSON.stringify(S.tl));
    await page.click('#rpLive');
    check('● LIVE button', await h.waitFor(() => !RP.on, 3000));
    // half-time pause
    await page.click('#capPause');
    const ps = await h.ev(() => ({ p: CAP.paused, st: CAP.rec.state, t: capTime(), bar: $('#capBar').classList.contains('paused') && /PAUSED/.test($('#capBar').textContent) }));
    await h.wait(2000);
    const ps2 = await h.ev(() => capTime());
    check('⏸ pauses the recording and the clock', ps.p && ps.st === 'paused' && ps.bar && near(ps.t, ps2, 0.02), JSON.stringify(ps) + ' ' + ps2);
    await h.shot('/tmp/e2e/t26_paused.jpg');
    await h.ev(() => { CAP.lastData = performance.now() - 10000; });   // as after a half-time break of more than 6 s
    await page.click('#capResume'); await h.wait(300);
    const rs = await h.ev(() => ({ st: CAP.rec.state, t: capTime(), stall: /no data arriving/.test($('#capBar').textContent) }));
    check('● Resume goes on from the same time, without a “no data” warning', rs.st === 'recording' && !rs.stall && near(rs.t, ps2 + 0.3, 0.25), JSON.stringify(rs));
    await h.wait(2500);
    const e3 = await hotkeyTag();
    await h.wait(1500);
    S.recT = await h.ev(() => capTime());
    // stop & finish
    await page.click('#capStopB');
    check('stop asks first', await waitDlg('Stop the recording'));
    await page.click('#dlgFoot .primary');
    check('finished → the recording is the project video', await h.waitFor(() => hasVideo() && !CAP.on && !CAP.finishing && video.readyState >= 2, 60000));
    S.fin = await h.ev(() => ({ dur: video.duration, path: videoInfo.path, n: events.length, live: live.on, bar: $('#capBar').classList.contains('hidden'), lv: $('#capLive').classList.contains('hidden'), file: project.file, ev: events.map(e => [e.id, e.t]) }));
    check('video length = recorded time (pause left out)', near(S.fin.dur, S.recT, 1.3), S.fin.dur + ' vs ' + S.recT);
    check('all tags kept, at the same times', S.fin.n === 3 && S.fin.ev.some(x => x[0] === e1.id && x[1] === e1.t) && S.fin.ev.some(x => x[0] === e3.id && x[1] === e3.t), JSON.stringify(S.fin.ev));
    check('saved in the project videos folder as .mp4', S.fin.path.startsWith(dirA) && /[\\/]videos[\\/]Live .*Barnet vs Rivals\.mp4$/.test(S.fin.path), S.fin.path);
    check('no leftover recording file', !fs.readdirSync(path.dirname(S.fin.path)).some(f => /\.recording\.|\.part\./.test(f)), fs.readdirSync(path.dirname(S.fin.path)).join(', '));
    check('live mode off, REC bar and live picture gone', !S.fin.live && S.fin.bar && S.fin.lv);
    const pj = JSON.parse(fs.readFileSync(S.fin.file, 'utf8'));
    check('project file has the video and the tags', pj.video && pj.video.path === S.fin.path && (pj.events || []).length === 3);
    await h.ev(t => { video.currentTime = t; }, e3.t);
    check('the video plays at a tag', await h.waitFor(() => !video.seeking && video.readyState >= 2, 8000));
    await h.shot('/tmp/e2e/t26_finished.jpg');

    // ------------------------------------------------------------ B: frame-exact sync with a clock picture (WebM fallback)
    await h.ev(() => localStorage.setItem('tq_live_fmt', 'webm'));
    await liveProject('Live B', true);
    await page.click('#dlgX'); await h.wait(300);
    check('B: fresh project without the old tags or video', await h.ev(() => !hasVideo() && events.length === 0 && project.info.name === 'Live B'));
    await h.ev(async () => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
      window.__T0 = performance.now();
      const draw = () => { const v = Math.round((performance.now() - window.__T0) / 10); g.fillStyle = '#000'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) if ((v >> i) & 1) g.fillRect(i * 40, 140, 40, 80); g.fillStyle = '#f00'; g.fillRect(0, 0, 640, 30); };
      draw(); window.__iv = setInterval(draw, 8);
      const s = c.captureStream(50);
      await capBegin({ stream: s, label: 'test clock', type: 'camera', quality: '720' });
    });
    check('B: records WebM (VP8)', await h.ev(() => CAP.on && CAP.kind === 'webm' && CAP.mime.startsWith('video/webm')));
    const marks = [];
    const mark = () => h.ev(() => { const c = Object.values(VOC.codesById).find(c => c.type !== 'duration'); const t = curT(); const cv = performance.now() - window.__T0; const ev = tagInstant(c, t); return { id: ev.id, t: ev.t, cv }; });
    await h.wait(2200); marks.push(await mark());
    await h.wait(1700); marks.push(await mark());
    await h.ev(() => capPause()); await h.wait(1500); await h.ev(() => capResume());
    await h.wait(1800); marks.push(await mark());
    await h.wait(2200);
    // decode the clock picture of a <video> at time t
    const decode = (sel) => h.ev(sel => { const v = document.querySelector(sel); const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 640, 360); const d = g.getImageData(0, 0, 640, 360).data; let x = 0; for (let i = 0; i < 16; i++) { const p = (180 * 640 + i * 40 + 20) * 4; if (d[p] > 128) x |= 1 << i; } return x * 10; }, sel);
    // during the recording: the replay shows the moment of the tag
    const rpErr = [];
    for (const m of marks.slice(0, 2)) {
      await h.ev(t => rpGo(t, { paused: true }), m.t);
      await h.waitFor(t => RP.on && RP.v.readyState >= 2 && !RP.v.seeking && Math.abs(RP.v.currentTime - t) < 0.05, 6000, m.t);
      await h.wait(250);
      rpErr.push(Math.round((await decode('#capReplay')) - m.cv));
    }
    await h.ev(() => rpToLive());
    check('B: the replay shows the tagged moment (within 0.15 s)', rpErr.every(d => Math.abs(d) <= 150), JSON.stringify(rpErr));
    await h.ev(() => capStop(false));
    check('B: finished (WebM)', await h.waitFor(() => hasVideo() && !CAP.finishing && video.readyState >= 2, 60000));
    const errs = [];
    for (const m of marks) {
      await h.ev(t => { video.pause(); video.currentTime = t; }, m.t);
      await h.waitFor(() => !video.seeking && video.readyState >= 2, 6000); await h.wait(250);
      errs.push(Math.round((await decode('#video')) - m.cv));
    }
    check('B: in the finished video every tag is on its moment (within 0.15 s, also after the pause)', errs.every(d => Math.abs(d) <= 150), JSON.stringify(errs));
    S.bpath = await h.ev(() => videoInfo.path);
    check('B: .webm file', /\.webm$/.test(S.bpath), S.bpath);
    await h.ev(() => { clearInterval(window.__iv); localStorage.removeItem('tq_live_fmt'); });

    // ------------------------------------------------------------ C: a window / screen of this PC
    await liveProject('Live C', true);
    await page.click('[data-lcsrc="screen"]');
    check('C: windows and screens listed', await h.waitFor(() => document.querySelectorAll('#lcGrid [data-lcid]').length > 0, 15000));
    S.srcs = await h.ev(() => [...document.querySelectorAll('#lcGrid [data-lcid]')].map(b => b.dataset.lcid + ' ' + b.textContent.trim()));
    check('C: own windows left out', !S.srcs.some(s => /TACTIQ/.test(s)), S.srcs.join(' | '));
    check('C: start needs a choice', await h.ev(async () => { $('#dlgFoot .primary').click(); await new Promise(r => setTimeout(r, 300)); return Dlg.isOpen(); }));
    await page.click('#lcGrid [data-lcid^="screen"]');
    await h.shot('/tmp/e2e/t26_screens.jpg');
    await page.click('#dlgFoot .primary');
    check('C: screen recording starts', await h.waitFor(() => CAP.on && CAP.started && $('#capLive').videoWidth > 0, 15000));
    S.cset = await h.ev(() => CAP.stream.getVideoTracks()[0].getSettings());
    check('C: scaled to 720p at most', S.cset.width <= 1280 && S.cset.height <= 720, JSON.stringify(S.cset));
    await h.wait(3500);
    const ec = await hotkeyTag();
    await h.wait(1500);
    await h.ev(() => capStop(false));
    check('C: finished screen recording is the video', await h.waitFor(() => hasVideo() && !CAP.finishing && video.readyState >= 2 && video.duration > 3, 60000));
    check('C: tag kept', await h.ev(id => events.some(e => e.id === id), ec.id));

    // ------------------------------------------------------------ D: the page goes away while recording → finish it at the next start
    const dirD = await liveProject('Live D', true);
    await page.click('[data-lcsrc="camera"]');
    check('D: the dialog remembers the last source (screen) – camera chosen again', await h.waitFor(() => $('#lcCamSel').value && $('#lcPrev').videoWidth > 0, 15000));
    await page.click('#dlgFoot .primary');
    check('D: recording', await h.waitFor(() => CAP.on && CAP.started, 15000));
    await h.wait(3500);
    const ed = await hotkeyTag();
    await h.ev(() => writeProjectFile(true));
    await h.wait(1200);
    const projD = await h.ev(() => project.file);
    await page.reload(); await page.waitForLoadState('domcontentloaded');
    check('D: after the restart it offers to finish the recording', await h.waitFor(() => typeof Dlg !== 'undefined' && Dlg.isOpen() && /Unfinished live recording/.test($('#dlgTitle').textContent) || (Dlg.isOpen() && $('#dlgX').click() && false), 30000));
    await page.click('#dlgFoot .primary');
    check('D: finished', await h.waitFor(() => !CAP.finishing && !Dlg.isOpen() && /Finished|Saved|now the video/.test($('#toast').textContent), 60000));
    const pjD = JSON.parse(fs.readFileSync(projD, 'utf8'));
    check('D: linked to its project (video + the tag)', pjD.video && pjD.video.path && fs.existsSync(pjD.video.path) && pjD.events.some(e => e.id === ed.id), JSON.stringify(pjD.video));
    check('D: nothing left to finish', (await h.ev(() => api.capPending())).length === 0);
    const vdir = path.join(dirD, fs.readdirSync(dirD).find(f => fs.statSync(path.join(dirD, f)).isDirectory()), 'videos');
    check('D: no leftover files', fs.existsSync(vdir) && !fs.readdirSync(vdir).some(f => /\.recording\.|\.part\./.test(f)), fs.existsSync(vdir) ? fs.readdirSync(vdir).join(', ') : vdir);

    check('no page errors', h.errors.length === 0, h.errors.slice(0, 5).join(' | '));
  } catch (e) { check('ran without exceptions', false, e.stack); }
  await h.close(); summary();
})();
