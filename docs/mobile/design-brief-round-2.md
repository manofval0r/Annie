# Design brief, round 2: the real website and the new features

For the design session. Work on the real site, `web/src`, not the mockup. Keep every rule in `docs/mobile/ui-rules.md` (corner formula 18 / 10 / round, the cat badge, one idea per screen, Nunito, motion that means something). Pick the principles that suit each piece below. Show us something we did not think to ask for.

Branch to start from: `build/test-apk` (it has your first design merged plus all the work below). Server is live. The web app builds from `web/` (React, Tailwind 4, Vite).

## 1. First job: the top bar on the website

Today the web has a heavy sidebar header and a busy top area. Make it light:

- Strip the bar away. Nothing fixed across the top.
- A floating pill, like the app's `TopPill`: a menu button (opens the chat drawer / topics) and a second floating pill for Settings. Both float over the content and keep out of the way of the page.
- Annie's mark and the command search (Ctrl K) live in the menu, not in a bar.
- It has to work at phone width too (the site is used on phones), dark and light.
- Where it touches the rail on wide screens, decide whether the rail stays or folds into the menu. Your call, tell us why.

## 2. New things that need a designed home

Each row says where it lives today (working but plain) and what is needed. All of it works already; this is look, motion and feel.

| Feature | Where | What the design must decide |
|---|---|---|
| Subject groups (the server names each topic: "Weather", "Cinema booking", "Mail") | App drawer dial and headings (done once). Web: plain chips above the chat | The website's version of the dial and drawer, group colours that stay the same per subject, a calm "Just chatting" fold |
| Weather card | App and web: a plain card with the figure | The living scene from the mockup, as a real component, with the server's fields (place, tempC, rainProbability, summary, uvIndex, airNote) |
| Website booking card (`web_booking`) | App and web: a list of steps and an "Open pay page" button | A card that shows Annie working through a cinema's site: steps ticking off, the moment she stops and asks, the pay moment. She never pays: the person does, on the cinema's own page. Make that line obvious and reassuring |
| Demo booking notice (`a2a` with `simulated`) | Plain banner | A clear "nothing was booked" look that is not alarming |
| Page watcher (was / now / last checked) | Plain text lines | A "price dropped" moment: before and after side by side, when it was checked |
| Photos and files in the composer | App: chips above the box. Web: a paperclip | Previews, the 4-file limit, camera on phones, a "reading your photo" state |
| Update progress and restart prompt (app) | A bar with a fill and a dialog, functional | A design that fits: Annie busy while it downloads, a proper "Restart to finish" moment |
| Clear with Undo (5 seconds) | A snackbar | A nicer countdown that shows the time left |
| Delete my account, Download my data | Plain buttons and a system dialog | A calm, serious page in Settings. Confirm by typing, say exactly what goes |
| Quiet hours and brief sections | A form inside Autopilot | A proper Settings section: a 24-hour dial for the quiet window, and toggles for the brief |
| Empty chat suggestions (`/api/suggestions`) | Same chips as before | Suggestions that change with what is connected (calendar, mail, and so on) |
| Roaming small Annie (app) | A cat that slides along the top every 13 seconds | The real behaviour from `roam.js`: climbing, looking about, resting |
| Light theme on the web | Not there (dark only) | A full light theme. The web uses fixed dark colours in `App.tsx`, so this needs tokens first |
| Activity and Devices pages (web) | Monitor and Devices exist, plain | The mockup's versions |

## 3. What we need back

1. The floating top bar and the menu, on the real site, first. Ship it as a PR from your own branch.
2. A short list of tokens (colours, radii, motion) the web should read from one place, so a light theme is a change in one file.
3. Then the rows above, in the order you think matters most. For each: a component in `web/src` or `mobile/android` where it fits, or a precise spec where we must build it.

Tell us which of these you would cut or change, and what we should add.

## Notes

- Do not merge or deploy. Open PRs and say what to check.
- The server fields are in `docs/mobile/server-fields.md`.
- Keep colour contrast at AA in both themes, and keep touch targets 44 px or more.
