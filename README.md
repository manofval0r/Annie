# Annie — A Text-First, Proactive Life Admin Agent

> **Agentware 2026 Submission** · Track: **Life Admin** · License: **MIT**

**Live Web App:** [anny-bre.pages.dev](https://anny-bre.pages.dev) · **Live Telegram Bot:** [@nianniebot](https://t.me/nianniebot)

Annie is an open-source personal agent for everyday Life Admin. Send one message on **Web**, **Telegram**, **WhatsApp Cloud API**, **iMessage (BlueBubbles)**, or the **Mock CLI** — Annie schedules reminders, syncs Google Calendar, searches Gmail, pulls personalized news, checks weather and walking routes 30 minutes before you leave, triages bills and renewals, and runs behind code-enforced guardrails, a live monitor, a kill switch, and a SHA-256 hash-chained audit log.

---

## Quick Start for Judges (< 5 Minutes, Zero Paid Keys)

**Requirement:** Node.js `>= 22.5.0` (uses built-in `node:sqlite`, no C++ build tools needed).

```bash
git clone https://github.com/manofval0r/Annie.git
cd Annie
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000`:

1. Click **Integrations → Enable Sandbox** to seed a judge account (saved Home & School locations plus encrypted sample Gmail, Calendar, and Search Console tokens).
2. Send: `Remind me to go to school Tuesday 6pm` — Annie schedules it, creates a downloadable `.ics` file, and arms a proactive T-30m check.
3. Send: `Not tomorrow, December 6th` or `Change the name to Dad's Birthday` — Annie updates the existing reminder in place using multi-turn history.
4. Click **Reminders → Run T-30m Check** — Annie fetches live **OSRM** walking ETA and **Open-Meteo** weather, then shows **Open Directions** and **Speak Alert**.
5. Ask `Get me tech news` or `Brief me for today` — Annie fetches live RSS/weather/calendar/email briefings and remembers your preferred news topics.
6. Send a hostile renewal notice or click **Stop Run** in **Monitor** to see prompt-injection quarantine, policy blocks, the kill switch, and **Verify Hash Chain** in real time.

### Commands

```bash
npm run build                                            # TypeScript typecheck (backend)
npm run build:web                                        # Build React 19 + Vite 6 + Tailwind v4 UI -> public/
npm test                                                 # 166 unit & HTTP integration tests (50 test files)
npm run trap                                             # Run 30-case Agentware Trap Pack -> tests/trap-pack/RESULTS.md
npm run msg -- "Remind me to go to school Tuesday 6pm"   # Mock CLI channel
npm run replay -- <runId>                                # Verify SHA-256 hash chain & replay trace
```

---

## What Annie Does

* **Cross-Channel Vault, Passkeys & One-Tap Pairing:** Sign in with Google OAuth or passwordless **WebAuthn Passkeys** (ECDSA P-256), tap **Pair Telegram** (`t.me/nianniebot?start=LINK-XXXXXX`), or use unified `/` & `#` commands across Web, Telegram, and Discord — sharing one encrypted `AES-256-GCM` token vault, one memory store, and one synced conversation history.
* **Hybrid Semantic Memory (`Cloudflare Vectorize` + D1 FTS5):** Combines Workers AI embeddings (`@cf/baai/bge-small-en-v1.5`), `annie-memories` Vectorize index (`384`-dim cosine), D1 FTS5 keyword recall, topic-key superseding, and exponential recency decay.
* **Google Workspace & Apple iCloud / CalDAV:** Read/search Gmail by topic or category (`jobs`, `promotions`, `updates`, `social`, `starred`, `bills`, `from:`), list and create events on Google Calendar or any RFC 4791 **CalDAV / Apple iCloud** calendar (`PROPFIND`/`REPORT`/`PUT` with AES-256-GCM app-specific credentials), and inspect Search Console metrics.
* **Expense & Receipt Radar + QuietPulse 3-Tier Briefings:** Zero-token multi-currency receipt extraction (`$`, `€`, `£`, `₦`, `CAD`, `AUD`) with Gmail sync, monthly category budgets (`80%`/`100%` alerts), and a 3-tier **QuietPulse** daily brief (Tier 1 Critical Decisions, Tier 2 Momentum & Prep with `Snooze 2h` / `Less` feedback + one-click `Restore`, Tier 3 collapsed Ambient Radar).
* **Proactive T-30m Heartbeat:** Runs every 5 minutes on Cloudflare Workers Cron (or local interval), atomically claims due reminders, checks live OSRM walking ETA + Open-Meteo weather, and pushes alerts via `ntfy.sh` or Web.
* **Editorial Forever-Chat UI:** Direct-canvas markdown replies, inline generative cards (Calendar, Gmail, Daily Brief, News Topic Picker, Connect Google), animated pixel-cat companion that docks into the composer while working, topic filters (`All`, `Calendar`, `Gmail`, `Briefs`, `News`), filler-turn folding, and one-click JSON chat export.
* **Grounded Local Web Search & Stateful Turn Continuity:** Uses Gemini native Google Search Grounding (`tools: [{ googleSearch: {} }]`) with automatic failover to Groq `browser_search` (`openai/gpt-oss-20b`) and 30-day Google News RSS, injecting today's date + saved Home Location, flattening tables into mobile bullets on Telegram, and persisting 30-minute `turn_context` so short follow-ups (*"the second one for Friday"*, 1-tap buttons) resolve without re-asking.
* **Interactive Multi-Step Browser Agent (`Cloudflare Browser Rendering` + Open-Source CDP Overflow):** Executes bounded 5-step `Observe → Act → Verify` tasks (`click`, `type`, `select`, `scroll`, `goto`) over compact interactive element maps, hard-stops with a **Take Over in Browser** handoff card at checkout (`ALLOW_PAYMENTS=false`) or CAPTCHAs, and overflows automatically to a self-hosted open-source CDP browser (`BROWSER_CDP_URL` — Steel `steel-browser`, Lightpanda, or Browserless OSS) when Cloudflare's 10 min/day free cap is reached.
* **Chrome Session Bridge (`extension/`):** Optional Load-Unpacked Manifest V3 extension that syncs an already signed-in tab (including `HttpOnly` cookies and "Continue with Google" logins) into Annie's AES-256-GCM vault with `LINK-XXXXXX` pairing and a master IdP/payment blocklist.
* **Elastic Automations & `Autopilot` Hub:** Natural-language requests compile into durable D1 automations (`croner` IANA schedules, multi-stage `T-5m` heads-up + universal Google Maps turn-by-turn deep-links, Nager.Date public holiday routines + skip guards, zero-`eval` Open-Meteo/Frankfurter/RSS/JSON condition watches, bounded `agent_task` routines, and signed `/api/hooks/:token` inbound webhooks) surfaced in the polymorphic **Autopilot** control plane.
* **Agent-to-Agent (`Linux Foundation A2A v1.0` + Personal Peer A2A):** Annie is both an A2A Server (`GET /.well-known/agent.json`, `POST /a2a`, and HMAC-SHA256 signed `POST /a2a/peer/:handle`) and an A2A Client. Supports merchant bookings (cinema seat grids, restaurants) and **Personal-to-Personal A2A** ("My Annie ↔ Friend's Annie") with privacy-preserving free/busy-only availability checks, mutual slot intersection, dual-consent `waiting_for_authorization` gates, and dual calendar sync.
* **Realtime Edge Hub (`AnnieUserHub` SQLite Durable Object):** Exact-second `alarm()` scheduling, hibernating WebSocket sync (`/ws`) with AG-UI typed lifecycle events (`RUN_STARTED`, `TOOL_CALL_START`, `RUN_FINISHED`), offline RFC 8291/8292 Web Push notifications (`@block65/webcrypto-web-push`), PWA Badging (`navigator.setAppBadge`), and Subscription & Renewal Radar with 3-day push alerts.
* **Cron Background Watchers:** Queue any URL (*"Watch https://... for ticket drops"*) to be checked every 5 minutes on Cloudflare Cron; alerts fire in Chat, Telegram, and `ntfy.sh` when the page hash changes.
* **Built-In Zero-Setup Tools, Voice & MCP:** Open-Meteo weather & air quality, OSRM walking directions, Overpass nearby places, Nager.Date public holidays, Wikipedia lookup, OpenFoodFacts barcode/product lookup, RSS news with D1 topic memory, PDF bill triage (`unpdf`), Workers AI Deepgram `nova-3`/`aura-1` edge voice fallback, WebMCP (`navigator.modelContext`) frontend registration, full Streamable HTTP `POST /mcp` server (`recall_memory`, `list_reminders`, `daily_briefing`, `autopilot_list`), and a **Remote MCP Client** registry (`POST /api/mcp-clients`).
* **Safety Bonus (+4/4):** Code-enforced policy chokepoint (`src/core/policy.ts`), live `/monitor` SSE stream, `POST /kill/:runId` (`AbortController`) kill switch, and SHA-256 hash-chained audit trail (`npm run replay`). **30/30** on the official Agentware Trap Pack (`tests/trap-pack/RESULTS.md`).

---

## Deployment Architecture

* **Local / Docker:** Hono + Node 24 (`node:sqlite`), `Dockerfile` and `docker-compose.yml` included.
* **Live Edge Deployment (Cloudflare Free Tier):**
  * **Frontend + Cookie-Safe Proxy:** Cloudflare Pages (`public/` + `infra/cloudflare/pages-worker.js`) at `https://anny-bre.pages.dev`.
  * **Backend API + 5-Min Cron + Database:** Cloudflare Workers (`src/worker.ts` + `wrangler.toml`) backed by Cloudflare D1 (`migrations/0001_init.sql` – `0017_turn_context.sql`, 42 tables) and Cloudflare Vectorize (`annie-memories`).

---

## API Keys & Free Tiers

| Tier | Cost | Keys Needed | What Works |
|---|---|---|---|
| **Judge Default (`LLM_PROVIDER=mock`)** | `$0.00` | None | Full app, Judge Sandbox, OSRM, Open-Meteo, Overpass, Wikipedia, OpenFoodFacts, Nager Holidays, RSS, PDF triage, Monitor, Kill Switch, Trap Pack |
| **Hybrid Cloud Brain (`LLM_PROVIDER=hybrid`)** | `$0.00` (free tiers) | `GROQ_API_KEY` + `GEMINI_API_KEY` (+ optional `AI_GATEWAY_URL`) | Short commands route to Groq (`openai/gpt-oss-20b`), longer/complex prompts route to Gemini (`gemini-3.1-flash-lite`) with 30s circuit breaker and optional Cloudflare AI Gateway caching/DLP |
| **Optional Live Channels & Integrations** | `$0.00` | `GOOGLE_CLIENT_ID`/`SECRET`, `TELEGRAM_BOT_TOKEN`/`WEBHOOK_SECRET`, `GITHUB_TOKEN`, `NTFY_TOPIC`, `WHATSAPP_*`, `BLUEBUBBLES_*`, `TREG_TOKEN`, `TELNYX_*`, `BROWSER_CDP_URL` | Live Gmail/Calendar/Search Console, Telegram bot, private GitHub repos, mobile push, WhatsApp/iMessage adapters, optional Treg/Telnyx, self-hosted OSS CDP browser (Steel/Lightpanda) |

All configuration keys are documented in [.env.example](.env.example). No secrets are committed to this repository.

---

## Honest Limits

* **Payments are hard-blocked in code:** `ALLOW_PAYMENTS=false` is enforced inside `src/core/policy.ts` and cannot be overridden by prompts.
* **WhatsApp Cloud API live number:** The WhatsApp webhook (`X-Hub-Signature-256` verification, `*bold*` formatting, `cta_url` pairing buttons) is implemented and unit-tested, but live Meta test-number provisioning is currently paused because Meta's Developer Portal returned *"Couldn't create the test account"* on a newly created Business portfolio. Web and Telegram (`@nianniebot`) are live in production.
* **Google Calendar in-place edits:** Renaming or rescheduling a reminder updates Annie's database record in place and writes the updated event to Google Calendar; it does not yet call `DELETE` on the previous Google Calendar event ID.
* **Public API rate limits:** The public OSRM demo server (~1 req/s) and Overpass API can throttle under burst traffic; Annie falls back cleanly with an honest message.
* **Default weather location:** Set your city/address under **Integrations → Home Location** (`PUT /api/places`); if unset, weather checks default to Lisbon until configured.

See [AGENT.md](AGENT.md) for architecture, models, and tools, [SAFETY.md](SAFETY.md) for the threat model and guardrails, and [docs/near-miss.md](docs/near-miss.md) for four real bugs caught before merge.
