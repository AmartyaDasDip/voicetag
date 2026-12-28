# TACTIQ ANALYST 5.0 – the editorial

What is new in 5.0 and every graphic of the palette, filmed in the real app (9.5 minutes, English voice and captions).
`script.js` holds the chapters, `ch_graphics.js` one line per graphic (`G`: the tool, the clicks, then the video plays with it).

    cd tests/e2e; export TQ_SCRIPT_DIR=../../tools/docs/tutorial-v5
    node ../../tools/docs/tutorial-full/film.js --lines lines.json
    python3 ../../tools/docs/tutorial-full/tts.py lines.json voice kokoro-v1.0.onnx voices-v1.0.bin af_heart
    TQ_PROJECT=<tracked project folder> xvfb-run -a -s "-screen 0 3400x2100x24" node ../../tools/docs/tutorial-full/film.js --film voice out all
    python3 ../../tools/docs/tutorial-full/finish.py /full/path/out voice film.mp4     # the out folder as a full path

`TQ_DRAFT=12` draws every 12th picture only: a whole chapter to look at in a minute. A copy of the match video with a
key picture every frame (`-g 1`) makes filming three times as fast.
