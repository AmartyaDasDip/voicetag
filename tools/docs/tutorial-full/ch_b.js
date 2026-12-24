// Chapters: typing commands, tagging by voice, changing tags, clips and playlists, exporting videos, drawing and
// screenshots, statistics, maps, the match report and exports.
'use strict';
const path = require('path'), fs = require('fs');
const { zoomRight, L, F, ensureProject, teams, reset, ensureTags, tab, hl, hlU, click, hold, into, typeIn, menu, closeMenus, closeDlg, cmd, hear, voiceOff, zoomTo, zoomFull, zoomDlg, showImage, hideImage } = require('./common.js');
const { playFilm } = require('./ch_a.js');
const kickoff = c => c.ev(() => { if (!match.kickoffs || match.kickoffs['1'] == null) { match.kickoffs = Object.assign({}, match.kickoffs, { 1: 0.2 }); renderAll(); } });
const row = n => `#evTable tbody tr:nth-child(${n})`;

module.exports = [
// ======================================================================================== typing
{ title: 'Typing commands', sub: 'Tag with words, from the keyboard', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 13.5 }); await tab(c, 'events'); }, lines: [
  L('You can also tag by typing. Click the command box, or press the slash key.', async c => { await c.key('/', '/', { after: 4 }); }, { card: true }),
  L('Type what happened, in the order you would say it: the player, the code, and the outcome. For example: nine, shot, on target.', async c => { await zoomTo(c, [0, 560, 1600, 320]); await c.type('nine shot on target'); await hold(c, 0.6); }),
  L('Press Enter. The tag is made at this moment, for number nine, with its outcome.', async c => { await c.key('Enter', 'Enter', { after: 10 }); await zoomFull(c, 8); await hl(c, '#evTable tbody tr', 3, 'The new tag'); }),
  L('Players can be said by number, by name, or by position: right back pass unsuccessful.', async c => { await c.seek(18); await cmd(c, 'right back pass unsuccessful'); }),
  L('Labels go in the same sentence: Pedri, line breaking pass, successful, final third.', async c => { await c.seek(22); await cmd(c, 'ten line breaking pass successful final third'); }),
  L('Same player uses the player of the last tag again: same player, cross, successful.', async c => { await c.seek(26); await cmd(c, 'same player cross successful'); }),
  L('Typing uses the same words as the voice, so the command box is also a good way to test your words before a match.'),
  L('Commands work too: undo takes the last tag back, and play, pause and rewind move the video.', async c => { await cmd(c, 'undo'); }),
  L('A message under the video says what was understood. When a word is not known, it says which one, so you can add it in the settings.', async c => { await hl(c, '#toast', 2.4, '', { dim: false }); }),
  L('Escape leaves the command box, and the letter keys tag again.', async c => { await c.key('Esc', 'Escape', { after: 4 }); })
] },

// ======================================================================================== voice
{ title: 'Tagging by voice', sub: 'Speak, and the tag is made – offline', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 9 }); await voiceOff(c); await tab(c, 'events'); }, after: async c => { await voiceOff(c); }, lines: [
  L('The same words can be spoken. Press F9, or click Voice, to turn the microphone on.', async c => { await hl(c, '#btnMic', 1.6, 'Voice · F9'); await c.ev(() => { Voice.on = true; setMicUI('on'); }); await hold(c, 1); }, { card: true }),
  L('The voice engine runs on your computer, without the internet. The first time it takes a few seconds to load.'),
  L('Now simply say what happened: ten, line breaking pass, successful.', async c => { await zoomTo(c, [0, 470, 1600, 410]); await hear(c, 'ten line breaking pass successful'); }),
  L('The heard line shows the words as they come, and the tag is placed at the moment you started speaking, not when you finished.', async c => { await hl(c, '#heardBar', 3.4, 'Heard'); await zoomFull(c, 8); }),
  L('Voice reaction offset in the Settings moves every voice tag a little earlier, for the second or two you need to react and speak.'),
  L('Say: nine, shot, on target.', async c => { await c.seek(13.5); await hear(c, 'nine shot on target'); }),
  L('Same player repeats the last player: same player, shot, blocked.', async c => { await c.seek(15); await hear(c, 'same player shot blocked'); }),
  L('Voice commands control the video too: pause, play, rewind, and undo.', async c => { await hear(c, 'undo'); }),
  L('Only listen for my words makes the engine choose among your words only. That makes it much more accurate in a noisy room.'),
  L('The words for every code, player and outcome are in the Settings. The Voice commands tab has a test box: type a sentence and see what it becomes.', async c => { await click(c, '#btnSettings', 0.4); await zoomTo(c, '#settings .box', { pad: 6 }); await click(c, '#setTabs [data-st="voice"]', 0.6); await typeIn(c, '#vtTest', 'player eleven pass successful'); await hold(c, 1); }),
  L('Your own phrases can do more than one thing at once, for example a phrase for a goal with its scorer.', async c => { await hl(c, '[data-add="phrase"]', 2.6, 'Your phrases'); }),
  L('In General, push-to-talk makes the app listen only while you hold a key. That helps when people talk around you.', async c => { await click(c, '#setTabs [data-st="general"]', 0.5); await hlU(c, ['[data-g="ptt"]', '[data-g="pttKey"]'], 3, 'Push-to-talk'); }),
  L('The strictness decides how sure the engine must be. A beep can confirm every tag.', async c => { await hlU(c, ['[data-g="strictness"]', '[data-g="beep"]'], 3, 'Strictness · beep'); await click(c, '#setCancel', 0.4); await zoomFull(c, 8); }),
  L('The Voice log tab lists everything that was heard, and what it became. If a word is often misheard, add that word to its item.', async c => { await tab(c, 'log'); await zoomRight(c); await hold(c, 3); await zoomFull(c, 8); }),
  L('A headset microphone works best. Press F9 again to turn the voice off.', async c => { await voiceOff(c); await hl(c, '#btnMic', 2, 'Voice off'); })
] },

