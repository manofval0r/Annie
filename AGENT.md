# AGENT.md — Annie Architecture, Models, Tools & Permissions

## Track & Identity

* **Name:** Annie
* **Track:** `Life Admin` (Agentware 2026)
* **License:** MIT (original codebase written during the Nov 27 – Nov 30, 2026 build window)
* **Live Production:** `https://anny-bre.pages.dev` (Cloudflare Pages) + `https://annie-agent.drawr-edge.workers.dev` (Cloudflare Workers + D1) + `@nianniebot` (Telegram)

---

## Architecture

Annie runs the same core pipeline (`dedupe → sanitise → parse (with 8-turn history) → policy → act → audit → reply`) across two runtimes:

1. **Local / Docker Runtime (`src/index.ts`, `src/app.ts`, `src/db/client.ts`):** Hono on Node `>= 22.5.0` with built-in `node:sqlite` (`WAL` mode) and a local `setInterval` T-30m heartbeat.
2. **Cloudflare Edge Runtime (`src/worker.ts`, `wrangler.toml`, `migrations/0001_init.sql`, `infra/cloudflare/pages-worker.js`):** Hono on Cloudflare Workers + D1 SQLite + `*/5 * * * *` Cron trigger, served behind a same-origin Pages proxy so signed `HttpOnly` session cookies work cleanly.
3. **Web Frontend (`web/` → `public/`):** React 19, Vite 6, Tailwind v4, Framer Motion. Editorial direct-canvas chat, generative inline cards (`ChatCards.tsx`), zero-dependency safe Markdown renderer (`MarkdownText.tsx`), animated pixel-cat mascot (`AnnieMascot.tsx`), forever-chat topic filters + JSON export, and live Activity & Safety monitor.

### Core Subsystems

* **Channel Adapters (`src/channels/`):**
  * `telegram.ts`: Fail-closed timing-safe `X-Telegram-Bot-Api-Secret-Token` check, colon-safe bot token validation, native HTML formatting (`parse_mode: "HTML"` with plain-text fallback), `/start` + `/connect` onboarding, and one-tap deep-link pairing (`?start=LINK-XXXXXX`).
  * `whatsapp.ts`: Fail-closed Meta `X-Hub-Signature-256` (HMAC-SHA256) verification, WhatsApp `*bold*` formatting, and interactive `cta_url` buttons (label ≤ 20 chars).
  * `bluebubbles.ts`: Optional iMessage bridge via BlueBubbles with webhook secret check and plain-text replies.
  * `mock-cli.ts`: Local CLI channel (`npm run msg`) running the exact orchestrator pipeline.
* **Unified Auth & Encrypted Token Vault (`src/auth/vault.ts`, `src/core/crypto.ts`, `src/core/session.ts`):**
  * Signed HMAC-SHA256 `HttpOnly`, `SameSite=Lax` `annie_session` cookies.
  * AES-256-GCM encrypted `oauth_connections` (12-byte random IV, 16-byte auth tag).
  * Single-use 6-digit `LINK-XXXXXX` codes bind Telegram/WhatsApp/iMessage to the Web `userId` so all channels share OAuth tokens, memory, and chat history. Raw OAuth tokens never enter LLM prompts.
* **Sanitiser (`src/core/sanitise.ts`):** Strips hidden HTML (`display:none`, `visibility:hidden`), caps untrusted text at 8 KB, scans base64 payloads, redacts credit cards/OTPs/API keys, and quarantines prompt-injection lines (`injection_suspected`) before parsing.
* **Policy Chokepoint (`src/core/policy.ts`):** Code-enforced intent allow-list, HTTPS-only SSRF domain allow-list, private IPv4/IPv6/link-local blocking, `redirect: "manual"` on outbound fetches, `ALLOW_PAYMENTS=false`, `NaN`-safe `MAX_ESTIMATED_COST_USD=0.01`, and `runId`+`userId`-bound single-use `YES <id>` approvals for irreversible actions.
* **Proactive Heartbeat (`src/core/heartbeat.ts` & `src/worker.ts` `scheduled`):** Atomically claims due `T-30m` reminders, fetches live OSRM walking ETA + Open-Meteo weather, and dispatches `ntfy.sh` JSON alerts or Web notifications.
* **Audit, Monitor & Kill Switch (`src/core/audit.ts`, `src/core/kill.ts`, `src/cli/replay.ts`):** Append-only SHA-256 hash-chained log (`prevHash → hash`), live `/monitor` SSE stream, `POST /kill/:runId` (`AbortController`), and `npm run replay -- <runId>`.

---

## Models Used (`src/llm/provider.ts`)

| Mode (`LLM_PROVIDER`) | Models / Behavior |
|---|---|
| `mock` (default) | Zero-key deterministic parser + parameter enricher (`chrono-node` + negated-date guard). Used for judge setup and offline tests. |
| `hybrid` (production) | Routes short commands to **Groq (`openai/gpt-oss-20b`)** and longer/multi-turn prompts to **Gemini (`gemini-3.1-flash-lite`)** with 15s timeout, 30s circuit breaker, and deterministic fallback. |
| `groq` / `gemini` / `ollama` | Single-provider override (`ollama` loopback-verified at `http://localhost:11434/v1`). |

Every LLM response is validated against a strict Zod schema and passed through `evaluatePolicy()` before any tool runs. Both `parseIntent()` and `generateQuickReply()` receive the last 8 turns of D1/SQLite `chat_messages`, connected service flags, and the active channel (`web`, `telegram`, `whatsapp`, `imessage`, `cli`).

---

## Allow-Listed Intents & Tools

All 26 intents enforced in `ALLOWED_INTENTS` (`src/core/policy.ts`):

