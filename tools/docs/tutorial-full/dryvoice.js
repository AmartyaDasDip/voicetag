// a voice dir with estimated durations only (to try the filming before the real voice is made)
const fs = require('fs'), path = require('path');
const lines = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const d = {}; lines.forEach(l => { d[l.id] = Math.max(1.2, l.en.split(/\s+/).length / 2.55); });
fs.writeFileSync(path.join(out, 'durations.json'), JSON.stringify(d));
console.log(Object.keys(d).length, 'lines,', Object.values(d).reduce((a, b) => a + b, 0).toFixed(0), 's');
