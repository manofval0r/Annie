# Android against the mockup: what is still different

Compared by reading the app's code against the mockup pictures. No phone or emulator was used.

| Item | Rank | Server or core work |
|---|---|---|
| Sign-in screen still shows the pixel cat | **Must** (built) | None |
| Quiet-hours dial in Settings | **Must** (built) | None: saves through the existing quiet-hours form |
| Daily brief chips in Settings | **Must** (built) | None: the existing mute and unmute actions |
| Cat-eared status badges | **Must** (built, on the Integrations blocks) | None |
| Chat cards (weather, brief, reminder, approval, calendar, currency) | **Must** | Yes. `POST /api/chat` replies (and `GET /api/messages`) need `card: { type, data }` beside the text, and core needs a typed `Card` on `Message`. Data per type: weather `{place, tempC, condition, advice, hours[]}`; brief `{date, events[], holiday?, unread, spent}`; reminder `{id, title, at}`; approval `{id, to, subject, body}`; calendar `{days:[{date, events[]}]}`; currency `{from, to, amount, rate, source}` |
| Money budget card ("$77.50 left of $120") | Should | Core only. `GET /api/expenses` already returns `budgets`, but the month section needs `left` and `limit` totals, and each category's share |
| Export everything row | Should | Core only. `GET /api/export` exists; core needs a call that returns the file's text so the app can share it |
| Chat menu filter chips (All, Calendar, Mail, Briefs, General) | Should | None. Search, export, copy, fold, new and clear are already there |
| "This phone gets alerts" row in Settings | Should | Core: typed `alerts: bool` on the current device |
| Money coin | Could | None |
| Passkey row | Could | Routes exist (`/api/auth/passkey/*`); needs a core call and Android Credential Manager |
| "Check for updates" button under the version | Could | None |
| Annie walking between Integrations blocks | Could | None. She already roams the chat |
| 3D field behind the Autopilot panel | Could | None. A gradient, sun and still Annie stand in; a live 3D scene costs battery and app size |
| "Ask before sending: Always" row | Won't | It is always on; a row that cannot change adds nothing |
| Link Discord card beside Telegram | Won't | There is no Discord chat linking, only alerts |
