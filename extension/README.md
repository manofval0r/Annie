# Annie Session Bridge (Chrome Extension)

Syncs an already signed-in site session (including `HttpOnly` cookies and "Continue with Google" logins) from your real Chrome tab into Annie's AES-256-GCM encrypted vault — so Annie's cloud browser stays signed in across **Web, Telegram, and Discord**.

## Install in 30 Seconds (Load Unpacked)

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the **Annie** extension icon, click **Pair Phone** on [anny-bre.pages.dev](https://anny-bre.pages.dev) to get a `LINK-XXXXXX` code, and paste it once to pair.

## Security Guardrails

- **Deny-by-default:** Only reads cookies for the single active tab when you explicitly click **Sync to Annie**.
- **Master IdP & Payment Blocklist:** Refuses to sync `accounts.google.com`, `login.microsoftonline.com`, `okta.com`, `auth0.com`, `appleid.apple.com`, `paypal.com`, and `stripe.com`.
- **Encrypted at Rest:** Cookies are encrypted with AES-256-GCM in D1 and never enter any LLM prompt.
