// Every graphic of the ✨ palette: the click that makes it, then the video playing with it.
'use strict';
const { L, F, G, studio, name, clean, clear, opt, shown, at, px, bigOff, hl, hold, big, put, zoomFull, click, desk, region } = require('./common.js');
const T = 27.4, C = [1298, 554, 'Home'], D = [1191, 515, 'Away'];   // a Chelsea player on the ball's side, a Liverpool one pressing
const g = (en, o, x) => L(en, c => G(c, Object.assign({ t: T }, o)), Object.assign({ gap: 0.35 }, x));
const done = async c => { await clear(c); await clean(c, false); await name(c, '', ''); await c.ev(() => Ann.on && annClose()); c.crop('full'); };

const player = { dpr: 2, title: 'Graphics on a player', tag: 'Player graphics', sub: 'Twelve graphics that follow him as he moves', before: c => studio(c, T), after: done, lines: [
  L('Pause the video and open the ✨ palette. The tools now sit on four pages: player, pitch, analysis and TV.', async c => {
    await c.zoom(await c.ev(() => { const v = $('#videoWrap').getBoundingClientRect(); return [v.left, v.top, v.width * 0.72, v.height * 0.98]; }), 14);
    for (const p of ['pitch', 'team', 'tv', 'player']) { await click(c, `#annBar [data-apg="${p}"]`, 0.7); }
  }, { card: true, say: 'Pause the video and open the palette. The tools now sit on four pages: player, pitch, analysis, and T.V.' }),
  g('Ring. Click a player, and it lies on the grass under his feet and turns with the play.', { follow: [1298, 554, 'Home', 1250], tool: 'ring', icon: '◎', name: 'Ring', clicks: [C], sec: 3.6 }),
  L('Version 5.0 has eleven ring designs, drawn in the perspective of the pitch. Pick one under style.', async c => {
    await clear(c); await clean(c, true); await c.seek(41); await c.picNow();
    const id = await at(c, 1015, 700); await c.ev(id => annAdd({ type: 'ring', tracks: [id], color: '#ffd23b' }), id); await c.ev(() => { const a = TR.anns[0]; a.t0 = 38; a.t1 = 60; Ann.sel = null; annSelect(null); });
    c.crop(await c.ev(() => { const r = annView.getBoundingClientRect(), k = r.width / 1920; return [r.left + (1015 - 330) * k, r.top + (690 - 200) * k, 660 * k, 363 * k]; }));
    const S = await c.ev(() => AP_RING_STYLES), cols = ['#ffd23b', '#3ef0ff', '#ffffff', '#ff8c1a'];
    for (let i = 0; i < S.length; i++) { await c.ev(([s, col]) => { const a = TR.anns[0]; a.color = col; a.opt = { style: s }; }, [S[i][0], cols[i % 4]]); await name(c, `${i + 1}/${S.length}`, S[i][1]); await c.ev(() => { const d = $('#edName'), r = annView.getBoundingClientRect(), k = r.width / 1920; d.style.left = r.left + 700 * k + 'px'; d.style.top = r.top + 805 * k + 'px'; d.style.transform = 'scale(.45)'; d.style.transformOrigin = '0 0'; }); await c.play(0.84, { from: 41 + i * 0.1 }); }
    await c.ev(() => { $('#edName').style.transform = ''; });
  }, { gap: 0.2 }),
  g('Spotlight. A beam from the ground to the top of the picture picks him out, and the rest goes darker.', { tool: 'spot', icon: '🔦', name: 'Spotlight', clicks: [C], sec: 4 }),
  g('Highlight draws a glowing outline round his body.', { follow: [1191, 515, 'Away', 800], tool: 'glow', icon: '🖍', name: 'Highlight', clicks: [D], opt: { color: '#3ef0ff' }, sec: 3.4 }),
  g('Magnifier. A glass beside him shows him close up while he moves.', { follow: [1298, 554, 'Home', 1250], tool: 'lens', icon: '🔍', name: 'Magnifier', clicks: [C], sec: 3.8 }),
  g('Tag puts a name, or any words you type, above him.', { follow: [1298, 554, 'Home', 1250], tool: 'label', icon: '🏷', name: 'Name tag', clicks: [C], ask: 'On the ball', sec: 3.2 }),
  g('New: the player card. His number, his name and his figures from your tags. For a run like this one it shows his speed, his top speed and his metres.', { follow: [1155, 470, 'Away', 1250], tool: 'card', icon: '🪪', name: 'Player card', t: 25.6, clicks: [[1155, 470, 'Away']], opt: { rows: 'run' }, sec: 4.6 }),
  g('Speed shows how fast he is running, live, in kilometres per hour.', { follow: [1155, 470, 'Away', 1250], tool: 'speed', icon: '⚡', name: 'Speed', t: 25.6, clicks: [[1155, 470, 'Away']], sec: 3.8 }),
  g('New: the trail. A ribbon on the grass shows where he has just been, with the metres he covered.', { follow: [1155, 470, 'Away', 1250], tool: 'trail', icon: '💫', name: 'Trail', t: 25.6, clicks: [[1155, 470, 'Away']], sec: 4.4 }),
  g('Run looks ahead: an arrow draws the path he is about to take.', { follow: [1155, 470, 'Away', 1250], tool: 'run', icon: '➜', name: 'Run', t: 25.4, clicks: [[1155, 470, 'Away']], opt: { color: '#ff8c1a' }, sec: 3.8 }),
  g('Ghost shows where he should be. Click him, then click the better position.', { follow: [1298, 554, 'Home', 1250], tool: 'ghost', icon: '👻', name: 'Ghost', clicks: [C, { px: [1120, 640] }], sec: 3.6 }),
  g('Vision is a cone from his eyes to whatever he is looking at.', { follow: [1298, 554, 'Home', 1250], tool: 'vision', icon: '👁', name: 'Vision', clicks: [C, { px: [1000, 420] }], sec: 3.6 }),
  g('And scanning sweeps over both shoulders and counts his checks.', { follow: [1298, 554, 'Home', 1250], tool: 'scan', icon: '👀', name: 'Scanning', clicks: [C, { px: [1000, 420] }], sec: 4.4 })
] };

