# The input bar: commands (/) and tags (#)

Mockup: `design/showcase/src/cmd.js` (app and web mockups). Data to build from: `commands.json`.

## The one rule

- **`/` does something.** It is a verb. It goes first, there is only one, and it works on its own.
- **`#` changes how this one goes.** It is never a thing to do. It sits anywhere, you can stack several, and on its own it does nothing.

No name belongs to both. They never share a menu, and they do not look alike:

| | `/` command | `#` tag |
|---|---|---|
| Menu | a list with icons, "Do something" | a board of pills grouped by question, "Change how this goes" |
| Chip | white, square corners (10) | coloured, fully round |
| Opens | only as the first character | at the start or after a space |

## The preview sentence

Once there is a chip, one line under the text says what will happen, e.g. "I'll set a reminder, buzz you even in quiet hours and repeat every day." It is built from the command's `will` and each tag's `will`. The same line should come back as a short receipt under the sent message, stating what was actually done; if a tag could not be honoured, the receipt says so ("Telegram isn't connected, so I notified your phone").

## Tags: what each must really do

| Tag | Effect | On |
|---|---|---|
| #now | notify at once, ignoring quiet hours and focus | reminders, watchers, routines, friend plans |
| #later | no notification; goes in the next morning brief | same |
| #phone #telegram #email #discord | deliver the result or alert there (several allowed) | anything that answers or alerts |
| #short #detail | answer length (one replaces the other) | answers |
| #ask | show the plan, do nothing until the person says yes | anything that acts |
| #draft | write it, send nothing | anything that sends |
| #daily #weekdays #weekly | recurrence (one of) | remind, watch, automate |
| #home #school (and other saved places) | use that place; add travel time and a leave-by | remind, automate, cal |
| #private | nothing from this message is saved to memory | mail, remind, browse, recall |

One tag from each of How loud, Repeat and Place; picking another replaces it. A command only offers the tags that change it (`takes` in commands.json); control commands take none, and the `#` menu says so.

Old names keep working when typed: #urgent = #now, #quiet = #later, #push = #phone. #calendar, #gmail and #autopilot are dropped (that is what /cal, /mail and /autopilot do). Friends are reached with /ask-friend, not a tag.

## Commands

Pinned: /brief /cal /mail /remind /watch (and /stop first while Annie is working). The rest sit behind "more", grouped: Today, Get done, Memory, Control Annie.

New, all control the app: **/focus** (hold everything except #now for a while), **/pause** (pause a routine or watcher, or all), **/undo** (take back the last thing she did), **/look** (light, dark, system). /quiet now sets quiet hours. Commands with no `args` run at once; /clean is a screen action.

## Rules for building it

1. **A tag is offered only when it works.** Send `live:false` for any tag not yet honoured; clients hide it.
2. **Effects are enforced in code, not left to the model**: the server reads the parsed tags and applies delivery, timing, approval, memory and recurrence itself. `#ask`, `#draft` and `#private` must hold even if the model ignores them.
3. Keyboard: ↑ ↓ move, Enter or Tab picks, Esc closes; Backspace on an empty bar removes the last chip. Rows are 56 high, pills at least 40 with a 44 touch area.
4. **No backgrounds behind icons in either menu.** Command icons and the `#` / `/` marks are bare, coloured glyphs; tags in the board are coloured words with no fill. Only the highlighted row or tag is marked. Chips in the bar keep their fill.
