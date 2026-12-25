// The guide's tracking of the whole video: the AI run of prep.js (kept by the app as tracking_data/ai_run_*.json) is
// imported again into a project that has a pitch calibration for every second of the video (made by the camera fit of
// tools/docs/tutorial-match/camfit), so "who is who" knows the pitch at every moment: players of both teams, the
// goalkeepers, the referee, and the people outside the lines left out. The result is kept in a file the film loads.
//   cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/tutorial-match/import.js \
//        <out.json> <clip> <calibrations.json> <ai_run.json>
'use strict';
const path = require('path'), fs = require('fs');
const REPO = path.join(__dirname, '..', '..', '..');
const { launch, makeProject } = require(path.join(REPO, 'tests', 'e2e', 'harness.js'));
const { TEAMS } = require('./match.js');
const OUT = path.resolve(process.argv[2]), CLIP = process.argv[3], CAL = process.argv[4], RUN = process.argv[5];
(async () => {
  const dir = path.join(path.dirname(OUT), 'import-' + path.basename(OUT, '.json')); fs.rmSync(dir, { recursive: true, force: true });
  const h = await launch({ userData: path.join(dir, 'profile') }); const page = h.page, ev = h.ev, wait = h.wait;
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  try {
    await page.setViewportSize({ width: 1600, height: 1000 });
    if (!(await makeProject(h, { video: CLIP, dir: path.join(dir, 'proj'), name: 'Chelsea v Liverpool' }))) throw new Error('no project');
    const cals = JSON.parse(fs.readFileSync(CAL, 'utf8')), run = JSON.parse(fs.readFileSync(RUN, 'utf8'));
    log(cals.length, 'calibrations;', run.result.tracks.length, 'AI tracks,', run.result.ball.length, 'ball frames');
    const r = await ev(({ cals, run, T }) => {
      const g = config.general; g.homeName = T.home.name; g.awayName = T.away.name; g.homeColor = T.home.color; g.awayColor = T.away.color; saveConfig();
      if (project.info) { project.info.home = T.home.name; project.info.away = T.away.name; }
      // the landmarks of the pitch that are in the picture become the calibration's points (as if clicked)
      const LM = [[0, 0], [52.5, 0], [105, 0], [0, 68], [52.5, 68], [105, 68], [52.5, 24.85], [52.5, 43.15], [16.5, 13.84], [16.5, 54.16], [88.5, 13.84], [88.5, 54.16], [0, 13.84], [0, 54.16], [105, 13.84], [105, 54.16]];
      TR.cals = cals.map((c, k) => { const Hi = inv3(c.H); const pts = LM.map((p, i) => { const q = applyH(Hi, p[0], p[1]); return q && q[2] > 0 && q[0] > 0.01 && q[0] < 0.99 && q[1] > 0.01 && q[1] < 0.99 ? { lm: 'a' + i, img: [q[0], q[1]], pitch: p } : null; }).filter(Boolean);
        return { id: 'a' + k, t: c.t, type: 'hom', points: pts, H: c.H, blend: true, w: 1280, h: 720, auto: true }; });
      const res = run.result, cl = res.clusters || [];
      const hex = s => [1, 3, 5].map(i => parseInt(s.substr(i, 2), 16)), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const hc = hex(T.home.color), ac = hex(T.away.color);
      const swap = cl.length === 2 && d(cl[0], hc) + d(cl[1], ac) > d(cl[0], ac) + d(cl[1], hc);
      aiImport(res, { A: swap ? 'Away' : 'Home', B: swap ? 'Home' : 'Away', other: 'Neutral', min: 1, ball: true, keepOff: false, replace: true });
      AI.last = { result: res, opts: run.opts };
      // the goalkeepers (their kits are neither team's): Liverpool's yellow kit, and whoever stays on the goal line of
      // a goal most of his time – the right goal is Chelsea's in this half, the left one Liverpool's
      const yellow = c => !!c && c[0] > 165 && c[1] > 170 && c[2] < 150;
      const gks = [];
      TR.tracks.forEach(tk => {
        if (tk.kind === 'ball' || tk.kind === 'ref') return;
        const P = tk.points.filter(p => p.vis === 'v' && p.x != null);
        let n = 0, R = 0, Lf = 0;
        for (let i = 0; i < P.length; i += 3) { const m = toPitch(P[i].t, P[i].x, P[i].y); if (!m) continue; n++; if (m[0] > 96.5 && Math.abs(m[1] - 34) < 11) R++; if (m[0] < 8.5 && Math.abs(m[1] - 34) < 11) Lf++; }
        const team = yellow(tk.ai && tk.ai.colour) ? 'Away' : P.length >= 25 && n >= 8 && R / n >= 0.75 ? 'Home' : P.length >= 25 && n >= 8 && Lf / n >= 0.75 ? 'Away' : null;
        if (!team) return;
        tk.kind = 'player'; tk.team = team; tk.label = 'GK'; tk.role = ''; tk.color = ''; if (tk.ai) { tk.ai.role = 'gk'; tk.ai.why = team === 'Away' && yellow(tk.ai.colour) ? 'the yellow goalkeeper kit' : 'stays on the goal line'; }
        gks.push(tk.id);
      });
      const kinds = {}; TR.tracks.forEach(tk => { const k = tk.kind + ':' + tk.team + (tk.label === 'GK' || (tk.ai && tk.ai.role === 'gk') ? ':gk' : ''); kinds[k] = (kinds[k] || 0) + 1; });
      return { clusters: cl, swap, kinds, gks: gks.length };
    }, { cals, run, T: TEAMS });
    log('imported', JSON.stringify(r));
    const data = await ev(() => ({ tracks: JSON.parse(TrackJson.all()), camera: TR.camera || [], cals: TR.cals, shots: TR.shots || [], cuts: TR.cuts || [] }));
    fs.writeFileSync(OUT, JSON.stringify(data));
    log('saved', OUT, (fs.statSync(OUT).size / 1e6).toFixed(1), 'MB,', data.tracks.length, 'tracks');
  } catch (e) { log('ERROR', e.stack); process.exitCode = 1; }
  await h.close();
})();
