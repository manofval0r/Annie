# Annie for Android: design research and proposals

Status: research and proposals only. No app code changed. Owner direction: **keep the look** (web colours, cat, dark and light) and tweak; priorities are (1) chat cards, (2) the Integrations screen. Everything proposed uses free, commercially usable licences.

**Round 2 (current): [animated card showcase](../../artifacts/mockups/showcase/README.md).** The owner found the round 1 cards too generic; the card mockups and section 6 below are superseded by it. The owner approved those cards. Round 3 adds Autopilot and Integrations to the same mockup and supersedes section 7. The rules to follow are in [ui-rules.md](ui-rules.md).

Round 1 mockups (open in a browser; each has dark, light and 130% text switches): [cards.html](../../artifacts/mockups/cards.html), [integrations.html](../../artifacts/mockups/integrations.html). Static previews: [cards-preview.png](../../artifacts/mockups/cards-preview.png), [integrations-preview.png](../../artifacts/mockups/integrations-preview.png). Emulator screenshots of today's app: [design/screens/](../../artifacts/mockups/screens/).

## 1. Top 5 recommendations

1. **Fix what is visibly wrong in the cards first (cheap, Rust-only).** Text and card repeat each other, the rate prints as `1384.669597`, the holiday shows `2026-12-25`, and a new reminder gets no card at all (section 3).
2. **One shared card anatomy** (header with icon chip, meta line and status pill; hero figure; 56dp rows with a leading column; one-primary footer) and real states for approvals: waiting, answered (collapses to a receipt), expired, offline (section 6).
3. **Rebuild Integrations around state, not a flat list**: health summary, Needs attention / Connected / Add more, and a per-service detail screen that says what Annie can and cannot do, with a proper connect and disconnect flow (section 7).
4. **Add three status colours and fix the contrast gaps.** The web app already has green and amber; the Android theme has no status colours at all. Dark `outline` is 2.4:1, the selected tab segment is about 1.4:1 against the page (section 4).
5. **Make Activity readable and give empty states a voice.** Activity shows `Ingress`, `Parse`, `ALLOW`, model names and literal `**` asterisks. Spending says `0 USD`. Chips eat a third of the screen (section 3).

## 2. What exists (read from code)

- **Rust owns the data.** `mobile/core/src/ui.rs` turns server JSON into `Card {title, note, figure, rows, buttons, approval}`, `Section {title, note, rows, buttons}`, `Row {title, detail, at, buttons}` and `Button {label, style, action, confirm}`. Actions: `Send`, `Draft`, `Open`, `SignIn`, `Call`, `Form`. About 17 server card types map onto the same `Card`, so a new feature needs Rust lines and no new Android screen. That is the constraint every proposal here respects.
- **Kotlin draws.** `Parts.kt` has `CardView`, `RowView`, `Buttons`, `FormDialog`; `Screens.kt` has the 3-tab shell (Chat / Autopilot / Integrations), chat, `ListScreen` with a two-part segmented control; `Theme.kt` has the dark and light Material 3 schemes, a 7-style type scale and 8 hand-copied icons; `Cat.kt` draws the web pixel cat.
- **Server gives little for Integrations.** `GET /api/connections` returns only `id, provider, scopes` per row (`src/worker.ts`). The table `oauth_connections` already has `expires_at` and `created_at` (`migrations/0001_init.sql`), so "needs attention" and "connected on" need a two-field server addition and no migration. "Last used" does not exist yet.

## 3. Audit of today's app

Captured on the Pixel_9a emulator (guest account on the live server). Files in `design/screens/`:
`01` empty chat, `02` currency, `03` brief, `04` reminder, `05` Autopilot, `06`/`11` Spending (dark/light), `07`/`08`/`12` Integrations, `09` Activity, `13` light chat.

What I could not capture: an email-approval card, the calendar and email cards, and a Google-connected Integrations state, because they need a signed-in Google account (not mine to use). Their analysis below comes from `ui.rs`. Large-text screenshots on the emulator did not take effect, so large-text findings come from code reading and the mockup switch.

