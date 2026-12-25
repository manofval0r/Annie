# What the server now sends and accepts (branch `feat/honest-booking`)

Written for whoever wires the app and the web. Nothing here is deployed yet: the owner decides when.

## Messages (`GET /api/messages`)

Each message gains three fields:

| Field | Meaning |
| --- | --- |
| `groupId` | Stable id of the subject. `fixed:reminders`, `fixed:bookings`, `fixed:mail`, `fixed:watching`, `fixed:automations`, `fixed:friends`, `fixed:money`, `fixed:notes`, `fixed:briefing`, `fixed:github`, `fixed:small-talk`, or `topic:<slug>` for an open question. Old messages have none: group them as "Earlier". |
| `groupName` | Short heading, for example "Godfatherism" or "Reminders and calendar". |
| `smallTalk` | `true` for greetings and thanks. Hide them from the dial and from group headings. |

A new question joins an earlier `topic:` group when it shares a key word with a question from the last 30 days. A very short follow-up ("why?") stays in the last group for 20 minutes.

## Cards

- `watcher` card: new `changed` (bool), `lastCheckedAt` (ISO time), and when something changed `was` and `now` (the first line that differed, up to 120 characters; either may be missing when a line was only added or only removed).
- `weather` card (new): `place`, `tempC`, `rainProbability` (percent), `summary` ("mostly dry", "chance of rain", "likely rain"), `asOf`, and optional `uvIndex` and `airNote`.
- `a2a` card: new `simulated` (bool). When `true` nothing was held or booked and there is no `approvalId`. Show it as a demo, not a ticket.
- `web_booking` card: not built yet (needs the website booking flow). Fields are still the ones in the design handover.

## New routes

- `POST /api/attachments` (multipart): `message` (text), `file` (repeat up to 4; photos, PDFs, plain text files). Returns the normal reply plus `attachments` (`name`, `kind`, `note`) and `attachmentErrors` (strings to show next to the chips). Limits: 5 MB a photo, 2 MB a PDF, 200 KB a text file.
- `GET /api/export`: JSON download of the person's own data. No tokens or secrets.
- `DELETE /api/account` with body `{"confirm":"DELETE MY ACCOUNT"}`: removes the account and everything it owns. Clears the session cookie. The shared demo account cannot be deleted.
- `GET /api/suggestions`: `{ suggestions: string[] }`, up to four starter prompts that follow what is connected.

## Sign-in

A guest (`web:` id) who signs in with Google keeps their chat, reminders, notes, places, subscriptions, automations and expenses. Devices and sign-in secrets are not carried over.

## Not on the server

- Clear with Undo: the app holds `DELETE /api/messages` for about 5 seconds and drops it if the person taps Undo.
- Quieter mode without the cat: a setting stored on the phone.

## Added later

- `web_booking` card: `cinemaName`, `state` (running, asks, paying, booked, stopped), `steps[{text,done}]`, `message`, `amount`, `confirmation`, `payUrl`. Annie never pays: `payUrl` is for the person to open.
- `a2a` card: `simulated: true` means a demo agent answered and nothing was held.
- `watcher` card: `was`, `now`, `lastCheckedAt`.
- `weather` card: `place`, `tempC`, `rainProbability`, `summary`, `uvIndex`, `airNote`.
- `POST /api/attachments` (multipart: `message`, up to 4 `file`), `GET /api/export`, `DELETE /api/account` (body `{"confirm":"DELETE MY ACCOUNT"}`), `GET /api/suggestions`.
- `/api/messages` carries `groupId`, `groupName`, `smallTalk`.
- Env: `CINEMAS` (JSON list of cinemas), `TAVILY_API_KEY`, `BRAVE_API_KEY`, `EXA_API_KEY`.
