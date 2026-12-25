# From the tracking to tags: the ball cleaned, touches (the nearest player within reach), possession spells, passes
# (same team, another player, the ball travelled), lost balls (the other team next). Pitch metres in the camera frame.
import numpy as np, pickle, sys, math, json
DT = 0.08
SPOTS = [(11, 34), (94, 34), (52.5, 34)]
def clean_ball(B):
    t, X, Y = B[:, 0].copy(), B[:, 1].copy(), B[:, 2].copy()
    keep = (X > -4) & (X < 109) & (Y > -4) & (Y < 72)
    for sx, sy in SPOTS: keep &= np.hypot(X - sx, Y - sy) > 1.0
    t, X, Y = t[keep], X[keep], Y[keep]
    for _ in range(3):
        n = len(t); bad = np.zeros(n, bool)
        for i in range(n):
            sp = []
            for j in (i - 1, i + 1):
                if 0 <= j < n and 0 < abs(t[j] - t[i]) <= 0.6: sp.append(math.hypot(X[j] - X[i], Y[j] - Y[i]) / abs(t[j] - t[i]))
            if sp and min(sp) > 38: bad[i] = True
        t, X, Y = t[~bad], X[~bad], Y[~bad]
    return np.stack([t, X, Y], 1)
def player_frames(D, T=459.3):
    n = int(T / DT) + 2; P = [dict() for _ in range(n)]
    for pi, pl in enumerate(D['players']):
        A = pl['P']; ks = np.round(A[:, 0] / DT).astype(int)
        for k, row in zip(ks, A):
            if 0 <= k < n: P[k][pi] = (row[1], row[2])
    return P
def nearest(P, k, x, y):
    best = (None, 1e9)
    for kk in (k, k - 1, k + 1):
        if 0 <= kk < len(P):
            for pi, (px, py) in P[kk].items():
                d = math.hypot(px - x, py - y)
                if d < best[1]: best = (pi, d)
    return best
def touches(D, P, B, reach=2.2):
    out = []
    for t, x, y in B:
        k = int(round(t / DT)); pi, d = nearest(P, k, x, y)
        if pi is not None and d <= reach: out.append((t, pi, D['players'][pi]['team'], x, y, d))
    return out
def merge_touches(T, D):
    """runs of touches by the same track (a player on the ball)"""
    runs = []
    for t, pi, team, x, y, d in T:
        if runs and runs[-1]['pi'] == pi and t - runs[-1]['t1'] <= 1.2: r = runs[-1]; r['t1'] = t; r['p1'] = (x, y); r['n'] += 1
        else: runs.append({'pi': pi, 'team': team, 't0': t, 't1': t, 'p0': (x, y), 'p1': (x, y), 'n': 1})
    return runs
def build(D):
    from ballclean import clean
    P = player_frames(D); B = clean(D, P)
    T = touches(D, P, B); R = merge_touches(T, D)
    ev = []
    for a, b in zip(R[:-1], R[1:]):
        dist = math.hypot(b['p0'][0] - a['p1'][0], b['p0'][1] - a['p1'][1]); gap = b['t0'] - a['t1']
        if gap > 4.0: continue                                  # too long unseen: no conclusion
        if a['team'] == b['team']:
            if a['pi'] != b['pi'] and dist >= 5: ev.append({'kind': 'pass', 'team': a['team'], 'ok': True, 't': a['t1'], 't2': b['t0'], 'p0': a['p1'], 'p1': b['p0'], 'len': dist})
        else:
            # the ball went to the other team: a lost pass when it travelled and they kept it (2 touches or more)
            if dist >= 8 and b['n'] >= 2: ev.append({'kind': 'pass', 'team': a['team'], 'ok': False, 't': a['t1'], 't2': b['t0'], 'p0': a['p1'], 'p1': b['p0'], 'len': dist})
            elif dist < 8 and b['n'] >= 2: ev.append({'kind': 'duel', 'team': b['team'], 't': b['t0'], 'p0': b['p0']})
    return B, T, R, ev
if __name__ == '__main__':
    D = pickle.load(open(sys.argv[1], 'rb'))
    B, T, R, ev = build(D)
    print('ball kept', len(B), 'of', len(D['ball']['P']), '; touches', len(T), '; runs', len(R), '; events', len(ev))
    from collections import Counter
    print(Counter((e['kind'], e['team'], e.get('ok')) for e in ev))
    for e in ev:
        if 20 < e['t'] < 70: print(e['kind'], e['team'], e.get('ok'), '%.2f→%.2f' % (e['t'], e.get('t2', e['t'])), [round(v) for v in e['p0']], [round(v) for v in e.get('p1', e['p0'])])
    pickle.dump({'B': B, 'T': T, 'R': R, 'ev': ev}, open(sys.argv[2], 'wb'))
