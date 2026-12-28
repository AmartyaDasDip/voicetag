// "TACTIQ ANALYST 5.0 – the complete guide": every feature in one long film, on Chelsea v Liverpool. The chapters of the
// 4.4 guide (../tutorial-match), corrected for 5.0, and the chapters of the 5.0 editorial (../tutorial-v5) with more detail,
// each at its place. Chapters marked own: true open the tracked 5.0 project themselves (common.js open): film them in runs of
// their own, not mixed with the others.
'use strict';
const TEAMS = require('../tutorial-match/match.js').TEAMS; TEAMS.home.color = '#1d5fd1'; TEAMS.away.color = '#d3213f';   // the clubs' colours
const { L, F, hold, click, open, zoomDlg, zoomRight, closeDlg, into, at, put, big, bigOff, clear, shown, clean, tab, desk } = require('./common.js');
const OLD = require('../tutorial-match/script.js'), NEW = require('../tutorial-v5/script.js'), STYLE = require('./ch_style.js');
const old = (t, lines = {}, o = {}) => { const ch = OLD.find(c => c.title === t); if (!ch) throw new Error('no chapter ' + t); const r = Object.assign({}, ch, o); r.lines = ch.lines.map((l, i) => { if (!(i in lines) && !(o.acts && i in o.acts)) return l; if (!(i in lines)) return Object.assign({}, l, { act: o.acts[i] }); const n = Object.assign({}, l, { en: lines[i] }, o.acts && i in o.acts ? { act: o.acts[i] } : {}); delete n.say; delete n.cap; return n; }); if (o.pre) r.before = async c => { await ch.before(c); await o.pre(c); }; return r; };
const nw = (t, o = {}) => { const ch = NEW.find(c => c.title === t); if (!ch) throw new Error('no chapter ' + t); return Object.assign({}, ch, { own: true }, o); };
const insert = (ch, i, ...l) => { ch.lines = ch.lines.slice(); ch.lines.splice(i, 0, ...l); return ch; };

const show = insert(nw('Show mode', { tag: 'Show mode' }), 9,
  L('How long a graphic stays is up to you: three, six or twelve seconds, or until you clear it.', async c => { await c.hl('#showDock [data-ss="stay"]', F(3), '', { dim: false }); }),
  L('The keys are quicker still: one to nine are the tools, W is Auto, L the laser, Z takes the last one back, C clears, and H hides the dock.', async c => { await c.hl('#showDock .stools', F(4), '', { dim: false }); await c.key('Z', 'z'); await c.key('C', 'c'); }));
const matrix = nw('Matrix and sequences');
insert(matrix, 1, L('Show them as numbers, as a success rate, as time, or per ninety minutes. Filter by team, code, half, or minutes.', async c => { await c.select('[data-mx="val"]', 'pct'); await hold(c, 1.4); await c.select('[data-mx="val"]', 'count'); }));
insert(matrix, matrix.lines.length, L('Or turn the question round, and look at the times it did not happen. Often that is where the lesson is.', async c => { await c.ev(() => { document.querySelectorAll('[name=mxnot]')[1].id = 'mxNo'; }); await click(c, '#mxNo', 1.5); }));
const moments = insert(nw('What stands out'), 4, L('You decide how much room counts as free, and how wide a gap must be.', async c => { await c.hl('#mmFree', F(1.8), 'Free from'); await c.hl('#mmGap', F(1.6), 'Gap from'); }));
const end = nw('The end'); end.lines = [
  Object.assign({}, end.lines[0], { en: 'That is the whole of TACTIQ ANALYST 5.0, from the first tag to the finished programme.' }),
  Object.assign({}, end.lines[1], { en: 'Start with a short clip: tag a few passes and shots, make a playlist, and try a graphic. Enjoy your analysis!' })];

