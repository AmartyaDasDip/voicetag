# camfit – a pitch calibration for every moment of a broadcast clip

The main camera of a stadium turns and zooms but does not move. From one calibration made by hand (seven pitch points
clicked in one frame) its position, turn and lens are worked out once (`ptzfit.py`); then for every frame only three
numbers are searched: pan, tilt and zoom, so that the drawn pitch lines lie on the white lines found in the picture
(`lines.py`: thin bright lines on the grass; `fit.py`: a least-squares fit of the line model to their distance map,
from the frame before). It is fast (the whole 7.6-minute clip at 5 frames a second in a few minutes on 2 cores) and
held 1.5 px on the clicked points and 94–100 % of the line points within 3 px over the whole clip.

```sh
python3 calfit.py                   # the hand calibration (points read off a zoomed frame) → cal26.json
python3 ptzfit.py                   # camera position, turn, lens → anchor26.json
ffmpeg -i clip.mp4 -vf fps=5 -q:v 3 /tmp/cl/fr5/f_%05d.jpg
python3 run_range.py 26 459 fit_fwd.json; python3 run_range.py 26 0 fit_bwd.json   # from the hand calibration on
```

`fit.homography(p)` gives the app's calibration matrix (picture 0–1 → pitch metres) for a fit; `import.js` gives the
app one calibration per second (with the camera movement of the AI run the app carries it in between).
Paths: `CAMFIT_ANCHOR`, `CAMFIT_FRAMES`.
