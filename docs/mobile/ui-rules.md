# Annie UI rules

The owner approved these on 17 December 2026. Follow them for every new screen, on Android and on the web. The working reference is the [showcase mockup](../../artifacts/mockups/showcase/README.md).

## Decisions

| Decision | Status |
|---|---|
| Chat cards as drawn in the showcase | **Locked.** Change only when the owner asks |
| Corner and padding rules below | Locked |
| The cat badge is the one way to show a state | Locked |
| Integrations as drawn in the showcase | Approved 17 December 2026. Grows as services are added |
| Autopilot cards | Approved. The filter pills were added after review and wait for a look |
| No title bar at the top of any screen | Locked. A floating pill at the top right holds Settings, plus the menu on the chat |
| Splash (under 2 seconds) and the sunset onboarding flow, with its arc | Flow and arc approved |
| Night onboarding (7 PM to 5 AM), real fur, planned jumps, fluffy friend, calmer colours | Approved 17 December 2026 |
| Settings screen | **Locked.** The owner: "no need to change anything" |
| 2D Annie climbs to the top and stays, attachments, empty chat, new Autopilot icon | Approved 17 December 2026 |
| Drawer that pushes the chat down, the dial, ticket and web cards, dropdown, app icon | Drawn to the owner's notes. To be built |
| "Spending" is called **Money** | Waiting for the owner's review |
| Order of work after that | Build it all in the Android app, release a new APK on GitHub, then mockups for the web and the web build |

## Corners

- **Inner corner = outer corner − gap.** Card 18, gap 8, so panels inside are 10.
- Buttons are full pills. Message bubbles are 22 with one 6 corner. Badges are 4. The shapes differ on purpose, so a button never looks like a message.
- Blocks that touch (the Integrations wall, the Money bar) have no corners and no gaps inside.

## Space

- Cards sit 10 from the screen edge, and use the full width. Text inside starts 18 from the card edge.
- 4 to 6 within a group, 12 to 18 between groups, 26 above a section title.
- Touch targets are at least 44 in the mockup, and must be 48dp in the app.
- A picture sits on the corner of its card and rises out of it. It never has a background of its own.

## One thing leads

- Each card has one dominant fact: the temperature, the time, the date, the amount, the question.
- One filled button per card, at most one or two quiet ones. Autopilot cards hide their buttons until tapped, unless something needs an answer.
- A border or tint only where the kind of content changes.
- Different jobs get different layouts. Don't reuse a reminder's layout for a watched page.

## Annie

- **One living Annie on screen at a time.** 3D in scenes, 2D on Integrations. Cut-outs of the pixel art (ears, a peeking face, paws) may repeat.
- **She is a real cat with a cool, brooding look**, not a cute toy: natural proportions, short shiny coat, slit pupils, heavy slanted lids.
- Cool and quiet, never frightening. People should feel safe with her.
- Every jump goes somewhere: give it a landing spot and let `jumpPlan` work out the rest. No hopping on the spot.
- 3D and 2D Annie share one skeleton (`rig.js`), so a move is written once, in `MOVES`. Bone lengths never change.
- **2D Annie likes the highest spot.** She starts at the bottom, climbs over whatever is there with pauses between jumps, and stays at the top. Every 13 seconds she changes what she is doing, not where she is. She rarely stretches. Drop her lower and she climbs again by another route.
- She always walks at one calm pace, and her paws move by distance, so they never slide.
- She can stand on every element: cards, badges, buttons, pills, the input bar. A new component joins by being added to `LEDGES` in `roam.js`.
- **Thinking is hers.** She starts thinking wherever she is, then comes to the input bar and works there. If a 3D scene had her, the small one steps out of it.
- The scene follows the weather, the time of day and the place. A new city is one function in `places.js`.

## Reusable parts (`artifacts/mockups/showcase/src/badge.js`)

| Part | Use |
|---|---|
| `slide(group)` | The marker behind a chosen option slides to the next one. Never let it blink across |
| `ICON` | Line icons in one weight, with moving parts and no background |
| `badge(state, text)` | Any state: `watch`, `wait`, `ok`, `off`, `busy`. Always with words; the eyes only decorate |
| `toggle(on, label)` | Any switch. She is awake when on, asleep when off |
| `ears` | The top edge of a card that has no picture on the left |
| `cut(...)`, `faceSvg(...)` | Crops and faces of the mascot. A friend's Annie gets other colours |

## Over a scene

- Annie is for serious people too. Scenes get their mood from the hour, in muted colours. No cartoon sun rays, no candy pinks.

- Text never sits on the sun, the moon or a cloud. Keep the sky's objects below the text and darken the top of the sky a little.
- Things people can use sit on the app's own cards.
- Promise only what works today. Mark the rest "soon".

## Long screens

- Give them filter pills, centred, wrapping to a second line instead of scrolling sideways. "All" is the default. A pill changes the state of the same screen: one group, opened up, with its buttons showing.
- The controls step aside when you scroll down and come back when you scroll up.

## Motion

- An entrance of 2 to 4 seconds, then something calm. Anything over 5 seconds must be pausable ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)), and "remove animations" shows a finished still.
- Every frame is a pure function of time, so any moment can be checked or exported.

## Words

- Say what she can do, and what she asks about first. Claim only what the code and permissions support: Google's permission covers sending and changing email, so never write that she "can't".
- Plain names: "Checked it's allowed", not "Policy check".

Sources for the corner, grouping and choice rules are in the [showcase README](../../artifacts/mockups/showcase/README.md).
