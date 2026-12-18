# Features to build behind the new design

From the design session, 17 December 2026. Designs: PR 109, `docs/mobile/design/showcase/README.md` and `docs/mobile/ui-rules.md`.

The design session is building the screens (Android, then web). Server and core work below does not need to wait for them.

## Order by importance

1. **Cinema booking: two cards, and Annie must know which one to use.** (The owner corrected an earlier version of this note: do **not** pull cinema booking. It ships, with two cards.)
   - **Card 1, the ticket** (type `a2a`): for cinemas that have an agent Annie can talk to. She sees the real seats, picks the best, shows them. Designed and approved (about 7 out of 10).
   - **Card 2, booking in the background** (new type needed, for example `web_booking`): for cinemas with no agent, such as most in Nigeria. Annie uses her website control tool on the cinema's own site: opens it, picks the film and time, chooses seats, then pays. The card shows those steps ticking over, a small picture of the page, "You can leave", and a Stop button. **Annie never pays: she stops at the payment page and the person pays on the cinema's own page** (the card shows an "Open the pay page" button and says so plainly). When done it shows the confirmation code and says it was emailed.
   - **To build:** a list of cinemas with a supported agent, plus a default; a way for Annie to tell the two apart from the venue named; the website booking flow and its steps streamed to the card (field `steps: [{ text, done }]`, `state`: running, asks, paying, booked, stopped, `amount`, `confirmation`).
   - **Today's server:** the only cinema is a simulated demo (`handleCinema…` in `src/tools/a2a.ts`, "Grand Cinema IMAX", made-up seats and a made-up `TKT-` code; same for the restaurant). It must be replaced by a real agent before card 1 is shown for real, and the owner wants both cards live.
2. **Group messages by subject** (web and app). A group is one subject the person is following, with a short name: three questions about godfatherism are "Godfatherism". A new message joins an earlier group when it is about the same thing, even days later. Reminders, bookings, mail and so on group by what was asked for. Greetings and thanks are small talk. Needed on each message: a stable group id, a group name, and whether it is small talk. The dial and the group headings in the chat use these. Today only five fixed topics exist, on the web.
3. **Empty start, with the past one scroll away** (web and app). Opening starts on the empty chat; scrolling up brings back earlier messages, divided by group headings.
4. **Attachments.** `/api/upload-pdf` takes PDF only, up to 2 MB. Needed: photos and common files, up to four a message.
5. **Delete my account.** Not built. Google Play requires it.
6. **Export everything** (chats, reminders, spending) as JSON. Not built. Chat export exists on the web only.
7. **Clear this chat, with Undo.** Hold the server call back about 5 seconds.
8. **Watched pages: was and now.** The `watcher` card has no old and new value, and no last-checked time. "Check now" and "Stop" exist as endpoints.
9. **A weather card.** The design has one. The server has no such card type; weather comes as text.
10. **Keep a guest's data when they sign in.** Guest sessions last a week and nothing carries over.
11. **For people who don't like cats.** Settings can stop the small Annie walking about. The owner asked to keep these people in mind. Undecided: a quieter mode with no cat in scenes.
12. Suggestions on the empty chat should follow what is connected, as on the web.

Also in the design and already on the server: quiet hours, brief sections, passkeys, devices, places.

## The owner's words

- "All these things I'm telling you now are kind of new features ... you're going to send it up to the parent session."
- Cinema: "only in supported theaters because not everybody supports it. So we should take note of that for the master session." Then: "don't leave it unshipped ... make two cards".
- "Tell the master session to use ponytail review."
- "tell the master session to deploy the latest changes and features as well for both the app and the web. Ensure everything works fine."

## Android app: what the design session built, and what is left (end of session)

Branch `docs/mobile-design-research`, PR 109. The app compiles (`./gradlew :app:compileDebugKotlin`) and a debug APK builds. **It has not been run on a phone or emulator**: the emulator's Android crashed twice on this laptop before the app could open, so nothing was tested. The owner asked that testing be left to the master session.

Built, in `mobile/android/app/src/main/java/dev/annie/app/`:
- `Chrome.kt`: line icons, the bottom bar (ears hop to the chosen tab), the top-right pill, the dial, local grouping (`Grouping`, by request type until the server sends subject groups).
- `Pieces.kt`: the drawer (find, dial, export, copy, fold, new page, clear), group headings, the new empty chat, attach button and file chips, Settings (theme with the sun and moon, text size, animate Annie, vibrate, sign out, clear chat, version and a real "Check for updates").
- `Prefs.kt`: the look, saved on the phone. `Theme.kt`: corner rule and text scale. `Screens.kt`, `Annie.kt` (`checkNow`), `Cat.kt`, `MainActivity.kt`: wired in.
- New app icon: `res/drawable/icon_background.xml`, `icon_mono.xml` (themed icons), `drawable-nodpi/icon_foreground.png`, `mipmap-anydpi/icon.xml`. Shown correctly on the launch splash once.

To test (please check each on a real run):
1. The drawer pushes the chat down; the dial turns and the chat follows; find narrows the dial; Clear asks first.
2. Attach: Photo and File open the picker; sending with files says files can't be sent yet. Needs the server (PDF only today).
3. Settings: theme and text size apply at once and survive a restart. Update button.
4. Bottom bar ears, top pill level with the Settings back button, empty chat on a fresh account, group headings after a few mixed messages.
5. Light theme, large text, a small phone, landscape.

Not built yet:
- **The roaming small Annie** (climbs, jumps, thinks at the input bar). The app has only the still pixel cat. It needs walk and jump frames exported from the mockup's rig as sprite sheets, then a Compose version of the brain in `docs/mobile/annie-cat.js`.
- Quiet hours and brief sections in Settings, the ticket and web-page cards (card 1, card 2, watch), Clear with Undo, a Camera option in Attach, Nunito as the app font.
- The web: the web mockup is done; the real web (`web/src`) has not been changed.
