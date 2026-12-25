// Chapters: welcome, the start screen and a new project, the main window, watching the video, setting up the match,
// tags codes and labels (on Chelsea v Liverpool).
'use strict';
const path = require('path'), fs = require('fs');
const { M, NAME, TEAMS, HOME, zoomRight, L, F, SQUAD, ensureProject, teams, reset, tab, hl, hlU, click, hold, into, typeIn, menu, closeMenus, closeDlg, zoomTo, zoomFull, zoomDlg } = require('./common.js');
const WINDIR = 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST Projects';

// the video plays (filmed frame by frame); rate < 1 = slow motion
async function playFilm(c, sec, o = {}) {
  const rate = o.rate || 1, t0 = await c.ev(() => video.currentTime), n = Math.round(sec * c.FPS);
  await c.ev(() => { video.pause(); $('#btnPlay').textContent = '⏸ Pause'; });
  for (let i = 1; i <= n; i++) {
    await c.ev(t => new Promise(r => { const f = () => { video.removeEventListener('seeked', f); r(); }; video.addEventListener('seeked', f); video.currentTime = t; setTimeout(r, 4000); }), t0 + i * rate / c.FPS);
    if (o.tl) await c.ev(() => { renderTimeline(); });
    await c.snap();
  }
  await c.ev(() => { $('#btnPlay').textContent = '▶ Play'; updateTime && updateTime(); });
}
const nameRow = (c, num) => c.ev(n => { document.querySelectorAll('[data-tut]').forEach(e => e.removeAttribute('data-tut')); const tr = [...document.querySelectorAll('#setBody tr[data-kind="players"]')].find(tr => { const nm = tr.querySelector('[data-f="num"]'), tm = tr.querySelector('[data-f="team"]'); return nm && nm.value === String(n) && (!tm || tm.value === 'Home'); }); const i = tr && tr.querySelector('input[data-f="name"]'); if (!i) return false; i.setAttribute('data-tut', 'p' + n); i.scrollIntoView({ block: 'center' }); return true; }, num);

const CHAPTER_LIST = [
  ['1', 'The start screen and a new project'], ['2', 'The main window'], ['3', 'Watching the video'], ['4', 'Setting up the match'], ['5', 'Tags, codes and labels'],
  ['6', 'The code window'], ['7', 'On a second monitor'], ['8', 'Editing the code window'], ['9', 'Several code windows'], ['10', 'Typing commands'],
  ['11', 'Tagging by voice'], ['12', 'Changing tags'], ['13', 'Clips and playlists'], ['14', 'Exporting videos'], ['15', 'Drawing and screenshots'],
  ['16', 'Statistics'], ['17', 'Maps'], ['18', 'The match report and exports'], ['19', 'Settings'], ['20', 'Calibrating the pitch'],
  ['21', 'AI tracking'], ['22', 'Checking and correcting tracks'], ['23', 'Tracking by hand'], ['24', 'The ball'], ['25', 'TV footage'],
  ['26', 'Tracking the players you choose'], ['27', 'The 2D pitch'], ['28', 'The 3D view'], ['29', 'Positions'], ['30', 'Season'],
  ['31', 'Animated graphics'], ['32', 'Broadcast graphics'], ['33', 'Analysis graphics'], ['34', 'Zone shapes'], ['35', 'The tactic board'],
  ['36', 'Live: the clock and Sync'], ['37', 'Live capture: getting ready'], ['38', 'Live capture: during the match'], ['39', 'Live capture: the end'], ['40', 'Saving, backups and help'], ['41', 'The whole clip in numbers']
].map(([n, t]) => [n, t, '']);

