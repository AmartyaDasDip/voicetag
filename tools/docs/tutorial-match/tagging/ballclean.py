# the ball, cleaned: detections linked into tracklets (plausible speed), short lone tracklets far from every player
# dropped, the penalty and centre spots dropped
import numpy as np, math
SPOTS = [(11, 34), (94, 34), (52.5, 34)]
# things on and by the pitch the AI took for the ball again and again (found in this clip: still, at many separate times)
STILL = [(87.44, 30.15, 0.9), (87.9, 70.1, 3.0)]
def tracklets(B, vmax=36.0, gap=0.6):
    out = []; cur = [0]
    for i in range(1, len(B)):
        dt = B[i, 0] - B[cur[-1], 0]; d = math.hypot(B[i, 1] - B[cur[-1], 1], B[i, 2] - B[cur[-1], 2])
        if dt <= gap and d <= vmax * dt + 1.5: cur.append(i)
        else: out.append(cur); cur = [i]
    out.append(cur); return out
def clean(D, P=None, near=3.0):
    A = D['ball']['P'][:, :3]
    keep = (A[:, 1] > -3) & (A[:, 1] < 108) & (A[:, 2] > -2.5) & (A[:, 2] < 70.5)
    for sx, sy in SPOTS: keep &= np.hypot(A[:, 1] - sx, A[:, 2] - sy) > 1.0
    for sx, sy, r in STILL: keep &= np.hypot(A[:, 1] - sx, A[:, 2] - sy) > r
    A = A[keep]
    T = tracklets(A)
    good = []
    for tr in T:
        if len(tr) >= 4: good += tr; continue
        # a short tracklet counts only near a player
        if P is not None:
            ok = False
            for i in tr:
                k = int(round(A[i, 0] / 0.08))
                for kk in (k - 1, k, k + 1):
                    if 0 <= kk < len(P) and any(math.hypot(x - A[i, 1], y - A[i, 2]) <= near for (x, y) in P[kk].values()): ok = True; break
                if ok: break
            if ok: good += tr
    return A[sorted(good)]
