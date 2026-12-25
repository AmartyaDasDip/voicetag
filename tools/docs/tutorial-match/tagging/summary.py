# the numbers of the clip for the chart and the last chapter (data/summary.json)
import json, pickle, math, numpy as np, sys
sys.path.insert(0, '/tmp/cl/tag')
T = json.load(open(sys.argv[1])); ev = T['events']
D = pickle.load(open('d_zoom.pkl', 'rb')); Q = pickle.load(open('bp_zoom.pkl', 'rb')); B = Q['B']
STOPS = [(72.5, 117.6), (385.5, 427.6)]
OFF = 1541.0; L, W = 105.0, 68.0
def cnt(code, team, oc=None): return sum(1 for e in ev if e['codeId'] == code and e['team'] == team and (oc is None or e.get('outcomeId') == oc))
pos_h = sum(e['end'] - e['start'] for e in ev if e['codeId'] == 'inposs'); pos_a = sum(e['end'] - e['start'] for e in ev if e['codeId'] == 'outposs')
tot = pos_h + pos_a
# where the ball was (when seen, not while the game stood still), in the home team's attacking direction
xs = [(L - x) for t, x, y in B if not any(a <= t <= b for a, b in STOPS) and -1 <= x <= 106 and -1 <= y <= 69]
xs = np.array(xs); th = [(xs < 35).mean(), ((xs >= 35) & (xs < 70)).mean(), (xs >= 70).mean()]
own_half = float((xs < 52.5).mean())
def whole(parts):                              # percentages that add up to 100 (largest remainder)
    raw = [100 * p / sum(parts) for p in parts]; out = [int(math.floor(v)) for v in raw]
    for i in sorted(range(len(raw)), key=lambda i: -(raw[i] - out[i]))[:100 - sum(out)]: out[i] += 1
    return out
# heat: 7 × 5 cells of the pitch (home frame), share of the ball's time
hx, hy = 12, 8; H = np.zeros((hy, hx))
for t, x, y in B:
    if any(a <= t <= b for a, b in STOPS) or not (-1 <= x <= 106 and -1 <= y <= 69): continue
    X, Y = min(L - 1e-6, max(0, L - x)), min(W - 1e-6, max(0, W - y)); H[int(Y / W * hy), int(X / L * hx)] += 1
Hn = H / H.max()
heat = [[i * L / hx, j * W / hy, L / hx, W / hy, round(float(Hn[j, i]), 3)] for j in range(hy) for i in range(hx)]
shots = [e for e in ev if e['codeId'] == 'shot']
pp = lambda team: (cnt('pass', team), cnt('pass', team, 'succ'))
ph, pa = pp('Home'), pp('Away')
S = {
  'title': 'Chelsea v Liverpool – the clip in numbers',
  'subtitle': 'Premier League, Stamford Bridge, 5 December 2026 · 25:41 – 33:20 of the first half, Chelsea 1–0 up · tagged and tracked in TACTIQ ANALYST',
  'home': 'Chelsea', 'away': 'Liverpool', 'colors': {'home': '#3d7eff', 'away': '#ff4d5a'},
  'possession': dict(zip(('home_pct', 'away_pct'), whole([pos_h, pos_a])), home=pos_h, away=pos_a, note='share of the time with a team on the ball'),
  'thirds': dict(zip(('def_pct', 'mid_pct', 'att_pct'), whole(th)), **{'def': th[0], 'mid': th[1], 'att': th[2], 'own_half_pct': round(100 * own_half, 1), 'note': 'the ball, while in play'}),
  'rows': [
    {'label': 'Passes', 'home': ph[0], 'away': pa[0]},
    {'label': 'Completed', 'home': ph[1], 'away': pa[1], 'hs': '%d · %d%%' % (ph[1], round(100 * ph[1] / max(1, ph[0]))), 'as': '%d · %d%%' % (pa[1], round(100 * pa[1] / max(1, pa[0])))},
    {'label': 'Interceptions', 'home': cnt('intercept', 'Home'), 'away': cnt('intercept', 'Away')},
    {'label': 'Ball recoveries', 'home': cnt('recovery', 'Home'), 'away': cnt('recovery', 'Away')},
    {'label': 'Shots', 'home': cnt('shot', 'Home'), 'away': cnt('shot', 'Away')},
    {'label': 'Fouls', 'home': cnt('foulc', 'Home'), 'away': cnt('foulc', 'Away')},
    {'label': 'Free kicks', 'home': cnt('freekick', 'Home'), 'away': cnt('freekick', 'Away')},
    {'label': 'Yellow cards', 'home': cnt('ycard', 'Home'), 'away': cnt('ycard', 'Away')}],
  'pitch': {'title': 'Where the ball was, and the shots', 'note': 'Chelsea attack →', 'heat': heat,
            'marks': [{'x': e['x'] / 100 * L, 'y': e['y'] / 100 * W, 'team': e['team']} for e in shots],
            'legend': 'lighter = the ball was there more often · dots: the shots (Chelsea 2, Liverpool 1)'},
  'timeline': {'t0': 0 + OFF, 't1': 459.1 + OFF,
               'spells': [[e['start'] + OFF, e['end'] + OFF, 'Home' if e['codeId'] == 'inposs' else 'Away'] for e in ev if e['codeId'] in ('inposs', 'outposs')],
               'marks': [{'t': e['t'] + OFF, 'team': e['team'], 'sym': {'shot': '●', 'ycard': '▮', 'foulc': '✕'}[e['codeId']]} for e in ev if e['codeId'] in ('shot', 'ycard', 'foulc')],
               'legend': 'grey: not known, or the game stopped · ● shot · ▮ yellow card · ✕ foul'},
  'method': ['How: the ball and every player tracked by the app\'s AI, the pitch calibrated for every second. Possession, passes, interceptions and recoveries come from who was nearest the ball:',
             'estimates – a ball the camera cannot see is missed. The fouls, free kicks, yellow cards and shots were checked by eye. Players are named only where the broadcast or the match reports named them.'],
}
json.dump(S, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
print('possession H %.0f%% A %.0f%% (%.0f s with a team on the ball)' % (S['possession']['home_pct'], S['possession']['away_pct'], tot))
print('thirds', [S['thirds'][k] for k in ('def_pct', 'mid_pct', 'att_pct')], 'own half', S['thirds']['own_half_pct']); print('passes', ph, pa)
for r in S['rows']: print(r['label'], r['home'], r['away'])