module.exports = [
// ======================================================================================== 0
{ title: 'Welcome', tag: 'TACTIQ ANALYST', sub: '', before: async c => { await c.ev(() => { if ($('#dash').classList.contains('hidden') && typeof showDashboard === 'function') showDashboard(); }); }, lines: [
  L('Welcome to TACTIQ ANALYST. This is the complete guide: every feature of the app, step by step, from your first project to recording a live match.',
    null, { card: ['THE COMPLETE GUIDE', 'TACTIQ ANALYST', 'Every feature, step by step · version 4.4'] }),
  L('TACTIQ ANALYST is a football video analysis app. You watch a match and tag what happens: passes, shots, tackles, pressing phases and much more.'),
  L('From your tags it makes clips, highlight videos, statistics, maps and a match report.'),
  L('With tracking it also knows where every player is. Then you can draw on the pitch like on TV, measure distances, and watch the game in 2D and 3D.'),
  L('It can also record a live match from a camera or a stream while you tag it, with instant replays.'),
  L('Everything runs on your own computer. The voice recognition and the AI work without the internet, on PCs with 8 or 16 GB of memory.'),
  L('Everything in this guide is shown in the real app, on seven and a half minutes of Chelsea against Liverpool in the Premier League.'),
  L('These are the chapters. The video has chapter marks, so you can jump straight to the part you need.', null, { card: ['THE CHAPTERS', 'What is in this guide', '', CHAPTER_LIST], gap: 4 })
] },

// ======================================================================================== 1
{ title: 'The start screen and a new project', sub: 'Your matches are projects: one folder per match', before: async c => {
  await c.ev(() => { if ($('#dash').classList.contains('hidden') && typeof showDashboard === 'function') showDashboard(); });
  const vid = path.join(c.OUT, NAME + '.mp4'); if (!fs.existsSync(vid)) fs.symlinkSync(c.CLIP, vid);
}, lines: [
  L('When you start the app, you see the start screen.', null, { card: true }),
  L('At the top: New project; Live match, to record and tag a live game; Open project; and Quick session, to tag without a project.',
    async c => { await zoomTo(c, '#dash .dashbox', { pad: 10 }); await hl(c, '#dNew', 1.2, 'New project'); await hl(c, '#dLive', 1.3, 'Live match'); await hl(c, '#dOpen', 1.1, 'Open project'); await hl(c, '#dQuick', 1.3, 'Quick session'); }),
  L('Settings opens the settings of the app, the same as in the main window.', async c => { await hl(c, '#dSettings', 2.2, 'Settings'); }),
  L('Below are your recent projects, with a search box. Each one shows its teams, the date and how many tags it has. It is empty now.',
    async c => { await hlU(c, ['#dSearch', '#dRecent'], 4.5, 'Recent projects · search'); }),
  L('A click on a project opens it, and the search box finds a match by its teams, its competition or its date.', async c => { await hl(c, '#dSearch', 3, 'Search'); }),
  L('At the top right: the version, and this computer: its memory, and whether the voice and the AI are ready.', async c => { await hl(c, '#sysInfo', 3.5, 'This PC'); }),
  L('Let us create the first project. Click New project.', async c => { await click(c, '#dNew', 0.3); await c.ev(d => { const e = $('#pfDir'); if (e) e.value = d; }, WINDIR); await zoomDlg(c); }),
  L('Give it a name. We call it Chelsea v Liverpool.', async c => { await typeIn(c, '#pfName', NAME); }),
  L('Then the two teams. Home is the team you analyse: new tags are made for it.', async c => { await typeIn(c, '#pfHome', TEAMS.home.name); await typeIn(c, '#pfAway', TEAMS.away.name); }),
  L('Pick a colour for each team, close to its kit. They are used for the buttons, the maps and the graphics.',
    async c => { await hl(c, '#pfHomeC', 0.8, '', { dim: false }); await c.ev(() => { $('#pfHomeC').value = '#3d7eff'; $('#pfHomeC').dispatchEvent(new Event('input', { bubbles: true })); }); await hold(c, 0.5); await hl(c, '#pfAwayC', 0.8, '', { dim: false }); await c.ev(() => { $('#pfAwayC').value = '#ff4d5a'; $('#pfAwayC').dispatchEvent(new Event('input', { bubbles: true })); }); }),
  L('The date, the competition and the season help you find the match later. The analyst\'s name goes on the report.',
    async c => { await hl(c, '#pfDate', 0.8, '', { dim: false }); await typeIn(c, '#pfComp', 'Premier League'); await typeIn(c, '#pfSeason', '2026/27'); await typeIn(c, '#pfAnalyst', 'Video analyst'); }),
  L('The match length and the number of periods set up the match clock.', async c => { await hlU(c, ['#pfDur', '#pfPer'], 3, 'Match length · periods'); }),
  L('The pitch size is used for every distance in metres, so enter the real size when you know it.', async c => { await hlU(c, ['#pfPL', '#pfPW'], 3.5, 'Pitch size (m)'); }),
  L('Video source says what kind of footage it is: Veo, a TV broadcast, a tactical camera, a phone, live capture, and so on.', async c => { await into(c, '#pfSource'); await hl(c, '#pfSource', 4, 'Video source'); }),
  L('Notes are for anything else you want to remember about the match.', async c => { await hl(c, '#pfNotes', 2.5, 'Notes'); }),
  L('Under Save in, choose where the project folder is made.', async c => { await into(c, '#pfDirBtn'); await c.open(path.join(c.OUT, 'projects')); await click(c, '#pfDirBtn', 0.4); await c.ev(d => { const e = $('#pfDir'); if (e) e.value = d; }, WINDIR); }),
  L('Then choose the match video. Almost every video file works. If Windows cannot play a file, the app converts it once, in the background.',
    async c => { await into(c, '#pfVidBtn'); await c.open(path.join(c.OUT, NAME + '.mp4')); await click(c, '#pfVidBtn', 0.6); }),
  L('Tick copy the video into the project, when you want the whole match in one folder, for example to move it to another PC.', async c => { if (await c.box('#pfCopy')) await hl(c, 'label:has(#pfCopy)', 3.5, 'Copy the video'); }),
  L('Click Create project.', async c => { await click(c, '#dlgFoot .primary', 0.2); await zoomFull(c, 8); await c.waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000); await c.seek(M.watch); await teams(c); }),
  L('The app makes the project folder, with folders for clips, reports, screenshots and backups, and opens the match.', async c => { await hl(c, '#projTitle', 3, 'The project'); }),
  L('From now on it saves itself every minute, and keeps a backup copy every ten minutes.')
] },

