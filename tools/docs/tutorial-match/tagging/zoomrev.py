# zoomed frames at given times, centred on the cleaned ball near that time (or a given point), 2.4× zoom
import pickle, numpy as np, cv2, sys, json
sys.path.insert(0, '/tmp/cl/tag')
from tagdata import Hq
Q = pickle.load(open('/tmp/cl/tag/bp_zoom.pkl', 'rb')); B = Q['B']
cap = cv2.VideoCapture('/tmp/cl/clips/che_liv.mp4')
def frame(t):
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, im = cap.read(); return im if ok else np.zeros((720, 1280, 3), np.uint8)
def img_of(t, X, Y):
    G = np.linalg.inv(Hq(t)); v = G @ np.array([X, Y, 1.0]); return v[0] / v[2] * 1280, v[1] / v[2] * 720
def clock(t): s = int(t + 1541); return '%d:%02d' % (s // 60, s % 60)
def tile(t, centre_pitch, zoom, cw, ch):
    im = frame(t)
    i = np.argmin(abs(B[:, 0] - t)); seen = abs(B[i, 0] - t) < 0.1
    cx, cy = img_of(t, *centre_pitch)
    if seen: bx, by = img_of(t, B[i, 1], B[i, 2]); cv2.circle(im, (int(bx), int(by)), 8, (0, 255, 255), 1, cv2.LINE_AA)
    W, H = int(1280 / zoom), int(720 / zoom)
    x0 = int(min(max(cx - W / 2, 0), 1280 - W)); y0 = int(min(max(cy - H / 2, 0), 720 - H))
    c = cv2.resize(im[y0:y0 + H, x0:x0 + W], (cw, ch), interpolation=cv2.INTER_AREA)
    cv2.rectangle(c, (0, 0), (110, 16), (0, 0, 0), -1)
    cv2.putText(c, '%.2f %s' % (t, clock(t)), (3, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 255, 255), 1, cv2.LINE_AA)
    return c
spec = json.load(open(sys.argv[1])); tiles = []
for w in spec['windows']:
    for t in np.arange(w['t0'], w['t1'] + 1e-6, w['step']): tiles.append(tile(t, w['at'], w.get('zoom', 2.4), spec.get('cw', 320), spec.get('cw', 320) * 9 // 16))
cols = spec.get('cols', 6)
while len(tiles) % cols: tiles.append(np.zeros_like(tiles[0]))
g = np.vstack([np.hstack(tiles[r:r + cols]) for r in range(0, len(tiles), cols)])
cv2.imwrite(sys.argv[2], g, [cv2.IMWRITE_JPEG_QUALITY, 82]); print(sys.argv[2], g.shape)
