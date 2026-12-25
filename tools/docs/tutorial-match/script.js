// "TACTIQ ANALYST – the complete guide" on Chelsea v Liverpool: the chapters in order, the same as ../tutorial-full.
// Every line has the English narration and caption (en; "say" when it is spoken differently) and what happens on the
// screen meanwhile (act). The chapters of the 4.0 – 4.3 film (ch_v4.js) are used for the code window, the graphics, the
// 3D stadium and the tactic board, with their first lines reworded for a guide of the whole app (their Bengali lines are
// not used). At the end, the whole clip in numbers (ch_e.js).
'use strict';
const { ensureTracking, teams, sideNormal, M } = require('./common.js');
// the Chelsea goalkeeper's track is number one (see ch_c.js, checking the tracks)
const keeperIsOne = c => c.ev(t => { const p = config.players.find(p => (p.team || 'Home') === 'Home' && String(p.num) === '1'); const k = TR.tracks.find(tk => tk.team === 'Home' && /^GK$/i.test(tk.label || '') && annPos(tk, t)); if (p && k && !TR.tracks.some(tk => tk.playerId === p.id)) { k.playerId = p.id; renderAll(); } }, M.T0);
const A = require('./ch_a.js'), B = require('./ch_b.js'), C = require('./ch_c.js'), D = require('./ch_d.js'), E = require('./ch_e.js');
const V4 = require('./ch_v4.js');

// a chapter of the 4.x film: the state it needs first (tracking, team names), new wording where it said "new"
function v4(i, o = {}) {
  const ch = Object.assign({}, V4[i]);
  const before = ch.before;
  ch.before = async c => { await ensureTracking(c); await teams(c); await keeperIsOne(c); await sideNormal(c); if (before) await before(c); };
  const after = ch.after; ch.after = async c => { if (after) await after(c); await sideNormal(c); };
  ch.lines = ch.lines.map((l, j) => { const n = Object.assign({}, l); delete n.bn; if (o.lines && o.lines[j]) { n.en = o.lines[j]; delete n.say; } return n; });
  if (o.title) ch.title = o.title;
  ch.sub = o.sub || '';
  return ch;
}
const byTitle = (list, t) => list.find(c => c.title === t);

const CH = [
  ...A,                                                    // welcome … tags, codes and labels
  v4(7, { sub: 'Your own layout of big buttons', lines: { 0: 'The code window works like Sportscode: your own layout of big buttons for tagging.' } }),
  v4(8, { sub: 'The buttons on one screen, the video on the other' }),
  v4(9, { sub: 'Move, resize, colour, new codes and links' }),
  v4(10, { sub: 'One for the match, one for set pieces' }),
  ...B,                                                    // typing … the match report and exports
  ...C.slice(0, 7),                                        // settings … TV footage
  v4(4, { sub: 'Only the players you need', lines: { 0: 'You do not always need everyone tracked. The AI can also track only the players you choose.' } }),
  ...C.slice(7, 9),                                        // the 2D pitch, the 3D view
  v4(3, { title: 'The 3D stadium', sub: 'The look of the 3D view and the 2D pitch', lines: { 0: 'The 3D view is a stadium at night: mowed grass, LED boards with the team names, stands, floodlights, and soft shadows.' } }),
  ...C.slice(9),                                           // positions, season
  D[0],                                                    // animated graphics: the palette
  v4(2, { sub: 'Rings, spotlights, tags, lines, zones, arrows, offside, captions', lines: { 0: 'The graphics look like a TV broadcast: thin glossy plates on the grass, with light and shadow.' } }),
  D[1],                                                    // more player graphics
  v4(5, { sub: 'Vision, scanning, passes, pressure, shadow, space, shot, free kick, grid, timer', lines: { 0: 'The analysis graphics are worked out from where the players are.' } }),
  v4(6, { sub: 'Circles, triangles, polygons, and players inside', lines: { 0: 'Zones can be any shape, and they can count the players inside.', 5: 'Players inside counts the players of each team standing in the zone, live, as they move in and out.' } }),
  v4(1, { sub: 'Any moment of the video as an animated board' }),
  ...D.slice(2, -1),                                       // live … saving, backups and help
  ...E,                                                    // the whole clip in numbers
  D[D.length - 1]                                          // the end
];

// the list of chapters on the welcome card, from the chapters themselves
const welcome = CH[0], card = welcome.lines.find(l => l.card && l.card[0] === 'THE CHAPTERS');
if (card) card.card = card.card.slice(0, 3).concat([CH.slice(1, -1).map((c, i) => [String(i + 1), c.title, ''])]);
module.exports = CH;
