# Local end-to-end tests (development, Linux + Xvfb)

These drive the real app with Playwright, like the Windows smoke test, but go deeper into one feature each.
They were lost once with a workspace change (t01–t14), so they now live in the repository.

| Test | Checks | What |
|---|---|---|
| t15_follow | 11 | 🎯 follow a player from one click |
| t16_ai34 | 8 | the 3.4 AI tracker inside the app |
| t17_smoke_tracking | 4 | the smoke test's tracking step |
| t18_fx35 | 32 | 3.5 annotations, boxes on the players |
| t19_zoom | 11 | 🎥 zoom annotation, on screen and in a saved video |
| t20_look36 | 20 | 3.6 broadcast look |
| t21_zones37 | 28 | 3.7 zone shapes (mouse-drawn, handles, ⚙, 2D, 3D) |
| t22_v38 | 19 | 3.8 voice / typed annotations, 3D look, drawing in 3D |
| t23_v40 | 27 | 4.0 tactic board (flight from the picture, drawing, steps, 2D, MP4, stop in the video), light look, 3D stadium, chosen players |
| t24_v42 | 53 | 4.2 analysis graphics (scan, passes, pressure, shadow, space, shot, free kick, grid, timer, ball trail), vision, zone shapes; 4.4.3 vision / scan from the eyes (video and 3D) |
| t25_codewin | 61 | 4.3 code window: template, links (one undo step), labels / players / team, hotkeys and typed codes, edit mode, windows, export / import, pop-out window, panel width, saving |
| t26_live | 77 | 4.4 live capture: clock-only mode, camera → MP4 with sound, tags at the recording time, instant replay, DVR (←, Space, →, timeline, Esc), half-time pause, stop → project video; a clock picture in WebM (tag ↔ frame within 0.15 s in the replay and the video); a screen; finishing after a reload. Needs `/tmp/live/clip720.mjpeg` and `/tmp/live/tone.wav` (see the file) |
| t27_v444 | 17 | 4.4.4 tags without a player in Stats and the report, tracking maps and ball = tag location in the home team's direction, the match clock from the clock on the screen (⏱ Clock = …) |
| t28_v50bugs | 37 | faults found in the full check of 5.0: work that could be lost (another video, another match, settings of a project), undo of a drawing, the clock after the end of a period, goals counted twice, the team in the XML, files open in Excel, clips at the end of the video |
| t29_v50stops | 23 | 5.0 ⏸ freeze and 🐌 slow motion while playing, in 🎬 and in exported clips; title cards, sweeps and the opening title in the video and in 🎤 Present |
| t30_v50graphics | 45 | 5.0 every graphic with every option at every moment of its life (about 1,200 pictures), players in front (also those nobody follows), the palette's pages, pen, 2D, 3D, saving; the 🎤 show |
| t31_v50stats | 37 | 5.0 matrix, sequences, momentum, xG, match and player report; kits measured against the grass, tracks cut at a change of kit, who is who |
| t32_v50moments | 22 | 5.0 🪄 what stands out: each situation from a made-up scene in metres, stoppages, the list of a video and its clips, drawing with one click and one undo, the palette and the show |
| t33_v50save | 30 | 5.0 nothing is lost and nothing is asked without a reason: closing saves the project (tags, settings), no false “newer work”, a tag just after the automatic save and a crash, changes while the file is written, saves at the same time, a full drive, an AI run that is still going when another match is opened |

## Setup

```sh
mkdir -p /tmp/clips /tmp/cal /tmp/look /tmp/e2e
cp testdata/clips/52_17_build-up_53_15_attacking_0.mp4 /tmp/clips/c0.mp4   # (a 1080p copy of clip 0 was used)
cp testdata/clips/58_05_build-up_58_54_attacking_4.mp4 /tmp/clips/c4.mp4
cp tools/docs/clip0-calibration.json /tmp/cal/c0_3.json
cp tests/e2e/harness.js /tmp/e2e/
```

## Run

```sh
cd tests/e2e && TQ_REPO=$PWD/../.. xvfb-run -a node t22_v38.js
```

Results are appended to `/tmp/e2e/summary.txt`; pictures go to `/tmp/look`.
The tests `require('./harness')`, so run them from this folder (or from /tmp/e2e with the harness copied there).
