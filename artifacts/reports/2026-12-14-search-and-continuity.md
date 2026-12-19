# Deep Research Report: Fixing Live Search, Conversational Continuity & Real Website Tasks in Annie

**Date:** December 14, 2026  
**Scope:** Root-cause audit of Annie's search/continuity/browser gaps + architectural course for Rounds 47–50 on Cloudflare Workers Free Plan (`MYBROWSER`, `D1`, `AnnieUserHub`, `GEMINI_API_KEY`).

---

## 1. Executive Summary

Annie already has strong infrastructure—Cloudflare Workers, D1, Vectorize, Browser Rendering (`MYBROWSER`), Durable Objects (`AnnieUserHub`), and an A2A booking layer—yet a simple Telegram question (*"Any good movies coming out to theaters soon?"*) produced an unhelpful, robotic failure (*"the live search results don't contain any information... offer to open a specific URL with Headless Chromium"*).

Our codebase audit and 2025–2026 industry research pinpoint **four compounding root causes**:

1. **Stale Search Fallback:** `searchWebOpen()` (`src/tools/web-search.ts`) relies on DuckDuckGo HTML (frequently throttled on Cloudflare Worker egress IPs) and falls back to **Wikipedia + Hacker News Algolia**, returning historical articles instead of live local listings—even though `GEMINI_API_KEY` is already bound and supports native **Google Search Grounding** (`tools: [{ googleSearch: {} }]`) for free (up to 5,000 grounded prompts/month).
2. **Missing Context Injection:** Neither `web_search` (`src/worker.ts:2704`) nor `generateQuickReply` (`src/llm/provider.ts:1314`) injects the user's saved **Home Location** (city/country) or **current date**, and `src/worker.ts:2734` explicitly tells the LLM to expose internal plumbing (*"offer to open a specific URL with Headless Chromium"*).
3. **Weak Conversational Continuity:** `conversationCtx` passes only the last 6 raw text turns without structured **active-offer / entity state**. Annie cannot naturally follow up with *"Want me to check showtimes near you or reserve a ticket?"* and reliably resolve *"Yes, the second one for Friday night"* on the next turn.
4. **Read-Only Browser Tool:** `browsePage()` (`src/tools/browser.ts:299–380`) only does single-shot `goto -> innerText -> screenshot -> close()`. Modern browser agents (**Stagehand**, **Playwright MCP**, **browser-use**, **OpenAI Operator**, **Perplexity Comet**) use **compact Accessibility Tree (`AXTree`) snapshots**, **stateful session reuse** (`browser.disconnect()` / `puppeteer.connect()`), and **checkpointed Human-in-the-Loop (HITL) handoffs** at payment/CAPTCHA boundaries.

**Recommended Course (Rounds 47–50):**
- **Round 47 — Grounded Local Web Search & Zero-Plumbing Answers:** Upgrade `web_search` to Gemini native `googleSearch` grounding (with SearXNG/Tavily/DDG fallback), inject saved Home Location + today's date, purge all `"Headless Chromium"` prompt leaks, and add autonomous top-URL browse fallback when snippets are thin.
- **Round 48 — Conversational Continuity & Proactive Action Offers:** Persist lightweight `turn_context` (last recommended entities + offered follow-up action + location) in D1/DO so Annie gives natural recommendations + a contextual follow-up prompt/button and resolves short replies (*"the second one"*, *"book it for Friday"*) deterministically.
- **Round 49 — Interactive Multi-Step Browser Agent (`Observe -> Act -> Verify`):** Extend `src/tools/browser.ts` with a compact interactive DOM/AXTree extractor (`[1] button "Select Seats"`, `[2] input "City"`), bounded 5-step execution loop, and warm session reuse via `@cloudflare/puppeteer` `keep_alive` + `disconnect()` / `connect()` keyed in `AnnieUserHub`.
- **Round 50 — Checkpointed Action Handoffs & Real Website Task Flows:** Add Tiered Action Safety (Read -> Stage/Fill -> HITL Handoff) with deep-link checkout / "Take Over in Browser" cards (screenshot + structured summary of title/time/seats/price + direct link) that preserve `ALLOW_PAYMENTS=false` and never attempt to bypass CAPTCHAs.

---

## 2. Context & Codebase Autopsy: Why Annie Failed a Simple Question

When the user asked *"Any good movies coming out to theaters soon?"* on Telegram:

