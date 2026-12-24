# English voice-over for the complete guide with Kokoro (kokoro-onnx, Apache-2.0; voice af_heart), a little slower
# than normal speech (SPEED, default 0.9), so it is easy to follow.
#   pip install kokoro-onnx soundfile
#   python3 tts.py lines.json <voice dir> <kokoro-v1.0.onnx> <voices-v1.0.bin> [voice]
# Writes <id>.wav (24 kHz mono) for every line and durations.json. Lines whose text did not change are kept.
import json, os, sys, time, hashlib
import soundfile as sf
from kokoro_onnx import Kokoro

lines = json.load(open(sys.argv[1]))
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
k = Kokoro(sys.argv[3], sys.argv[4])
voice = sys.argv[5] if len(sys.argv) > 5 else 'af_heart'
SPEED = float(os.environ.get('SPEED', '0.9'))
dpath = os.path.join(out, 'durations.json')
dur = json.load(open(dpath)) if os.path.exists(dpath) else {}
hpath = os.path.join(out, 'hashes.json')
hashes = json.load(open(hpath)) if os.path.exists(hpath) else {}
t0 = time.time(); made = 0
for i, l in enumerate(lines):
    h = hashlib.md5((voice + '|' + str(SPEED) + '|' + l['en']).encode()).hexdigest()
    wav = os.path.join(out, l['id'] + '.wav')
    if hashes.get(l['id']) == h and os.path.exists(wav):
        continue
    s, sr = k.create(l['en'], voice=voice, speed=SPEED, lang='en-us')
    sf.write(wav, s, sr)
    dur[l['id']] = round(len(s) / sr, 3); hashes[l['id']] = h; made += 1
    if made % 10 == 0:
        json.dump(dur, open(dpath, 'w')); json.dump(hashes, open(hpath, 'w'))
        print(f'{i + 1}/{len(lines)} lines, {time.time() - t0:.0f} s', flush=True)
ids = {l['id'] for l in lines}
dur = {k2: v for k2, v in dur.items() if k2 in ids}
json.dump(dur, open(dpath, 'w')); json.dump(hashes, open(hpath, 'w'))
print(f'{made} new lines; total voice {sum(dur.values()) / 60:.1f} min; {time.time() - t0:.0f} s')
