# What Annie still lacks, and what to build next (23 Dec 2026)

## What users need
Public research here is thin and mostly from vendors, so treat it as direction, not proof. It agrees on three things: people stay when the assistant is less work than doing it by hand, when it remembers, and when it does not act without asking. Few trust an AI to act alone. Everyday reminders and lists are the easiest thing to hand over.
Sources: [arXiv 2603.25220](https://arxiv.org/html/2603.25220v1), [PYMNTS](https://www.pymnts.com/news/artificial-intelligence/2026/who-really-wants-an-ai-personal-assistant/), [Groto](https://www.letsgroto.com/blog/ai-feature-adoption).

## Annie today
She has reminders, calendar, mail, search with sources, page reading and booking, watching, autopilot, briefs, expenses, documents, memory, saved logins, peers, web, Android, Telegram and Discord.

## Gaps, ranked by use against effort
| # | Gap | Why it matters | Effort | Now? |
|---|---|---|---|---|
| 1 | No lists (shopping, to-do, packing) | Daily use; the most basic life-admin job | Small, no model calls | Build |
| 2 | No snooze in the live reminder path | A missed reminder cannot be pushed back without retyping it | Small, no model calls | Build |
| 3 | No slides | The owner asked for calendar + mail + summary + slides | Small with PptxGenJS | Build |
| 4 | Cannot "share to Annie" from other Android apps | Saves links, texts and receipts without copying | Medium, Android | After the design session's PRs, to avoid clashing |
| 5 | Notification buttons (snooze, done) on phone and web | One tap beats typing | Medium, needs app release | With item 4 |
| 6 | Voice on Android | Hands busy | Medium to large | Later |
| 7 | Typos in place names ("Lahos") | Wrong weather | Small | Later |
| 8 | Finding the right site for a browse task | Users should not paste links | Medium | Later |

## Open source worth using
| Project | Licence | Use |
|---|---|---|
| [PptxGenJS](https://github.com/gitbrent/PptxGenJS) | MIT | Slides (item 3) |
| [fuzzysort](https://github.com/farzher/fuzzysort) | MIT | Item 7 |
| [defuddle](https://github.com/kepano/defuddle) | MIT | Cleaner page text for item 8; needs a DOM in the Worker, check size first |
| [mem0](https://github.com/mem0ai/mem0) | Apache-2.0 | Ideas for memory only; Annie's own memory is enough for now |
| [OpenClaw](https://github.com/openclaw/openclaw), [nanobot](https://github.com/HKUDS/nanobot) | MIT | Ideas: user-added skills, scheduled check-ins |
| [silero-vad](https://github.com/snakers4/silero-vad), [piper](https://github.com/rhasspy/piper) | MIT | Item 6, on the phone, not in the Worker |
| [Khoj](https://github.com/khoj-ai/khoj) | AGPL-3.0 | Do not copy code |