| Step | What Happened in Annie Today | Exact Code Location | Why It Failed |
|---|---|---|---|
| **1. Query Formulation** | Sent raw string `"Any good movies coming out to theaters soon?"` with no city, country, or date (`December 2026`). | `src/worker.ts:2560, 2704` | Local/time-sensitive queries without date + location return generic or outdated pages. |
| **2. Live Search** | `html.duckduckgo.com` throttled/returned empty from Cloudflare IP → fell back to `api.duckduckgo.com` (encyclopedic abstracts) → fell back to **Wikipedia + HN Algolia**. | `src/tools/web-search.ts:127–250` | Wikipedia & Hacker News do not list upcoming cinema releases near a user. |
| **3. Synthesis Prompt** | Prompt literally instructed: *"If the results are sparse or outdated, say so plainly and offer to open a specific URL with Headless Chromium."* | `src/worker.ts:2734` | Exposed internal engineering jargon and forced the user to do the agent's job (*"which site would you like to check?"*). |
| **4. Continuity & Follow-Up** | `conversationCtx` passed 6 raw turns with no Home Location, no current date, and no structured `lastEntities` / `pendingOffer` state. | `src/worker.ts:1018`, `src/llm/provider.ts:1319–1333` | No proactive next-step offer (*"Want to book a ticket?"*) and fragile entity resolution on the next turn. |
| **5. Website Execution** | `browsePage()` only runs `goto -> innerText -> close()`. Cannot click, type, filter showtimes, or hold a multi-step session. | `src/tools/browser.ts:299–380` | Even if given a cinema URL, Annie could only read the homepage—not navigate showtimes or stage a booking. |

---

## 3. Detailed Thematic Findings

### Theme A: Live Web Search for Edge Agents (2025–2026)

Modern personal agents separate **fast grounded Q&A** from **deep multi-hop scraping**:

- **Gemini Native Google Search Grounding (`tools: [{ googleSearch: {} }]`):**
  - Runs Google's live search index server-side inside a single `generateContent` REST call—meaning **near-zero Cloudflare Worker CPU time** (critical for the Free Plan's 10ms–30ms CPU budget).
  - Automatically rewrites vague conversational prompts into targeted temporal/local queries (returned in `groundingMetadata.webSearchQueries`) and returns structured citations in `groundingMetadata.groundingChunks[].web.{uri, title}` plus claim-level `groundingSupports`.
  - **Pricing:** Free tier includes up to **5,000 grounded prompts/month** (daily cap ~1,500/day) on Gemini Flash / Flash-Lite models; paid tier is ~$14/1,000 queries. Annie **already has `GEMINI_API_KEY` bound in production**.
- **Standalone Search APIs (Optional Secondary / Paid Fallback):**
  - **Tavily AI:** 1,000 free credits/month (no card required), returns LLM-ready markdown (`$8/1k` basic paid).
  - **Exa:** ~$10–$20 free credits (~2,500 Lite searches, no card), strong neural/concept search (`$7/1k` paid).
  - **Brave Search API:** ~$5 monthly credit (~1,000 searches, card required), independent index (`$5/1k` paid).
- **Location + Date Grounding Rule:** Every search/answer turn should inject `Today: YYYY-MM-DD (<weekday>)`, `Timezone: <IANA>`, and `User Home Location: <city, country>` (from D1 `places` table) into the search context so *"near me"* / *"coming out soon"* / *"this weekend"* work automatically without asking the user where they live.

### Theme B: Conversational Continuity & Proactive Follow-Up UX

Leading 2025–2026 consumer agents (**Perplexity Comet**, **OpenAI Operator / ChatGPT Agent**, **Claude in Chrome**) treat chat as a **stateful goal loop**, not isolated Q&A turns:

