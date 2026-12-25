// The moments of the video (seconds) the chapters use, all real moments of the clip (checked by eye where a player is
// named). The clip: 25:41 – 33:20 of the first half (the clock on the screen turns 25:42 at 1.0 s); Liverpool attack the
// right goal, Chelsea the left one. From 26 s: Liverpool press Chelsea's goalkeeper, who passes out at 28.65 s.
'use strict';
module.exports = {
  clockAt: 1.0, clock: '25:42', kickoff: -1541.0,    // the clock on the screen: match time = video time + 1541 s
  cal: 26.0,          // the calibration chapter (halfway line, centre circle, right penalty box, far corner)
  ai: 26.5,           // the AI chapter: 4 s from here
  T0: 27.0, S0: 27.4, // the graphics chapters: Martínez on the ball, Liverpool pressing
  board: 29.6,        // the tactic board: his pass on its way
  t3d: 27.4,          // the 3D view
  watch: 26.0,        // watching the video
  // the goalkeeper's pass (number one, Martínez – seen): its time, start and end on the small pitch (%, home attacking right)
  pass: { t: 28.65, num: 1, word: 'one', x: 5.7, y: 42.6, x2: 8.6, y2: 14.7 },
  typing: [
    { t: 323.9, cmd: 'ten shot blocked', en: 'Type what happened, in the order you would say it: the player, the code, and the outcome. For example: ten, shot, blocked.', enter: 'Press Enter. The tag is made at this moment, for number ten, Palmer, with its outcome: his shot was deflected onto the post.' },
    { t: 28.65, cmd: 'goalkeeper pass successful', en: 'Players can be said by number, by name, or by position: goalkeeper, pass, successful.' },
    { t: 72.5, cmd: 'colwill foul committed defensive third', en: 'Labels go in the same sentence: Colwill, foul committed, defensive third.' },
    { t: 90.6, cmd: 'same player yellow card', en: 'Same player uses the player of the last tag again: same player, yellow card.' }
  ],
  voice: [
    { t: 323.9, cmd: 'ten shot blocked', en: 'Now simply say what happened: ten, shot, blocked.' },
    { t: 326.05, cmd: 'same player shot off target', en: 'Same player repeats the last player: same player, shot, off target. The rebound went into the side netting.' },
    { t: 385.5, cmd: 'mac allister foul committed', en: 'The opponents are said the same way, by name or number: Mac Allister, foul committed.' }
  ],
  clip: { in: 115.5, out: 122.5, name: 'Liverpool free kick' },
  taggedLine: 'From here on, the whole clip is tagged: the fouls, free kicks, cards and shots checked by eye, and the passes, possession and ball recoveries estimated from the tracking.',
  caption: 'Build-up | Liverpool press the keeper',
  ana: { vision: [[75, 42], [72, 29]], scan: [[77, 46], [95, 31]], passes: [98.4, 31.6], shadow: [[88.8, 26.9], [98.4, 31.6]], space: [80, 35], freekick: [84, 40], grid: [62, 40] },
  zones: { circle: [[72, 40], [78.5, 40]], diamond: [[78, 8], [90, 20]], hex: [[56, 36], [66, 46]], overload: [75, 30] },
  cw: [28.65, 33.3, 40.0], cwOutcome: 'Successful', cwPlayer: 1,
  tags: [[28.65, 'goalkeeper pass successful'], [72.5, 'colwill foul committed'], [90.6, 'same player yellow card'], [323.9, 'ten shot blocked'], [326.05, 'same player shot off target'], [385.5, 'mac allister foul committed'], [399.6, 'same player yellow card']]
};