// the welcome with pictures: what the app does, shown while it is said (the tracked project is open)
const welcome = old('Welcome', { 0: 'Welcome to TACTIQ ANALYST 5.0. This is the complete guide: every feature of the app, step by step, from your first project to presenting your analysis.', 3: 'With tracking it also knows where every player is. Then you can draw on the pitch like on TV, find the key moments, measure distances, and watch the game in 2D and 3D.' }, { own: true, dpr: 1.5, before: async c => { await open(c); await bigOff(c); await clear(c); await c.ev(() => { Ann.on && annClose(); $('[data-tab=code]').click(); }); await c.seek(26); c.crop('full'); }, after: async c => { await bigOff(c); }, acts: {
  1: async c => { await tab(c, 'code'); await c.play(7, { from: 26, ann: false, cw: true }); },
  2: async c => { await tab(c, 'playlist'); await hold(c, 1.4); await tab(c, 'summary'); await hold(c, 1.4); await tab(c, 'maps'); await hold(c, 1.6); },
  3: async c => { await big(c); await c.seek(27.4); const r = await at(c, 1190, 485, 'Away'); await put(c, [{ type: 'trail', tracks: [r], t0: 25.4, t1: 30 }, { type: 'card', tracks: [r], t0: 26, t1: 30, opt: { rows: 'run', ring: 'none' } }]); await c.play(4.6, { from: 25.2 });
    await c.ev(() => { TR.anns = []; }); await put(c, [{ type: 'stop', t0: 41, t1: 41.2, hold: 5.4 }, { type: 'units', team: 'Home', t0: 41, t1: 43, color: '#2f9bff', opt: { between: 'all' } }]); await shown(c, 40.6, 41.6); },
  4: async c => { await bigOff(c); await c.ev(() => { TR.anns = []; Ann.on && annClose(); paintAnnotations(); }); await c.seek(41); c.crop('full'); await c.hl('#btnLive', F(3.4), 'Live'); },
  5: async c => { await c.cropPic('pic'); await clean(c, true); await c.ev(() => { TR.settings.overlay = true; TR.on = true; paintTracking(true); }); await c.play(8.5, { from: 45, track: true }); await c.ev(() => { TR.settings.overlay = false; TR.on = false; paintTracking(true); }); await clean(c, false); },
  6: async c => { await big(c); await c.seek(33.5); const r = await at(c, 1100, 500, 'Away'); await put(c, [{ type: 'heat', tracks: [r], t0: 33.4, t1: 42, opt: { who: 'team' } }]); await c.play(7, { from: 33.4 }); await c.ev(() => { TR.anns = []; }); } } });

// Stats: 5.0 has the charts on top, so the table asked for is scrolled to the top of the panel (after a list above it was used too)
const sec = async (c, sel, n) => { await c.ev(s => { const e = document.querySelector(s); let h = e; while (h && !/^H4$/.test(h.tagName)) h = h.previousElementSibling || h.parentElement; (h || e).scrollIntoView({ block: 'start' }); }, sel); await c.wait(250); if (n) await zoomRight(c, null, n); await hold(c, 0.3); };
const team = async (c, v) => { await c.select('#sumTeam', v); await sec(c, '#sumTable'); };
const box = async (c, sel, t, l) => { await sec(c, sel); await c.hl(sel, F(t), l); };
const STATS = { acts: {
  0: async c => { await c.ev(() => $('#storyBox').scrollIntoView({ block: 'end' })); await c.ev(() => $('#sumTeam').scrollIntoView({ block: 'center' })); await zoomRight(c); await hold(c, 3.4); await sec(c, '#sumTable'); },
  1: async c => { await team(c, ''); await hold(c, 1); await team(c, 'Home'); }, 2: async c => { await box(c, '#sumTable', 4.6, 'Players × codes'); }, 3: async c => { await sec(c, '#sumTable'); }, 4: async c => { await sec(c, '#sumTable'); },
  5: async c => { await team(c, ''); }, 6: async c => { await c.check('#sumPer90', true); await sec(c, '#sumTable'); await hold(c, 2.6); await c.check('#sumPer90', false); await c.select('#sumTeam', 'Home'); await sec(c, '#sumTable'); },
  7: async c => { await box(c, '#kpiTable', 2.4, 'KPIs'); }, 8: async c => { await sec(c, '#kpiTable'); }, 9: async c => { await sec(c, '#halfTable'); await zoomRight(c, '#halfTable', 8); await c.hl('#halfTable', F(2), '1st v 2nd half'); }, 10: async c => { await sec(c, '#durTable'); await zoomRight(c, '#durTable', 8); await c.hl('#durTable', F(3), 'Phases'); }, 11: async c => { await zoomRight(c, '#possBox', 6); await c.hl('#possBox', F(3), 'Ball possession'); } } };