// ======================================================================================== changing tags
{ title: 'Changing tags', sub: 'The Events list, the tag editor and the timeline', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 3 }); await ensureTags(c, 6); await tab(c, 'events'); }, lines: [
  L('Every tag is listed in the Events tab, newest first.', async c => { await zoomRight(c, '#evTable'); await hold(c, 1); }, { card: true }),
  L('The filters at the top show one code or one player only.', async c => { await c.select('#fCode', 'pass'); await hold(c, 1.2); await c.select('#fCode', ''); }),
  L('The time is a link: click it to jump to the tag in the video.', async c => { await click(c, row(3) + ' [data-seek]', 1); }),
  L('The code, the player and the outcome can be changed right in the list.', async c => { await hl(c, row(1), 3, 'Change in the list'); }),
  L('The pencil opens the whole tag: the player, the outcome, the labels, a note, where it happened, and when the clip starts and ends.', async c => { await click(c, row(2) + ' [data-edit]', 0.4); await zoomDlg(c); await hold(c, 4); await closeDlg(c); await zoomRight(c); }),
  L('In the tag editor the player and the outcome are lists, the labels are buttons, and the note is free text that goes into the exports.'),
  L('The start and the end of the clip can be moved a second at a time, and the location can be set again or cleared.'),
  L('The cross deletes a tag. Deleted the wrong one? Control Z undoes it, and Control Y does it again.', async c => { await click(c, row(4) + ' [data-del]', 0.6); await c.key('Ctrl + Z', 'Control+z', { after: 8 }); }),
  L('Undo here does the same, and Clear all removes every tag, after asking.', async c => { await hlU(c, ['#btnUndo', '#btnClear'], 3, 'Undo · clear all'); await zoomFull(c, 8); }),
  L('On the timeline, click a bar to select it. Drag its edges to change the start or the end, or drag the middle to move it.', async c => {
    await c.ev(() => { const s = $('#tlZoom'); s.value = Math.max(+s.value, 2); s.dispatchEvent(new Event('input', { bubbles: true })); });
    const b = await c.box('#tlRows [data-bar]'); if (!b) return; const y = b[1] + b[3] / 2;
    await c.clickAt(b[0] + b[2] / 2, y); await hold(c, 0.4); await c.drag([b[0] + b[2] - 1, y], [b[0] + b[2] + 45, y], 14, { after: 6 }); await c.drag([b[0] + b[2] / 2, y], [b[0] + b[2] / 2 + 30, y], 12, { after: 6 });
  }),
  L('How long the clips are is set per code, in the Settings: the seconds before and after the moment.'),
  L('The selected bar shows its code, its time and its labels at the top of the Code tab, so you can label it straight away.'),
  L('Every change can be undone, and the project saves itself.')
] },

