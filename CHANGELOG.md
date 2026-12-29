# TACTIQ ANALYST – changelog

## 5.2.0 – several matches together

- **🎞 Matches together** (Season tab): tick the matches; every match stays a project of its own with its own video. One list
  of all their tags with a table of **totals per tag and match**, total and average. Click a tag (Build-up) and **▶ plays every
  clip of it from all matches one after another** – the player changes the video by itself. Filter by team (also when it is home
  in one match and away in another), player, outcome or label; untick clips you do not want.
- **🎬 One video + XML**: the clips in one MP4 (the videos may differ in size and speed, or have no sound), with the match, clock
  and tag as a caption, and a Sportscode / Hudl XML timeline that fits that video.
- **📁 One project**: a new project whose video has just these moments, with all their tags, for Stats, Matrix, graphics. The match
  is a label on every tag; moments that overlap are in the video once. It is not counted in the season again.
- **⬇ Excel**: totals per match, and every tag of all matches.
- Tags of the open match that are not saved yet are counted too; a video that was moved is asked for once.
- Graphics drawn in the single matches (✨) are not taken along.

## 5.1.0 – your own seconds: the timing of every tag, the time of every graphic

**⏱ Tag timing**
- Every tag is either **● a moment** (pass, shot): one click, the clip runs from so many seconds before the click to so many
  after it – or **⏯ continuous** (build-up, counter): one click starts it, the next one stops it. A continuous clip can start
  some seconds before the first click (a counter: 5 s) and ends exactly at the second click, or some seconds after it.
- **Right-click a tag button** to change it there and then, also in the code window on the second monitor. **⏱ Timing** (Code
  tab) has all tags in one list, with “Set all” for the moments and for the continuous ones, and can also change the tags
  already made (clips you have cut yourself stay). A new code button gets its seconds when it is made.
- Continuous tags now **end at the second click** as standard. Before, they ran on for 2 s (In / Out of Possession 1 s). Codes
  that still had that standard are changed once; seconds you had set yourself stay.

**Graphics: any number of seconds**
- ✨ palette: “Stays … s” takes any number (1, 3, 7, 15 …), or “to OUT”. A selected graphic has “lasts … s” to type in.
- 🎤 Show mode: “stays … s”, or ∞ until cleared. ⏸ Freeze, the zoom, trails and the timer's target take any number too.

## 5.0.1 – the ⚙ style of a graphic is to be seen again

- **⚙ style** (the look of a graphic: ring design, arrow, zone, wall, numbers …) and the **☰ list** of the graphics opened inside
  the ✨ palette and were cut off by it since 5.0.0: they were there, but could not be seen. They stand beside the palette again.

## 5.0.0 – the show, moments found by the app, broadcast graphics that move, matrix, expected goals, teams told apart

**🎤 Show mode**
- 🎤 (under the video) or 🎤 Present (Playlist tab): the picture over the whole screen with a dock of tools, like the
  touch screen of a TV studio. One click on a player puts his graphic there at once, with its entrance; it follows him
  when the video goes on and leaves after 3 / 6 / 12 s or when cleared. The player under the mouse lights up. Tools: ring,
  spotlight, name, card, link, trail, arrow, pen, circle, area, shape, units, marking, offside, closer (the picture zooms in on a player; you go on drawing on it), 🪄 auto, laser, hand;
  colours, speed, clip by clip, keys for everything. With a playlist each clip can wait at its end. What is made in the
  show is not part of the project until you say so when you leave.

**🪄 What stands out**
- The app looks at where the players stand and says what it sees: a free man (between the lines), more attackers than
  defenders round the ball, a run in behind, one against one on the wing, a gap between the lines, a high line, a stretched
  block, a press – with the distances in metres. 🪄 in the ✨ palette lists what stands out at this moment, one click draws it
  with a ⏸ freeze and a caption; W in the show brings the strongest in at once.
- Matrix tab → 🪄 Moments goes through the whole tracked video (7:39 minutes in 0.3 s) and lists these moments as clips: play
  them, send them to the playlist, save them, or draw the graphics on all of them. Stoppages are left out (a foul until its
  free kick, the ball lying still or out, everybody walking). It needs tracking and a pitch calibration, and it only knows the
  players in the picture: it proposes, the analyst decides.

**Graphics**
- ◎ Rings drawn anew in eleven designs (Pro, Twin, Chip, Arcs, Target, Dash, Radar, Direction, Sonar, Classic, Disc) after
  the broadcast look: flat bands of the colour with fine dark lines, clear grass between them, cut into pieces that turn
  slowly, a glass cylinder (⚙), a soft shadow; no glow any more. The Direction ring points where the player runs. The
  point under a player's feet is moved to the middle of his body, so he stands in the middle of his ring.
- Every graphic now has the same clock: it comes in, stays and leaves the way it came – also when it was added while the
  video stood still, and during a ⏸ stop.
- ⏸ Freeze and 🐌 Slow-mo: the video stops (or slows down) for the graphics, in playback, in 🎬 and in exported clips; the
  sound follows. ⏸ in the palette switches them off for watching.
- New: 🪪 player card, 🆚 scoreboard with clock and goal strip, 📊 match stats, 👥 line-up with the formation, 🅰 text
  painted on the grass, 💫 trail, ✏ pen (on the grass, in perspective; round something = an area), ☰ units, 🤝 marking,
  📦 packing, 🌡 heat map on the grass. On the video, in saved videos, in 2D and in 3D. Runs carry chevrons.
- Players stand in front of what lies on the grass as if it were painted there: the grass beside each player is the
  measure, so there is no fringe of old grass round red shirts any more, and dark hair, black kits and socks are no
  longer painted over. This now also works for the ball, the referee and everybody nobody follows – so in a video without
  any tracking too (it needs the pitch calibration). The highlight, the magnifier and the ghost use the same outline.
- Numbers and words on the grass are set taller as far as the camera squashes them (like the lettering on a road) and find
  a free place: none is written over another any more (passing options, chains, marking, back line).
- 🪪 On the card the top speed and the metres are those of this run, so they fit the speed beside them. Numbers count up when
  a graphic comes in and no longer run back when it leaves.
- Arrows, runs and trails are painted about ten times quicker (the passing options as a whole twice as quick on a PC without a
  graphics card), with the same look.
- The palette has four pages (player, pitch, analysis, TV) and fits on small screens. Boxes with text no longer cover each
  other; an arrow and the pen show their real look while they are drawn.

**Playlist**
- 🎬 Animated title cards, a sweep in the team colour between clips, an opening title (teams, score, your text), a new
  caption bar – in the exported video and in 🎤 Present. The panels have depth (shadow, light on the edge); the opening
  title uncovers the first card. The title length setting now works.

**Numbers**
- Matrix tab: any two things of the tags against each other, with filters (team, code, half, minutes) and number, success,
  time, per 90 or share; every number plays its clips; → playlist, saved clips, Excel.
- 🔎 Sequences: a tag followed by another within so many seconds, up to five steps, same / other team, how often, by whom,
  the times it did not happen; examples to start from.
