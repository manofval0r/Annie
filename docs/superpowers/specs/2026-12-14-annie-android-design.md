# Annie for Android: design

Status: **awaiting approval**. Date: 2026-12-14.
Replaces the UI and toolchain parts of [mobile-handoff-plan.md](../../mobile-handoff-plan.md). Its backend inventory (routes, cards, safety rules) still applies.

## Intent
Annie on a phone that is quick to open, light on memory, mostly Rust underneath, and clearly better to use than the web app. Same account and data as web and Telegram.

## Goals
- Android first. iOS is set aside until the Apple developer fee is worth paying.
- All app logic in Rust; the Kotlin layer only draws screens and talks to Android.
- The six design upgrades below, each checked with real users.

## Non-goals
- iOS, tablets, watch or home-screen widgets in the first release.
- Running a model on the phone.
- Changing how web, Telegram or Discord behave.

## Anti-goals
- Logic duplicated in Kotlin.
- Payments or CAPTCHA solving in the app (`ALLOW_PAYMENTS=false` stays).
- An app that shows something as sent or done when it is not.

## Approaches

| Way | Trade-off |
|---|---|
| Expo screens + Rust core | One set of screens; keeps a JavaScript runtime; the Rust bridge says it is not for production |
| **Native screens + Rust core** (chosen) | No JavaScript runtime, real platform look; iOS screens are extra work later |
| All Rust with Dioxus | Most Rust; young on mobile; Android features still need Kotlin |

Speed and memory gains over Expo have not been measured. Slice 1 records cold start and memory so later slices have a baseline.

## Shape

```text
mobile/
  core/      Rust crate: API, auth refresh, streaming, cache, outbox, models
  android/   Kotlin + Jetpack Compose app
```

- Bridge: UniFFI's Kotlin bindings; `cargo-ndk` builds the native library from Gradle.
- Gradle builds need `mobile/core` only; nothing in `mobile/` depends on `web/`.
- Minimum Android 10 (API 29). Newer features fall back quietly.

### Who does what
| Rust | Kotlin |
|---|---|
| HTTP, token refresh | Screens and navigation |
| Reply streaming and run events | Haptics, notifications, lock screen |
| Encrypted cache, offline outbox | Keystore (holds the token and cache key) |
| Card models and parsing | Google sign-in tab, passkeys, camera |

A card type the app does not know is shown as its plain text, so a new backend card never breaks an old app.

## Design upgrades

Material 3 Expressive as the base, light and dark following the system, the web app's monochrome palette. Each upgrade is a guess about users until tested.

| Upgrade | Behaviour | What to watch in user tests |
|---|---|---|
| Approval card | Docked above the message box; Approve / Decline with haptic; sends the same `YES <id>` / `NO <id>` the backend already accepts | Do people approve the wrong item? Do they read it first? |
| Live step line | One line naming the current step, with Stop (`POST /kill/:runId`) | Do they understand the step names? Do they find Stop? |
| Full-width replies | No bubbles for Annie; follow-up chips below | Is long text comfortable to read? |
| Leave-now countdown | Live Update on Android 16+, ongoing notification below | Is it useful or noise? |
| Honest offline state | "Waiting to send" until the server confirms | Do they retype or resend? |
| Blur on bars only | Android 12+, solid below; never on content | Is bar text readable? |

Tabs: **Chat, Autopilot, Integrations**. Stop lives on the step line; the audit log moves under Integrations.

## Data and failure rules
- Replies stream from `POST /message?stream=1`; run events come from `/ws`.
- Each queued message keeps one `messageId` across retries, so the server ignores repeats.
- An approval is never queued offline. The buttons are disabled with the reason shown.
- Reminders, routines and expenses are refetched whole and replace the cache. A `?since=` cursor alone would keep items deleted elsewhere. Messages sync incrementally, and a cleared history clears the cache.
- Sign-out removes the token and the cache.

## Backend work needed first
1. Require a signed-in caller on routes that act for a user (see Open risk).
2. Phone sign-in: Google in a browser tab, returning a one-time code to `annie://auth/callback`, exchanged for a short access token and a rotating refresh token.
3. Accept `Authorization: Bearer` alongside the web cookie, including on `/ws`.
4. Push registration and delivery through Firebase Cloud Messaging (needs a free Firebase project).

## Open risk
Read from the code, not tested against the live server: `POST /message` accepts a `channel` and `senderId` from a caller with no session, and resolves them to the linked user. Someone who knows a linked chat ID could act as that user. This must be fixed before the app ships.

## Testing and builds
- Daily: phone over USB or wireless debugging, installed from Android Studio. Live Edit applies Compose changes without reinstalling; Rust changes rebuild the app. There is no Expo Go style scan-and-open.
- Rust: `cargo test` for sync, outbox, token refresh, card parsing.
- UI: Compose tests for approval, offline and Stop.
- Builds: Gradle on this PC produces a signed APK. Testers get it through Firebase App Distribution. EAS is not used.
- Google's developer verification affects sideloaded APKs in some countries now and globally in 2027; register before handing builds to testers.

## Build order (one PR or more each, commit every working step)
1. Toolchain: Rust, a screen on a real phone calling into Rust, baseline measurements.
2. Backend: close the open risk, then phone sign-in and Bearer.
3. Rust core: sign-in, messages, encrypted cache.
4. Chat screen with streaming.
5. Live step line and Stop.
6. Approval card.
7. Offline outbox.
8. Remaining cards, Autopilot, Integrations.
9. Push and the countdown.
10. User testing round, fixes, first release.

## Left to the builder
Module layout inside `core/` and `android/`, library choices not named here, exact spacing and motion.
