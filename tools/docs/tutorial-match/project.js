// The tagged and tracked clip as a project of its own (to open in the app), with its match report as a PDF:
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/tutorial-match/project.js \
//        <out dir> <clip> <tracking.json> [tags.json]
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const { teams, ensureTracking, ensureTagged, NAME } = require('./common.js');
const OUT = path.resolve(process.argv[2]), CLIP = process.argv[3], CACHE = process.argv[4], TAGGED = process.argv[5] || path.join(__dirname, 'data', 'tags.json');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const h = await launch({ userData: path.join(OUT, 'profile') }); const page = h.page;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(OUT, 'projects'), name: NAME, copy: true }))) throw new Error('no project');
    const c = { ev: h.ev, state: {}, CACHE, TAGGED, CLIP, OUT, makeProject: o => makeProject(h, o) };
    await teams(c); await ensureTracking(c); await ensureTagged(c);
    await h.ev(() => {
      ['Home', 'Away'].forEach(tm => config.players.filter(p => (p.team || 'Home') === tm).forEach((p, i) => { match.squad[p.id] = i < 11 ? 'start' : 'sub'; }));
      match.info.date = '2026-12-05'; match.info.competition = 'Premier League'; match.info.venue = 'Home'; match.info.opponent = 'Liverpool';
      if (project.info) Object.assign(project.info, { date: '2026-12-05', competition: 'Premier League', season: '2026/27', source: 'TV broadcast' });
      TR.settings.overlay = false; renderAll();
    });
    await h.ev(async () => { await saveProject(); });
    await h.wait(1500);
    const file = await h.ev(() => project.file);
    log('project', file, (fs.statSync(file).size / 1e6).toFixed(1), 'MB');
    const pdf = path.join(OUT, NAME + ' - match report.pdf'); fs.rmSync(pdf, { force: true });
    await h.save(pdf); await h.ev(() => $('#btnReport').click());
    for (let i = 0; i < 120 && !fs.existsSync(pdf); i++) await h.wait(500);
    log('report', fs.existsSync(pdf) ? pdf : 'NOT MADE');
    const xl = path.join(OUT, NAME + ' - tags.xlsx'); fs.rmSync(xl, { force: true });
    await h.save(xl); await h.ev(() => $('#btnXlsx').click());
    for (let i = 0; i < 60 && !fs.existsSync(xl); i++) await h.wait(500);
    log('excel', fs.existsSync(xl) ? xl : 'NOT MADE');
  } catch (e) { log('ERROR', e.stack); process.exitCode = 1; }
  await h.close();
})();
