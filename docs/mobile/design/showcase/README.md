# Annie app showcase

A phone-sized, working mockup: the chat with seven finished cards, plus Autopilot and Integrations behind the bottom tabs. It replaces the round 1 mockups. The rules it follows are in [ui-rules.md](../../ui-rules.md). Mockup only: no app code has changed, and all data is sample data.

![Dark](preview-dark.jpg)
![Light, rain and sent states](preview-light.jpg)
![Autopilot and Integrations](preview-screens.jpg)
![Empty chat, chat menu, Settings, bottom bar](preview-app.jpg)
![What 3D Annie can do](preview-annie.jpg)
![2D Annie, drawn from the same skeleton](preview-annie-2d.png)

## Build

```powershell
npm pack three@0.187.0 @fontsource-variable/nunito@5.3.1
```

Unpack three into `<deps>/node_modules/three` and the font into `<deps>/font`, then run `node build.mjs <deps>`. The result, `showcase.html` (about 800 KB, self-contained), is git-ignored. `shot.mjs` captures any card at any second for checking.

## What each card shows

| Card | Picture | What leads | Detail |
|---|---|---|---|
| Weather | Full living scene: a sun that spins into the moon, clouds, wind in 11,000 grass blades, rain or snow | Temperature | Condition, one useful sentence, next hours |
| Daily brief | The same scene as a band | Day of the week and date | Events by time and calendar, next holiday as a countdown, unread, spending |
| Brief on a holiday | Snow and a tree | The holiday's name, larger than the date | What is left of the day, next working day |
| Reminder | Bell with a clapper that swings as its own pendulum | The time | Change, Delete |
| Approval | Envelope flies in, opens, the letter rises; on Send it seals and leaves | The question | To, subject, full text, then a one-line receipt |
| Calendar | Pages curl over to today | The week | Week strip, then one bordered block per day with a large date; free time is shown too |
| Currency | Coin spins to the new currency | Both amounts. Tap either to type; the other follows. Tap a code to pick another currency | Common amounts, rate and source |

## Splash and onboarding

![Splash and onboarding](preview-onboarding.jpg)

One continuous shot (`journey.js`), with the steps on top (`onboard.js`).

- **Splash, 1.6 seconds:** Annie backlit by the rising sun, tail swaying, eyes opening. A new person then sees the camera pull back into the onboarding. Anyone else goes straight into the app as the sun closes.
- **Two versions, picked by the phone's clock.** From 5 AM to 7 PM the day runs from sunrise to moon and Annie winds down. From 7 PM it runs the other way: she is asleep under the moon, the moon sets, the sun rises, and she wakes, stretches and plays. Each has its own words and order (`ORDER`, `RISE` in `onboard.js`; `FLOW`, `flowFor` in `journey.js`).
- **Seven steps, one sunset.** Every Next lowers the same sun: noon, gold, sunset, dusk, then the moon. Clouds race and the wind rises while it moves. The small arc by the button shows how much of the day is left.
- **Annie winds down with it:** chasing a butterfly, sitting, grooming, yawning, lying down, asleep. Tap her on any step. Asleep, she half opens her eyes, nods twice and goes back.
- **Every step can be played with:** ask for something, send or hold a reply, watch two Annies agree a time, switch chat apps, clear alerts. Steps 2 and 4 play themselves once if left alone.
- Skip is on every step, swipe and arrow keys work, and "reduce motion" shows still pictures.

| Step | Shows | Already built? |
|---|---|---|
| Say it once | Reminder, day, currency | Yes |
| She reads. You decide | Gmail summary, draft, approval | Yes |
| Your Annie talks to theirs | Two Annies finding a time | Yes |
| Same Annie, every chat | Telegram, Discord, WhatsApp | WhatsApp is written and tested but has no live number, so it says "soon" |
| She keeps watch | Page watching, travel time, weather | Yes |
| Rest. She's on it | Guest or Google | Yes. A guest session lasts a week and **its data does not move over on sign-in** (`mobile/core/src/session.rs`), so the words don't promise that |

On Android, use the system splash for the first still and hand over to a pre-rendered clip. Each step needs one loop and one transition clip. Their size is not measured.

## Autopilot

Everything running, as notification-sized cards with one layout per kind of job. Tap a card for its buttons.

