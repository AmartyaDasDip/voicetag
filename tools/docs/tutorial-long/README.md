# Full tutorial video – "How to use TACTIQ ANALYST"

A ~21-minute walk through the whole app for beginners, filmed from the real app, with an English voice-over and
Bengali subtitles (burnt into a band under the picture; .srt files for both languages are written too).
20 chapters: welcome, project, main window, video, match set-up, tagging (code window, typing, voice), changing
tags, clips / playlist / video export, drawing, stats / maps / report, settings, calibration, AI tracking,
tracking by hand, 2D, annotations, 3D, positions / season, saving and help.

| File | What |
|---|---|
| `script.js` | the chapters: every line's English narration (`en`, spoken form in `say`), Bengali subtitle (`bn`) and what happens on screen (`act`) |
| `film.js` | films the app (Playwright + Electron, Chromium screencast), subtitle band, cursor, click rings, key caps, highlights, chapter cards |
| `tts.py` | the voice: Kokoro TTS (kokoro-onnx, voice `af_heart`), one WAV per line, only changed lines are redone |
| `assemble.py` | frames (waits cut out) + voice at the right moments + chapters → MP4; `.en.srt`, `.bn.srt`, chapter list |
| `NotoSansBengali-600.woff2` | Bengali subtitle font (SIL OFL 1.1, `NotoSansBengali-OFL.txt`; from @fontsource/noto-sans-bengali) |

## Make it

```sh
pip install kokoro-onnx soundfile          # + kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx GitHub release
node film.js --lines lines.json
python3 tts.py lines.json voice/ kokoro-v1.0.onnx voices-v1.0.bin af_heart
xvfb-run -a -s "-screen 0 1920x1200x24" node film.js --film voice/ work/ /path/to/clip0-1080p.mp4
python3 assemble.py work/ voice/ TACTIQ-ANALYST-full-tutorial.mp4 ../../../node_modules/ffmpeg-static/ffmpeg
```

The clip is testdata clip 0 (Spain v England); a 1080p copy looks sharper. `film.js … 16,17` films only those
chapters (the chapters before them are set up quickly without filming) – handy when changing one chapter.
Filming takes about 22 minutes on a 2-core machine; the AI analysis and the video export are cut out of the film.
