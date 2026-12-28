// Reference tables for the Documentation, read out of the running app (so they always match the code):
//   xvfb-run -a node tools/docs/dump-ref.js        → docs/src/ref/*.html (included by documentation.html)
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const REPO = path.join(__dirname, '..', '..');
const { _electron: electron } = require(path.join(REPO, 'node_modules', 'playwright-core'));
const OUT = path.join(REPO, 'docs', 'src', 'ref');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'tq-ref-'));
  const app = await electron.launch({ executablePath: path.join(REPO, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron'),
    args: ['--no-sandbox', REPO], env: Object.assign({}, process.env, { TACTIQ_USERDATA: UD, HOME: path.join(UD, 'home') }), timeout: 120000 });
  const page = await app.firstWindow();
  await page.waitForFunction(() => document.readyState === 'complete' && typeof ANN_OPTS !== 'undefined' && typeof DEFAULT_CONFIG === 'function', null, { timeout: 60000 });
  const ref = await page.evaluate(() => {
    const e = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const table = (head, rows, cls = '') => `<table class="${cls}"><tr>${head.map(h => `<th>${e(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
    const d = DEFAULT_CONFIG(), oc = Object.fromEntries(d.outcomes.map(o => [o.id, o.name]));
    const out = {};
    out.codes = table(['Code', 'Category', 'Type', 'Key', 'Say', 'Outcomes', 'Lead / lag'], d.codes.map(c => [`<b>${e(c.name)}</b>`, e(c.category), c.type === 'duration' ? 'phase' : 'event', `<kbd>${e(c.hotkey)}</kbd>`, e(c.say), e(c.outcomes.map(id => oc[id]).join(', ') || '—') + (c.def ? ` (default ${e(oc[c.def])})` : ''), `${c.lead} / ${c.lag} s`]), 'wrap');
    out.outcomes = table(['Outcome', 'Kind', 'Key', 'Say'], d.outcomes.map(o => [`<b>${e(o.name)}</b>`, o.type === 'pos' ? 'positive' : 'negative', `<kbd>${e(o.hotkey)}</kbd>`, e(o.say)]));
    out.labels = table(['Group', 'Labels (say)'], d.labelGroups.map(g => [`<b>${e(g.name)}</b>`, g.labels.map(l => `${e(l.name)} (<i>${e(l.say)}</i>)`).join(' · ')]), 'wrap');
    out.kpis = table(['KPI', 'Code', 'Measure', 'Target'], d.kpis.map(k => [e(k.name), e(k.codeId), k.metric === 'pct' ? 'success %' : 'count', `${e(k.cmp)} ${k.target}`]));
    const G = d.general, gdesc = {
      offset: 'voice reaction offset (s) – a voice tag is placed this much before you started speaking', hotkeyOffset: 'button / key offset (s)',
      strictness: 'voice matching strictness (0–1); lower accepts more mis-heard words', beep: 'beep when a tag is recorded', xmlCode: 'XML timeline rows: code, player or both',
      homeName: 'home team name', awayName: 'away team name', voiceControl: 'voice controls (undo / pause / play / rewind)', useGrammar: 'only listen for my words (restricted grammar)',
      ptt: 'push-to-talk', pttKey: 'push-to-talk key', samePlayerSay: 'words for “same player”', askLocation: 'ask for the location after each tag', autoZone: 'fill Zone / Side from the location',
      freezeDur: 'drawing freeze time (s)', titleDur: 'title card length (s)', micKey: 'voice on / off key', homeColor: 'home colour', awayColor: 'away colour', pitchL: 'pitch length (m)', pitchW: 'pitch width (m)', updateCheck: 'check for a new version once a day' };
    out.general = table(['Setting', 'Default', 'Meaning'], Object.keys(G).map(k => [`<code>${k}</code>`, `<code>${e(JSON.stringify(G[k]))}</code>`, e(gdesc[k] || '')]), 'wrap');
    out.controls = table(['Command', 'Words'], CONTROL_WORDS.map(c => [`<b>${c.cmd}</b>`, c.aliases.map(e).join(', ')]), 'wrap');
    out.annTypes = table(['Type (<code>type</code>)', 'Tool', 'Players', 'What the palette says'], Object.entries(ANN_TYPES).map(([k, t]) => [`<code>${k}</code>`, `${t.icon} ${e(t.name)}`, t.picks === 99 ? '2 or more' : t.picks ? String(t.picks) : (t.drag ? 'drag' : '—'), e(t.hint)]), 'wrap');
    out.zshapes = table(['<code>shape</code>', 'Shape', 'Drawn by'], Object.entries(ANN_ZSHAPES).map(([k, z]) => [`<code>${k}</code>`, `${z.icon} ${e(z.name)}`, e(z.hint)]), 'wrap');
    out.annOpts = Object.entries(ANN_OPTS).map(([k, list]) => `<h4>${ANN_TYPES[k] ? ANN_TYPES[k].icon + ' ' + e(ANN_TYPES[k].name) : e(k)} <span class="muted">(<code>${k}</code>)</span></h4>` +
      table(['Option', 'Key', 'Choices', 'Default'], list.map(o => [e(o.label), `<code>${o.k}</code>`, o.type === 'bool' ? 'on / off' : o.choices ? o.choices.map(c => e(c[1])).join(' · ') : e(o.type), o.type === 'bool' ? (o.def ? 'on' : 'off') : e((o.choices && (o.choices.find(c => c[0] === o.def) || [])[1]) || String(o.def))]), 'wrap')).join('');
    out.grammar = `<p><b>Always listened for</b> (${ANN_GRAMMAR.length} words): ${ANN_GRAMMAR.map(e).join(', ')}.</p><p><b>Only while the ✨ palette is open</b> (${ANN_GRAMMAR_OPEN.length} words): ${ANN_GRAMMAR_OPEN.map(e).join(', ')}.</p>`;
    out.say = table(['Pattern (after the words are normalised)', 'Annotation'], ANN_SAY.map(s => [`<code>${e(String(s.re).slice(1, -1))}</code>`, `${ANN_TYPES[s.type].icon} ${e(ANN_TYPES[s.type].name)}`]), 'wrap');
    return out;
  });
  Object.entries(ref).forEach(([k, v]) => fs.writeFileSync(path.join(OUT, k + '.html'), v + '\n'));
  console.log('wrote', Object.keys(ref).join(', '));
  try { await app.close(); } catch (e) { /* */ }
  fs.rmSync(UD, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });
