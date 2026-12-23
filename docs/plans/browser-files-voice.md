# Browser agent, files, lists and voice (23 Dec 2026)

## What the browser review found

| # | Problem | State |
| --- | --- | --- |
| 1 | The browser stopped at every sign-in page before using the login the person approved, so saved logins never worked | fixed |
| 2 | Nothing asked before pressing "Cancel membership", "Delete account" or "Accept offer" | fixed: one yes covers one kind of press, on one site, for one run |
| 3 | `<input type=submit value="Pay now">` was read as a text box, so the payment stop missed it | fixed |
| 4 | Typing with Enter sent a form without asking | fixed, search boxes excepted |
| 5 | Signed in, a page could send the browser to another site | fixed: it stays on the login's site |
| 6 | A wrong password could be tried until the account locked | fixed: one try |
| 7 | A site showing the password back would have shown it to the model | fixed: removed before the model reads it |
| 8 | "Protected by reCAPTCHA" and any "Buy now" stopped the whole task | fixed |
| 9 | Scrolling showed the same first 40 links; new tabs were lost; typing added to what was in a box | fixed |
| 10 | Approving a form had no "yes" | fixed |

Payments stay blocked, whatever the person says yes to.

## Next, in order

1. **Take over the browser. Built 23 Dec 2026.** At a sign-in, one-time code, CAPTCHA or payment, a signed-in person gets a private link (`/api/browser/<code>`), does their part in Annie's browser, and says "I'm done". The link lasts 5 minutes, works for one open browser each, and 3 are allowed a day because the free plan has 10 browser minutes a day for everyone together. Anyone holding the link can use that browser until then, so it is never logged and is stored encrypted. Annie is disconnected while the person types, and field contents are hidden from her afterwards.
2. **Pages inside pages (iframes). Built 23 Dec 2026.** She reads and uses the two largest ones on show, such as a seat map. Adverts, robot checks, card forms and hidden frames are left alone. While signed in, only frames from that same site count. A sign-in, code or card field inside one stops her as it would on the page itself.
3. A second look at each risky step by a separate check that never reads the page, as Chrome does.

## Open source

- `@cloudflare/puppeteer` (Apache 2.0): in use.
- browser-use, Stagehand (both MIT): need a server or paid browsers; we take the ideas (placeholders for secrets, sites allowed per secret), not the code.
- CameraX (Apache 2.0): the camera in the attachment drawer.
- Android SpeechRecognizer and TextToSpeech: part of the phone, so no bridge or model is needed.
- sherpa-onnx (Apache 2.0): backup for phones without a speech service. Adds a large model download, so not now.

## Lists

Annie's own lists by default, shown as a to-do card. Google Tasks only for people who connect it. If Google cannot be reached, new items are kept here and move over at the next try. Connecting asks Google for Tasks only, so ordinary sign-in does not change. Google Keep has no API for personal accounts.