- **Filter pills** under the tabs narrow Running to one group: needs you, coming up, counting down, watching, on repeat.
- **Running:** a scene with Annie and a count, then what needs an answer, what is coming up, countdowns, watched pages (was and now), and repeating jobs with the days they run.
- **Money** was "Spending". It is what the user tells Annie they spent, plus receipts she finds in Gmail, against a budget. It is not a bank feed. Subscriptions about to renew sit here too.

## Integrations

- **Services** are a wall of blocks with no gaps and no corners, each drawn for its service. Colour means connected; an outline means not yet. Tapping one opens what she can do, what she asks about first, and what disconnecting changes.
- **2D Annie tours the blocks,** and the one she is on shows something recent. Hold her to carry her.
- **Linked chats, places and preferences** follow. The map is a drawing, not a real map.
- **Activity** tells each request as a short story in plain words.

## The web mockup

`node build.mjs <deps> ./showcase-web.html web` builds the web version from the same code. It is the same app at desktop size: a left rail replaces the bottom bar, the page is centred at reading width, ⌘K searches and jumps, and two pages exist only here, **Devices** (pairing code with a countdown, connected devices, alerts) and **Activity** (what she did, what she blocked, a check that nothing was changed). Every page of the current web app has a place: Chat, Integrations, Autopilot, Devices, Activity and safety, plus Settings, the empty chat, the dial drawer and every card. The command palette is `Web.mount` in `web.js`; the layout is `web.css`.

## The chat's furniture, and Settings

| Part | What it does | Where | Behind it today |
|---|---|---|---|
| Top-right pill | Menu and Settings on the chat, Settings alone elsewhere. Level with the back button in Settings | `drawer.js` | Nothing needed |
| The drawer | Pushes the whole screen down; the chat stays in view below it | `drawer.js` | Nothing needed |
| The dial | Every message is a notch, related ones share a colour and a name. Turning it moves the chat | `dial.js` | **Groups by subject are new.** The web groups by five fixed topics only |
| Group headings in the chat | A line with Annie's ears on the name | `main.js` | Same groups as the dial |
| Find, copy as text | Dims what does not match, rolls to the nearest match | `drawer.js` | Nothing needed |
| Dropdown | Replaces the phone's own, used by the currency card | `drop.js` | Nothing needed |
| Cinema ticket (card 1) | For cinemas with an agent: times, seats, hold timer, stub that tears off when booked | `cards.js` | Card type `a2a`. **The server's cinema is simulated.** It needs a real agent |
| Booking in the background (card 2) | For cinemas without an agent: Annie books through their website, steps tick over, paying waits for a yes | `cards.js` | New card type. Annie must tell the two kinds of cinema apart |
| Page she read | The page, a summary, its links | `cards.js` | Card type `browser` |
| Page she is watching | Looking, nothing new, changed, stopped | `cards.js` | Card type `watcher`, checked every 5 minutes. Was and now are not in the card yet |
| Export as JSON | One file, the web's format | `drawer.js` | Built on the web (`handleExportChatJson`), not in the app |
| Fold small talk, clean page | Hide fillers, or start blank with history one tap away | `drawer.js` | Both on the web |
| Clear this chat | Asks in place, then offers Undo | `drawer.js` | Server call exists. **Undo needs the call held back about 5 seconds** |
| Attach | Photo, camera or file, up to four, shown above the input | `drawer.js` | **The server takes PDF only, up to 2 MB** (`/api/upload-pdf`). Photos and other files must be built |
| Empty chat | 3D Annie on the app's own background, lit for the hour. She follows your finger and looks down as you type | `empty.js` | Suggestions should come from what is connected, as on the web |
| Theme, text size | Drag the sun across to change it | `settings.js` | Phone only |
| Quiet hours | Drag either end, whole hours | `settings.js` | `/api/preferences/quiet-hours` |
| Your brief | Pick the sections | `settings.js` | `/api/digest/preferences`. Section names to be matched |
| Passkey, this phone | Add, see | `settings.js` | Endpoints exist |
| Export everything, delete account | | `settings.js` | **Not built on the server.** Google Play requires account deletion |
| Check for updates | Looking, latest, new version, downloading, restart | `settings.js` | The app already updates itself (`Updates.kt`). It needs a button |

Cards are conditional. Each shows only when an answer calls for it.

`slide()` in `pill.js` gives any group of options the moving marker. `hop()` moves the ears on the bottom bar.

## Annie's own language

- **One live Annie.** Only the scene most in view has her; she leaves the others. She follows the butterfly, pounces, and sits under an umbrella in the rain.
- **3D Annie** is a short-haired black cat built on a real cat's skeleton (`rig.js`): fixed bone lengths, raised hocks, four-toed paws. Her coat has depth (`cat.js`): light passes through a layer of separate combed strands, so her outline is soft. She keeps the mascot's silver ear tips, forehead patch and tail tip. Her look is calm, not angry.
- **Jumps are planned, then flown** (`jumpPlan`, `jumpAt`). From the take-off spot, the landing spot and gravity come the height, speed and time in the air. Paws on the ground stay exactly where they are; front paws land first. 2D Annie uses the same flight poses.
- **A friend's Annie** is the same cat with other settings (`FRIEND`): long cream fur, rounder head, bigger eyes.
- **2D Annie** is the same skeleton drawn small in the mascot's flat colours and chunky pixels (`cat2d.js`), so she turns, runs, pounces, types and dangles in real depth. The brain in [annie-cat.js](../../annie-cat.js) decides where she goes; `roam.js` gives each screen its stops. On Android, save these frames as sprite sheets.
- **The place is on the horizon:** the Lekki-Ikoyi bridge and palms for Lagos, the CN Tower and pines for Toronto.
- **Cut-outs** of the original pixel art are allowed to repeat: ears on the top edge of cards, a face peeking over the reminder's buttons, a paw stamp on the letter.
- **Badges are small Annies.** Ears on the edge, and eyes that act out the state: watching, waiting (amber, restless), happy (green), asleep. Text always says the state too.
- **No icon backgrounds**, and no stock icons on cards. The hourly signs are drawn in the mascot's pixels.

## Corners and layout rules

- Card 18dp (was 20), panels inside 10dp at an 8dp gap, so curves are concentric: inner = outer − gap ([Cloud Four](https://cloudfour.com/thinks/the-math-behind-nesting-rounded-corners/)). Buttons stay pills, bubbles 22dp with a 6dp tail, so the three never look alike. 18 is a custom value: Material's scale goes 16 then 20 ([Shape docs](https://github.com/material-components/material-components-android/blob/master/docs/theming/Shape.md)).
- One dominant thing per card ([Von Restorff](https://lawsofux.com/von-restorff-effect/)), one filled action and at most one quiet one ([Hick](https://lawsofux.com/hicks-law/)), a border or tint only where content changes kind ([common region](https://www.nngroup.com/articles/common-region/)), 48dp targets ([Android](https://developer.android.com/develop/ui/compose/accessibility/api-defaults)).
- Motion that runs past 5 seconds needs a way to stop ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)). The mockup has Pause and obeys "reduce motion". In the app, loops should rest after about 15 seconds.

## How the cards stay crash-proof

In this mockup there is one graphics context for all cards, cards off screen are not drawn, and if the context is lost the last frame stays. Measured on the development laptop (Quadro M1200) with the weather card in view: 45 to 56 frames a second with her fur, 61 on Integrations. If a device falls behind, the page draws fewer pixels on its own.

For Android, do not run three.js on the phone. Render these same scenes to animated WebP and play them with the built-in `AnimatedImageDrawable`:

- No library, GL surface or video decoder; decoding is off the main thread ([docs](https://developer.android.com/reference/android/graphics/drawable/AnimatedImageDrawable)); available on every version the app supports (minSdk 29).
- Measured exports, 4 s at 20 fps with transparency: bell 452x452 is 342 KB, envelope 488x476 is 224 KB. Not yet measured: the full weather scene, and playback on a phone.
- Show the still first and keep it on any failure. Play one card at a time, intro once per message, stop off screen, and check both "remove animations" and battery saver.
- Weather needs one clip per condition, so download those on demand or ship fewer. The web app can run the live version.

## What the server would need to add

For the new screens: connection expiry and last use, what a watched page showed before and now, budgets with the month's total, deadlines and countdowns, pausing from a switch, and linking a personal Discord chat (a Discord bot already exists on the server). For currency: one rate per pair is enough, the phone multiplies. Picking another currency needs a small rate request. Rates in the mockup other than naira are samples.

The brief sends temperature, summary and rain chance only. Hourly weather, feels-like, calendar labels, event durations, unread senders and a reminder card are new fields. Any of them missing should simply drop its line.

## Credits

three.js (MIT), Nunito (SIL OFL 1.1). Every model, scene and drawing is original code in `src/`.
