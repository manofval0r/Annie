# Annie — Life-Admin Deep Research Report (2026)

**Date:** 2026-12-12  
**Scope:** End-to-end QA remediation + 2-depth research across three high-leverage Life-Admin gaps:
1. **Financial / Receipt & Expense Radar** (Gmail incremental receipt parsing + multi-currency budget alerts)
2. **CalDAV / Apple Calendar & Reminders Sync** (`caldav.icloud.com` `PROPFIND`/`REPORT`/`PUT` on Cloudflare Workers)
3. **QuietPulse Proactive Digest & Notification Fatigue UX** (cognitive hierarchy, snooze, and `"Less like this"` suppression loops)

---

## 1. Executive Summary

Our live E2E browser pass (`1280×800` desktop + `390×844` mobile) on `https://anny-bre.pages.dev` caught and fixed three concrete UI issues:
- **Mobile Chat (`390px`) Send-button clipping:** Missing `min-w-0` on `<form>` in `FloatingComposer.tsx` pushed the Send button past `390px` on mobile.
- **Silent Remote MCP SSRF errors:** `POST /api/mcp-clients` returned HTTP `400` cleanly, but lacked an inline `role="alert"` inside the Remote MCP card.
- **Desktop `ACTIVE TOOL` badge overlap:** Added `md:pr-44` clearance on the Chat toolbar when active.

Across the three **Life-Admin research tracks**, all three fit natively on **Cloudflare Workers Free Plan + D1 + Cron** with **zero paid third-party aggregators** (no Plaid, no Nylas, no paid email parsers):
- **Expense Radar:** Uses Gmail `history.list` (`historyId` watermark) + regex pre-filter + Workers AI/Gemini JSON extraction + Frankfurter historical FX normalization into a D1 `expense_ledger` table with 80%/100% category budget alerts.
- **iCloud CalDAV Sync:** Uses `fetch()` WebDAV methods (`PROPFIND`, `REPORT`, `PUT` with `If-None-Match: *` / `ETag`) + `fast-xml-parser` (`removeNSPrefix: true`) — **already in `package.json`** — using an Apple App-Specific Password encrypted in `oauth_connections`.
- **QuietPulse Digest UX:** Upgrades Annie's `quiet_digest_queue` and `daily_briefing` into a 3-tier actionable digest (Critical / Momentum / Collapsed Ambient) with 1-tap **Snooze** and **Less of this** suppression weights in D1.

---

## 2. Track 1 — Financial / Receipt & Expense Radar

### Problem
Users receive bank alerts, Uber/Bolt receipts, utility bills, and SaaS invoices across Gmail, yet Subscription Radar only captures explicit recurring notices pasted into chat—missing one-off spend, multi-currency drift (`NGN`, `EUR`, `USD`, `GBP`), and monthly category caps.

### Architecture (Zero Paid Keys)
1. **Incremental Gmail Sync (`historyId` Watermark):**
   - Initial sync queries `q="subject:(receipt OR invoice OR payment OR debit OR order) newer_than:30d"` and stores the mailbox `historyId` in D1.
   - Ongoing 5-min/hourly cron sync calls `GET /gmail/v1/users/me/history?startHistoryId=...` (falling back to a targeted `messages.list` if Google returns `404` for >7-day expired `historyId`).
   - Timestamp priority: parse MIME `Date` header first; fall back to `internalDate` (epoch ms).
2. **Hybrid Regex + Structured LLM Extraction:**
   - Regex pre-filter checks for currency markers (`[$€£₦]`, `NGN|USD|EUR|GBP`) before invoking LLM JSON extraction (`{ vendor, amount, currency, date, category }`) so newsletters/spam burn zero tokens.
   - Categories: `Software`, `Groceries`, `Utilities`, `Dining`, `Transport`, `Travel`, `Entertainment`, `Other`.
3. **Multi-Currency Ledger (`expense_ledger` D1 Table):**
   - Store both native (`amount`, `currency`) and normalized base currency (`base_currency`, `exchange_rate`, `amount_base`) using Annie's existing **Frankfurter FX** client (`fetchFxRate`) matched to `transaction_date`.
4. **Budget Threshold Alerts:**
   - User sets monthly category caps (`"Keep Dining under 150 EUR/mo"`). On each new ledger insert, D1 sums the current month's spend and fires **80% warning** / **100% hard-cap** alerts via Telegram, Discord, or Web Push.

---

## 3. Track 2 — CalDAV / Apple Calendar & Reminders Sync

### Problem
Many iOS/macOS users live in **Apple Calendar & Apple Reminders**, not Google Calendar. Currently Annie only syncs with Google Calendar + read-only `.ics` downloads.

