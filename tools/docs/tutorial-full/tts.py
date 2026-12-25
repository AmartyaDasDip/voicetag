# English voice-over for the complete guide with Kokoro (kokoro-onnx, Apache-2.0; voice af_heart), a little slower
# than normal speech (SPEED, default 0.9), so it is easy to follow.
#   pip install kokoro-onnx soundfile
#   python3 tts.py lines.json <voice dir> <kokoro-v1.0.onnx> <voices-v1.0.bin> [voice]
# Writes <id>.wav (24 kHz mono) for every line and durations.json. Lines whose text did not change are kept, and a
# sentence said before (also in TTS_CACHE: other voice folders, separated by ':') is copied.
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
t0 = time.time(); made = 0; reused = 0
# the same sentence said before (in this folder under another line, or in TTS_CACHE, another guide's voice folder) is
# copied instead of made again
import shutil
known = {}
for d in [out] + [x for x in os.environ.get('TTS_CACHE', '').split(os.pathsep) if x]:
    hp = os.path.join(d, 'hashes.json'); dp = os.path.join(d, 'durations.json')
    if not os.path.exists(hp) or not os.path.exists(dp): continue
    hh, dd = json.load(open(hp)), json.load(open(dp))
    for lid, hv in hh.items():
        w = os.path.join(d, lid + '.wav')
        if hv not in known and lid in dd and os.path.exists(w): known[hv] = (w, dd[lid])
for i, l in enumerate(lines):
    h = hashlib.md5((voice + '|' + str(SPEED) + '|' + l['en']).encode()).hexdigest()
    wav = os.path.join(out, l['id'] + '.wav')
    if hashes.get(l['id']) == h and os.path.exists(wav):
        continue
    if h in known:
        src, d0 = known[h]
        if os.path.abspath(src) != os.path.abspath(wav): shutil.copyfile(src, wav + '.tmp'); os.replace(wav + '.tmp', wav)
        dur[l['id']] = d0; hashes[l['id']] = h; reused += 1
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
print(f'{made} new lines, {reused} copied; total voice {sum(dur.values()) / 60:.1f} min; {time.time() - t0:.0f} s')