### Evidence-backed problems

| # | Where | What I saw | Fix |
|---|---|---|---|
| 1 | Chat, currency (`02`) | Bold text line "100 USD = 138,466.96 NGN", the rate again, then a card with the same numbers. The card adds nothing new. | When a card is present, ask the server for a one-line lead-in, or let Rust drop the repeated figure. Decision D2. |
| 2 | Currency card | Rate prints raw: `1 USD = 1384.669597 NGN`. The text above it says `1384.6696`. | Format the rate in `ui.rs` (4 significant decimals, thousands separators). |
| 3 | Brief (`03`) | Again the text above lists weather and holiday, then the card repeats them. Holiday row shows ISO `2026-12-25`. | Same as 1; send holiday date through the existing `at` field so it prints in the phone's format. |
| 4 | Reminder (`04`) | "Scheduled call mum for Tomorrow at 6:00 PM" is plain text with bold. **No card.** The server's `automation` card type never fires for a reminder. | New `reminder` card (section 6). Needs a small server change (D5). |
| 5 | Chips, all chat screens | Three full-width chips stack under the last reply, about 330px of 2400 on this phone, permanently. | One horizontally scrolling row, or hide after the next tap. |
| 6 | Integrations (`07`,`08`) | One scroll of 8 sections of equal weight; five identical outlined "Connect" buttons; the first segment is called "Connected" yet shows things that are not connected; Places, quiet hours, MCP and the brief toggles share the tab with real services. | Section 7. |
| 7 | Activity (`09`) | Steps named `Ingress`, `Parse`, `Policy check`; text like `ALLOW schedule_reminder`, `confidence 0.95 · groq/openai/gpt-oss-20b 635ms`, `T-30m alert at 2026-12-18T16:30:00.000Z`; the reply step shows literal `**call mum**`. | Plain-language step names, a "Details" toggle for the technical line, render or strip markdown. |
| 8 | Autopilot / Spending empty (`05`,`06`) | `0 USD spent this month` with three buttons and an empty screen below. Autopilot reminder title is lowercase "call mum" (server data). | Empty-state with an example sentence; no zero headline. |
| 9 | Segmented control (`05`,`07`) | Selected segment is a barely lighter fill; `icon = {}` removes the check mark that Material shows. | Keep fill, add check icon or underline. |
| 10 | Shape (`02`) | Cards have 16dp padding plus 8dp button padding, leaving a tall empty band under a single button. | Footer padding rule in the anatomy. |

### What to keep

- Monochrome identity, near-black and brushed steel, white primary pill. It is distinctive and already matches the web.
- The cat: empty state, busy state in the composer, asleep when offline, respects "remove animations" (`Cat.kt`). Keep and extend (section 7).
- Pill buttons with a 48dp floor, 20dp card radius, `FlowRow` wrapping, confirm dialogs on destructive actions, "Don't" never queued offline, `liveRegion` on progress and sign-in notices, heading semantics, relative dates in the phone's own format, haptic on send.
- Rust-owns-logic. Do not move logic into Kotlin.

### Accessibility review (WCAG 2.1 AA, code and screenshots)

Contrast, computed from `Theme.kt` values:

| Pair | Ratio | Verdict |
|---|---|---|
| dark: text on card / muted on card | 15.8 / 7.8 | pass |
| dark: `outline` on page (segmented border) | **2.41** | fail for UI boundary (3:1) |
| dark: selected segment fill vs page, dividers | **about 1.4** | selected state not perceivable by fill alone |
| dark: error text on card | 8.3 | pass |
| light: muted on card / on page | 5.8 / 6.8 | pass |
| light: `outline` on page | 3.14 | pass, barely |
| light: error on card | 5.6 | pass |
| proposed ok green / amber, dark on card | 11.2 / 12.2 | pass |
| proposed ok green / amber, light on card (`#047857`, `#8A6100`) | 4.72 / 4.77 | pass (text) |

