// Chapters: animated graphics (the palette), more player graphics, live with the clock and Sync, live capture
// (getting ready, during the match, the end), saving backups and help, the end.
'use strict';
const path = require('path'), fs = require('fs');
const { M, NAME, TEAMS, zoomRight, L, F, ensureProject, teams, ensureTracking, reset, ensureTags, tab, hl, hlU, click, hold, into, typeIn, menu, closeMenus, closeDlg, cmd, zoomTo, zoomFull, zoomDlg, near, clickTrack, clickPitch, pitchXY, palette, tool, boxes } = require('./common.js');
const T0 = M.T0;
const CAM = process.env.TQ_CAM || '/tmp/live/clip720.mjpeg';
// the Chelsea goalkeeper's track is number one (the checking chapter does it on screen; a chapter filmed alone does it here)
const keeperIsOne = c => c.ev(t => { const p = config.players.find(p => (p.team || 'Home') === 'Home' && String(p.num) === '1'); const k = TR.tracks.find(tk => tk.team === 'Home' && /^GK$/i.test(tk.label || '') && annPos(tk, t)); if (p && k && !TR.tracks.some(tk => tk.playerId === p.id)) { k.playerId = p.id; renderAll(); } }, M.T0);
// players near the middle of the picture at T0, by team, from left to right
const visible = (c, team) => c.ev(([team, t]) => TR.tracks.filter(k => k.kind === 'player' && k.team === team).map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, x: p.x, y: p.y, m: p.m } : null; })
  .filter(p => p && p.y > 0.3 && p.y < 0.86 && p.x > 0.24 && p.x < 0.84).sort((a, b) => a.x - b.x).map(p => p.id), [team, T0]);
const clean = c => c.ev(t => { TR.anns = []; annSelect(null); annSetTool(null); $('#annPop').classList.add('hidden'); video.currentTime = t; annChanged(); }, T0);
const settle = async c => { await c.waitFor(t => Math.abs(video.currentTime - t) < 0.01 && !video.seeking, 5000, T0); await c.wait(300); };
const fake = (c, from, to) => c.ev(([a, b]) => { const sw = s => s.split(a).join(b); document.querySelectorAll('#lcCamSel option, #capInfo, #capBar span').forEach(e => { if (e.textContent.includes(a)) e.textContent = sw(e.textContent); }); if (typeof CAP !== 'undefined' && CAP.label) CAP.label = CAP.label.split(a).join(b); }, [from, to]);
const CAMNAME = 'Capture card (HDMI)';

