# Items Requiring Your Input (Remaining Checklist)

> **Live Production URL:** https://anny-bre.pages.dev  
> **Code Freeze:** Nov 30, 2026, 18:00 UTC

## Already Done & Live
- [x] **Cloudflare Workers + D1 + Pages Deploy:** Live at https://anny-bre.pages.dev (D1 `annie-db` + 5-min Cron active)
- [x] **Hybrid LLM Brain:** `GROQ_API_KEY` (`openai/gpt-oss-20b`) + `GEMINI_API_KEY` (`gemini-3.1-flash-lite`) verified live & pushed to Cloudflare
- [x] **Telegram Bot (`@nianniebot`):** Live webhook registered on Cloudflare & sharing the unified D1 vault
- [x] **Vault Encryption (`ENCRYPTION_KEY`) & Webhook Secret (`TELEGRAM_WEBHOOK_SECRET`):** Generated & pushed to Cloudflare

---

## Remaining Items For You to Knock Off

### 1. Google OAuth — Live Gmail, Calendar & Search Console (5 min, High Impact)
1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Library** → enable **Gmail API**, **Google Calendar API**, and **Google Search Console API**.
2. Go to **APIs & Services → OAuth consent screen** → add your Gmail address under **Test users**.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID (Web application)** and add **both** redirect URIs:
   - `https://anny-bre.pages.dev/auth/google/callback`
   - `http://localhost:3000/auth/google/callback`
4. Paste `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=` into your local `.env`, then tell Antigravity to push them to Cloudflare (`wrangler secret bulk`).

### 2. Treg `$20` Hackathon Credits (Optional — Partner Challenge)
- Check your email for your `treg.to` token.
- Paste `TREG_TOKEN=` into `.env` and tell Antigravity to push it to Cloudflare.

### 3. Optional Extra Accelerators (Only If You Want Them Live)
- **GitHub Private Repos:** Public repos already work with zero keys; add a read-only `GITHUB_TOKEN=` to `.env` for private repos.
- **Phone Push (`ntfy.sh`):** Pick any unique topic name for `NTFY_TOPIC=` in `.env`, install the free `ntfy` app on your phone, and subscribe to that topic.
- **Annie MCP Server (`POST /mcp`):** Pick any secret string for `ANNIE_MCP_TOKEN=` if you want Claude Desktop / Cursor to query Annie.
- **Telnyx Voice Calls:** Optional `TELNYX_API_KEY=` + `TELNYX_FROM_NUMBER=+1...` (Browser Web Speech already works with zero keys).

### 4. Final Demo Video & Hackathon Submission (Before Nov 30, 18:00 UTC)
1. **Live Test:** Click **Enable Sandbox** or **Connect Google** on https://anny-bre.pages.dev, send your `LINK-XXXXXX` code to `@nianniebot` on Telegram, and verify both share your account.
2. **Record ≤3 Min Unlisted YouTube Video:** Follow `demo/script.md` (Hero reminder → T-30m proactive OSRM/weather alert → Integrations/Telegram pairing → Live Monitor Trap Pack quarantine & SHA-256 Verify Hash Chain → Kill Switch).
3. **Submit Agentware Form:** Repo `https://github.com/manofval0r/Annie`, Live URL `https://anny-bre.pages.dev`, Track `Life Admin`, Partner Challenges `Treg` & `Graphify`.
