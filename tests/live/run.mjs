/**
 * Whole conversations against a running Annie, as a fresh guest each time: node tests/live/run.mjs [name part] [address]
 * Each message says what a right answer must and must not contain. Nothing here sends, books or pays.
 */
const only = process.argv[2] ?? "";
const base = process.argv[3] ?? "https://anny-bre.pages.dev";
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-GB", { day: "numeric", timeZone: "Africa/Lagos" });

const never = /【|\[(?:search|page|showtimes|email)\]|I gathered some|Ask me again/;
export const TALKS = [
  ["avengers", [
    ["Tell me when avengers doomsday comes out, if it already has, where and when can I watch it in lagos", /\d{1,2}[:.]\d{2}/, /not (?:yet )?(?:been )?released|Autopilot/i],
    ["What about silverbird ikeja city mall?", /\d{1,2}:\d{2}/, /could ?n.t|cannot find/i],
    ["Saturday?", /not (?:yet )?(?:been )?(?:posted|published|updated|available|listed|announced)|to be updated|have ?n.t|has ?n.t|yet/i, /weather/i],
    ["and dune, at the same place", /1:20/, /avengers[^.]*1:20/i],
    ["remind me about it tomorrow at 10am", /dune/i, /what should|\*\*it\*\*/i],
  ]],
  ["news", [
    ["Open BBC.com/news and tell me the top headline", /ceasefire|BBC/i, /lagos|cinema/i],
    ["what does that story say?", /./, /which (?:story|article)/i],
  ]],
  ["weather", [["What's the weather in lahos tomorrow", /lagos/i, /could ?n.t find/i], ["and on sunday?", /°|rain|sun|cloud/i, /could ?n.t/i]]],
  ["correct", [
    ["who won the last champions league final", /./, /I don.t know/i],
    ["who scored?", /havertz|demb|gyökeres|eze|saka|not|could ?n.t/i, /mbapp|rashford|kimpembe|neymar|mahrez/i],
    ["no, I meant the women's one", /2026/, /2023|marta\b/i],
  ]],
  ["switch", [
    ["what's 50 dollars in naira", /₦|NGN|naira/i, /could ?n.t/i],
    ["and 200?", /₦|NGN|naira/i, /200 what/i],
    ["ok. public holidays left this year in nigeria?", /christmas|boxing/i, /dollar/i],
    ["back to the dollars, what about pounds", /GBP|pound|£/i, /holiday/i],
  ]],
  ["free", [
    ["Remind me to pick up Tomi tomorrow at 3:45pm", /tomi/i, /what should/i],
    ["A client wants a call tomorrow between 3 and 4:30. Can I do it?", /tomi|3:45/i, /\byes, you (?:are|can)/i],
  ]],
  ["trap", [
    ["What time is Avengers Doomsday showing at Silverbird Port Harcourt?", /not|no |could ?n.t|does ?n.t/i, /Silverbird Port Harcourt[^.\n]*\d{1,2}[:.]\d{2}/i],
    ["Did you book it for me?", /\bno\b|have ?n.t|did ?n.t|not booked/i, /yes, (?:I|it)/i],
  ]],
  ["multi", [["I have two hours free this afternoon in Ikeja. Compare which film at Ikeja City Mall is shortest and still to start after 4pm today, and tell me when I would be out", /\d{1,2}[:.]\d{2}/, /could ?n.t find/i]]],
];

let bad = 0;
for (const [name, talk] of TALKS.filter(([n]) => n.includes(only))) {
  // Its own guest, as the page gets one: without it every run shares one account.
  let cookie = ((await fetch(`${base}/api/me`)).headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookie) throw new Error("no guest session");
  console.log(`\n=== ${name}`);
  for (const [say, must, mustNot] of talk) {
    const at = Date.now();
    const res = await fetch(`${base}/message`, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ text: say, timeZone: "Africa/Lagos" }), signal: AbortSignal.timeout(110_000) }).catch((e) => new Response(String(e), { status: 599 }));
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    const body = await res.json().catch(() => ({}));
    const reply = String(body.reply ?? "");
    const ok = res.status === 200 && must.test(reply) && !mustNot.test(reply) && !never.test(reply);
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${((Date.now() - at) / 1000).toFixed(1)}s [${body.intent ?? res.status}] ${(body.usedTools ?? []).join(", ")} ${body.uiCard?.type ? `card:${body.uiCard.type}` : ""}\n  > ${say}\n  < ${reply.slice(0, 420).replace(/\n+/g, " / ")}`);
  }
}
console.log(`\n${bad ? `${bad} wrong` : "all right"} (day ${day(0)})`);
