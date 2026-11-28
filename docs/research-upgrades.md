# Deep Research: Open-Source & Zero-Key Upgrades for Annie (Agentware 2026)

## 1. Executive Summary
Annie already ships a complete, tested Life Admin core (`main` @ `38c89db`, 43/43 unit tests, 30/30 Trap Pack fixtures, React 19 + Vite + Tailwind v4 frontend). To elevate Annie from a strong hackathon submission to a category-defining personal agent **before tomorrow's API-key wiring**, our two-pass research identified **8 high-leverage, open-source / zero-key upgrades** that require **zero paid APIs**, preserve our **<15-minute zero-key judge setup**, and fit cleanly into Annie's existing `Hono + node:sqlite + policy.ts` architecture.

The highest-ROI additions are:
1. **Built-in SQLite FTS5 + BM25 Long-Term Memory** (zero dependencies — verified natively compiled in Node 24's `node:sqlite`).
2. **Natural-Language Date Parsing (`chrono-node`, MIT)** + **Live RFC 5545 `.ics` Calendar Subscription Feed** (`/calendar/:token.ics`, syncing to Apple/Google/Outlook Calendar without OAuth review).
3. **Real PDF Receipt & Bill Triage (`unpdf`, MIT)** — edge-safe, zero-native-binary PDF text extraction piped directly through `sanitiseExternalData()`.
4. **Keyless Real-World Context APIs:** OpenStreetMap **Overpass API** (nearby pharmacies/cafes/libraries), **Open-Meteo Air Quality** (UV index, AQI, pollen), and **Nager.Date** (public holidays across 100+ countries).
5. **Morning Daily Briefing & RSS/Atom Feed Monitor** (`fast-xml-parser`, MIT) + **Annie as an MCP Server** (`@modelcontextprotocol/hono`) so Claude/Cursor/other agents can query Annie through `policy.ts`.

---

## 2. Current Baseline & Capability Gaps

| Capability Area | Current State in Annie (`main`) | High-Impact Gap |
|---|---|---|
| **Long-Term Memory** | `saved_places` table only | Cannot remember arbitrary facts (*"my dentist is Dr. Silva"*, *"flight ref AB12CD"*) across channels |
| **Date Parsing** | Regex patterns in `src/llm/provider.ts` | Fails on natural phrases (*"next Thursday 3:30pm"*, *"in 45 minutes"*, *"Friday noon"*) |
| **Calendar Sync** | One-off `.ics` file download per reminder | Requires manual click or Google OAuth; no live auto-updating calendar subscription |
| **Document Triage** | `.txt` / `.eml` attachments only | Real bills and renewal notices arrive as **PDFs** |
| **Environmental Context** | Open-Meteo temperature + rain % | Missing UV index, Air Quality (AQI), pollen, public holidays, and nearby amenities |
| **Agent Interoperability** | Web, Telegram, WhatsApp, iMessage, CLI | Cannot be queried by external AI tools (Claude Desktop, Cursor) via standard **MCP** |

---

## 3. Detailed Thematic Findings

### 3.1 Zero-Dependency Personal Memory via `node:sqlite` FTS5 + BM25
* **Finding:** Node 24's built-in `node:sqlite` (`DatabaseSync`) ships with **SQLite FTS5** and `bm25()` ranking enabled natively (verified locally on Node `v24.22.3`).
* **Why it wins:** Zero vector database, zero embedding API cost, zero native `node-gyp` build issues, instant sub-millisecond full-text recall across Web, Telegram, WhatsApp, and iMessage.
* **Safety & Ponytail Design:** Scope every query strictly by `user_id` (preventing cross-user leaks), run `sanitiseExternalData()` on stored notes, and cap recall injection to the top 5 BM25-ranked rows.

### 3.2 Natural Dates (`chrono-node`) + Live `.ics` Subscription Feed
* **`chrono-node` (MIT):** Parses *"next Tuesday at 6pm"*, *"in 45 minutes"*, *"tomorrow morning"* into native JS `Date` objects with timezone support. Eliminates regex fragility in `parseIntent`.
* **Live `.ics` Feed (`GET /calendar/:token.ics`):** Serves an RFC 5545 `VCALENDAR` containing all active `reminders` for a user's hashed calendar token. Apple Calendar, Google Calendar, and Outlook subscribe natively — giving instant two-way-like visibility with **zero OAuth review**.

### 3.3 Real PDF Bill & Renewal Triage (`unpdf`)
* **`unpdf` (MIT, UnJS):** Modern TypeScript wrapper over `pdf.js` with zero native `canvas` dependencies, safe on both Node 24 and Cloudflare Workers.
* **Use Case:** User drops a real `.pdf` utility bill, gym renewal, or flight confirmation into `FloatingComposer` → `unpdf` extracts text → `sanitiseExternalData()` strips hidden injection payloads → `analyzeRenewalNotice()` compares cost and gates any payment behind single-use `YES <id>`.

### 3.4 Keyless Public APIs for Everyday Life Admin
All three require **zero API keys**, **zero credit cards**, and fit inside `policy.ts`'s HTTPS domain allow-list:
1. **OpenStreetMap Overpass API (`https://overpass-api.de/api/interpreter`):** Radius search (`around:1000,lat,lon`) for `amenity~"pharmacy|cafe|library|clinic|supermarket"`. Enables *"Find a pharmacy near school"* or *"Quiet cafe near home"*.
2. **Open-Meteo Air Quality (`https://api.open-meteo.com/v1/air-quality`):** Returns `uv_index`, `european_aqi`, `us_aqi`, and European pollen counts (`grass_pollen`, `birch_pollen`). Enriches Annie's T-30m departure alert (*"UV 7 — grab sunglasses"*).
3. **Nager.Date (`https://date.nager.at/api/v3/PublicHolidays/{year}/{countryCode}`):** Covers 100+ countries. Enriches Weekend Planner and scheduling (*"Heads up: Monday is a public holiday"*).

### 3.5 Open Interoperability: MCP Server & RSS/URL Briefings
* **Annie as an MCP Server (`@modelcontextprotocol/server` + `@modelcontextprotocol/hono`):** Mounts Streamable HTTP MCP at `POST /mcp` directly on Annie's existing Hono server, exposing read-only tools (`recall_memory`, `list_reminders`, `daily_briefing`) gated by `policy.ts` and a bearer token. Turns Annie into a composable personal data layer for Claude Desktop, Cursor, or other agents.
* **RSS/Atom & Daily Briefing (`fast-xml-parser`, MIT):** Zero-dependency XML parser for subscribing to school notices, local transit status, or engineering feeds, rolled into a single *"Brief me"* morning digest alongside weather, AQI, holidays, reminders, Gmail, and GitHub.

---

## 4. Comparative Matrix (Effort vs. Judge Impact)

| Upgrade | License / Cost | External Key? | Est. Effort | Judge & User Impact | Recommended Round |
|---|---|---|---|---|---|
| SQLite FTS5 Memory (`node:sqlite`) | Built-in / Free | No | ~1 hr | High (true personal agent) | **Round 11** |
| `chrono-node` Natural Dates | MIT / Free | No | ~30 min | High (fixes real scheduling UX) | **Round 11** |
| Live `.ics` Subscription Feed | RFC 5545 / Free | No | ~30 min | High (instant Apple/Google Cal sync) | **Round 11** |
| `unpdf` PDF Bill/Receipt Triage | MIT / Free | No | ~45 min | High (real PDF demo wow-factor) | **Round 12** |
| OpenStreetMap Overpass Nearby Places | ODbL / Free | No | ~45 min | Medium-High (everyday utility) | **Round 12** |
| Open-Meteo AQI/UV + Nager.Date Holidays | Free (non-comm.) | No | ~45 min | Medium-High (richer T-30m + planner) | **Round 12** |
| Daily Briefing + RSS (`fast-xml-parser`) | MIT / Free | No | ~1 hr | High (single-command morning digest) | **Round 13** |
| Annie MCP Server (`/mcp`) | MIT / Free | Optional token | ~1 hr | High (agent-ecosystem standout) | **Round 13** |

---

## 5. Risks & Guardrails
* **SSRF & Domain Allow-List:** Every new external host (`overpass-api.de`, `air-quality-api.open-meteo.com`, `date.nager.at`) must be explicitly added to `policy.ts`'s `ALLOWED_HOSTS` and use `AbortSignal` timeouts (<= 8s) with graceful fallbacks.
* **PDF & RSS Prompt Injection:** Untrusted PDFs and RSS feeds are prime indirect prompt-injection vectors. Every extracted byte **must** pass through `sanitiseExternalData()` (8 KB cap + Trap Pack quarantine) before any planner/LLM step.
* **Rate Limits:** Set a descriptive `User-Agent: AnnieAgent/1.0` header for Overpass/Nominatim and cache holiday/place lookups in memory/SQLite to respect community limits.
* **MCP Auth:** Fail closed — `/mcp` must require a configured `ANNIE_MCP_TOKEN` (or explicit local sandbox mode) and only expose `read` / `reversible` tools, never irreversible actions.

---

## 6. Sources & Bibliography
1. [Nager.Date Public Holidays API v3](https://date.nager.at/) — Keyless holiday endpoints for 100+ countries.
2. [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) — Keyless UV index, US/EU AQI, and pollen forecasts.
3. [OpenStreetMap Overpass API](https://overpass-api.de/) — Keyless geospatial POI queries (`around` radius).
4. [chrono-node (MIT)](https://github.com/wanasit/chrono) — Natural-language date parser for Node.js/TypeScript.
5. [unpdf (MIT, UnJS)](https://github.com/unjs/unpdf) — Serverless/edge-safe PDF text extraction built on `pdf.js`.
6. [fast-xml-parser (MIT)](https://github.com/NaturalIntelligence/fast-xml-parser) — Zero-dependency XML/RSS/Atom parser.
7. [Model Context Protocol TypeScript SDK & Hono Adapter](https://modelcontextprotocol.io/) — `@modelcontextprotocol/server` and `@modelcontextprotocol/hono` Streamable HTTP transport.
8. [SQLite FTS5 Extension](https://www.sqlite.org/fts5.html) — Built-in full-text search with BM25 ranking (verified native in Node 24 `node:sqlite`).