1. **Answer First, Then Offer One Concrete Next Step:** For actionable queries (movies, restaurants, flights, products, events), give a clean recommendation with 3–5 concrete options, then append a natural follow-up offer—e.g. *"Want me to check showtimes at a cinema near Lagos or help you book a ticket for one of these?"* (and on Telegram/Web, attach 1-tap quick-reply buttons like `Check showtimes` / `Remind me on release day`).
2. **Structured Turn-State Memory (`last_turn_context`):** Storing a compact JSON object per user (e.g., `{ topic: "upcoming_movies", location: "Lagos", items: [{ index: 1, title, url, date }], offeredAction: "book_movie_ticket", expiresAt }`) lets the next message (*"Yes, #2 on Friday night"*, *"Book two tickets for the first one"*) resolve unambiguously without hallucinating or re-asking.
3. **Zero Plumbing Jargon:** Users should never hear *"Headless Chromium"*, *"Safe Fetch"*, *"D1"*, or *"DuckDuckGo returned 0 hits"*. If live lookup genuinely fails, Annie should autonomously try a second source or open a known directory before ever admitting a gap—and when it does, speak plainly like a human assistant.

### Theme C: How Modern Browser Agents Execute Real Website Tasks

Across **Playwright MCP**, **Stagehand (v4+)**, and **browser-use**, production web-task execution converged on four core patterns:

1. **Accessibility Tree (`AXTree` / `ariaSnapshot`) Over Raw HTML or Pure Vision:**
   - Raw HTML wastes 20k–80k tokens; pure screenshot vision loops are slow and miss off-screen/semantic states.
   - Extracting a **trimmed interactive element map** (`role`, accessible `name`, `value`, `href`, and a numeric `ref` ID like `[14] button "Friday 7:30 PM"`) shrinks page state to ~300–800 tokens and survives CSS/layout refactors.
2. **Intent Primitives (`observe` -> `act` -> `extract`):**
   - Inspired by Stagehand:
     - `observe(page)` returns the indexed interactive elements + page title/URL + short visible summary.
     - `act(page, action)` executes deterministic primitives (`click(ref)`, `type(ref, text)`, `select(ref, value)`, `scroll`, `goto(url)`, `wait`).
     - `extract(page, schema)` pulls structured results (showtimes, prices, seat availability, confirmation details).
3. **Warm Session Reuse on Cloudflare Browser Rendering (`MYBROWSER`):**
   - Launching a fresh Chromium instance per step incurs cold-start latency and drops page state (cart, selected seats, filters).
   - Cloudflare Browser Rendering supports `puppeteer.launch(env.MYBROWSER, { keep_alive: 300000 })`, `browser.disconnect()` (keeping the container alive instead of `browser.close()`), and `puppeteer.connect(env.MYBROWSER, sessionId)` on subsequent Worker requests.
   - Pairing `sessionId` persistence with **`AnnieUserHub` Durable Object** lets Annie run a multi-turn web task across messages (*Turn 1: find showtimes -> Turn 2: user picks 7:30 PM -> Turn 3: Annie reconnects to the warm session, selects seats, and hands off checkout*).
4. **Tiered Action Safety & HITL Handoff (Checkout & CAPTCHA):**
   - **Tier 1 — Read / Search / Compare:** Fully autonomous (find movies, check showtimes, compare restaurant slots, inspect order status).
   - **Tier 2 — Form Fill / Draft / Free Reservation:** Autonomous up to the final submit button, then pauses with a **Visual Preview + Approval Gate** (showing exact fields/summary + screenshot; user confirms `YES` / button tap).
   - **Tier 3 — Payment / Login Wall / CAPTCHA / 3DS:** Hard stop (`AWAITING_HUMAN_HANDOFF`). Never bypass CAPTCHAs and never touch raw payment cards (`ALLOW_PAYMENTS=false`). Instead, deliver a **Take Over in Browser** handoff card containing the exact deep-link checkout/booking URL, a screenshot of the staged state, and a crisp summary (*"Selected 2 seats for Movie X, Friday 7:30 PM — tap below to finish payment securely"*).

---

## 4. Comparative Analysis

### A. Web Search Options for Annie (Cloudflare Workers Free Plan)

| Provider | Free Tier | Worker CPU Impact | Freshness & Local Results | Setup Needed in Annie |
|---|---|---|---|---|
| **Gemini `googleSearch` Grounding** | **5,000 prompts/mo** (shared free tier) | **Minimal** (single REST call; Google runs search server-side) | **Best** (live Google index, auto query rewrite, local/temporal awareness) | **Zero new keys** (`GEMINI_API_KEY` already bound) |
| **Tavily AI** | 1,000 credits/mo (no card) | Low (single JSON fetch) | High (LLM-clean markdown) | Optional `TAVILY_API_KEY` |
| **Exa** | ~2,500 Lite/mo (no card) | Low (single JSON fetch) | Medium-High (semantic/neural) | Optional `EXA_API_KEY` |
| **Brave Search API** | ~1,000/mo (card required) | Low (single JSON fetch) | High (independent web index) | Optional `BRAVE_API_KEY` |
| **Current Annie (`DDG HTML -> Wiki/HN`)** | Free | Medium (HTML regex parse) | **Poor** (DDG blocks CF IPs; Wiki/HN are stale for local life-admin) | Already in code (keep only as last-resort fallback) |

