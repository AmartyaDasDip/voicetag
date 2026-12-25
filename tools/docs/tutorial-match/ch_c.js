// Chapters: settings, calibrating the pitch, AI tracking, checking and correcting tracks, tracking by hand, the ball,
// TV footage, the 2D pitch, the 3D view, positions, season.
'use strict';
const path = require('path'), fs = require('fs');
const { M, NAME, zoomRight, L, F, ensureProject, teams, ensureTracking, ensureTagged, calibrateQuick, reset, ensureTags, tab, hl, hlU, click, hold, into, typeIn, closeDlg, cmd, zoomTo, zoomFull, zoomDlg, players, near, clickTrack, trackXY } = require('./common.js');
const { playFilm } = require('./ch_a.js');
const first = f => `#setBody tbody tr:first-child [data-f="${f}"]`;
const setTab = async (c, k, sec = 0.6) => { await click(c, `#setTabs [data-st="${k}"]`, sec); };
const settingsOpen = async c => { await click(c, '#btnSettings', 0.4); await zoomTo(c, '#settings .box', { pad: 6 }); };
const settingsClose = async c => { await click(c, '#setCancel', 0.3); await zoomFull(c, 8); };
// the video plays with the tracking marks (frame by frame)
const playTracked = (c, sec, o = {}) => c.play(sec, Object.assign({ track: true, ann: false }, o));
const trackTabTop = c => c.ev(() => { const p = $('#tab-track'); if (p) p.scrollTop = 0; const r = $('#right'); if (r) r.scrollTop = 0; });

// four example matches for the season chapter (said to be made up for the guide): made-up tags in project files of
// their own, added to the season list like saved projects (same squad and codes as the guide's project)
async function seasonMatches(c) {
  const base = await c.ev(() => { const p = projectObject(); p.tracking = null; p.clips = []; return JSON.parse(JSON.stringify(p)); });
  const dir = path.join(c.OUT, 'season'); fs.mkdirSync(dir, { recursive: true });
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const players = base.config.players.filter(p => p.team === 'Home'), codes = Object.fromEntries(base.config.codes.map(k => [k.id, k]));
  const outs = Object.fromEntries(base.config.outcomes.map(o => [o.id, o]));
  const mix = [['pass', 30], ['lbpass', 6], ['cross', 5], ['shot', 5], ['dribble', 5], ['keypass', 3], ['tackle', 6], ['intercept', 3], ['recovery', 5]];
  const games = [['2026-11-01', 'Example A', 'Example'], ['2026-11-08', 'Example B', 'Example'], ['2026-11-22', 'Example C', 'Example'], ['2026-11-29', 'Example D', 'Example']];
  const made = games.map(([date, opp, comp], gi) => {
    const p = JSON.parse(JSON.stringify(base));
    p.match.info = Object.assign({}, p.match.info, { date, opponent: opp, competition: comp, venue: gi % 2 ? 'Away' : 'Home' });
    p.match.kickoffs = { 1: 0, 2: 2700 }; p.match.ends = { 1: 2700, 2: 5400 }; p.match.subs = [];
    p.video = { path: '', name: '', size: 0, meta: null };
    p.project = { info: Object.assign({}, p.project.info, { name: 'Chelsea v ' + opp, away: opp, date }) };
    const ev = []; let id = 1;
    mix.forEach(([cid, n]) => {
      const k = codes[cid]; if (!k) return;
      const m = Math.round(n * (0.7 + rnd() * 0.7));
      for (let i = 0; i < m; i++) {
        const pool = /shot|cross|dribble|keypass/.test(cid) ? players.filter(x => !/keeper/i.test(x.pos || '')) : players;
        const pl = pool[Math.floor(rnd() * pool.length)], t = Math.round(30 + rnd() * 5300);
        let o = '';
        if (k.outcomes && k.outcomes.length) o = cid === 'shot' ? k.outcomes[Math.floor(rnd() * k.outcomes.length)] : k.outcomes[rnd() < 0.62 + gi * 0.06 ? 0 : 1];
        const oc = outs[o];
        ev.push({ id: id++, codeId: cid, code: k.name, type: 'instant', t, start: Math.max(0, t - (k.lead || 5)), end: t + (k.lag || 5), period: t < 2700 ? '1' : '2',
          playerId: pl.id, team: 'Home', num: pl.num, name: pl.name, pos: pl.pos, outcomeId: o, outcome: oc ? oc.name : '', success: oc ? (oc.type === 'pos' ? 1 : oc.type === 'neg' ? 0 : null) : null,
          labels: {}, note: '', source: 'button', heard: '', x: Math.round(10 + rnd() * 80), y: Math.round(8 + rnd() * 84) });
      }
    });
    p.events = ev.sort((x, y) => x.t - y.t); p.nextId = id; p.savedAt = new Date(date + 'T21:00:00Z').toISOString();
    const file = path.join(dir, `Chelsea v ${opp}.tactiq`), text = JSON.stringify(p);
    fs.writeFileSync(file, text);
    return [file, text];
  });
  await c.ev(list => { list.forEach(([f, t]) => addToLibrary(f, JSON.parse(t), t)); Season.loaded = false; }, made);
}

