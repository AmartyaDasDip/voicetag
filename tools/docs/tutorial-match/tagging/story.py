# a storyboard: frames of the clip at given times, cropped round a point (the ball) and marked, in a grid
import cv2, numpy as np, sys, json, subprocess, os
CLIP = '/tmp/cl/clips/che_liv.mp4'
def frame(t):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', '%.3f' % t, '-i', CLIP, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    return np.frombuffer(p, np.uint8).reshape(720, 1280, 3).copy() if len(p) == 1280 * 720 * 3 else np.zeros((720, 1280, 3), np.uint8)
def clock(t): s = int(t + 1541); return '%d:%02d' % (s // 60, s % 60)
def board(items, out, cols=4, cw=480, ch=270, zoom=1.0):
    """items: [(t, (x, y) normalised or None, label)]"""
    tiles = []
    for t, pt, lab in items:
        im = frame(t)
        W, H = int(1280 / zoom), int(720 / zoom)
        if pt is None: cx, cy = 640, 360
        else: cx, cy = pt[0] * 1280, pt[1] * 720
        x0 = int(min(max(cx - W / 2, 0), 1280 - W)); y0 = int(min(max(cy - H / 2, 0), 720 - H))
        if pt is not None: cv2.circle(im, (int(cx), int(cy)), 9, (0, 255, 255), 1, cv2.LINE_AA)
        c = cv2.resize(im[y0:y0 + H, x0:x0 + W], (cw, ch), interpolation=cv2.INTER_AREA)
        cv2.rectangle(c, (0, ch - 22), (cw, ch), (0, 0, 0), -1)
        cv2.putText(c, '%.1fs %s %s' % (t, clock(t), lab), (5, ch - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1, cv2.LINE_AA)
        tiles.append(c)
    while len(tiles) % cols: tiles.append(np.zeros_like(tiles[0]))
    g = np.vstack([np.hstack(tiles[r:r + cols]) for r in range(0, len(tiles), cols)])
    cv2.imwrite(out, g, [cv2.IMWRITE_JPEG_QUALITY, 82])
if __name__ == '__main__':
    spec = json.load(open(sys.argv[1])); board([tuple(x) for x in spec['items']], sys.argv[2], spec.get('cols', 4), spec.get('cw', 480), spec.get('ch', 270), spec.get('zoom', 1.0))
