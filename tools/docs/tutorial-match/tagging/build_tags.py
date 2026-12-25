# The tagged clip: the tags for the app (data/tags.json) and the numbers for the chart (summary parts)
import pickle, json, math, numpy as np, sys
sys.path.insert(0, '/tmp/cl/tag')
L, W = 105.0, 68.0
OFF = 1541.0                                   # match time = video time + OFF
D = pickle.load(open('d_zoom.pkl', 'rb')); E = pickle.load(open('e_zoom.pkl', 'rb')); Q = pickle.load(open('bp_zoom.pkl', 'rb'))
B, P = Q['B'], Q['P']
def home(p):                                   # camera frame → the home team's attacking frame (Chelsea attack the left goal here)
    return [round((L - p[0]) / L * 100, 1), round((W - p[1]) / W * 100, 1)]
clamp = lambda v: max(0.0, min(100.0, v))
# ---- the moments checked by eye
STOPS = [(72.5, 117.6), (385.5, 427.6)]       # fouls → free kicks (the game stood still; checked by eye)
CHECKED = [
  # t, code, team, player number or None, outcome, camera-frame location, note
  (72.5, 'foulc', 'Home', 6, '', (86, 31), 'Colwill – the free kick is at the edge of the box'),
  (90.6, 'ycard', 'Home', 6, '', (86, 31), 'yellow card shown on the broadcast: 6 Colwill'),
  (117.6, 'freekick', 'Away', None, '', (86, 30), 'Liverpool free kick at the edge of the box'),
  (183.9, 'shot', 'Away', None, 'blocked', (88, 55), 'into the box from the right, blocked (the official events: blocked shot, Szoboszlai, 29th minute)'),
  (323.9, 'shot', 'Home', 10, 'blocked', (10, 33), 'Palmer – deflected onto the post (the match reports); where it was taken is approximate'),
  (326.05, 'shot', 'Home', 10, 'offt', (4, 29), 'Palmer – the rebound into the side netting (the match reports); where it was taken is approximate'),
  (371.6, 'foulc', 'Home', 10, '', (16, 67), 'Palmer, by the touchline'),
  (372.0, 'ycard', 'Home', 10, '', (16, 67), 'yellow card shown on the broadcast: 10 Palmer'),
  (372.1, 'freekick', 'Away', None, '', (18, 66), 'Liverpool take it quickly'),
  (385.5, 'foulc', 'Away', 10, '', (36, 52), 'Mac Allister – a Chelsea player stays down'),
  (399.6, 'ycard', 'Away', 10, '', (34, 61), 'yellow card shown on the broadcast: 10 Mac Allister'),
  (427.75, 'freekick', 'Home', None, '', (35.5, 60.3), 'Chelsea free kick, taken by the number 7: a long ball into the box, claimed by the Liverpool goalkeeper'),
]
def stopped(t): return any(a <= t <= b for a, b in STOPS)
ev = []; nid = [1]
def add(**k):
    e = dict(id=nid[0], labels={}, note='', source='analysis', heard='', playerId='', num='', name='', pos='', outcomeId='', outcome='', success=None)
    e.update(k); nid[0] += 1; ev.append(e); return e
OUT = {'succ': ('Successful', 1), 'unsucc': ('Unsuccessful', 0), 'blocked': ('Blocked', 0), 'ont': ('On Target', 1), 'offt': ('Off Target', 0)}
NAMES = {'pass': 'Pass', 'foulc': 'Foul Committed', 'ycard': 'Yellow Card', 'freekick': 'Free Kick', 'shot': 'Shot', 'intercept': 'Interception', 'recovery': 'Ball Recovery', 'inposs': 'In Possession', 'outposs': 'Out of Possession', 'f3entry': 'Final Third Entry'}
LEAD = {'pass': (5, 5), 'foulc': (5, 5), 'ycard': (3, 6), 'freekick': (2, 8), 'shot': (6, 4), 'intercept': (5, 5), 'recovery': (5, 5), 'f3entry': (5, 5)}
def zone_labels(x):
    return {'Zone': 'Defensive Third' if x < 33.34 else 'Middle Third' if x < 66.67 else 'Final Third'}
for t, code, team, num, oc, loc, note in CHECKED:
    hx, hy = home(loc); a, b = LEAD[code]
    e = add(codeId=code, code=NAMES[code], type='duration' if code == 'freekick' else 'instant', t=t, start=max(0, t - a), end=t + b, period='1', team=team, x=clamp(hx), y=clamp(hy), note=note)
    if num: e['num'] = num
    if oc: e['outcomeId'] = oc; e['outcome'], e['success'] = OUT[oc]
    if code == 'freekick': e['start'], e['end'] = round(t - 1.5, 2), round(t + 6, 2)
    e['labels'] = zone_labels(hx)