// ======================================================================================== clips and playlists
{ title: 'Clips and playlists', sub: 'Pick the moments, play them, save your own clips', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 3 }); await ensureTags(c, 6); await tab(c, 'playlist'); }, lines: [
  L('The Playlist tab plays your tags one after another.', async c => { await zoomRight(c, '#plTable'); await hold(c, 1); }, { card: true }),
  L('At the top, choose tags or your own clips. Click the codes you want: here, all passes.', async c => { await click(c, '#tab-playlist [data-plc="pass"]', 0.8); }),
  L('Then narrow them down: one player, an outcome, or a label such as a zone.', async c => { await hlU(c, ['#plPlayer', '#plLabel'], 3.2, 'Player · outcome · label'); await c.select('#plOutcome', 'succ'); await hold(c, 0.8); await c.select('#plOutcome', ''); }),
  L('The list shows the matching tags. Untick the ones you do not want.', async c => { await hl(c, '#plTable', 3, 'The playlist'); }),
  L('Every row shows the code, the player, the match minute and the labels. Drag a row to change the order.', async c => { await hl(c, '#plTable', 3, 'Rows'); }),
  L('Play selected plays them one after the other. The arrows jump to the previous or the next one.', async c => { await click(c, '#plPlay', 0.2); await zoomFull(c, 8); await c.ev(() => video.pause()); await playFilm(c, 3); await click(c, '#plStop', 0.4); }),
  L('Stop ends the playlist. While it plays, the banner above the video shows which tag it is.'),
  L('You can also make your own clips. Set In at the start, and Out at the end.', async c => { await c.seek(4); await click(c, '#btnClipIn', 0.5); await c.seek(11); await click(c, '#btnClipOut', 0.5); }),
  L('Click Clip, and give it a name. It is kept with the project, and can be exported like the tags.', async c => { await click(c, '#btnClipMake', 0.3); if (await c.waitFor(() => Dlg.isOpen(), 3000)) { await zoomDlg(c); await typeIn(c, '#ckName', 'Spain press high'); await hold(c, 0.6); await click(c, '#dlgFoot .primary', 0.4); await zoomFull(c, 8); } }),
  L('The square bracket keys do the same as In and Out.')
] },

// ======================================================================================== exporting videos
{ title: 'Exporting videos', sub: 'Highlight videos, separate clips, a folder per player', before: async c => { await ensureProject(c); await teams(c); await reset(c, { t: 3 }); await ensureTags(c, 6); await tab(c, 'playlist'); await c.ev(() => { const b = document.querySelector('#tab-playlist [data-plc="pass"]'); if (b && !b.classList.contains('on')) b.click(); }); }, lines: [
  L('From a playlist the app makes videos. Below the list are the choices.', async c => { await into(c, '#plExportOne'); await zoomRight(c, '#plExportOne'); await hold(c, 1); }, { card: true }),
  L('Accurate cuts start every clip exactly; fast cuts are quicker, but start at the nearest keyframe and leave out the extras.', async c => { await hl(c, '#plQuality', 4, 'Cut'); }),
  L('Accurate cuts encode the clips again, so they take longer; fast cuts copy the video as it is, in a few seconds.'),
  L('Title card puts a card with the code and the time before every clip.', async c => { await hl(c, 'label:has(#plTitle)', 2.6, 'Title card'); }),
  L('Caption writes the tag along the bottom while it plays.', async c => { await hl(c, 'label:has(#plCaption)', 2.6, 'Caption'); }),
  L('Drawings stop the video on your drawn pictures for a few seconds, and Annotations draws the animated graphics into the video.', async c => { await hlU(c, ['label:has(#plDraw)', 'label:has(#plAnn)'], 4, 'Drawings · graphics'); }),
  L('One video makes a single highlight video. Separate clips makes one file per clip, and one folder per player sorts them by player.', async c => { await hlU(c, ['#plExportOne', '#plExportSep', '#plExportPlayer'], 5, 'Export'); }),
  L('Separate clips get the code, the player and the time in their file names, so they are easy to find later.'),
  L('Click One video, and choose where to save it.', async c => { await c.save(path.join(c.OUT, 'Passes - Spain v England.mp4')); await click(c, '#plExportOne', 0.4); await c.waitFor(() => !$('#plProgress').classList.contains('hidden'), 5000); await hold(c, 2); }),
  L('The bar shows how far it is. You can keep working meanwhile, or cancel it.', async c => { await hl(c, '#plProgress', 2, 'Progress'); await c.waitFor(() => $('#plProgress').classList.contains('hidden'), 600000); await hold(c, 0.5); await zoomFull(c, 8); }),
  L('In a project, the videos go into its clips folder. The video plays in any player, and can be sent to the team or the players.')
] },

