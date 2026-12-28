# TACTIQ ANALYST 5.0 – the complete guide

The long film (53 chapters, 71.6 minutes, English): the chapters of `../tutorial-match` corrected for 5.0 and those of
`../tutorial-v5` in more detail, each at its place, plus `ch_style.js` (the ⚙ style of a graphic). `node script.js` lists the
chapters. Those marked `*` open the tracked 5.0 project themselves: film them in runs of their own. Live capture (45–48) runs
in real time: film it alone. Make it as in `../tutorial-v5/README.md`, with `TQ_CAM` = the match as .mjpeg and

    film.js --film voice out <chapters> "Chelsea v Liverpool.mp4" track.json cal26.json
    TQ_LOGO=0.8 CRF=25.5 python3 finish.py /full/path/out voice film.mp4
