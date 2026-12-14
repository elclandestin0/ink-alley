# Ink Alley

A third-person comic-book street brawler for the browser, drawn in code on Canvas 2D. The camera follows behind
Roxy up one street and through two waves of thugs. She has a punch and a kick. It is deliberately small: a base to
build on.

Plain JavaScript ES modules, Node 22 or later. No packages, no images, no fonts, no sound, no network.

```
npm test          # node --test, no install step
npm run serve     # http://127.0.0.1:5200/
```

| Key | Action |
| --- | --- |
| Arrows / WASD | Move. Up is away from the camera |
| J | Punch: fast, staggers |
| K | Kick: slower, longer, knocks down |
| P | Pause |
| Enter | Start, or start again |

`?start=1` skips the title, `?z=NUM` places Roxy that far up the street and `?paused=1` starts paused. In the console
`inkAlley.fight` is the live fight, and `inkAlley.drive = (fight) => input` replaces the keyboard.

## How it works

```
src/core/moves.js   move data: startup, active and recovery ticks, reach, damage
src/core/fight.js   the rules: step(fight, input) advances one tick (1/60 s). Pure.
src/art/camera.js   perspective camera: project a point, trace a clipped polygon
src/art/figure.js   the figure rig: poses as joint angles, solved to 3D joints, inked from any side
src/art/ink.js      outlines, halftone, lettering, captions, bursts
src/scene.js        the follow camera, the street, and a pose and costume for each fighter
src/main.js         canvas, keyboard, fixed-step loop
```

- **Same inputs, same fight.** There is no randomness and no clock in `src/core`.
- **A move is data.** It can only hit during its active ticks, and the scene draws it fully extended on
  exactly those ticks. A test checks that each move reaches about as far as it is drawn.
- **Attacks aim themselves.** Punching or kicking turns Roxy to the nearest thug within 130 units. Thugs come
  from ahead, one on each side, so nobody swings from off camera.
- **`src/art` knows nothing about fighting.** It draws a pose in a costume onto any 2D context from any camera
  angle, so it can be used without the rest. A test checks its imports.

## Not here yet

A camera you can turn, lock-on, combos, blocking, jumping, hit-stop, weapons, more than one kind of thug, a
boss, more streets, sound, gamepads.

## License

MIT. See [LICENSE.txt](LICENSE.txt).
