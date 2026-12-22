# Finishes the 4.0 showcase: the frames of the first scene are cropped to the video picture (the graphics fill the
# film), the step into the board pulls back from the picture to the whole app, then everything is encoded at 25 fps.
#   python3 finish.py <out dir> <film.mp4> <first> <last> <pull> <x> <y> <w> <h> [<drop from>-<drop to> …]
#     first..last: frames cropped to the picture (x, y, w, h); then <pull> frames pull back to the whole frame;
#     dropped frames (e.g. 3D after the tracking ends) are left out
import os, sys, subprocess
from PIL import Image

out, film = sys.argv[1], sys.argv[2]
first, last, pull = int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
X, Y, Wv, Hv = (float(v) for v in sys.argv[6:10])
drop = set()
for r in sys.argv[10:]:
    a, b = (int(v) for v in r.split('-')); drop.update(range(a, b + 1))
src = os.path.join(out, 'f'); dst = os.path.join(out, 'g')
import shutil; shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst)
files = sorted(os.listdir(src))
W, H, BAND = 1600, 1000, 100
ease = lambda k: k * k * (3 - 2 * k)
n = 0
for i, f in enumerate(files):
    if i in drop: continue
    p = os.path.join(src, f); name = '%05d.jpg' % n; n += 1
    if first <= i <= last + pull:
        im = Image.open(p)
        k = 0.0 if i <= last else ease((i - last) / pull)
        box = (X * (1 - k), Y * (1 - k), X + Wv + (W - X - Wv) * k, Y + Hv + (H - BAND - Y - Hv) * k)
        v = im.crop(tuple(round(b) for b in box)).resize((W, H - BAND), Image.LANCZOS)
        o = Image.new('RGB', (W, H)); o.paste(v, (0, 0)); o.paste(im.crop((0, H - BAND, W, H)), (0, H - BAND))
        o.save(os.path.join(dst, name), quality=92)
    else:
        os.symlink(p, os.path.join(dst, name))
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', '25', '-i', os.path.join(dst, '%05d.jpg'),
                '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', film], check=True)
print(film, n, 'frames', round(n / 25, 1), 's')
