# Puts the long tutorial together: the filmed frames (cuts removed) at 25 fps, the voice lines placed where they
# were spoken, chapters, and English / Bengali .srt files.
#   python3 assemble.py <work dir> <voice dir> <out.mp4> [ffmpeg]
import json, os, sys, subprocess
import numpy as np, soundfile as sf

work, voice, out = sys.argv[1], sys.argv[2], sys.argv[3]
FF = sys.argv[4] if len(sys.argv) > 4 else 'ffmpeg'
m = json.load(open(os.path.join(work, 'marks.json')))
cuts = sorted(m['cuts'])

def film_time(t):
    """real time (ms) → time in the film (s), with the cut parts taken out"""
    gone = 0
    for a, b in cuts:
        if t >= b: gone += b - a
        elif t > a: gone += t - a
    return (t - m['start'] - gone) / 1000.0

def in_cut(t):
    return any(a <= t < b for a, b in cuts)

# ---- video: 25 frames a second, each the last frame filmed by then (exact 0.04 s steps – the concat demuxer
# rounds odd durations to its time base, which made the picture drift seconds behind the voice)
fr = [f for f in m['frames'] if f['t'] >= m['start'] and not in_cut(f['t'])]
end = film_time(m['end'])
times = [film_time(f['t']) for f in fr]
FPS = 25
lst = []; j = 0
for k in range(int(end * FPS) + 1):
    t = k / FPS
    while j + 1 < len(fr) and times[j + 1] <= t: j += 1
    lst.append(f"file '{fr[j]['f']}'\nduration 0.04")
lst.append(f"file '{fr[j]['f']}'")
open(os.path.join(work, 'frames.txt'), 'w').write('\n'.join(lst) + '\n')

# ---- audio: 48 kHz, each line where it began
SR = 24000
audio = np.zeros(int((end + 2) * SR), dtype=np.float32)
for l in m['lines']:
    s, sr = sf.read(os.path.join(voice, l['id'] + '.wav'), dtype='float32')
    assert sr == SR
    o = int(film_time(l['t']) * SR)
    audio[o:o + len(s)] += s[:max(0, len(audio) - o)]
peak = float(np.max(np.abs(audio))) or 1.0
audio *= min(1.0, 0.89 / peak)
sf.write(os.path.join(work, 'voice.wav'), audio, SR)

# ---- chapters and subtitles
def ts(s, sep=','):
    h, r = divmod(max(0.0, s), 3600); mi, se = divmod(r, 60)
    return f'{int(h):02d}:{int(mi):02d}:{int(se):02d}{sep}{int(round((se % 1) * 1000)) % 1000:03d}'
meta = [';FFMETADATA1', 'title=How to use TACTIQ ANALYST – full tutorial', 'artist=TACTIQ ANALYST']
ch = m['chapters']
for i, c in enumerate(ch):
    a = film_time(c['t']); b = film_time(ch[i + 1]['t']) if i + 1 < len(ch) else end
    meta += ['[CHAPTER]', 'TIMEBASE=1/1000', f'START={int(a * 1000)}', f'END={int(b * 1000)}', f"title={c['title']}"]
open(os.path.join(work, 'chapters.txt'), 'w').write('\n'.join(meta) + '\n')
base = os.path.splitext(out)[0]
for lang in ('en', 'bn'):
    rows = []
    for i, l in enumerate(m['lines']):
        a = film_time(l['t']); b = a + l['d'] + 0.3
        txt = l[lang].replace('<br>', '\n')
        import re
        txt = re.sub(r'<[^>]+>', '', txt)
        rows.append(f'{i + 1}\n{ts(a)} --> {ts(b)}\n{txt}\n')
    open(f'{base}.{lang}.srt', 'w', encoding='utf-8').write('\n'.join(rows))
toc = [f'{ts(film_time(c["t"]), ".")[:8]}  {c["title"]}' for c in ch]
open(base + '.chapters.txt', 'w').write('\n'.join(toc) + '\n')

# ---- encode
subprocess.run([FF, '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', os.path.join(work, 'frames.txt'),
                '-i', os.path.join(work, 'voice.wav'), '-i', os.path.join(work, 'chapters.txt'), '-map_metadata', '2', '-map_chapters', '2',
                '-map', '0:v', '-map', '1:a', '-vf', 'format=yuv420p', '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
                '-tune', 'stillimage', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], check=True)
print(f'{out}: {end / 60:.1f} min, {len(fr)} frames, {len(m["lines"])} lines, {len(ch)} chapters')
print('\n'.join(toc))
