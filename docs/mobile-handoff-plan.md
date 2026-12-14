# Annie Mobile App Handoff Plan & Architecture (React Native + Rust + Cloudflare Backend)

**Target Audience:** Incoming AI Agent / Engineer taking over Annie's mobile client build.  
**Repo:** `https://github.com/manofval0r/Annie` (MIT) · **Baseline:** PR #95 (`50/50` test files, `166/166` tests, `30/30` Agentware Trap Pack, `42` D1 tables).  
**Stack Decision:** **React Native (Expo Prebuild / Dev Client)** + **Rust Core (`annie-core` via `uniffi-bindgen-react-native`)** + **Existing Cloudflare Workers Edge Backend**.

---

## 1. Architecture Overview (Why React Native + Rust + Cloudflare Works Cleanly)

All existing integrations—Google Workspace (Gmail, Calendar, Search Console), Apple iCloud CalDAV, Telegram, Discord, Remote MCP, Peer A2A, Expense & Receipt Radar, QuietPulse Digest, Gemini/Groq Grounded Search, Interactive Browser + `BROWSER_CDP_URL`, Vectorize Semantic Memory, and 5-minute Cron—**stay 100% on the existing Cloudflare Worker backend**. Mobile connects to the exact same `user_id` and AES-256-GCM encrypted vault.

```mermaid
flowchart LR
    subgraph Mobile["Mobile App (iOS & Android)"]
        RN["React Native UI (Expo Dev Client)\nThumb-zone Tabs, 15 UiCards, Haptics, Passkeys, Camera QR"]
        UBRN["JSI Bridge\n(uniffi-bindgen-react-native)"]
        RS["Rust Core (annie-core)\nEncrypted SQLite, Offline Outbox, Delta Sync,\nWebSocket AG-UI Client, Typed Serde Models"]
        RN <--> UBRN <--> RS
    end

    subgraph CF["Cloudflare Edge Backend (Existing, Unchanged Core)"]
        W["Cloudflare Worker (src/worker.ts)\nannie-agent.drawr-edge.workers.dev"]
        DO["AnnieUserHub Durable Object\n(/ws AG-UI stream, alarms, push)"]
        D1["Cloudflare D1 (annie-db, 42 tables)"]
        VEC["Cloudflare Vectorize (annie-memories)"]
        BR["MYBROWSER + BROWSER_CDP_URL\n(Steel / Lightpanda OSS overflow)"]
        W <--> DO
        W <--> D1
        W <--> VEC
        W <--> BR
    end

    RS <-->|"HTTPS Bearer + Delta Sync"| W
    RS <-->|"WSS /ws (AG-UI events)"| DO
```

> [!IMPORTANT]
> **Expo Go cannot load custom Rust native binaries.** Always use **Expo Prebuild / Dev Client** (`expo-dev-client` + EAS Build or local Xcode/Android Studio builds) with `uniffi-bindgen-react-native` (UBRN) so `annie-core` compiles to native `.xcframework` (iOS) and `.so` (Android) and binds directly via JSI.

---

## 2. Live Infrastructure & Non-Negotiable Safety Invariants

| Resource | Live Production Value | Notes |
|---|---|---|
| **Worker API** | `https://annie-agent.drawr-edge.workers.dev` | Single source of truth for all tools & integrations |
| **Web App / Proxy** | `https://anny-bre.pages.dev` | Cloudflare Pages (`public/` + `infra/cloudflare/pages-worker.js`) |
| **D1 Database** | `annie-db` (`40db7f1b-12a9-48b0-a15f-5446af4dc9ba`) | `42` tables through `migrations/0017_turn_context.sql`. **Always** apply new migrations via `npx wrangler d1 execute annie-db --remote --file=migrations/<file>.sql` using `IF NOT EXISTS` (never `wrangler d1 migrations apply`). |
| **Vectorize** | `annie-memories` (384-dim cosine, `userId` index) | Hybrid semantic memory (`src/core/semantic-memory.ts`) |
| **Durable Object** | `AnnieUserHub` (`/ws`) | Hibernating WebSockets, AG-UI events (`RUN_STARTED`, `TOOL_CALL_START`, `RUN_FINISHED`), exact-second alarms |
| **Browser Engine** | `MYBROWSER` (10 min/day free) + optional `BROWSER_CDP_URL` | Auto-overflows to self-hosted Steel / Lightpanda / Browserless OSS |