// ======================================================================================== drawing and screenshots
{ title: 'Drawing and screenshots', sub: 'Draw on a still picture, keep a picture', before: async c => { await ensureProject(c); await reset(c, { t: 9 }); await ensureTags(c, 6); await tab(c, 'events'); }, lines: [
  L('To explain a moment, draw on it. Choose a tag, pause the video, and click the pencil.', async c => { await click(c, '#evTable tbody tr:nth-child(3) [data-seek]', 0.4); await c.ev(() => video.pause()); await click(c, '#btnDraw', 0.6); }, { card: true }),
  L('The tools: arrow, line, dashed line, circle, rectangle, free hand and text, in five colours.', async c => { await zoomTo(c, '#drawBar', { pad: 30 }); await hold(c, 3.4); await zoomFull(c, 8); }),
  L('Choose a tool, then a colour. The text tool asks for the words and puts them where you click.'),
  L('Drag to draw an arrow, for the pass that was on.', async c => { await click(c, '#drawBar [data-tool="arrow"]'); await click(c, '#drawBar [data-color="#ffd23b"]'); const r = await c.box('#drawView'); if (!r) return; await c.drag([r[0] + r[2] * 0.35, r[1] + r[3] * 0.62], [r[0] + r[2] * 0.6, r[1] + r[3] * 0.42], 16); }),
  L('A circle round the free player, and a dashed line for his run.', async c => { const r = await c.box('#drawView'); if (!r) return; await click(c, '#drawBar [data-tool="circle"]'); await click(c, '#drawBar [data-color="#ff3b3b"]'); await c.drag([r[0] + r[2] * 0.62, r[1] + r[3] * 0.38], [r[0] + r[2] * 0.68, r[1] + r[3] * 0.46], 12); await click(c, '#drawBar [data-tool="dashed"]'); await click(c, '#drawBar [data-color="#ffffff"]'); await c.drag([r[0] + r[2] * 0.66, r[1] + r[3] * 0.45], [r[0] + r[2] * 0.78, r[1] + r[3] * 0.33], 12); }),
  L('Undo takes the last stroke back, and Clear starts again.', async c => { await hlU(c, ['#drawUndo', '#drawClear'], 2.6, 'Undo · clear'); }),
  L('Save, and the drawing belongs to the tag: when its clip plays, the video stops on this picture for a few seconds and shows it.', async c => { await click(c, '#drawSave', 0.8); await closeDlg(c); }),
  L('How many seconds it stops is set in the Settings, under General.'),
  L('The camera button saves the picture you see as an image, with the graphics on it. In a project it goes into the screenshots folder.', async c => { await click(c, '#btnShot', 1.5); })
] },

// ======================================================================================== statistics
{ title: 'Statistics', sub: 'Counts, success rates, per 90, KPIs and phases', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 3 }); await ensureTags(c, 6); await tab(c, 'summary'); }, lines: [
  L('The Stats tab adds everything up.', async c => { await zoomRight(c, '#sumTable'); await hold(c, 1); }, { card: true }),
  L('Choose the team, or both teams.', async c => { await c.select('#sumTeam', ''); await hold(c, 0.6); await c.select('#sumTeam', 'Home'); }),
  L('The table has a row for every player and a column for every code: how many, and how many were successful.', async c => { await hl(c, '#sumTable', 4, 'Players × codes'); }),
  L('The numbers count the outcomes: for a pass, how many were successful, and the success rate as a percentage.'),
  L('The team rows add up all players, and the opponents\' tags are counted for the other team.'),
  L('Per 90 turns the counts into figures per ninety minutes, from the minutes every player played.', async c => { await c.check('#sumPer90', true); await hold(c, 1.6); await c.check('#sumPer90', false); }),
  L('Further down are your KPIs, against their targets.', async c => { await into(c, '#kpiTable'); await hl(c, '#kpiTable', 3, 'KPIs'); }),
  L('A KPI is green when the target is reached and red when it is not, so you see at once where the team stands.'),
  L('Then the first half against the second half.', async c => { await into(c, '#halfTable'); await hl(c, '#halfTable', 2.6, '1st v 2nd half'); }),
  L('The phases: how often, and how long in total.', async c => { await into(c, '#durTable'); await hl(c, '#durTable', 2.6, 'Phases'); }),
  L('And with tracking, the ball possession, worked out from who was closest to the ball.', async c => { await into(c, '#possBox'); await hl(c, '#possBox', 3, 'Possession'); await zoomFull(c, 8); })
] },

