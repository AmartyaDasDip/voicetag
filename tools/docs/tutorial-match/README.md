# Tutorial video – "TACTIQ ANALYST – the complete guide" on Chelsea v Liverpool

The same guide as `../tutorial-full` (45 chapters, English voice and captions, chapter marks, `.en.srt`), filmed on
another match: 7.6 minutes of Chelsea v Liverpool (Premier League, 5 December 2026, 25:41 – 33:20 of the first half),
one continuous wide shot from the main camera. What is new against the first film:

- **the whole clip is tracked** (not 9 seconds): the AI ran over all of it (`prep.js`, ball with the zoomed second look),
  and the pitch is calibrated for **every second** (`camfit/`: the stadium camera turns and zooms but does not move, so
  from one hand calibration only pan, tilt and zoom are fitted per frame to the white lines). `import.js` gives the app
  460 calibrations and imports the AI run again, so "who is who" knows the pitch everywhere; the goalkeepers are
  recognised afterwards (Liverpool's yellow kit; whoever stays on a goal line).
- **the whole clip is tagged** (`tagging/`): fouls, free kicks, yellow cards and shots checked by eye (the broadcast's
  card captions, the match reports for who shot); passes, possession, interceptions and ball recoveries estimated from
  the tracking (who was nearest the ball). While the game stands still (a foul until its free kick is taken) nothing is
  counted; both stops were checked frame by frame (the second free kick was only taken 27 s after the ball was put
  down). The tracking sees a ball in the air on the grass under it, so a long ball can look like a pass to whoever it
  flies over: the passes of the free kicks were checked by eye (`SEEN` in `build_tags.py`). The Stats, Maps, report, clips and export chapters show this data, and a new
  last chapter shows the data chart (`tagging/chart.py`).
- the typed and spoken examples are real moments of the clip (the goalkeeper's pass, Colwill's foul and card, Palmer's
  two shots, Mac Allister's foul), and players are named only where the broadcast or the match reports named them.
- the match clock is set from the clock on the screen (4.4.4: Match → Clock = …), because the clip starts in the 26th minute.

| File | What |
|---|---|
| `match.js` | the teams, colours and both squads (published line-ups) |
| `moments.js` | every moment of the video the chapters use, and the typed / spoken examples |
| `common.js`, `ch_a.js` … `ch_e.js`, `ch_v4.js`, `script.js` | the chapters (as in `../tutorial-full`; `ch_v4.js` holds the chapters of the 4.x film; `ch_e.js` the numbers) |
| `prep.js` | the AI run on the clip (`TQ_BALL=zoom` for the ball's second look) |
| `import.js` | the AI run imported with a calibration for every second; the tracking file the film loads |
| `project.js` | the tagged and tracked clip as a project of its own, its match report (PDF) and the tags in Excel |
| `camfit/` | the calibration of every moment (README there) |
| `tagging/` | from the tracking to tags and numbers: `tagdata.py` (pitch positions), `ballclean.py`, `events.py` (passes, lost balls), `poss_spells.py`, `build_tags.py` (→ `data/tags.json`, with the moments checked by eye), `summary.py` + `chart.py` (→ `data/chart.png`), `lines_e.py` (→ `data/summary.json`, the last chapter's narration); `ballcache.py`: the tracking file with the cleaned ball, for the delivered project; `zoomrev.py`, `story.py`: frames for checking by eye |

## Make it

```sh
# the camera: a hand calibration at 26 s, then every frame (camfit/README.md) → cals_1s.json
cd tests/e2e
TQ_BALL=zoom xvfb-run -a node ../../tools/docs/tutorial-match/prep.js /tmp/cl/work/trackallz.json clip.mp4 cal26.json 0 459.1 2   # ~55 min
xvfb-run -a node ../../tools/docs/tutorial-match/import.js /tmp/cl/work/track_fullz.json clip.mp4 cals_1s.json ai_run.json
# tagging/: tagdata.py → events.py → build_tags.py → summary.py → chart.py → lines_e.py
TQ_SCRIPT_DIR=../../tools/docs/tutorial-match node ../../tools/docs/tutorial-full/film.js --lines lines.json
TTS_CACHE=/tmp/full/voice python3 ../../tools/docs/tutorial-full/tts.py lines.json voice kokoro-v1.0.onnx voices-v1.0.bin af_heart
TQ_SCRIPT_DIR=../../tools/docs/tutorial-match TQ_CAM=clip720.mjpeg xvfb-run -a -s "-screen 0 3400x3900x24" \
  node ../../tools/docs/tutorial-full/film.js --film voice film all clip.mp4 track_fullz.json cal26.json
CRF=24 python3 ../../tools/docs/tutorial-full/finish.py film voice TACTIQ-ANALYST-complete-guide-Chelsea-Liverpool.mp4
```

Chapters can be filmed in several runs at once (each into its own folder; copy the `chNN.json` files together before
finishing). The live-capture chapters run in real time: film them alone. Every chapter sets the team names itself
(`ensureProject`), so a run can start at any chapter. The shot scan of chapter 25 takes about five minutes on the
whole clip; the chapter waits for it.

The project, its report and the tags in Excel (`project.js`) use the tracking with the cleaned ball:
`python3 tagging/ballcache.py track_fullz.json bp_zoom.pkl track_fullz_clean.json`.
