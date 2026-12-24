# Tutorial video – "TACTIQ ANALYST – the complete guide (4.4)"

A slow, step-by-step film of every feature of the app, from the start screen to live capture, made from the real app:
an English voice-over (Kokoro, voice `af_heart`, at 0.9 speed) and English captions in a band under the picture.
An `.en.srt` file and the chapter list are written too, and the video has chapter marks. Everything is in English.
The film of 4.4.2: 62.6 minutes, 501 narrated lines, 1600 × 1000, about 350 MB at `CRF=24`.

44 chapters: welcome · the start screen and a new project · the main window · watching the video · setting up the
match · tags, codes and labels · the code window (4 chapters) · typing commands · tagging by voice · changing tags ·
clips and playlists · exporting videos · drawing and screenshots · statistics · maps · the match report and exports ·
settings · calibrating the pitch · AI tracking · checking and correcting tracks · tracking by hand · the ball · TV
footage · tracking the players you choose · the 2D pitch · the 3D view · the 3D stadium · positions · season ·
animated graphics · broadcast graphics · more player graphics · analysis graphics · zone shapes · tactic board ·
live: the clock and Sync · live capture (3 chapters) · saving, backups and help · the end.

| File | What |
|---|---|
| `common.js` | helpers the chapters share: the project, team names and tracking a chapter needs, zooms, highlights, clicks, menus, typed and spoken commands, and `spoken()` (how a caption is read aloud) |
| `ch_a.js` … `ch_d.js` | the chapters: every line's English caption (`en`, spoken form in `say`) and what happens on the screen meanwhile (`act`); each chapter's `before()` sets up what it needs, so one chapter can be filmed again alone |
| `script.js` | the chapters in order; seven chapters of the 4.0 – 4.3 film (`../tutorial-v4/script.js`) are used again, with their first lines reworded and without their Bengali lines |
| `film.js` | films the app frame by frame (25 a second, pictures at twice the size so zoomed views stay sharp): cursor, click rings, key caps, highlights, chapter cards (2.6 s on their own, then the narration), zoom; the live-capture chapters run in real time with a fake camera |
| `tts.py` | the voice: one `.wav` per line and `durations.json`; lines whose text did not change are kept |
| `dryvoice.js` | estimated durations only, to try the filming before the voice is made |
| `finish.py` | each chapter's frames → one file per chapter (OpenCV, piped into ffmpeg), joined without encoding again, the voice laid in where each line began, chapter marks, `.en.srt` |
| `peek.py` | a contact sheet of one filmed chapter (a still at the start of every line), to check it |

## What it needs

- the 9-second tracking (`track.json`) and the calibration (`c0_3.json`) made by `../tutorial-v4/prep.js` from the clip `c0.mp4`
- for the live-capture chapters, a fake camera and microphone: `/tmp/live/clip720.mjpeg` (any 1280 × 720 MJPEG; the
  film used the match clip) and `/tmp/live/tone.wav` (or set `TQ_CAM` / `TQ_MIC`):

```sh
ffmpeg -i c0.mp4 -vf scale=1280:720 -q:v 5 -f mjpeg /tmp/live/clip720.mjpeg
ffmpeg -f lavfi -i sine=frequency=440:duration=20 /tmp/live/tone.wav
```

- `pip install kokoro-onnx soundfile` and the files `kokoro-v1.0.onnx`, `voices-v1.0.bin`

## Make it

```sh
cd tests/e2e
node ../../tools/docs/tutorial-full/film.js --lines /tmp/full/lines.json
SPEED=0.9 python3 ../../tools/docs/tutorial-full/tts.py /tmp/full/lines.json /tmp/full/voice kokoro-v1.0.onnx voices-v1.0.bin af_heart
TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 3400x3900x24" node ../../tools/docs/tutorial-full/film.js --film /tmp/full/voice /tmp/full/film all /path/to/c0.mp4 /tmp/tut4/cache/track.json /path/to/c0_3.json
CRF=24 python3 ../../tools/docs/tutorial-full/finish.py /tmp/full/film /tmp/full/voice TACTIQ-ANALYST-complete-guide.mp4
```

To try the filming first: `node ../../tools/docs/tutorial-full/dryvoice.js /tmp/full/lines.json /tmp/full/dryvoice`, then
`film.js --film /tmp/full/dryvoice /tmp/full/dry …`, and look at chapters with `python3 peek.py /tmp/full/dry 12 sheet.jpg`.

A re-take of some chapters: `film.js --film … /tmp/full/film 12,30` (the others stay), then `finish.py … 12,30`
encodes only those again. Every run starts the app with a fresh profile, so chapters can also be filmed into another
folder and their `chNN.json` copied over. The whole film takes about two hours on a 2-core machine without a
graphics chip, and finishing about half an hour.