// ======================================================================================== 2
{ title: 'The main window', sub: 'Where everything is', before: async c => { await ensureProject(c); await teams(c); await reset(c); await tab(c, 'code'); }, lines: [
  L('This is the main window. Let us go through it, from the top to the bottom.', null, { card: true }),
  L('At the top left, the house button goes back to the start screen. Next to it is the project. A dot means there are changes that are not saved yet.',
    async c => { await hl(c, '#btnHome', 1.6, 'Start screen'); await hl(c, '#projTitle', 2.5, 'Project'); }),
  L('Video opens a different video for this project.', async c => { await hl(c, '#btnLoad', 2.2, 'Video'); }),
  L('A project has one match video. Open another, and the app asks whether to keep the tags you made.'),
  L('Then the match clock: the period, Kick-off and End period. We set them up in a moment.', async c => { await hlU(c, ['#selPeriod', '#btnKickoff', '#btnEndPeriod'], 3.6, 'Match clock'); }),
  L('Voice turns the microphone on and off; F9 does the same. Live is for live matches.', async c => { await hl(c, '#btnMic', 1.8, 'Voice · F9'); await hl(c, '#btnLive', 1.6, 'Live'); }),
  L('Match holds the match details, the squad and the periods.', async c => { await hl(c, '#btnMatch', 2.6, 'Match'); }),
  L('The File menu: a new project, save, save as, open, the backups, and the imports.', async c => { await menu(c, 'File', null, { show: 4 }); await closeMenus(c); }),
  L('The Export menu: the PDF match report, Excel, CSV, the XML timeline, JSON and the tracking data.', async c => { await menu(c, 'Export', null, { show: 4 }); await closeMenus(c); }),
  L('And on the right, the Settings.', async c => { await hl(c, '#btnSettings', 2, 'Settings'); }),
  L('In the middle is the video.', async c => { await hl(c, '#videoWrap', 2, 'Video'); }, { gap: 0.2 }),
  L('Under it are the video controls: stop, five seconds back, one frame back, play, one frame forward, and five seconds forward.', async c => { await hlU(c, ['#btnStop', '#btnFwd5'], 5, 'Video controls'); }),
  L('The time, the match time once the kick-off is set, and the i button with the details of the video.', async c => { await hlU(c, ['#timeDisp', '#matchDisp', '#btnVideoInfo'], 4, 'Time · match time · info'); }),
  L('The speed, the sound and the volume.', async c => { await hlU(c, ['#selSpeed', '#btnMute', '#volRange'], 3, 'Speed · sound'); }),
  L('Then the tools: draw on a picture, the animated graphics, a screenshot, and full screen.', async c => { await hlU(c, ['#btnDraw', '#btnAnn', '#btnShot', '#btnFull'], 4, 'Draw · graphics · screenshot · full screen'); }),
  L('The 2D pitch, the 3D view and the tactic board.', async c => { await hlU(c, ['#btn2D', '#btn3D', '#btnBoard'], 3, '2D · 3D · board'); }),
  L('And the clip buttons: In, Out and Clip.', async c => { await hlU(c, ['#btnClipIn', '#btnClipOut', '#btnClipMake'], 2.8, 'Clip in · out · make'); }),
  L('Below is the timeline. Every code gets its own row, and every tag becomes a bar. The magnifier slider zooms in.', async c => { await hl(c, '#timeline', 3.4, 'Timeline'); await hl(c, '#tlZoom', 1.6, 'Zoom'); }),
  L('The heard line shows what the voice engine understood.', async c => { await hl(c, '#heardBar', 2.6, 'Heard'); }),
  L('In the command box you can type a tag or a command, for example: ten shot blocked.', async c => { await hl(c, '#typeRow', 3.6, 'Command box'); }),
  L('On the right are the tabs: Code, Events, Playlist, Stats, Track, Maps, Positions, Season, Voice log and Help. We go through all of them.', async c => { await hl(c, '#rightTabs', 6, 'Tabs'); }),
  L('The edge between the video and the tabs can be dragged, to give the tabs more room. A double-click puts it back.',
    async c => { const b = await c.box('#sideGrip'); if (!b) return; const x = b[0] + b[2] / 2, y = b[1] + b[3] * 0.45; await c.drag([x, y], [x - 160, y], 16, { after: 8 }); await c.clickAt(x - 160, y, { dbl: true }); await hold(c, 0.6); })
] },

