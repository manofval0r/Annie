# Roaming Annie: what the app needs

For the Android build. The behaviour is `design/showcase/src/roam.js` (the rules) and `docs/mobile/annie-cat.js` (the movement); the sprites are `design/showcase/roam/annie-roam.png` with `annie-roam.json` (16 animations, 168 x 124 per frame, right-facing; mirror for left). Regenerate them any time with the mockup: `node shot.mjs <out> <list>` using the script in `roam1.py` history, or ask the design session.

## What she does (one idea: she likes the highest place)

1. **Goal.** The highest standable thing on this screen. Standable = the top edge of a card, a badge, a button, a pill, the input bar, the bottom bar. Ignore anything under the top pill and the segmented control (the *ceiling*). Re-pick the goal only after the page has stopped scrolling for about a second, so she does not chase a moving page.
2. **Getting up.** She starts at the bottom (on the bottom bar or the input bar). She plans a route over the ledges, walks to the take-off spot, turns, crouches, jumps, lands, and waits before the next hop. Never one huge jump. A route is cheaper if it is shorter or lands on a small ledge; each ledge has a small random taste, redone every climb, so the route differs each time.
3. **Pauses.** After landing: 450 to 950 ms (3 times in 10: 1300 to 2100 ms). On a "Needs your OK" badge: 1900 to 2400 ms. Crouch before a jump: 420 ms (200 ms if she is going to think).
4. **At the top she stays.** Every **13 seconds** she changes what she is doing, not where she is. The list for the first six changes: lie down (loaf) twice, nothing twice, groom (4.9 s), yawn. After six: sleep (twice as likely), loaf, nothing. A nap lasts until the next change that is a multiple of 4. A stretch is rare: at most once in six changes, and half the time it is skipped.
5. **Thinking is hers.** When Annie is working she starts the `think` pose wherever she is, for at least 0.65 s, then walks and jumps to the input bar, thinks there, then `type`s. When the answer arrives she is happy (`pleased`, 1.5 s), then climbs again (pause 2.4 s first).
6. **Picked up.** Holding her (330 ms, or dragging more than 9 px) lifts her by the scruff (`dangle`, swinging with the finger). Let go: she falls, lands, shakes, waits 2.6 s, then climbs again from wherever she is, by another route.
7. **Tap** she purrs (`pleased`, 2.4 s). **Quiet:** if "Let her move" is off (`Prefs.animate`), or "Remove animations" is on, show `sit` at the top and nothing else. If `Prefs.showCat` is off, draw nothing.
8. She walks at one calm pace: **27 px per second per unit of Pc** (`Pc` is the pixel size). Her feet follow distance, so use `walk` frame = (distance walked / 0.90 of her units) mod 1.

## Jumping (so the app can fly her exactly as the mockup does)

Her unit `u` = 18.6 art pixels (about 37 sprite pixels, times your scale). For a jump of horizontal distance `D` and rise `H` (both in `u`, `H` positive when going up):

```
G  = 20                      // gravity, u per second squared
h  = max(0.30 + 0.13 D, H + 0.28)      // how high above the take-off
x0 = min(0.46, 0.35 D)  y0 = 0.10       // where she leaves the ground, relative to the start
x1 = D - min(0.20, 0.15 D)  y1 = H + 0.05   // where she meets the landing surface
vy = sqrt(2 G h)
T  = (vy + sqrt(vy*vy - 2 G (y1 - y0))) / G   // time in the air
vx = (x1 - x0) / T
tc = 0.16 (crouch)   t0 = tc + clamp(2 x0 / vx, 0.10, 0.18)   t1 = t0 + T   end = t1 + 0.46
```

Position while flying (`w = t - t0`): `x = x0 + vx w`, `y = y0 + vy w - G w² / 2`. Before `t0` she crouches and pushes off; after `t1` she settles over 0.46 s onto the landing spot. Play `jump_flat` (or `jump_up` when `H` is above about 1.5) from frame 0 to its last over `0..end`, with the body's height taken from the arc, not from the sprite. If the page scrolls during the jump, aim at where the landing spot is now.

## Not needed

`run`, `zoom` (three quick taps), and the pounce on a tap in empty space are in the mockup but not wanted in the app yet.
