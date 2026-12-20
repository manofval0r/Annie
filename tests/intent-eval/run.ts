/**
 * How well does the real model pick the tool? Each case grew from a message Annie got wrong, or from
 * a way the same thing could be said. Needs GROQ_API_KEY; paced for the free tier.
 *   npx tsx tests/intent-eval/run.ts
 */
import { parseIntent } from "../../src/llm/provider.js";

type Turn = { role: "user" | "assistant"; text: string };
type Case = [text: string, want: string, history?: Turn[]];

const films: Turn[] = [
  { role: "user", text: "Any good movies coming out soon?" },
  { role: "assistant", text: "Opening soon: 1. Avengers: Doomsday (Dec 18). 2. Dune: Part Three (Dec 18). 3. The Angry Birds Movie 3 (Dec 23)." },
];
const email: Turn[] = [
  { role: "user", text: "Check my unread emails" },
  { role: "assistant", text: "You have 6 unread emails. Most recent is from Exa Team: Which Exa search should you use?" },
];
const show: Turn[] = [
  { role: "user", text: "Check showtimes for the second one" },
  { role: "assistant", text: "Dune: Part Three showtimes (Dec 18): Alabaster 11:15 AM, 02:45 PM." },
];
const cinema: Turn[] = [
  { role: "user", text: "any way you can check cinemas in nigeria?" },
  { role: "assistant", text: "Chains include Silverbird Cinemas, Genesis Deluxe, FilmHouse." },
];

const CASES: Case[] = [
  // small talk
  ["great", "help", email], ["okay", "help", show], ["Sup", "help"], ["lol that's not what I meant", "help", films],
  ["thanks, you're a star", "help"], ["No idea", "help", films], ["hmm", "help", email],
  // mail
  ["recent emails?", "gmail_check"], ["email summary", "gmail_check", email], ["Read the full email about Which Exa search should you use?", "gmail_check", email],
  ["Tell me about exa and what the email is about", "gmail_check", email], ["what did they say?", "gmail_check", email], ["anything from my boss today", "gmail_check"],
  ["reply that I'll look at it tomorrow", "gmail_action", email],
  // calendar and reminders
  ["what does the calendar look like?", "calendar_list"], ["am I free friday afternoon", "calendar_list"], ["Remind me of this on the 18th", "schedule_reminder", show],
  ["On the 18th not tomorrow", "schedule_reminder", show], ["no, make it 7pm", "schedule_reminder", show], ["cancel that reminder", "delete_reminder", show],
  // films, venues, the web
  ["so, any new movies coming up?", "web_search"], ["any movies out now available in theaters?", "web_search"], ["Any good movies coming soon? That i can watch in theater?", "web_search"],
  ["whats on this weekend", "web_search", films], ["check the silverbird website, i think I saw some tickets for an advanced screening, what does that mean?", "browse_web", cinema],
  ["okay, do it, open the silverbird site, look for avengers doomsday and check if there are tickets for it", "browse_web", cinema],
  ["try avengers: doomsday", "browse_web", cinema], ["what does advanced screening mean", "help", cinema],
  ["Check showtimes for the second one", "web_search", films], ["hold 2 tickets for Dune tonight", "book_venue", films], ["book me two tickets to doomsday are there any free seats?", "book_venue"],
  ["a table for four on Saturday night", "book_venue"],
  // watching
  ["Watch https://news.ycombinator.com/ for changes", "watch_url"], ["any update on ycombinator?", "watch_url"], ["hows the site you are watching?", "watch_url"], ["stop watching it", "watch_url"],
  ["browse for https://news.ycombinator.com", "browse_web"],
  // everyday asks
  ["Brief me for today", "daily_briefing"], ["what's my day like", "daily_briefing"], ["Whats the weather like?", "web_search"], ["In lagos", "web_search", [{ role: "user", text: "Whats the weather like?" }, { role: "assistant", text: "Tell me the city." }]],
  ["should I carry an umbrella", "web_search"], ["how much is 50 dollars in naira", "currency_convert"], ["find me a pharmacy near me", "nearby_places"],
  ["remember that I prefer evening shows", "remember_note"], ["what did I tell you about films?", "recall_memory"], ["every weekday at 8 remind me to stand up", "manage_automation"],
  // how people really type
  ["wats in my inbx", "gmail_check"], ["pls remind me 2morow 9am call mum", "schedule_reminder"], ["abeg check if rain go fall today", "web_search"],
];

const now = new Date("2026-12-14T10:00:00Z");
const watcher = { id: "wt-1", url: "https://news.ycombinator.com/", label: "Hacker News" };
const only = process.argv.slice(2);
let right = 0;
const wrong: string[] = [];
const cases = only.length ? CASES.filter(([t]) => only.some((o) => t.includes(o))) : CASES;
for (const [text, want, history] of cases) {
  let got = "";
  for (let tries = 0; tries < 4; tries++) {
    const r = await parseIntent(text, undefined, now, { history, timeZone: "Africa/Lagos", currentDate: "2026-12-14", location: "Lagos, Nigeria", activeWatchers: [watcher] });
    got = r.intent;
    if (r.meta?.failover) await new Promise((s) => setTimeout(s, 31_000));
    else break;
    got = `${r.intent} (no model)`;
  }
  if (got === want) right++;
  else wrong.push(`${JSON.stringify(text.slice(0, 60))} wanted ${want}, got ${got}`);
  await new Promise((s) => setTimeout(s, Number(process.env.EVAL_GAP_MS ?? 9000)));
}
console.log(`${right}/${cases.length}\n${wrong.join("\n")}`);
