# Annie cards in motion (design round 2)

A phone-sized, scrollable mockup of the chat with seven finished cards. It replaces [cards.html](../cards.html) after the owner's review of round 1. Mockup only: no app code has changed, and all data is sample data.

![Dark](preview-dark.jpg)
![Light, rain and sent states](preview-light.jpg)

## Build

```powershell
npm pack three@0.187.0 @fontsource-variable/nunito@5.3.1
```

Unpack three into `<deps>/node_modules/three` and the font into `<deps>/font`, then run `node build.mjs <deps>`. The result, `showcase.html` (about 710 KB, self-contained), is git-ignored. `shot.mjs` captures any card at any second for checking.

## What each card shows

| Card | Picture | What leads | Detail |
|---|---|---|---|
| Weather | Full living scene: a sun that spins into the moon, clouds, wind in 11,000 grass blades, rain or snow | Temperature | Condition, one useful sentence, next hours |
| Daily brief | The same scene as a band | Day of the week and date | Events by time and calendar, next holiday as a countdown, unread, spending |
| Brief on a holiday | Snow and a tree | The holiday's name, larger than the date | What is left of the day, next working day |
| Reminder | Bell with a clapper that swings as its own pendulum | The time | Change, Delete |
| Approval | Envelope flies in, opens, the letter rises; on Send it seals and leaves | The question | To, subject, full text, then a one-line receipt |
| Calendar | Pages curl over to today | The week | Week strip, then one bordered block per day with a large date; free time is shown too |
| Currency | Coin spins from $ to ₦; Swap flips it | The result | Common amounts, rate and source |

## Annie's own language

- **One live Annie.** Only the scene most in view has her; she leaves the others. She follows the butterfly, pounces, and sits under an umbrella in the rain.
- **Sculpted in 3D** from the mascot's markings: near-black fur, silver ear tips, silver stripe, half-lidded white eyes, silver tail tip.
- **Cut-outs** of the original pixel art are allowed to repeat: ears on the top edge of cards, a face peeking over the reminder's buttons, a paw stamp on the letter.
- **Badges are small Annies.** Ears on the edge, and eyes that act out the state: watching, waiting (amber, restless), happy (green), asleep. Text always says the state too.
- **No icon backgrounds**, and no stock icons on cards. The hourly signs are drawn in the mascot's pixels.

## Corners and layout rules

- Card 18dp (was 20), panels inside 10dp at an 8dp gap, so curves are concentric: inner = outer − gap ([Cloud Four](https://cloudfour.com/thinks/the-math-behind-nesting-rounded-corners/)). Buttons stay pills, bubbles 22dp with a 6dp tail, so the three never look alike. 18 is a custom value: Material's scale goes 16 then 20 ([Shape docs](https://github.com/material-components/material-components-android/blob/master/docs/theming/Shape.md)).
- One dominant thing per card ([Von Restorff](https://lawsofux.com/von-restorff-effect/)), one filled action and at most one quiet one ([Hick](https://lawsofux.com/hicks-law/)), a border or tint only where content changes kind ([common region](https://www.nngroup.com/articles/common-region/)), 48dp targets ([Android](https://developer.android.com/develop/ui/compose/accessibility/api-defaults)).
- Motion that runs past 5 seconds needs a way to stop ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)). The mockup has Pause and obeys "reduce motion". In the app, loops should rest after about 15 seconds.

## How the cards stay crash-proof

In this mockup there is one graphics context for all cards, cards off screen are not drawn, and if the context is lost the last frame stays. Measured on the development laptop (Quadro M1200, 1280x860): 53 frames a second with the weather card in view.

For Android, do not run three.js on the phone. Render these same scenes to animated WebP and play them with the built-in `AnimatedImageDrawable`:

- No library, GL surface or video decoder; decoding is off the main thread ([docs](https://developer.android.com/reference/android/graphics/drawable/AnimatedImageDrawable)); available on every version the app supports (minSdk 29).
- Measured exports, 4 s at 20 fps with transparency: bell 452x452 is 342 KB, envelope 488x476 is 224 KB. Not yet measured: the full weather scene, and playback on a phone.
- Show the still first and keep it on any failure. Play one card at a time, intro once per message, stop off screen, and check both "remove animations" and battery saver.
- Weather needs one clip per condition, so download those on demand or ship fewer. The web app can run the live version.

## What the server would need to add

The brief sends temperature, summary and rain chance only. Hourly weather, feels-like, calendar labels, event durations, unread senders and a reminder card are new fields. Any of them missing should simply drop its line.

## Credits

three.js (MIT), Nunito (SIL OFL 1.1). Every model, scene and drawing is original code in `src/`.