- Momentum and expected goals in the Stats tab and in the match report. xG is an estimate from distance and angle, fitted
  on 9,774 shots of the StatsBomb Open Data (AUC 0.77 on matches it had not seen; StatsBomb's own model 0.81).
- 👤 Player report: one page per player (numbers, places, passes, halves, share of the team, good moments, notes).
- Heat maps (Maps, Positions, report, 🌡 on the grass) are smooth: fifteen fine levels from thin and blue to full and red,
  the lines of the pitch stay visible.

**🤖 Auto-detect**
- Kits are measured against the grass beside the player (colour ratios of what differs from it) instead of a plain average.
  On 7:39 minutes of a Premier League broadcast 31 % of the player positions had the wrong team before; now 1.2 %
  (counted with the new colour measure, checked by eye on 12 pictures).
- Goalkeepers are found again after every camera cut (only one track per goal counted), also in black like the referee,
  and get the team that defends that goal at that moment. Replacing AI tracks without the ball keeps the ball.
- A track that went on with a player in another kit after a crossing is cut there and the pieces are joined with the right
  ones. A run in several pieces keeps the same two groups (they could be swapped from one camera shot to the next).

**Faults found in a full check and put right**
- Opening another video, a match from Season or a new project while a project was open could mix the two or lose tags –
  now the old one is saved and closed first, and a second video asks what it is.
- Goals tagged as a shot with the outcome Goal and as Goal were counted twice; goal kicks are no goals.
- Closing the app saves the open project. Before, tags and settings of the last minute stayed outside the project file
  (changed buttons or players were lost), and opening a project again asked about “newer work that was not saved” after
  every close, also when everything had been saved. Now it asks only when there is something.
- A tag made in the second after an automatic save, or while the file was being written, is no longer left out after a
  crash. Two saves at once cannot disturb each other, and a file held for a moment by OneDrive or an antivirus is tried
  again. When a project cannot be saved (drive full, unplugged) the app says so, in words.
- Opening another match while the AI analyses this one asks first. Before, its result was offered for the match that was
  open when it came in.
- A video that could not be opened leaves the start panel, and the message tells a blocked converter from a bad file.
- 📹 A replay during a live match goes over a hole in the recording (the PC was busy for a moment) instead of standing still.
- The match clock stops at the end of a half. A second kick-off for the same half is asked about.
- Running phases survive a crash and are saved with the project. A drawing can be undone. Settings changed in a project are
  saved with it. The KPI “Possession lost” counts turnovers.
- XML import knows the team and is undoable; a file open in Excel gives “Try again” instead of an error; a playlist goes on
  when the video ends before a clip; saved clips carry the drawings of their tags; a shaky click no longer moves a tag.
- A graphic made on a paused picture could stay invisible until the video went on (its beginning was rounded up past the
  picture) – about every second time after the video had been playing.
- Surnames keep their particles (van Dijk, Mac Allister). Dark scroll bars.
- Tests: t28 (37 checks), t29 (23), t30 (52), t31 (37), t32 (22), t33 (30), t26 + 1 – 19 files, 569 checks in all.

## 4.4.7 – a broadcast player ring, the spotlight from the grass to the top
- ◎ The default ring (halo) is now a broadcast player ring: a broad glassy band of the colour, clearer inwards and full at its bright outer edge, a fine inner line, a faint disc inside, a soft glow, short ticks turning slowly outside. Same entrance as 4.4.6.
- 🔦 The spotlight goes from the grass all the way to the top of the picture, wide at the player and only a little narrower at the top, still visible up there.

## 4.4.6 – rings that move like TV graphics, the spotlight a rounded cone of light
- ◎ Rings come in properly: the rim draws itself round from the side nearest the camera behind a bright head, the ring settles from a little larger (no more bounce), one ripple runs out from it; while it stays a light runs round the rim and its glow breathes; it shrinks a little as it fades out. The halo's outer arcs open out once the rim is round; the target style sends a pulse out every 1.8 s. The same entrance for the rings of lines, chains, highlights, speed and the analysis graphics (staggered where there are several).
- A graphic added while the video is paused plays its entrance once, there and then.
- 🔦 Spotlight: a cone of light standing on the player – as wide as its ring at the grass, narrowing as it rises, a rounded top, soft at its sides, no corners anywhere, fading on its way up; its ring on the grass draws itself round like the others. Drawn without blur filters (fast enough at 1080p).

## 4.4.5 – rings and spotlight look like light, as on TV
- ◎ Rings: no more plastic slab with a black edge – a thin bright rim with a fine white core, light pooling inside towards the rim, a soft glow; every style (halo, two colours, thin, target, disc) redrawn the same way, the target without its bullseye dot.
- 🔦 Spotlight: a pool of pale light with a crisp rim on the grass (no coloured blob on the grass), a soft shaft from above – narrower at the top, brightest in the middle, no hard edge lines, fading out on its way up – and a wide, soft darkening of the rest of the picture instead of a halo round the player.

## 4.4.4 – tags of a team, a clip that starts after the kick-off

- 📊 Stats: tags without a player (a team's pass, the opponent's shot) now count. They are in a row of their team
  ("Chelsea · no player") and in the total; before, the table only counted tags with a player and said "No player
  tags yet". With both teams chosen, the opponent's team row is there too.
- 📄 Match report: the opponent's column of the team statistics counts all their tags, not only the ones with a player.
- 🗺 Maps: the tracking heat map, the average positions and the ball heat map are turned so that the home team attacks
  to the right, like the tag locations (the small pitch says "→ attacking direction of" the home team). When the home
  team attacked to the left in the video, these maps showed the game the other way round. The direction comes from the
  tracking (where the home goalkeeper and the teams stand), as in the Positions tab.
- ⚽ Ball = tag location stores the location the same way, in the home team's attacking direction.
- ⏱ Match → Periods → **Clock = …**: for a video that starts after the kick-off (a clip, a recording started late), go to
  a moment where the clock on the screen has just changed and type the time it shows (e.g. 25:42): the kick-off is
  worked out from it, also when it lies before the video ("before the video" in the periods table). The match time and
  every tag's minute then agree with the broadcast clock. Sync → Shift keeps such a kick-off.
- Tests: tests/e2e/t27_v444.js (17 checks).

## 4.4.3 – what a player sees starts at his eyes

- 👁 Vision and 👀 Scan: the cone of what he sees, his side vision and his blind side (vision), and the fans of his
  checks over the shoulders and where he looks (scan) now start at the player's eyes, at eye height (1.7 m), instead
  of lying on the grass from his feet. Looking at a team-mate, the cone reaches that player's eyes. His ring with the
  notch, the team-mate's ring and the scan's dial with its arrows stay on the grass. The cone opens just in front of
  his face, so his head stays seen.
- How: a level plane at eye height is worked out from the pitch calibration – every point is lifted straight up by
  1.7 m at the upright scale there (the scale that puts the labels over the players' heads). If that cannot be worked
  out (far off at the horizon), they stay on the grass as before.
- 3D view: the same – what the players see is painted into a picture laid at eye height, their rings on the grass.

## 4.4.2 – no false warning after a half-time pause

- Live capture: after a pause of more than six seconds, ● Resume recording showed “⚠ no data arriving – check the
  source” until the next second of video arrived, because the time of the last data was still from before the pause.
  Resume now starts that count again.

## 4.4.1 – the replay bar on one line

- The replay bar was centred with `left: 50%`, which gave it only half the video's width to lay out in, so it broke
  into two lines even on a big screen; it is now centred between both edges (one line, wraps only when the video
  area really is narrow).
- During a live capture the ▶ / ⏸ button under the video shows whether the replay is playing.

## 4.4.0 – live capture: record and tag a live match

- **🔴 Live → 📹 Record and tag** (and **🔴 Live match** on the start screen; renderer/livecap.js, capture.js): records
  a **USB camera / capture card** (getUserMedia; a capture card's own audio input is chosen by its name; no echo
  cancelling / noise suppression / gain control on the match sound) or a **window or screen of this PC**
  (desktopCapturer + setDisplayMediaRequestHandler, the PC sound by loopback on Windows – recorded without sound when
  that is not possible) while tagging. 720p (~3.2 Mbit/s) or 1080p, 25 fps, a keyframe every second.
  MediaRecorder MP4 (H.264 + Opus), WebM (VP8 + Opus) when MP4 is missing (`localStorage.tq_live_fmt = 'webm'`
  forces it). Without a project the New-project form comes first (“for the live match”: no video picker, source
  “Live capture”); with a video open the live match gets a new, empty project. The choices are remembered.
- **Tags at the recording time**: the live clock (liveTime / curT) is the recording time while capturing, so voice,
  the code window (docked or on the second monitor), hotkeys and typed commands tag as always. Paused time is left
  out, like MediaRecorder leaves it out of the file. Measured with a clock picture: a tag is within 0.03 s of its
  moment in the replay and in the finished video, also after a pause.
- **Writing and the replay index** (main process): the data arrives every second and is written in order to
  `<project>/videos/Live <date> <time> <home> vs <away>.recording.mp4`; an index of the growing file (MP4: one entry a
  moof with its time from tfdt and the keyframe flag from trun / tfhd / trex; WebM: one a Cluster with its Timecode
  and the keyframe flag of its first video SimpleBlock) is kept as the bytes come – in pieces of any size, the media
  data itself is skipped. The window keeps a copy (only the changed entries are sent).
- **Instant replay and DVR**: a click on a tag (Events list, timeline) plays it from its start to its end and goes
  back to live; ← / ⏪ 5 s back (again: more), Space pauses the picture / plays on behind live, → forward (at the edge
  = live), a click on the timeline plays from there, , / . frame steps, Esc / End / ● LIVE back to live, catching up
  goes live too. Played with MediaSource from byte ranges of the file (the init segment + whole fragments from a
  keyframe; ~9 s ahead, old data dropped), the live picture small in the corner (click = live), a cyan replay head on
  the timeline. The recording goes on all the time; new tags still go at the live time. Voice “pause” / “play” only
  touch a replay.
- **⏸ Pause / ● Resume** for half-time (MediaRecorder pause: no gap in the video, the clock waits).
- **■ Stop & finish**: running phases end with the recording, ffmpeg remuxes the file (`-c copy`, `+faststart` for MP4;
  a tolerant second try), checks it, removes the recording file, and the video is loaded as the project's video with
  the tags kept and the project saved. If it cannot be finished, the recorded data can be opened as it is.
- **Safety**: closing the app while recording asks first (the file is kept); a reload / crash of the page closes the
  file; unfinished recordings are listed in userData/live-captures.json and offered at the next start (finish – also
  linked to its project when that project has no video yet – or delete). Opening another video or project, a new
  project and “save as” wait until the recording is finished. Free disk space is shown (warning below 1 GB), a
  stalled source and a source that stops (camera unplugged, window closed: the recording is finished) are reported.
- The clock-only live mode (no video, sync later) stays: 🔴 Live → ⏱ Clock only.
- Tests: e2e t26_live (camera MP4, a clock picture in WebM, a screen, finishing after a reload); the Windows smoke
  test records the fake camera and the screen, replays and finishes.

## 4.3.0 – a Sportscode-style code window, also on a second monitor

- **Code window** in the Code tab (renderer/codewin.js – the view, shared by both windows; renderer/codehost.js – the
  main window's side): a free layout of big buttons – code buttons (events with lead / lag, ⏱ phases that run until
  pressed again, glowing with their timer), outcome / label / player buttons, the team for new tags – with frames and
  texts. Starts from the **football template + my codes**: Possession, Phases, Set pieces, the events by category,
  Outcome, the label groups, the home players (codes it needs and the settings lack are added: In / Out of
  possession, Attacking / Defensive transition, Throw-in, Goal kick, Penalty). Long names get a smaller font instead
  of being cut.
- **Links**: ⟶ activation, ⟷ exclusive, ⊣ deactivation. A press works its links at the same moment: exclusive and
  deactivated phases stop, the button tags, activated buttons are pressed (in a chain); a running phase is left as it
  is by an activation. One undo step for all of it (History.hold), labels stay on the tag of the button pressed. The
  template brings the usual football links. Hotkeys of codes / labels on the window and voice or typed codes work
  the links too.
- **Edit mode** (✎ Edit, Ctrl+E): move (snap 8 px), resize, rubber-band and Shift selection, align / spread / colour
  several, ＋ Code / ＋ Label from the codes and labels or a new one made there (into the settings), ＋ Text, ＋ Frame
  (moves what is inside it), links drawn by clicking two buttons (under the buttons; those of the selected / pointed
  button on top), properties panel, undo / redo, copy / paste / duplicate / delete, the window's size.
- **Several windows**: new, from the template, duplicate, rename, delete, export / import as `.tqcw` (the window with
  the codes, labels and outcomes it uses; on import they are matched by name and the missing ones made); “Classic”
  shows the old lists. The windows are in the settings (`config.cw`), so they are kept and saved in the project.
- **⧉ Pop out**: the code window in a window of its own (codewin.html, main.js `cw-*` IPC) – on a display other than the
  main window's, or where it was last time (userData/codewindow.json). Buttons only; it gets the layout, the
  codes / labels and the state from the main window and sends presses, edited layouts, questions and keys back (keys
  work there as in the main window; F11 full screen). Closing it docks the window back into the Code tab.
- The right panel's width can be dragged at its left edge (kept; double-click: normal) – the code window grows with it.
- A click on the code window takes the keys back from the command box (hotkeys work again at once).
- Tests: e2e t25_codewin (61 checks); the Windows smoke test opens the code window in its own window.

## 4.2.1 – steadier ball trail, one attacking direction for both teams

- ☄ Ball trail: where the tracked ball jumps faster than a ball can fly (a wrong find of the AI), the trail breaks
  instead of drawing a long line across the pitch (video and 2D pitch).
- When only one team's goalkeeper is tracked, the other team's goal is taken as the opposite one (before, both teams
  could be worked out to defend the same goal) – for the shot angle, pass options, pitch grid, offside and back line.
  Both found while filming the 4.2 showcase on an AI-tracked clip.

## 4.2.0 – analysis graphics: scanning, pass options, pressure, cover shadow, space, shot, free kick, grid, timer

Asked for: more graphics like the vision cone – where a player looks, how he scans – and whatever else other analysis
software has, made to look as good as the 4.1 graphics or better; zones as circles, rhombus or other shapes, not only
triangles. Looked at KlipDraw (vision angle, measurements, route simulator), Coach Paint (ball trajectory, zone disc /
polygon, column zone, pass / time counters, wall tool), Once Sport (vision and scanning, passing option evaluation,
field mapping, timer), Viz Libero (spaces, defensive lines, virtual runs, blocking wall) and the pitch-control
pictures of data analysts.

### 📊 Analysis – a new group in the ✨ palette (`renderer/annanalysis.js`)
All of them follow the tracked players, are drawn with the plates, glass and light of 4.1, come in with an animation
in a saved video and stand complete while the video is paused. Most need the pitch calibration (they work in metres).
- **👀 Scan** – click a player, then where he faces (a spot or a player). A dial round him (ticks every 15°) and his
  head checks over the shoulders: the look cone sweeps out to each side and back (a radar fan behind it), what he saw
  stays as a fading fan, curved arrows on the dial show the turns, “SCAN 1 / 2 …” over his head. ⚙ checks 1–6, how far
  round (90° / 120° / 150°), which shoulder first, how far he looks. Paused: a calm loop of one check each way.
- **🔀 Passes** – click the player on the ball: lanes to every team-mate within 40 m – green plate arrows (open: no
  opponent within ~2.8 m of the line, nobody on the receiver), amber dashed (tight), red dashed with a cross where an
  opponent cuts it; the best open one (most forward, clear, free receiver) pulses with “BEST OPTION”; distances on the
  lanes; “4 open · 3 tight · 3 cut out” over his head. ⚙ range, all / open / only the best.
- **🔥 Pressure** – click a player: the opponents within 10 m (⚙ 6 / 15 m) press him with plate arrows, redder and wider
  the closer they are, their distances, a heat glow round him with a pulse, the radius as a dashed circle and
  “PRESSURE · 2 · 1.8 m” (or NO PRESSURE) over his head.
- **🌓 Shadow** – click the presser, then the player on the ball (or the ball's spot): the cover shadow behind the
  presser (a real shadow – the ball is the light), soft edged, striped in the colour; the pass line he blocks; the
  players of the other team inside it get a red ring with a bar (“COVER SHADOW · 1 CUT OFF”).
- **🧩 Space** – click the pitch: every tracked player's cell (Voronoi, cut to the pitch; ⚙ within 10 / 14 / 20 m or up
  to the next player) in his team's colour, glass light at the edge; the front line between the two teams in white;
  the cells grow out of the players as it comes in; a bar at the top with each team's share.
- **🥅 Shot** – click the shooter: the angle to the posts as a glass triangle lit towards goal, the distance, the parts
  of the goal mouth the opponents block (shadows behind them; the mouth green where open, red where blocked) and
  “16.2 m · 24° · 62% OPEN”.
- **🧱 Free kick** – click where the ball lies: the 9.15 m circle (dashed, “9.15 m” on the grass), the wall standing
  9.15 m away from just outside the near post inwards (⚙ 2–6 players, the real players in front of it), the angle to the
  posts and what the wall hides, “FREE KICK · 21.8 m · 18° · 18% OPEN”.
- **▦ Grid** – click the pitch (on a player: seen from his team): thirds, the five lanes with the half-spaces
  (lines from the width of the penalty and goal areas), thirds × lanes, or the 18 zones numbered from the team's own goal;
  ⚙ what is lit (half-spaces, wings, centre, final or middle third, zone 14) and the names on the grass (LEFT
  HALF-SPACE, FINAL THIRD … from the attacking team's view), written where the camera looks.
- **⏱ Timer** – click where the clock goes and give it a text (“Counter-press”): a glass dial counting the seconds,
  the ring filling to the target (⚙ 3 / 5 / 6 / 8 / 10 s or none, up or down) and turning red after it.
- **☄ Ball trail** – the ball's path over the last 2 s (⚙ 1 / 4 s or the whole annotation) as a glowing comet with dots
  every 0.2 s and a pulse on the ball (needs the ball tracked; without it the tool says so).

### 👁 Vision reworked
A glass cone strongest at the eye with a lighter beam down the middle, a wide faint side-vision fan, distance arcs every
5 m, a light running out from the eye, a rim at its end, a notch on his ring pointing where he looks, the target's ring
popping in; it opens out from the middle as it comes in. ⚙ side vision, arcs, light, and **the blind side** behind
him (a dark striped fan, “BLIND SIDE”).

### Zones
- The shape buttons have their own title (“Zone shapes”) under the tools and are bigger: ▭ rectangle, **▢ rounded box
  (new)**, ○ circle / oval, △ triangle, ◇ diamond (rhombus), ⬡ hexagon, ⬠ polygon, ✎ free. A drawn box zone (rectangle,
  rounded, circle, diamond, hexagon) can change shape afterwards in ⚙.
- ⚙ **Players inside (3 v 2)**: the players of each team standing in the zone get a ring in their team's colour and a
  score box over the zone counts them, home v away.

### Also
- The palette has four columns (204 px) so everything fits without scrolling; the actions are two rows.
- Said or typed: “pressure nine”, “passing options four”, “shot angle ten”, “space control”, “pitch grid”.
- 2D pitch versions of all of them; the 3D view paints them on its grass (the timer over the 3D picture).
- Tests: new local E2E `t24_v42.js` (50 checks: every tool made with the mouse, each one drawn alone and all together at
  every moment, the numbers behind them – lanes, open goal %, cells covering the pitch, checks in order –, the ⚙ panels,
  the 2D pitch, the 3D ground, typed commands, the saved video, the project file).

## 4.1.1 – the palette steps aside while the video plays

- While the video plays, the ✨ palette fades (and its hint line is hidden), so the graphics under it – a caption
  bar, a line or zone on the left of the picture – can be seen; it comes back under the mouse and when the video
  stops. Found while making the how-to film of the graphics.

## 4.1.0 – the graphics as broadcast plates, the spotlight as a tall narrow column

Asked for: the graphics are better since 4.0 (the glass look) but still far from Tactic Pro – improve them a lot more;
the highlighter (the spotlight's column of light) from the grass up to the top, narrower.

### Graphics on the video
- Everything that lies on the grass is a thin glossy **plate** (after RT's Tactic Pro): a soft contact shadow, a darker
  side face on the camera's side (its thickness), the colour, a light sheen along its far part, a crisp dark outline
  (`gSlab`, `annrender.js`). The neon glow of 4.0 is gone from lines, rings and arrows; the bloom is weaker.
- **Rings**: bigger (1.1 m) and bolder – holo: a thick band, a thin second-colour ring inside, a ring of four segments
  outside, a dark centre; duo, target, disc and classic as plates too.
- **Arrows**: one plate for shaft and head – a big swept head (2.4 × the shaft), the shaft narrowing and fading
  towards its tail; a pass in the air is a lit tube with a dark rim, its shadow on the grass and a ring where it lands.
  Runs are drawn the same way.
- **Lines and distances**: wider plates between the rings, the metres painted bigger with a dark rim.
- **Zones**: edges as plates, a stronger glass fill; a number in a zone stands big on the grass (players in front).
- **Offside**: a clearer wall (stronger at the grass, white top edge and ends), a plate line and a stronger shade.
- **Name tags**: a little bigger, with a tapered pointer down to the player.
- **🔦 Spotlight**: a narrow column (1.1 m) from the grass straight up to the top of the picture – brighter at its
  edges, fading upwards but still there at the top – rising from the grass as it comes in; a smaller pool of light.
  In the 3D view and as ◎ Highlight on the tactic board the column is tall and narrow too.

## 4.0.0 – the tactic board, the new broadcast look, AI tracking of chosen players

Asked for: graphics that look like a TV broadcast – the 3D, the 2D and the graphics on the video were "childish";
a tactic board to go to from the video (animations, dynamic diagrams) and back; AI tracking of only 3 or 4 chosen
players instead of everyone.

### 📋 Tactic board
- 📋 Board (under the video, and in the ✨ palette) at any moment: the picture turns into the 3D stadium. With a pitch
  calibration the camera flies out of the TV picture itself – the TV camera is worked out from the calibration (lens,
  place and turn, checked against it), so the virtual pitch lines and players lie exactly on the picture before the
  flight. The tracked players (and the ball, referee) stand where they were; without tracking both teams start in a
  formation (the squad's starters when the match sheet has them).
- While it is edited the board takes the whole window: during the flight the picture grows from the video into the
  window (the TV camera's view is drawn into the video's rectangle, so the start is still exact), and on the way back
  it shrinks into the picture again. The tool rail and the step box always sit under the top bar, however many rows
  it takes on a small window; ◀ Back to video stays at the right. Shown during playback it stays on the video.
- Tools: move (drag players, the ball, the ends and the bend of arrows, zones), pass, run (dashed), dribble (wavy),
  rectangle / circle / free area zones, a line through players, the distance between two players (metres), highlight
  (ring and column of light), text, add a player (Home / Away / referee), delete; seven colours; ⚑ formations
  (4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 3-4-3, 5-3-2) per team; undo / redo.
- Steps: ＋ Step makes the next step – whoever has an arrow goes to its end (the ball to the end of the pass). ▶ plays
  the board: the players run along their arrows (figures with a run cycle), the ball follows the pass with a hop, the
  arrows draw themselves, drawings of a step fade out as the next move starts ("keep on next steps" keeps one). Move
  and hold times per step, ½× – 1.5×, loop.
- Views: 3D (frames everyone the steps use), 2D (from above, with tokens and numbers), TV, behind either goal;
  right-drag turns, wheel zooms.
- ◀ Back to video (Esc) flies back into the picture and fades into the video. The board is saved with the project
  as an annotation at its moment (📋 in the annotation list, “Open board” when selected); with “stop the video here”
  the playing video stops there, plays the board and carries on (Skip ▶| to cut it short). 🎬 MP4 saves the board.

### ✨ The new broadcast look on the video
- A light layer: what is bright is painted again into a half-size layer, blurred twice and added over the picture
  (players stay in front of it). Rings: a soft pool, a dark bed so they read on bright grass, the coloured band with a
  bright core, turning arcs and a slow pulse (halo, two colours, thin, target, disc). Lines and bands: halo, colour,
  core, glow. Arrows taper and fade in from their tail, with a sharp notched head; a pass in the air is an arc of light
  with its shadow and a landing ring. Zones: glass (clear in the middle, the colour gathering at the edge; dots on
  request), a line of light round them, bright corner marks on rectangles, the zone's name in a tag above it.
  Walls and the offside wall are curtains of light (strong at the grass) with a light scan; the spotlight darkens the
  rest of the picture. Name tags: dark glass, the number in a colour block, the name in capitals, a leader with a dot.
  Labels and the lower third in the same style. The 3.6 looks (stripes, grid, flat) stay as choices.
- Tracking markers: a thin ring of light and a small number chip; hidden while the ✨ palette is open.

### 🧊 3D: a stadium at night
- Mowed pitch with fine blades, sharp painted lines, LED boards with the team names, stands with a crowd, floodlight
  towers, sky and fog; physically based light (studio light, key light with soft shadows), neutral tone mapping, glow
  on what is bright. The stand a camera stands in is left out.
- Players are figures in their kits (shirt, contrasting shorts, socks, boots, the number on the back; keepers and
  referees in their own colours) that run with the speed of the tracking data and turn to where they run (or to the
  ball). Broadcast name chips, a light ring and column on the selected player, a real ball, a score bug.
- Light quality (8 GB PCs): fewer details, no shadows, no glow.

### 🗺 2D pitch
- Mowed pitch with a soft light, tokens in the team colour with a white rim and the number, trails that fade out,
  the selected player glowing; the annotations' 2D versions without dark rims.

### 🎯 AI tracking of chosen players
- Track tab → 🎯 Track chosen players (AI), or “Only the players I choose” in 🤖 Auto-detect: click 2–8 players on
  the picture (the AI's boxes), choose how long (10 s – 5 min or to OUT), ▶ Track. The engine follows all of them in
  one pass (engine/worker.js followMany: frames read once, one detector look per player or per group standing close,
  camera movement taken out, every detection given to one player only). A lost player stops on his own, the others go
  on; progress per player in the bar; points are normal followed points (correct, re-follow, name them as usual).

### Other
- three.js bundle rebuilt with bloom, the studio light, rounded boxes and geometry merging (tools/three-entry.js).
- 3D quality Auto also picks Light when the PC draws 3D without a graphics chip (SwiftShader, llvmpipe, Microsoft
  Basic Render Driver).
- Tests: new local E2E t23 (board, chosen players, looks); the Windows smoke test opens a board, saves it as MP4 and
  comes back.

## 3.8.0 – the 3D view with the broadcast look, zones drawn in 3D, annotations by voice, the manuals back

Asked for: the new look in 3D (and triangles, polygons and free zones drawn there), the User Guide brought up to date,
adding zones, shapes, captions and the team shape by voice, and a check of the whole app.

### 🧊 3D in the broadcast look
- Everything that lies on the grass is now painted in 3D by the video's own painters: zones with stripes / grid and
  their sizes, rings, bands with the gaps in metres, arrows and their shadow lines, the offside shade, the team shape.
  The area the annotations cover becomes one top-down picture (up to 2048 px, 1280 px on quality Light) laid on the
  grass; painted metres are turned to face the 3D camera.
- What stands up is built in 3D: see-through zone walls with a white top edge and posts, the offside wall, the
  spotlight's light column, a pass in the air (arc and head), ghosts, and broadcast callouts (name box with a colour
  bar and a pointer) for tags, speed, back line and ring markers. Captions slide in over the 3D picture.
- Clicking in 3D: standing parts are hit with a ray, the grass picture with the same hit shapes as the video.

### △ ⬠ ✎ Zones drawn in 3D
- Triangle: three clicks on the grass. Polygon: click the corners, Enter or a click near the first corner finishes,
  Backspace takes one back, Esc starts again. Free: draw the outline. Rectangle, circle, diamond, hexagon: drag.
  The shape being drawn is shown on the grass with a line to the mouse.

### 🎤 Annotations by voice or typing
- “circle nine” (8 m; “circle nine twelve metres”), “triangle nine four seven”, “zone between nine four seven and
  eleven” / “polygon …”, “team shape home”, “arrow from nine to four”, “caption Build-up | Spain overload the left”
  (typed text keeps its capitals). Listened for only while the ✨ palette is open, so tagging stays as accurate.

### 📘 Manuals
- New User Guide (33 pages) and Documentation (29 pages) for 3.8, with pictures from the app; opened from the Help
  tab (📘 / 📗) and installed with the app. Their sources, the picture script, the reference-table script and the
  PDF builder are in the repository (`docs/src`, `tools/docs`) so they are not lost again. Tutorial video
  “What's new in 3.8”.

### 🔍 Whole-app check
- Every tab, window and export clicked through (no errors). Fixes: reports and exports are offered in the project's
  `reports` folder and playlist videos in its `clips` folder (the folders were made but never used); the palette's
  “track players first” hint was out of date since 3.5 (boxes on the players); the 3D grass picture is smaller on
  quality Light (8 GB PCs).
- Electron 44.11.5 → 44.13.3 (security fixes). adm-zip (only used by onnxruntime's install script; flagged by npm
  audit) is no longer packed into the app.
- The local end-to-end tests now live in `tests/e2e` (t15–t22, 133 checks, all pass).

## 3.7.0 – zone shapes (circle, triangle, polygon …) and a second pass over the graphics

Asked for: check the graphics again and improve them more; add circle, triangle and other shapes to show zones on
the pitch, as in LiveTag.

### ▭ ○ △ ◇ ⬡ ⬠ ✎ Zone shapes
- A row of shapes under the tools: **rectangle** (drag corner to corner), **circle** (press in the middle, drag out
  to the edge – a radius in metres), **triangle** (three clicks), **diamond** and **hexagon** (drag across their
  box), **polygon** (click the corners; Enter, a double-click or a click on the first corner finishes, Backspace
  takes one back, Esc starts again) and **free** (draw the outline; it is smoothed).
- Every shape lies on the grass in pitch metres and stays there when the camera moves; without a calibration it is
  drawn in the picture (a circle stays round on the screen).
- While drawing, the real shape is shown on the grass in perspective with its size (radius, width × depth) – before,
  a rectangle in screen space was shown. Points in the stands or far off the pitch are refused.
- Editing: drag inside to move; round handles on the corners of a rectangle / triangle / polygon and on the sides
  of a circle (it becomes an oval), diamond or hexagon. When zones overlap, a press inside the selected one keeps it.
- ⚙ for zones: shape (for box zones: rectangle ↔ circle ↔ diamond ↔ hexagon), area (stripes, grid, flat or edge
  only), edge (solid, dashed or none), a see-through **wall** standing on the edge, and **sizes in metres** – both
  sides of a rectangle, every side of a triangle / polygon, the radius of a circle (both radii of an oval), width
  and depth across a diamond / hexagon, the area of a free shape (“236 m²”).
- On the 2D pitch (striped / gridded like on the video) and in 3D (floor, edge, wall, posts on the corners; in 3D
  rectangles, circles, diamonds and hexagons can be dragged on the grass, with a preview of the shape).

### Graphics, second pass
- Zones build themselves: the edge runs round, the inside fades in, the text and sizes pop up.
- Zone edges are bands in metres with a dark rim, a soft shadow and round corners (no pinched corners).
- Letters painted on the grass (distances, sizes, numbers) are now bold Barlow: they read better where the grass is
  seen flat; standing text (zone names) is white with a thin dark rim instead of a thick white outline.
- Round selection handles; zones show their own shape icon and name (“Circle zone”) in lists and messages.
- Two broadcast colours in the palette: orange and blue (8 colours).
- 2D pitch: lines with a dark rim, rings on the players, bigger metres.

### Tests
- New end-to-end test of the zone shapes (28 checks): the palette, drawing each shape with the mouse (metres
  checked), Backspace / Enter / closing on the first corner, the free outline (area ≈ πr²), refusing tiny drags and
  the stands, handles (a triangle corner, the side of a circle), moving, ⚙ shape, walls / sizes / edges, 2D, 3D,
  without a calibration (round on the screen), undo. 3.5 / 3.6 tests pass unchanged (32 + 11 + 20).
- The Windows smoke test draws every shape with sizes and a wall.

## 3.6.0 – the broadcast look: every annotation redrawn after RT Software's Tactic

Asked for: the graphics looked poor – make them like Tactic (RT Software's YouTube channel: their showreels and
analysis videos, watched frame by frame in Chrome; notes on what their graphics look like:
tools/rt-tactic-look-notes.md).

### 📺 A new renderer for what lies on the grass (renderer/annrender.js)
- Everything on the grass is described in pitch metres and drawn straight into the picture through the calibration:
  every point is projected, so lines, rings, bands, areas and arrows are in exact perspective, sharp at any size, with
  widths in metres (a band 0.75 m wide is 0.75 m wide near and far). Long lines are filled as one band (no pieces).
  Gradients on the grass are in perspective too (the offside shade fades over the metres, not over the screen).
  Text on the grass uses the local perspective where it lies; where the camera looks so flatly across the grass that
  painted letters would be squashed, they stand up instead.
- No textures and no graphics card needed: a first version warped textures with WebGL and took 220–290 ms a frame at
  1080p on the test machine; this one takes 4–20 ms (a zone that turns the rest grey: about 55 ms).
- Players are cut out in front with a soft edge only where something is drawn under them; walls and columns that
  stand on the grass are keyed the same way; boxes and labels stay on top.
- Without a calibration the same look is drawn on a flat stand-in for the grass (as before: no metres).

### 🎨 Every kind redrawn (renderer/annpaint.js) – flat solid colours, a thin dark edge, a soft shadow, no neon
- **◎ Ring**: ◌ holo (four segments turning slowly round an inner band – the default), ◎ two colours, ○ thin,
  ◉ target, ● disc; second colour; shapes as before; over the head nothing (default), a name box, number or ▼.
- **〰 Line / ↔ Distance / 🛡 Back line**: rings at the players, bands from ring edge to ring edge (optionally raised
  with a darker 3D edge), **every gap painted on the grass in big letters** (“10.5m”), the area between them striped,
  gridded or flat.
- **▭ Zone**: striped, gridded or flat with a sharp edge, a big number painted (or standing) in it; new ⚙ **rest of
  the picture grey** – only the zone and what is in it keep their colour.
- **📏 Offside**: a see-through wall stands on the line with white edges; the space behind it is shaded on the
  grass, fading towards goal.
- **🏷 Tag / ⚡ Speed**: broadcast callouts – a dark (or light) box with a wedge pointer to the player, the name in
  orange (red on the light box), a second line in grey; speed with a bar.
- **🔦 Spotlight**: a pool of light and a see-through column standing over him. **🖍 Highlight**: a crisp outline in
  the colour with a soft glow round his own cut-out (no longer filled in by default). **➜ Run**: a wide ribbon on the
  grass with a big head; the part already run stays lighter. **↗ Arrow**: flat arrows with big heads, curved, wavy,
  dashed bars or double; a pass in the air is an arc with its shadow line on the grass. Ghost, vision cone and
  magnifier in the same style.
- New **⬚ Team shape**: click a player of a team – its outfield block shaded, framed, double arrows, length and width
  painted in metres.
- New **🅃 Caption**: a TV lower third (dark bar, white condensed capitals, a coloured second bar: “Title | line 2”)
  that slides in.
- Fonts: Michroma (numbers) and Barlow / Barlow Condensed (names, captions), SIL Open Font License 1.1, in
  renderer/fonts with the licence.
- Projects of 3.5 open as they were saved; their rings on/off settings are read as a ring style or no rings.

### Tests
- New end-to-end test of the look (20 checks): fonts load and are used; a ring is an ellipse in perspective; gaps
  painted; offside shade fades towards goal and the wall stands on the line; the zone's focus greys the rest and
  keeps the zone green; team shape, caption (with its dialog from the palette) and every other kind draw; 1080p frame
  times; no calibration; 3.5 options; saved video. The 3.5 tests (32 + 11 checks) pass unchanged.
- The Windows smoke test checks the fonts and times the new graphics on the build machine.

## 3.5.0 – drawing like LiveTag.Pro: players picked from AI boxes, tracked on the spot, in front of the graphics

Asked for: the features of LiveTag.Pro (its 57-minute beginner tutorial, watched in full: transcript and ~90
pictures, closest at 29–47 min – static, hybrid and dynamic drawing, tracking correction, 3D pitch object, tactical
board), in our own design – above all its tracking for drawings, highlighter, connectors, magnifier, player indicators.

### 👥 Nobody has to be tracked before he can be drawn on (renderer/pick.js, engine `detectFrame`)
- With an annotation tool chosen (or in tracking mode) and the video paused, the AI puts a thin box on **every person
  on the pitch in the picture on the screen** – the window sends that picture itself, so the boxes belong to exactly
  that frame. It looks in 4 overlapping tiles plus once at the whole picture (far players are found much better in a
  tile; the whole look only adds big players the tiles missed – it tended to put one box round two players). About
  0.3–0.45 s per picture on the 2-core test machine (1080p, small model); 25–26 people on the Spain v England frames.
- A solid box = that player is tracked; dashed = not yet. **Click a dashed box: he gets a track there (on his feet,
  team guessed from the shirt colour) and is followed (🎯) from this picture to the end of the annotation.** You stay
  on the picture you draw on; several players are followed one after the other; the progress shows under the palette.
  Test: a ring on an untracked player – track over the whole 4 s annotation, video still at the same picture; a line
  through three new players – all three followed.
- Tracking mode: a click on a box sets the chosen player exactly on the feet in it; with nobody chosen (or Alt) the
  player in the box gets a new track and is followed. The ball is still set where you click.
- **🎯 fix tracking** (selected annotation): its players' runs are drawn (dim = done, bright = to come, dashed =
  guessed, orange dots = check); click him where he really is and he is followed again from there.

### 🧍 Players in front of the graphics (keying)
- What lies on the grass (rings, bands, zones, arrows, cones, the spotlight's pool) is drawn on its own layer and cut
  away where a player stands – his pixels that are not grass, around every tracked player and every AI box.
  Test: a zone under a player keeps 60 % of its pixels on his body (keying off: 100 %). 🧍 in the palette turns it off
  (e.g. a team in green). For saved videos ffmpeg reads the pictures in order for this (about 33 ms a frame on the
  test machine at 720p; moving a video element to every frame took about 260 ms).

### New annotations (renderer/annfx.js) – on the video, the 2D pitch, in 3D, in saved videos
- **◎ Ring** – shape (circle, square, diamond, triangle, hexagon), size, second colour, glow, pulse; over the head a
  ▼ marker, the name, the number or nothing.
- **🖍 Highlight** – the player's own outline glows (cut out of the picture), a little coloured in.
- **🔍 Magnifier** – a round glass beside the player shows him close up while he moves (size, zoom, side, name).
- **⚡ Speed** – live km/h (or m/s, mph) with a bar, and his top speed in the annotation; needs the calibration;
  a reading above 37 km/h (no footballer runs that fast) means the tracking jumped – it is not shown.
- **👻 Ghost** – the player, then where he should be: a see-through copy of him there, an arrow from him.
- **👁 Vision** – the player, then where he looks (a spot or another player): a cone of vision on the grass.
- **↗ Arrow** – dragged on the pitch: solid, dashed, wavy (dribble) or double; straight or curved; on the grass or in
  the air (pass, long ball) with its shadow; thin to thick; optional length in metres.
- **🎥 Zoom** – the whole picture zooms in on a player (1.5–3×), follows him smoothly and zooms out again; with
  everything drawn on it. Not shown while a tool is chosen (your clicks must land on the real picture).
- **Lines between players** (Line, Distance, Back line) are a band on the grass with dark-centred rings at the
  players and the gaps in metres; ⚙ adds a light wall standing on the line.
- **⚙ style** for the selected annotation; the Spotlight's beam can be turned off.
- Voice / typed: “highlight four”, “ring seven”, “magnify nine”, “zoom in on nine”, “speed eleven” (spoken: with the
  palette open – the extra words are only listened for then, so tagging by voice is heard exactly as in 3.4); a player said by his exact track
  label (“h1”) is no longer mixed up with others whose label ends in the same number.

### Fixes
- The follow engine and the picture look share one warm model; looks asked for while following wait their turn.

## 3.4.0 – tracking that holds: new AI tracker, camera movement, 🎯 follow a player from one click

Reported: the AI misses players, tracks swap players, markers are not on the players, manual tracking is awkward.
Everything below was measured on the Spain v England clips (broadcast, 1080p), Fast model, every 2nd frame.

### AI tracking – new tracker (engine/track.js)
- Every player is followed with a small motion model (Kalman filter on the feet) in which the **camera pan and zoom
  are taken out first** – before, a pan looked like every player running sideways and the tracker guessed the camera
  from the players themselves.
- Detections are matched to players with the **best overall assignment** (Hungarian method) on distance, size and
  **kit – shirt and shorts colour** (before: shirt only, one at a time, greedy), in two rounds (sure detections first,
  weak ones only to continue a player).
- A hidden player is kept for **2 seconds** (was about 1) and found again only where he can really have run.
- After the pass, **pieces of one player that a longer hide cut apart are joined** – only clear cases: when two
  team-mates could be the continuation, nothing is joined.
- Foot points are smoothed (with the camera movement taken out, so a pan is not smoothed away).
- A fluorescent yellow / green shirt (referee, keeper) was taken for grass, so its colour was lost and tracks could
  jump onto the referee. Grass is now only clearly green.
- Result, old → new on the same detections: clip 0 (58 s) 81 → 64 tracks, tracks ending in the middle of the picture
  42 → 24, sudden jumps (more than half a body height between two looked-at frames, camera taken out) 94 → 4;
  clip 4 (49 s) 74 → 64, 35 → 25, 86 → 6. Sure detections without a track: 0.2 % in both (no players lost).

### Camera movement (engine/camera.js)
- Measured at 320 × 180 against the previous frame **near the movement expected** (a broadcast camera pans
  smoothly), with **zoom**, and checked against a reference frame so small errors do not add up. Before, the best
  match could jump by one mowing stripe now and then: biggest frame-to-frame jump clip 0 119 → 9 px, clip 4 55 → 9 px;
  pictures 1 s apart line up better (mean grey difference clip 0 9.7 → 8.0, clip 4 9.7 → 9.0).
- **Camera cuts** judged on the median of 48 blocks of the picture: an LED advertising board changing its advert is
  no longer a cut, a real cut is not missed (test clip with 2 cuts: old 1 found, new 2; no false cuts in the 5 clips).
- The pitch calibration is carried with **zoom** as well as pan (the camera rows now carry the zoom).

### 🎯 Manual tracking: one click follows the player (engine `follow`, renderer/follow.js)
- With **🎯 click = follow him** (Track tab, on by default) a click on a player is enough: the AI follows him from
  there and fills in his track while you watch, until he is **lost**, **two players of the same kit overlap** and it
  is not clear which is which, the **camera cuts**, he **leaves the picture** or your **next own keyframe** is reached.
  The video stops there – check it and click him again. Esc stops it.
- It looks in a window around the player at the video's own resolution with a small 640 × 384 model (new file
  yolo11n_640.onnx, about 3× faster than the full model); the camera movement and his kit tell him apart.
- Test: three players in a crowded attack (clip 0, 34–54 s): all three stayed on the right player; two for the full
  20 s, one stopped at 42.1 s when he disappeared behind an opponent. 20 s of video took about 32 s on the 2-core test
  machine (the full model ~3× longer).
- Your click is moved onto the player's **feet**. Your own keyframes are never changed. Clicking the right player on
  an AI track that went wrong re-follows him from there; the AI points are kept aside (✎ → restore AI).
- Followed points are light blue in the track timeline (orange: found again after a moment of doubt – check it).
  One Ctrl+Z removes the click and everything followed from it.

### Markers on the players
- **In-between positions follow the camera**: between two keyframes the player moves in a straight line on the
  pitch, not on the screen – both points are moved into the current camera position first (when the camera movement
  is known: 🤖 Auto-detect, 📺 shot scan or 🎯 follow). A player standing still now stays on his spot during a pan.
- **Overlays are drawn for the picture on the screen**: while the video plays, its clock runs a little ahead of the
  picture shown (here up to ~26 ms, 90th percentile – more than half a frame); during a pan the markers sat next to
  the players. Tracking markers and annotations now use the time of the shown picture (requestVideoFrameCallback).

### Look closer at far-away players (AI dialog, optional)
- The far half of the pitch is also shown to the AI at the video's own resolution, in two halves – for pictures where
  players are small. Picture of a camera twice as far away (simulated): +16 % people per frame (+28 % sure ones);
  TV pictures: +5 %. About 3.3× slower; needs a video bigger than 1280 × 720.

### Tests
- New end-to-end tests: 🎯 follow from a click (start, live points, Esc, feet, one undo), the new tracker in the app
  (analysis, import, zoom in the camera rows), in-between positions with the camera, calibration carried through a
  zoom, overlay time while playing.
- The Windows smoke test now also runs the AI and 🎯 follow on a real football clip (testdata, 720p).

## 3.3.0 – annotations in the playlist export, said / typed annotations, Electron 44

### New: ✨ annotations in the playlist export
- Playlist tab → Export video → **✨ Annotations**: the annotations are drawn into the highlight video, the separate
  clips and the one-folder-per-player export, under the captions and together with the freeze-frame drawings.
- How: the app first asks where to save, then draws the annotations of each clip frame by frame on a transparent
  layer (progress bar “Drawing the annotations”), then ffmpeg lays that layer over the cut clip. Only the part of a
  clip in which annotations are visible is drawn, so clips without annotations cost nothing extra. A freeze frame
  shows the annotations of its moment.
- The temporary layers are deleted after the export, when it is cancelled and when the app closes; the export only
  accepts layers the app made itself in this session.
- Not with “Fast (approx. cuts, no extras)”, like the other extras.

### New: say or type annotations
With the ✨ palette open (or, for words that are not one of your codes, also with it closed):
“spotlight nine”, “spotlight away ten”, “name tag seven”, “run arrow eleven”, “distance nine and four”,
“offside line away” / “offside line England” (team name), “back line home”, “next annotation”,
“previous annotation”, “delete annotation”, “spotlight this” (the selected track).
- Players are found by the squad number given to their track; a number in both teams prefers the one with a track
  at that moment.
- Said while the video plays, the annotation starts at the moment you began speaking (with the voice offset).
- The words are added to the voice grammar; ordinary tagging is unchanged.

### Fixes
- **Tracking with the annotation palette open**: clicks on the video were caught by the annotation layer, so no
  tracking point could be set. Now, in tracking mode with no annotation tool chosen, the clicks go to the tracking
  layer; choose a tool to annotate.
- **Palette outside the video**: after the window got smaller a moved palette could sit outside the video (and
  out of reach). It is now kept inside on every resize and when it opens; the 📋 list opens on the left of the
  palette when there is no room on its right.
- **Draw (freeze-frame drawing) and the annotation palette** were both usable at once and fought over the clicks –
  opening one now closes the other.
- **Annotations of changed tracks**: joining two tracks now keeps their annotations on the joined track; splitting
  a track moves the annotations from the split onwards to the new part; deleting a track, clearing the AI tracks or
  re-importing an AI result over them removes their (now invisible) annotations too, with a note – Ctrl+Z brings
  everything back.
- **Two videos saved at once** (a playlist export, the 🎬 annotated MP4 and a 3D replay MP4 share the frame
  pipeline): starting a second one while the first runs could break the first. It is now refused with a note.

### Updates
- **Electron 38 → 44.11.5** (Chromium and Node security updates; Electron 38 is out of support). Checked: voice
  (vosk WebAssembly, needs `unsafe-eval`), WebGL 3D, ffmpeg, the AI engine (onnxruntime 1.23.2 in a utility
  process), file dialogs, clipboard (the app only uses `navigator.clipboard`).
- Thorough check before the release: the whole end-to-end suite (14 tests) on Electron 38 and 44, static checks
  (no undefined names, no duplicate globals, IPC and preload wiring), drawing cost (12 long annotations ≈ 1.5 ms a
  1080p frame), 3D memory after many annotation changes (stable), 3D view idle when nothing moves (0 frames/s).

### Tests
- New end-to-end test `t14` (29 checks): typed annotation commands, tracking clicks with the palette open, palette
  after a resize, Draw ↔ palette, playlist export with and without annotations compared pixel by pixel, separate
  clips, cancelled save dialog, temp files removed.
- The Windows smoke test also exports one playlist clip with and without annotations and compares them.

## 3.2.0 – better-looking, interactive annotations; offside line and back line

### 3D annotations, rebuilt (new `renderer/annotate3d.js`)
Each annotation is now a set of 3D objects built once and only moved and animated every frame (3.1 rebuilt every
mesh on every frame):
- **Spotlight**: a soft cone of light with streaks, a pool of light on the grass, a turning dashed ring, ripples, a
  bobbing marker above the head – and the player figure itself lights up.
- **Distance**: an arc of light between the two players with flowing dashes, a glow and rings at both ends; the
  metres sit at the top of the arc.
- **Line / back line**: a low wall of light standing on the line, rings at the players and the gaps in metres.
- **Run**: an arrow of moving chevrons on the grass, the part already run dashed, a target ring where it ends.
- **Zone**: a lit floor with moving stripes, glowing edges, low light walls and corner posts.
- **Offside line**: a bright line across the pitch with a light curtain and a light running along it.
- Labels are drawn sharp and keep the same size on screen at any distance; player names in 3D are drawn at twice
  the resolution.

### Interactive
- The annotation tools are a compact **palette on the left of the video** (drag it by its title) instead of a bar
  over the bottom of the picture.
- With a tool chosen, the player under the mouse is highlighted with its name.
- **Click an annotation** (video or 3D) to select it: recolour it with a colour button, **⇤ start here / end here ⇥**,
  ±1 s, edit its text, delete it (🗑 or Delete); **drag a selected zone** to move it, its corners to resize it.
- **⏮ ⏭** step through the annotations like slides, for a team talk.
- In **3D**: point at a figure to see who it is, click it to select the player; with a tool chosen, click figures to
  make annotations and drag on the grass to draw a zone; click an annotation to select it; double-click the grass to
  centre the camera there; new camera **Annotations – frames them**.

### New: 📏 offside line and 🛡 back line
- **Offside line**: click any player of the defending team – the line follows their second-last player every frame
  (the goalkeeper counts; never past halfway; marked "no GK" when the goalkeeper is not tracked).
- **Back line**: click any player of a team – its 4 deepest outfield players are connected automatically, with the
  line's distance from its own goal.
- Both are drawn on the video (with a light curtain in perspective), in 2D, in 3D and in the MP4.

### Video annotations polished
Glows and soft shadows, moving chevrons on runs, ground rings in perspective at every player of a line, the distance
marked ↔, corner brackets and moving stripes on zones, a bobbing marker and light streaks on spotlights.

### Found in the full re-run
- With 3.1's bottom bar, players in the lower part of the picture could not be clicked (fixed by the palette).
- The AI results counted tracks that were never on a calibrated part of the pitch as "Not sure"; they now have their
  own row ("No pitch position").
- A click in 3D always switched to the free camera; now only a drag does.
- Checked: the voice engine needs the `unsafe-eval` script permission (its speech model is compiled in the window),
  so that warning in the developer console stays.

### Tests
- New end-to-end test (30 checks): palette, hover, offside line checked against an independent calculation, back
  line, selecting, recolouring, moving and resizing a zone with undo, start/end here, stepping, Delete key, and in 3D
  building all annotations, the lit player, hover, click-select, picking players and drawing a zone in 3D, selecting
  in 3D, the Annotations camera, double-click focus, removal.
- Windows smoke test: annotations in 3D.

## 3.1.0 – who is who on the pitch, animated annotations

After the feedback on the 3D tracking video (a linesman counted as a player, the referee drawn like a player,
players missing): the pitch comes first, and only the people inside it become players.

### Pitch first, then tracking
- The Track tab shows **Step 1 – the pitch** until the camera view is calibrated. The 🤖 start window and the result
  window say so too, with **📐 Calibrate the pitch now**; after calibrating, **↺ Re-import last run** sorts the same
  analysis again without running the AI again.

### Who is who (new `renderer/roles.js`)
Every AI track is placed on the calibrated pitch (with a margin that grows with the distance from the camera) and sorted:
- **Players** – a team kit, inside the pitch. Kits are compared by their hue, so shade and floodlights no longer turn a
  white shirt into "other" (players in shade were missing before), and a blue-grey or dark kit no longer becomes a red
  player just because red was the nearer of the two teams.
- **Goalkeepers** – a third kit that stays in or near one penalty area (one per goal) → a player of the team defending
  that goal, label GK.
- **Referee** – neither team kit, moving freely inside the pitch → drawn as a black **REF** marker (video, 2D, 3D),
  never as a player and never counted as one.
- **Assistant referees** – stay on one touchline (one per touchline, preferring the referee's kit) → left out.
- **Outside the pitch** – coaches, substitutes, ball boys, cameramen → left out.
- Option to keep the officials and staff as hidden tracks; Track tab ticks **referee** and **officials & others**.
- **🧭 Who is who** sorts AI tracks already in a project (older versions, or calibrated later); tracks you identified
  or typed by hand are left alone; Ctrl+Z undoes it. The track editor has the types *Referee*, *Assistant referee*
  and *Other person (not drawn)*.
- Checked on both Spain v England test clips: every person sorted correctly (players, goalkeeper, referee, both
  assistant referees, 2–4 people outside the pitch).

### AI engine
- Weak detections (from 12 % confidence) may continue an existing track: half-hidden players and players in odd poses
  are kept – about one more player found per frame with both models. New tracks still need a confident detection.

### ✨ Animated annotations (new `renderer/annotate.js`)
- ✨ under the video: **🔦 Spotlight**, **🏷 Tag**, **➜ Run**, **↔ Distance** (live metres), **〰 Line** through a unit
  (with gaps in metres, optional shaded area) and **▭ Zone** (stored in pitch metres). They follow the tracked players
  and, with a calibration, are drawn in perspective and stay on the grass while the camera pans.
- Fade in, draw themselves and fade out while playing; complete while paused; colour and duration (2–10 s or to clip
  OUT); list with jump / longer / shorter / delete; undo; saved with the project.
- Shown on the video, on the 2D pitch, in the 3D view (spotlight beams, distances, lines, zones – also in 3D replays and
  their MP4) and in screenshots.
- **🎬 MP4 with the annotations burnt in**: frames are drawn exactly from the tracking data on a transparent picture
  and ffmpeg lays them over the original video (with sound) – a 4-second clip takes about 6 s.

### Fixes found on the way
- Heat maps and samples no longer include "other" people (staff, unknown).
- The 2D and 3D "placed" counts are players only (the referee was counted).
- 🔗 Auto-link and the continuation suggestions never join people outside the pitch to players.
- The 3D library bundle now also has the curve, cone and blending parts the annotations need.

### Tests
- New end-to-end test (38 checks): pitch-first prompts, who is who on a real AI run, hidden officials, type changes
  with undo, six annotations made by clicking, video / 2D / 3D drawing, list, undo, saving, MP4 export with frame
  check, 🧭 Who is who on a 3.0 project. Windows smoke test: AI import, an annotation and an annotated MP4.
- Third tutorial video: *Who is who · animated annotations*.

## 3.0.0 – roadmap phase 1.0: production release

The last phase of the blueprint: stable for full matches, safe against crashes, tested on Windows in every build,
with a user guide and tutorial videos.

### Full 90-minute matches stay fast
Measured with a full match (90 min video, 2 060 tags, every player and the ball tracked by AI: 1.6 million positions,
calibrations every 30 s, 270 camera shots) on a slow 2-core PC:

| | 2.6 | 3.0 |
|---|---|---|
| Open the project | 25 s | 2.2 s |
| Make a tag | 8.5 s | 0.09 s |
| Undo | 10 s | 0.1 s |
| Memory per undo step | +80 MB | ~0 |
| Track tab / Stats / Positions tab | 7.8 / 3.1 / 19.9 s | 0.9 / 0.35 / 0.9 s |
| PDF report with positional pages | 18.7 s | 0.5 s |
| Memory after opening | 2.1 GB | 1.3–1.5 GB |

How: unchanged tracks are shared between undo steps, crash copies and saves instead of being copied again; heavy
results (possession, team shape, distances, timelines) are kept until the data changes; calibration look-ups are
cached; the tag list only builds the rows in view; hidden tabs are not redrawn; the track timeline is drawn once per
change; long matches are sampled more coarsely in the Positions tab (same averages).

### Crash recovery and error log
- Every change is copied to a safe place within a second (tracking data at least every 8 s). After a crash, a power
  cut or "End task", the next start says *TACTIQ ANALYST did not close properly* and offers **↻ Restore my work**.
  If the window itself crashes it reloads and offers the same. Opening a project whose automatic copy is newer than
  the file asks whether to use it.
- Big tracking data is no longer kept in the browser storage (it did not fit there) but in a file.
- A log file (14 days) records start, errors in the window, AI, video conversion and export problems, crashes.
  **Help → 🛠 Troubleshooting**: open the log folder, copy a diagnostic report (version, Windows, memory, graphics,
  last log lines), check for a new version.

### Update check
- Once a day the app asks GitHub for the latest release and shows a bar with **Download** when there is a newer one
  (Settings → General to turn it off).

### Tested on Windows in every build
- The Windows build now installs the new version silently and runs an end-to-end smoke test on the *installed* app
  before publishing it: start, new project, playing video, tagging by key / typing / phase, **voice tagging with the
  offline model** (spoken commands fed in as a microphone), saving, screenshot, highlight video, PDF report, AI
  engine, camera-shot scan, 3D view and 3D MP4, memory, update check, clean close, reopening, crash recovery, and
  opening MTS / AVI / WEBM. The installer is only published when every check passes.

### User guide and tutorials
- A 21-page step-by-step user guide (PDF) and two short tutorial videos (tagging a match; from AI tracking to a 3D
  replay).

### Fixes
- The 3D window no longer sticks out of a small video area.
- Opening a project no longer leaves a stray copy of it as a "quick session".

## 2.6.0 – roadmap phase 0.9: 3D tactical view

A 3D pitch with the tracked players and the ball, built from the 2D tracking data. Tested in the real desktop app:
32 new automated checks (synthetic match with exact positions, and real AI tracking on broadcast footage), plus the
full regression suite.

### New
- **🧊 3D view** under the video: follows the video frame by frame; every figure stands exactly on its 2D pitch
  position (checked to the centimetre); estimated positions are faded; nothing is shown where there is no
  calibration or in close-ups, with a clear message. Sizes S / M / L / full video area.
- **Cameras:** TV camera that follows the play, tactical (whole pitch), top-down, behind either goal, player view
  (through the eyes of the selected track, looking at the ball) and free camera (drag to turn, right-drag to move,
  wheel to zoom).
- **Overlays:** names, trails, team shape (outfield outline), team lines (defence / midfield / attack), and tags at
  their pitch location with an arc to the end point (passes, shots); recent tags also appear as captions.
- **🎬 3D replay:** a tag, the last N seconds or any range, from any camera, at ¼× to 2×, with play/pause, slider,
  loop and Esc back to the video. Also from the tag editor (**🧊 3D replay**).
- **MP4 export** of a 3D replay (1280 × 720 or 1920 × 1080, 25 / 30 fps, H.264), rendered frame by frame so the
  video is smooth even on a slow PC; captions with teams, match clock and tags; cancel at any time.
  Test: 4 s → exactly 121 frames / 4.03 s; ½× slow motion of 2 s → 4 s.
- **📷 3D picture** at 1920 × 1080.
- Quality setting (Auto / Light / High): Auto chooses Light on PCs with 8 GB or 2 cores. The 3D library (three.js,
  MIT licence) loads only when the 3D view is first opened. If the PC has no usable graphics driver for 3D, the app
  falls back to software rendering.
- The 2D window now always stays on top of the 3D window.

## 2.5.0 – roadmap phase 0.8: broadcast footage support

TV / broadcast footage cuts between the main camera, close-ups, replays and crowd shots. 2.5.0 handles this.
Tested in the real desktop app with a 21 s broadcast-style clip (wide – close-up – slow replay – wide – crowd):
39 automated checks, plus the full regression suite.

### New
- **📺 Scan camera shots** (Track tab): finds every camera cut and recognises each shot as wide, medium, close-up or
  other (crowd, bench, graphics). Test clip: all 4 cuts found within one frame, all shot types right; about 2.5×
  real time on 2 processor cores. The scan also measures the camera movement of the whole video, so calibrations
  follow the camera everywhere, not only where the AI ran.
- **Shot list** with a coloured strip (and a bar showing where the pitch is calibrated): change a shot's type, mark
  replays (a slow-motion replay from the main camera can't be told apart automatically), **⤒ join** a wrongly found
  cut, 🎯 calibrate a shot, **🎯 Calibrate next shot** jumps to the next wide shot that still needs a calibration.
- **Segment-based calibration:** a calibration never continues across a camera cut, and close-ups, replays and other
  shots never get one (positions there are not placed on the pitch instead of being placed wrongly).
- **AI on wide shots only:** 🤖 Auto-detect can skip close-ups, replays and other shots (runs the wide / medium
  shots one after another). The AI's own cut detection refines the shot boundaries to the exact frame.
- **Identity across cuts:** tracks always end at a cut and are never joined automatically across one. A track that
  starts after a cut is marked "after cut"; the editor lists who it may be from before the cut (nearest by pitch
  position) – one click joins, Ctrl+Z undoes.
- **Partial pitch view:** the 2D view darkens the part of the pitch that is not in the picture and shows the share in
  view. The Positions tab and PDF report state how much of the pitch was visible on average, warn when players were
  at the edge of the picture (team width / length then probably underestimated), and say how much of the video was
  usable camera footage. Close-ups and replays are left out of team shape, distance and heat maps.

## 2.4.0 – full end-to-end test with the Spain v England clips, bug fixes, calibration that follows the camera

Tested by driving the real desktop app (Electron, real ffmpeg, real AI engine, real offline voice model fed with
synthesised speech) through every feature with the uploaded clips: 97 automated checks.

### Fixed
- **Critical:** in the installed app the start-up script stopped with "Identifier 'api' has already been declared"
  (the browser test fallback re-declared the bridge from preload.js). Depending on the version the dashboard,
  code buttons and most features did not work. The bridge is now only created when it is missing.
- Start-up: the last project was silently loaded as a "quick session" without video; the app now always opens on
  the dashboard, projects keep their own crash-safety copy, and an unsaved quick session is offered as
  "Continue last session". The quick-session button says "Back to <project>" when a project is open.
- Undo after ending a phase (e.g. "build up" … "build up", then "undo") removed the whole phase; it now goes back
  to "running".
- Voice: a control word straight after a command ("left back cross … undo") is now carried out; a fragment the
  engine could not make out ("right [unk]") no longer changes the previous tag.
- Voice: a bare shirt number is understood ("nine shot on target", "twenty three pass"), as the documentation said,
  unless the word is needed elsewhere ("one" = "won").
- Ctrl+S now saves while the cursor is in the command bar or a field.
- Backups: the newest backup is preselected, so Restore works straight away.
- Season tab and Open dialogs accept .tactiq project files.
- Short gaps between AI points (the AI looks at every 2nd frame) were counted as "estimated": the ball panel showed
  30% found instead of 50%, markers flickered dashed/solid while playing, and heat maps weighted them down.
  Only gaps over 0.3 s count as estimated now.
- Remaining "VoiceTag" texts on screen renamed.
- Windows build now checks that the bundled ffmpeg reads and converts MTS (camcorder) and AVI files.

### Improved
- **Calibration that follows the camera.** The AI engine measures the camera pan for every analysed frame and
  detects camera cuts. A calibration is carried along with the pan (and backwards before the first one), and between
  two calibrations both are carried and blended. Spain v England test, 3 s and 13% of a frame width away from the
  calibration: error 9.2 m → 2.3 m with one calibration, 0.9 m with two (5 s apart); the share of usable
  (calibrated) time in the Positions tab went from 10–40% to 100%. Error estimate shown in the Track and Positions tabs;
  carrying stops at cuts and beyond 4 m estimated error.
- **Calibration assistant:** a new calibration starts with the landmarks already placed from the camera movement.

## 2.3.0 – roadmap phases 0.6 (hybrid tracking editor) and 0.7 (2D analytics)

### 0.6 – correct AI tracking without losing the AI result
- A corrected AI point keeps the original AI position (`orig`); deleted AI points are kept in `removed`;
  every change goes into a corrections log (📝 Corrections, click a row to jump). The raw AI runs stay in tracking_data/.
- ↺ AI position here, ↺ Restore AI track, "show AI originals" (magenta ring + line on the video).
- Track timeline: one row per track showing AI / unsure AI / by hand / corrected / estimated / missing; click to select and jump.
- Track continuation: when a track ends the likely continuations are listed (predicted position, time gap, kit colour,
  team); click to join. ⏭ Next track end; 🔗 Auto-link broken tracks joins clear, mutual cases (undoable).
- ⇆ Swap with… from here for ID switches; join / split moved into the selected-track box; ⏭ Next gap for any track.
- Quick identity: "Who is …?" box, or say / type "this is nine" (number words, names and positions work).
- Goalkeeper recognition: an "other" track that stays in a penalty area becomes the keeper of the team defending that goal
  (also an option when importing AI results; needs a calibration).

### 0.7 – 2D analytics (new Positions tab)
- Selection: team; all / 1st half / 2nd half / in or out of possession (estimate) / during tags of a phase code;
  whole video or clip IN–OUT; attacking direction auto (team nearer a goal defends it; keeper used if known) or set by hand.
- Team shape per moment (7+ outfield players): width, length, defensive line height, distance between the three lines
  (1-D k-means), convex-hull area, average distance to the centre; averages plus a chart over time.
- Average positions with the team outline and defensive line; confidence-weighted heat map (team or one player).
- Distance and speed per player from keyframes only: split at gaps and calibration changes, smoothed over 1 s,
  measured every 0.4 s, impossible jumps dropped. Distance, m/min, max speed, high-intensity metres (≥19.8 km/h),
  sprints (≥25.2 km/h for 1 s+), quality badge. Synthetic test with noise: distance within 1–2%, max speed within 3%.
- Ball path map and ball location by thirds.
- Data quality box on every view: time selected, share calibrated, players located, estimated and unsure-AI shares, warnings.
- Positional CSV export; positional pages in the PDF match report (report also possible with tracking but no tags).
- 2D view: show all / home / away / ball / selected, trail length 2–20 s.

## 2.2.0 – roadmap phase 0.5: AI ball tracking

- **Zoomed second look for the ball**: after the normal pass the AI zooms in (2.2×, using the full-resolution
  frame) where the ball should be – its predicted path, or where most players are – and looks again.
  On the Spain v England test clips the ball was found in 58% instead of 46%, and 41% instead of 25%, of the frames,
  with almost no false positives in a visual check of 60 samples. About 2× slower; can be switched off.
- **Spare balls and logos ignored**: the engine measures the camera pan, so an object that stays put on the pitch
  for 2 s with no player near it is recognised as a spare ball / logo, not the match ball.
- The ball path is judged against real players only (not stewards or camera operators).
- **Exact frame times**: the engine now reads every frame's real timestamp. Many videos have a slightly variable
  frame rate; before, AI positions could be up to a frame off in these clips and drift by seconds over a full match.
- **Ball timeline** in the Track tab: found / estimated (gaps up to 1 s) / missing, plus a possession strip; click to jump.
- **⏭ Next ball gap** and **🎯 Fix ball by clicking** (0.5× speed, every click while playing adds a point).
  Clicking while the video plays now always adds a point instead of jumping ahead.
- **Possession estimate** (Stats tab and Track tab) from ball + player tracking: owner = nearest player within 2 m
  (calibrated) or ~3% of the picture width; a change needs 0.4 s of control; time with an unknown owner is shown.
- **Ball position as tag location** (option): new tags get the ball's pitch position automatically.
- **Ball heatmap** in the Maps tab; the tracking heatmap no longer mixes in the ball.
- Fixed: re-running the AI on a new range deleted earlier AI ball points outside that range.

## 2.1.0 – roadmap phase 0.4: AI player detection & tracking

- **🤖 Auto-detect players** (Track tab): finds every person on the pitch with a YOLO11 detector, follows
  them frame to frame (ByteTrack-style tracker with camera-pan compensation) and splits them into the two
  teams by shirt colour. Referees, goalkeepers and staff go to “Other”.
- Runs fully offline in a background process (no internet, no Python). Uses the graphics card through
  DirectX 12 (DirectML) when possible, otherwise the processor.
- Two models: **Fast** (yolo11n – default on 8 GB PCs) and **Accurate** (yolo11s – default on 12 GB+).
  Analyse every frame, every 2nd, 3rd or 5th frame.
- Range: from the current moment for N seconds, the clip IN–OUT marks, or the whole video. Progress, time left, cancel.
- Results dialog: kit colour swatches → Home / Away / Other (guessed from the team colours in project details),
  ignore short tracks, drop people off the pitch (with a calibration), import the ball (experimental),
  replace an earlier AI run. The raw result is saved in the project’s `tracking_data/` folder.
- AI tracks are normal tracks: edit, assign squad players, correct points, 2D view, heat maps, exports.
  New correction tools: **⚠ Next unsure point**, **✂ Split selected here**, **⇄ Join selected with…**, remove all AI tracks.
- “tracks on video” option shows the tracks while the video plays (view only) without turning tracking mode on.
- Tracking CSV has a new `ai_confidence` column.
- Test clips (Spain v England) in `testdata/clips/`. On a 2-core cloud machine the Fast model ran at about
  4 frames/s on the processor alone; a normal Windows PC, and especially a graphics card, is faster.

## 2.0.0 – roadmap phases 0.1, 0.2 and 0.3 (VoiceTag becomes TACTIQ ANALYST)

Everything from VoiceTag 1.x is kept: voice tagging with your own commands, code window, phases,
live mode, match clock, squad & substitutions, pitch locations, maps, drawings, playlists and video
export, PDF report, season database, templates, Sportscode XML import, any video format.

### Phase 0.1 – foundation
- Dashboard (🏠): recent projects with search, new project, open project, quick session, system check
  (Windows version, RAM → Light mode on 8 GB, Standard mode on 12 GB+).
- Projects are folders: `project.tactiq` + `videos/ clips/ tracking_data/ calibration/ reports/ screenshots/ backups/`.
  Autosave every minute, backup every 10 minutes (last 20 kept), safe writes, restore a backup (File menu).
  Missing video → you are asked to locate it (relink). Double-click a `.tactiq` file to open it.
- Project details: teams, team colours, date, season, competition, venue, match type, length, periods,
  video source, analyst, notes, pitch size.
- Player: stop, frame-by-frame using the video’s real frame rate (`,` `.`), frame number, 0.25×–4× speed,
  volume / mute, full screen, screenshot (saved into the project), video information (resolution, fps, codecs, warnings).
- Team for new tags: Home / Away / Neutral.
- Undo **and redo** for everything (Ctrl+Z / Ctrl+Y), including tracking and calibration.
- New default codes matching the blueprint shortcuts (B, L, F, C, S, G, H, M, O, I, T, U, A, K …), grouped by category.
  Existing users keep their own buttons – load the new set via Settings → Templates → “Own team – match”.
- Voice on/off moved from **M** to **F9** (M is now Mid Block).

### Phase 0.2 – advanced video analysis
- Full event editor (✎): code, team, player, outcome, times, period, location, labels, notes; duplicate; delete.
- Clip In / Out (`[` `]`) and ✂ Clip: named clips with team, player, linked event and description.
  Playlist → “Saved clips”: watch and export them (one video, separate files, per player).
- Timeline shows period starts/ends, clip In/Out and saved clips.

### Phase 0.3 – manual 2D tracking (no AI needed)
- Track tab: tracks for squad players, unknown home/away players, ball, referees. Re-assign identity, team, colour.
- Click a player’s feet to set a keyframe; the video jumps forward by your step (1 f, 5 f, 10 f, 0.5 s, 1 s, 2 s).
  Drag to move, right-click / Delete to remove, Tab to switch track, Enter / Backspace to step.
- Visibility marks: occluded, out of frame, unknown. Interpolation only between two visible keyframes within the
  max gap (default 3 s), drawn dashed and exported as “interpolated”; can be turned off globally or per track.
- Pitch calibration (homography) from 4+ landmarks with quality check (error in metres), projected pitch lines
  as a check, segment-based: each calibration is valid until the next; optional smooth blend for slow pans;
  ⛔ marks for close-ups / replays / cuts.
- 🗺 2D pitch view with team colours, numbers and trails, synced with the video.
- Maps: tracking heatmap and average positions (estimates from video, not GPS).
- Export tracking CSV (keyframes or 5 / 10 / 25 rows per second) and JSON, with image and pitch coordinates,
  source (manual / interpolated) and visibility.

### Known limitations
- No AI detection yet (phase 0.4+). Tracking is manual.
- Windows 10 / 11 (64-bit) only.
- One video per project for now (multi-angle sync is planned later).
- The installer is not code-signed, so Windows SmartScreen shows a warning on first install.

### Next
- 0.4 AI player detection & tracking (CPU and GPU; Light mode for 8 GB), 0.5 ball detection,
  0.6 hybrid correction editor (split / merge tracks, correction history).
