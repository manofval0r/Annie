# Better answers, better decisions, fewer tokens (plan, 23 Dec 2026)

Planned on Opus 5.6, built on Sonnet 5.6. Efficiency comes first: when two options answer equally well, take the one with fewer model calls.

## What limits us

Groq's free plan (checked on its limits page today) gives each model **100 requests a day**, 8,000 tokens a minute and 200,000 tokens a day, shared by everybody who uses Annie. Requests run out long before tokens. Text at the start of a prompt that repeats is cached for 2 hours and does not count toward the limits. So:

1. Save **requests** first, then the tokens that change from message to message.
2. Keep fixed instructions at the front of every prompt, and changing facts (date, reminders, history) at the end.

## What the code and live records show

| # | Finding | Evidence |
|---|---|---|
| 1 | Every web search first makes three Gemini calls that always fail (404, 404, 429). | All 12 searches since 14 Dec that tried Gemini. |
| 2 | Searches then use Groq's own search, which returns **no sources**, so answers can't be checked and showtimes get invented. | 10 of 12: "0 sources". |
| 3 | Tavily, Brave and Exa keys are set up but only used when Groq's search fails. | `web_search` branch in `src/worker.ts`; 2 of 12. |
| 4 | Small talk and simple questions cost two calls: one to pick "help", one to answer. | `parseIntent`, then `generateQuickReply`. "help" is 16 of 79 recent runs. |
| 5 | Plain requests ("what's on my calendar", "50 dollars in naira", "brief me") pay for a model to pick a tool the built-in rules already know. | 15 of 79 recent runs. |
| 6 | The usage dial is wrong: searches, the agent and the browser planner are never counted, and streamed replies leave out the history. | No `count()` in those functions. |
| 7 | The agent makes one model call per tool, even when the tools don't depend on each other. | `runAgent`. |
| 8 | The plan and usage line goes into every prompt, and costs a database read. | `memoryNote`. |
| 9 | Only the agent checks for made-up times and prices. Search and page answers don't. | `ungroundedDetails`. |
| 10 | The reply prompt shouts, repeats itself and orders a closing question every time, which reads as filler. | `CHAT_REPLY_PROMPT`. |

## What to build

### A. Stop the waste
- **A1. Search order.** Tavily, Brave, Exa, then the open search, followed by one model call that writes the answer from the results. Groq's own search is the fallback when nothing is found. Gemini search runs only if `GEMINI_SEARCH_MODEL` is set. Every normal search then shows sources.
- **A2. Clear requests skip the router.** `clearIntent(text)` matches **whole messages** only, for calendar, unread mail, daily brief and currency. Anything with extra words, or that leans on the last message, still goes to the model. Rule: on every case in `tests/intent-eval`, it returns the right tool or nothing. A unit test enforces that for free.
- **A3. One call for chat.** When the router picks "help" and a short answer is enough, it writes the answer itself in `params.reply`. The second call happens only for long answers, `#detail`, or a missing reply.
- **A4. Smaller prompts.** The plan line is added only when the message is about plans, usage or limits. Answers built from fetched data (mail, calendar, search) get at most the last two turns.

### B. Better decisions
- **B1. Ask when unsure.** If the router is under 0.6 sure about something that changes things (delete, email action, booking, automation), Annie asks first and offers two buttons: go ahead, or just talk.
- **B2. The router can call the agent.** It may return `params.steps: true` when a request needs more than one tool. The word check stays as the free first pass.
- **B3. The agent reads in parallel.** One move may list up to three calendar, mail and search reads. They run together, so calendar + search + answer takes 2 calls, not 3.
- **B4. "Tell me when it's out, and if it is, where can I watch it?"** She searches and answers now, then sets the daily watch.

### C. Better answers
- **C1. A shorter reply prompt.** Answer first. Match the length to the question. Say so when unsure. Ask a closing question only when there is a real next step.
- **C2. Check facts in code.** Run `ungroundedDetails` on search and page answers too. No tokens.

### D. Measure it
- **D1. Count everything.** Every model call adds to the person's usage, with cached tokens left out. Streams ask for the real count. This also makes the existing daily allowance a true per-person cap.
- **D2. Record calls.** Each run's audit line says how many model calls and tokens it used, so the next review uses facts.

## Order
1. A1, C2, D1, D2 (search and counting)
2. A2, A3, A4, C1 (routing and replies)
3. B1, B2, B3, B4 (decisions and agent)

Each is its own pull request: tests first, ponytail review, merge, deploy.

## Expected result (estimate, from the last 10 days' mix)

| Request | Model calls now | After |
|---|---|---|
| Web search | 5 (3 always fail) | 2 |
| Small talk, short question | 2 | 1 |
| Calendar, currency, brief in plain words | 1 or 2 | 0 or 1 |
| Calendar + search + answer | 3 | 2 |

## How we'll know
- Unit tests count the calls for each row above.
- The live routing test (47 messages) uses about half of a day's 120b allowance, so run it **once**, after step 2. It must not score lower than before; if it does, revert A3 first.
- A day after release, compare calls per run in the audit lines.

## Left out on purpose
- Answer caching: too few repeat questions yet.
- A bigger reply model: search and facts were the problem, not the model.
- More paid providers: the owner will upgrade Groq later.
