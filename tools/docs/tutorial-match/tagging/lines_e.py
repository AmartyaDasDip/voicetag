# the narration of the last chapter ("the whole clip in numbers") from the chart's numbers → data/summary.json
import json, sys
S = json.load(open(sys.argv[1])); r = {x['label']: x for x in S['rows']}
ph, pa = round(S['possession']['home_pct']), round(S['possession']['away_pct'])
th = [round(S['thirds'][k]) for k in ('def_pct', 'mid_pct', 'att_pct')]
oh = S['thirds']['own_half_pct']                 # the ball in Chelsea's own half, while in play
HALF = "In these minutes the game was played more in Chelsea's half." if oh > 52 else "In these minutes the game was played more in Liverpool's half." if oh < 48 else 'The game was spread evenly over both halves.'
W = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
T = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
w = lambda n: W[n] if n < 20 else T[n // 10] + ('' if n % 10 == 0 else '-' + W[n % 10])
P = lambda k, s: r[k][s]
lines = [
 {'en': 'To finish, the whole clip in numbers: the tags and the tracking of these seven and a half minutes, put together in one chart.'},
 {'en': 'Who had the ball: Liverpool %d%%, Chelsea %d%%, counted from the moments when a team was on the ball.' % (pa, ph),
  'say': 'Who had the ball: Liverpool %s percent, Chelsea %s percent, counted from the moments when a team was on the ball.' % (w(pa), w(ph)), 'image': 'chart.png', 'title': 'THE WHOLE CLIP IN NUMBERS'},
 {'en': "Where the ball was: %d%% of the time in Chelsea's own third, %d%% in the middle, and %d%% in Liverpool's third. %s" % (tuple(th) + (HALF,)),
  'say': "Where the ball was: %s percent of the time in Chelsea's own third, %s percent in the middle, and %s percent in Liverpool's third. %s" % (tuple(w(x) for x in th) + (HALF,))},
 {'en': 'Passes, estimated from the tracking: Chelsea %d, %d of them completed; Liverpool %d, %d completed.' % (P('Passes', 'home'), P('Completed', 'home'), P('Passes', 'away'), P('Completed', 'away')),
  'say': 'Passes, estimated from the tracking: Chelsea %s, %s of them completed. Liverpool %s, %s completed.' % (w(P('Passes', 'home')), w(P('Completed', 'home')), w(P('Passes', 'away')), w(P('Completed', 'away')))},
 {'en': 'Checked by eye: two shots by Palmer within two seconds, one blocked shot for Liverpool, three fouls, three free kicks, and the yellow cards of Colwill, Palmer and Mac Allister.'},
 {'en': 'The timeline shows who had the ball, minute by minute, with the shots, the fouls and the cards. Grey is where the ball could not be seen, or the game stood still.'},
 {'en': 'These are estimates from one camera: a ball the camera cannot see is missed. Every tag is in the project, so each number can be checked in the app.'}
]
json.dump({'sub': 'Chelsea v Liverpool, 25:41 – 33:20, tagged and tracked', 'lines': lines}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
print('\n'.join(l['en'] for l in lines[1:4]))