Other findings:

- **Repeated labels.** Five rows say just "Connect"; TalkBack reads "Connect, button" five times. Give buttons a row-aware `contentDescription` ("Connect GitHub"). Same for "Check", "See", "Read", "Reply", "Star" on email rows.
- **Cards are not grouped.** No `mergeDescendants` per row, so a screen reader walks title, detail and time as separate stops. Merge per row; keep buttons separate.
- **Approvals.** The pinned approval card appears silently. Announce it (`liveRegion = Assertive` once, on appearance) and move focus to its first button.
- **Large text.** `RowView` puts one button beside the text in a `weight(1f)` column. At 200% the text column gets very narrow. Rule: if `fontScale > 1.3`, stack the button under the text. Hero figures should use `maxLines = 1` with `autoSize` or wrap on the unit.
- **Colour alone.** Only Delete is red, and it also has a label, so fine. Status pills in the proposal use text plus a dot, never colour alone.
- **Touch.** Buttons and chips meet 48dp; the cat tap target is its sprite size (about 44dp in the composer), close enough but worth 48dp.
- **Good:** nav items have labels, send button has a description, reduced-motion respected.

### UX copy review (selected)

| Today | Problem | Proposed |
|---|---|---|
| Segment "Connected" | Contains unconnected things | "Services" |
| "Don't" | Ambiguous alone | "Don't send" / "Don't book" |
| "Check this record" | Jargon | "Verify this step" |
| "Reconnect" / "Connect" | No object | "Connect GitHub" (visible on detail, spoken on list) |
| `Ingress` / `Parse` / `Policy check` | Pipeline names | "You asked" / "Understood" / "Checked it's allowed" |
| "0 USD spent this month" | Reads as an error | "Nothing logged yet. Try telling Annie: Lunch $14" |
| "Unlink this chat?" | Fine, keep | keep |
| "Tool servers (MCP)" | Jargon for most | Keep under "More", subtitle "For power users" |
| "You're offline. Connect to answer this." | Good, plain | keep |

## 4. Design system notes

The app already is a small design system; it needs three additions, not a rewrite.

1. **Status tones.** `ok`, `wait`, `err` (dark `#6EE7B7 / #FDD663 / #FF9A8F`, light `#047857 / #8A6100 / #B3261E`) plus tinted backgrounds. The web app has ok and wait in `web/src/index.css`; the Android scheme does not.
2. **Hero style.** A 36sp bold style for the one figure (today `headlineMedium` 26sp). Everything else stays on the existing scale.
3. **Outline fix.** Dark `outline` from `#4A515C` to about `#6B7482` (3:1 on the page). Selected container gets a check.

Optional (D1): the web app uses **Nunito**; the app uses the system font (Roboto). Bundling Nunito (SIL Open Font License, free for commercial use) would make the app feel more like the web with no layout change. I have not measured the APK cost; subset to Latin and two weights and measure before deciding.

## 5. Comparable apps: patterns worth borrowing

I only used patterns, no assets. Where a search found nothing, I say so.

**Connected services**

