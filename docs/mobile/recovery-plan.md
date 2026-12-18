# Recovery plan: the screens that were never built

18 December 2026. Checked on the owner's phone (build 310) and confirmed by the design session.
Designs: branch `docs/mobile-design-research`, `docs/mobile/design/showcase/src/`.

## What is missing

| Screen | App now | Web now | Mockup |
|---|---|---|---|
| Splash and onboarding | none | none | `journey.js`, `onboard.js` |
| Empty chat cat | old still pixel cat | old cat | `empty.js` (cat: see below) |
| Autopilot and Money | plain list | old view | `autopilot.js` |
| Integrations | plain list | old view | `integrations.js`, `places.js` |
| Chat cards | plain | weather and booking only | `cards.js` |

Also seen: the Settings gear overlaps the tabs on Autopilot and Integrations.
Present: new input bar, bottom bar, top pill, Settings, drawer.

**Cat:** the owner wants the newer pixel Annie (`drawable-nodpi/annie_roam.png`) on the empty chat,
not the 3D cat in the mockup. Today she only appears once a chat has messages (`Screens.kt:173`).

## Order

1. Newer pixel Annie on the empty chat (app, web) and the sign-in screen; fix the gear overlap.
2. Splash and onboarding, app and web.
3. Autopilot and Money.
4. Integrations.
5. Chat cards, after the weekly limit resets (Monday 21 December, 19:00 UTC).

## Keeping the cost down (30% of the week left)

- A fresh session on Sonnet, started from this file. No subagent fleets or workflows.
- One screen per PR. Port the mockup's code; no redesign.
- Android onboarding plays clips rendered from the mockup (`shot.mjs`), as the design notes say.
  Their size and playback on a phone are not measured yet, so try one clip first.
- Check the screen against the mockup on the phone before calling it done.
- Check usage after each step. At 90% used, release what is finished and stop.
- Merges, deploys and releases need the owner's yes.
