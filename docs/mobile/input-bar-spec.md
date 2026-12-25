# The input bar: shortcuts (/) and tags (#)

Design for the web and the Android app. Mockup: `artifacts/mockups/showcase/src/cmd.js` and `cmd.css` (the app and web mockups both show it; open the app mockup, tap the bar, type `/` or `#`).

## What changes

1. **The two buttons go.** The `/` and `#` buttons next to the mic on the web are removed. Nothing opens a menu except typing the character. The placeholder says so: "Ask Annie, or type /".
2. **The bar is three things:** attach, the text, and one round button that is the **mic when the bar is empty** and **Send once there is something to send**. (Today the web shows mic and send together.)
3. **`/` opens shortcuts**, only as the first character of the message (and never when a shortcut chip is already in the bar).
4. **`#` opens tags**, only at the start or after a space (never inside a web address; the server already ignores those).

## Shortcuts (`/`)

When you type just `/`, five show, with "10 more shortcuts" under them. Typing letters filters across all sixteen: names that start with what you typed first, then names that contain it, then (from three letters) descriptions. At most six results. If Annie is working, **/stop** is first.

| Pinned | what | needs words? |
|---|---|---|
| /brief | Today at a glance | no, runs at once |
| /remind | Set a reminder | what and when |
| /cal | Your calendar | today, week or month |
| /mail | Your inbox, or search it | what to find |
| /watch | Tell me when a page changes | a web address |

More (one tap, grouped Plan / Check / Annie): /automate, /ask-friend, /browse, /autopilot, /subs, /recall, /remember, /quiet, /cat, /clean, /stop.

- Picking one **with** words to fill in turns it into a chip at the start of the bar and the placeholder says what to type ("What and when…"). Picking one **without** (brief, autopilot, subs, stop) runs it at once ("runs now" is shown on the row). `/clean` is a screen action, not a message.
- What Annie receives is still plain text: `/remind #urgent call Tobi at 5`. The chips are only how it is built. Backspace on an empty bar removes the last chip; tapping a chip's ✕ does too.
- The server list is `src/core/commands.ts`. Wording in the mockup is the plain version and should replace the descriptions there.

## Tags (`#`)

A tag changes **how or where Annie answers, or what she looks at**. It is not a topic. Five show first (urgent, quiet, home, telegram, email), then "N more tags", grouped: How urgent, Where, Send it by, Only look in, Friends. A chosen tag becomes a small coloured chip (red urgent, blue send-by, orange places, purple friends, grey the rest) and leaves the menu so it cannot be added twice.

- **Where** comes from the person's saved places. `nutm` and `lagos` are one developer's places and must not be in a shared list.
- **Friends** are paired friends' Annies (already supplied by the web as `dynamicHashTags`).

## Keyboard (web) and touch (app)

Web: ↑ ↓ move, Enter or Tab picks, Esc closes, a small key hint sits at the bottom. App: rows are 56 dp, tapping picks, the keyboard stays up (the menu never takes focus), and the menu sits **inside the layout above the bar** so the keyboard pushes it up; it never covers the bar.

## Corner and touch rules (unchanged)

Menu card 18, rows and tiles 10, chips and buttons round; every row at least 56, chips have a 44 dp touch area; text and icons pass AA in both themes; reduced-motion turns the pop-in off.

## Who builds what (so we can work in parallel)

**Server and core (build session):**
- `GET /api/commands`: `{ commands: [{ command, description, group, args, pinned, runsNow }], tags: [{ tag, description, group, pinned }] }`. Add `group`, `pinned`, `runsNow` and the plain `description` text to `src/core/commands.ts` (fields only; behaviour is unchanged). Tags for "Where" come from the account's saved places, "Friends" from paired peers.
- Rust core: fetch and cache that list (`session.commands()`), with the built-in list as the offline fallback, and expose it through UniFFI.
- Confirm `parseSlashAndHash` handles `/cmd #tag text` and that `#urgent` / `#quiet` / channel tags do what the descriptions say.

**Design session (after the owner approves the mockup):**
- Web: remove the two buttons, add the menus and chips and the mic/send button in `FloatingComposer.tsx`, reading `/api/commands` with the built-in list as fallback.
- Android: the same in `Composer` in `Screens.kt`, against the built-in list first, then the cached one from the core.

Until `/api/commands` exists both clients ship with the same built-in list (`docs/mobile/commands.json`), so neither waits for the other.