### Security Invariants (Never Weaken)
1. **`ALLOW_PAYMENTS=false`** is hard-enforced in `src/core/policy.ts` and `src/tools/browser.ts`. Mobile must render a **Finish in Browser** handoff sheet for checkouts/CAPTCHAs—never collect cards or bypass bot challenges.
2. **Never store raw OAuth tokens or vault keys in AsyncStorage or unencrypted SQLite.** Store mobile access/refresh tokens in **iOS Keychain / Android Keystore** (`expo-secure-store`), and encrypt the local Rust SQLite cache (`aes-gcm` or SQLCipher).
3. **SSRF & Redirect Safety:** All external URLs validated by `src/core/policy.ts` / `validateBrowseUrl` / `validateCdpEndpoint`.
4. **GitHub Workflow Note (Windows host):** If `git push` hits proxy TLS errors, push/PR via `gh api` Git Data API (`blobs -> trees -> commits -> refs`) and `gh pr create --body-file <tmp>`.

---

## 3. Phase 0 — Pre-Mobile Backend Prep (Do This First in `src/worker.ts`)

Before writing mobile screens, add these 5 minimal, backward-compatible backend upgrades so the Rust client has a first-class API without relying on browser `HttpOnly` cookies:

### 0.1 Bearer Access + Rotating Refresh Tokens (`migrations/0018_mobile_auth.sql`)
- Add D1 table `mobile_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, device_name TEXT, refresh_hash TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, created_at TEXT NOT NULL)`.
- Add routes in `src/worker.ts`:
  - `POST /api/auth/mobile/exchange` — exchanges Google OAuth PKCE code or verified WebAuthn Passkey assertion for `{ accessToken, refreshToken, expiresIn, user }`.
  - `POST /api/auth/mobile/refresh` — rotates refresh token (revoking previous hash to detect replay) and issues a fresh short-lived HMAC-SHA256 / JWT access token (15–60 min).
  - `POST /api/auth/mobile/revoke` — revokes a mobile device session on sign-out.
- Update `getSessionUserId(req)` in `src/worker.ts` (and `/ws` auth) to accept **`Authorization: Bearer <token>`** first, falling back to the existing Web `HttpOnly` cookie so Web remains 100% unaffected.

### 0.2 Delta Sync Cursors (`?since=<iso>`)
- Add optional `?since=<iso>` query parameter to:
  - `GET /api/messages?since=...&limit=50`
  - `GET /api/reminders?since=...`
  - `GET /api/autopilot?since=...`
  - `GET /api/expenses?since=...`
- Return `{ items, serverTime }` so `annie-core` can store `last_sync_at` per table in local SQLite and sync only deltas on app resume.

### 0.3 Native Mobile Push Registry (`migrations/0019_mobile_push.sql`)
- Add D1 table `mobile_push_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, platform TEXT NOT NULL, token TEXT NOT NULL, updated_at TEXT NOT NULL)`.
- Add `POST /api/push/mobile/register` and `DELETE /api/push/mobile/register`.
- Fan out alerts from `AnnieUserHub` / `runD1Heartbeat` to FCM HTTP v1 (Android + optional iOS) and APNs alongside existing Web Push (`@block65/webcrypto-web-push`) and Telegram, respecting per-user Quiet Hours (`quiet_digest_queue`).

### 0.4 Universal Links & Native Passkey Verification
- Add static files in `public/.well-known/`:
  - `apple-app-site-association` (iOS Universal Links + `webcredentials` for native FaceID/TouchID Passkeys on `anny-bre.pages.dev`).
  - `assetlinks.json` (Android App Links + Digital Asset Links for Passkey Credential Manager).