### Architecture (Workers-Native `fetch` + `fast-xml-parser`)
1. **Authentication:**
   - Apple `caldav.icloud.com` requires **HTTP Basic Auth** (`appleId:appSpecificPassword` generated at `account.apple.com`), encrypted in D1 `oauth_connections` (`provider = 'icloud_caldav'`).
   - Also works identically for Fastmail, Nextcloud, and Radicale CalDAV servers.
2. **Discovery & Regional Redirects (`pXX-caldav.icloud.com`):**
   - `PROPFIND` (`Depth: 0`) against `https://caldav.icloud.com/` extracts `<current-user-principal>` and `<calendar-home-set>`.
   - Follow redirects or pin the discovered `pXX-caldav.icloud.com` host (allowlisted via policy).
3. **Reading Events & Tasks (`REPORT` for `VEVENT` & `VTODO`):**
   - Send `<c:calendar-query>` filtering `VEVENT` (time-range) and `VTODO` (open Apple Reminders).
   - Parse `207 Multi-Status` XML using `fast-xml-parser` (`removeNSPrefix: true`), unwrapping `<![CDATA[...]]>` blocks and stripping `&quot;` around `<getetag>`.
4. **Creating & Updating Events (`PUT` + Concurrency):**
   - Create new `.ics` resources with `If-None-Match: *` (`412 Precondition Failed` prevents accidental overwrites).
   - Update existing events with `If-Match: "<etag>"` for optimistic concurrency.

---

## 4. Track 3 — QuietPulse Proactive Agent UX & Retention

### Problem
As Annie gains background watchers, cron automations, T-30m reminders, subscription alerts, and expense alerts, uncoordinated pushes risk **notification fatigue**.

### Design Pattern & D1 Feedback Loop
1. **Silence by Default, Batched Digests:**
   - Only critical/time-bound alerts (`T-30m` departure, `100%` budget breach, `approvalRequired`) interrupt immediately; everything else batches into the user's Morning/Evening Digest.
2. **3-Tier Cognitive Hierarchy in Digest Cards:**
   - **Critical Decisions** (approvals, dual-consent A2A, overdue items) — inline 1-tap `[Approve]` / `[Decline]`.
   - **Momentum & Prep** (upcoming meetings, replies, 80% budget heads-up) — `[Draft Reply]` / `[Snooze 2h]`.
   - **Ambient Radar** (watchers with minor diffs, RSS highlights) — **collapsed by default**; zero-update days render a quiet `"All clear"` state instead of empty cards.
3. **"Why This?" Provenance & 2-Tap Suppression:**
   - Every digest card includes `[Snooze]` (defers `deliver_after` + signals timing mismatch) and `[Less of this]` (writes a suppression weight/topic filter in D1 `digest_preferences`, transparently noting `"Muted low-priority RSS updates — Undo"`).

---

## 5. Recommended Next Rounds (44–46)

| Round | Scope | Key Files |
| :--- | :--- | :--- |
| **Round 44** | **iCloud / CalDAV Sync** (`PROPFIND` discovery, `VEVENT`/`VTODO` `REPORT` + `PUT`, Integrations card) | `migrations/0014_caldav.sql`, `src/tools/caldav.ts`, `src/worker.ts`, `web/src/App.tsx` |
| **Round 45** | **Expense & Receipt Radar** (Gmail `historyId` sync, hybrid extractor, D1 `expense_ledger`, Frankfurter normalization, 80%/100% budget alerts) | `migrations/0015_expenses.sql`, `src/tools/expenses.ts`, `src/worker.ts` |
| **Round 46** | **QuietPulse Digest UX** (3-tier `daily_briefing` card, 1-tap `Snooze` + `Less of this` suppression rules in D1) | `migrations/0016_digest_prefs.sql`, `web/src/components/ChatCards.tsx`, `src/worker.ts` |

---

## 6. Sources & Bibliography
1. [Gmail API `history.list` Incremental Sync Guide](https://developers.google.com/gmail/api/guides/sync)
2. [Gmail Message `internalDate` vs MIME `Date` Header Reference](https://developers.google.com/gmail/api/reference/rest/v1/users.messages)
3. [iCloud CalDAV & App-Specific Passwords Integration Guide](https://support.apple.com/en-us/102654)
4. [RFC 4791 CalDAV `REPORT`, `PUT`, `If-None-Match`, and `207 Multi-Status`](https://datatracker.ietf.org/doc/html/rfc4791)
5. [fast-xml-parser (`removeNSPrefix` WebDAV/XML Parsing)](https://github.com/NaturalIntelligence/fast-xml-parser)
6. [Proactive AI Assistant Notification Fatigue & Digest UX Patterns](https://arxiv.org/)
