# AURORA RUNNER — 12 Rings, 5 Valleys, 4 Aircraft, 1 Runway

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Nebulanime/flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Nebulanime/flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete dawn mail-runner flight game in the browser: take off from a
grass strip, thread **12 glowing survey rings** and grab **8 star beacons**
over terraced valleys, a glass river, pine forest and a lantern-lit coastal
town — then grease the landing at the lantern airfield. Chase view or a
fully lit cockpit, your choice, mid-flight.

## How to play

- **Shift / Ctrl** (or W/S, mouse wheel) — throttle. Hold Shift, pull **↑**
  past 60 kt to rotate.
- **Arrow keys / mouse drag** — pitch and roll. **A/D** rudder.
- **F** flaps · **G** gear · **Space** boost (limited) · **C** chase/cockpit
  camera · **P** pause · **M** mute · **H** pilot notes.
- Follow the gold ring: the HUD bearing arrow, distance readout and minimap
  always point to it. Centre hits pay +250; clean streaks build a combo
  multiplier up to ×5.
- After ring 12, line up the lantern runway: gear down, flaps, ~70 kt, sink
  gentler than −170 fpm on the white aiming bars for a **greaser (+1,200)**.
  Touchdowns are graded greaser / smooth / firm / hard / belly / crash by
  vertical speed, alignment and gear state.

## What's inside (quantified)

- **5 valleys / courses** — Terrace Dawn, Riverbend, Pine Cathedral,
  Lantern Coast, Aurora Night — each with its own palette, terrain profile,
  ring layout, wind and day phase; later valleys unlock by logbook level.
- **4 aircraft** — Kestrel trainer, Heron mail plane, Falcon racer, Owl
  night flyer — distinct speed / agility / fuel / hull stats, procedurally
  drawn with own colours, roundels, prop blur, banking and contrails.
- **12 sequential rings + 8 star beacons** per flight, with miss detection,
  combo scoring and a course minimap showing every ring, star and runway.
- **Lit instruments everywhere** — altitude, airspeed, heading + compass
  tape, vertical speed, throttle, fuel, hull, boost, artificial horizon,
  wind readout; cockpit view adds a full panel: attitude indicator,
  altimeter, airspeed dial with stall arc, compass card, VS gauge,
  throttle quadrant and annunciator lamps.
- **Weather & hazards** — crosswind gusts with a live windsock, cloud
  layers that white you out, bird flocks that cost hull and speed, stall
  warning with buffet and horn at low speed.
- **Depth** — logbook (flights, best score per course, medals, total
  rings), 5 quests (clean sweep, greaser, pristine hull, star courier,
  aurora post), S/A/B/C/D flight grades with full score breakdown.
- **Feel** — WebAudio-synthesised engine (pitch follows throttle), wind
  noise, ring chime arpeggios, touchdown thump and fanfare; particles,
  contrails, screen shake, boost speed lines. Zero audio/image assets,
  zero network requests — everything is drawn and synthesised in code.

## Screenshot modes

Deterministic demo states for captures: `?shot=cover` (banking through
ring 7 over the terraces), `?shot=cockpit` (lit panel over Lantern Coast),
`?shot=night` (aurora final approach), `?shot=hangar` (fleet + courses +
logbook). Animations run; normal play from the menu works end to end.

## Source layout

| File | Job |
| --- | --- |
| `main.ts` | Build entry: copies `game/` + `screenshots/`, writes `dossier.json` |
| `game/index.html` | Shell + HUD DOM |
| `game/style.css` | Layout, HUD panels, overlays |
| `game/js/rng.js` | Seeded RNG + math helpers |
| `game/js/courses.js` | 5 valleys, palettes, ring/star layouts |
| `game/js/aircraft.js` | 4 aircraft, chase drawing, cockpit panel |
| `game/js/terrain.js` | Pseudo-3D valley, river, town, runways, rings |
| `game/js/audio.js` | WebAudio engine + SFX synth |
| `game/js/flight.js` | Flight model, stall, wind, landing grading |
| `game/js/panels.js` | Hangar menu, logbook, quests, score screen |
| `game/js/input.js` | Keyboard + mouse/touch controls |
| `game/js/main.js` | Loop, state, HUD, particles, shot modes |

Open `game/index.html` in any modern browser — no build step, no server.