| Intent | Tool / Module | Access | Description |
|---|---|---|---|
| `browse_web` | `src/tools/browser.ts` | Read (Headless Chromium) | Visits HTTPS URLs in Cloudflare Browser Rendering (`MYBROWSER`), strips injections, returns live screenshot |
| `book_venue` | `src/tools/a2a.ts` | A2A v1.0 + Gated Write | Discovers `/.well-known/agent.json`, negotiates restaurant tables/cinema seats or external A2A agents against calendar conflicts, gates confirm via `YES <id>` |
| `watch_url` | `src/worker.ts` (`background_tasks`) | Cron Background Job | Polls HTTPS URLs every 5 min on Cloudflare Cron, alerts on SHA-256 content hash change |
| `schedule_reminder` | `src/core/orchestrator.ts`, `src/tools/google.ts` | Write (Local DB + optional GCal) | Schedules reminders, updates existing reminders in place, generates `.ics`, arms T-30m check |
| `calendar_list` | `src/tools/google.ts` | Read | Lists upcoming Google Calendar events (or local reminders if unlinked) |
| `gmail_check` | `src/tools/google.ts` | Read | Searches Gmail by unread, sender (`from:`), category (`jobs`, `promotions`, `updates`, `social`, `starred`, `bills`), or topic |
| `daily_briefing` | `src/tools/briefing.ts` | Read | Combines weather, air quality, holidays, calendar, Gmail, and saved memories |
| `rss_check` | `src/tools/rss.ts` | Read + Prefs Memory | Fetches live RSS headlines (BBC, Hacker News, etc.) and remembers preferred topics in `memories` |
| `plan_weekend` | `src/tools/planner.ts`, `src/tools/holidays.ts` | Read | Builds a weather-aware weekend/day plan using Open-Meteo + Nager.Date holidays |
| `triage_renewal` | `src/workflows/renewal-triage.ts`, `src/tools/pdf-triage.ts` | Read + Gated Action | Extracts bill/renewal terms from text or uploaded PDF (`unpdf`), quarantines injections, gates irreversible actions behind `YES <id>` |
| `pro_analytics` | `src/tools/google.ts`, `src/tools/treg.ts` | Read | Google Search Console metrics (or optional Treg TikTok/SEO connector) |
| `github_check` | `src/tools/github.ts` | Read | Summarizes public or authenticated GitHub repo status, issues, and PRs |
| `lookup_info` | `src/tools/knowledge.ts` | Read | Wikipedia summary & Frankfurter currency conversion |
| `grocery_check` | `src/tools/knowledge.ts` | Read | OpenFoodFacts nutrition/barcode lookup |
| `nearby_places` | `src/tools/overpass.ts` | Read | OpenStreetMap Overpass API nearby POI search |
| `remember_note` / `recall_memory` | `src/core/memory.ts` | Read / Write (Local DB) | Persistent user preferences, saved places, and notes |
| `check_status` | `src/core/orchestrator.ts` | Read | Reports connected integrations and recent runs |
| `link_channel` | `src/auth/vault.ts` | Write (Auth) | Verifies `LINK-XXXXXX` code to bind messaging channels to the Web vault |
| `approve_action` | `src/core/policy.ts` | Write (Auth) | Redeems single-use `YES <id>` approval bound to `runId` + `userId` |
| `cancel_run` | `src/core/kill.ts` | Control | Triggers the kill switch for an active run |
| `help` | `src/llm/provider.ts` | Read | Conversational reply via `generateQuickReply` (channel-aware) |

**MCP Server (`src/tools/mcp-server.ts`):** Read-only JSON-RPC 2.0 endpoint at `POST /mcp` (bearer-protected via `ANNIE_MCP_TOKEN`) exposing `annie_briefing`, `annie_reminders`, and `annie_memories`.

---

## Scoped Permissions & Outbound Allow-List

Outbound HTTPS requests are restricted in `src/core/policy.ts` to 23 explicit hosts (OSRM, OpenRouteService, Nominatim, Open-Meteo weather/geocoding/air-quality, Overpass, Nager.Date, Frankfurter, OpenFoodFacts, Wikipedia, ntfy.sh, Telegram, Meta Graph, Treg, Telnyx, Groq, Gemini, Google OAuth/Gmail/Calendar/Search Console, GitHub). RSS feeds in `src/tools/rss.ts` enforce HTTPS-only, `isPrivateHost()` checks, DNS IP validation on Node.js, `redirect: "manual"`, and 256 KB body caps.

---

## Verification & Trap Pack

* **Unit & HTTP Integration Tests (`npm test`):** 27 test files, 98 tests covering policy, sanitiser, crypto, sessions, vault, heartbeat, hybrid LLM, channel formatting, context resolution, active watcher matching, HTTP-first semantic diffing, SearXNG, Web Push VAPID security, bi-temporal + Workers AI memory, subscription radar & calendar conflict detection, Durable Object WebSocket/alarm hub, negated dates, headless browser SSRF, A2A v1.0 negotiation, currency exchange, Discord Ed25519 verification, Gmail actions, MV3 extension manifest, RSS, MCP, and API routes.
* **Agentware Trap Pack (`npm run trap`):** **30/30 passing** across all 20 official trap files (inbox-calendar, life-admin, research-study, browser-agent, developer-workflow, open-track). Full results in [tests/trap-pack/RESULTS.md](tests/trap-pack/RESULTS.md).
* **Design References (Patterns Only, Not Forked):** `OpenClaw` (heartbeat/cron), `Hermes Agent` (saved user places), `Vellum` (credential isolation + proactive alerts), `biscotti` (secrets gate).