// ======================================================================================== 3
{ title: 'Watching the video', sub: 'Play, step, slow motion and the timeline', before: async c => { await ensureProject(c); await reset(c, { t: M.watch }); }, lines: [
  L('First, moving around in the video.', null, { card: true }),
  L('Click Play, or press the space bar, to play and to pause.', async c => { await c.move(...(await c.at('#btnPlay'))); await c.ring(...(await c.at('#btnPlay'))); await playFilm(c, 2.4); await c.key('Space', null, { after: 4 }); }),
  L('The arrow keys jump five seconds back or forward. With Shift, one second.', async c => { await c.key('→', 'ArrowRight', { after: 6 }); await c.key('←', 'ArrowLeft', { after: 6 }); await c.key('Shift + →', 'Shift+ArrowRight', { after: 6 }); }),
  L('The buttons under the video do the same: five seconds back and forward, and one frame back and forward.', async c => { await hlU(c, ['#btnBack5', '#btnFrameBack'], 2.2, 'Back'); await hlU(c, ['#btnFrameFwd', '#btnFwd5'], 2.2, 'Forward'); }),
  L('The comma and the full stop step one frame at a time, to find the exact moment.', async c => { for (const k of [',', ',', '.', '.', '.']) await c.key(k, k, { after: 4 }); }),
  L('The time shows the minutes, the seconds and the frame.', async c => { await hl(c, '#timeDisp', 3, 'Time · frame'); }),
  L('The i button shows the details of the video: its size, the frame rate, the length and the file.', async c => { await click(c, '#btnVideoInfo', 0.3); await zoomDlg(c); await hold(c, 3); await closeDlg(c); await zoomFull(c, 8); }),
  L('Here you change the speed, from a quarter to four times. Slow motion helps with quick moments.', async c => { await c.select('#selSpeed', '0.5'); await playFilm(c, 2.6, { rate: 0.5 }); await c.select('#selSpeed', '1'); }),
  L('Faster speeds, one and a half to four times, help to get through the quiet parts of a match.', async c => { await hl(c, '#selSpeed', 2.6, 'Speed'); }),
  L('The sound button mutes the video, and the slider sets the volume.', async c => { await hlU(c, ['#btnMute', '#volRange'], 3, 'Sound'); }),
  L('Full screen shows only the video. Escape comes back.', async c => { await hl(c, '#btnFull', 2.6, 'Full screen'); }),
  L('Click on the timeline to jump to that moment.', async c => { const b = await c.box('#timeline'); if (!b) return; await c.clickAt(b[0] + b[2] * 0.62, b[1] + 10); await hold(c, 0.8); }),
  L('The video stops at the start and at the end by itself, and the app remembers where you were in every video.')
] },