module.exports = [
// ======================================================================================== settings
{ title: 'Settings', sub: 'Codes, players, outcomes, labels, voice, KPIs, templates and general', before: async c => { await ensureProject(c); await teams(c); await reset(c); }, after: async c => { await c.ev(() => { if (!$('#settings').classList.contains('hidden')) $('#setCancel').click(); }); }, lines: [
  L('Everything the app tags with can be changed in the Settings.', async c => { await settingsOpen(c); }, { card: true }),
  L('Codes are your buttons. Each one has a name, a group, and is an event or a phase.', async c => { await setTab(c, 'codes'); await hlU(c, [first('name'), first('type')], 3.6, 'Name · group · event or phase'); }),
  L('Its key, the words to say for the voice, and the outcomes it can have.', async c => { await hlU(c, [first('hotkey'), first('say')], 2.8, 'Key · words'); await hl(c, first('outcome'), 1.6, 'Outcomes'); }),
  L('Lead and lag: how many seconds the clip starts before the moment and ends after it.', async c => { await hlU(c, [first('lead'), first('lag')], 3.2, 'Lead · lag'); }),
  L('End location asks for where a pass or a cross ended, and the colour is used for its buttons and its bars.', async c => { await hlU(c, [first('endLoc'), first('color')], 3.4, 'End location · colour'); }),
  L('At the bottom you add new event or phase codes.', async c => { await c.ev(() => { const b = [...document.querySelectorAll('#setBody button')].find(x => /Add event code/.test(x.textContent)); b && b.scrollIntoView({ block: 'center' }); }); await hold(c, 2.6); await c.ev(() => { const s = $('#setBody'); if (s) s.scrollTop = 0; }); }),
  L('Players: the team, the number, the name and the position, and the words to say for each.', async c => { await setTab(c, 'players', 2.6); }),
  L('Add player, and add opposition player, make new rows. The opposition players can be tagged and named too.'),
  L('Outcomes: successful and unsuccessful, won and lost, on target and off target, and so on, each positive, negative or neutral, with its key.', async c => { await setTab(c, 'outcomes'); await hl(c, '#setBody table', 4, 'Outcomes'); }),
  L('Labels are your own groups, like the zone or the side of the pitch, each with its labels, words and keys.', async c => { await setTab(c, 'labels'); await hl(c, '#setBody', 4, 'Label groups'); }),
  L('With auto-fill, the zone and the side are taken from where you clicked on the pitch, so you do not tag them yourself.'),
  L('Voice commands: the test box, your own phrases, and the words for same player.', async c => { await setTab(c, 'voice', 3); }),
  L('KPIs are your targets, for example a pass completion of seventy-five percent. They appear in Stats and in the report.', async c => { await setTab(c, 'kpis'); await hl(c, '#setBody table', 3.6, 'KPIs'); }),
  L('Templates load a ready set of codes for a type of analysis, save your own set, or bring one in from a file, with or without the players.', async c => { await setTab(c, 'templates'); await hlU(c, ['[data-tload="b0"]', '#tplImport'], 4, 'Templates'); }),
  L('General: the voice offset, push-to-talk, the strictness, a beep, asking for the location, and the zone filled in from it.', async c => { await setTab(c, 'general'); await hlU(c, ['[data-g="offset"]', '[data-g="autoZone"]'], 4.6, 'Voice and tagging'); }),
  L('Voice reaction offset and button offset move the tags a little earlier, for your reaction time.', async c => { await hlU(c, ['[data-g="offset"]', '[data-g="hotkeyOffset"]'], 3, 'Offsets'); }),
  L('The update check, how long drawings and title cards stay, the rows of the XML export, and the team names.', async c => { await hlU(c, ['[data-g="updateCheck"]', '[data-g="awayName"]'], 4.4, 'More'); }),
  L('Save keeps your changes, Cancel leaves them, and Reset goes back to the start.', async c => { await hlU(c, ['#setReset', '#setSave'], 2.6, 'Reset · cancel · save'); await settingsClose(c); })
] },

// ======================================================================================== calibration
{ title: 'Calibrating the pitch', sub: 'Tell the app where the pitch lines are', before: async c => { await ensureProject(c); await reset(c, { t: M.cal }); await c.ev(() => { TR.cals = []; TR.tracks = []; TR.camera = []; dataChanged && dataChanged(); renderAll(); }); await tab(c, 'track'); await trackTabTop(c); }, lines: [
  L('Tracking means knowing where every player is. It powers the 2D and 3D views, distances, speeds, and the graphics that follow players.', null, { card: true }),
  L('Step one is the pitch calibration. It tells the app where the pitch lines are in the picture, so every point on the grass becomes a place in metres.'),
  L('Pause on a wide picture, open the Track tab, and click Calibrate at this frame.', async c => { await into(c, '#tkCal'); await click(c, '#tkCal', 0.6); await zoomDlg(c, { pad: 4 }); }),
  L('On the right is the pitch. Click a point you can see in the picture, for example where the halfway line meets the far touchline.', async c => {
    const H = JSON.parse(fs.readFileSync(c.CAL, 'utf8')).H;
    c.state.calImg = (X, Y) => c.ev(([X, Y, H]) => { const r = applyH(inv3(H), X, Y), cv = $('#calCv').getBoundingClientRect(); return [cv.left + r[0] * cv.width, cv.top + r[1] * cv.height]; }, [X, Y, H]);
    await click(c, '#calPitch [data-lm="lm32"]', 0.3);
  }),
  L('Then click the same point on the video.', async c => { const p = await c.state.calImg(52.5, 0); await c.clickAt(p[0], p[1]); await hold(c, 0.6); }),
  L('Do the same for four to six points: the near end of the halfway line, the centre circle, a corner of the penalty box and the corner flag.', async c => {
    for (const [lm, X, Y] of [['lm33', 52.5, 68], ['lm35', 52.5, 24.85], ['lm36', 52.5, 43.15], ['lm20', 88.5, 13.84], ['lm16', 105, 0]]) { await click(c, `#calPitch [data-lm="${lm}"]`, 0.1); const p = await c.state.calImg(X, Y); await c.clickAt(p[0], p[1]); await hold(c, 0.2); }
  }),
  L('The pitch lines are drawn over the video. When they fit the real lines, the calibration is right. Clear points starts again.', async c => { await hl(c, '#calCv', 3, 'The lines fit', { dim: false }); }),
  L('Blend makes two calibrations of one shot merge smoothly, when the camera moves between them.', async c => { await hl(c, 'label:has(#calBlend)', 2.6, 'Blend'); }),
  L('Click Save calibration.', async c => { await click(c, '#dlgFoot .primary', 0.4); await zoomFull(c, 8); await closeDlg(c); }),
  L('The calibration follows the camera when it pans and zooms. Add another one every few seconds of a long pan, and one for every new camera shot.', async c => { await hl(c, 'label:has(#tkFollow)', 3, 'Follows the camera'); }),
  L('When you calibrate a new moment, the points are already placed for you from the camera movement. Drag the ones that are off, and save.'),
  L('The Track tab shows the calibration at the current moment, with its estimated error in metres.'),
  L('No calibration from here is for close-ups and replays, where the pitch lines cannot be seen.', async c => { await hl(c, '#tkNoCal', 3, 'No calibration from here'); })
] },

// ======================================================================================== AI tracking
{ title: 'AI tracking', sub: 'The AI finds the players, the ball and the referee', before: async c => { await ensureProject(c); await reset(c, { t: M.ai }); await calibrateQuick(c); await c.ev(() => { TR.tracks = []; TR.camera = []; renderAll(); }); await tab(c, 'track'); await trackTabTop(c); },
  after: async c => { await ensureTracking(c, { force: true }); }, lines: [
  L('Now let the AI find the players. Click Auto-detect players.', async c => { await into(c, '#aiRun'); await click(c, '#aiRun', 0.5); await zoomDlg(c, { pad: 4 }); }, { card: true }),
  L('Choose what to analyse: from here for some seconds, the clip from In to Out, or the whole video. It runs in the background, so you can keep tagging.', async c => { await typeIn(c, '#aiSecs', '4'); await hold(c, 1); }),
  L('Or only chosen players: the AI then follows just the players you pick, which is much quicker.'),
  L('Fast is the smaller model, for 8 GB computers. Accurate finds far-away players better, on 16 GB.', async c => { await hl(c, '#aiQ', 3.4, 'Model'); }),
  L('Every second frame is a good balance between speed and smooth tracks.', async c => { await hl(c, '#aiStride', 2.8, 'Frames'); }),
  L('The ball: zoom in for a second look finds it best; one look is faster; or players only.', async c => { await hl(c, '#aiBallMode', 3.4, 'Ball'); }),
  L('Look closer at far-away players also shows the far half of the pitch to the AI, about three times slower.', async c => { await hl(c, 'label:has(#aiCloser)', 3, 'Far-away players'); }),
  L('Use the processor only is for PCs where the graphics chip causes trouble.', async c => { await hl(c, 'label:has(#aiCpu)', 2.6, 'Processor only'); }),
  L('Click Start.', async c => { await click(c, '#dlgFoot .primary', 0.4); await zoomFull(c, 8); await hold(c, 1.5);
    c.state.aiDone = await c.waitFor(() => Dlg.isOpen() && /AI result/i.test($('#dlgTitle').textContent), 900000); }),
  L('When it is done, it says what it found, and asks which kit is which team. Check the colours.', async c => { if (!c.state.aiDone) return; await zoomDlg(c, { pad: 4 }); await hold(c, 2.6); }),
  L('The options: leave out very short tracks, import the ball, and keep the assistant referees and the people off the pitch as hidden tracks. Click Import tracks.', async c => { if (!c.state.aiDone) return; await hold(c, 3); await click(c, '#dlgFoot .primary', 0.4); await zoomFull(c, 8); }),
  L('Every player now has a marker, and the list shows all the tracks.', async c => { await c.seek(M.ai + 0.1); await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await playTracked(c, 1.4); }),
  L('Who is who is sorted out for you: both teams, the goalkeepers, and the referee, while coaches, substitutes and ball boys are left out.'),
  L('The goalkeepers are the third kit that stays in a penalty area, and the referee gets a black marker, never a player\'s.'),
  L('It works best on the wide main camera. Close-ups and replays are left to you, or marked as shots without a calibration.'),
  L('Here we analysed four seconds. For the rest of this guide, the whole clip is tracked: all seven and a half minutes, with the pitch calibrated for every second.', async c => { await ensureTracking(c, { force: true }); await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await c.seek(M.T0); await hold(c, 1); })
] },

// ======================================================================================== checking and correcting
{ title: 'Checking and correcting tracks', sub: 'Name the players, repair what the AI got wrong', before: async c => { await ensureTracking(c); await teams(c); await reset(c, { t: M.T0 }); await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await tab(c, 'track'); await trackTabTop(c); }, lines: [
  L('The tracks are listed in the Track tab, and a row per track shows where it was found.', async c => { await zoomRight(c); await hold(c, 1.5); }, { card: true }),
  L('Green is the AI, orange is where it was unsure, blue is by hand, and grey is estimated in between.', async c => { await hl(c, '#tab-track', 3.6, '', { dim: false }); }),
  L('Click a player to select him. Here the Chelsea goalkeeper. Type, or say: this is one. The track now belongs to Martínez.', async c => {
    await zoomFull(c, 8); const id = await c.ev(t => { const k = TR.tracks.filter(tk => tk.team === 'Home' && /^GK$/i.test(tk.label || '') && annPos(tk, t)); return k.length ? k[0].id : null; }, M.T0); if (!id) { c.log('  no keeper'); return; }
    await c.ev(id => { TR.sel = id; renderTrackTab(); paintTracking(true); }, id); await hold(c, 0.8); await cmd(c, 'this is one'); c.state.nine = id;
  }, { say: 'Click a player to select him. Here the Chelsea goalkeeper. Type, or say: this is one. The track now belongs to Martinez.' }),
  L('Next unsure point jumps to where the AI was not sure. Check the picture, and click the right spot if it is wrong.', async c => { await into(c, '#aiLow'); await zoomRight(c, '#aiLow'); await hl(c, '#aiLow', 3.2, 'Next unsure point'); }),
  L('Split cuts a track where it jumped to another player. Join puts two pieces of one player together. Swap from here, when two players crossed.', async c => { await c.ev(id => { TR.sel = id; renderTrackTab(); }, c.state.nine); await hold(c, 0.4); await hl(c, '#tab-track', 3.8, '', { dim: false }); }),
  L('Next gap jumps to the next moment where the selected track has no position.', async c => { await into(c, '#edGap'); await hl(c, '#edGap', 2.6, 'Next gap'); }),
  L('After you corrected a point, AI position here puts that one point back, and Restore AI track takes back all your corrections of the track.'),
  L('Next track end walks through the tracks that stop, and suggests how they continue. Auto-link joins the clear cases at once.', async c => { await into(c, '#edEnd'); await hlU(c, ['#edEnd', '#edLink'], 4, 'Track ends · auto-link'); }),
  L('Continues as: when a track stops, the likely continuation is suggested, and one click joins them.'),
  L('Who is who sorts the AI tracks again, and Find goalkeepers looks for the two keepers.', async c => { await hlU(c, ['#edRoles', '#edGK'], 3.6, 'Who is who · goalkeepers'); }),
  L('Nothing the AI found is lost. Corrections lists every change, the AI originals can be shown, and every change can be undone.', async c => { await hlU(c, ['#edLog', 'label:has(#edOrig)'], 4, 'Corrections · AI originals'); await zoomFull(c, 8); }),
  L('Click a row of the track timeline to select that track and jump to that moment. The tick track timeline shows or hides it.', async c => {
    await into(c, '#trkTimeline'); await zoomRight(c, '#trkTimeline'); const r = await c.box('#trkTimeline'); if (!r) { c.log('  no timeline'); return; }
    await c.move(r[0] + r[2] * 0.62, r[1] + 4 * 9 + 6); await c.clickAt(r[0] + r[2] * 0.62, r[1] + 4 * 9 + 6); await hold(c, 1.2); await hl(c, 'label:has(#edTl)', 2.2, 'Track timeline'); }),
  L('The tick boxes choose what the video shows: the referee, the officials and others, the lines, and all tracks or only the selected one.', async c => { await into(c, '#tkRef'); await zoomRight(c, '#tkRef'); await hlU(c, ['label:has(#tkLines)', 'label:has(#tkOthers)'], 4, 'What to show'); }),
  L('Tracks on video keeps the boxes and names on the video while it plays, even when tracking mode is off.', async c => { await hl(c, 'label:has(#tkOv)', 2.6, 'Tracks on video'); }),
  L('Remove AI tracks deletes all that the AI made, and keeps the tracks you made yourself.', async c => { await into(c, '#aiClear'); await zoomRight(c, '#aiClear'); await hl(c, '#aiClear', 2.6, 'Remove AI tracks'); }),
  L('Re-import last run brings the last analysis in again, for example with other team choices, without running the AI again.', async c => { await hl(c, '#aiAgain', 3, 'Re-import last run'); }),
  L('At the bottom, Tracking CSV and Tracking JSON save the positions for Excel and other programs, in metres on the pitch.', async c => { await into(c, '#tkCsv'); await zoomRight(c, '#tkCsv'); await hlU(c, ['#tkCsv', '#tkJson'], 2.6, 'Export the tracking'); }),
  L('For CSV, choose the rows: only the keyframes you clicked, or five, ten or twenty-five rows a second, filled in between.', async c => { await click(c, '#tkCsv', 0.6); if (await c.waitFor(() => Dlg.isOpen(), 3000)) { await zoomDlg(c); await hl(c, '#tkHz', 3, 'Rows'); await closeDlg(c); } await zoomFull(c, 8); })
] },

// ======================================================================================== tracking by hand
{ title: 'Tracking by hand', sub: 'Click the feet, or let the AI follow one player', before: async c => { await ensureTracking(c); await reset(c, { t: M.T0 + 1 }); await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await tab(c, 'track'); await trackTabTop(c); }, after: async c => { await c.ev(() => { if (TR.mode) $('#tkToggle').click(); }); }, lines: [
  L('You can also track by hand, or fix one player. Add tracks first: players from the squad, unknown players of either team, the ball, or a referee.', async c => { await into(c, '#tkAddSquad'); await zoomRight(c, '#tkAddSquad'); await hlU(c, ['#tkAddSquad', '#tkAddRef'], 4, 'Add tracks'); }, { card: true }),
  L('Press F8 for tracking mode. The video then waits for your clicks.', async c => { await zoomFull(c, 8); await c.key('F8', 'F8', { after: 8 }); }),
  L('Select a player with Tab, and click his feet. Every click is a keyframe, and the video steps on by itself.', async c => {
    const id = c.state.nine || (await near(c, [95, 34], 'Home')); await c.ev(id => { TR.sel = id; renderTrackTab(); paintTracking(true); }, id);
    for (let i = 0; i < 3; i++) { const p = await trackXY(c, id); if (!p) break; await c.clickAt(p[0], p[1] + 8); await c.wait(500); await hold(c, 0.3); }
  }),
  L('The step sets how far it goes after a click: one frame up to two seconds.', async c => { await into(c, '#tkStep'); await zoomRight(c, '#tkStep'); await hl(c, '#tkStep', 3, 'Step'); }),
  L('Between keyframes the position is filled in, but only for short gaps. A right-click or Delete removes a keyframe, and a marker can be dragged.', async c => { await hlU(c, ['label:has(#tkInterp)', '#tkGap'], 3.6, 'Fill short gaps'); }),
  L('Occluded here, out of frame here and unknown here mark the moments when he cannot be seen, so no wrong position is guessed.', async c => { await into(c, '[data-vis="occ"]'); await zoomRight(c, '[data-vis="occ"]'); await hlU(c, ['[data-vis="occ"]', '[data-vis="unk"]'], 3.4, 'Cannot be seen'); }),
  L('Same as last copies his last position to this picture, for a player standing still. Delete point removes the point here.', async c => { await hlU(c, ['#tkHold', '#tkDelPt'], 3.2, 'Same as last · delete point'); }),
  L('The arrows go to the previous or the next keyframe, and minus step and plus step move one step back or on.', async c => { await hlU(c, ['#tkPrevK', '#tkFwd'], 3.2, 'Keyframes · step'); }),
  L('Boxes on the players: with the video paused, the AI puts a box on everyone, so one click puts the player exactly on his feet.', async c => { await hl(c, 'label:has(#tkBoxes)', 3.4, 'Boxes'); await zoomFull(c, 8); }),
  L('And with click to follow, one click on a player is enough: the AI follows him while you watch.', async c => { await c.key('F8', 'F8', { after: 4 }); await zoomRight(c); await hl(c, 'label:has(#tkFollowAi)', 3, 'Click = follow'); await zoomFull(c, 8); }),
  L('It stops when he is lost, when two players of the same kit overlap, or at a camera cut. Check, and click him again to go on.')
] },

// ======================================================================================== the ball
{ title: 'The ball', sub: 'The ball timeline, gaps and possession', before: async c => { await ensureTracking(c); await reset(c, { t: M.T0 }); await c.ev(() => { TR.settings.overlay = true; paintTracking(true); }); await tab(c, 'track'); await trackTabTop(c); }, lines: [
  L('The AI also looks for the ball. Its timeline shows where it was found in green, estimated in orange, and missing in dark red.', async c => { await into(c, '#ballGap'); await zoomRight(c, '#ballGap'); await hl(c, '#tab-track', 3, '', { dim: false }); }, { card: true }),
  L('The strip below it is the possession estimate. Click it to jump there.'),
  L('Next ball gap jumps to the next part where the ball is missing.', async c => { await hl(c, '#ballGap', 2.6, 'Next ball gap'); }),
  L('Where the ball is missing between two sightings up to a second apart, its position is estimated, and shown in orange.'),
  L('Fix ball by clicking selects the ball and slows the video to half speed. Click the ball while it plays, and every click adds a point.', async c => { await hl(c, '#ballFix', 3.6, 'Fix ball by clicking'); }),
  L('Ball equals tag location gives every new tag the ball\'s place on the pitch, so you do not have to click it.', async c => { await hl(c, 'label:has(#ballLoc)', 3.4, 'Ball = tag location'); await zoomFull(c, 8); }),
  L('The ball also gives the possession in Stats, the ball heatmap in Maps, and its glowing trail in the graphics.')
] },

// ======================================================================================== TV footage
{ title: 'TV footage', sub: 'Camera shots, replays and close-ups', before: async c => { await ensureTracking(c); await reset(c, { t: M.T0 }); await tab(c, 'track'); await trackTabTop(c); }, lines: [
  L('A TV broadcast cuts between cameras: wide shots, close-ups, replays and the crowd. Scan camera shots finds every cut.', async c => { await into(c, '#shScan'); await zoomRight(c, '#shScan'); await hl(c, '#shScan', 2.4, 'Scan camera shots'); }, { card: true }),
  L('Choose the whole video or the clip, and how often to look. It sorts the shots into wide, medium, close-up and other, at one to three minutes for ten minutes of video.', async c => {
    await click(c, '#shScan', 0.4); await zoomDlg(c, { pad: 4 }); await hold(c, 2.6); await click(c, '#dlgFoot .primary', 0.3); await zoomRight(c);
    await c.ev(() => { window.__sh0 = (TR.shots || []).length; }); await c.waitFor(() => (TR.shots || []).length > 0 && !Dlg.isOpen() && !(typeof SHOTS !== 'undefined' && SHOTS.running), 1200000); await c.wait(800); await closeDlg(c); await hold(c, 1.6); }),
  L('This clip is one long shot from the main camera, without a single cut, so the scan finds one wide shot.', async c => { await c.ev(() => { const b = $('#shotBox'); if (b && b.scrollIntoViewIfNeeded) b.scrollIntoViewIfNeeded(); }); await hl(c, '#shotBox', 3.4, 'Camera shots'); }),
  L('Wide and medium shots can be tracked. Mark replays in the list yourself: a slow-motion replay from the main camera looks like a wide shot.'),
  L('Calibrate next shot jumps to the next wide shot without a calibration, and opens the calibration there.'),
  L('In Auto-detect, tick only wide and medium shots, and the AI skips the rest.'),
  L('Tracks always end at a cut. After a cut, the app suggests who a new track may be, from where he stands, and you decide.', async c => { await zoomFull(c, 8); }),
  L('The 2D view and the report say how much of the pitch was in the picture, and warn when players were at the edge.'),
] },

// ======================================================================================== the 2D pitch
{ title: 'The 2D pitch', sub: 'The game from above', before: async c => { await ensureTracking(c); await reset(c, { t: M.T0 }); }, after: async c => { await c.ev(() => { const s = $('#p2size'); s.value = 'm'; s.dispatchEvent(new Event('change')); const w = $('#p2show'); w.value = 'all'; w.dispatchEvent(new Event('change')); $('#pitch2d').classList.add('hidden'); }); }, lines: [
  L('Click 2D, to see the tracked players from above.', async c => { await click(c, '#btn2D', 0.8); await c.select('#p2size', 'l'); await hold(c, 0.4); await zoomTo(c, '#pitch2d', { pad: 24 }); }, { card: true }),
  L('The players are tokens in their team\'s colour, with their numbers. Play the video, and they move.', async c => { await c.play(3, { p2: true, ann: false }); }),
  L('The trails show where each player has just been: two, six, ten or twenty seconds.', async c => { await c.check('#p2trails', true); await c.select('#p2trail', '6'); await c.play(2, { p2: true, ann: false }); }),
  L('The player selected in the Track tab glows, so he is easy to follow.', async c => {
    const p = await c.ev(() => { const r = [...document.querySelectorAll('#p2svg circle')].find(x => x.getAttribute('stroke') === '#5fe1ff'); if (!r) return null; const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    if (p) { await c.move(p[0] + 30, p[1] + 26); await c.ring(p[0], p[1]); } else c.log('  no selected token'); }),
  L('Show all players, one team, only the ball, or only the selected player. S, M and L change the size.', async c => { await hlU(c, ['#p2size', '#p2show'], 2.4, 'Size · who'); await c.select('#p2show', 'Home'); await hold(c, 1.6); await c.select('#p2show', 'all'); }),
  L('The part of the pitch that is not in the picture is darker, because nobody can be seen there.'),
  L('The cross closes it.', async c => { await click(c, '#p2close', 0.5); await c.zoom('full'); })
] },

// ======================================================================================== the 3D view
{ title: 'The 3D view', sub: 'Cameras, replays and pictures in 3D', dpr: 2, before: async c => { await ensureTracking(c); await reset(c, { t: M.T0 }); }, after: async c => { await c.ev(() => { V3.exporting = false; if (V3.open) v3Close(); }); await zoomFull(c, 1); }, lines: [
  L('Click 3D, to see the same moment on a 3D pitch.', async c => { await click(c, '#btn3D', 0.2); await c.waitFor(() => V3.open && V3.gl, 30000);
    await c.ev(() => { v3SetSize('l'); $('#p3size').value = 'l'; }); await c.wait(700);
    await c.ev(() => { V3.gl.setPixelRatio(2); v3Resize(); const t = video.currentTime; V3.t = t; v3Update(t); v3CamStep(0, true); v3Render(); v3PaintHud(); });
    await c.wait(800); await zoomTo(c, '#p3d', { pad: 10 }); await c.play(1.2, { v3: true, ann: false }); }, { card: true }),
  L('It uses the same positions as the 2D pitch, so it needs the tracking and the calibration.'),
  L('Choose a camera: the TV camera follows the play; tactical shows the whole pitch; top-down; behind either goal; and through a player\'s eyes.', async c => { for (const v of ['tactical', 'top', 'goalR', 'broadcast']) { await c.select('#p3cam', v); await c.play(0.6, { v3: true, ann: false }); } }),
  L('Free camera: drag to turn, right-drag to move, the wheel to zoom, and a double-click on the grass centres there.', async c => { await c.select('#p3cam', 'free'); const r = await c.box('#p3canvas'); if (!r) return; const x = r[0] + r[2] * 0.6, y = r[1] + r[3] * 0.55; await c.drag([x, y], [x - 200, y - 20], 16, { each: async () => { await c.ev(() => { v3Render(); }); } }); }),
  L('The ticks show or hide the names, the trails, the team shape, the lines of the team, and the tags.', async c => { await hlU(c, ['label:has(#p3o_labels)', 'label:has(#p3o_events)'], 3.6, 'Names · trails · shape · lines · tags'); await c.check('#p3o_shape', true); await c.play(0.8, { v3: true, ann: false }); }),
  L('Light quality keeps it smooth on PCs without a graphics card.', async c => { await hl(c, '#p3quality', 2.6, 'Quality'); }),
  L('Replay plays a tag, the last seconds, or any range in 3D, from any camera, at a quarter to twice the speed, and saves it as an MP4 video.', async c => { await hl(c, '#p3replayBtn', 3.6, 'Replay'); }),
  L('In the replay, the slider moves through the moment, the loop plays it again and again, and Escape goes back to the video.'),
  L('As a video, it is saved in 720p or 1080p, into the clips folder of the project.'),
  L('The camera button saves a picture of the 3D view, full HD.', async c => { await hl(c, '#p3shot', 2.6, '3D picture'); }),
  L('Faded players are estimated. It is a picture of the game, not a measurement: heights and body turns are not measured.'),
  L('The cross closes it, and the video comes back.', async c => { await click(c, '#p3close', 0.5); })
] },

// ======================================================================================== positions
{ title: 'Positions', sub: 'The tracking turned into numbers', before: async c => { await ensureTracking(c); await ensureTagged(c); await reset(c, { t: M.T0 }); await tab(c, 'pos'); }, lines: [
  L('The Positions tab turns the tracking into numbers.', async c => { await zoomRight(c, '#tab-pos table'); await hold(c, 1); }, { card: true }),
  L('Choose the team and the moments: all of them, a half, in or out of possession, or during the tags of one phase.', async c => { await hlU(c, ['#psTeam', '#psDir'], 4, 'Team · moments · direction'); }),
  L('The box at the top says how much data the figures rest on.'),
  L('Team shape: its width, its length, the height of the defensive line, the distances between the lines, and the area it covers, with a chart over time.', async c => { await hl(c, '#tab-pos table', 4.6, 'Team shape'); }),
  L('Average positions, and a heat map of the team or of one player.', async c => { await c.ev(() => { const h = [...document.querySelectorAll('#tab-pos h4')].find(x => /Average/.test(x.textContent)); h && h.scrollIntoView({ block: 'start' }); }); await hold(c, 3); }),
  L('Distance and speed for every player: the distance, metres per minute, top speed, high-intensity metres and sprints. These are estimates from the video, not GPS.', async c => { await c.ev(() => { const h = [...document.querySelectorAll('#tab-pos h4')].find(x => /Distance/.test(x.textContent)); h && h.scrollIntoView({ block: 'start' }); }); await hold(c, 4.6); }),
  L('A quality badge says how much of his time was tracked, so you know how much to trust the figures.'),
  L('And the ball: in which third it was. Positional CSV saves it all for Excel.', async c => { await c.ev(() => { const h = [...document.querySelectorAll('#tab-pos h4')].find(x => /^Ball/.test(x.textContent)); h && h.scrollIntoView({ block: 'start' }); }); await hold(c, 2); await hl(c, '#psCsv', 2, 'Positional CSV'); await zoomFull(c, 8); })
] },

// ======================================================================================== season
{ title: 'Season', sub: 'Several matches together', before: async c => { await ensureTagged(c); await reset(c); await c.ev(() => writeProjectFile && writeProjectFile(true)); await seasonMatches(c); await tab(c, 'season'); }, after: async c => { await c.ev(() => { const b = document.querySelector('#rightTabs [data-tab="events"]'); if (b) b.click(); }); }, lines: [
  L('The Season tab puts several matches together.', async c => { await zoomRight(c, '#seAdd'); await hold(c, 1); }, { card: true }),
  L('Every project you save is added by itself. Here there are five matches: this one, and four example matches made up for this guide.', async c => { await c.ev(() => { const t = document.querySelector('#tab-season table.sum'); if (t) t.id = 'scSeMatches'; }); await hl(c, '#scSeMatches', 3.4, 'The matches'); }),
  L('Add match files brings in projects from another folder or another computer. Reload reads the files again.', async c => { await hlU(c, ['#seAdd', '#seReload'], 3.2, 'Add · reload'); }),
  L('Every row has the date, the opponent and the number of tags. The tick decides whether the match counts.', async c => { await click(c, '#tab-season tbody tr:nth-child(2) [data-sesel]', 1.6); await click(c, '#tab-season tbody tr:nth-child(2) [data-sesel]', 0.6); }),
  L('Season totals: a row for every player, with his games, his minutes, and every code: how many, and the success rate in brackets.', async c => { await into(c, '#seTeam'); await c.ev(() => { const t = document.querySelector('#tab-season div[style*="overflow"] table'); if (t) t.id = 'scSeTot'; }); await hl(c, '#scSeTot', 4, 'Season totals'); }),
  L('The list next to the title chooses the team: your team or the opponents.', async c => { await hl(c, '#seTeam', 2.4, 'Team'); }),
  L('The trend follows one player and one code from match to match: here, the passes of number ten in the example matches.', async c => { await into(c, '#seTP'); await c.select('#seTP', 'Home|10|Palmer'); await c.select('#seTC', 'Pass'); await zoomRight(c, '#seTP'); await hold(c, 1.2); }),
  L('Show it as a count, as a success rate, or per ninety minutes.', async c => { await c.select('#seTM', 'pct'); await hold(c, 1.6); await c.select('#seTM', 'p90'); await hold(c, 1.6); await c.select('#seTM', 'count'); }),
  L('Find clips across matches: choose a code, a player, and a label or an outcome.', async c => { await into(c, '#seSC'); await zoomRight(c, '#seSC'); await c.select('#seSC', 'Shot'); await c.select('#seSL', 'Goal'); }),
  L('The list has every matching tag of every ticked match, with the date and the opponent. Here, all the goals of the example matches.', async c => { await c.ev(() => { const t = [...document.querySelectorAll('#tab-season table.sum')].pop(); if (t) t.id = 'scSeRes'; }); await into(c, '#scSeRes'); await zoomRight(c, '#scSeRes'); await hl(c, '#scSeRes', 3.4, 'Clips across matches'); }),
  L('Click one, and that match opens at that moment, ready to play.', async c => { await c.select('#seSL', ''); await c.select('#seSC', ''); await zoomFull(c, 8); })
] }
];
