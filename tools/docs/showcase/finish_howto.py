# Finishes the how-to film made by howto41.js: every frame is cut to its view (the whole app, the video picture or a
# wider view round it – the view moves smoothly between them), the caption band is kept under it, the voice lines
# are laid in where their line began, and it is all encoded at 25 fps (with .en / .bn subtitle files).
#   python3 finish_howto.py <out dir> <voice dir> <film.mp4>
import json, os, sys, subprocess, re
import numpy as np, soundfile as sf
from PIL import Image

out, voice, film = sys.argv[1], sys.argv[2], sys.argv[3]
m = json.load(open(os.path.join(out, 'film.json')))
D, W, H, BAND, FPS = m['dpr'], m['w'], m['h'], m['band'], m['fps']
dst = os.path.join(out, 'g'); os.makedirs(dst, exist_ok=True)
for f in os.listdir(dst): os.remove(os.path.join(dst, f))
done = {}
for i, fr in enumerate(m['frames']):
    key = (fr['f'], tuple(round(v, 2) for v in fr['c']))
    name = os.path.join(dst, '%05d.jpg' % i)
    if key in done: os.symlink(done[key], name); continue
    im = Image.open(fr['f'])
    D = im.width / W   # the screenshots' own scale (the device scale asked for may not apply)
    x, y, w, h = fr['c']
    view = im.crop((round(x * D), round(y * D), round((x + w) * D), round((y + h) * D))).resize((W, H - BAND), Image.LANCZOS)
    band = im.crop((0, round((H - BAND) * D), round(W * D), round(H * D))).resize((W, BAND), Image.LANCZOS)
    o = Image.new('RGB', (W, H)); o.paste(view, (0, 0)); o.paste(band, (0, H - BAND)); o.save(name, quality=92)
    done[key] = name
n = len(m['frames']); end = n / FPS
SR = 24000
audio = np.zeros(int((end + 2) * SR), dtype=np.float32)
for l in m['lines']:
    s, sr = sf.read(os.path.join(voice, l['id'] + '.wav'), dtype='float32'); assert sr == SR
    o = int(l['f'] / FPS * SR) + int(0.12 * SR)
    audio[o:o + len(s)] += s[:max(0, len(audio) - o)]
audio *= min(1.0, 0.89 / (float(np.max(np.abs(audio))) or 1.0))
wav = os.path.join(out, 'voice.wav'); sf.write(wav, audio, SR)
def ts(s):
    hh, r = divmod(max(0.0, s), 3600); mi, se = divmod(r, 60)
    return f'{int(hh):02d}:{int(mi):02d}:{int(se):02d},{int(round((se % 1) * 1000)) % 1000:03d}'
base = os.path.splitext(film)[0]
for lang in ('en', 'bn'):
    rows = []
    for i, l in enumerate(m['lines']):
        a = l['f'] / FPS; b = a + l['d'] + 0.3
        rows.append(f"{i + 1}\n{ts(a)} --> {ts(b)}\n{re.sub(r'<[^>]+>', '', l[lang])}\n")
    open(f'{base}.{lang}.srt', 'w', encoding='utf-8').write('\n'.join(rows))
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(FPS), '-i', os.path.join(dst, '%05d.jpg'), '-i', wav,
                '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
                '-shortest', '-movflags', '+faststart', film], check=True)
print(film, n, 'frames', round(end, 1), 's,', len(done), 'pictures')
