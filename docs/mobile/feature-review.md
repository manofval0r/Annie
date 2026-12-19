# Annie feature review and plan additions

Status: proposal. Nothing here is built. Each item needs your go-ahead before work starts.

## 1. New asks (from the latest round of requests)

| # | Ask | Plain meaning | Status |
|---|-----|---------------|--------|
| A1 | Voice notes Annie understands and acts on | You speak, Annie turns the speech into text, then runs the same agent path as typed chat. Anything that sends, pays or orders waits for your yes. | Planned |
| A2 | Print and post a letter | Annie writes a letter as a PDF, prints it, and can post it to a recipient. Posting costs money, so each letter needs your confirmation with the cost and address shown first. | Planned, needs a postal provider and a recipient address |
| A3 | Phone calls to order things | Annie calls a shop for you and records the call. Start with a drafted order and script that you approve. Live calls come later. | Planned, later |
| A4 | Notification filter | You pick which apps Annie may read notifications from. Filtering happens on the phone. | Planned, check Google Play policy first |
| A5 | WhatsApp | Waiting on the Meta test-number fix. The phone-notification route (A4) may cover personal chats without WhatsApp's business API. | Waiting |
| A6 | High-grade PDFs that pass ATS | Letters and CVs need real text, clean layout, and proper fonts so applicant tracking systems can read them. | Planned, see section 2 |
| A7 | Ask for what Annie lacks | When Annie cannot do something, it first checks whether a connector or permission could make it possible. If one exists, Annie asks you to connect it and then carries on. It only says "can't" when nothing can do it. | Planned, see section 3 |

## 2. PDF choice: LaTeX or Typst

- **LaTeX** typesets very well, but it needs a full TeX install. That is heavy to run inside a Cloudflare Worker, which cannot run a TeX binary. It would need a separate render service.
- **Typst** (Apache-2.0) gives LaTeX-quality output, is much lighter, and has a WebAssembly build that can run in the Worker.
- **Recommendation:** Typst. Keep real text in the PDF (no scanned images), embed fonts, and tag the PDF structure. That is what makes ATS parsing work. Check the licence of each font before use; open-source fonts such as those under the SIL Open Font License are safe.

## 3. Capability requests (A7) in detail

- Annie keeps a list of what each integration unlocks (for example, Gmail unlocks receipt search; a printer route unlocks printing).
- When a request needs something missing, Annie answers: "I can't do that yet. Connecting X would let me. Connect it?" The button starts the normal consent flow.
- Permissions are asked one at a time, in plain words, with what each one allows. Nothing is granted silently.
- Only when no connector can make it possible does Annie say it cannot do the task.

## 4. Gap-bridging ideas (new, from several viewpoints)

**As the busy user**
1. **Daily "what's on my plate" card** that merges deadlines from Gmail, the calendar and A4 notifications, ranked by due date. Free, uses data already in Annie.
2. **Reply drafts you approve in one tap.** Annie drafts replies to the messages that need one; you tap send. Sending stays a confirmed action.

**As someone who worries about privacy**
3. **On-device notification filter** (A4) with a per-app allowlist and a "forget" button that clears what was read. Nothing leaves the phone unless you act.
4. **Audit log of every action Annie took** (sent, printed, posted, called), with what it cost. Makes trust easier.

**As someone who needs documents**
5. **Document templates** (CV, cover letter, invoice, formal letter) in Typst, with an ATS check that reads the PDF back and flags layout problems.
6. **Receipt and expense capture** from photos, linked to the existing Money view.

**As a recipient or third party**
7. **Consent notice for recorded calls** (A3): the call opens with a clear AI disclosure and asks the other side to agree to the recording before any details are shared.

**As the team building Annie**
8. **Connector health panel** that shows which integrations are connected, expired, or failing, so A7 requests are grounded in real status.

## 5. Legal and cost notes

- Reading notifications: Android requires the user to switch on notification access. Google Play treats this as sensitive, so the app must state the use and meet the declaration rules. Current policy text still needs to be checked before building.
- Posting letters and placing calls use paid providers. Each use needs confirmation.
- Recording calls needs consent from everyone on the line in many places, and an AI caller must say so.
- WhatsApp: personal chats through unofficial routes break the service's terms. The only supported routes are the business API and notifications on your own phone.

## 6. Open questions for you

- Which postal provider, if any, do you want for A2? Each letter costs money.
- Should A3 start with an approved script only, or do you want live calls in the first version?
- Keep Typst for PDFs, or do you want a LaTeX render service anyway?