// ======================================================================================== maps
{ title: 'Maps', sub: 'Where it happened', before: async c => { await ensureProject(c); await teams(c); await reset(c, { t: 3 }); await ensureTags(c, 6); await c.ev(() => { // the tags get places on the pitch (as clicked on the small pitch)
    const P = [[38, 60], [50, 40], [58, 52], [86, 46], [44, 74], [66, 28], [78, 80]]; events.forEach((e, i) => { if (e.x == null) { e.x = P[i % P.length][0]; e.y = P[i % P.length][1]; } if (/pass|cross/.test(e.codeId || '') && e.x2 == null) { e.x2 = Math.min(98, e.x + 14); e.y2 = Math.max(4, e.y - 10); } }); renderAll(); }); await tab(c, 'maps'); }, lines: [
  L('The Maps tab draws the tags with a place on the pitch.', async c => { await zoomRight(c, '#mapBox'); await hold(c, 1); }, { card: true }),
  L('Choose the team, a player, a code and a half.', async c => { await hlU(c, ['#mapTeam', '#mapPeriod'], 3.4, 'Team · player · code · half'); }),
  L('Tag locations shows every tag as a mark, passes with their line from start to end.', async c => { await c.select('#mapMode', 'events'); await hl(c, '#mapBox', 3, 'Tag locations'); }),
  L('Choose Shot, and the map shows every shot from where it was taken. Choose one player, and only his tags remain.', async c => { await c.select('#mapCode', 'shot'); await hold(c, 2.2); await c.select('#mapCode', ''); }),
  L('Tag heatmap shows where the team was busiest.', async c => { await c.select('#mapMode', 'heat'); await hold(c, 2.4); }),
  L('With tracking there are three more: the tracking heatmap, the average positions, and the ball heatmap.', async c => { await c.select('#mapMode', 'avgpos'); await hold(c, 2.2); await c.select('#mapMode', 'events'); }),
  L('The tracking heatmap shows where the players were, from the tracking, not from the tags. The average positions show the team\'s shape.'),
  L('The text under the map says what it shows, and how many tags it rests on.', async c => { await hl(c, '#mapInfo', 2.6, 'What it shows'); await zoomFull(c, 8); })
] },

// ======================================================================================== the report and exports
{ title: 'The match report and exports', sub: 'PDF, Excel, CSV, XML and JSON', before: async c => { await ensureProject(c); await teams(c); await kickoff(c); await reset(c, { t: 3 }); await ensureTags(c, 6); }, after: async c => { await hideImage(c); }, lines: [
  L('The Export menu makes files from your tags.', async c => { await menu(c, 'Export', null, { show: 3 }); }, { card: true }),
  L('Match report makes a PDF. Choose where to save it.', async c => {
    const pdf = path.join(c.OUT, 'Spain v England - report.pdf'); fs.rmSync(pdf, { force: true }); await c.save(pdf); await click(c, '#btnReport', 0.6);
    for (let i = 0; i < 80 && !fs.existsSync(pdf); i++) await c.wait(400);
    c.state.pdf = fs.existsSync(pdf) ? pdf : null;
  }),
  L('It has the match details, the KPIs, the team statistics, the shot and pass maps, a heatmap, and every player.', async c => {
    if (!c.state.pdf) return;
    const base = path.join(c.OUT, 'rep'); require('child_process').execFileSync('pdftoppm', ['-png', '-r', '80', '-f', '1', '-l', '2', c.state.pdf, base]);
    const pages = fs.readdirSync(c.OUT).filter(f => /^rep-0*\d+\.png$/.test(f)).sort();
    if (pages[0]) { await showImage(c, path.join(c.OUT, pages[0]), 'MATCH REPORT · PAGE 1'); await hold(c, 3.4); await hideImage(c); }
    if (pages[1]) { await showImage(c, path.join(c.OUT, pages[1]), 'PAGE 2'); await hold(c, 3); await hideImage(c); }
  }),
  L('The report is made from your tags, so it is ready as soon as the tagging is done: send it as a PDF, or print it.'),
  L('Excel gives a workbook: every tag, the totals per player and per code, the KPIs and the substitutions.', async c => { await menu(c, 'Export', null, { show: 0.5 }); await hl(c, '#btnXlsx', 2.6, 'Excel'); }),
  L('CSV is the plain list of tags, for any other program.', async c => { await hl(c, '#btnCsv', 2.2, 'CSV'); }),
  L('The XML timeline opens in other video software, such as Sportscode. In the Settings you choose one row per code, per player, or both.', async c => { await hl(c, '#btnXml', 3.4, 'XML timeline'); }),
  L('JSON has everything, for your own tools. The last two export the tracking data.', async c => { await hlU(c, ['#btnJson', '#btnTrackJson'], 3.6, 'JSON · tracking'); await closeMenus(c); }),
  L('The File menu can import, too: an XML timeline from Sportscode or Nacsport, a list of players pasted from Excel, and code window templates.', async c => { await menu(c, 'File', null, { show: 0.5 }); await hlU(c, ['#btnImportXml', '#btnTemplates'], 3.6, 'Imports'); await closeMenus(c); })
] }
];
