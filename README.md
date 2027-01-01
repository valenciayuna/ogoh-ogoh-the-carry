# OGOH-OGOH: The Carry

A casual party-physics parade game for the Tripo Tripothon. Your carrier
team shoulders a giant stylised ogoh-ogoh effigy on a bamboo platform and
walks it down a narrow Balinese street at dusk. Shift the team's weight to
steer and to catch the effigy's pendulum sway, duck under overhead cables,
centre the candi bentar split gates, slip past leaning penjor and crowd
clusters, and spin the whole platform at every intersection. Keep the crowd
cheering to the final crossroads, finish with a triple spin, and earn your
rank. A full run takes about 3 minutes.

A joyful, respectful nod to Bali's ogoh-ogoh parade tradition — festive
stylisation only, the effigy is celebrated, never harmed.

## Run it

No build step, no network needed at runtime (Three.js is vendored locally).

```sh
cd tripothon-ogoh-ogoh
python3 -m http.server 8931
# open http://localhost:8931/
```

Any static file server works. Opening `index.html` via `file://` also works
in most browsers; the level layout and prop manifest then fall back to the
embedded defaults (see below).

## Controls

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Shift weight / steer | `A` `D` or `◀` `▶` | Drag left/right anywhere, or hold ◀ ▶ |
| Lower platform (duck) | Hold `S` or `▼` | Hold DUCK |
| Chant beat (HEAVE!) | Tap `Space` on the gold | Tap SPIN on the gold |
| Spin at intersections | Hold `Space` | Hold SPIN |
| Pause | `P` or `Esc` | ❚❚ button |
| Mute | `M` | ♪ button |
| Restart | `R` | buttons on pause/end screens |

**The core skill:** the effigy sways like a pendulum. Drag *toward* the
lean to get the carriers back under the load and calm it. Steering itself,
bumps, crowd surges and wind gusts all excite the sway; past ~23° the team
stumbles and cheer drops. Cheer also decays slowly, so clean gates, ducks
and well-timed spins keep the crowd loud. At each intersection a timing
ring sweeps — hold SPIN so the 360° turn completes with the needle in the
gold window for a cheer bonus and calmer sway. Mistime it and the sway
gets worse. The finale is a triple spin at the final crossroads.

Between obstacles the leader calls a **chant beat** — tap SPIN as the
needle crosses the gold for a team heave, cheer and a surge forward.
Scooters cross the street (stay on the side they came from, behind them),
and marigold **photo arches** reward passing centred and steady with a
snapshot bonus. Score is live in the HUD and your best parade is saved
on the device to chase next run. The parade also quickens as it goes.

Works in phone portrait and landscape (camera and HUD adapt) with real
multi-touch: drag with one thumb while holding DUCK or SPIN with the other.

## Architecture

```
index.html            HUD, overlays, import map (three -> vendor/)
css/style.css         dusk-parade UI (solid colours, safe-area aware)
js/main.js            scene, world building, game state machine, input, HUD
js/physics.js         pure sway/lane pendulum physics (Node-testable)
js/props.js           primitive prop builders (merged geometry) + GLB slots
js/layout.js          level schema + embedded default + JSON loader
js/audio.js           synthesized gamelan-flavoured audio (no audio files)
level-layout.json     the route: gates, cables, penjor, crowd, chants, scooters, photos, spins, finale
props-manifest.json   Tripo GLB slot registry (all null = primitives)
vendor/               Three.js r160 module + GLTFLoader (local, offline)
tools/qa.mjs          Playwright QA: keyboard + multi-touch, 3 viewports
tools/autopilot.mjs   full-run PD-bot playability proof through real input
tools/sim-test.mjs    headless physics tuning check
qa/                   screenshots from the QA runs
```

Key points:

- **Fixed-timestep simulation** (60 Hz accumulator): game time tracks real
  time even when rendering is slow, so timing stays fair on low-end phones.
- **Distance culling + merged geometry**: street dressing is culled beyond
  the fog; static prop parts are merged into a few meshes each. Typical
  frame: ~210 draw calls, ~80k triangles, 4 pooled torch point lights,
  one shadow-casting light with a tight frustum.
- **Instanced crowd** (~600 spectators) with per-instance colour and
  bobbing near the player; instanced string-light bulbs and petals.
- **Procedural everything**: canvas textures (poleng cloth, brick, stone,
  thatch), dusk sky shader, synthesized audio (metallophone, kendang,
  gong, crowd swells) starting on first user gesture.
- **Level layout is data**: `level-layout.json` lists events by distance
  (`gate`, `cable`, `penjor`, `crowd`, `bump`, `wind`, `spin`, `finale`).
  If the file is missing or unreachable, an identical embedded default in
  `js/layout.js` is used, so the game also runs from `file://`.

## Tripo props

Six GLB slots (`effigy`, `penjor`, `gateOrnament`, `gamelanDrum`, `torch`,
`carrier`) swap primitive builds for Tripo-generated models via
`props-manifest.json`. Briefs, sizes and conventions: see
[TRIPO_PROPS.md](TRIPO_PROPS.md).

## QA

```sh
node tools/sim-test.mjs     # physics: controllable, punishing if ignored
node tools/qa.mjs           # needs a server on :8931 (QA_URL to override)
node tools/autopilot.mjs    # bot plays the whole route via keyboard input
```

QA drives real keyboard input and emulated multi-touch (drag + button
holds simultaneously) at desktop, portrait 390×844 and landscape 844×390,
asserting state transitions (steer, duck, spin, stumble, pause, win, lose,
restart) and zero console errors, with screenshots in `qa/`.

Debug hooks (harmless in normal play): `window.__OGOH__.state`,
`.start()`, `.teleport(m)`, `.setCheer(v)`, `.setSway(theta, omega)`,
`.setX(x)`; URL params `?autostart=1`, `?fast=N` (forward-speed multiplier
for testing).

## Honest limitations

- All props are primitive placeholders until Tripo GLBs are registered;
  swapped GLBs lose the primitive-only animations (effigy arm wave,
  carrier leg steps, torch flame flicker).
- QA rendering here is software (SwiftShader, ~2 fps at desktop size);
  simulation timing is verified real-time via the fixed timestep, but
  smoothness on a physical phone is not yet proven. Draw calls/triangles
  are budgeted for mid-range phones.
- Crowd figures are simple instanced bodies/heads; no individual faces.
- Audio is synthesized and starts after the first tap/click (autoplay
  rules); there is no recorded gamelan.
- One fixed route (data-driven, but a single layout ships).
