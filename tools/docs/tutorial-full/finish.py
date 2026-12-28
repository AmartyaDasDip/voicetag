# Finishes "TACTIQ ANALYST – the complete guide" filmed by film.js: each chapter's frames are put together (the view cut
# from the main window's picture, or the code window's own window, or both as two monitors) with the caption band under
# them and encoded into one file per chapter; the chapters are joined without encoding again, the voice lines are laid
# in where their line began, and English subtitles (.en.srt) and a chapter list are written next to the film.
#   python3 finish.py <out dir> <voice dir> <film.mp4> [chapters to encode again, e.g. 3,5]
import json, os, sys, subprocess, re, glob
import numpy as np, soundfile as sf, cv2
from PIL import Image, ImageDraw, ImageFont

out, voice, film = sys.argv[1], sys.argv[2], sys.argv[3]
CRF = os.environ.get('CRF', '19')            # 19 for a master copy, about 24 for a smaller file that still reads well
REDO = set(int(x) for x in sys.argv[4].split(',')) if len(sys.argv) > 4 and sys.argv[4] else None
chs = [json.load(open(p)) for p in sorted(glob.glob(os.path.join(out, 'ch*.json')))]
assert chs, 'no chapters filmed'
W, H, BAND, FPS = chs[0]['w'], chs[0]['h'], chs[0]['band'], chs[0]['fps']
VH = H - BAND
vdir = os.path.join(out, 'v'); os.makedirs(vdir, exist_ok=True)

# ---- the backdrop of the two monitors (drawn once)
def font(sz, bold):
    p = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    return ImageFont.truetype(p, sz)
SW, SH = 760, round(760 * VH / W)            # each screen
GAP = 34
X1 = (W - 2 * SW - GAP) // 2; X2 = X1 + SW + GAP; YS = 150
bd = Image.new('RGB', (W, VH)); d = ImageDraw.Draw(bd)
for y in range(VH):                       # a dark studio gradient
    k = y / VH; d.line([(0, y), (W, y)], fill=(int(16 + 10 * (1 - k)), int(22 + 14 * (1 - k)), int(30 + 20 * (1 - k))))
for x, t1, t2 in [(X1, 'MONITOR 1', 'video · timeline · tags'), (X2, 'MONITOR 2', 'the code window')]:
    d.text((x + 2, YS - 62), t1, font=font(30, True), fill=(235, 241, 247))
    d.text((x + 2 + d.textlength(t1, font=font(30, True)) + 16, YS - 52), t2, font=font(19, False), fill=(143, 163, 184))
    d.rounded_rectangle([x - 12, YS - 12, x + SW + 12, YS + SH + 12], 10, fill=(8, 10, 13), outline=(52, 62, 74), width=2)
    cx = x + SW // 2; y0 = YS + SH + 12
    d.polygon([(cx - 46, y0), (cx + 46, y0), (cx + 64, y0 + 62), (cx - 64, y0 + 62)], fill=(52, 58, 68))
    d.rounded_rectangle([cx - 150, y0 + 60, cx + 150, y0 + 74], 6, fill=(44, 49, 58))
BACK = cv2.cvtColor(np.array(bd), cv2.COLOR_RGB2BGR)

cache = {}
def load(f):
    if f not in cache:
        if len(cache) > 6: cache.pop(next(iter(cache)))
        cache[f] = cv2.imread(f, cv2.IMREAD_COLOR)
    return cache[f]
def cut(im, c, w, h):
    D = im.shape[1] / W
    x, y, cw, ch = c
    a = im[max(0, round(y * D)):round((y + ch) * D), max(0, round(x * D)):round((x + cw) * D)]
    return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
