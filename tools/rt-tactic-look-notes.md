# RT Software / Tactic Pro – what their graphics look like (watched in the user's Chrome, 21 Dec 2026)

Videos: Tactic Pro – Showreel (31IbnJcoIJA, 1:05), Next Gen Analysis – Soccer 2022 (veLhoKCpzsc, 1:30). Frames every 2.5–5 s, zooms.

## General look ("broadcast flat", not neon)
- Opaque, saturated FLAT colours, crisp anti-aliased edges, thin dark outline, soft drop shadow. No glow, no neon,
  no flowing dashes. Everything lies on the grass in exact perspective with METRIC widths.
- Players are ALWAYS in front of ground graphics (their UI has a "Chroma Keyer" toggle → keyed on grass colour).
- Text painted ON the grass in perspective (white, big, geometric font): "29.2m", "10.9m", big zone numbers "1", "2".

## Player ring ("Player Circle 3D", params: Primary colour, Secondary colour, Radius 1.0, Opacity, Shape "Holo",
   Rotation velocity, Shadow opacity 0.5)
- Thick band (~0.3 m) in the primary colour + thin secondary ring; dark outer rim; e.g.
  * Sweden: white thick ring broken into 4 segments + red ring inside + red inner disc edge ("holo", segmented)
  * Yellow/blue: thick blue outer band, yellow inner band, one notch
  * Orange/black: black thin outer outline, orange band, grass visible inside
  * Black/white: thin white ring with black rim (England)
  * Bullseye targets (2D/virtual pitch): concentric red/white rings
- Player stands on the ring (keyed). Rings rotate slowly (rotation velocity). Radius ~1 m.

## Lines between players ("Line 3D" / "Line 2 Click": Line width 0.5, Line start/end "Cap", Start radius…)
- Flat ribbon on the grass, solid opaque colour (white, red, yellow, blue), ~0.3–0.5 m wide, thin darker edge.
  Ends stop at the ring edge ("start radius"). "3D" variant: a little slab with a darker side face (yellow, 60 s).
- Back-line chains: red ribbons through the rings; white ribbons for the other team.

## Areas
- Polygon between players: diagonal stripes (red stripes on clear, yellow stripes) + thin solid outline (white/blue/
  black); or a crosshatch grid (red grid) with the length of EVERY edge painted on the grass ("12.6m", "8.0m");
  or translucent flat fill (light green/white triangles, orange triangle).
- Zone rectangles: green with red outline + a huge number painted on the grass; the rest of the picture turned
  GREY (desaturated) – the zone and what is in it keep colour.
- Team block: yellow rectangle outline, block hatched, double-headed yellow arrows (flat, dark outline) with the
  width "29.2m" painted on the grass.

## Arrows
- Flat thick arrows on the grass (white, yellow), big triangular head (~2.5× shaft), dark outline, soft shadow.
- Pass in the air: white (or red) arc above the grass with its dark shadow on the grass underneath; big head.
- Movement trails: thick flat blue/orange ribbon on the grass behind the player (where he ran), smooth curve.

## Offside / walls / columns
- Offside: tall translucent green wall standing on the line with bright white edges (top + ends); the area behind
  the line shaded with an orange→red gradient on the grass.
- Translucent cyan columns (cylinders) standing over players ("highlight 3D").

## Labels
- Name callout: light (white→grey gradient) box, bold dark-red text in two lines (BALE / REAL MADRID), thin leader
  wedge down to the player. Tennis: blue boxes with a white number and a wedge pointer.
- Lower-third captions: dark grey bar with white bold condensed caps + red accent box below.

## Tactic UI (for reference)
- Toolbar: Motion Paths, Tracked, Chroma Keyer; tool grid (arrows, curves, rings, text, magnifier, strap, title…);
  every player gets a red AI box; multi-select tools on the fly; per-tool parameter panel.

## More (Tactic Sports showreel 2022 BHX9NFj8e3A, TVTEL demo pl9qGo2U6bY, Next Gen Analysis RyfgF7nuLDM, Tactic 5.4.0)
- Player circles are TEXTURES (params: Texture 1 playerCircle_11.png, Texture 2 playerCircle_09.png, scales,
  Rotation velocity 50, Shadow opacity) – two textured discs, one rotating. Looks: blue thick outer + yellow inner
  (Colombia), white thick + red inner band (Peru), white segmented 4-arc ring + red ring + soft inner disc (Sweden).
  A light "flare" streak sometimes sits on the ring.
- Lines: yellow flat ribbon ~0.6 m wide joining the ring edges; distance painted on grass in big orange
  geometric letters "18.4m" with a dark drop shadow, right under the ring.
- Callout "Goal Scorer": dark charcoal rounded box (radius ~6 px), bold yellow/orange text, thin wedge leader to the
  player (tapered triangle). Two-line: "Rashford" (orange bold) + "Attacker" (grey) – DIN-like font.
- Run / pass lines: thin flat orange ribbon on the grass with a black ground shadow; pass in the air = thicker red
  arc rising off the grass (perspective tube), its shadow a thin black line on the grass.
- Dashed white flat bars on the grass (thick dashes, slightly 3D – light top, darker edge) for a run.
- Distance painted in 3D letters standing up from the floor ("4.4yd", black with white bevel, standing marker post).
- Motion paths: blue thin lines behind every player (trails) + a dot at the feet; red AI boxes on every player.
- Pass-option triangle: flat translucent yellow wedge from passer to two receivers.
- Big flat arrows painted on the pitch (rugby): white, chunky, 3D bevel.
- Lower thirds: dark grey bar, white condensed caps, red sub-bar ("FASTEST WORKFLOWS IN THE MARKET").