// ======================================================================================== 4
{ title: 'Setting up the match', sub: 'Match details, squad, names and the match clock', before: async c => { await ensureProject(c); await teams(c); await reset(c, { t: 0.2 }); await c.ev(() => { match.kickoffs = {}; match.ends = {}; renderAll(); }); }, lines: [
  L('Before tagging, set up the match.', null, { card: true }),
  L('Click Match.', async c => { await click(c, '#btnMatch', 0.4); await zoomDlg(c); }),
  L('Project details opens the project form again: the names, the colours and the pitch size.', async c => { await hl(c, '#mProj', 3, 'Project details'); }),
  L('Here are the match details: the date, the opponent, the competition, and whether the match is at home, away or on neutral ground.', async c => { await hlU(c, ['[data-info="date"]', '[data-info="venue"]'], 5, 'Match details'); }),
  L('The periods hold the video time of every kick-off and end: both halves and extra time. Kick-off equals now takes the time where the video is.', async c => { await hlU(c, ['[data-setk="1"]', '[data-clrp="ET2"]'], 6, 'Periods'); }),
  L('Extra time has its own two periods, for cup matches, and Clear removes the times of a period set by mistake.', async c => { await hlU(c, ['[data-setk="ET1"]', '[data-clrp="ET2"]'], 3.6, 'Extra time · clear'); }),
  L('Below is the squad. For every player: starting eleven, substitute, or not in the squad.', async c => { await into(c, '#sqAllStart'); await hl(c, 'select[data-squad]', 3, 'Squad'); }),
  L('This button makes the first eleven home players the starting eleven, and the rest substitutes.', async c => { await click(c, '#sqAllStart', 1); }),
  L('With the squad and the substitutions, the app counts the minutes every player played, and the figures per ninety minutes.'),
  L('At the bottom is Sync, for tags made live without a video. We come back to it in the live chapter.', async c => { await into(c, '#syncAlign'); await hlU(c, ['#syncEv', '#syncShift'], 4, 'Sync'); }),
  L('Click Done.', async c => { await click(c, '#dlgFoot .primary', 0.3); await zoomFull(c, 8); }),
  L('The names of your players are kept in the Settings, under Players. Let us fill in a few.', async c => { await click(c, '#btnSettings', 0.4); await zoomTo(c, '#settings .box', { pad: 6 }); await click(c, '#setTabs [data-st="players"]', 0.8); }),
  L('Number ten is Palmer, number six is Colwill, and number one is Martínez, the goalkeeper.', async c => {
    await c.ev(() => { document.querySelectorAll('#setBody tr[data-kind="players"] input[data-f="name"]').forEach(i => { if (i.value) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } }); });
    for (const [n, nm] of [[10, 'Palmer'], [6, 'Colwill'], [1, 'Martínez']]) { if (await nameRow(c, n)) await typeIn(c, `[data-tut="p${n}"]`, nm); }
  }, { say: 'Number ten is Palmer, number six is Colwill, and number one is Martinez, the goalkeeper.' }),
  L('The rest the same way, with their shirt numbers. The Say column holds the words for the voice: they can be filled in from the numbers, the positions or the surnames.', async c => {
    // the rows of the home team get the Chelsea eleven: numbers and names (the rows of the list, as typed)
    await c.ev(H => { const rows = [...document.querySelectorAll('#setBody tr[data-kind="players"]')].filter(tr => { const tm = tr.querySelector('[data-f="team"]'); return !tm || tm.value === 'Home'; });
      rows.forEach((tr, i) => { const h = H[i]; if (!h) return; const nu = tr.querySelector('[data-f="num"]'), na = tr.querySelector('input[data-f="name"]');
        if (nu && String(nu.value) !== String(h[0])) { nu.value = h[0]; nu.dispatchEvent(new Event('input', { bubbles: true })); nu.dispatchEvent(new Event('change', { bubbles: true })); }
        if (na && !na.value) { na.value = h[1]; na.dispatchEvent(new Event('input', { bubbles: true })); na.dispatchEvent(new Event('change', { bubbles: true })); } }); }, HOME.slice(0, 11));
    await hlU(c, ['#sayFromPos', '#sayFromName'], 4, 'Fill the words to say');
  }),
  L('Paste players from Excel takes a whole squad list at once. Then click Save settings.', async c => { await hl(c, '[data-act="importPlayers"]', 2.6, 'Paste from Excel'); await click(c, '#setSave', 0.4); await zoomFull(c, 8); await teams(c); }),
  L('Now the match clock. When the video starts before the kick-off, go to the moment the match starts, check the period, and click Kick-off.', async c => { await hl(c, '#selPeriod', 1.4, '1st half', { dim: false }); await hl(c, '#btnKickoff', 2.4, 'Kick-off'); }),
  L('This video starts in the twenty-sixth minute, so the kick-off is not in it. Go to a moment where the clock on the screen has just changed: here it turns twenty-five forty-two.', async c => {
    await c.seek(M.clockAt); await zoomTo(c, [0, 0, 760, 418]); await hold(c, 2.4); await zoomFull(c, 8); }),
  L('In Match, click Clock equals next to the first half, and type the time on the screen. The app works out the kick-off from it.', async c => {
    await click(c, '#btnMatch', 0.4); await zoomDlg(c); await hl(c, '[data-setc="1"]', 1.6, 'Clock = …'); await click(c, '[data-setc="1"]', 0.3);
    if (await c.waitFor(() => Dlg.isOpen() && /Match clock/.test($('#dlgTitle').textContent), 4000)) { await zoomDlg(c); await c.ev(() => { const i = $('#dlgBody input'); if (i) { i.focus(); i.select(); } }); await c.type(M.clock); await hold(c, 0.6); await click(c, '#dlgFoot .primary', 0.5); }
    await c.waitFor(() => Dlg.isOpen() && !!$('[data-setc]'), 4000); await zoomDlg(c); await hl(c, '[data-setk="1"]', 2.2, 'Before the video', { dim: false }); await click(c, '#dlgFoot .primary', 0.3); await zoomFull(c, 8); }, { say: 'In Match, click Clock equals, next to the first half, and type the time on the screen. The app works out the kick-off from it.' }),
  L('Now the match time under the video runs with the clock on the screen, and every tag shows the match minute as well.', async c => { await hl(c, '#matchDisp', 3, 'Match time'); }),
  L('The match minute is also written in the Events list, the playlist, the report and the exports.'),
  L('At half-time press End period. Choose the second half, and press Kick-off again when it starts.', async c => { await hl(c, '#btnEndPeriod', 2, 'End period'); await hl(c, '#selPeriod', 2, 'Period'); })
] },