# TQ_LOGO=0.8: the name of the guide at the right of the band smaller (a long one touches a full caption line)
LOGO = float(os.environ.get('TQ_LOGO', '1')); LX = 1300; refs = {}
if LOGO < 1:
    for ch in chs:                        # an empty band for each pixel density: the first picture of a chapter with a title card
        if ch['ci'] in (0, len(chs) - 1): continue
        im = cv2.imread(ch['frames'][10]['f']); D = im.shape[1] / W
        if round(D, 2) in refs: continue
        r = cv2.resize(im[round(VH * D):round(H * D)], (W, BAND), interpolation=cv2.INTER_AREA)[:, LX:]
        bg = np.repeat(r[:, :1], r.shape[1], axis=1); mask = cv2.dilate((cv2.absdiff(r, bg).max(axis=2) > 10).astype(np.uint8), np.ones((3, 3), np.uint8))
        ys, xs = np.where(mask[4:-4]); y0, y1, x0, x1 = ys.min() + 4, ys.max() + 5, xs.min(), xs.max() + 1
        g = cv2.resize(cv2.subtract(r, bg)[y0:y1, x0:x1], None, fx=LOGO, fy=LOGO, interpolation=cv2.INTER_AREA)
        refs[round(D, 2)] = (r, bg, mask, g, (y0 + y1 - g.shape[0]) // 2, x1 - g.shape[1])
def logo(band, D):
    r, bg, mask, g, y, x = refs[round(D, 2)]; b = band.copy(); a = b[:, LX:]
    own = (mask > 0) & (cv2.absdiff(a, r).max(axis=2) < 45); a[own] = bg[own]      # the old logo away, the caption stays
    q = a[y:y + g.shape[0], x:x + g.shape[1]]; q[:] = cv2.add(q, g); return b
def compose(fr):
    im = load(fr['f']); D = im.shape[1] / W
    band = cv2.resize(im[round(VH * D):round(H * D)], (W, BAND), interpolation=cv2.INTER_AREA)
    if LOGO < 1: band = logo(band, D)
    m = fr.get('m', 'main')
    if m == 'main': view = cut(im, fr['c'], W, VH)
    elif m == 'pop': view = cut(load(fr['p']), fr['pc'], W, VH)
    else:
        view = BACK.copy()
        view[YS:YS + SH, X1:X1 + SW] = cut(im, [0, 0, W, VH], SW, SH)
        view[YS:YS + SH, X2:X2 + SW] = cut(load(fr['p']), [0, 0, W, VH], SW, SH)
    return np.vstack([view, band])

def encode(ch):
    name = os.path.join(vdir, '%02d.mp4' % ch['ci']); tmp = name[:-4] + '.part.mp4'
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', CRF, '-pix_fmt', 'yuv420p', '-g', '50', '-movflags', '+faststart', tmp], stdin=subprocess.PIPE)
    key = None; buf = None
    for fr in ch['frames']:
        k = (fr['f'], tuple(round(v, 2) for v in fr['c']), fr.get('m'), fr.get('p'), tuple(round(v, 2) for v in fr.get('pc', [])))
        if k != key: buf = compose(fr).tobytes(); key = k
        p.stdin.write(buf)
    p.stdin.close()
    if p.wait() != 0: raise SystemExit('ffmpeg failed on chapter %d' % ch['ci'])
    os.replace(tmp, name)
    return name

parts = []
for ch in chs:
    name = os.path.join(vdir, '%02d.mp4' % ch['ci'])
    if REDO is None or ch['ci'] in REDO or not os.path.exists(name):
        encode(ch); print('chapter', ch['ci'], ch['title'], len(ch['frames']), 'frames', flush=True)
    parts.append(name)
lst = os.path.join(out, 'parts.txt'); open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
video = os.path.join(out, 'video.mp4')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', video], check=True)

# ---- the voice: each line where it began (+0.15 s), 24 kHz
SR = 24000
starts = []; n0 = 0
for ch in chs: starts.append(n0); n0 += len(ch['frames'])
end = n0 / FPS
audio = np.zeros(int((end + 2) * SR), dtype=np.float32)
lines = []
for ch, s0 in zip(chs, starts):
    for l in ch['lines']:
        s, sr = sf.read(os.path.join(voice, l['id'] + '.wav'), dtype='float32'); assert sr == SR
        a = (s0 + l['f']) / FPS + 0.15; o = int(a * SR)
        audio[o:o + len(s)] += s[:max(0, len(audio) - o)]
        lines.append(dict(l, a=a))
audio *= min(1.0, 0.89 / (float(np.max(np.abs(audio))) or 1.0))
wav = os.path.join(out, 'voice.wav'); sf.write(wav, audio, SR)

# ---- chapters and subtitles
def ts(s, sep=','):
    hh, r = divmod(max(0.0, s), 3600); mi, se = divmod(r, 60)
    return f'{int(hh):02d}:{int(mi):02d}:{int(se):02d}{sep}{int(round((se % 1) * 1000)) % 1000:03d}'
meta = [';FFMETADATA1', 'title=' + os.environ.get('TQ_TITLE', 'TACTIQ ANALYST – the complete guide (4.4)'), 'artist=TACTIQ ANALYST']
for i, (ch, s0) in enumerate(zip(chs, starts)):
    a = s0 / FPS; b = starts[i + 1] / FPS if i + 1 < len(chs) else end
    meta += ['[CHAPTER]', 'TIMEBASE=1/1000', f'START={int(a * 1000)}', f'END={int(b * 1000)}', f"title={ch['title']}"]
mfile = os.path.join(out, 'chapters.txt'); open(mfile, 'w').write('\n'.join(meta) + '\n')
base = os.path.splitext(film)[0]
for lang in ('en',):
    rows = [f"{i + 1}\n{ts(l['a'])} --> {ts(l['a'] + l['d'] + 0.25)}\n{re.sub(r'<[^>]+>', '', l[lang])}\n" for i, l in enumerate(lines)]
    open(f'{base}.{lang}.srt', 'w', encoding='utf-8').write('\n'.join(rows))
toc = [f"{ts(s0 / FPS, '.')[:8]}  {ch['title']}" for ch, s0 in zip(chs, starts)]
open(base + '.chapters.txt', 'w').write('\n'.join(toc) + '\n')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', video, '-i', wav, '-i', mfile, '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2',
                '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-shortest', '-movflags', '+faststart', film], check=True)
print(film, f'{end / 60:.1f} min,', n0, 'frames,', len(lines), 'lines')
print('\n'.join(toc))
