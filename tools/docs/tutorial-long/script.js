// The long tutorial: chapters → lines. Every line has the English narration (en; "say" when it is spoken differently),
// its Bengali subtitle (bn) and what happens on the screen while it is spoken (act).
'use strict';
const path = require('path'), fs = require('fs');
const CAL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'clip0-calibration.json'), 'utf8')).H;
const S = (en, bn, act, o = {}) => Object.assign({ en, bn, act }, o);

// ---------------------------------------------------------------- shared helpers
async function makeProject(c, film) {
  const dir = path.join(c.WORK, 'projects'); fs.mkdirSync(dir, { recursive: true });
  const vid = path.join(c.WORK, 'Spain v England.mp4'); if (!fs.existsSync(vid)) fs.symlinkSync(c.CLIP, vid);
  await c.page.click('#dNew'); await c.wait(400);
  await c.page.fill('#pfName', 'Spain v England'); await c.page.fill('#pfHome', 'Spain'); await c.page.fill('#pfAway', 'England');
  await c.ev(() => { $('#pfHomeC').value = '#e03131'; $('#pfAwayC').value = '#f1f3f5'; $('#pfComp').value = 'Nations League'; });
  await c.open(dir); await c.page.click('#pfDirBtn'); await c.wait(200);
  await c.open(vid); await c.page.click('#pfVidBtn'); await c.wait(300);
  await c.page.click('#dlgFoot .primary');
  await c.waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000);
  await c.seek(3);
}
const TAGS = [[2, 'four pass successful'], [9, 'ten line breaking pass successful'], [13.5, 'nine shot on target'], [18, 'six tackle won'], [24, 'eight pass successful'], [30, 'eleven cross successful']];
async function quickTags(c) { for (const [t, s] of TAGS) { await c.seek(t); await c.page.fill('#cmdInput', s); await c.page.keyboard.press('Enter'); await c.wait(200); } }
async function calibrate(c) {
  await c.ev(({ H }) => {
    const Hi = inv3(H), pit = [[52.5, 0], [52.5, 68], [52.5, 24.85], [52.5, 43.15], [88.5, 13.84], [105, 0]];
    TR.cals.push({ id: 'c1', t: 0, type: 'hom', points: pit.map((p, i) => { const r = applyH(Hi, p[0], p[1]); return { lm: 'x' + i, img: [r[0], r[1]], pitch: p }; }), H, blend: false, w: 1920, h: 1080 });
    dataChanged && dataChanged(); renderTrackTab && renderTrackTab();
  }, { H: CAL });
}
// tracks from the AI boxes of this picture (quick set-up when the AI chapter is skipped)
async function quickTracks(c) {
  await c.seek(3); await c.wait(600);
  await c.ev(() => { annOpen(); annSetTool('ring'); });
  await c.waitFor(() => pickBoxes().length > 10, 60000);
  await c.ev(() => {
    const boxes = pickBoxes().slice().filter(b => b.y > 0.15 && b.y < 0.9);
    boxes.forEach(b => { const tm = pickTeamGuess(b.shirt); const tk = newTrack({ team: tm === 'Neutral' ? 'Away' : tm, label: '' }); const [x, y] = pickFeet(b); for (let s = 2; s <= 12; s += 0.5) setPoint(tk, s, { x, y, src: 'ai' }); });
    annSetTool(null); annClose(); renderAll();
  });
}
// players of a team on the screen now: [{ id, sx, sy, X, Y }] sorted from left to right
const players = (c, team) => c.ev(team => {
  const t = video.currentTime, r = [annView, trackView, video].map(e => e.getBoundingClientRect()).find(q => q.width);
  return TR.tracks.filter(k => k.kind === 'player' && (!team || k.team === team)).map(k => { const p = annPos(k, t); return p && p.m ? { id: k.id, sx: r.left + p.x * r.width, sy: r.top + p.y * r.height, X: p.m[0], Y: p.m[1], y: p.y } : null; })
    .filter(p => p && p.y > 0.12 && p.y < 0.92 && p.sx > r.left + 230 && p.sx < r.right - 20).sort((a, b) => a.sx - b.sx);
}, team);
async function clickPlayer(c, p) { await c.clickAt(p.sx, p.sy - 13, { after: 400 }); }
async function answer(c, text) {
  if (!(await c.waitFor(() => Dlg.isOpen(), 4000))) return;
  await c.wait(300);
  if (text) { const r = await c.box('#dlgBody input'); if (r) await c.clickAt(r.x + 40, r.y + r.h / 2); await c.page.keyboard.press('Control+a'); await c.page.keyboard.type(text, { delay: 65 }); await c.wait(300); }
  await c.click('#dlgFoot .primary');
}
const union = (c, sels) => c.ev(sels => { let a = null; sels.forEach(s => { const e = document.querySelector(s); if (!e) return; const r = e.getBoundingClientRect(); if (!r.width) return; a = a ? { x: Math.min(a.x, r.left), y: Math.min(a.y, r.top), r: Math.max(a.r, r.right), b: Math.max(a.b, r.bottom) } : { x: r.left, y: r.top, r: r.right, b: r.bottom }; }); return a && { x: a.x, y: a.y, w: a.r - a.x, h: a.b - a.y }; }, sels);
const hlU = async (c, sels, label, ms) => c.hl(await union(c, sels), label, ms);
// the annotation demos all happen on the picture at 3 s: if a click started the video, go back
const still = async c => { await c.ev(() => { if (!video.paused) video.pause(); if (Math.abs(video.currentTime - 3) > 0.15) video.currentTime = 3; }); await c.wait(150); };
const trackingOff = c => c.ev(() => { const b = $('#tkToggle'); if (b && /ON/.test(b.textContent)) b.click(); });
const tab = (c, t) => c.click(`[data-tab="${t}"]`, { after: 450 });
const typeCmd = async (c, text) => { await c.click('#cmdInput'); await c.page.keyboard.type(text, { delay: 60 }); await c.wait(350); await c.key('Enter'); await c.wait(200); console.log('  typed “' + text + '” → ' + await c.ev(() => ($('#toast') && $('#toast').textContent || '').trim().slice(0, 120))); };
const scrollRight = (c, y) => c.ev(y => { const el = [...document.querySelectorAll('#right .tabpane, #right [id^="tab-"]')].find(e => e.offsetParent !== null); if (el) el.scrollTo({ top: y, behavior: 'smooth' }); }, y);

