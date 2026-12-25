// Chapter: the whole clip in numbers – the data chart made from the tags and the tracking of the clip
// (tagging/chart.py writes data/summary.json and the chart pictures; every number of the narration comes from there).
'use strict';
const path = require('path'), fs = require('fs');
const { L, ensureTagged, ensureTracking, reset, hold, showImage, hideImage, M } = require('./common.js');
const SUM = path.join(__dirname, 'data', 'summary.json');
const S = fs.existsSync(SUM) ? JSON.parse(fs.readFileSync(SUM, 'utf8')) : { lines: [{ en: 'The numbers of the clip are not made yet.' }] };
const img = f => path.isAbsolute(f) ? f : path.join(__dirname, 'data', f);
module.exports = [
{ title: 'The whole clip in numbers', sub: S.sub || 'Chelsea v Liverpool, tagged and tracked', before: async c => { await ensureTagged(c); await ensureTracking(c); await reset(c, { t: M.T0 }); }, after: async c => { await hideImage(c); }, lines:
  S.lines.map((l, i) => L(l.en, l.image ? async c => { await hideImage(c); await showImage(c, img(l.image), l.title || ''); await hold(c, 0.5); } : (l.hide ? async c => { await hideImage(c); } : null), Object.assign({}, i === 0 ? { card: true } : {}, l.say ? { say: l.say } : {}))) }
];