- Add mobile deep-link redirect support (`annie://auth/callback`) to `/auth/google/callback` (strict allowlist of `annie://` + `https://anny-bre.pages.dev`).

### 0.5 Frozen API Contract Export
- Export TypeScript/Zod schemas from `src/core/types.ts` and `web/src/components/ChatCards.tsx` (`UiCard` union) into `docs/api-schema.json` so Rust `serde` structs match 1:1.

---

## 4. Phase 1 — Rust Core Crate (`mobile/rust/annie-core`)

Keep all business logic, networking, caching, and realtime state inside one clean Rust crate so React Native stays thin, fast, and purely visual:

```text
mobile/
  rust/
    annie-core/
      Cargo.toml
      src/
        lib.rs           # UniFFI exports (AnnieClient, SyncResult, UiCard, AgUiEvent)
        api.rs           # reqwest (rustls) HTTP client with auto Bearer refresh
        ws.rs            # tokio-tungstenite /ws client emitting AG-UI lifecycle events
        db.rs            # rusqlite local cache (messages, reminders, autopilot, expenses) + outbox
        crypto.rs        # aes-gcm local payload encryption + zeroize token handling
        models.rs        # serde structs mirroring all 15 UiCard variants & API responses
        commands.rs      # local `/` slash & `#` hashtag autocomplete filter (zero latency)
```

### Recommended Crates
- **HTTP & WebSocket:** `reqwest` (with `rustls-tls`, `json`), `tokio`, `tokio-tungstenite`
- **Local-First DB:** `rusqlite` (`bundled`), `aes-gcm`, `zeroize`
- **Serialization & Bridge:** `serde`, `serde_json`, `uniffi`, `uniffi-bindgen-react-native`
- **Optional On-Device Voice:** `cpal` (or RN `expo-audio`) streaming to `POST /api/voice/transcribe` (`@cf/deepgram/nova-3`), with optional `whisper-rs` later for offline transcription.

### Core Responsibilities of `annie-core`
1. **Instant Cold Start:** Read last 50 messages, active reminders, and Autopilot items from local SQLite in `< 10ms` while delta-syncing in the background.
2. **Offline Outbox:** Queue user messages, digest feedback (`POST /api/digest/feedback`), and approval decisions when offline; flush in order on reconnect.
3. **AG-UI Realtime Stream:** Maintain `/ws` connection to `AnnieUserHub` with exponential backoff, surfacing `RUN_STARTED`, `TOOL_CALL_START`, `RUN_FINISHED`, and `chat_update` callbacks straight to React Native state.

---

## 5. Phase 2 — React Native (Expo Dev Client) UI & Design System

### Design System & Mobile Ergonomics (Strict Continuity with Web)
- **Palette (Dark Monochrome Editorial — Zero AI Slop):**
  - Dominant Canvas (60%): `#0D0E11`
  - Structural Surface (30%): `#14161A` / `#1A1C20`
  - Hairline Borders: `rgba(168, 176, 184, 0.18)`
  - Primary Text / High-Contrast Accent (10%): `#F4F6F8` / `#D6DCE2`
  - Secondary Text (WCAG AA `>= 4.5:1`): `#A8B0B8` (never faint low-contrast grays)
- **Mobile Ergonomics:**
  - Minimum touch targets: **44×44 pt (iOS)** / **48×48 dp (Android)** (`hitSlop` on compact icons).
  - Wrap every screen in `SafeAreaView` / `useSafeAreaInsets`.
  - **Thumb-Zone Bottom Tabs (4 Primary Tabs):** `Chat` · `Autopilot` · `Integrations` · `Monitor` (with `Expenses` & `Devices` accessible inside Autopilot/Integrations sheets).
  - Native haptics (`expo-haptics`) on send, approval confirm, slash command select, and Kill Switch press; GPU-only Reanimated transitions (`transform` + `opacity`) respecting `AccessibilityInfo.isReduceMotionEnabled()`.