// ---------------------------------------------------------------- chapters
module.exports = [
{ title: 'Welcome', bn: 'স্বাগতম', lines: [
  S('Welcome to TACTIQ ANALYST. In this tutorial we go through the whole app, step by step: from your first project to tracking players and broadcast-style graphics.',
    'TACTIQ ANALYST-এ স্বাগতম। এই টিউটোরিয়ালে আমরা পুরো অ্যাপটা ধাপে ধাপে দেখব –<br>প্রথম প্রজেক্ট থেকে প্লেয়ার ট্র্যাকিং আর টিভির মতো গ্রাফিক্স পর্যন্ত।', null,
    { card: true, say: 'Welcome to Tactic Analyst. In this tutorial we go through the whole app, step by step: from your first project, to tracking players, and broadcast style graphics.' }),
  S('TACTIQ ANALYST is a football video analysis app. You watch a match video and tag what happens: passes, shots, tackles and much more.',
    'TACTIQ ANALYST একটা ফুটবল ভিডিও অ্যানালাইসিস অ্যাপ। ম্যাচের ভিডিও দেখতে দেখতে যা ঘটে তা ট্যাগ করেন –<br>পাস, শট, ট্যাকল আর আরও অনেক কিছু।', null, { say: 'Tactic Analyst is a football video analysis app. You watch a match video, and tag what happens: passes, shots, tackles, and much more.' }),
  S('From your tags it makes clips, highlight videos, statistics, maps and a match report.',
    'আপনার ট্যাগ থেকে অ্যাপটা ক্লিপ, হাইলাইট ভিডিও, পরিসংখ্যান, ম্যাপ আর ম্যাচ রিপোর্ট বানায়।'),
  S('With tracking it also knows where every player is, so you can draw on the pitch, measure distances and see the game in 2D and 3D.',
    'ট্র্যাকিং দিয়ে অ্যাপটা জানে কোন প্লেয়ার কোথায় আছে – তাই মাঠে আঁকতে পারবেন,<br>দূরত্ব মাপতে পারবেন, আর খেলাটা 2D ও 3D-তে দেখতে পারবেন।', null, { say: 'With tracking, it also knows where every player is. So you can draw on the pitch, measure distances, and see the game in two D and three D.' }),
  S('Everything runs on your own computer. The voice recognition and the AI work without the internet.',
    'সবকিছু আপনার নিজের কম্পিউটারে চলে। ভয়েস রিকগনিশন আর AI ইন্টারনেট ছাড়াই কাজ করে।', null, { say: 'Everything runs on your own computer. The voice recognition and the A.I. work without the internet.' }),
  S('When you start the app, you see the dashboard. Here you create a new project, open an existing one, or start a quick session without a project.',
    'অ্যাপ চালু করলে প্রথমে ড্যাশবোর্ড আসে। এখান থেকে নতুন প্রজেক্ট বানান, পুরনো প্রজেক্ট খুলুন,<br>অথবা প্রজেক্ট ছাড়া একটা কুইক সেশন শুরু করুন।',
    async c => { await c.hl('#dNew', 'New project', 1700); await c.hl('#dOpen', 'Open project', 1500); await c.hl('#dQuick', 'Quick session', 1500); }),
  S('On the right is the list of your recent projects. It is empty now, so let us create our first project.',
    'ডান দিকে আপনার সাম্প্রতিক প্রজেক্টগুলোর তালিকা। এখন খালি – তাই চলুন প্রথম প্রজেক্টটা বানাই।',
    async c => { await c.hl('#dRecent', 'Recent projects', 2600); })
] },

{ title: 'Create a project', bn: 'প্রজেক্ট তৈরি', lines: [
  S('Chapter one: create a project. A project is a folder that keeps everything of one match together.',
    'প্রথম অধ্যায়: প্রজেক্ট তৈরি। প্রজেক্ট মানে একটা ফোল্ডার, যেখানে একটা ম্যাচের সবকিছু একসাথে থাকে।', null, { card: true }),
  S('Click New project.', '“New project”-এ ক্লিক করুন।', async c => { await c.click('#dNew', { after: 150 }); await c.ev(() => { const d = $('#pfDir'); if (d) d.value = 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST'; }); }),
  S('Give the project a name. We call it Spain versus England.', 'প্রজেক্টের একটা নাম দিন। আমরা নাম দিচ্ছি “Spain v England”।',
    async c => { await c.type('#pfName', 'Spain v England'); }),
  S('Type the names of the two teams. The home team is the team you analyse; new tags are made for it.',
    'দুই দলের নাম লিখুন। হোম টিম হলো যে দলটা আপনি অ্যানালাইসিস করছেন – নতুন ট্যাগ এই দলের জন্য হয়।',
    async c => { await c.click('#pfHome', { count: 3 }); await c.page.keyboard.type('Spain', { delay: 70 }); await c.click('#pfAway', { count: 3 }); await c.page.keyboard.type('England', { delay: 70 }); }),
  S('Pick a colour for each team, close to its kit. Spain plays in red, England in white.',
    'প্রতিটা দলের জন্য জার্সির কাছাকাছি একটা রং বেছে নিন। স্পেন লাল, ইংল্যান্ড সাদা।',
    async c => { await c.hl('#pfHomeC', '', 900, { dim: false }); await c.ev(() => { $('#pfHomeC').value = '#e03131'; }); await c.hl('#pfAwayC', '', 900, { dim: false }); await c.ev(() => { $('#pfAwayC').value = '#f1f3f5'; }); }),
  S('You can add the date, the competition, the venue and the length of the match. The pitch size is used for every distance in metres.',
    'তারিখ, প্রতিযোগিতা, ভেন্যু আর ম্যাচের দৈর্ঘ্যও দিতে পারেন।<br>মাঠের মাপ দিয়েই মিটারে সব দূরত্ব হিসাব হয়।',
    async c => { await c.type('#pfComp', 'Nations League'); await hlU(c, ['#pfPL', '#pfPW'], 'Pitch size', 1800); }),
  S('Under Save in, choose the folder where the project is kept.', '“Save in”-এ ফোল্ডার বেছে নিন, যেখানে প্রজেক্টটা থাকবে।',
    async c => { const dir = path.join(c.WORK, 'projects'); fs.mkdirSync(dir, { recursive: true }); await c.open(dir); await c.click('#pfDirBtn', { after: 300 }); await c.ev(() => { $('#pfDir').value = 'C:\\Users\\Analyst\\Documents\\TACTIQ ANALYST'; }); }),
  S('Then choose the match video. Almost every video format works; if Windows cannot play a file, the app converts it once.',
    'তারপর ম্যাচের ভিডিও বেছে নিন। প্রায় সব ভিডিও ফরম্যাট চলে;<br>উইন্ডোজ কোনো ফাইল চালাতে না পারলে অ্যাপটা একবার সেটা কনভার্ট করে নেয়।',
    async c => { const vid = path.join(c.WORK, 'Spain v England.mp4'); if (!fs.existsSync(vid)) fs.symlinkSync(c.CLIP, vid); await c.open(vid); await c.click('#pfVidBtn', { after: 400 }); }),
  S('Click Create project. The app makes the project folder with its sub-folders for clips, reports, screenshots and backups.',
    '“Create project”-এ ক্লিক করুন। অ্যাপটা প্রজেক্ট ফোল্ডার বানায় – ভেতরে ক্লিপ, রিপোর্ট,<br>স্ক্রিনশট আর ব্যাকআপের আলাদা ফোল্ডার থাকে।',
    async c => { await c.click('#dlgFoot .primary'); await c.waitFor(() => hasVideo() && video.readyState >= 2 && project.file, 60000); await c.seek(3); })
], setup: makeProject },

{ title: 'The main window', bn: 'মূল উইন্ডো', lines: [
  S('This is the main window. Let us take a quick tour.', 'এটাই মূল উইন্ডো। চলুন একবার ঘুরে দেখি।', async c => { await c.seek(3); }, { card: true }),
  S('At the top: the home button for the dashboard, the project name, and the button to open a different video.',
    'একদম উপরে: ড্যাশবোর্ডে যাওয়ার হোম বোতাম, প্রজেক্টের নাম, আর অন্য ভিডিও খোলার বোতাম।',
    async c => { await hlU(c, ['#btnHome', '#projTitle', '#btnLoad'], 'Home · project · video', 3600); }),
  S('Next come the period and the match clock buttons: Kick-off and End period.', 'তারপর পিরিয়ড আর ম্যাচ ক্লকের বোতাম: Kick-off আর End period।',
    async c => { await hlU(c, ['#selPeriod', '#btnKickoff', '#btnEndPeriod'], 'Match clock', 3000); }),
  S('Voice turns the microphone on and off, and Live is for tagging at the ground without a video.',
    '“Voice” মাইক্রোফোন চালু-বন্ধ করে, আর “Live” দিয়ে ভিডিও ছাড়াই মাঠে বসে ট্যাগ করা যায়।',
    async c => { await hlU(c, ['#btnMic', '#btnLive'], 'Voice · Live', 3200); }),
  S('On the right: the match details, the File menu, the Export menu and the Settings.', 'ডানে: ম্যাচের তথ্য, File মেনু, Export মেনু আর Settings।',
    async c => { await hlU(c, ['#btnMatch', '#btnSettings'], 'Match · File · Export · Settings', 3200); }),
  S('In the middle is the video,', 'মাঝখানে ভিডিও,', async c => { await c.hl('#videoWrap', 'Video', 1600); }, { gap: 150 }),
  S('and under it the video controls: play, steps back and forward, the time, the speed and the sound.',
    'আর তার নিচে ভিডিও কন্ট্রোল: প্লে, পেছনে-সামনে যাওয়া, সময়, স্পিড আর সাউন্ড।',
    async c => { await hlU(c, ['#btnStop', '#volRange'], 'Video controls', 3800); }),
  S('Next to them are the tools: draw, annotate, screenshot, full screen, the 2D pitch, the 3D view, and clip in and out.',
    'পাশে টুলগুলো: ড্র, অ্যানোটেট, স্ক্রিনশট, ফুল স্ক্রিন, 2D মাঠ, 3D ভিউ, আর ক্লিপ ইন-আউট।',
    async c => { await hlU(c, ['#btnDraw', '#btn2D'], 'Tools', 2400); await hlU(c, ['#btn3D', '#btnClipMake'], '3D · clip in / out', 2200); },
    { say: 'Next to them are the tools: draw, annotate, screenshot, full screen, the two D pitch, the three D view, and clip in and out.' }),
  S('Below is the timeline. Every code has its own row, and every tag becomes a bar.', 'নিচে টাইমলাইন। প্রতিটা কোডের নিজের সারি, আর প্রতিটা ট্যাগ একটা বার হয়ে দেখায়।',
    async c => { await c.hl('#timeline', 'Timeline', 3400); }),
  S('The heard line shows what the voice engine understood, and in the command box you can type commands.',
    '“Heard” লাইনে দেখায় ভয়েস ইঞ্জিন কী বুঝল, আর কমান্ড বক্সে কমান্ড টাইপ করা যায়।',
    async c => { await c.hl('#heardBar', 'Heard', 1800); await c.hl('#typeRow', 'Command box', 2000); }),
  S('On the right side are the tabs: Code, Events, Playlist, Stats, Track, Maps, Positions, Season, Voice log and Help.',
    'ডান পাশে ট্যাবগুলো: Code, Events, Playlist, Stats, Track, Maps, Positions, Season, Voice log আর Help।',
    async c => { await c.hl('#rightTabs', 'Tabs', 5200); }),
  S('The Code tab holds the code window: the buttons you tag with.', 'Code ট্যাবে আছে কোড উইন্ডো – যে বোতামগুলো দিয়ে ট্যাগ করেন।',
    async c => { await c.hl('#codeWindow', 'Code window', 2800); })
], setup: null },

{ title: 'Watching the video', bn: 'ভিডিও দেখা', lines: [
  S('First, the basics of moving through the video.', 'প্রথমে ভিডিওর ভেতরে চলাফেরার বেসিক।', null, { card: true }),
  S('Click Play, or press the space bar, to play and pause.', 'Play-তে ক্লিক করুন, অথবা স্পেসবার চাপুন – চালু আর থামানোর জন্য।',
    async c => { await c.click('#btnPlay'); await c.wait(1800); await c.key('Space', 'Space'); }),
  S('The arrow keys jump five seconds back or forward; with Shift, one second.', 'অ্যারো কী দিয়ে ৫ সেকেন্ড পেছনে বা সামনে যান; Shift চেপে ১ সেকেন্ড।',
    async c => { await c.key('ArrowRight', '→'); await c.wait(500); await c.key('ArrowLeft', '←'); await c.wait(500); await c.key('Shift+ArrowRight', 'Shift + →'); }),
  S('The comma and full stop keys step one frame at a time, for the exact moment.', 'কমা আর ফুলস্টপ কী দিয়ে এক ফ্রেম করে আগায় – একদম সঠিক মুহূর্ত ধরার জন্য।',
    async c => { for (const k of [',', ',', '.', '.', '.']) { await c.key(k); await c.wait(250); } }),
  S('Here you change the speed. Slow motion helps with fast moments.', 'এখানে স্পিড বদলান। দ্রুত মুহূর্তের জন্য স্লো মোশন কাজে আসে।',
    async c => { await c.hl('#selSpeed', 'Speed', 1200, { dim: false }); await c.page.selectOption('#selSpeed', '0.5').catch(() => {}); await c.click('#btnPlay'); await c.wait(2200); await c.click('#btnPlay'); await c.page.selectOption('#selSpeed', '1').catch(() => {}); }),
  S('The time display shows where you are, with the frame number for exact work.', 'সময়ের ঘরে দেখায় আপনি কোথায় আছেন – সঠিক কাজের জন্য ফ্রেম নম্বরসহ।',
    async c => { await c.hl('#timeDisp', 'Time · frame', 2400, { dim: false }); await c.seek(3); })
] },

{ title: 'Match set-up', bn: 'ম্যাচ সেটআপ', lines: [
  S('Before tagging, set up the match. Click Match.', 'ট্যাগ করার আগে ম্যাচটা সেটআপ করুন। “Match”-এ ক্লিক করুন।', async c => { await c.click('#btnMatch', { after: 600 }); }, { card: true }),
  S('Here are the match details: date, opponent, competition and venue.', 'এখানে ম্যাচের তথ্য: তারিখ, প্রতিপক্ষ, প্রতিযোগিতা আর ভেন্যু।',
    async c => { await c.ev(() => $('#dlgBody').scrollTo(0, 0)); await c.hl('#dlgBody', '', 2600, { dim: false, pad: 0 }); }),
  S('The periods hold the video time of every kick-off and end. You can set them here, or with the buttons on the top bar while you watch.',
    'পিরিয়ডের ঘরে প্রতিটা কিক-অফ আর শেষের ভিডিও-সময় থাকে। এখানে সেট করতে পারেন,<br>অথবা দেখতে দেখতে উপরের বারের বোতাম দিয়ে।'),
  S('Below is the squad. Choose who starts and who is a substitute. This button makes the first eleven home players the starting eleven.',
    'নিচে স্কোয়াড। কে শুরু করছে আর কে বদলি – বেছে নিন। এই বোতামটা হোম টিমের প্রথম এগারো জনকে স্টার্টিং ইলেভেন করে দেয়।',
    async c => { await c.ev(() => { const b = $('#sqAllStart'); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); await c.wait(700); await c.click('#sqAllStart'); }),
  S('With the squad and the substitutions, the app counts the minutes played and the figures per ninety minutes.',
    'স্কোয়াড আর বদলি থেকে অ্যাপটা প্রতিজনের খেলার মিনিট আর প্রতি ৯০ মিনিটের হিসাব করে।'),
  S('Close the window.', 'উইন্ডোটা বন্ধ করুন।', async c => { await c.click('#dlgX'); await c.closeAll(); }),
  S('The names of your players are kept in the Settings, under Players. Let us add a few names.',
    'প্লেয়ারদের নাম থাকে Settings-এর Players-এ। চলুন কয়েকটা নাম যোগ করি।',
    async c => { await c.click('#btnSettings', { after: 500 }); await c.click('#setTabs [data-st="players"]', { after: 400 }); }),
  S('Number nine is Morata, number ten is Pedri, and number four is Le Normand.', '৯ নম্বর মোরাতা, ১০ নম্বর পেদ্রি, আর ৪ নম্বর লে নরমান্ড।',
    async c => {
      for (const [i, nm] of [[10, 'Morata'], [7, 'Pedri'], [3, 'Le Normand']]) {
        await c.ev(i => { const e = document.querySelector(`#setBody tr[data-kind="players"][data-i="${i}"] input[data-f="name"]`); e && e.scrollIntoView({ block: 'center' }); }, i); await c.wait(250);
        await c.click(`#setBody tr[data-kind="players"][data-i="${i}"] input[data-f="name"]`); await c.page.keyboard.type(nm, { delay: 55 });
      }
    }, { say: 'Number nine is Morata, number ten is Pedri, and number four is Le Normand.' }),
  S('We fill in the rest the same way, then click Save settings.', 'বাকিগুলোও একইভাবে লিখে “Save settings”-এ ক্লিক করি।',
    async c => {
      await c.ev(() => { const N = { 0: 'Simón', 1: 'Carvajal', 2: 'Cucurella', 4: 'Laporte', 5: 'Rodri', 6: 'Ruiz', 8: 'Yamal', 9: 'Williams' };
        Object.entries(N).forEach(([i, n]) => { const e = document.querySelector(`#setBody tr[data-kind="players"][data-i="${i}"] input[data-f="name"]`); if (e && !e.value) { e.value = n; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }); });
      await c.wait(800); await c.click('#setSave', { after: 500 });
    }),
  S('Now the kick-off. Go to the moment the match starts, choose the period, and click Kick-off. In this clip we pretend the match starts here.',
    'এবার কিক-অফ। ম্যাচ যেখানে শুরু হয় সেখানে যান, পিরিয়ড বেছে নিন, আর “Kick-off”-এ ক্লিক করুন।<br>এই ক্লিপে ধরে নিচ্ছি ম্যাচটা এখান থেকেই শুরু।',
    async c => { await c.seek(0.2); await c.hl('#selPeriod', '', 1000, { dim: false }); await c.click('#btnKickoff'); await c.closeAll(); }),
  S('From now on, every tag shows the match minute as well.', 'এখন থেকে প্রতিটা ট্যাগে ম্যাচের মিনিটও দেখাবে।', async c => { await c.hl('#matchDisp', 'Match time', 2200, { dim: false }); })
], setup: async c => {
  await c.ev(() => { const N = { 1: 'Simón', 2: 'Carvajal', 3: 'Cucurella', 4: 'Le Normand', 5: 'Laporte', 6: 'Rodri', 8: 'Ruiz', 10: 'Pedri', 7: 'Yamal', 11: 'Williams', 9: 'Morata' };
    config.players.forEach(p => { if (p.team === 'Home' && N[p.num]) { p.name = N[p.num]; p.say = autoSay(p); } }); saveConfig(); VOC = buildVocab(config); renderAll(); });
  await c.seek(0.2); await c.ev(() => $('#btnKickoff').click()); await c.closeAll();
} },

{ title: 'Tagging with the code window', bn: 'কোড উইন্ডো দিয়ে ট্যাগ', lines: [
  S('Tagging means marking what happens in the match. The quickest way is the code window.', 'ট্যাগ করা মানে ম্যাচে যা ঘটে তা চিহ্নিত করা। সবচেয়ে দ্রুত উপায় হলো কোড উইন্ডো।',
    async c => { await tab(c, 'code'); }, { card: true }),
  S('The buttons are grouped: in possession, out of possession, duels, set pieces and other. Each button shows its key in the corner.',
    'বোতামগুলো ভাগ করা: বল দখলে, বল দখলের বাইরে, ডুয়েল, সেট পিস আর অন্যান্য।<br>প্রতিটা বোতামের কোণায় তার কী দেখানো থাকে।',
    async c => { await c.hl('[data-code="pass"]', 'P = Pass', 2200, { dim: false }); await c.hl('[data-code="shot"]', 'S = Shot', 1800, { dim: false }); }),
  S('Play the video. When a pass happens, click Pass, or press P.', 'ভিডিও চালান। পাস হলেই “Pass”-এ ক্লিক করুন, অথবা P চাপুন।',
    async c => { await c.seek(1.0); await c.click('#btnPlay'); await c.wait(1300); await c.click('[data-code="pass"]'); await c.key('Space', 'Space'); }),
  S('The tag is made at that moment, and the code window now asks for the details: who, and how it ended.',
    'ঠিক সেই মুহূর্তে ট্যাগ তৈরি হয়, আর কোড উইন্ডো এখন বিস্তারিত চায়: কে, আর ফলাফল কী।',
    async c => { await c.hl('#codeWindow', '', 2600, { dim: false }); }),
  S('Click the player: here number four, Le Normand.', 'প্লেয়ারে ক্লিক করুন: এখানে ৪ নম্বর, লে নরমান্ড।',
    async c => { const sel = await c.ev(() => { const b = [...document.querySelectorAll('#codeWindow [data-lkind="player"]')].find(x => /#4\b/.test(x.textContent)); return b ? `[data-lkind="player"][data-lid="${b.dataset.lid}"]` : null; }); if (sel) await c.click(sel); }),
  S('Then the outcome: Successful. The keys on the buttons work too: one for successful, two for unsuccessful.',
    'তারপর ফলাফল: Successful। বোতামের কী-ও চলে: ১ মানে সফল, ২ মানে অসফল।',
    async c => { await c.click('[data-lkind="outcome"][data-lid="succ"]'); }),
  S('Now click where it happened on the small pitch: first where the pass started, then where it ended.',
    'এবার ছোট মাঠে ক্লিক করুন কোথায় ঘটল: আগে পাসটা কোথা থেকে শুরু, তারপর কোথায় শেষ।',
    async c => { const r = await c.box('#pitchIn'); if (!r) return; await c.clickAt(r.x + r.w * 0.42, r.y + r.h * 0.62); await c.wait(400); await c.clickAt(r.x + r.w * 0.58, r.y + r.h * 0.45); }),
  S('The zone and the side are filled in from the location automatically.', 'জোন আর সাইড লোকেশন থেকে নিজে নিজেই ভরে যায়।'),
  S('A shot by number nine, Morata, on target: press S, click Morata, then On Target.', '৯ নম্বর মোরাতার শট, অন টার্গেট: S চাপুন, মোরাতায় ক্লিক করুন, তারপর On Target।',
    async c => { await c.seek(13.5); await c.key('s', 'S'); await c.wait(300); const sel = await c.ev(() => { const b = [...document.querySelectorAll('#codeWindow [data-lkind="player"]')].find(x => /#9\b/.test(x.textContent)); return b ? `[data-lkind="player"][data-lid="${b.dataset.lid}"]` : null; }); if (sel) await c.click(sel); await c.click('[data-lkind="outcome"][data-lid="ont"]'); const r = await c.box('#pitchIn'); if (r) await c.clickAt(r.x + r.w * 0.86, r.y + r.h * 0.5); }),
  S('Keys make it fast. A tackle by number six: press T, click the player, and press three for Won.', 'কী দিয়ে কাজ দ্রুত হয়। ৬ নম্বরের ট্যাকল: T চাপুন, প্লেয়ারে ক্লিক করুন, আর Won-এর জন্য ৩ চাপুন।',
    async c => { await c.seek(18); await c.key('t', 'T'); await c.wait(300); const sel = await c.ev(() => { const b = [...document.querySelectorAll('#codeWindow [data-lkind="player"]')].find(x => /#6\b/.test(x.textContent)); return b ? `[data-lkind="player"][data-lid="${b.dataset.lid}"]` : null; }); if (sel) await c.click(sel); await c.key('3'); const r = await c.box('#pitchIn'); if (r) await c.clickAt(r.x + r.w * 0.55, r.y + r.h * 0.7); }),
  S('Build-up is a phase, not one moment. Press it when the phase starts and again when it ends; the button lights up while it runs.',
    'Build-up একটা ফেজ, একটা মুহূর্ত নয়। ফেজ শুরু হলে একবার চাপুন, শেষ হলে আবার;<br>চলার সময় বোতামটা জ্বলে থাকে।',
    async c => { await c.seek(19); await c.key('b', 'B'); await c.click('#btnPlay'); await c.wait(3200); await c.key('b', 'B'); await c.key('Space', 'Space'); }),
  S('Every tag also appears on the timeline below.', 'প্রতিটা ট্যাগ নিচের টাইমলাইনেও দেখা যায়।', async c => { await c.hl('#timeline', 'Timeline', 2400); })
], setup: async c => { await quickTags(c); } },

{ title: 'Typing and voice', bn: 'টাইপ আর ভয়েস', lines: [
  S('You can also tag with words. Click the command box, or press the slash key, and type what you would say.',
    'শব্দ দিয়েও ট্যাগ করা যায়। কমান্ড বক্সে ক্লিক করুন, বা স্ল্যাশ কী চাপুন, আর যা বলতেন তা টাইপ করুন।',
    async c => { await c.seek(24); await c.key('/', '/'); }, { card: true }),
  S('For example: eight pass successful.', 'যেমন: “eight pass successful”।', async c => { await c.page.keyboard.type('eight pass successful', { delay: 70 }); await c.wait(300); await c.key('Enter'); }),
  S('The order of the words hardly matters: player, code and outcome.', 'শব্দের ক্রম তেমন গুরুত্বপূর্ণ না: প্লেয়ার, কোড আর ফলাফল।',
    async c => { await c.seek(30); await typeCmd(c, 'cross eleven successful'); }),
  S('The same words can be spoken. Press F9, or click Voice, to turn the microphone on.', 'একই কথা মুখে বলাও যায়। মাইক্রোফোন চালু করতে F9 চাপুন, বা “Voice”-এ ক্লিক করুন।',
    async c => { await c.hl('#btnMic', 'Voice · F9', 3000, { dim: false }); }, { say: 'The same words can be spoken. Press F nine, or click Voice, to turn the microphone on.' }),
  S('Then simply say, for example: nine, shot, on target. The tag is placed at the moment you started speaking.',
    'তারপর শুধু বলুন, যেমন: “nine shot on target”। আপনি যে মুহূর্তে কথা শুরু করেছেন, ট্যাগটা সেখানে বসে।'),
  S('Every player, code and outcome has its words, which you can change in Settings, Voice commands. Say same player to repeat the last player.',
    'প্রতিটা প্লেয়ার, কোড আর ফলাফলের নিজের শব্দ আছে – Settings-এর Voice commands-এ বদলাতে পারেন।<br>শেষ প্লেয়ারকে আবার নিতে “same player” বলুন।'),
  S('Voice controls work too: undo, pause, play and rewind.', 'ভয়েস কন্ট্রোলও চলে: undo, pause, play আর rewind।'),
  S('The Voice log tab shows everything that was heard, and what it became. If a word is often misheard, add that word to the item.',
    'Voice log ট্যাবে দেখায় কী শোনা গেল আর তা থেকে কী হলো। কোনো শব্দ বারবার ভুল শুনলে<br>সেই শব্দটা ওই আইটেমের সাথে যোগ করে দিন।',
    async c => { await tab(c, 'log'); await c.hl('#right', '', 3000, { dim: false, pad: 0 }); }),
  S('A headset microphone works best. If people talk around you, turn on push-to-talk in the settings: then the app only listens while you hold a key.',
    'হেডসেট মাইক্রোফোন সবচেয়ে ভালো কাজ করে। আশেপাশে লোকজন কথা বললে সেটিংসে push-to-talk চালু করুন –<br>তখন অ্যাপটা শুধু কী চেপে ধরে রাখলেই শোনে।'),
  S('And at the ground, without a video, press Live: start the clock and tag from the touchline. Later you sync the tags to the video, in Match.',
    'আর মাঠে ভিডিও ছাড়া থাকলে “Live” চাপুন: ঘড়ি চালু করে টাচলাইন থেকে ট্যাগ করুন।<br>পরে Match-এ গিয়ে ট্যাগগুলো ভিডিওর সাথে মিলিয়ে নেবেন।',
    async c => { await c.hl('#btnLive', 'Live', 2600, { dim: false }); await tab(c, 'code'); })
], setup: async c => { await c.seek(24); await typeCmd(c, 'eight pass successful'); await c.seek(30); await typeCmd(c, 'cross eleven successful'); } },

{ title: 'Checking and changing tags', bn: 'ট্যাগ দেখা ও বদলানো', lines: [
  S('Open the Events tab. It lists every tag with its time, code, player and outcome.', 'Events ট্যাব খুলুন। এখানে প্রতিটা ট্যাগ – সময়, কোড, প্লেয়ার আর ফলাফলসহ – তালিকায় থাকে।',
    async c => { await tab(c, 'events'); }, { card: true }),
  S('Click the time of a tag to jump the video to that moment.', 'কোনো ট্যাগের সময়ে ক্লিক করলে ভিডিও সেই মুহূর্তে চলে যায়।',
    async c => { await c.click('#evTable tbody tr:nth-child(3) .tlink'); }),
  S('You can change the code, the player or the outcome right here in the list.', 'কোড, প্লেয়ার বা ফলাফল এখানেই, তালিকা থেকেই বদলানো যায়।',
    async c => { const sel = '#evTable tbody tr:nth-child(1) select[data-f="outcome"]'; const r = await c.box(sel); if (r) { await c.clickAt(r.x + r.w / 2, r.y + r.h / 2, { after: 100 }); await c.page.keyboard.press('Escape'); await c.page.selectOption(sel, { index: 2 }).catch(() => {}); } }),
  S('The pencil opens the full tag editor: player, outcome, labels, a note, and the start and end of the clip.',
    'পেনসিল আইকন পুরো ট্যাগ এডিটর খোলে: প্লেয়ার, ফলাফল, লেবেল, নোট, আর ক্লিপের শুরু-শেষ।',
    async c => { await c.click('#evTable tbody tr:nth-child(2) [data-edit]', { after: 700 }); await c.wait(2500); await c.click('#dlgX'); await c.closeAll(); }),
  S('The cross deletes a tag. Deleted the wrong one? Control Z undoes it, and Control Y redoes.', 'ক্রস চিহ্ন ট্যাগ মুছে ফেলে। ভুল মুছেছেন? Ctrl+Z আগের অবস্থায় ফেরায়, Ctrl+Y আবার করে।',
    async c => { await c.click('#evTable tbody tr:nth-child(4) [data-del]', { after: 500 }); await c.closeAll(); await c.wait(500); await c.key('Control+z', 'Ctrl + Z'); }, { say: 'The cross deletes a tag. Deleted the wrong one? Control Z undoes it, and Control Y redoes it.' }),
  S('On the timeline, click a bar to select a tag. Drag its edges to make the clip longer or shorter.', 'টাইমলাইনে কোনো বারে ক্লিক করলে ট্যাগটা সিলেক্ট হয়। কিনারা টেনে ক্লিপ বড়-ছোট করুন।',
    async c => { const r = await c.box('#tlRows [data-bar]'); if (!r) return; await c.clickAt(r.x + r.w / 2, r.y + r.h / 2); await c.wait(300); await c.drag([r.x + r.w - 1, r.y + r.h / 2], [r.x + r.w + 40, r.y + r.h / 2], 700); })
] },

{ title: 'Clips, playlists and videos', bn: 'ক্লিপ, প্লেলিস্ট আর ভিডিও', lines: [
  S('Every tag is a clip: a few seconds before and after the moment. The Playlist tab collects them.', 'প্রতিটা ট্যাগ একটা ক্লিপ: মুহূর্তের কয়েক সেকেন্ড আগে আর পরে। Playlist ট্যাবে সব জমা থাকে।',
    async c => { await tab(c, 'playlist'); }, { card: true }),
  S('Filter what you want to see: a code, a player, an outcome or a label. Here we choose the passes.', 'কী দেখতে চান ফিল্টার করুন: কোড, প্লেয়ার, ফলাফল বা লেবেল। এখানে আমরা পাসগুলো বেছে নিচ্ছি।',
    async c => { await c.click('[data-plc="pass"]', { after: 400 }); await c.hl('#plTable', '', 1800, { dim: false }); }),
  S('Click Play selected: the clips play one after another.', '“Play selected”-এ ক্লিক করুন: ক্লিপগুলো একটার পর একটা চলবে।',
    async c => { await c.click('#plPlay'); await c.wait(4500); await c.click('#plStop'); }),
  S('You can make your own clips too. Set the start with clip in, the end with clip out, and click Clip.', 'নিজের ক্লিপও বানানো যায়। Clip in দিয়ে শুরু, Clip out দিয়ে শেষ ঠিক করে “Clip”-এ ক্লিক করুন।',
    async c => { await c.click('[data-plc="pass"]', { after: 200 }); await c.seek(4); await c.click('#btnClipIn'); await c.seek(11); await c.click('#btnClipOut'); await c.click('#btnClipMake', { after: 500 }); }),
  S('Give it a name, and save it. Your clips are kept under Playlist, Saved clips.', 'একটা নাম দিয়ে সেভ করুন। আপনার ক্লিপগুলো Playlist-এর Saved clips-এ থাকে।',
    async c => { await c.waitFor(() => Dlg.isOpen(), 3000); await c.click('#ckName', { count: 3 }); await c.page.keyboard.type('Spain press high', { delay: 60 }); await c.wait(300); await c.click('#dlgFoot .primary'); }),
  S('To make a video, choose the cut and the extras: a title card before each clip, a caption, the drawings and the annotations.',
    'ভিডিও বানাতে কাটের ধরন আর এক্সট্রা বেছে নিন: প্রতি ক্লিপের আগে টাইটেল কার্ড, ক্যাপশন,<br>ড্রয়িং আর অ্যানোটেশন।',
    async c => { await c.ev(() => $('.exportbox').scrollIntoView({ block: 'center', behavior: 'smooth' })); await c.wait(500); await c.hl('.exportbox', 'Export video', 3800, { dim: false }); }),
  S('One video makes a highlight video, Separate clips makes one file per clip, and there is one folder for every player.',
    '“One video” একটা হাইলাইট ভিডিও বানায়, “Separate clips” প্রতি ক্লিপে আলাদা ফাইল,<br>আর প্রতি প্লেয়ারের জন্য আলাদা ফোল্ডারও করা যায়।',
    async c => { await hlU(c, ['#plExportOne', '#plExportPlayer'], '', 3200); }),
  S('Let us make a highlight video. The save window starts in the clips folder of the project.', 'চলুন একটা হাইলাইট ভিডিও বানাই। সেভ করার উইন্ডো প্রজেক্টের clips ফোল্ডারে খোলে।',
    async c => { await c.click('[data-plc="pass"]', { after: 300 }); await c.save(path.join(c.WORK, 'highlights.mp4')); await c.click('#plExportOne', { after: 600 });
      await c.cut(() => c.waitFor(() => $('#plProgress').classList.contains('hidden') && !$('#plExportOne').disabled, 600000)); }),
  S('Done. The video is ready in the project folder, and you can send it to your coaches.', 'হয়ে গেছে। ভিডিওটা প্রজেক্ট ফোল্ডারে রেডি – কোচদের পাঠিয়ে দিতে পারেন।')
] },

{ title: 'Drawing on a frozen picture', bn: 'থামানো ছবিতে আঁকা', lines: [
  S('To explain one moment, pause, select its tag, and click the pencil, Draw. The picture freezes.', 'একটা মুহূর্ত বোঝাতে ভিডিও থামান, ট্যাগটা সিলেক্ট করুন, আর পেনসিল – Draw – চাপুন। ছবি থেমে যায়।',
    async c => { await tab(c, 'events'); await c.click('#evTable tbody tr:nth-child(3) .tlink'); await c.wait(400); await c.click('#btnDraw', { after: 500 }); }, { card: true }),
  S('Choose a tool – arrow, line, dashed run, circle, zone, freehand or text – and a colour.', 'একটা টুল বেছে নিন – অ্যারো, লাইন, ড্যাশড রান, সার্কেল, জোন, ফ্রিহ্যান্ড বা টেক্সট – আর একটা রং।',
    async c => { await c.hl('#drawBar', 'Draw tools', 3500, { dim: false }); }),
  S('Then draw on the picture.', 'তারপর ছবির ওপর আঁকুন।',
    async c => { const r = await c.box('#drawView'); if (!r) return; await c.drag([r.x + r.w * 0.35, r.y + r.h * 0.62], [r.x + r.w * 0.62, r.y + r.h * 0.42], 800); await c.click('#drawBar [data-tool="circle"]'); await c.click('#drawBar [data-color="#ffd23b"]'); await c.drag([r.x + r.w * 0.6, r.y + r.h * 0.36], [r.x + r.w * 0.7, r.y + r.h * 0.48], 600); }),
  S('Save, and the drawing belongs to the tag: when the clip plays, the video stops on this picture for a few seconds and shows it.',
    'সেভ করলে ড্রয়িংটা ট্যাগের সাথে থাকে: ক্লিপ চলার সময় ভিডিও এই ছবিতে কয়েক সেকেন্ড থেমে সেটা দেখায়।',
    async c => { await c.click('#drawSave', { after: 500 }); await c.closeAll(); }),
  S('For graphics that follow the players and lie on the grass, use the annotations. We will see them later.', 'যে গ্রাফিক্স প্লেয়ারদের সাথে চলে আর ঘাসের ওপর শুয়ে থাকে, সেগুলোর জন্য অ্যানোটেশন – পরে দেখব।')
] },

{ title: 'Statistics, maps and reports', bn: 'পরিসংখ্যান, ম্যাপ আর রিপোর্ট', lines: [
  S('The Stats tab counts everything: every player and code, the success rate, and the figures per ninety minutes.', 'Stats ট্যাবে সবকিছুর হিসাব: প্রতিটা প্লেয়ার আর কোড, সাফল্যের হার, আর প্রতি ৯০ মিনিটের হিসাব।',
    async c => { await tab(c, 'summary'); await c.hl('#right', '', 3000, { dim: false, pad: 0 }); }, { card: true }),
  S('Further down are your KPIs, the first half against the second half, and the phases.', 'আরও নিচে আপনার KPI, প্রথম অর্ধ বনাম দ্বিতীয় অর্ধ, আর ফেজগুলো।',
    async c => { await scrollRight(c, 420); await c.wait(2500); await scrollRight(c, 0); }, { say: 'Further down are your K.P.I.s, the first half against the second half, and the phases.' }),
  S('Maps shows where things happened. Passes and crosses are lines: green when successful, red when not.', 'Maps-এ দেখায় কোথায় কী ঘটল। পাস আর ক্রস লাইন হিসেবে আসে: সফল হলে সবুজ, না হলে লাল।',
    async c => { await tab(c, 'maps'); await c.hl('#mapBox', '', 2800, { dim: false }); }),
  S('Switch to a heat map, or filter by team, player, code and period.', 'হিটম্যাপে বদলান, বা দল, প্লেয়ার, কোড আর পিরিয়ড দিয়ে ফিল্টার করুন।',
    async c => { await c.click('#mapMode', { after: 100 }); await c.page.keyboard.press('Escape'); await c.page.selectOption('#mapMode', 'heat'); await c.wait(1800); await c.page.selectOption('#mapMode', 'events'); }),
  S('The Export menu makes files: the PDF match report, Excel, CSV, the XML timeline for other video software, and JSON.',
    'Export মেনু থেকে ফাইল বানানো যায়: PDF ম্যাচ রিপোর্ট, Excel, CSV, অন্য ভিডিও সফটওয়্যারের জন্য XML টাইমলাইন, আর JSON।',
    async c => { const b = await c.ev(() => { const m = [...document.querySelectorAll('.menubtn')].find(x => /Export/.test(x.textContent)); const r = m.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await c.clickAt(b[0], b[1], { after: 400 }); await c.hl('#btnReport', '', 0, { dim: false }); await c.wait(3600); await c.unhl(); }),
  S('Here is the match report. It is saved in the reports folder of the project.', 'এই হলো ম্যাচ রিপোর্ট। এটা প্রজেক্টের reports ফোল্ডারে সেভ হয়।',
    async c => {
      const pdf = path.join(c.WORK, 'report.pdf'); await c.save(pdf); await c.click('#btnReport'); for (let i = 0; i < 40 && !fs.existsSync(pdf); i++) await c.wait(300);
      if (fs.existsSync(pdf)) { require('child_process').execFileSync('pdftoppm', ['-png', '-r', '70', '-f', '1', '-l', '1', pdf, path.join(c.WORK, 'rep')]); const f = fs.readdirSync(c.WORK).find(x => /^rep-0*1\.png$/.test(x));
        if (f) { const b64 = fs.readFileSync(path.join(c.WORK, f)).toString('base64'); await c.ev(b => { const d = document.createElement('div'); d.id = 'tutImg'; d.style.cssText = 'position:fixed;left:0;top:0;right:0;height:900px;z-index:2147483643;background:rgba(8,11,15,.88);display:flex;align-items:center;justify-content:center'; d.innerHTML = `<img src="data:image/png;base64,${b}" style="height:860px;box-shadow:0 10px 40px #000;border-radius:4px">`; document.body.appendChild(d); }, b64); } }
    }),
  S('It has the KPIs, the team statistics, the shot and pass maps, a heat map and the players.', 'এতে থাকে KPI, দলের পরিসংখ্যান, শট আর পাসের ম্যাপ, হিটম্যাপ আর প্লেয়ারদের হিসাব।', null,
    { say: 'It has the K.P.I.s, the team statistics, the shot and pass maps, a heat map, and the players.' }),
  S('Excel gives a workbook with every tag, totals per player and per code, the KPIs and the substitutions.', 'Excel-এ পাবেন একটা ওয়ার্কবুক: প্রতিটা ট্যাগ, প্রতি প্লেয়ার আর কোডের মোট, KPI আর বদলি।',
    async c => { await c.ev(() => { const d = $('#tutImg'); if (d) d.remove(); }); }, { say: 'Excel gives a workbook with every tag, totals per player and per code, the K.P.I.s and the substitutions.' })
] },

{ title: 'Settings', bn: 'সেটিংস', lines: [
  S('The settings are where you make the app your own.', 'সেটিংসে অ্যাপটাকে নিজের মতো করে নেন।', async c => { await c.click('#btnSettings', { after: 500 }); }, { card: true }),
  S('Codes are the buttons of the code window: the name, the group, event or phase, the key, the words to say, the outcomes, and how many seconds the clip starts before and ends after.',
    'Codes হলো কোড উইন্ডোর বোতাম: নাম, গ্রুপ, ইভেন্ট না ফেজ, কী, বলার শব্দ, ফলাফলগুলো,<br>আর ক্লিপ কত সেকেন্ড আগে শুরু আর পরে শেষ হবে।',
    async c => { await c.click('#setTabs [data-st="codes"]', { after: 300 }); await c.hl('#setBody tbody tr:first-child', '', 6000, { dim: false }); }),
  S('Add your own codes at the bottom of the list.', 'তালিকার নিচে নিজের কোড যোগ করুন।',
    async c => { await c.ev(() => { const b = [...document.querySelectorAll('#setBody button')].find(x => /Add event code/.test(x.textContent)); b && b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); await c.wait(700);
      const r = await c.ev(() => { const b = [...document.querySelectorAll('#setBody button')].find(x => /Add event code/.test(x.textContent)); const q = b.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width * 2.2, h: q.height }; }); await c.hl(r, '', 2000, { dim: false }); }),
  S('Players holds both squads. You can paste a whole squad straight from Excel.', 'Players-এ দুই দলের স্কোয়াড। Excel থেকে পুরো স্কোয়াড সরাসরি পেস্ট করা যায়।',
    async c => { await c.click('#setTabs [data-st="players"]', { after: 1500 }); }),
  S('Outcomes and Labels are the results and the extra details a tag can have, like zone and side.', 'Outcomes আর Labels হলো ট্যাগের ফলাফল আর বাড়তি তথ্য – যেমন জোন আর সাইড।',
    async c => { await c.click('#setTabs [data-st="outcomes"]', { after: 1300 }); await c.click('#setTabs [data-st="labels"]', { after: 900 }); }),
  S('Voice commands holds your own whole phrases, and a box to test what the app understands.', 'Voice commands-এ আপনার নিজের পুরো বাক্য, আর অ্যাপ কী বুঝছে তা পরীক্ষা করার একটা বক্স।',
    async c => { await c.click('#setTabs [data-st="voice"]', { after: 400 }); }),
  S('KPIs are your targets, for example a pass completion of seventy-five percent. They appear in Stats and in the report.', 'KPI হলো আপনার লক্ষ্য, যেমন পাস কমপ্লিশন ৭৫%। এগুলো Stats আর রিপোর্টে দেখায়।',
    async c => { await c.click('#setTabs [data-st="kpis"]', { after: 400 }); }, { say: 'K.P.I.s are your targets, for example a pass completion of seventy-five percent. They appear in Stats, and in the report.' }),
  S('Templates are ready code windows for match analysis, opposition analysis or training, and your own.', 'Templates হলো তৈরি কোড উইন্ডো: ম্যাচ অ্যানালাইসিস, প্রতিপক্ষ অ্যানালাইসিস, ট্রেনিং – আর আপনার নিজেরগুলো।',
    async c => { await c.click('#setTabs [data-st="templates"]', { after: 400 }); }),
  S('General has the timing of voice and keys, push-to-talk, how strict the voice matching is, and more.', 'General-এ ভয়েস আর কী-এর টাইমিং, push-to-talk, ভয়েস মেলানোর কড়াকড়ি, আর আরও অনেক কিছু।',
    async c => { await c.click('#setTabs [data-st="general"]', { after: 400 }); }),
  S('Save settings keeps your changes; Cancel leaves everything as it was.', '“Save settings” পরিবর্তন রাখে; “Cancel” সব আগের মতো রেখে দেয়।', async c => { await c.wait(1200); await c.click('#setCancel'); await c.closeAll(); })
] },

{ title: 'Tracking: calibrate the pitch', bn: 'ট্র্যাকিং: মাঠ ক্যালিব্রেশন', lines: [
  S('Tracking means knowing where every player is, frame by frame. It powers the 2D and 3D views, distances, speeds, and the graphics that follow players.',
    'ট্র্যাকিং মানে প্রতিটা ফ্রেমে কোন প্লেয়ার কোথায় তা জানা। এটা দিয়েই চলে 2D-3D ভিউ, দূরত্ব, গতি,<br>আর প্লেয়ারের সাথে চলা গ্রাফিক্স।', null,
    { card: true, say: 'Tracking means knowing where every player is, frame by frame. It powers the two D and three D views, distances, speeds, and the graphics that follow players.' }),
  S('Open the Track tab.', 'Track ট্যাব খুলুন।', async c => { await c.seek(3); await tab(c, 'track'); }),
  S('Step one is the pitch calibration. It tells the app where the pitch lines are in the picture, so every point on the grass becomes a position in metres.',
    'প্রথম ধাপ মাঠ ক্যালিব্রেশন। এটা অ্যাপকে জানায় ছবিতে মাঠের লাইনগুলো কোথায় –<br>তাতে ঘাসের প্রতিটা বিন্দু মিটারে একটা অবস্থান হয়ে যায়।'),
  S('Pause on a picture of the wide camera, and click Calibrate at this frame.', 'ওয়াইড ক্যামেরার একটা ছবিতে থামান, আর “Calibrate at this frame”-এ ক্লিক করুন।',
    async c => { await c.ev(() => { const b = $('#tkCal'); b && b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); await c.wait(600); await c.click('#tkCal', { after: 900 }); }),
  S('On the right is the pitch. Click a point you can see in the picture – for example, where the halfway line meets the far touchline.',
    'ডানে মাঠের নকশা। ছবিতে দেখা যায় এমন একটা বিন্দুতে ক্লিক করুন – যেমন হাফওয়ে লাইন যেখানে দূরের টাচলাইনে মেশে।',
    async c => { await c.click('#calPitch [data-lm="lm32"]'); }),
  S('Then click the same point in the picture.', 'তারপর ছবিতে ঠিক সেই বিন্দুতে ক্লিক করুন।',
    async c => { c.state.calImg = async (X, Y) => c.ev(([X, Y, H]) => { const r = applyH(inv3(H), X, Y), cv = $('#calCv').getBoundingClientRect(); return [cv.left + r[0] * cv.width, cv.top + r[1] * cv.height]; }, [X, Y, CAL]);
      const p = await c.state.calImg(52.5, 0); await c.clickAt(p[0], p[1]); }),
  S('Do the same for four to six points: the near end of the halfway line, the centre circle, a corner of the penalty box and the corner flag.',
    'এভাবে চার থেকে ছয়টা বিন্দু দিন: হাফওয়ে লাইনের কাছের মাথা, সেন্টার সার্কেল, পেনাল্টি বক্সের কোণা আর কর্নার ফ্ল্যাগ।',
    async c => { for (const [lm, X, Y] of [['lm33', 52.5, 68], ['lm35', 52.5, 24.85], ['lm36', 52.5, 43.15], ['lm20', 88.5, 13.84], ['lm16', 105, 0]]) { await c.click(`#calPitch [data-lm="${lm}"]`, { ms: 300, after: 150 }); const p = await c.state.calImg(X, Y); await c.clickAt(p[0], p[1], { ms: 350, after: 200 }); } }),
  S('Points spread over the whole picture give the best result. Save the calibration.', 'পুরো ছবিতে ছড়ানো বিন্দু দিলে ফল সবচেয়ে ভালো হয়। ক্যালিব্রেশন সেভ করুন।',
    async c => { await c.wait(800); await c.click('#dlgFoot .primary', { after: 600 }); await c.closeAll(); }),
  S('The pitch lines are drawn over the video, so you can check that they fit.', 'মাঠের লাইনগুলো ভিডিওর ওপর আঁকা হয় – মিলছে কি না দেখে নিতে পারেন।',
    async c => { await c.hl('#videoWrap', '', 3000, { dim: false }); }),
  S('When the camera moves, the calibration follows it. For TV pictures, add a calibration for every wide shot.', 'ক্যামেরা নড়লে ক্যালিব্রেশনও সাথে চলে। টিভির ফুটেজে প্রতিটা ওয়াইড শটের জন্য আলাদা ক্যালিব্রেশন দিন।')
], setup: async c => { await calibrate(c); } },

{ title: 'Tracking: the AI finds the players', bn: 'ট্র্যাকিং: AI প্লেয়ার খোঁজে', lines: [
  S('Now let the AI find the players. Click Auto-detect players.', 'এবার AI-কে প্লেয়ার খুঁজতে দিন। “Auto-detect players”-এ ক্লিক করুন।',
    async c => { await c.seek(2.5); await c.ev(() => { const b = $('#aiRun'); b && b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); await c.wait(500); await c.click('#aiRun', { after: 700 }); },
    { card: true, say: 'Now let the A.I. find the players. Click: Auto-detect players.' }),
  S('Choose what to analyse: from here for a number of seconds, the clip in and out, or the whole video.', 'কী অ্যানালাইসিস করবেন বেছে নিন: এখান থেকে কয়েক সেকেন্ড, ক্লিপ ইন-আউটের অংশ, বা পুরো ভিডিও।',
    async c => { await c.click('#aiSecs', { count: 3 }); await c.page.keyboard.type('10', { delay: 90 }); }),
  S('Choose the model: Fast suits computers with eight gigabytes of memory; Accurate finds far-away players better.', 'মডেল বেছে নিন: Fast ৮ জিবি মেমরির কম্পিউটারের জন্য; Accurate দূরের প্লেয়ার ভালো খোঁজে।',
    async c => { await c.hl('#aiQ', '', 2500, { dim: false }); await c.page.selectOption('#aiBallMode', 'off').catch(() => {}); }),
  S('Click Start. The analysis runs in the background, so you can keep tagging. We skip the waiting here.', '“Start”-এ ক্লিক করুন। অ্যানালাইসিস পেছনে চলে, তাই ট্যাগ করতে থাকতে পারেন। এখানে অপেক্ষাটা বাদ দিচ্ছি।',
    async c => { await c.click('#dlgFoot .primary'); await c.cut(() => c.waitFor(() => Dlg.isOpen() && /AI results/.test($('#dlgTitle').textContent), 900000)); }),
  S('When it is done, check which kit colour belongs to which team. With the team colours set in the project, the app guesses it for you.', 'শেষ হলে দেখে নিন কোন জার্সির রং কোন দলের। প্রজেক্টে দলের রং দেওয়া থাকলে অ্যাপ নিজেই সেটা আন্দাজ করে নেয়।',
    async c => {
      await c.hl('#dlgBody table', 'Kit → team', 3000, { dim: false });
    }),
  S('Import the tracks.', 'ট্র্যাকগুলো ইমপোর্ট করুন।', async c => { await c.click('#dlgFoot .primary', { after: 800 }); await c.closeAll(); await c.ev(() => { const t = $('#tkOv'); if (t && !t.checked) t.click(); }); }),
  S('Every player now has a marker. The app sorts out who is who by itself: the players of both teams, the goalkeepers and the referee, while people off the pitch are left out.',
    'এখন প্রতিটা প্লেয়ারের একটা মার্কার আছে। কে কে – অ্যাপ নিজেই ঠিক করে: দুই দলের প্লেয়ার, গোলকিপার আর রেফারি;<br>মাঠের বাইরের লোকজন বাদ পড়ে।',
    async c => { await c.seek(3); await c.click('#btnPlay'); await c.wait(3500); await c.key('Space', 'Space'); }),
  S('Each track is in the list. To say who a track is, select it, and type: this is nine.', 'প্রতিটা ট্র্যাক তালিকায় আছে। কোন ট্র্যাক কে – বলতে চাইলে সেটা সিলেক্ট করে টাইপ করুন: “this is nine”।',
    async c => {
      await c.seek(3);
      const ps = await players(c, 'Home'); c.state.named = {};
      const pick = ps.slice().sort((a, b) => Math.abs(a.sx - 800) - Math.abs(b.sx - 800));
      if (!pick.length) return;
      await c.ev(id => { TR.sel = id; renderTrackTab(); paintTracking(true); }, pick[0].id);
      const row = `#tab-track [data-tk="${pick[0].id}"]`; await c.ev(s => { const e = document.querySelector(s); e && e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, row); await c.wait(400); await c.hl(row, '', 1200, { dim: false });
      await typeCmd(c, 'this is nine'); c.state.named[9] = pick[0].id;
      c.state.pick = pick;
    }),
  S('We name a few more players the same way.', 'একইভাবে আরও কয়েকজনের নাম দিচ্ছি।',
    async c => { const pick = c.state.pick || []; for (const [i, n] of [[1, 'four'], [2, 'seven']]) { if (!pick[i]) continue; await c.ev(id => { TR.sel = id; renderTrackTab(); paintTracking(true); }, pick[i].id); await c.hl(`#tab-track [data-tk="${pick[i].id}"]`, '', 700, { dim: false }); await typeCmd(c, 'this is ' + n); c.state.named[n] = pick[i].id; } })
], setup: async c => { await quickTracks(c); await c.seek(3); const ps = await players(c, 'Home'); const pick = ps.slice().sort((a, b) => Math.abs(a.sx - 800) - Math.abs(b.sx - 800));
  for (const [i, n] of [[0, 'nine'], [1, 'four'], [2, 'seven']]) { if (!pick[i]) continue; await c.ev(id => { TR.sel = id; renderTrackTab(); }, pick[i].id); await c.page.fill('#cmdInput', 'this is ' + n); await c.page.keyboard.press('Enter'); await c.wait(200); } } },

{ title: 'Tracking by hand and fixing tracks', bn: 'হাতে ট্র্যাকিং ও ট্র্যাক ঠিক করা', lines: [
  S('You can also track a player yourself. Turn tracking on with F8.', 'নিজেও কোনো প্লেয়ারকে ট্র্যাক করতে পারেন। F8 দিয়ে ট্র্যাকিং চালু করুন।',
    async c => { await c.seek(12.5); await c.ev(() => { document.activeElement && document.activeElement.blur(); }); await c.click('#videoWrap', { fx: 0.5, fy: 0.02, after: 150 }); await c.ev(() => { if (!video.paused) video.pause(); }); await c.seek(12.5); await c.key('F8', 'F8'); await c.wait(300); await c.ev(() => { const b = $('#tkToggle'); if (b && !/ON/.test(b.textContent)) b.click(); }); }, { card: true, say: 'You can also track a player yourself. Turn tracking on with F eight.' }),
  S('With the video paused, the AI puts a box on every person in the picture. A solid box means the player is tracked; a dashed box, not yet.',
    'ভিডিও থামানো থাকলে AI ছবির প্রত্যেকের গায়ে একটা বক্স বসায়। ভরাট রেখা মানে ট্র্যাক করা আছে; ড্যাশ রেখা মানে এখনও না।',
    async c => { await c.waitFor(() => pickBoxes().length > 5, 30000); await c.hl('#videoWrap', '', 3500, { dim: false }); }, { say: 'With the video paused, the A.I. puts a box on every person in the picture. A solid box means the player is tracked; a dashed box, not yet.' }),
  S('Click a box: that player gets his own track, and the app follows him while the video plays.', 'একটা বক্সে ক্লিক করুন: প্লেয়ারটা নিজের ট্র্যাক পায়, আর ভিডিও চলার সময় অ্যাপ তাকে অনুসরণ করে।',
    async c => { const b = await c.ev(() => { const r = [annView, trackView, video].map(e => e.getBoundingClientRect()).find(q => q.width); const bs = pickBoxes().filter(b => b.y > 0.25 && b.y + b.h < 0.9 && b.x > 0.3 && b.x < 0.85).sort((a, b) => b.h - a.h); const x = bs[0]; return x ? [r.left + (x.x + x.w / 2) * r.width, r.top + (x.y + x.h * 0.55) * r.height] : null; });
      await c.ev(() => { TR.sel = null; renderTrackTab(); paintTracking(true); }); if (b) await c.clickAt(b[0], b[1]); await c.wait(4500); }),
  S('It stops when the player is lost, when two players of the same kit overlap, or at a camera cut. Check, then click him again to go on. Escape stops it.',
    'প্লেয়ার হারিয়ে গেলে, একই জার্সির দুজন একে অপরকে ঢেকে দিলে, বা ক্যামেরা কাট হলে থামে।<br>দেখে নিয়ে আবার ক্লিক করুন। Esc চাপলে থামে।',
    async c => { await c.wait(1500); await c.key('Escape', 'Esc'); await c.ev(() => video.pause()); }),
  S('If a track is wrong somewhere, go there and click the right spot: the track is corrected from that point.', 'কোথাও ট্র্যাক ভুল হলে সেখানে গিয়ে সঠিক জায়গায় ক্লিক করুন: সেখান থেকে ট্র্যাক ঠিক হয়ে যায়।'),
  S('The tools in the Track tab repair tracks: split a track where it jumps to another player, join two pieces of one player, and link broken tracks automatically.',
    'Track ট্যাবের টুলগুলো ট্র্যাক মেরামত করে: অন্য প্লেয়ারে লাফ দিলে ভাগ করুন, একজনের দুই টুকরো জুড়ুন,<br>আর ভাঙা ট্র্যাক নিজে নিজে জোড়া লাগান।',
    async c => { await c.ev(() => { const b = $('#edEnd'); b && b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }); await c.wait(500); await hlU(c, ['#edEnd', '#edLink', '#edRoles'], 'Repair tools', 4500); }),
  S('Nothing the AI found is lost: every change is listed under Corrections, and can be undone.', 'AI যা পেয়েছে কিছুই হারায় না: প্রতিটা পরিবর্তন Corrections-এ থাকে, আর ফিরিয়ে আনা যায়।',
    async c => { await c.hl('#edLog', 'Corrections', 2500, { dim: false }); await c.key('F8', 'F8'); await c.wait(300); await trackingOff(c); }, { say: 'Nothing the A.I. found is lost: every change is listed under Corrections, and can be undone.' })
] },

{ title: 'The 2D pitch', bn: '2D মাঠ', lines: [
  S('Click 2D to see the tracked players from above.', 'উপর থেকে ট্র্যাক করা প্লেয়ারদের দেখতে 2D-তে ক্লিক করুন।',
    async c => { await c.seek(4); await c.click('#btn2D', { after: 900 }); }, { card: true, say: 'Click two D, to see the tracked players from above.' }),
  S('Their trails show where they ran. The darker part of the pitch is not in the picture.', 'ট্রেইল দেখায় কে কোথায় দৌড়েছে। মাঠের গাঢ় অংশটা ক্যামেরার ছবিতে নেই।',
    async c => { await c.click('#btnPlay'); await c.wait(3000); await c.key('Space', 'Space'); }),
  S('Choose its size, and what it shows, at the top of the panel.', 'প্যানেলের উপরে এর সাইজ আর কী দেখাবে – বেছে নিন।',
    async c => { await hlU(c, ['#p2size', '#p2trail'], '', 2200); await c.click('#p2close'); })
] },

{ title: 'Annotations: graphics on the video', bn: 'অ্যানোটেশন: ভিডিওর গ্রাফিক্স', lines: [
  S('Annotations are moving graphics, like on TV. They follow the players, and they lie on the grass in perspective.', 'অ্যানোটেশন হলো চলমান গ্রাফিক্স, ঠিক টিভির মতো। এগুলো প্লেয়ারদের সাথে চলে, আর পার্সপেক্টিভে ঘাসের ওপর শুয়ে থাকে।', null, { card: true }),
  S('Pause where the graphic should start, and click the star, Annotate. The palette opens on the left of the video.', 'যেখান থেকে গ্রাফিক শুরু হবে সেখানে থামান, আর তারা চিহ্ন – Annotate – চাপুন। ভিডিওর বাঁ দিকে প্যালেট খোলে।',
    async c => { await trackingOff(c); await c.seek(3); await c.click('#btnAnn', { after: 700 }); await c.ev(() => { $('#toast').style.visibility = 'hidden'; }); }),
  S('Choose a tool, a colour, and how long the graphic stays.', 'একটা টুল, একটা রং, আর গ্রাফিকটা কতক্ষণ থাকবে – বেছে নিন।',
    async c => { await hlU(c, ['#annBar [data-ann="spot"]', '#annBar [data-ann="caption"]'], 'Tools', 1500); await hlU(c, ['#annBar [data-acolor="#ffd23b"]', '#annBar [data-acolor="#ffffff"]'], 'Colour', 1200); await c.hl('#annDur', 'How long', 1200); }),
  S('Spotlight: click a player, and a pool of light follows him.', 'Spotlight: একজন প্লেয়ারে ক্লিক করুন – আলোর একটা বৃত্ত তাকে অনুসরণ করবে।',
    async c => { await c.click('#annBar [data-ann="spot"]'); const ps = await players(c, 'Home'); const p = ps[Math.floor(ps.length / 2)]; if (p) await clickPlayer(c, p); }),
  S('Name tag: a broadcast callout with his name.', 'Name tag: টিভির মতো একটা বক্সে তার নাম।',
    async c => { await c.click('#annBar [data-ann="label"]'); const id = (c.state.named || {})[9]; let p = id ? await c.feet(id) : null; if (!p) { const ps = await players(c, 'Home'); const q = ps[Math.floor(ps.length / 2) + 1] || ps[0]; if (q) p = [q.sx, q.sy]; } if (p) await c.clickAt(p[0], p[1] - 13); await answer(c, ''); await still(c); }),
  S('Distance: click two players, and the distance between them is painted on the grass, live.', 'Distance: দুজন প্লেয়ারে ক্লিক করুন – তাদের দূরত্ব ঘাসের ওপর লেখা হয়, লাইভ।',
    async c => { await c.click('#annBar [data-ann="link"]'); const ps = await players(c, 'Away'); if (ps.length > 3) { await clickPlayer(c, ps[1]); await clickPlayer(c, ps[3]); } }),
  S('Line: click several players, like a back four, then press Enter. Every gap is shown in metres.', 'Line: কয়েকজন প্লেয়ারে ক্লিক করুন, যেমন ব্যাক ফোর, তারপর Enter। প্রতিটা ফাঁক মিটারে দেখায়।',
    async c => { await c.click('#annBar [data-acolor="#3ef0ff"]'); await c.click('#annBar [data-ann="chain"]'); const ps = (await players(c, 'Away')).sort((a, b) => b.X - a.X).slice(0, 4).sort((a, b) => a.Y - b.Y); for (const p of ps) await clickPlayer(c, p); await c.key('Enter'); }),
  S('Let us clear these and look at zones.', 'এগুলো মুছে এবার জোন দেখি।', async c => { await c.ev(() => { TR.anns = []; annSelect(null); annChanged(); }); }),
  S('Zone: drag on the pitch to mark a space, and give it a name.', 'Zone: মাঠে টেনে একটা জায়গা চিহ্নিত করুন, আর একটা নাম দিন।',
    async c => { await c.click('#annBar [data-acolor="#2ecc71"]'); await c.click('#annBar [data-zshape="rect"]'); const a = await c.at(56, 30), b = await c.at(70, 44); await c.drag(a, b, 900); await answer(c, 'Space'); }),
  S('Zones come in many shapes: a circle, from its middle out to its edge,', 'জোনের অনেক আকার: সার্কেল – মাঝখান থেকে কিনারা পর্যন্ত টেনে,',
    async c => { await c.click('#annBar [data-acolor="#3ef0ff"]'); await c.click('#annBar [data-zshape="ellipse"]'); const a = await c.at(80, 26), b = await c.at(86, 26); await c.drag(a, b, 700); await answer(c, ''); }, { gap: 200 }),
  S('a triangle with three clicks,', 'তিন ক্লিকে ত্রিভুজ,',
    async c => { await c.click('#annBar [data-acolor="#ffd23b"]'); await c.click('#annBar [data-zshape="tri"]'); for (const p of [[44, 50], [56, 46], [50, 60]]) { const s = await c.at(...p); await c.clickAt(s[0], s[1], { ms: 300, after: 150 }); } await answer(c, ''); }, { gap: 200 }),
  S('or a polygon: click its corners, and press Enter.', 'অথবা বহুভুজ: কোণাগুলোতে ক্লিক করে Enter চাপুন।',
    async c => { await c.click('#annBar [data-acolor="#ff8c1a"]'); await c.click('#annBar [data-zshape="poly"]'); for (const p of [[64, 44], [72, 40], [79, 45], [75, 54], [65, 52]]) { const s = await c.at(...p); await c.clickAt(s[0], s[1], { ms: 280, after: 120 }); } await c.key('Enter'); await answer(c, 'Overload'); }),
  S('To change an annotation, click it with no tool chosen. You can recolour it, set when it starts and ends, or open its style.',
    'কোনো অ্যানোটেশন বদলাতে, টুল না নিয়ে সেটায় ক্লিক করুন। রং বদলান, কখন শুরু-শেষ ঠিক করুন, বা স্টাইল খুলুন।',
    async c => { await c.key('Escape', 'Esc'); await c.ev(() => annSetTool(null)); const s = await c.at(71, 48); await c.clickAt(s[0], s[1], { after: 500 }); await c.hl('#annSel', '', 2200, { dim: false }); }),
  S('In the style panel, a zone can get stripes or a grid, a see-through wall on its edge, and its sizes in metres.', 'স্টাইল প্যানেলে জোনে স্ট্রাইপ বা গ্রিড, কিনারায় স্বচ্ছ দেয়াল, আর মিটারে মাপ দেখানো যায়।',
    async c => { await c.click('#annSelStyle', { after: 500 }); await c.click('#annPop [data-aopt="wall"]', { after: 600 }); await c.click('#annPop [data-aopt="lengths"]', { after: 800 }); await c.click('#aoClose');
      await c.ev(() => { const a = TR.anns.find(x => x.shape === 'poly'); if (a && !(a.opt && a.opt.wall && a.opt.lengths)) { a.opt = Object.assign({}, a.opt, { wall: true, lengths: true }); annChanged(); } }); }),
  S('Delete removes the selected annotation, and Control Z brings it back.', 'Delete চাপলে সিলেক্ট করা অ্যানোটেশন মুছে যায়, আর Ctrl+Z ফিরিয়ে আনে।',
    async c => { await c.ev(() => { const a = TR.anns.find(x => x.shape === 'poly'); if (a && Ann.sel !== a.id) annSelect(a.id); document.activeElement && document.activeElement.blur(); }); await c.wait(400); await c.key('Delete', 'Delete'); await c.wait(1300); await c.key('Control+z', 'Ctrl + Z'); await c.wait(300); await c.ev(() => annSelect(null)); }),
  S('Offside line: click any player of the defending team. The line follows their second-last player, every frame.', 'Offside line: রক্ষণভাগের দলের যেকোনো প্লেয়ারে ক্লিক করুন। লাইনটা প্রতি ফ্রেমে তাদের শেষের আগের প্লেয়ারকে অনুসরণ করে।',
    async c => { await c.click('#annBar [data-acolor="#ff4757"]'); await c.click('#annBar [data-ann="offside"]'); const ps = await players(c, 'Away'); if (ps.length) await clickPlayer(c, ps[Math.floor(ps.length / 2)]); }),
  S('Team shape: click any player of a team, and the whole block is shaded, with its length and width.', 'Team shape: কোনো দলের যেকোনো প্লেয়ারে ক্লিক করুন – পুরো ব্লকটা রং হয়, দৈর্ঘ্য-প্রস্থসহ।',
    async c => { await c.ev(() => { TR.anns = TR.anns.filter(a => a.type !== 'zone' || a.shape === 'poly'); annChanged(); }); await c.click('#annBar [data-acolor="#2f7bff"]'); await c.click('#annBar [data-ann="shape"]'); const ps = await players(c, 'Home'); if (ps.length) await clickPlayer(c, ps[0]); }),
  S('Arrow: drag from where to where, for a pass or a run.', 'Arrow: কোথা থেকে কোথায় – টেনে দিন, পাস বা দৌড়ের জন্য।',
    async c => { await c.ev(() => { TR.anns = TR.anns.filter(a => a.type !== 'shape'); annChanged(); }); await c.click('#annBar [data-acolor="#ffffff"]'); await c.click('#annBar [data-ann="arrow"]'); const a = await c.at(52, 52), b = await c.at(70, 42); await c.drag(a, b, 900); await answer(c, ''); }),
  S('Caption: click on the video and type a title, like on TV.', 'Caption: ভিডিওতে ক্লিক করে একটা শিরোনাম লিখুন – টিভির মতো।',
    async c => { await c.click('#annBar [data-acolor="#ffd23b"]'); await c.click('#annBar [data-ann="caption"]'); const s = await c.at(60, 40); await c.clickAt(s[0], s[1]); await answer(c, 'Build-up | Spain overload the left side'); }),
  S('Many graphics can also be typed or spoken. Type: circle nine.', 'অনেক গ্রাফিক্স টাইপ করে বা বলেও দেওয়া যায়। টাইপ করুন: “circle nine”।',
    async c => { await c.ev(() => { Ann.color = '#3ef0ff'; }); await typeCmd(c, 'circle nine'); }),
  S('Or: triangle nine four seven.', 'অথবা: “triangle nine four seven”।', async c => { await c.ev(() => { Ann.color = '#ffd23b'; }); await typeCmd(c, 'triangle nine four seven'); }),
  S('Play the video: the graphics fade in, draw themselves and follow the players.', 'ভিডিও চালান: গ্রাফিক্সগুলো ধীরে ফুটে ওঠে, নিজেরাই আঁকা হয়, আর প্লেয়ারদের সাথে চলে।',
    async c => { await c.seek(2.4); await c.click('#btnPlay'); await c.wait(5200); await c.key('Space', 'Space'); await c.seek(4); }),
  S('The film button in the palette saves a video with the annotations burnt in, and in the playlist export you can tick Annotations, too.',
    'প্যালেটের ফিল্ম বোতাম অ্যানোটেশনসহ একটা ভিডিও সেভ করে; প্লেলিস্ট এক্সপোর্টেও “Annotations” টিক দিতে পারেন।',
    async c => { await c.hl('#annExport', '', 2600, { dim: false }); })
] },

{ title: 'The 3D view', bn: '3D ভিউ', lines: [
  S('Click 3D to see the same moment on a 3D pitch.', 'একই মুহূর্ত 3D মাঠে দেখতে 3D-তে ক্লিক করুন।',
    async c => { await c.seek(4); await c.click('#btn3D'); await c.waitFor(() => V3.open && V3.gl, 30000); await c.wait(1500); await c.ev(() => { const s = $('#p3size'); s.value = 'l'; s.dispatchEvent(new Event('change')); }); },
    { card: true, say: 'Click three D, to see the same moment on a three D pitch.' }),
  S('Your annotations are here too, painted on the grass exactly like on the video, while the walls and the name callouts stand up.', 'আপনার অ্যানোটেশনগুলোও এখানে – ভিডিওর মতোই ঘাসে আঁকা, আর দেয়াল ও নামের বক্সগুলো দাঁড়িয়ে থাকে।'),
  S('Drag to turn the camera, drag with the right button to move it, and use the mouse wheel to zoom.', 'ক্যামেরা ঘোরাতে টেনে নিন, ডান বোতাম দিয়ে টানলে সরে, আর মাউসের চাকা দিয়ে জুম।',
    async c => { const r = await c.box('#p3canvas'); const x = r.x + r.w * 0.6, y = r.y + r.h * 0.55; await c.drag([x, y], [x - 220, y - 25], 1100); await c.move(x, y); await c.page.mouse.down({ button: 'right' }); await c.move(x + 120, y + 40, 800); await c.page.mouse.up({ button: 'right' }); for (let i = 0; i < 6; i++) { await c.page.mouse.wheel(0, -120); await c.wait(120); } }),
  S('The camera menu has ready views: the TV camera, tactical, top-down, behind either goal, and through a player\'s eyes.', 'ক্যামেরা মেনুতে তৈরি ভিউ: টিভি ক্যামেরা, ট্যাকটিক্যাল, উপর থেকে, দুই গোলের পেছন থেকে, আর প্লেয়ারের চোখ দিয়ে।',
    async c => { for (const v of ['tactical', 'top', 'broadcast']) { await c.hl('#p3cam', '', 0, { dim: false }); await c.page.selectOption('#p3cam', v).catch(() => {}); await c.wait(1500); await c.unhl(); } },
    { say: 'The camera menu has ready views: the T.V. camera, tactical, top down, behind either goal, and through a player\'s eyes.' }),
  S('You can draw zones in 3D as well. With the palette open, choose the triangle and click three corners on the grass.', '3D-তেও জোন আঁকা যায়। প্যালেট খোলা রেখে ত্রিভুজ বেছে নিন, আর ঘাসে তিনটা কোণায় ক্লিক করুন।',
    async c => {
      await c.ev(() => { if (!Ann.on) annOpen(); $('#toast').style.visibility = 'hidden'; }); await c.click('#annBar [data-acolor="#2ecc71"]'); await c.click('#annBar [data-zshape="tri"]');
      const base = await c.ev(() => { const ps = TR.tracks.map(k => annPos(k, video.currentTime)).filter(p => p && p.m).map(p => p.m); const cx = ps.reduce((s, p) => s + p[0], 0) / ps.length, cy = ps.reduce((s, p) => s + p[1], 0) / ps.length; return [cx, cy]; });
      for (const [dx, dy] of [[4, -16], [14, -20], [12, -8]]) { const s = await c.at3(base[0] + dx, base[1] + dy); await c.clickAt(s[0], s[1], { ms: 350, after: 200 }); }
      await answer(c, 'Press');
    }, { say: 'You can draw zones in three D as well. With the palette open, choose the triangle, and click three corners on the grass.' }),
  S('Replay plays any moment in 3D, from any camera, and can save it as a video. The camera button saves a 3D picture.', 'Replay যেকোনো মুহূর্ত 3D-তে যেকোনো ক্যামেরা থেকে চালায়, আর ভিডিও হিসেবে সেভ করে। ক্যামেরা বোতাম একটা 3D ছবি সেভ করে।',
    async c => { await c.ev(() => annSetTool(null)); await c.hl('#p3replayBtn', 'Replay', 2400, { dim: false }); await c.hl('#p3shot', '3D picture', 1800, { dim: false }); await c.click('#p3close'); },
    { say: 'Replay plays any moment in three D, from any camera, and can save it as a video. The camera button saves a three D picture.' })
] },

{ title: 'Positions and season', bn: 'পজিশন আর সিজন', lines: [
  S('The Positions tab turns the tracking into numbers: the team\'s width and length, the height of the defensive line, its compactness, and for every player the distance, top speed and sprints.',
    'Positions ট্যাব ট্র্যাকিংকে সংখ্যায় বদলায়: দলের প্রস্থ-দৈর্ঘ্য, ডিফেন্সিভ লাইনের উচ্চতা, কম্প্যাক্টনেস,<br>আর প্রতিজনের দৌড়ানো দূরত্ব, সর্বোচ্চ গতি আর স্প্রিন্ট।',
    async c => { await c.ev(() => annClose()); await tab(c, 'pos'); await c.hl('#right', '', 4000, { dim: false, pad: 0 }); }, { card: true }),
  S('These are estimates from video, and the box at the top says how much data they rest on.', 'এগুলো ভিডিও থেকে অনুমান; উপরের বক্সে লেখা থাকে কতটা ডেটার ওপর ভিত্তি করে।'),
  S('Season puts your matches together: totals across matches, trends, and a search for clips over the whole season.', 'Season আপনার সব ম্যাচ একসাথে করে: সব ম্যাচ মিলিয়ে মোট, ট্রেন্ড, আর পুরো সিজনে ক্লিপ খোঁজা।',
    async c => { await tab(c, 'season'); await c.hl('#right', '', 3500, { dim: false, pad: 0 }); })
] },

{ title: 'Saving, backups and help', bn: 'সেভ, ব্যাকআপ আর হেল্প', lines: [
  S('The project saves itself every minute, and Control S saves at once. A backup copy is kept every ten minutes.', 'প্রজেক্ট প্রতি মিনিটে নিজে নিজে সেভ হয়, আর Ctrl+S চাপলে সাথে সাথে। প্রতি ১০ মিনিটে একটা ব্যাকআপ কপিও থাকে।',
    async c => { await c.key('Control+s', 'Ctrl + S'); }, { card: true }),
  S('If the computer crashes, the next start offers to bring your work back.', 'কম্পিউটার হঠাৎ বন্ধ হয়ে গেলে, পরের বার চালু করলে অ্যাপ আপনার কাজ ফিরিয়ে আনতে চায়।'),
  S('The File menu opens other projects, saves a copy, restores a backup, and imports XML timelines or a list of players.', 'File মেনু থেকে অন্য প্রজেক্ট খোলা, কপি সেভ, ব্যাকআপ ফেরানো, আর XML টাইমলাইন বা প্লেয়ারের তালিকা ইমপোর্ট করা যায়।',
    async c => { const b = await c.ev(() => { const m = [...document.querySelectorAll('.menubtn')].find(x => /File/.test(x.textContent)); const r = m.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await c.clickAt(b[0], b[1], { after: 3800 }); await c.move(800, 450, 400); }),
  S('Help has the keyboard shortcuts and tips, and opens the User Guide and the Documentation.', 'Help-এ কীবোর্ড শর্টকাট আর টিপস আছে, আর এখান থেকে User Guide ও Documentation খোলে।',
    async c => { await tab(c, 'help'); await hlU(c, ['#hlpGuide', '#hlpDocs'], 'User Guide · Documentation', 3000); }),
  S('That is the whole tour. Start with a short clip: tag a few passes and shots, make a playlist, and try a zone and a distance. Enjoy your analysis!',
    'এই ছিল পুরো ট্যুর। ছোট একটা ক্লিপ দিয়ে শুরু করুন: কয়েকটা পাস আর শট ট্যাগ করুন, একটা প্লেলিস্ট বানান,<br>আর একটা জোন আর দূরত্ব দিয়ে দেখুন। অ্যানালাইসিস উপভোগ করুন!', null, { card: { n: 'THANK YOU', t: 'Enjoy your analysis', b: 'অ্যানালাইসিস উপভোগ করুন' } })
] }
];
// annotation chapter: every step ends on the still picture at 3 s
module.exports.filter(ch => /^Annotations/.test(ch.title)).forEach(ch => ch.lines.forEach(l => { if (l.act) { const a = l.act; l.act = async c => { await a(c); await still(c); }; } }));