const zoneDrag = [[700, 430], [900, 540], [1120, 650]];
const pitch = { dpr: 1.5, title: 'Graphics on the pitch', tag: 'Pitch graphics', sub: 'Arrows, areas and lines that lie on the grass', before: c => studio(c, T), after: done, lines: [
  g('Arrow. Drag from where to where: a pass, a run, a movement.', { tool: 'arrow', icon: '↗', name: 'Arrow', clicks: [{ drag: [[700, 640], [900, 560], [1150, 480]] }], opt: { color: '#ffffff' }, sec: 3 }, { card: true }),
  g('Under style, the same arrow can be curved, dashed, wavy, or fly through the air like this long ball.', { tool: 'arrow', icon: '↗', name: 'Arrow in the air', clicks: [{ drag: [[540, 480], [900, 420], [1385, 362]] }], opt: { lift: 8, color: '#ff4757' }, sec: 3.6 }),
  g('New: the pen. Hold the mouse and draw. Your line lies on the grass, in perspective.', { tool: 'pen', icon: '✏', name: 'Pen', clicks: [{ drag: [[620, 600], [700, 660], [800, 690], [900, 680], [990, 640], [1060, 590], [1110, 540]] }], sec: 3.2 }),
  g('Distance ties two players together and shows the metres between them, live.', { follow: [1298, 554, 'Home', 1250], tool: 'link', icon: '↔', name: 'Distance', clicks: [C, D], sec: 3.6 }),
  g('Line joins as many players as you like: click them one by one, then press Enter.', { tool: 'chain', icon: '〰', name: 'Line', clicks: [C, [991, 396, 'Home'], [1385, 360, 'Home']], enter: true, opt: { color: '#ff4757' }, sec: 3.4 }),
  g('Zone marks a space that stays on the grass when the camera moves.', { tool: 'zone', icon: '▭', name: 'Zone', clicks: [{ drag: zoneDrag }], ask: '', opt: { color: '#3ef0ff' }, sec: 3 }),
  L('There are eight shapes: rectangle, rounded box, circle, triangle, diamond, hexagon, polygon, and one you draw freely.', async c => {
    const drag = { drag: zoneDrag }; const Z = [['ellipse', '○', 'Circle', [drag], '#ffd23b'], ['tri', '△', 'Triangle', [{ px: [720, 620] }, { px: [930, 420] }, { px: [1120, 640] }], '#ff8c1a'], ['diamond', '◇', 'Diamond', [drag], '#2ecc71'], ['hex', '⬡', 'Hexagon', [drag], '#ff4fd8']];
    for (const [s, i, n, k, col] of Z) await G(c, { t: T, tool: 'zone', shape: s, icon: i, name: n, clicks: k, ask: '', opt: { color: col }, sec: 1 });
  }, { gap: 0.2 }),
  g('New: text painted on the grass. Click, type, and it stays where you put it.', { tool: 'gtext', icon: '🅰', name: 'Grass text', clicks: [{ px: [860, 700] }], ask: 'SPACE BEHIND', opt: { color: '#ffffff' }, sec: 3.4 }),
  g('Shape shades the block of a whole team, with its length and its width.', { tool: 'shape', icon: '⬚', name: 'Team shape', t: 41, clicks: [[1015, 690, 'Home']], opt: { color: '#2f9bff' }, sec: 3.6 }),
  g('Offside. Click a defender, and the line follows the second last man.', { tool: 'offside', icon: '📏', name: 'Offside line', clicks: [C], opt: { color: '#ffd23b' }, sec: 3.4 }),
  g('And the back line connects the last four defenders by itself, with the distance to their goal.', { tool: 'backline', icon: '🛡', name: 'Back line', t: 41, clicks: [[1015, 690, 'Home']], opt: { color: '#ff4757' }, sec: 4 })
] };