const CH = [
  welcome,
  old('The start screen and a new project'),
  old('The main window', { 3: 'A project has one match video. Open another, and the app asks whether it is the same match or a new one.', 14: 'Then the tools: draw on a picture, Show mode, the animated graphics, a screenshot, and full screen.', 20: 'On the right are the tabs: Code, Events, Playlist, Stats, Matrix, Track, Maps, Positions, Season, Voice log and Help. We go through all of them.' }),
  old('Watching the video'), old('Setting up the match'), old('Tags, codes and labels'),
  old('The code window'), old('On a second monitor'), old('Editing the code window'), old('Several code windows'),
  old('Typing commands'), old('Tagging by voice'), old('Changing tags', { 1: 'Every tag is listed in the Events tab, in the order of the match.' }, { acts: {
    5: async c => { await click(c, '#evTable tbody tr:nth-child(2) [data-edit]', 0.4); await c.waitFor(() => Dlg.isOpen(), 3000); await zoomDlg(c); await hold(c, 1); },
    6: async c => { await hold(c, 1); },
    7: async c => { await hold(c, 5); await closeDlg(c); await zoomRight(c); } } }), old('Clips and playlists'),
  old('Exporting videos', { 3: 'Title card puts an animated card with the code, the player and the time before every clip.' }),
  nw('Title cards and export', { title: 'Title cards and sweeps' }),
  old('Drawing and screenshots'), old('Statistics', { 0: 'The Stats tab adds everything up. At the top are the new charts, which have their own chapter next.' }, STATS),
  nw('Momentum, chances, player reports'), matrix, old('Maps'), old('The match report and exports'), old('Settings'),
  old('Calibrating the pitch'), old('AI tracking', { 12: 'Who is who is sorted out for you: both teams, measured against the grass around each player, the goalkeepers, and the referee, while coaches, substitutes and ball boys are left out.' }),
  old('Checking and correcting tracks'), old('Tracking by hand'), old('The ball'), old('TV footage'), old('Tracking the players you choose'),
  old('The 2D pitch'), old('The 3D view'), old('The 3D stadium'), old('Positions'), old('Season'),
  old('Animated graphics', { 1: 'The palette opens on the left; drag its title to move it. It has four pages: player, pitch, analysis and TV, and the colours below.' }),
  nw('Graphics on a player'), nw('Graphics on the pitch'),
  old('Zone shapes', { 1: 'The shapes have their own row on the pitch page: rectangle, rounded box, circle, triangle, diamond, hexagon, polygon, and free.' }, { title: 'Zones in detail', pre: async c => { await c.ev(() => annPage('pitch')); if (!c.zoom0) { c.zoom0 = c.zoom; c.zoom = (n, k) => n === 'wide' ? desk(c, k || 12) : c.zoom0(n, k); } await desk(c); }, after: async c => { if (c.zoom0) { c.zoom = c.zoom0; c.zoom0 = null; } await c.ev(() => { TR.anns = []; $('#annPop').classList.add('hidden'); Ann.on && annClose(); annChanged(); }); } }),
  nw('Analysis graphics'), nw('TV graphics'), Object.assign({ own: true }, STYLE),
  old('Tactic board'), moments, show,
  old('Live: the clock and Sync'), old('Live capture: getting ready'), old('Live capture: during the match'), old('Live capture: the end'),
  old('Saving, backups and help', { 0: 'Your project saves itself every minute, and again when you close it. Control S saves it at once.' }),
  nw('Better underneath', { title: 'Teams, saving, a second video' }),
  old('The whole clip in numbers'), end
];
{ const i = CH[0].lines.findIndex(l => l.card && /version 4\.4/.test(l.card[2] || '')); CH[0].lines[i] = Object.assign({}, CH[0].lines[i], { card: ['THE COMPLETE GUIDE', 'TACTIQ ANALYST 5.0', 'Every feature, step by step'] }); }
const card = CH[0].lines.map(l => l.card).find(k => k && k[0] === 'THE CHAPTERS');
if (card) { const i = CH[0].lines.findIndex(l => l.card === card); CH[0].lines[i] = Object.assign({}, CH[0].lines[i], { card: card.slice(0, 3).concat([CH.slice(1, -1).map((c, i) => [String(i + 1), c.title, ''])]) }); }
CH.brand = 'THE COMPLETE GUIDE · 5.0';
module.exports = CH;
if (require.main === module) { const own = CH.map((c, i) => c.own ? i : -1).filter(i => i >= 0); CH.forEach((c, i) => console.log(i, c.own ? '*' : ' ', c.title, c.lines.length)); console.log('own:', own.join(',')); console.log('others:', CH.map((c, i) => i).filter(i => !own.includes(i)).join(',')); }