module.exports = [
// ======================================================================================== the palette
{ title: 'Animated graphics', sub: 'Graphics that follow the players, like on TV', dpr: 2, before: async c => { await ensureTracking(c); await teams(c); await keeperIsOne(c); await reset(c, { t: T0 }); await c.ev(() => { TR.settings.overlay = false; paintTracking(true); }); }, after: async c => { await c.ev(() => { if (Ann.on) annClose(); }); }, lines: [
  L('The animated graphics are drawn on the video and follow the players, like the analysis on TV. Pause the video, and click the sparkle button.', async c => { await click(c, '#btnAnn', 0.4); await boxes(c); }, { card: true }),
  L('The palette opens on the left; drag its title to move it. The tools, the zone shapes, the analysis tools and the colours.', async c => { await hl(c, '#annBar', 4, 'The palette'); }),
  L('Nobody has to be tracked first. With the video paused, the AI puts a box on every person: a solid box is tracked already, a dashed one not yet.', async c => { await c.cropPic('pic'); await hold(c, 4); c.crop('full'); }),
  L('Choose a tool and click a player. A player without a track gets one there, and the AI follows him to the end of the graphic.', async c => { await tool(c, 'spot'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[Math.floor(ids.length / 2)], 10); }),
  L('Choose the colour first: yellow, orange, red, blue, cyan, green, pink or white.', async c => { await hl(c, '#annBar [data-acolor]', 2.6, 'Colours'); }),
  L('How long a new graphic stays: two to ten seconds, or up to the clip\'s Out point.', async c => { await hl(c, '#annDur', 3, 'How long'); }),
  L('Paused, you see it complete. While the video plays, it fades in, draws itself and fades out again.', async c => { await c.play(2.6, { from: T0 - 0.4 }); await c.seek(T0); }),
  L('Click a graphic, with no tool chosen, to select it. The bar gives its colour, its look, its start and end, plus or minus one second, its text, and delete.', async c => { await c.ev(() => { annSetTool(null); const a = TR.anns[TR.anns.length - 1]; if (a) annSelect(a.id); }); await hold(c, 0.6); await hl(c, '#annSel', 4.4, 'The selected graphic'); }),
  L('Fix tracking: when a player is followed wrongly, go to that picture, press it, and click him where he really is.', async c => { await hl(c, '#annSel', 3, '', { dim: false }); }),
  L('The arrows step through the graphics like slides, handy in a team meeting. The list shows them all.', async c => { await hlU(c, ['#annPrev', '#annNext', '#annList'], 3.6, 'Step · list'); }),
  L('Players in front: what lies on the grass is cut away where a player stands, so the players stay in front of it, as on TV. Turn it off when a team plays in green.', async c => { await hl(c, '#annKey', 4, 'Players in front'); }),
  L('The film button saves the clip with the graphics burnt in, as an MP4 video, with the sound.', async c => { await hl(c, '#annExport', 3, 'Save as video'); }),
  L('The graphics are saved with the project. In the playlist export, tick Annotations, and they are drawn into the clips too.'),
  L('Graphics can also be typed or said: spotlight one, ring ten, distance six and ten, offside line away, back line home.', async c => { await clean(c); await settle(c); await cmd(c, 'ring one'); }),
  L('They appear on the 2D pitch, in the 3D view, in screenshots and in your exported videos too.', async c => { await clean(c); })
] },

// ======================================================================================== more player graphics
{ title: 'More player graphics', sub: 'Run, back line, highlight, magnifier, speed, ghost, zoom and team shape', dpr: 2, before: async c => { await ensureTracking(c); await reset(c, { t: T0 }); await palette(c); await boxes(c); }, after: async c => { await c.ev(() => { TR.anns = []; annChanged(); if (Ann.on) annClose(); }); }, lines: [
  L('More tools work with one click on a player.', null, { card: true }),
  L('Run: click a player. The arrow shows the run he makes in the next seconds; what he has already run stays lighter.', async c => { await clean(c); await settle(c); await tool(c, 'run'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[0], 6); await c.play(2, { from: T0 }); await c.seek(T0); }),
  L('Back line: click any player of a team. Its four deepest outfield players are joined, with the line\'s distance from its own goal.', async c => { await clean(c); await settle(c); await tool(c, 'backline'); const ids = await visible(c, 'Away'); await clickTrack(c, ids[0], 14); }),
  L('Highlight: his own outline glows in the colour while he moves.', async c => { await clean(c); await settle(c); await tool(c, 'glow'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[Math.floor(ids.length / 2)], 12); }),
  L('Magnifier: a magnifying glass next to him shows him close up.', async c => { await clean(c); await settle(c); await tool(c, 'lens'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[Math.floor(ids.length / 2)], 14); }),
  L('Speed: his running speed, live, and his top speed.', async c => { await clean(c); await settle(c); await tool(c, 'speed'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[1] || ids[0], 6); await c.play(1.6, { from: T0 }); await c.seek(T0); }),
  L('Ghost: click a player, then where he should be. A see-through copy of him stands there, with an arrow.', async c => { await clean(c); await settle(c); await tool(c, 'ghost'); const ids = await visible(c, 'Away'); await clickTrack(c, ids[1] || ids[0], 4); const m = await c.ev(([id, t]) => { const p = annPos(TR.tracks.find(k => k.id === id), t); return p && p.m; }, [ids[1] || ids[0], T0]); if (m) await clickPitch(c, [m[0] - 7, m[1] + 5], 14); }),
  L('Zoom: the picture zooms in on him and follows him, then zooms out again.', async c => { await clean(c); await settle(c); await tool(c, 'zoom'); const ids = await visible(c, 'Home'); await clickTrack(c, ids[Math.floor(ids.length / 2)], 4); await c.ev(() => annSetTool(null)); await c.play(2.4, { from: T0 }); await c.seek(T0); }),
  L('Team shape: click any player of a team. Its outfield block is shaded, with its length and width in metres.', async c => { await clean(c); await settle(c); await tool(c, 'shape'); const ids = await visible(c, 'Away'); await clickTrack(c, ids[0], 14); }),
  L('Each of them has its own look in the gear options, and any of them can be combined.', async c => { await clean(c); })
] },

// ======================================================================================== live: the clock and sync
{ title: 'Live: the clock and Sync', sub: 'Tag at the ground without a video, line it up later', before: async c => {
  await ensureProject(c); await teams(c); await reset(c, { t: null });
  const vid = path.join(c.OUT, NAME + '.mp4'); if (!fs.existsSync(vid)) fs.symlinkSync(c.CLIP, vid);
  // a quick session without a project and without a video: what you have at the ground
  await c.ev(() => { if (typeof capUnloadVideo === 'function' && hasVideo()) capUnloadVideo(); events = []; open = {}; TR.tracks = []; TR.anns = []; live.on = false; live.running = false; live.base = 0; project = EMPTY_PROJECT(); renderAll(); updateLiveClockUI(); if (typeof showDashboard === 'function') showDashboard(); });
  await c.page.click('#dQuick'); await c.wait(800);
}, lines: [
  L('At the ground, without a video, you can still tag. Start a quick session or a project, and click Live.', async c => { await click(c, '#btnLive', 0.6); }, { card: true }),
  L('Choose Clock only. A big clock takes the place of the video.', async c => { await click(c, '[data-lm="clock"]', 1.2); }),
  L('Press the space bar at the kick-off, and the clock runs. Tag as usual: the buttons, the keys, the voice.', async c => { await c.realtime(true); await c.key('Space', ' ', { after: 6 }); for (const k of ['p', 'p', 't']) { await hold(c, 1.2); await c.key(k.toUpperCase(), k, { after: 4 }); } }),
  L('Every tag gets the time on the clock. The arrows move the clock, if you started it late.', async c => { await hold(c, 2); await c.key('Space', ' ', { after: 4 }); await c.realtime(false); }),
  L('The clock-only mode is also good at training sessions, where nothing is filmed.'),
  L('After the match, open the video. The app asks to keep the live tags.', async c => { await c.open(path.join(c.OUT, NAME + '.mp4')); await click(c, '#btnLoad', 0.3); await c.waitFor(() => hasVideo() && video.readyState >= 2, 60000); await c.seek(2); await hold(c, 1); }),
  L('Then open Match. In Sync, pick a tag, find its moment in the video, and click Align: every tag moves by the same amount.', async c => { await click(c, '#btnMatch', 0.3); await into(c, '#syncAlign'); await zoomDlg(c, { pad: 4 }); await hlU(c, ['#syncEv', '#syncAlign'], 2.6, 'Align'); await click(c, '#syncAlign', 0.8); }),
  L('Or shift them all by a number of seconds. Now the tags fit the video.', async c => { await hlU(c, ['#syncSec', '#syncShift'], 2.6, 'Shift'); await click(c, '#dlgFoot .primary', 0.3); await zoomFull(c, 8); })
] },

// ======================================================================================== live capture: getting ready
{ title: 'Live capture: getting ready', sub: 'Record a camera, a capture card or a stream while you tag', dpr: 1, before: async c => {
  await reset(c, { t: null });
  await c.ev(() => { if (typeof capUnloadVideo === 'function' && hasVideo()) capUnloadVideo(); events = []; open = {}; TR.tracks = []; TR.anns = []; live.on = false; live.running = false; project = EMPTY_PROJECT(); renderAll(); updateLiveClockUI(); if (typeof showDashboard === 'function') showDashboard(); });
  fs.mkdirSync(path.join(c.OUT, 'live'), { recursive: true });
}, lines: [
  L('Live capture records the match while you tag it: from a USB camera, a capture card, or a stream playing on this PC.', null, { card: true }),
  L('On the start screen, click Live match. In the main window, the Live button does the same.', async c => { await click(c, '#dLive', 0.6); }),
  L('Choose Record and tag.', async c => {
    await click(c, '[data-lm="rec"]', 0.05); await c.waitFor(() => !!$('#pfDir'), 8000);
    // the project goes into the film's folder; the form shows a Windows folder, like the rest of the guide
    await c.open(path.join(c.OUT, 'live')); await c.ev(() => $('#pfDirBtn').click()); await c.wait(300); await c.ev(() => { const e = $('#pfDir'); if (e) e.value = 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST Projects'; }); await hold(c, 0.6); }),
  L('Every live match is a project, so the project form comes first: the name, the teams and the folder. The video source is already live capture.', async c => {
    await typeIn(c, '#pfName', NAME + ' live'); await typeIn(c, '#pfHome', TEAMS.home.name); await typeIn(c, '#pfAway', TEAMS.away.name);
    await click(c, '#dlgFoot .primary', 0.3);
    await c.waitFor(() => Dlg.isOpen() && /record while you tag/.test($('#dlgTitle').textContent), 15000); await c.waitFor(() => $('#lcCamSel').value && $('#lcPrev').videoWidth > 0, 15000); await fake(c, CAM, CAMNAME);
  }),
  L('Then the source. Camera or capture card: a capture card, such as a Cam Link, shows up here like a camera. The preview shows its picture.', async c => { await hl(c, '#lcCamSel', 2, 'Camera'); await hl(c, '#lcPrev', 2.4, 'Preview'); }),
  L('Sound: a capture card brings its own sound input, and it is chosen for you. Or choose no sound, or a microphone.', async c => { await hl(c, '#lcMicSel', 3.4, 'Sound'); }),
  L('Window or screen records a stream playing on this PC: a browser or a player app. Choose its window, or a whole screen, and the PC sound.', async c => {
    await click(c, '[data-lcsrc="screen"]', 0.3); await c.waitFor(() => document.querySelectorAll('#lcGrid [data-lcid]').length > 0, 20000);
    await c.ev(() => { const s = $('#lcScrAud'); if (s && !s.querySelector('[value="pc"]')) s.insertAdjacentHTML('beforeend', '<option value="pc">PC sound – what you hear from the stream</option>'); if (s) s.value = 'pc'; });
    await click(c, '#lcGrid [data-lcid]', 0.3); await hl(c, '#lcScrAud', 2.4, 'PC sound');
  }),
  L('Keep that window open while recording. It may be behind other windows, but not minimised.', async c => { await hold(c, 1.5); await click(c, '[data-lcsrc="camera"]', 0.6); await c.waitFor(() => $('#lcPrev').videoWidth > 0, 15000); await fake(c, CAM, CAMNAME); }),
  L('Quality: 720p is about 1.4 GB an hour, and 1080p about 2.7. The free space on the disk is shown in hours.', async c => { await hl(c, '#lcQual', 3.6, 'Quality · space'); }),
  L('720p is enough for analysis and keeps the files small. 1080p needs more disk space and a faster computer.'),
  L('The help line below repeats the keys for the match. Click Start recording.', async c => { await hl(c, '.lchelp', 2.4, 'The keys'); await click(c, '#dlgFoot .primary', 0.2); await c.waitFor(() => CAP.on && CAP.started, 20000); await fake(c, CAM, CAMNAME); }),
  L('Tip: put the code window on the second monitor, and keep the video and the timeline on the first.'),
] },

// ======================================================================================== live capture: during the match
{ title: 'Live capture: during the match', sub: 'Tag, instant replays, rewind, half-time', dpr: 1, before: async c => { if (!(await c.ev(() => typeof CAP !== 'undefined' && CAP.on))) c.log('  ! not recording'); await c.realtime(true); }, after: async c => { await c.realtime(false); }, lines: [
  L('Recording. At the top left: REC with the recording time, Pause, Stop and finish, the sound, and how much is recorded.', async c => { await c.realtime(true); await fake(c, CAM, CAMNAME); await hl(c, '#capBar', 4, 'Recording'); }, { card: true }),
  L('Tag as always: the code window, the keys, typed commands, and the voice. Every tag gets the recording time.', async c => { await c.realtime(true); for (const k of ['p', 's']) { await hold(c, 1); await c.key(k.toUpperCase(), k, { after: 6 }); } }),
  L('The capture bar warns when no picture arrives, and when the disk is getting full.'),
  L('Instant replay: click a tag in Events, or its bar on the timeline. It plays from its start to its end, and the live picture stays small in the corner.', async c => { await c.realtime(true); await hold(c, 2); await tab(c, 'events'); await click(c, '#evTable tbody tr:last-child [data-seek]', 0.3); await hold(c, 3); }),
  L('The recording never stops for a replay, and new tags still go at the live time. When the replay ends, it goes back to live by itself.', async c => { await c.realtime(true); await hl(c, '#capRpBar', 3, 'Replay'); await c.waitFor(() => !RP.on, 15000); await hold(c, 1); }),
  L('Rewind like a recorder: the left arrow goes back five seconds, and again five more.', async c => { await c.realtime(true); await c.ev(() => document.activeElement && document.activeElement.blur()); await c.key('←', 'ArrowLeft', { after: 20 }); await c.key('←', 'ArrowLeft', { after: 16 }); }),
  L('Space pauses the picture, and plays on, behind live. The right arrow goes forward.', async c => { await c.realtime(true); await c.key('Space', ' ', { after: 20 }); await c.key('Space', ' ', { after: 16 }); }),
  L('Escape, or the LIVE button, goes straight back to the live picture.', async c => { await c.realtime(true); await c.key('Esc', 'Escape', { after: 16 }); }),
  L('A click on the timeline plays from that moment.', async c => { await c.realtime(true); const b = await c.box('#timeline'); if (b) await c.clickAt(b[0] + b[2] * 0.3, b[1] + 8); await hold(c, 2.6); await c.key('Esc', 'Escape', { after: 6 }); }),
  L('At half-time, press Pause. Nothing is recorded, and the clock waits.', async c => { await c.realtime(true); await click(c, '#capPause', 3); }),
  L('Pause is only for the recording. During a replay, Space and the voice command pause only the replay, never the recording.'),
  L('Press Resume recording when the second half starts. The video has no gap.', async c => { await c.realtime(true); await click(c, '#capResume', 2.4); })
] },

// ======================================================================================== live capture: the end
{ title: 'Live capture: the end', sub: 'The recording becomes the match video, with every tag in place', dpr: 1, before: async c => { await c.realtime(true); }, after: async c => { await c.realtime(false); }, lines: [
  L('At the final whistle, press Stop and finish, and confirm.', async c => { await c.realtime(true); await click(c, '#capStopB', 0.6); await c.waitFor(() => Dlg.isOpen(), 5000); await hold(c, 2); await click(c, '#dlgFoot .primary', 0.2); }, { card: true }),
  L('In a few seconds the recording is turned into the match video, without losing any quality.', async c => { await c.realtime(true); await c.waitFor(() => hasVideo() && !CAP.finishing && video.readyState >= 2, 120000); await hold(c, 1); }),
  L('It is now the project\'s video, and every tag is already in place. No sync is needed.', async c => { await c.realtime(false); await tab(c, 'events'); await click(c, '#evTable tbody tr:last-child [data-seek]', 1.4); }),
  L('From here, everything in this guide works on it: clips, playlists, stats, tracking and graphics.'),
  L('If the app is closed while recording, it asks first. The video recorded so far is kept, and the next time you are asked to finish it.'),
  L('A recording is written to the disk every second, so even a power cut loses only a moment of the match.'),
  L('While a match is recorded, another video or project cannot be opened, so nothing is lost by mistake.')
] },

// ======================================================================================== saving, backups and help
{ title: 'Saving, backups and help', sub: 'Your work is safe, and help is near', before: async c => { await reset(c, { t: null }); }, lines: [
  L('Your project saves itself every minute. Control S saves it at once.', async c => { await c.key('Ctrl + S', 'Control+s', { after: 8 }); }, { card: true }),
  L('Save project as copies it to another folder. Backups lists the copies made every ten minutes, and brings one back.', async c => { await menu(c, 'File', null, { show: 0.5 }); await hlU(c, ['#btnSaveAs', '#btnBackups'], 3.6, 'Save as · backups'); await closeMenus(c); }),
  L('After a crash or a power cut, the next start offers to restore your work. At most a few seconds are lost.'),
  L('The Help tab has the user guide and the documentation as PDF files, and a short help for every part of the app.', async c => { await tab(c, 'help'); await zoomRight(c); await hlU(c, ['#hlpGuide', '#hlpDocs'], 3.4, 'Guide · documentation'); }),
  L('It also lists all the keys, your players and codes with their words, and tips for the voice.'),
  L('If something goes wrong: open the log folder, or copy a diagnostic report to send.', async c => { await into(c, '#hlpLogs'); await hlU(c, ['#hlpLogs', '#hlpDiag'], 3.4, 'Log · report'); }),
  L('Check for a new version looks for updates, and the app tells you when one is ready.', async c => { await hl(c, '#hlpUpd', 2.8, 'Updates'); await zoomFull(c, 8); }),
  L('The most useful keys: Space plays, the arrows jump, comma and full stop step a frame, F8 is tracking mode, and F9 the voice.', null, { card: ['KEYBOARD', 'The keys to remember', 'Space play · ← → 5 s (Shift 1 s) · , . one frame · [ ] clip in / out · F8 tracking · F9 voice · / type · Ctrl+Z / Ctrl+Y · Ctrl+S · Ctrl+E edit the code window'] })
] },

// ======================================================================================== the end
{ title: 'The end', tag: 'TACTIQ ANALYST', sub: '', before: async c => { await reset(c, { t: null }); }, lines: [
  L('That is the whole of TACTIQ ANALYST. Start with a short clip: tag a few passes and shots, make a playlist, and try a graphic. Enjoy your analysis!', null, { card: ['THANK YOU', 'TACTIQ ANALYST', 'The complete guide · version 4.4'], gap: 2.5 })
] }
];