// ======================================================================================== 5
{ title: 'Tags, codes and labels', sub: 'What a tag is, events and phases, and where it happened', before: async c => { await ensureProject(c); await teams(c); await reset(c, { t: M.pass.t - 1.6 }); await c.ev(() => { events = []; open = {}; curTeam = 'Home'; renderAll(); }); await tab(c, 'code'); }, lines: [
  L('A tag marks something that happened. It has a code, a time, and labels: the team, the player, the outcome, and more.', null, { card: true }),
  L('Codes come in two kinds. Events are one moment, like a pass or a shot: the clip starts a few seconds before and ends a few seconds after.'),
  L('Phases last a while, like build-up or a high press: the first press starts them and the second one ends them.'),
  L('The Code tab holds the code window: buttons for the codes, and for the labels. The team buttons say whose tag it is.', async c => { await hl(c, '#codeWindow', 4.5, 'Code window'); }),
  L('Let us tag a pass. Play the video, and press Pass when it happens, or its key, P.', async c => { await playFilm(c, 1.6, { tl: true }); await c.key('P', 'p', { after: 8 }); }),
  L('The line above the buttons says where the labels go: to the tag you just made.', async c => { await zoomRight(c); await hl(c, '#targetInfo', 3.5, 'Labels go to'); }),
  L(M.pass.num ? 'Now its outcome and the player: Successful, and number ' + M.pass.word + '. Labels can also be added later.' : 'Now its outcome: Successful. The player buttons work the same way, and labels can also be added later.', async c => {
    const id = await c.ev(() => { const L = cwActive() || cwShown(); const o = config.outcomes.find(o => o.name === 'Successful'); const it = L && o && L.items.find(i => i.ref === 'outcome:' + o.id); return it && it.id; });
    if (id) await click(c, `#codeWindow .cwl-it[data-id="${id}"]`, 0.4);
    if (M.pass.num) { const pid = await c.ev(n => { const L = cwActive() || cwShown(); const p = config.players.find(p => String(p.num) === String(n) && (p.team || 'Home') === 'Home'); const it = L && p && L.items.find(i => i.ref === 'player:' + p.id); return it && it.id; }, M.pass.num); if (pid) await click(c, `#codeWindow .cwl-it[data-id="${pid}"]`, 0.4); }
  }),
  L('The small pitch asks where it happened. Click where the pass started, and then where it ended.', async c => {
    // the small pitch shows the home team attacking to the right; the pass's real start and end (from the tagging)
    await into(c, '#pitchIn'); let b = await c.box('#pitchIn'); if (!b) return;
    await c.clickAt(b[0] + b[2] * M.pass.x / 100, b[1] + b[3] * M.pass.y / 100); await c.wait(400); await hold(c, 0.5);
    b = await c.box('#pitchIn'); await c.clickAt(b[0] + b[2] * M.pass.x2 / 100, b[1] + b[3] * M.pass.y2 / 100); await c.wait(300); await hold(c, 0.6);
  }),
  L('Shift and a click on the small pitch sets only the end point. In a hurry, skip the location and just keep tagging.'),
  L('In the Settings you choose whether the app asks for the location after each tag, and whether the zone and the side are filled in from it.'),
  L('The arrow under the pitch shows the attacking direction, so the locations are always right, even after half-time.', async c => { await hl(c, '#pitchHint', 3, 'Attacking direction'); }),
  L('To label another tag, click its row in Events, or its bar on the timeline. The labels then go to that tag.', async c => { await zoomFull(c, 8); await hl(c, '#timeline', 3.4, 'Click a bar'); }),
  L('Sub opens the substitutions: who goes off, who comes on, and when. The minutes played follow from them.', async c => { await click(c, '#btnSub', 0.3); await zoomDlg(c); await hold(c, 3); await closeDlg(c); await zoomFull(c, 8); }),
  L('Next, the code window itself, in detail.')
] }
];
module.exports.playFilm = playFilm;