### Required Screens & Interactive Components
1. **Chat Screen (Primary):**
   - Inverted `FlashList` of `ChatMessage` rows, Markdown + syntax highlighting + KaTeX/math rendering, animated pixel-cat status indicator while `TOOL_CALL_START` is active, and 1-tap `followUps` chips.
   - **Floating Composer:** Attachment picker (`POST /api/upload-pdf`), mic button (`POST /api/voice/transcribe`), and bottom-sheet autocomplete triggered by typing `/` (all slash commands) or `#` (context & routing tags).
   - **All 15 `UiCard` Renderers** (matching `web/src/components/ChatCards.tsx`):
     1. `connect` (OAuth deep-link CTA)
     2. `calendar` (interactive mini-month + event list)
     3. `emails` (expandable Gmail list + Reply/Star/Search actions)
     4. `briefing` (**QuietPulse 3-tier card**: Tier 1 Critical Decisions, Tier 2 Momentum & Prep with `Snooze 2h` / `Less`, Tier 3 collapsed Ambient Radar + immediate `Restore <section>` footer chips)
     5. `news_prefs` (beat picker grid)
     6. `browser` (screenshot, quarantine warning, **Take Over in Browser** handoff banner with `Finish in Browser` deep link, Watch 5m Cron)
     7. `a2a` (cinema seat map / restaurant booking + dual-consent status)
     8. `watcher` (5m background URL monitor card)
     9. `plan` (multi-week schedule buckets)
     10. `currency` (FX conversion card)
     11. `search` (grounded web sources list)
     12. `email_detail` (full email excerpt + links)
     13. `email_draft` (Approve `YES <id>` / Decline `NO <id>` gate)
     14. `subscriptions` (monthly burn + renewal radar)
     15. `automation` (Autopilot routine card + Maps deep-link)
2. **Autopilot Screen:**
   - Active routines (`GET /api/autopilot`), toggle/run/delete (`POST /api/automations/:id/{toggle,run}`, `DELETE`), Quiet Hours editor (`GET/PUT /api/preferences/quiet-hours`), Peer A2A contacts + **Native Camera QR Scanner** (`expo-camera`) for 1-tap peer pairing, and Expense & Receipt Radar summary (`GET /api/expenses`, `POST /api/expenses/sync-gmail`).
3. **Integrations Screen:**
   - Google OAuth (PKCE via `expo-web-browser` / `ASWebAuthenticationSession`), Apple iCloud / CalDAV (`GET/POST/DELETE /api/caldav`), Home Location (`GET/PUT /api/places`), Vault Keys & Webhooks (`POST/DELETE /api/credentials`), Remote MCP Servers (`GET/POST/DELETE /api/mcp-clients`), Passkey Management, and Telegram/Device Pairing (`POST /api/link-code`, `GET/DELETE /api/devices`).
4. **Monitor & Safety Screen:**
   - Live audit events (`GET /api/events`), SHA-256 hash-chain verifier (`GET /api/runs/:runId/verify`), and prominent **Stop Run** kill switch (`POST /kill/:runId`).

---

## 6. Live Worker API Reference (76 Routes — Grouped by Domain)

Base URL: `https://annie-agent.drawr-edge.workers.dev`