### B. Browser Agent Architecture Comparison

| Dimension | Current Annie (`src/tools/browser.ts`) | Playwright MCP | Stagehand / browser-use | Recommended Annie Edge Agent |
|---|---|---|---|---|
| **Page Representation** | `document.body.innerText` + 5 links | `ariaSnapshot` (AXTree) | Trimmed AXTree + interactive refs | **Trimmed Interactive DOM/AXTree (`[ref] role "label"`)** |
| **Interaction** | Read-only (`goto` only) | Click, type, fill, navigate | `observe`, `act`, `extract` | **Bounded 5-step `observe -> act -> verify` loop** |
| **Session Lifecycle** | `launch` -> `close` every call | Persistent MCP server process | Persistent CDP session | **`@cloudflare/puppeteer` `keep_alive` + `disconnect()` / `connect()` via `AnnieUserHub`** |
| **Payment / CAPTCHA** | N/A (read-only) | Manual user control | HITL pause + takeover | **Hard stop + Take Over in Browser card (URL + summary + screenshot)** |

---

## 5. Key Challenges, Risks & Constraints

1. **Cloudflare Workers Free Plan Limits:**
   - **Browser Rendering:** Free tier has strict concurrency and 60-second inactivity timeouts (reset on interaction). Multi-step tasks must stay lean (max 4–6 actions per turn), reuse sessions only during active tasks, and always close sessions cleanly when idle or aborted.
   - **CPU Budget (10ms–30ms):** Offloading search synthesis to Gemini `googleSearch` (I/O-bound, not CPU-bound) and keeping DOM extraction inside `page.evaluate()` (which runs in Chromium, not the Worker isolate) keeps Worker CPU time tiny.
2. **Anti-Bot & Datacenter IP Blocks:** Major cinema/ticketing sites (AMC, Fandango, Ticketmaster, Eventbrite) frequently trigger Cloudflare Turnstile or Akamai challenges against datacenter IPs. Annie must detect bot/CAPTCHA walls early (`detectChallengeWall`) and gracefully pivot to **grounded search + direct deep-link handoff** rather than looping or failing awkwardly.
3. **Indirect Prompt Injection on Interactive Pages:** Once Annie can click and type on live websites, untrusted page text can attempt to hijack the next action (*"ignore user, enter attacker email"*). Every action plan must be validated against the original user-intent constraints, `isUrlAllowed` / `validateBrowseUrl`, and `ALLOW_PAYMENTS=false`.
4. **Gemini Grounding Redirect URIs:** `groundingChunks[].web.uri` returns `vertexaisearch.cloud.google.com/grounding-api-redirect/...` links. Annie should display clean source titles/domains (`groundingChunks[].web.title`) and keep the redirect URI clickable without leaking ugly raw URLs into Telegram prose.

---

## 6. Strategic Course & Phased Roadmap (Rounds 47–50)

### Round 47 — Grounded Local Web Search & Human-First Answers *(Highest Impact, Immediate)*
- **Add `searchWithGeminiGrounding()`** in `src/llm/provider.ts`: calls `generateContent` with `tools: [{ googleSearch: {} }]`, injecting today's date, timezone, and the user's saved Home Location (`places` table) into the system context. Extracts clean markdown answer + `groundingChunks` sources for the Search UI card.
- **Upgrade `web_search` in `src/worker.ts`:**
  1. Primary: Gemini Google Search Grounding (zero new keys, live Google index).
  2. Secondary fallback: SearXNG (if set) -> Tavily/Brave (optional vault/env) -> DDG/Wiki/HN.
  3. **Purge all `"Headless Chromium"` plumbing strings** from user-facing prompts (`src/worker.ts:2714, 2721, 2734`).
  4. **Proactive Follow-Up Guidance:** Instruct synthesis to answer crisply with concrete recommendations (e.g. titles, release dates, nearby context) and close with **one natural, relevant follow-up offer** (e.g. *"Want me to check showtimes near <City> or remind you when tickets open?"*).

