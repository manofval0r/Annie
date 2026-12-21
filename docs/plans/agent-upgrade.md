# Making Annie act like an agent (plan, 20 Dec 2026)

Source: the owner's test of 0.2.0-411 and the chat log of 20 Dec. Owner score: 4 out of 10, the 4 being design.
Status: groundwork only. Nothing here is built yet. Weekly usage resets Monday 21 Dec at 8pm Lagos.

## What the log shows, and why

| What happened | Root cause | Fix |
|---|---|---|
| "Check my emails connecting to these meetings, tell me what to know this week" gave a list of old emails, then a list of newest emails. | One message runs one tool. Annie cannot look at the calendar, then search mail for those meeting names, then write a summary. | An agent loop: the model picks a tool, reads the result, picks the next, then answers. |
| Showtimes for Avengers invented. A BBC top story answer included cinema showtimes from the previous turn. | The answer step is given the whole chat and is not forced to use tool results. | Answer only from this turn's tool results. If a result is empty, say so. Do not pass earlier chat into a browse answer. |
| "Write a letter to Carl in docx" produced a file containing Annie's last reply. | `askedDocument` treats the word "it" ("watched it") as "use my last answer". | Only reuse the last answer when the message is short and points at it ("put that in a PDF"). |
| PDF packing list made at once, with no context. | A document is made directly from the model, never from research. | Make "create document" a step the agent can take after search, calendar or mail steps. |
| "Remind me to call mum" sent twice, then Undo left one behind. | The same reminder was created twice (only a warning was shown). | Same title and time means "already set", not a second one. |
| Weather asked the city after About me was set. "Lahos" was accepted as a place. | The weather shortcut ignores About me. Place names are not checked. | Use the saved city. If the place is a weak match, ask "Did you mean Lagos?". |
| "Avengers Saturday" gave Sat 19 Dec on Sunday 20 Dec. | The model, not code, works out the weekday. | Code resolves the weekday to the next future one and hands the model the date. |
| "Tell me when X comes out, if it has, where can I watch it" only set the watch. | One message, one action. | The agent loop does both: search now, then set the daily watch. |
| BBC task showed only a "browse" label for a long time. | No progress events. | Stream steps (searching, opening, reading, writing) and let the design show them. |
| Browse needs a URL from the user. | No step that finds the right site. | Agent step: search, pick the official site, open it. |

## The blocker to decide first: the model budget

Groq allows 100 requests a day per model on our account. A multi-step task uses 4 to 8 requests. At that rate a single user runs out after about 15 tasks. Before the agent loop, pick one:
1. Pay for Groq or another provider (simplest, best tool calling).
2. Cloudflare Workers AI (we already run on Cloudflare; free daily allowance; check which models support tool calls).
3. Free tiers of other hosts (check terms and limits first).
Whatever we pick, the router and agent keep using a cheap model for choosing tools and a better one for the final answer.

## Order of work

1. **One small pull request (about a day):** the document bug, duplicate reminders, weather uses About me and checks the place, weekdays resolve to the future, browse answers use only page text. These are fixes with tests.
2. **Agent loop (the big one):** tools are calendar, mail, web search, browse, document, reminders. At most 6 steps, a budget per user per day, every answer grounded in results. Then the three owner use cases as tests: calendar plus mail summary plus PDF brief, "if it is out, where can I watch it", find the site and answer.
3. **Progress stream:** step events from the server, the design shows a flow for the task.
4. **Optional Bitwarden link** for saved logins.

## For the design session (after Monday 8pm)

- The cat should walk from element to element and rest on real things (card tops, buttons), fill gaps, not only move top to bottom and idle. Match the mockup.
- Text formatting still off in places (lists, tables, long answers).
- Remove animations that do nothing. Bring cards up to the mockup standard. Make Settings richer.
- A long-task progress flow (see step 3).
