// 5.0: ⏸ freeze and 🐌 slow motion – while playing, in the saved annotated video (🎬) and in exported clips – with the
// graphics going on during a stop; the animated title cards, the sweep between clips and the opening title.
const { launch, check, summary, makeProject } = require('./harness');
const fs = require('fs'), { execFileSync } = require('child_process');
const dur = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const near = (a, b, e) => Math.abs(a - b) <= e;
// one picture of a video as small grey pixels
const grab = (f, t) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=160:90', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { maxBuffer: 1 << 24 });
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
(async () => {
  fs.rmSync('/tmp/e2e/home_t29_v50stops', { recursive: true, force: true });
  const h = await launch();
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c0.mp4', dir: '/tmp/e2e/p29', name: 'Stops' }));
    await h.ev(() => { config.general.titleDur = 2; video.pause(); video.muted = true; });
    // ---- made at the current moment
    await h.ev(async () => { video.currentTime = 2; await new Promise(r => video.addEventListener('seeked', r, { once: true })); annOpen(); annSetTool('stop'); });
    const st = await h.ev(() => TR.anns.map(a => [a.type, a.t0, a.hold])); check('⏸ Freeze at the moment shown', st.length === 1 && st[0][0] === 'stop' && near(st[0][1], 2, 0.02) && st[0][2] > 0, JSON.stringify(st));
    await h.ev(() => { TR.anns[0].hold = 1.5; TR.anns.push({ id: 'cap', type: 'caption', tracks: [], text: 'Frozen', color: '#ffd23b', t0: 2, t1: 3.2 }); TR.anns.push({ id: 'slo', type: 'slow', tracks: [], text: '', color: '#ffd23b', t0: 4, t1: 5, rate: 0.5 }); annChanged(); annClose(); });
    // the time that is seen: 1.5 s stop + 1 s of slow motion longer than the video
    const T = await h.ev(() => [annShown(1), annShown(3), annShown(6), annPieces(1, 6).total, annPieces(1, 6).list.map(p => p.hold ? 'H' + p.hold : p.rate)]);
    check('shown time: stops and slow motion count', near(T[0], 1, 0.01) && near(T[1], 4.5, 0.01) && near(T[2], 8.5, 0.01) && near(T[3], 7.5, 0.02), JSON.stringify(T));
    // ---- playing
    const pl = await h.ev(async () => { video.currentTime = 1.2; await new Promise(r => video.addEventListener('seeked', r, { once: true })); const log = []; const t0 = performance.now(); await video.play(); return await new Promise(rs => { const iv = setInterval(() => { log.push([(performance.now() - t0) / 1000, video.currentTime, video.paused, !!STOP.cur, video.playbackRate]); if (video.currentTime > 5.4 || performance.now() - t0 > 20000) { clearInterval(iv); video.pause(); rs(log); } }, 40); }); });
    const held = pl.filter(p => p[3]), slow = pl.filter(p => p[1] > 4.15 && p[1] < 4.9), after = pl.filter(p => p[1] > 5.15); const hl = held.length ? held[held.length - 1][0] - held[0][0] : 0;
    check('playing: the picture stands for the seconds set', held.length > 5 && near(hl, 1.5, 0.35) && held.every(p => near(p[1], 2, 0.12)), hl.toFixed(2) + ' s at ' + (held[0] || [])[1]);
    check('playing: slower in the slow motion, then normal again', slow.length > 3 && slow.every(p => near(p[4], 0.5, 0.01)) && after.length > 1 && after.every(p => near(p[4], 1, 0.01)), JSON.stringify([slow[0], after[0]]));
    check('the play button can break the stop off', await h.ev(async () => { video.currentTime = 1.7; await new Promise(r => video.addEventListener('seeked', r, { once: true })); await video.play(); await new Promise(rs => { const iv = setInterval(() => { if (STOP.cur) { clearInterval(iv); rs(); } }, 20); setTimeout(rs, 4000); }); const was = !!STOP.cur; togglePlay(); await new Promise(r => setTimeout(r, 250)); const now = !!STOP.cur; video.pause(); return was && !now; }));
    // ---- the button above the palette turns them off
    check('stops can be switched off for watching', await h.ev(() => { TR.settings.stops = false; const a = annShown(6); TR.settings.stops = true; return Math.abs(a - 6) < 0.01; }));
    // ---- 🎬 saved video
    await h.save('/tmp/e2e/p29/ann.mp4'); const r = await h.ev(() => annRender(1, 6, { size: 720, sound: true, stops: true })); check('🎬 saved with the stops', r && r.ok, JSON.stringify(r));
    if (r && r.ok) { const d = dur(r.file); check('… as long as what is seen (7.5 s)', near(d, 7.5, 0.15), d); const a = grab(r.file, 1.6), b = grab(r.file, 2.2), c = grab(r.file, 0.5), e = grab(r.file, 0.8); check('… the picture stands in the stop', diff(a, b) < 2.2 && diff(c, e) > diff(a, b), diff(a, b).toFixed(2) + ' / ' + diff(c, e).toFixed(2)); }
    // a clip after a stop: its graphics are there (their age counts the stop, and so does the clock of the clip)
    const later = await h.ev(() => { TR.anns.push({ id: 'late', type: 'caption', tracks: [], text: 'Later', color: '#ffd23b', t0: 7.2, t1: 8.8 }); const a = TR.anns[TR.anns.length - 1], P = annPieces(7, 9), back = annClockSave(); Ann.exporting = { cancel: false }; const o = [0.1, 0.8, 1.5, 1.95].map(u => { const t = annPieceSet(P, u); return +annAlpha(a, t).toFixed(2); }); Ann.exporting = null; back(); return o; });
    check('the graphics of a clip that begins after a stop', later[0] === 0 && later[1] === 1 && later[2] > 0.9 && later[3] === 0, JSON.stringify(later));
    // ---- clips exported from the playlist: with stops, with cards
    await h.ev(() => { events = []; tagInstant(VOC.codesById.shot, 3, { source: 'button' }); tagInstant(VOC.codesById.pass, 8, { source: 'button' }); events.forEach((e, i) => { e.start = i ? 7 : 1; e.end = i ? 9 : 6; }); renderAll(); $('[data-tab=playlist]').click(); $('#plCaption').checked = true; $('#plTitle').checked = false; $('#plSting').checked = false; $('#plIntro').checked = false; $('#plAnn').checked = true; });
    const exp = async f => { fs.rmSync(f, { force: true }); await h.save(f); await h.ev(() => exportVideo('single')); return fs.existsSync(f) ? dur(f) : 0; };
    let d = await exp('/tmp/e2e/p29/plain.mp4'); check('playlist: the clip with the stop is 7.5 s, the other 2 s', near(d, 9.5, 0.25), d);
    await h.ev(() => { $('#plSting').checked = true; }); d = await exp('/tmp/e2e/p29/sting.mp4'); check('… with a sweep between them', near(d, 9.5 + 0.8, 0.3), d);
    const mid = grab('/tmp/e2e/p29/sting.mp4', 7.9); let blue = 0; for (let i = 0; i < mid.length; i += 3) if (mid[i + 2] > mid[i] + 40) blue++; check('… that covers the picture in the team colour', blue / (mid.length / 3) > 0.6, (blue / (mid.length / 3)).toFixed(2));
    await h.ev(() => { $('#plTitle').checked = true; $('#plIntro').checked = true; $('#plIntroText').value = 'Team meeting | Monday'; }); d = await exp('/tmp/e2e/p29/titles.mp4'); check('… with title cards (2 × 2 s) and the opening title (3.4 s)', near(d, 9.5 + 4 + 3.4, 0.35), d);
    { const lum = [3.05, 3.2, 3.35, 3.45, 3.6, 3.8].map(t => { const b = grab('/tmp/e2e/p29/titles.mp4', t); let n = 0; for (let i = 0; i < b.length; i++) n += b[i]; return Math.round(n / b.length); }); check('the opening title uncovers the first card: no black in between', Math.min(...lum) > 14, lum.join()); }
    check('the sound is kept over cards and stops', /audio/.test(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', '/tmp/e2e/p29/titles.mp4']).toString()));
    check('no temporary layers left behind', await h.app.evaluate(({ app }) => require('fs').readdirSync(app.getPath('temp')).filter(f => f.startsWith('tactiq-ann-' + process.pid)).length === 0).catch(() => fs.readdirSync('/tmp').filter(f => /^tactiq-ann-/.test(f)).length === 0));
    // ---- the same card while the playlist is watched
    const card = await h.ev(async () => { $('#plIntro').checked = false; startPlaylist(selectedClips(), 0, true); await new Promise(r => setTimeout(r, 900)); const on = !cardView.classList.contains('hidden'), paused = video.paused; await new Promise(r => setTimeout(r, 2600)); const off = cardView.classList.contains('hidden'), playing = !video.paused || !!STOP.cur; plStop(); return { on, paused, off, playing }; });
    check('presenting a playlist shows the title card, then plays', card.on && card.paused && card.off && card.playing, JSON.stringify(card));
    const intro = await h.ev(async () => { $('#plIntro').checked = true; const L = []; startPlaylist(selectedClips(), 0, true); for (const t of [900, 2200, 1100, 2100]) { await new Promise(r => setTimeout(r, t)); L.push(!cardView.classList.contains('hidden')); } const playing = !video.paused || !!STOP.cur; plStop(); $('#plIntro').checked = false; return { L, playing }; });
    check('… with the opening title before it', intro.L.join() === 'true,true,true,false' && intro.playing, JSON.stringify(intro));
    check('just watching: no card', await h.ev(async () => { startPlaylist(selectedClips(), 0); await new Promise(r => setTimeout(r, 400)); const ok = cardView.classList.contains('hidden') && !PL.card; plStop(); return ok; }));
    check('stop while a card is up', await h.ev(async () => { startPlaylist(selectedClips(), 1, true); await new Promise(r => setTimeout(r, 500)); plStop(); await new Promise(r => setTimeout(r, 2600)); return video.paused && !PL.active && cardView.classList.contains('hidden'); }));
    check('no errors', h.errors.length === 0, h.errors.join(' | '));
  } catch (e) { check('ran without exception', false, e.stack); }
  await h.close(); summary();
})();