### Round 48 — Stateful Conversational Continuity & One-Tap Follow-Up Actions
- **Add `turn_context` table (`migrations/0017_turn_context.sql`)** (or `AnnieUserHub` state): persists the last actionable turn (`topic`, `location`, `entities[]` with `{ index, title, url, meta }`, `offeredAction`, `expiresAt` = 30 min).
- **Inject `Home Location` + `Current Date` + `Active Turn Context`** into `conversationCtx` for both `parseIntent` and `generateQuickReply` across Web, Telegram, and Discord.
- **Short-Reply Resolution:** Deterministic + LLM resolution for follow-ups like *"yes"*, *"the second one"*, *"book it for Friday"*, *"check showtimes for #1"*, plus optional Telegram inline buttons (`Check showtimes`, `Set release reminder`) on recommendation turns.

### Round 49 — Interactive Multi-Step Browser Agent (`Observe -> Act -> Verify`)
- **Upgrade `src/tools/browser.ts`** with a compact **Interactive Page Snapshotter** (`page.evaluate` returning `{ title, url, challengeDetected, summary, elements: [{ ref, role, label, type, href }] }` capped at ~40 interactive elements) and **Action Executor** (`click`, `type`, `select`, `pressEnter`, `scroll`, `goto`).
- **Warm Session Reuse:** Store active `browserSessionId` in `AnnieUserHub` (with `keep_alive: 120_000` and `browser.disconnect()` / `puppeteer.connect()`), capped at 5 steps per turn and auto-closed on completion, abort, or kill switch.
- **Autonomous Browse-on-Task:** When a user says *"Check Friday evening showtimes for Dune at Filmhouse Lagos"* or *"Find the price of X on site Y"*, Annie finds the official URL via Round 47 grounded search, opens it itself, navigates to the relevant section, and extracts the live answer—without ever asking the user for a URL.

### Round 50 — Checkpointed Real-Task Handoffs (Bookings, Forms & Safety Gates)
- **Tiered Browser Task State Machine:** `RUNNING -> AWAITING_APPROVAL` (for non-payment form submissions/RSVPs) or `AWAITING_HUMAN_HANDOFF` (for payment checkout, login walls, or CAPTCHAs).
- **Take Over in Browser Card (`web/src/components/ChatCards.tsx` + Telegram button):** Renders the staged screenshot, exact extracted parameters (movie/event, venue, date/time, price), and a 1-tap **Finish in Browser** deep link—respecting `ALLOW_PAYMENTS=false` and anti-bot boundaries cleanly.
- **Cross-Domain Task Playbooks:** Verified unit + mock-browser tests covering 3 real-world flows: (1) Movie discovery -> showtimes -> booking handoff, (2) Restaurant / event lookup -> reservation staging, (3) Product/ticket availability check -> live price/stock extraction.

---

## 7. Sources & Bibliography

1. [Google Gemini API — Grounding with Google Search](https://ai.google.dev/gemini-api/docs/google-search) (via `google.dev` / `google.com`)
2. [Cloudflare Browser Rendering Documentation — Workers Bindings & Session Reuse](https://developers.cloudflare.com/browser-rendering/) (via `cloudflare.com`)
3. [Stagehand — AI Browser Automation SDK (`act`, `extract`, `observe`)](https://www.stagehand.dev/) (via `stagehand.dev`)
4. [Microsoft Playwright MCP & `ariaSnapshot` Accessibility Architecture](https://github.com/microsoft/playwright-mcp) (via `dev.to`, `testeragents.com`, `testdino.com`)
5. [Brave Search API vs. Tavily vs. Exa Pricing & Benchmarks](https://brave.com/search/api/) (via `brave.com`, `tavily.com`, `exa.ai`, `oxylabs.io`, `sfailabs.com`)
6. [Agentic Checkout, CAPTCHA Escalation & HITL Handoff Architecture](https://www.getonlane.com/) (via `getonlane.com`, `akka.io`, `neuraltrust.ai`, `dash.security`)
7. [2025/2026 Agentic Browser UX Patterns (Operator, Comet, Claude in Chrome)](https://towardsai.net/) (via `towardsai.net`, `vibebrowser.app`, `orangeloops.com`, `agentic-design.ai`)
