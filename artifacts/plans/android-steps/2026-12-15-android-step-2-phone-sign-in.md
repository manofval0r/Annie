# Android step 2: phone sign-in (backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Android app can sign in with Google, stay signed in, and call every route the web app calls.

**Architecture:** The app opens `/auth/google` in a browser tab with a PKCE challenge. The existing callback then returns a one-time code to `annie://auth/callback` instead of setting a cookie. `POST /auth/token` swaps the code for a 15-minute signed access token and a rotating refresh token. Routes read the caller from that token or, as today, the cookie.

**Tech Stack:** Cloudflare Worker, Hono, D1, `node:crypto`, Vitest. No new dependencies.

**Spec:** [Annie for Android design](../specs/2026-12-14-annie-android-design.md), "Backend work needed first" items 2 and 3.

## Global Constraints
- Web, Telegram and Discord sign-in behave exactly as before.
- Codes and refresh tokens are never stored in plain text.
- New migration uses `IF NOT EXISTS` and is applied with `wrangler d1 execute`, before the Worker that needs it.
- Not in scope: the Node server (`src/app.ts`), which has no web sign-in, and the app side (step 3).

## Contract

| Call | Result |
|---|---|
| `GET /auth/google?client=android&code_challenge=<43 chars, S256>` | Redirect to Google. Bad challenge: 400 |
| Callback, success | Redirect to `annie://auth/callback?code=<one-time code>`; no cookie set |
| Callback, cancelled or failed | Redirect to `annie://auth/callback?error=cancelled` or `error=failed` |
| `POST /auth/token` `{grant_type:"authorization_code", code, code_verifier}` | `{access_token, token_type:"Bearer", expires_in:900, refresh_token, user:{id,name,email}}` |
| `POST /auth/token` `{grant_type:"refresh_token", refresh_token}` | Same shape |
| Either, refused | 400 `{error:"invalid_grant"}`: sign in again |
| `POST /auth/token/revoke` `{refresh_token}` | `{ok:true}` always |
| Any route with an expired or bad `Bearer annie_at.…` | 401 `{error:"invalid_token"}`: refresh, then retry |

## Decisions
- **PKCE.** Another app can register `annie://`. Without the verifier, a stolen code is useless.
- **A bad app token is a 401, never a guest.** Falling back to a guest would send the person's messages to an empty account and look like it worked.
- **No Google identity, no app sign-in.** The web flow carries on with a guest account if Google's profile call fails. The app flow stops with `error=failed`.
- **Lost replies.** If the phone never receives a new refresh token, the old one returns the same new token again for 2 minutes. Used later than that, it counts as stolen and ends that phone's session.
- **Signing out** ends the refresh token at once. An access token already issued works until it expires, at most 15 minutes.
- Sessions last 60 days from last use.

## Review Focus
- A code or state used twice, or at the same time by two callers: exactly one succeeds.
- An access token used as a cookie, or a cookie as an access token: refused.
- A refresh reply lost on a bad connection: the retry works.
- An operator secret, MCP token or extension token in `Authorization`: unaffected.
- Cancelling on Google's page: the app gets `error=cancelled`, not a page of JSON.

## Tasks

### Task 1: Token functions
**Files:** Create `src/core/app-auth.ts`, `migrations/0018_app_sessions.sql`; modify `src/core/session.ts`; test `tests/unit/app-auth.test.ts`.

**Produces:** `signAccessToken(userId, nowMs?)`, `verifyAccessToken(token, nowMs?)`, `appTokenFromHeader(authorization)`, `isPkceChallenge(v)`, `createLoginCode(db, userId, challenge, nowMs?)`, `redeemLoginCode(db, code, verifier, nowMs?)`, `refreshAppSession(db, refreshToken, nowMs?)`, `revokeAppSession(db, refreshToken)`.

- [ ] Tests: token kinds don't mix; expiry; tampering; code single use, wrong verifier, expiry; rotation, retry within 2 minutes, reuse after it ends the session; revoke; forged token can't end a session.
- [ ] Watch them fail, implement, watch them pass, commit.

### Task 2: Routes
**Files:** Modify `src/worker.ts`; test `tests/unit/worker-app-auth.test.ts`.

**Consumes:** everything Task 1 produces.

- [ ] Tests: full sign-in through a stubbed Google; cancel; failed profile call; bad challenge; state reuse; Bearer on `/api/me`, `/message`, `/api/messages` and `/ws`; bad Bearer is 401; web sign-in still sets its cookie.
- [ ] Watch them fail, implement, watch them pass, commit.

### Task 3: Checks and release notes
- [ ] `npx tsc --noEmit` clean and `npx vitest run` green.
- [ ] Open the PR. It says the migration goes first, then the Worker.
