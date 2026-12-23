# Tutorial video – "What's new in TACTIQ ANALYST 4.0 – 4.3"

A step-by-step film (about 15 minutes) of everything new from 4.0 to 4.3, made from the real app: English voice-over
and Bengali subtitles in a band under the picture (.srt files for both languages and a chapter list are written too).
Eleven chapters: tactic board, broadcast graphics, 3D stadium and 2D pitch, tracking the players you choose, analysis
graphics, zone shapes, the code window, on a second monitor, editing the code window, several code windows.

| File | What |
|---|---|
| `prep.js` | once: the AI tracks everyone and the ball on the clip (9 s) and the result is kept in a file (`track.json`), so a re-take does not run the AI again |
| `script.js` | the chapters: every line's English narration (`en`, spoken form in `say`), Bengali subtitle (`bn`) and what happens on the screen (`act`); each chapter's `before()` sets up what it needs, so one chapter can be filmed again alone |
| `film.js` | films the app frame by frame (25 a second) at twice the size (DevTools screenshots, so zoomed views stay sharp): cursor, click rings, key caps, highlights, cards, zoom; the code window's own window too, alone or with the main window as two monitors |
| `finish.py` | each chapter's frames → one file per chapter (OpenCV, piped into ffmpeg), joined without encoding again, the voice laid in where each line began, chapters, `.en.srt` / `.bn.srt` |

The voice is made with `../tutorial-long/tts.py` (Kokoro, voice `af_heart`).

## Make it

```sh
cd tests/e2e
TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 1920x1200x24" node ../../tools/docs/tutorial-v4/prep.js /tmp/tut4/cache/track.json /path/to/c0.mp4 /path/to/c0_3.json
node ../../tools/docs/tutorial-v4/film.js --lines /tmp/tut4/lines.json
python3 ../../tools/docs/tutorial-long/tts.py /tmp/tut4/lines.json /tmp/tut4/voice kokoro-v1.0.onnx voices-v1.0.bin af_heart
TQ_REPO=$PWD/../.. xvfb-run -a -s "-screen 0 3400x3900x24" node ../../tools/docs/tutorial-v4/film.js --film /tmp/tut4/voice /tmp/tut4/film all /path/to/c0.mp4 /tmp/tut4/cache/track.json /path/to/c0_3.json
python3 ../../tools/docs/tutorial-v4/finish.py /tmp/tut4/film /tmp/tut4/voice TACTIQ-ANALYST-4.0-4.3-tutorial.mp4
```

A re-take of some chapters: `film.js --film … /tmp/tut4/film 1,3` (the others stay), then `finish.py … 1,3` encodes
only those again. The whole film takes about 80 minutes on a 2-core machine without a graphics chip.
