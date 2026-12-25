# Accounts, passwords and admin

Asked by the owner on 2026-12-20. **Planned only, and set aside by the owner on 2026-12-20.** For email: a domain soon, or Brevo until then (check first that its free tier delivers from a sender without our own domain).

## Where it stands

- Sign-in is "Continue with Google" or "without signing in". There are no passwords and no email sign-in.
- The only special right is an `owner` flag in `user_plans`. It shows the waitlist, on web and app. There is no admin panel.
- Both of the owner's accounts carry the flag today. The server has passkey routes (`src/core/passkey.ts`).

## What was asked for

1. A sign-in page with **Continue with email** (and password) beside Google and guest.
2. People who come in with Google are then asked to set a password, on the "What should I call you?" screen with a few more fields.
3. Only `apexheightgames.valor@gmail.com` becomes admin. The other account stops being an owner.
4. An admin panel on web and app, later perhaps Telegram.

## Gaps filled (proposals, to confirm before building)

**Accounts**
- One account per email. Google and email sign-in with the same address reach the same account.
- A password is only set on a proven address: after Google sign-in, or after clicking an emailed code. Without this, someone could register your address first and take the account.
- "Forgot password" and email codes need a way to send email. Free senders generally need a domain we own; Annie has none (`pages.dev`). **This is the main blocker for email sign-up.** Until it is solved: Google creates accounts, and email and password only signs in to them.
- Passwords are stored with scrypt (built in through `nodejs_compat`), one salt each. Workers limits PBKDF2 to 100,000 rounds, too few.
- At least 10 characters, checked against common passwords. Five wrong tries pause sign-in for a while.
- Changing a password signs out other devices. Account deletion removes the password.
- The extra step stays skippable, so Google users are never locked out.

**Admin**
- A server-side `admin` role, checked on every admin route. Screens only hide buttons.
- Granted in the database, never from the app. Needs a verified address.
- Sensitive actions ask for the password or passkey again, and are written to the audit log.
- First version: waitlist, users and their plans, usage totals, recent errors. No reading other people's chats.
- Telegram: only a linked admin account, and read-only at first.

## Order of work

| Step | What | Who |
|---|---|---|
| 1 | Password storage, sign-in routes, rate limit, tests | main session |
| 2 | Sign-in page and the extra fields, web and Android, all screen sizes | design session |
| 3 | Admin role and admin routes; move owner rights to one account | main session |
| 4 | Admin panel screens, web and Android | design session |
| 5 | Email codes and password reset, once a sender and domain exist | main session |
| 6 | Admin commands on Telegram | main session |

## Questions for the owner

- Are you willing to buy a domain so Annie can send email?
- What extra fields do you want beside name and password?
