/**
 * How well does the real model pick the tool? Each case grew from a message Annie got wrong, or from
 * a way the same thing could be said. Needs GROQ_API_KEY; paced for the free tier.
 *   npx tsx tests/intent-eval/run.ts
 */
import { parseIntent } from "../../src/llm/provider.js";

import { CASES } from "./cases.js";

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
