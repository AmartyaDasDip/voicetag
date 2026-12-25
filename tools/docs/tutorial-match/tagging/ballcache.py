# The tracking file with the ball cleaned (ballclean.py): only the ball points that survived the cleaning stay
# (spots, still objects and lone false detections go), so the app's own ball heatmap and possession estimate in the
# delivered project use the same ball as the tagging.
#   python3 ballcache.py <tracking.json> <bp.pkl> <out.json>
import json, pickle, sys
import numpy as np
D = json.load(open(sys.argv[1]))
B = pickle.load(open(sys.argv[2], 'rb'))['B']
keep = set(int(round(t / 0.04)) for t in B[:, 0])
n0 = n1 = 0
for tr in D['tracks']:
    if tr.get('kind') != 'ball': continue
    n0 += len(tr['points'])
    tr['points'] = [p for p in tr['points'] if p.get('src') != 'ai' or int(round(p['t'] / 0.04)) in keep]
    n1 += len(tr['points'])
json.dump(D, open(sys.argv[3], 'w'), separators=(',', ':'))
print('ball points', n0, '->', n1, '(cleaned set', len(B), ')')
