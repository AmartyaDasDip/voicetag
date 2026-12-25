import math, numpy as np
def spells(D, B, P, STOPS, reach=2.0, maxgap=6.0):
    T = []
    for t, x, y in B:
        if any(a <= t <= b for a, b in STOPS): continue
        k = int(round(t / 0.08)); best = (None, 1e9)
        for kk in (k - 1, k, k + 1):
            if 0 <= kk < len(P):
                for pi, (px, py) in P[kk].items():
                    d = math.hypot(px - x, py - y)
                    if d < best[1]: best = (pi, d)
        if best[0] is not None and best[1] <= reach: T.append((float(t), D['players'][best[0]]['team']))
    sp = []
    for t, team in T:
        if sp and sp[-1]['team'] == team and t - sp[-1]['t1'] <= maxgap: sp[-1]['t1'] = t; sp[-1]['n'] += 1
        elif sp and sp[-1]['team'] == team: sp.append({'team': team, 't0': t, 't1': t, 'n': 1})
        else:
            # the other team: the ball changed hands somewhere between the two touches
            if sp and t - sp[-1]['t1'] <= maxgap: mid = (sp[-1]['t1'] + t) / 2; sp[-1]['t1'] = mid; sp.append({'team': team, 't0': mid, 't1': t, 'n': 1})
            else: sp.append({'team': team, 't0': t, 't1': t, 'n': 1})
    # a single touch of the other team inside a spell is a blip (a block, a header that went back)
    out = []
    for s in sp:
        if out and s['n'] == 1 and out[-1]['team'] != s['team'] and s['t1'] - s['t0'] < 0.6: continue
        if out and out[-1]['team'] == s['team'] and s['t0'] - out[-1]['t1'] <= maxgap: out[-1]['t1'] = s['t1']; out[-1]['n'] += s['n']
        else: out.append(dict(s))
    return out
