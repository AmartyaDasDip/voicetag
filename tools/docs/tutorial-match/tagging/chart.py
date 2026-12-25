# The whole clip in numbers: one picture (1920 × 1080) from data/summary.json – possession, where the ball was, the
# counts of both teams side by side, and who had the ball minute by minute with the shots, cards and set pieces.
import json, sys, math
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.patches import FancyBboxPatch, Rectangle
for f in ['barlow-500', 'barlow-700', 'barlow-condensed-600', 'barlow-condensed-700']: fm.fontManager.addfont(f'/tmp/cl/fonts/{f}.ttf')
S = json.load(open(sys.argv[1])); OUT = sys.argv[2]
SURF, TXT, TXT2, GRID = '#10161d', '#eef2f6', '#9aa7b4', '#26313d'
HOME, AWAY, DEAD = S['colors']['home'], S['colors']['away'], '#3a4653'
fig = plt.figure(figsize=(19.2, 10.8), dpi=100, facecolor=SURF)
ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 1920); ax.set_ylim(1080, 0); ax.axis('off')
B = dict(family=['Barlow', 'DejaVu Sans'], weight=700); R = dict(family=['Barlow Medium', 'DejaVu Sans'], weight=500); C = dict(family=['Barlow Condensed', 'DejaVu Sans'], weight=700)
def text(x, y, s, size, color=TXT, ha='left', va='baseline', **kw): ax.text(x, y, s, fontsize=size, color=color, ha=ha, va=va, **kw)
def rbox(x, y, w, h, col, r=4):
    if w <= 0: return
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f'round,pad=0,rounding_size={min(r, w / 2, h / 2)}', fc=col, ec='none'))
# ---- title
text(60, 78, S['title'], 34, **B); text(60, 116, S['subtitle'], 17, TXT2, **R)
# legend (two swatches)
lx = 1860
for name, col in [(S['away'], AWAY), (S['home'], HOME)][::1]:
    w = len(name) * 11 + 44; lx -= w
    rbox(lx, 64, 16, 16, col, 3); text(lx + 24, 78, name, 17, TXT, **R)
# ---- segmented bars (one whole split into parts): label, bar, the share printed in each part
def segbar(y, title, parts, note=''):
    text(60, y, title, 19, **B)
    if note: text(900, y, note, 14.5, TXT2, ha='right', **R)
    x0, W, h = 60, 840, 28; tot = sum(p[1] for p in parts) or 1; x = x0
    for i, (name, v, col, lab) in enumerate(parts):
        w = W * v / tot
        if w > 0: rbox(x + (1 if i else 0), y + 14, w - (2 if 0 < i < len(parts) - 1 else 1), h, col, 4)
        if lab and w > 70: text(x + 10, y + 14 + h / 2 + 1, lab, 15.5, '#ffffff', va='center', **B)
        x += w
    # names under the bar
    x = x0
    for name, v, col, lab in parts:
        w = W * v / tot
        if w > 0 and name: text(x + 2, y + 14 + h + 24, name + ('' if (lab and w > 70) else (' ' + lab if lab else '')), 14, TXT2, **R)
        x += w
P = S['possession']
segbar(170, 'Who had the ball', [(S['home'], P['home'], HOME, '%d%%' % round(P['home_pct'])), (S['away'], P['away'], AWAY, '%d%%' % round(P['away_pct']))], P['note'])
T = S['thirds']
segbar(290, 'Where the ball was', [("Chelsea's own third", T['def'], '#5b6b7c', '%d%%' % round(T['def_pct'])), ('Middle third', T['mid'], '#7b8b9c', '%d%%' % round(T['mid_pct'])), ("Liverpool's third", T['att'], '#9aabbd', '%d%%' % round(T['att_pct']))], T['note'])
# ---- counts side by side (butterfly): Chelsea to the left, Liverpool to the right of the names
rows = S['rows']; y0, rh = 420, 36
text(60, y0 - 16, 'The tags of both teams', 19, **B)
mx = max(max(r['home'], r['away']) for r in rows) or 1
cx, half, lab_w = 480, 300, 170
for i, r in enumerate(rows):
    y = y0 + i * rh
    if i: ax.plot([cx - lab_w / 2 - half, cx + lab_w / 2 + half], [y - 1, y - 1], color=GRID, lw=1)
    text(cx, y + rh / 2 - 1, r['label'], 15.5, TXT, ha='center', va='center', **R)
    wh = half * r['home'] / mx; wa = half * r['away'] / mx; bh = 18
    rbox(cx - lab_w / 2 - wh, y + (rh - bh) / 2 - 1, wh, bh, HOME, 4); rbox(cx + lab_w / 2, y + (rh - bh) / 2 - 1, wa, bh, AWAY, 4)
    text(cx - lab_w / 2 - wh - 8, y + rh / 2 - 1, r['hs'] if 'hs' in r else str(r['home']), 15.5, TXT, ha='right', va='center', **B)
    text(cx + lab_w / 2 + wa + 8, y + rh / 2 - 1, r['as'] if 'as' in r else str(r['away']), 15.5, TXT, ha='left', va='center', **B)