const analysis = { dpr: 1.5, title: 'Analysis graphics', tag: 'Analysis graphics', sub: 'Worked out in metres, from where the players stand', before: c => studio(c, T), after: done, lines: [
  g('These are measured from the tracking. Pass options: green lanes are open, amber is tight, red is cut out.', { follow: [1298, 554, 'Home', 1450], tool: 'passes', icon: '🔀', name: 'Pass options', clicks: [C], sec: 5 }, { card: true }),
  g('Pressure shows who is closing him down, how near they are, and how hot it is.', { follow: [1298, 554, 'Home', 1450], tool: 'pressure', icon: '🔥', name: 'Pressure', clicks: [C], sec: 4.2 }),
  g('Cover shadow: the space behind a presser where a pass cannot arrive.', { follow: [1298, 554, 'Home', 1450], tool: 'cover', icon: '🌓', name: 'Cover shadow', clicks: [D, C], sec: 4 }),
  g('Space control colours the pitch by who gets there first.', { tool: 'space', icon: '🧩', name: 'Space control', clicks: [{ px: [900, 640] }], sec: 3.8 }),
  g('New: units. The lines of a team are joined up, with its formation and the gaps between them.', { tool: 'units', icon: '☰', name: 'Units', t: 41, clicks: [[1015, 690, 'Home']], opt: { color: '#2f9bff', between: 'all' }, sec: 5 }),
  g('New: marking. Every attacker is tied to his nearest defender: marked, loose, or free.', { tool: 'marking', icon: '🤝', name: 'Marking', t: 45, clicks: [[1100, 690, 'Home']], sec: 5 }),
  L('New: packing. Click the passer and the receiver, and it counts the opponents that pass takes out of the game.', async c => {
    await c.seek(45); const [a, b] = await c.ev(() => { const t = video.currentTime, gx = annOwnGoal('Home', t) === 0 ? 0 : 105, A = TR.tracks.filter(k => k.kind === 'player' && k.team === 'Away').map(k => ({ k, p: annPos(k, t) })).filter(o => o.p && o.p.m && o.p.y < 0.9), s = A.sort((a, b) => Math.abs(b.p.m[0] - gx) - Math.abs(a.p.m[0] - gx)); return [s[1], s[s.length - 2]].map(o => [o.p.x * 1920, o.p.y * 1080, 'Away']); });
    await G(c, { t: 45, tool: 'packing', icon: '📦', name: 'Packing', clicks: [a, b], sec: 4.6 });
  }, { gap: 0.35 }),
  g('And the heat map, now with smooth edges: where a player, or a whole team, has been.', { tool: 'heat', icon: '🌡', name: 'Heat map', t: 33.4, clicks: [[1100, 500, 'Away']], opt: { who: 'team' }, sec: 4.4 }),
  g('Shot angle: the distance, his angle to the posts, and how much of the goal is blocked.', { tool: 'shot', icon: '🥅', name: 'Shot angle', t: 322.6, clicks: [[700, 480, 'Home']], follow: [700, 480, 'Home', 1300], sec: 4.6 }),
  g('Free kick: the nine metre circle, the wall, and the angle to the goal. Click where the ball lies.', { tool: 'freekick', icon: '🧱', name: 'Free kick', t: 419.6, clicks: [{ px: [842, 764] }], opt: { wall: 2 }, sec: 4.4 }, { say: 'Free kick: the nine metre circle, the wall, and the angle to the goal. Click where the ball lies.' }),
  g('The grid shows thirds, five lanes with the half-spaces, or eighteen zones.', { tool: 'pitch', icon: '▦', name: 'Pitch grid', clicks: [{ px: [900, 640] }], sec: 4 }),
  g('And the ball trail lets the ball leave a glowing line behind it.', { tool: 'balltrail', icon: '☄', name: 'Ball trail', t: 28.4, clicks: [{ px: [900, 640] }], sec: 4.4 })
] };

