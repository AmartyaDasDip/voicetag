# A contact sheet of a filmed chapter at some moments (to check the film without encoding it):
#   python3 peek.py <out dir> <chapter> <out.jpg> [seconds,...]   (default: the start of every line)
import json, sys, os, cv2, numpy as np
out, ci, dst = sys.argv[1], int(sys.argv[2]), sys.argv[3]
ch = json.load(open(os.path.join(out, 'ch%02d.json' % ci)))
W, H, BAND, FPS = ch['w'], ch['h'], ch['band'], ch['fps']; VH = H - BAND
ts = [float(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else [l['f'] / FPS + 1.2 for l in ch['lines']]
def comp(fr):
    im = cv2.imread(fr['f']); D = im.shape[1] / W
    x, y, w, h = fr['c']
    v = cv2.resize(im[round(y * D):round((y + h) * D), round(x * D):round((x + w) * D)], (W, VH), interpolation=cv2.INTER_AREA)
    b = cv2.resize(im[round(VH * D):round(H * D)], (W, BAND), interpolation=cv2.INTER_AREA)
    if fr.get('m') == 'pop' and fr.get('p'): v = cv2.resize(cv2.imread(fr['p']), (W, VH), interpolation=cv2.INTER_AREA)
    return np.vstack([v, b])
tiles = []
for t in ts:
    i = min(len(ch['frames']) - 1, max(0, int(t * FPS)))
    im = cv2.resize(comp(ch['frames'][i]), (800, 500), interpolation=cv2.INTER_AREA)
    cv2.putText(im, '%.1fs' % t, (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)
    tiles.append(im)
cols = 3
while len(tiles) % cols: tiles.append(np.zeros_like(tiles[0]))
rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
cv2.imwrite(dst, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 80])
print(dst, len(ts), 'stills')