| Domain | Endpoints |
|---|---|
| **Health & Auth** | `GET /health`, `GET /api/me`, `POST /auth/logout`, `GET /auth/google`, `GET /auth/google/callback`, `POST /api/auth/passkey/{register,login}/{options,verify}` |
| **Chat & Voice** | `POST /message`, `GET /api/messages`, `DELETE /api/messages`, `POST /api/upload-pdf`, `POST /api/voice/transcribe`, `POST /api/voice/speak`, `POST /api/voice-escalate`, `GET /ws` |
| **Reminders & QuietPulse** | `GET /api/reminders`, `GET/PUT /api/preferences/quiet-hours`, `GET /api/digest/preferences`, `POST /api/digest/feedback`, `GET /calendar/:tokenFile` |
| **Autopilot & Watchers** | `GET /api/autopilot`, `POST /api/automations/:id/{toggle,run}`, `DELETE /api/automations/:id`, `GET /api/watchers`, `POST /api/watchers/:id/check`, `DELETE /api/watchers/:id` |
| **Integrations & Vault** | `GET /api/connections`, `GET/PUT /api/places`, `POST /api/credentials`, `DELETE /api/credentials/:provider`, `GET/POST/DELETE /api/caldav`, `GET/POST/DELETE /api/mcp-clients`, `POST /api/mcp-clients/:id/call`, `POST /api/link-code`, `GET/DELETE /api/devices` |
| **Expenses** | `GET/POST /api/expenses`, `PUT /api/expenses/budgets`, `POST /api/expenses/sync-gmail` |
| **Peer A2A** | `GET/POST /api/peers`, `DELETE /api/peers/:id`, `POST /api/peers/rotate`, `POST /api/peers/proposals/:id/respond`, `POST /a2a/peer/:handle` |
| **Safety & Audit** | `GET /api/events`, `GET /api/runs/:runId/verify`, `GET /monitor`, `POST /kill/:runId` |

---

## 7. Phased Takeover Execution Plan for the Next Agent

1. **Milestone M0 — Backend Mobile Prep (1–2 PRs on `src/worker.ts`):**
   - Implement `0018_mobile_auth.sql` (Bearer + rotating refresh tokens), `?since=` delta sync cursors, `0019_mobile_push.sql` (FCM/APNs registry), and `public/.well-known/{apple-app-site-association,assetlinks.json}`.
   - Verify with `npx tsc --noEmit`, `npx vitest run`, and `npm run trap`.
2. **Milestone M1 — Rust Core (`mobile/rust/annie-core`):**
   - Scaffold crate, implement `api.rs`, `ws.rs`, `db.rs` (encrypted SQLite + outbox), `models.rs`, and `cargo test` unit tests covering delta sync, token refresh, and AG-UI event parsing.
   - Generate TypeScript/JSI bindings via `uniffi-bindgen-react-native`.
3. **Milestone M2 — React Native App Shell + Chat (`mobile/app/`):**
   - Initialize Expo Dev Client (`expo-router`, NativeWind/StyleSheet tokens matching `#0D0E11`), wire `annie-core`, build Auth (Google PKCE + Passkey) and Chat screen with composer (`/` & `#` sheets) + core `UiCard`s (`briefing`, `search`, `calendar`, `emails`, `browser`, `email_draft`).
4. **Milestone M3 — Full Feature Parity & Native Polish:**
   - Complete remaining `UiCard`s, Autopilot, Integrations (including CalDAV, Home Location, Vault, MCP, Camera QR peer scanner), Monitor/Kill Switch, native push notification actions (`Approve` / `Snooze 2h`), and physical device / simulator E2E verification.
5. **Milestone M4 — Native OS Extensions (Optional Post-MVP):**
   - iOS Live Activities / Dynamic Island for T-30m leave-now countdowns, Android Home Widgets for QuietPulse briefing, and Siri / Google Assistant shortcuts.

---

## 8. Takeover Checklist & Definition of Done

- [ ] Backend Bearer auth works alongside Web cookies with zero regression on `https://anny-bre.pages.dev`.
- [ ] `cargo test` passes in `mobile/rust/annie-core` (offline queue, delta sync, token rotation, serde parsing of all 15 `UiCard`s).
- [ ] Signed-in mobile user sees the exact same messages, Google Calendar, Apple iCloud CalDAV, Gmail, Expenses, Reminders, and Autopilot routines as Web and Telegram.
- [ ] Approval gates (`YES`/`NO`), `ALLOW_PAYMENTS=false` browser handoffs, and Kill Switch (`POST /kill/:runId`) work end-to-end on iOS and Android.
- [ ] All backend unit tests (`npx vitest run`) and Agentware Trap Pack (`npm run trap`, 30/30) remain green.
