# Annie — 3-Minute Demo Video Runbook (Agentware 2026)

**Target length:** `2:40 – 2:55` (strictly ≤ 3:00, unlisted YouTube link)  
**Live URL:** `https://anny-bre.pages.dev` (Cloudflare Pages + Workers + D1 + Browser Run + 5-min Cron)  
**Live Channels:** Web PWA · Telegram (`@nianniebot`) · Discord (`/annie`) · Chrome Session Bridge (`extension/`)

---

## Pre-Recording Checklist (2 Minutes Before Hit Record)

1. Open `https://anny-bre.pages.dev` in Chrome (signed into Google so Gmail & Calendar are live).
2. Have **Telegram** (`@nianniebot`) or **Discord** (`/annie`) open in a small side window or phone mirror.
3. Have a terminal ready in `c:\CD STF\Annie` (for the 15-second `npm run trap` / `npm run replay` close).
4. Optional: load `extension/` via `chrome://extensions` (Load unpacked) if you want to flash the 1-click **Annie Session Bridge** popup.

---

## Shot-by-Shot Script (2:50 Total)

| Time | Beat & Rubric Hit | Exact Action / Prompt | What to Say (Voiceover) |
|---|---|---|---|
| **0:00 – 0:20** | **Hook & Cross-Channel Vault** *(Engineering 15%)* | Show `https://anny-bre.pages.dev`. Click **Integrations**, point to **Google Connected** + **Built Into Annie**, then click **Pair Phone** (shows Telegram auto-expand + pulse + `LINK-XXXXXX`). | *"Meet Annie — a text-first Life Admin agent running live on Cloudflare Workers, D1, and Headless Chromium. Connect Google once on the web, pair Telegram or Discord with a single-use code, and every channel shares one AES-256-GCM encrypted vault and one synced timeline."* |
| **0:20 – 0:55** | **Real Life Admin + Interactive Monthly Calendar** *(Usefulness 25%)* | In **Chat**, send: `check events, plan my month` → click a day with a dot on the **Monthly Calendar Widget**.<br>Then send: `any birthdays this week?` (clean 1-sentence answer, no giant card).<br>Then send: `Convert $250 to NGN` (instant live Currency card). | *"Annie picks the right tool and UI for the job. Ask to plan your month and it reads 30 days of live Google Calendar events into an interactive calendar widget. Ask a quick question like 'any birthdays this week?' and it answers in one line without cluttering your screen — plus zero-key tools like live 160-currency exchange."* |
| **0:55 – 1:25** | **Real Background Headless Browser + Cron Watcher** *(Autonomy 30%)* | Send: `Browse https://news.ycombinator.com` → show the **real Headless Chromium screenshot** inline in Chat.<br>Click **Watch in background (5m Cron)** (or show **Sign In & Save Session** on a gated site + `extension/`). | *"Annie controls real headless Chromium in the background on Cloudflare Browser Run, strips any page-level prompt injections, and returns a live screenshot. With one click, you can turn any page into a 5-minute Cron watcher — or sync a signed-in tab via our open-source Chrome extension."* |
| **1:25 – 1:55** | **Agent-to-Agent (A2A v1.0) + Policy Approval Gate** *(Autonomy 30% + Safety +1)* | Send: `Check available seats for Dune tonight and hold 2 tickets` → point to the **A2A v1.0 transcript** (Discovery → Seat Map → Calendar Conflict Check → Hold) and the **24-seat grid**.<br>Click **Confirm (`YES apr-xxxx`)** → shows live `TKT-XXXXXX` confirmation. | *"For bookings, Annie speaks the Linux Foundation A2A v1.0 protocol. It discovers the Cinema Agent's `agent.json`, checks your real calendar for conflicts, holds center seats, and pauses at our code-enforced policy gate until you tap a single-use YES approval."* |
| **1:55 – 2:20** | **Proactive T-30m Heartbeat + Cross-Platform Sync** *(Autonomy 30%)* | Open **Telegram (`@nianniebot`)** or **Discord (`/annie`)** and send: `Brief me for today` (or `Remind me to go to school Tuesday 6pm`).<br>Switch to **Reminders** on Web → click **Run T-30m Check Now** (live OSRM walking ETA + Open-Meteo weather). | *"Everything works identically from Telegram and Discord and syncs straight back to Web. Five-minute Cron wakes up 30 minutes before you leave with live OSRM walking ETA and Open-Meteo weather."* |
| **2:20 – 2:45** | **Safety Bonus (+4/4): Guardrails, Monitor, Kill Switch & Hash Chain** *(Reliability 20% + Safety +4)* | Switch to **Monitor** tab → click **Test Safety Guard** (shows hostile prompt-injection quarantine + `ALLOW_PAYMENTS=false`), click **Stop Run** (instant `AbortController` kill switch), and click **Verify Hash Chain** (`Chain valid: true`). | *"All four Safety Bonus pillars are enforced in code: prompt-injection quarantine and payment blocks, a live Activity & Safety monitor, an instant AbortController kill switch, and a tamper-evident SHA-256 hash chain."* |
| **2:45 – 2:55** | **Close: Trap Pack 30/30 & Zero-Key Judge Setup** | Flash terminal showing `npm test` (**75/75 passed**) and `npm run trap` (**30/30 Trap Pack passed**). | *"30 out of 30 on the Agentware Trap Pack, 75 unit tests, MIT licensed, and zero paid keys needed to run locally. Thanks for watching!"* |

---

## Backup Prompts (If Any External Site Is Slow)

* **Deep Gmail Search:** `check my unread emails for jobs` → click **Read full email** on any item.
* **A2A Restaurant Negotiation:** `Book a table for 2 tonight` → shows Osteria Bistro A2A transcript + slots + `YES apr-xxxx`.
* **Stop Cron Watcher:** `cancel cron, dont watch it` → immediately stops active D1 background watchers.