- **ChatGPT** separates three layers: which account is connected, which actions exist, and when it asks before acting. It also warns that changing a permission does not revoke access; you must disconnect. Takeaway: our detail screen shows **what Annie can do** (read, ask-first, never) separately from **connected or not**, and says plainly that disconnecting is what removes access. [Connecting and managing app accounts](https://help.openai.com/en/articles/20001494-connecting-and-managing-app-accounts), [Managing app permissions](https://help.openai.com/en/articles/20001495-managing-app-permissions-in-chatgpt).
- **Gemini** "Connected Apps": per-app on/off, sign-in required, and visible prerequisites that can block a connection (smart features on, activity on). Takeaway: when a service cannot connect, say which prerequisite is missing, not just "failed". [Gemini connected apps help](https://support.google.com/gemini/answer/15229592?hl=en).
- **Zapier** App Connections: one page to test, reconnect, rename and delete; filter by active or expired; a red "Reconnect" button on expired connections. No official "needs attention" label found. Takeaway: a **status first** list with the fix as the row's only button. [Zapier connection errors](https://help.zapier.com/hc/en-us/articles/45697369623693-Zapier-Agents-app-connection-errors).
- **Todoist** Calendars tab: connect with an explicit permission checklist; separate "Sync tasks to calendar" toggle; the help warns that turning it off deletes the synced events; Disconnect is its own explicit action. Takeaway: spell out **the consequence next to the control**. [Todoist calendar integration](https://todoist.com/help/articles/使用日历关联应用-rCqwLCt3G).
- **Notion AI connectors**: connect from one settings page; per-user (searches only that user's calendar); disconnect removes searchability immediately. Takeaway: state **whose data** and **what happens on disconnect**. [Google Calendar AI connector](https://www.notion.com/help/google-calendar-ai-connector).
- **Home Assistant companion app**: the phone is a **data source**: it adds sensors and a device tracker, with device controls managed under a companion-app settings page. Takeaway: model "On this phone" as its own group of capabilities with per-item permission, which is where share-to-Annie, notifications and calendar belong. [Companion app docs](https://companion.home-assistant.io/docs/core/), [device controls](https://companion.home-assistant.io/docs/integrations/android-device-controls).
- **Android platform guidance**: a single connected thing is an "entity screen" (icon, title, subtitle on top; only settings for that thing below); status goes in the subtext; destructive actions are styled differently from normal ones; account management is better as its own destination than buried in settings. [Android settings design guidelines](https://source.android.com/docs/core/settings/settings-guidelines), [Android settings pattern](https://developer.android.com/design/ui/mobile/guides/patterns/settings).

**Cards**

- Material 3 and Compose cards: filled, elevated, outlined; a card holds "a single coherent piece of content". Ours are filled; keep. [Compose card](https://developer.android.com/develop/ui/compose/components/card).
- I found no citable official source for Google Assistant or ChatGPT rich-answer card layouts, so none are cited. The card proposal rests on the audit above and on conventional glanceable-answer structure (hero value, supporting line, one action), not on copying any app.

## 6. Proposal A: card system

Mockup: [cards.html](../../artifacts/mockups/cards.html). Same colours, radius and pill buttons as today.

**Anatomy** (zones all optional except Header): A Header (icon chip 36dp, title, meta line, status pill) → B Hero (one figure at 36sp with unit and sub line) → C Tiles (2-up glance facts, brief only) → D Rows (56dp, leading time or glyph, title, one detail line, trailing action only when it is the row's main action) → E Footer (full-width pills, one primary, three at most, rest behind More).

**Variants** map to today's server types:

| Variant | Server types | Notes |
|---|---|---|
| Glance | `currency`, `subscriptions`, weather in `briefing` | Hero-led; rate and source as a footnote row; Swap with an icon |
| Brief | `briefing` | Hero weather, tiles for unread and spend, agenda rows with time column |
| List | `calendar`, `plan`, `emails`, `search`, `browser` | Leading column; tap row to open; one trailing action; rest in a row menu |
| Decision | `email_draft`, `a2a` | Header says what will happen; draft quoted; Send is primary; "Annie sends only after you tap Send" |
| Confirmation | new `reminder`, `automation`, `watcher` | Time is the hero; Change and Delete on the card |
| Connect | `connect` | Existing CTA; add the service glyph |

**States** (all drawn in the mockup): waiting (outlined, "Needs your OK" pill), answered (collapses to a one-line receipt: "Email sent to Ife · You approved · 9:43 AM"), offline (disabled with the existing sentence, nothing queued), expired (not-known card: "Ask again"), unknown card type (today it silently disappears; show one line so the text reply is not mistaken for the whole answer).

**Data shape** (additive, backward compatible; old fields stay): `Card` gains `kind: CardKind`, `icon: Icon`, `meta: String`, `tone: Tone`; `Row` gains `leading: String`, `tone: Tone`. Unknown values fall back to today's look, so Rust can ship before Kotlin.

## 7. Proposal B: Integrations

Mockup: [integrations.html](../../artifacts/mockups/integrations.html).

**Structure of the tab**

1. **Summary**: cat, "4 of 7 connected", "1 needs attention", a thin health bar.
2. **Needs attention** (only when non-empty): amber row, the fix as the single action.
3. **Connected**: Google, GitHub, Discord, Apple calendar, Telegram; status pill; tap opens detail.
4. **Add more**: not-connected services with one "Connect" each.
5. **On this phone**: Notifications, Share to Annie, Calendar on this phone, Location. State comes from Android (permission granted, off, coming soon); rows for unbuilt features are hidden until they ship.
6. **Chats and friends**: Telegram link, friends' Annies.
7. **More**: Preferences (places, quiet hours, daily-brief toggles), Tool servers (MCP, "for power users"), What Annie can do (the 12 built-in skills, today's "Already built in", moved off the main scroll).

Segment label "Connected" becomes **Services**; Activity stays beside it.

**Service detail** (an "entity screen"): service glyph, name, account, status pill; a status banner when it needs action; **What Annie can do** list with three levels: *Read* (green R), *Asks you first* (amber ?, "Nothing sends until you say yes"), *Can't* (grey ×); connected-on and last-used rows; Disconnect as a quiet red text button, never on the list.

**Connect flow** for token services (GitHub, Treg, Discord, calendar): sheet with the permission summary first, then the field, then where to get the token, then Connect. **Disconnect** dialog names the consequence ("Annie will stop reading your private repos. Public repos still work. Nothing is deleted.") with "Keep it" as the safe primary.

**States**: skeleton rows while loading; an error card with "Showing what was saved on Dec 16" plus Try again (the cache already exists); an empty state with the cat and "Annie works without any of these."

**Logos.** Use neutral glyph or letter chips for now. Brand marks (even from CC0 Simple Icons) carry trademark rules; decide in D3.

**Honest data limits.** Today's `/api/connections` gives provider and scopes only, so the first version can show Connected / Not connected and permissions from `scopes`. "Needs attention" and "last synced" require two server fields (`expiresAt`, `lastUsedAt`); `expires_at` already exists in the table.

## 8. Licences (everything free and commercial-safe)

| Item | Licence | Use |
|---|---|---|
| Material Icons / Symbols | Apache 2.0 | Already used via path data in `Theme.kt`; extend the same way |
| Lucide | ISC (a few from Feather under MIT) | Optional alternative; free for commercial use ([Lucide licence](https://lucide.dev/license)) |
| Phosphor | MIT (verify in its repo before use) | Optional |
| Simple Icons | CC0 for the package; marks remain the owners' trademarks | Not proposed (D3) |
| Nunito | SIL OFL 1.1 | Optional (D1); keep the licence text in the repo if bundled |
| Mockups | Own CSS and own simple SVG shapes; the cat sprite is the project's | n/a |

No new Gradle dependency is needed for any proposal.

## 9. User research plan (5 people, about 2 weeks)

**Goals.** (1) Do people understand what each card tells them and what a button will do, especially approvals? (2) Can they tell what is connected, what Annie can do with it, and undo it? (3) Which jobs bring them back daily?

**Who.** Five people who plan their own day on a phone, none from the build team: two who already use a notes or reminders app daily, one who uses Telegram as their main chat, one with large text turned on, one more sceptical of AI acting for them. Mix of devices (include a small phone). Offer a small thank-you; no payment details to be asked for or stored.

**Session (30 minutes, in person or video, they hold their own phone).** Use a **test account**, never the participant's real Google or email. Prepare a guest account with fake calendar data via the owner.

1. Warm-up (5 min): "Tell me about the last time you forgot something or double-booked." "What do you use today for reminders, calendar, money?"
2. Tasks (15 min), think aloud, no help:
   - T1 "Find out what today looks like."
   - T2 "Make sure you are reminded to call someone at 6pm tomorrow." Then: "How sure are you it will happen? Where would you check?"
   - T3 "Convert 100 US dollars to naira." (card glance test)
   - T4 Annie shows a drafted email with Send / Don't. "What will happen if you tap Send? What if you ignore it?"
   - T5 "Connect your calendar." "What can Annie do with it? How would you stop that?"
   - T6 "Something stopped working with Google. Find out what and fix it." (needs-attention state)
3. Debrief (10 min): "Which part felt like Annie, which felt like a form?" "Would you let Annie send email without asking? Under what conditions?" "What would you never connect?"

**Observe.** Time to first correct tap; hesitation before Send or Disconnect; reads versus skims the card; taps on non-tappable things; whether they scroll Integrations past the first screen; whether they notice the offline line; whether they find reminders again (Autopilot); wording they use for things ("reminder", "task", "automation"); any mistaken belief that Annie already sent something.

**Success signals.** 4 of 5 describe a card's meaning in one sentence; 5 of 5 correctly predict an approval's outcome; 4 of 5 find Disconnect and state its consequence; nobody connects a service believing it grants more than it does.

**One-page synthesis template.** Copy per participant, then one merged page.

```
Participant: P_  Date:  Device/text size:  Used (reminders/calendar/chat apps):
Tasks: T1 ok/struggle/fail + time | T2 | T3 | T4 | T5 | T6
Quotes (verbatim, max 3):
Surprises:
Wrong beliefs about what Annie does:
Top pain (1 sentence):  Top delight (1 sentence):
---- merged ----
Theme | Evidence (P1,P3,P4) | Severity (blocker / slows / nice) | Fix idea | Owner
Jobs confirmed:  Jobs not confirmed:  Decisions this changes:
```

### Hypothetical personas (not real people; grounded in features that exist)

1. **Tunde, 29, freelance developer in Lagos.** Uses currency conversion daily, GitHub and Telegram, logs spending by typing, wants the morning brief on his phone. Needs: fast glance cards, trust in reminders, quick Telegram link. Fear: leaking private repos, so wants "read-only" visible.
2. **Maya, 34, operations manager and parent in London.** Google Calendar and Gmail, friends' Annies to find a time, quiet hours at night, subscription renewals. Needs: approvals she can answer in two taps, a clear sense of what Annie may send. Fear: Annie emailing the wrong person.
3. **Grace, 58, retired teacher, large text on.** Reminders, weather, "find a pharmacy nearby", not signed in to Google. Needs: big plain cards, nothing technical, one obvious button. Fear: "breaking something"; avoids settings.

### Top jobs to be done on a phone

1. When my day starts, show what matters (weather, events, unread) so I leave without opening four apps.
2. When I think of something I must not forget, let me say it in one sentence and trust it will nag me at the right time.
3. When Annie wants to act for me (send, book), show exactly what will happen and let me say yes or no fast.
4. When I need a quick fact (currency, nearby place, a search), give me the answer at a glance.
5. When money leaves, show what is spent and what renews.
6. When I connect something, tell me what Annie can see and do, and let me undo it.
7. (Phone-powered, next) When I find a link or photo in another app, hand it to Annie without leaving that app.

## 10. Implementation plan (small steps, Rust owns logic, Kotlin draws data)

Each step is its own commit and fits one PR. Rust steps have unit tests in `ui_tests.rs`; Kotlin steps are checked with emulator screenshots in light, dark and 150% text. Nothing is merged or shipped without the owner's yes.

| # | Step | Where | Check |
|---|---|---|---|
| 1 | Cheap fixes: format exchange rate; move holiday date to `at`; strip or render markdown in Activity replies; empty-state copy for Spending and Autopilot | `ui.rs`, `ui_tests.rs` | unit tests |
| 2 | Status tones and hero style; dark outline contrast; segmented-control check | `Theme.kt` | screenshots |
| 3 | Row-aware button labels and merged row semantics; assertive announcement of the approval card; stack buttons at large font scale | `Parts.kt`, `Screens.kt` | TalkBack pass on emulator |
| 4 | Data: `CardKind`, `Icon`, `Tone`, `meta`, `leading` (additive; old fields stay) | `ui.rs` | tests: each card type fills the new fields; unknown values default |
| 5 | `CardView` rebuilt on the anatomy; Glance, Brief, List, Decision variants | `Parts.kt` | screenshots against `cards.html` |
| 6 | Approval states: answered receipt, expired, offline; unknown-card line | `ui.rs`, `Parts.kt`, `Screens.kt` | tests for "never queue" kept |
| 7 | Chips as one scrolling row | `Screens.kt` | screenshot |
| 8 | `reminder` card: server sends it, Rust maps it (needs D5) | `src/worker.ts`, `ui.rs` | server and Rust tests |
| 9 | Integrations model: groups, state pill, `Action::Page` for a detail screen built in Rust; permission copy table keyed by `provider` and `scopes` | `ui.rs` | tests per state |
| 10 | Kotlin: detail screen, connect sheet, disconnect dialog, skeleton rows, summary header | `Screens.kt`, `Parts.kt` | screenshots, offline |
| 11 | "On this phone" group: Kotlin passes a small `PhoneState` (notifications allowed, etc.) into Rust; Rust returns the rows | `ui.rs`, `Annie.kt` | tests; later features add rows only |
| 12 | Server: `/api/connections` adds `expiresAt` and `createdAt`; later `lastUsedAt`; Rust derives "needs attention" | `src/worker.ts`, `ui.rs` | server test |
| 13 | Preferences and "What Annie can do" screens (move from the tab) | `ui.rs` | tests |
| 14 | Activity in plain language with a Details toggle | `ui.rs`, `Parts.kt` | tests, screenshot |
| 15 | Optional: Nunito, brand logos | `Theme.kt`, `res/` | APK size, licence file |

Risks: step 8 and 12 touch the server and need deploy approval; the duplicate-text fix (D2) may change the model prompt, which affects Telegram and web too.

## 11. Decisions needed from the owner

- **D1** Bundle Nunito to match the web? (Recommend: yes if the size cost is small; measure first.)
- **D2** Where to remove the duplicate between chat text and card: server prompt (affects web and Telegram) or Rust drops the repeated figure on the phone only? (Recommend: phone-only first.)
- **D3** Service glyphs: neutral letter or glyph chips (recommended) or real brand logos with trademark care?
- **D4** OK to move Places, quiet hours, daily-brief toggles, MCP and "built in" off the Integrations tab into a More area? (Recommended.)
- **D5** OK to make two small server changes (a `reminder` card; `expiresAt` and `createdAt` on connections) and deploy them when you say so?
- **D6** Activity: plain language for everyone with a Details toggle, or keep the technical view as default?
- **D7** Add status colours (green, amber) to the monochrome palette, used only for status? (Recommended.)
- **D8** Who runs the 5 sessions, and may I prepare a test account with fake data for them?

## 12. Method notes and limits

- Screenshots are from the Pixel_9a emulator (x86_64 debug build of this branch) as a guest on the live server. Messages sent: currency, brief, one reminder (guest data). I did not sign in to Google or touch any physical phone.
- Not captured: approval, calendar and email cards (need Google), large-text on device, offline state.
- Mockups use invented sample data. Personas are hypothetical.
- I did not run the design plugin skills as separate tools; the critique, design-system, accessibility, copy, research-plan and synthesis sections follow the same structure by hand.
- Web research used search snippets of the cited help pages, not full page reads, so quotes are paraphrased and details may have changed.