text(cx - lab_w / 2, y0 + len(rows) * rh + 22, S['home'] + ' ←', 14, TXT2, ha='right', **R); text(cx + lab_w / 2, y0 + len(rows) * rh + 22, '→ ' + S['away'], 14, TXT2, **R)
# ---- right: a pitch with the shots and the passes into the final third? (S['pitch'])
if S.get('pitch'):
    import numpy as np
    px, py, pw, ph = 1040, 160, 820, 531   # 105 × 68 → 820 × 531
    sx = lambda X: px + X / 105 * pw; sy = lambda Y: py + Y / 68 * ph
    text(px, 150 - 2, S['pitch']['title'], 19, **B); text(px + pw, 148, S['pitch']['note'], 14.5, TXT2, ha='right', **R)
    ax.add_patch(Rectangle((px, py + 12), pw, ph, fc='#16301f', ec='none'))
    lw, lc = 1.2, '#cfe3d4'
    def L(xs, ys): ax.plot([sx(x) for x in xs], [sy(y) + 12 for y in ys], color=lc, lw=lw, alpha=.55, solid_capstyle='round')
    L([0, 105, 105, 0, 0], [0, 0, 68, 68, 0]); L([52.5, 52.5], [0, 68])
    for x0, s in [(0, 1), (105, -1)]:
        L([x0, x0 + s * 16.5, x0 + s * 16.5, x0], [13.84, 13.84, 54.16, 54.16]); L([x0, x0 + s * 5.5, x0 + s * 5.5, x0], [24.84, 24.84, 43.16, 43.16])
    a = np.linspace(0, 2 * math.pi, 100); ax.plot(sx(52.5 + 9.15 * np.cos(a)), sy(34 + 9.15 * np.sin(a)) + 12, color=lc, lw=lw, alpha=.55)
    for p in S['pitch'].get('heat', []):          # [x, y, w, h, value 0–1] in metres, the ball when in play
        if p[4] > 0: ax.add_patch(Rectangle((sx(p[0]), sy(p[1]) + 12), p[2] / 105 * pw, p[3] / 68 * ph, fc='#ffffff', ec='none', alpha=0.04 + 0.42 * p[4] ** 0.8))
    for m in S['pitch'].get('marks', []):          # shots: x, y, team, on target?
        col = HOME if m['team'] == 'Home' else AWAY
        ax.add_patch(matplotlib.patches.Circle((sx(m['x']), sy(m['y']) + 12), 9 if m.get('big') else 7, fc=col, ec=SURF, lw=2, zorder=5))
    text(px, py + ph + 40, S['pitch']['legend'], 14, TXT2, **R)
# ---- timeline: who had the ball, minute by minute
tl = S['timeline']; tx, tw, ty = 1040, 820, 860
text(tx, ty - 44, 'Who had the ball, minute by minute', 19, **B)
t0, t1 = tl['t0'], tl['t1']; X = lambda t: tx + (t - t0) / (t1 - t0) * tw
rbox(tx, ty, tw, 26, DEAD, 3)
for s in tl['spells']:
    rbox(X(s[0]) + 0.5, ty, max(1.5, X(s[1]) - X(s[0]) - 1), 26, HOME if s[2] == 'Home' else AWAY, 2)
for m in tl['marks']:
    x = X(m['t']); col = HOME if m['team'] == 'Home' else AWAY
    ax.plot([x, x], [ty - 14, ty - 2], color=TXT2, lw=1)
    text(x, ty - 18, m['sym'], 13, TXT, ha='center', **B)
for k in range(int(math.ceil(t0 / 60)), int(t1 // 60) + 1):
    x = X(k * 60); ax.plot([x, x], [ty + 30, ty + 36], color=TXT2, lw=1); text(x, ty + 56, f"{k}'", 14, TXT2, ha='center', **R)
text(tx, ty + 92, tl['legend'], 14, TXT2, **R)
# ---- footer: how it was made
for i, ln in enumerate(S['method']): text(60, 1000 + i * 24, ln, 14, TXT2, **R)
fig.savefig(OUT, facecolor=SURF); print('saved', OUT)
