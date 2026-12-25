# The whole clip as numbers: every AI frame (0.08 s), the pitch position (metres, camera frame: x 0 → 105 from the left
# goal, y 0 at the far touchline) of every tracked player and of the ball, from the app's imported tracks and the
# per-frame camera fit (/tmp/cl/work/fit_all.json).
import json, math, numpy as np, sys
sys.path.insert(0, '/tmp/cl/work')
from fit import homography
FIT = json.load(open('/tmp/cl/work/fit_all.json'))
FT = np.array([x['t'] for x in FIT]); FP = np.array([x['p'] for x in FIT])
def H_at(t):
    i = int(np.clip(np.searchsorted(FT, t) - 1, 0, len(FT) - 2)); a = (t - FT[i]) / (FT[i + 1] - FT[i]); a = min(1, max(0, a))
    return homography(FP[i] * (1 - a) + FP[i + 1] * a)
_hc = {}
def Hq(t):
    k = round(t * 25)          # one per video frame
    if k not in _hc: _hc[k] = homography_cached(k / 25)
    return _hc[k]
def homography_cached(t): return H_at(t)
def to_pitch(t, x, y):
    H = Hq(t); v = H @ np.array([x, y, 1.0]); return v[0] / v[2], v[1] / v[2]
def load(path):
    d = json.load(open(path)); out = {'players': [], 'ball': None, 'refs': []}
    for tk in d['tracks']:
        pts = [p for p in tk['points'] if p.get('vis', 'v') == 'v' and p.get('x') is not None]
        if not pts: continue
        arr = np.array([[p['t'], *to_pitch(p['t'], p['x'], p['y']), p['x'], p['y']] for p in pts])
        rec = {'id': tk['id'], 'team': tk['team'], 'kind': tk['kind'], 'label': tk.get('label', ''), 'role': (tk.get('ai') or {}).get('role'), 'P': arr}
        if tk['kind'] == 'ball': out['ball'] = rec
        elif tk['kind'] == 'player' and tk['team'] in ('Home', 'Away'): out['players'].append(rec)
        else: out['refs'].append(rec)
    return out
if __name__ == '__main__':
    import pickle
    D = load(sys.argv[1]); pickle.dump(D, open(sys.argv[2], 'wb'))
    print(len(D['players']), 'players', len(D['ball']['P']) if D['ball'] else 0, 'ball points')
