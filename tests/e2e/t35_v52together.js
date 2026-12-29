// 5.2: 🎞 several matches together – totals per match, all Build-ups one after another across three videos, one video + XML,
// Excel, one project out of them. The third video is 720p, 25 fps, without sound
const { launch, check, summary, makeProject, REPO } = require('./harness');
const fs = require('fs'), { spawnSync } = require('child_process');
fs.rmSync('/tmp/e2e/home_t35_v52together', { recursive: true, force: true });
(async () => {
  const h = await launch(); const page = h.page, D = '/tmp/e2e/proj35';
  try {
    check('project', await makeProject(h, { video: '/tmp/clips/c1.mp4', dir: D, name: 'M1', home: 'Barnet', away: 'Arsenal' }));
    await h.ev(async () => {
      config.players.push({ id: 'pz', team: 'Home', num: 9, name: 'Test Nine', pos: 'Striker', say: '', hotkey: '' }); VOC = buildVocab(config); match.info.date = project.info.date = '2026-11-01'; match.kickoffs['1'] = 0;
      const c = id => VOC.codesById[id]; toggleDuration(c('buildup'), 3); toggleDuration(c('buildup'), 6); toggleDuration(c('buildup'), 9); toggleDuration(c('buildup'), 12);
      c('pass').lead = 1; c('pass').lag = 1; const p = tagInstant(c('pass'), 4.5, { player: VOC.playersById.pz }); setLabel(p, config.labelGroups[0], config.labelGroups[0].labels[0]); await saveProject(false);
    }); await h.wait(1500);
    const f1 = await h.ev(() => project.file), base = JSON.parse(fs.readFileSync(f1, 'utf8'));
    // match 2: Barnet away (their tags are on the Away side), other code ids; match 3: silent 720p
    const make = (n, vid, home, away, side, date) => { const p = JSON.parse(JSON.stringify(base)), dir = `${D}/x${n}`; fs.mkdirSync(dir, { recursive: true }); p.video = { path: vid, name: vid.split('/').pop(), size: 0 }; p.config.general.homeName = home; p.config.general.awayName = away; p.match.info.date = date; p.match.info.opponent = away; p.project.info.home = home; p.project.info.away = away;
      p.events.forEach(e => { e.team = side; }); if (n === 2) { const c = p.config.codes.find(c => c.id === 'buildup'); c.id = 'other77'; c.name = 'build-up'; p.events.forEach(e => { if (e.codeId === 'buildup') { e.codeId = 'other77'; e.code = 'build-up'; } }); }
      p.events.forEach(e => { e.t += n; e.start += n; e.end += n; }); const f = `${dir}/project.tactiq`; fs.writeFileSync(f, JSON.stringify(p)); return f; };
    const f2 = make(2, '/tmp/clips/c2.mp4', 'Chelsea', 'Barnet', 'Away', '2026-11-08'), f3 = make(3, '/tmp/gone/mm_silent.mp4', 'Barnet', 'Leeds', 'Home', '2026-11-15');
    await h.ev(fs_ => fs_.forEach(([f, t]) => addToLibrary(f, JSON.parse(t), t)), [f2, f3].map(f => [f, fs.readFileSync(f, 'utf8')]));
    // a tag of the open project that is not saved yet counts
    await h.ev(() => tagInstant(VOC.codesById.shot, 14, { source: 'button' }));
    await page.click('#rightTabs [data-tab="season"]'); await h.wait(700); await page.click('#seTogether'); await h.wait(500);
    const T = () => h.ev(() => Object.fromEntries([...document.querySelectorAll('#togTab tr[data-code]')].map(r => [r.dataset.code, [...r.cells].slice(1).map(c => c.textContent)])));
    let t = await T(); check('totals per match: 2 build-ups each, 6 together, although one match names it differently', JSON.stringify(t['build-up']) === '["2","2","2","6","2"]', JSON.stringify(t));
    check('the unsaved shot counts', t.shot && t.shot[0] === '1', JSON.stringify(t.shot));
    check('Barnet plays in all three (home and away)', await h.ev(() => /^Barnet \(3 matches\)/.test(document.querySelector('#togTeam').options[1].textContent)));
    await page.selectOption('#togTeam', 'Barnet'); await h.wait(150); t = await T(); check('… and their build-ups are 6', t['build-up'][3] === '6');
    await page.click('#togTab tr[data-code="build-up"] td:first-child'); await h.wait(200);
    check('only the build-ups: 6 clips', await h.ev(() => TOG.list.length === 6 && document.querySelectorAll('.mmr').length === 6 && document.querySelectorAll('.mmm').length === 3));

    // ---- playing across the videos; the third video was moved: found again
    await h.open('/tmp/clips/mm_silent.mp4');
    const seen = []; await page.click('[data-mm="play"]'); const t0 = Date.now();
    while (Date.now() - t0 < 110000) { const s = await h.ev(() => ({ i: TOG.idx, src: TOG.src, t: TOG.v.currentTime, p: TOG.v.paused, w: TOG.v.videoWidth, wait: TOG.wait, a: TOG.list[TOG.idx] && TOG.list[TOG.idx].start, b: TOG.list[TOG.idx] && TOG.list[TOG.idx].end })); if (!s.wait && !seen.some(x => x.i === s.i)) { seen.push(s); if (s.i === 3) await h.shot('/tmp/e2e/t35_play.png'); } if (s.i === 5 && s.p && !s.wait && s.t >= s.b - 0.1) break; await h.wait(150); }
    check('all six play one after another', seen.map(s => s.i).join() === '0,1,2,3,4,5', JSON.stringify(seen.map(s => s.i)));
    check('… each from its own video, inside its clip', new Set(seen.map(s => s.src)).size === 3 && seen.every(s => s.t >= s.a - 0.2 && s.t <= s.b + 0.3), JSON.stringify(seen.map(s => [s.src.slice(-14), s.t, s.a, s.b])));
    const n0 = await h.ev(() => events.length); await page.keyboard.press('p'); await h.wait(500); check('P goes back a clip and tags no pass behind', await h.ev(() => TOG.idx === 4) && await h.ev(() => events.length) === n0);
    await h.ev(() => TOG.v.pause());

    // ---- one video + XML: five clips (one unticked)
    await page.click('.mmr[data-i="1"] input'); check('five ticked', await h.ev(() => togChosen().length === 5));
    const out = D + '/joined.mp4'; await h.save(out); await page.click('[data-mm="video"]'); await h.wait(500); await h.waitFor(() => !TOG.job, 240000);
    const pr = f => JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]).stdout.toString()); const j = pr(out), v = j.streams.find(s => s.codec_type === 'video');
    const want = await h.ev(() => togChosen().reduce((s, r) => s + r.end - r.start, 0));
    check('the video: 1080p with sound, as long as the clips', v.height === 1080 && j.streams.some(s => s.codec_type === 'audio') && Math.abs(j.format.duration - want) < 0.6, j.format.duration + ' / ' + want);
    const xml = fs.readFileSync(D + '/joined.xml', 'utf8'), st = [...xml.matchAll(/<start>([\d.]+)<\/start>\s*<end>([\d.]+)</g)].map(m => [+m[1], +m[2]]);
    check('the XML: 5 instances that follow one another to the end', st.length === 5 && st.every((x, i) => !i || Math.abs(x[0] - st[i - 1][1]) < 0.12) && Math.abs(st[4][1] - j.format.duration) < 0.15, JSON.stringify(st));
    check('… with the match on every one', (xml.match(/<group>Match<\/group>/g) || []).length === 5 && /Chelsea v Barnet/.test(xml));
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', 'fps=1/3,scale=640:-1,tile=3x3', '-frames:v', '1', '/tmp/e2e/t35_joined.png']);

    // ---- Excel
    const xl = D + '/t.xlsx'; await h.save(xl); await page.click('[data-mm="excel"]'); await h.wait(800);
    check('Excel saved', fs.existsSync(xl) && fs.statSync(xl).size > 2000);

    // ---- one project: build-ups and passes; the pass lies inside a build-up, so its picture is there once
    await page.click('[data-mm="reset"]'); await page.click('#togAll'); if (!(await h.ev(() => togChosen().length))) await page.click('#togAll'); await h.wait(200);
    const all = await h.ev(() => togChosen().length); check('everything ticked: 10', all === 10, all); await h.shot('/tmp/e2e/t35_all.png');
    fs.mkdirSync(D + '/new', { recursive: true }); await h.open(D + '/new'); await page.click('[data-mm="project"]'); await h.wait(800);
    await h.waitFor(() => !TOG.on && project.info.together && events.length === 10 && hasVideo() && video.readyState >= 1, 240000); await h.wait(800);
    const P = await h.ev(() => ({ n: events.length, home: config.general.homeName, team: events.every(e => e.team === 'Home'), codes: [...new Set(events.map(e => e.code))].sort(), dur: video.duration, ends: Math.max(...events.map(e => e.end)), m: [...new Set(events.map(e => e.labels.Match))].length, ids: events.every(e => VOC.codesById[e.codeId]), pl: new Set(events.filter(e => e.playerId).map(e => e.playerId)).size, known: events.filter(e => e.playerId).every(e => VOC.playersById[e.playerId]),
      inside: events.filter(e => e.code === 'Pass').every(p => events.some(b => b.type === 'duration' && b.start <= p.start + 0.05 && b.end >= p.end - 0.05)), sum: events.reduce((s, e) => s + e.end - e.start, 0) }));
    check('the project opens: 10 tags, Barnet as the home team in all of them', P.n === 10 && P.home === 'Barnet' && P.team, JSON.stringify(P));
    check('Build-up is one code, the player one player', P.codes.join() === 'Build-up,Pass,Shot' && P.ids && P.pl === 1 && P.known);
    check('the match is a label', P.m === 3); check('overlapping moments are in the video once', P.inside && P.dur < P.sum - 3 && Math.abs(P.dur - P.ends) < 0.3, P.dur + ' ' + P.sum + ' ' + P.ends);
    // the picture at a tag is the picture of the match
    const e3 = await h.ev(() => { const e = events.filter(e => e.labels.Match.includes('Leeds') && e.code === 'Build-up')[0]; return e.start; });
    const grab = (f, t, o) => spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=320:180', '-pix_fmt', 'gray', '-f', 'rawvideo', o]);
    const pv = await h.ev(() => videoInfo.path), dif = (a, b) => { const x = fs.readFileSync(a), y = fs.readFileSync(b); let s = 0; for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]); return s / x.length; };
    grab(pv, e3 + 1, '/tmp/e2e/ga'); const src3 = JSON.parse(fs.readFileSync(f3)).events.find(e => e.codeId === 'buildup').start; grab('/tmp/clips/mm_silent.mp4', src3 + 1, '/tmp/e2e/gb'); grab('/tmp/clips/mm_silent.mp4', src3 + 6, '/tmp/e2e/gc');
    const d1 = dif('/tmp/e2e/ga', '/tmp/e2e/gb'), d2 = dif('/tmp/e2e/ga', '/tmp/e2e/gc'); check('the tag stands on its moment in the new video', d1 < 4 && d1 < d2 / 1.5, d1.toFixed(2) + ' vs ' + d2.toFixed(2));
    await h.ev(() => saveProject(false)); await h.wait(800); check('it is not counted in the season as a fourth match', await h.ev(() => { loadLibrary(); return Season.list.length === 3; }), await h.ev(() => Season.list.map(x => x.path).join()));
    check('no errors', !h.errors.length, h.errors.join(' | '));
  } catch (e) { check('no exception', false, e.stack); }
  await h.close(); summary();
})();
