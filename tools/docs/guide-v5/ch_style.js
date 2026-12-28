// The ⚙ style of a graphic: what can be changed afterwards. The graphic is there, its style panel is opened by a click, the
// options are chosen in it, then the video plays with it.
'use strict';
const { L, F, playG, studio, name, clean, clear, at, px, desk, hold } = require('./common.js');
const T = 27.4, C = [1298, 554, 'Home'], D = [1191, 515, 'Away'];
const done = async c => { await clear(c); await clean(c, false); await name(c, '', ''); await c.ev(() => { $('#annPop').classList.add('hidden'); Ann.on && annClose(); }); c.crop('full'); };
// make: the graphics on the picture (made by the script), the last one selected; its style opened with the button
async function start(c, t, page, make, arg) {
  await clear(c); await clean(c, false); await name(c, '', ''); await c.seek(t); await c.wait(150);
  await c.ev(p => { $('#annPop').classList.add('hidden'); annPage(p); }, page);
  await c.ev(make, arg); await c.ev(() => { const L = TR.anns; annSelect(L[L.length - 1].id); }); await c.wait(150); await desk(c); await hold(c, 0.3);
  await c.clickSel('#annSelStyle'); await c.wait(200); await hold(c, 0.4);
}
const set = async (c, k, v) => typeof v === 'boolean' ? c.check(`#annPop [data-aopt="${k}"]`, v) : c.select(`#annPop [data-aopt="${k}"]`, String(v));
const play = async (c, g) => { await c.ev(() => { $('#annPop').classList.add('hidden'); annSelect(null); }); await playG(c, g); };
const add = a => { TR.anns.push(Object.assign({ id: uid(), tracks: [], text: '', color: '#ffd23b', t0: video.currentTime - 0.001, t1: video.currentTime + 6 }, a)); annChanged(); };
module.exports = { title: 'The look of a graphic', tag: 'Style', sub: 'Every graphic can be changed afterwards', dpr: 1.5, before: async c => { await studio(c, T); await c.ev(`window.__add = ${add.toString()}`); }, after: done, lines: [
  L('Every graphic has its own look. Click it to select it, and press style.', async c => { await clear(c); await c.seek(T); const id = await at(c, ...C); await start(c, T, 'player', id => __add({ type: 'ring', tracks: [id] }), id); }, { card: true, gap: 0.5 }),
  L('For a ring: the design, a second colour, the size, and the shape: circle, square, diamond, triangle or hexagon.', async c => { await set(c, 'style', 'radar').catch(() => {}); await set(c, 'shape', 'hex'); await set(c, 'size', 1.3); }, { gap: 0.4 }),
  L('Over his head he can carry his name, his number, or a marker.', async c => { await set(c, 'shape', 'circle'); await set(c, 'pointer', 'arrow'); await play(c, { t: T, icon: '◎', name: 'Ring with a marker', sec: 3, follow: [...C, 1100] }); }, { gap: 0.3 }),
  L('Highlight can colour the whole player in.', async c => { await clear(c); await c.seek(T); const id = await at(c, ...D); await start(c, T, 'player', id => __add({ type: 'glow', tracks: [id], color: '#3ef0ff' }), id); await set(c, 'tint', true); await play(c, { t: T, icon: '🖍', name: 'Highlight, coloured in', sec: 2.4, follow: [...D, 800] }); }, { gap: 0.3 }),
  L('An arrow can be dashed, double, curved, or wavy for a dribble, with its length in metres.', async c => {
    await clear(c); await c.seek(T); const P = await c.ev(() => [[700, 640], [1150, 480]].map(([x, y]) => ({ m: toPitch(video.currentTime, x / 1920, y / 1080) })));
    await start(c, T, 'pitch', P => __add({ type: 'arrow', pts: P, color: '#ffffff' }), P); await set(c, 'style', 'dashed'); await set(c, 'style', 'wavy'); await set(c, 'curve', 0.3); await set(c, 'meters', true); await play(c, { t: T, icon: '↗', name: 'Wavy arrow', sec: 2 }); }, { gap: 0.3 }),
  L('Vision can show his blind side, the space behind his back that he cannot see.', async c => { await clear(c); await c.seek(T); const id = await at(c, ...C); await start(c, T, 'player', id => __add({ type: 'vision', tracks: [id], pt: { m: toPitch(video.currentTime, 1000 / 1920, 420 / 1080) } }), id); await set(c, 'blind', true); await play(c, { t: T, icon: '👁', name: 'Blind side', sec: 2.8, follow: [...C, 1350] }); }, { gap: 0.3 }),
  L('A zone can have a wall of light, show its size in metres, and turn the rest of the picture grey.', async c => { await clear(c); await c.seek(T); const z = await c.ev(() => { const t = video.currentTime, a = toPitch(t, 700 / 1920, 430 / 1080), b = toPitch(t, 1120 / 1920, 650 / 1080); return [a[0], a[1], b[0], b[1]]; });
    await start(c, T, 'pitch', z => __add({ type: 'zone', zone: z, color: '#3ef0ff' }), z); await set(c, 'wall', true); await set(c, 'lengths', true); await set(c, 'focus', true); await play(c, { t: T, icon: '▭', name: 'Zone with a wall', sec: 2.2 }); }, { gap: 0.3 }),
  L('It can also count the players inside it, for each team, live.', async c => { await clear(c); await c.seek(41); const z = await c.ev(() => { const t = 41, a = toPitch(t, 760 / 1920, 430 / 1080), b = toPitch(t, 1420 / 1920, 760 / 1080); return [a[0], a[1], b[0], b[1]]; });
    await start(c, 41, 'pitch', z => __add({ type: 'zone', shape: 'ellipse', zone: z, color: '#ffd23b' }), z); await set(c, 'count', true); await play(c, { t: 41, icon: '○', name: 'Players inside', sec: 3 }); }, { gap: 0.3 }),
  L('Pass options can show only the best one.', async c => { await clear(c); await c.seek(T); const id = await at(c, ...C); await start(c, T, 'team', id => __add({ type: 'passes', tracks: [id] }), id); await set(c, 'show', 'best'); await play(c, { t: T, icon: '🔀', name: 'Best option only', sec: 2.8, follow: [...C, 1500] }); }, { gap: 0.3 }),
  L('The grid can become eighteen zones, with zone fourteen lit up.', async c => { await start(c, T, 'team', () => __add({ type: 'pitch', team: 'Away' })); await set(c, 'grid', 'zones18'); await set(c, 'hi', 'zone14'); await play(c, { t: T, icon: '▦', name: '18 zones', sec: 3 }); }, { gap: 0.3 }),
  L('The timer counts up or down, to three, five, six, eight or ten seconds.', async c => { await start(c, T, 'tv', () => __add({ type: 'timer', pos: [0.86, 0.17], text: 'Counter-press' })); await set(c, 'dir', 'down'); await play(c, { t: T, icon: '⏱', name: 'Timer counting down', sec: 3 }); }, { gap: 0.3 }),
  L('And the numbers on a card or a board can count the tags up to this moment, or of the whole match.', async c => { await start(c, 64, 'tv', () => __add({ type: 'stats', text: '1-0' })); await set(c, 'upto', 'all'); await set(c, 'side', 'right'); await hold(c, 1.6); }, { gap: 0.3 }),
  L('The bar at the bottom moves the start and the end, makes it a second longer or shorter, changes the text, and deletes it.', async c => { await c.ev(() => { $('#annPop').classList.add('hidden'); }); for (const s of ['#annSelStart', '#annSelLong', '#annSelText', '#annSelDel']) if (await c.box(s)) await c.hl(s, F(1.3), '', { dim: false }); }, { gap: 0.4 }),
  L('Put several together, and one picture tells the whole idea.', async c => { await clear(c); await clean(c, false); await c.seek(T); const a = await at(c, ...C), b = await at(c, ...D);
    await c.ev(([a, b]) => { const t = video.currentTime - 0.001; [{ type: 'ring', tracks: [a], color: '#ffffff', opt: { style: 'way' } }, { type: 'trail', tracks: [b] }, { type: 'link', tracks: [a, b], color: '#3ef0ff' }, { type: 'caption', text: 'Pressing | The distance closes in seconds' }].forEach((x, i) => TR.anns.push(Object.assign({ id: uid(), tracks: [], text: '', color: '#ffd23b', t0: t + i * 0.35, t1: t + 7 }, x))); annChanged(); }, [a, b]);
    await play(c, { t: T, icon: '', name: '', sec: 5 }); }, { gap: 0.6 })
] };