const tv = { dpr: 1.5, title: 'TV graphics', tag: 'TV graphics', sub: 'Scoreboard, stats, line-ups, freeze and slow motion', before: c => studio(c, T), after: done, lines: [
  g('The scoreboard has the match clock and stays for the whole video. The score comes from your goal tags, or you type it.', { tool: 'score', icon: '🆚', name: 'Scoreboard', clicks: [], opt: { text: '1-0', at: 'tr' }, box: [1500, 300, 1200], sec: 4.4 }, { card: true }),
  g('Match stats: bars and numbers for both teams, counted from your tags.', { tool: 'stats', icon: '📊', name: 'Match stats', t: 64, clicks: [], opt: { text: '1-0', upto: 'all' }, sec: 4.6 }),
  g('Line-up: the starting eleven on a little pitch, from the squad you entered.', { tool: 'lineup', icon: '👥', name: 'Line-up', t: 17.2, clicks: [], opt: { side: 'centre' }, sec: 4.4 }),
  g('Caption: a title and a smaller line at the bottom of the picture.', { tool: 'caption', icon: '🅃', name: 'Caption', clicks: [{ px: [960, 900] }], ask: 'Build-up | Liverpool press high', top: true, sec: 3.4 }),
  g('Timer counts the seconds against a target, for example five seconds to win the ball back.', { tool: 'timer', icon: '⏱', name: 'Timer', clicks: [{ px: [1650, 170] }], ask: 'Counter-press', sec: 5 }),
  g('Zoom moves the picture in on a player, follows him, and goes back out.', { tool: 'zoom', icon: '🎥', name: 'Zoom', clicks: [C], opt: { t1: T + 4.4 }, sec: 4.6 }),
  L('New: freeze. The video stops at this moment, the graphics build up one after another, and then the match goes on.', async c => {
    await clear(c); await clean(c, false); await c.seek(41); await desk(c); await c.ev(() => { annPage('tv'); const id = TR.tracks; annAdd({ type: 'units', team: 'Home', tracks: [], color: '#2f9bff', opt: { between: 'first' } }); });
    await c.clickSel('#annBar [data-ann="stop"]'); await c.ev(() => { TR.anns.find(a => a.type === 'stop').hold = 4.6; TR.anns.forEach(a => { if (a.type !== 'stop') a.t1 = 43; }); annSelect(null); annChanged(); });
    await c.cursorOff(); await clean(c, true); await name(c, '⏸', 'Freeze'); await c.cropPic('pic'); await shown(c, 40, 42.8); await name(c, '', '');
  }, { gap: 0.35 }),
  L('And slow motion: from here to there, at half speed or any other. Both work while you watch, and in the videos you export.', async c => {
    await clear(c); await clean(c, false); await c.seek(25.6); await desk(c); await c.clickSel('#annBar [data-ann="slow"]');
    const id = await at(c, 1155, 470, 'Away'); await c.ev(id => { const a = TR.anns.find(a => a.type === 'slow'); a.t0 = 25.6; a.t1 = 28.2; TR.anns.push({ id: uid(), type: 'trail', tracks: [id], text: '', color: '#ffd23b', t0: 25.3, t1: 29 }); annSelect(null); annChanged(); }, id);
    await c.cursorOff(); await clean(c, true); await name(c, '🐌', 'Slow motion'); await c.picNow(); c.state.chipUp = false; c.crop(region(c, [1200, 480, 1250])(1)); await shown(c, 25, 28.8); await name(c, '', '');
  })
] };
module.exports = { player, pitch, analysis, tv };