# ---- from the tracking: passes, lost balls won back
# corrected by eye: the tracking sees a ball in the air on the grass under it, so a long ball can look like a pass to
# whoever it flies over
SEEN = {
  427.69: dict(ok=False, t2=431.5, p1=(6.0, 31.0), note='the free kick: a long ball into the box, claimed by the Liverpool goalkeeper (checked by eye; where he caught it is approximate)'),
  428.01: None,                                # the same long ball flying over a player: not a second pass
  432.17: None,                                # the goalkeeper's catch is the interception above, not another ball won
}
npass = {'Home': [0, 0], 'Away': [0, 0]}
for x in E['ev']:
    if stopped(x['t']): continue
    k = round(float(x['t']), 2)
    if k in SEEN:
        if SEEN[k] is None: continue
        x = dict(x); fix = SEEN[k]; x['ok'] = fix['ok']; x['t2'] = fix['t2']; x['p1'] = fix['p1']; x['note'] = fix['note']
    if x['kind'] == 'pass':
        p0, p1 = home(x['p0']), home(x['p1'])
        oc = 'succ' if x['ok'] else 'unsucc'
        add(codeId='pass', code='Pass', type='instant', t=round(x['t'], 2), start=round(max(0, x['t'] - 5), 2), end=round(x['t2'] + 3, 2), period='1', team=x['team'], outcomeId=oc, outcome=OUT[oc][0], success=OUT[oc][1],
            x=clamp(p0[0]), y=clamp(p0[1]), x2=clamp(p1[0]), y2=clamp(p1[1]), labels=zone_labels(p0[0]), note=x.get('note', 'estimated from the tracking'))
        npass[x['team']][0] += 1; npass[x['team']][1] += x['ok']
        if not x['ok']:
            other = 'Away' if x['team'] == 'Home' else 'Home'
            add(codeId='intercept', code='Interception', type='instant', t=round(x['t2'], 2), start=round(max(0, x['t2'] - 5), 2), end=round(x['t2'] + 5, 2), period='1', team=other, x=clamp(p1[0]), y=clamp(p1[1]), labels=zone_labels(p1[0]), note=('the goalkeeper claims the free kick (checked by eye)' if 'note' in x else 'estimated from the tracking'))
    elif x['kind'] == 'duel':
        p0 = home(x['p0'])
        add(codeId='recovery', code='Ball Recovery', type='instant', t=round(x['t'], 2), start=round(max(0, x['t'] - 5), 2), end=round(x['t'] + 5, 2), period='1', team=x['team'], x=clamp(p0[0]), y=clamp(p0[1]), labels=zone_labels(p0[0]), note='estimated from the tracking')
# ---- possession spells from the touches (the last team on the ball keeps it; not while the game stands still; a gap of
# more than 6 s without a touch is not counted)
from poss_spells import spells
SP = spells(D, B, P, STOPS)
for s in SP:
    if s['t1'] - s['t0'] < 1.0: continue
    code = 'inposs' if s['team'] == 'Home' else 'outposs'
    add(codeId=code, code=NAMES[code], type='duration', t=round(s['t0'], 2), start=round(s['t0'], 2), end=round(s['t1'], 2), period='1', team='Home', note='Chelsea ' + ('in' if code == 'inposs' else 'out of') + ' possession – estimated from the tracking')
# the goalkeeper's pass at 28.7 s was seen: Martínez (number one)
for e in ev:
    if e['codeId'] == 'pass' and e['team'] == 'Home' and abs(e['t'] - 28.73) < 0.3: e['num'] = 1; e['note'] = 'Martínez, the goalkeeper (seen)'
ev.sort(key=lambda e: e['t'])
for i, e in enumerate(ev): e['id'] = i + 1
codes = [
  {'id': 'ycard', 'name': 'Yellow Card', 'type': 'instant', 'say': 'yellow card, yellow, booking', 'color': '#ffd23b', 'category': 'Other', 'lead': 3, 'lag': 6, 'outcomes': []},
  {'id': 'inposs', 'name': 'In Possession', 'type': 'duration', 'color': '#2f7bff', 'category': 'Possession', 'say': 'in possession, our ball', 'lead': 1, 'lag': 1, 'outcomes': []},
  {'id': 'outposs', 'name': 'Out of Possession', 'type': 'duration', 'color': '#ff4d5a', 'category': 'Possession', 'say': 'out of possession, their ball', 'lead': 1, 'lag': 1, 'outcomes': []}]
out = {'events': ev, 'codes': codes, 'kickoffs': {'1': -OFF}, 'ends': {'1': 459.1},
       'info': {'date': '2026-12-05', 'opponent': 'Liverpool', 'competition': 'Premier League', 'venue': 'Home',
                'notes': 'Clip: 25:41 – 33:20 of the first half, Chelsea 1–0 up. Passes, possession, interceptions and ball recoveries are estimated from the AI tracking of the ball and the players; the fouls, free kicks, yellow cards and shots were checked by eye. Players are named only where the broadcast or the match reports named them.'}}
json.dump(out, open(sys.argv[1], 'w'), ensure_ascii=False, indent=0)
from collections import Counter
print(len(ev), 'tags', Counter((e['codeId'], e['team'], e.get('outcomeId', '')) for e in ev))
print('passes', npass)
pickle.dump({'spells': SP, 'npass': npass}, open('/tmp/cl/tag/derived.pkl', 'wb'))
