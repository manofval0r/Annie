/**
 * Subject groups for chat messages. A group is one subject the person is following, with a short name.
 * Reminders, bookings and mail group by what was asked for. Open questions group by shared key words, even days later.
 * Greetings and thanks are small talk. Deterministic on purpose: no model call per message.
 */
export interface RecentTurn {
  groupId: string;
  groupName: string;
  text: string;
  ts: string;
}

export interface SubjectGroup {
  groupId: string;
  groupName: string;
  smallTalk: boolean;
}

const SMALL_TALK =
  /^(?:hi|hey|hello|yo|howdy|good (?:morning|afternoon|evening|night)|thanks?|thank you(?: so much| very much)?|thx|ty|ok(?:ay)?(?: cool)?|cool|nice|great|got it|bye|goodbye|see you|lol|haha)\b[\s!.?,]*(?:annie)?[\s!.?]*$/i;

const FIXED: Record<string, { id: string; name: string }> = {
  schedule_reminder: { id: "fixed:reminders", name: "Reminders and calendar" },
  delete_reminder: { id: "fixed:reminders", name: "Reminders and calendar" },
  calendar_list: { id: "fixed:reminders", name: "Reminders and calendar" },
  plan_schedule: { id: "fixed:reminders", name: "Reminders and calendar" },
  plan_weekend: { id: "fixed:reminders", name: "Reminders and calendar" },
  book_venue: { id: "fixed:bookings", name: "Bookings" },
  gmail_check: { id: "fixed:mail", name: "Mail" },
  gmail_action: { id: "fixed:mail", name: "Mail" },
  triage_renewal: { id: "fixed:mail", name: "Mail" },
  watch_url: { id: "fixed:watching", name: "Watched pages" },
  manage_automation: { id: "fixed:automations", name: "Automations" },
  peer_coordinate: { id: "fixed:friends", name: "Plans with friends" },
  currency_convert: { id: "fixed:money", name: "Money" },
  remember_note: { id: "fixed:notes", name: "Notes" },
  recall_memory: { id: "fixed:notes", name: "Notes" },
  daily_briefing: { id: "fixed:briefing", name: "Daily brief" },
  github_check: { id: "fixed:github", name: "GitHub" },
};

const STOP = new Set(
  (
    "about above after again also another because been before being between both could does doing done down during each from have having here into just know like make many more most much must need only other over please really same should some such than that their them then there these they this those through under until upon very want what when where which while who whom whose will with would your yours tell give show find explain describe means mean works work help something anything everything famous whats hows wheres whos thats theres heres lets dont cant"
  ).split(" ")
);

const clean = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");

function keywords(text: string): string[] {
  const words = clean(text)
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
  return [...new Set(words)];
}

/** Crude ending trim so "godfatherism" and "godfathers" meet at "godfather". */
function stem(w: string): string {
  return w.replace(/(?:ism|ists?|ing|ies|es|s|ed|ly)$/i, (m) => (m === "ies" ? "y" : "")).slice(0, 12);
}

const stems = (text: string) => new Set(keywords(text).map(stem).filter((s) => s.length >= 4));

const SHORT_FOLLOW_UP_MINUTES = 20;
const GROUP_MEMORY_DAYS = 30;

function titleFor(text: string): string {
  const words = keywords(text);
  if (words.length === 0) return "General";
  // Two neighbouring key words read better than one ("Compound interest"); a single word is a fine name.
  const tokens = clean(text).split(/\s+/);
  const picked: string[] = [];
  for (let i = 0; i < tokens.length && picked.length < 2; i++) {
    if (words.includes(tokens[i])) {
      if (picked.length === 1 && tokens[i - 1] !== picked[0]) break;
      picked.push(tokens[i]);
    }
  }
  const name = (picked.length ? picked : [words[0]]).join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "general";
}

export function assignSubject(input: { text: string; intent: string; recent: RecentTurn[]; now?: number }): SubjectGroup {
  const text = input.text.trim();
  const now = input.now ?? Date.now();
  const words = text.split(/\s+/).filter(Boolean);

  if (words.length <= 6 && SMALL_TALK.test(text)) {
    return { groupId: "fixed:small-talk", groupName: "Small talk", smallTalk: true };
  }
  const fixed = FIXED[input.intent];
  if (fixed) return { groupId: fixed.id, groupName: fixed.name, smallTalk: false };

  const recent = input.recent
    .filter((r) => r.groupId.startsWith("topic:") && now - Date.parse(r.ts) <= GROUP_MEMORY_DAYS * 24 * 3600_000)
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  const mine = stems(text);

  if (/\b(?:weather|forecast|will it rain)\b/i.test(text)) return { groupId: "topic:weather", groupName: "Weather", smallTalk: false };
  // "In Lagos", "and tomorrow?": the rest of the question before it.
  if (recent[0] && words.length <= 5 && /^(?:in|at|for|and|what about|how about)\b/i.test(text) && now - Date.parse(recent[0].ts) <= SHORT_FOLLOW_UP_MINUTES * 60_000) {
    return { groupId: recent[0].groupId, groupName: recent[0].groupName, smallTalk: false };
  }

  if (mine.size === 0) {
    const last = recent[0];
    if (last && words.length <= 8 && now - Date.parse(last.ts) <= SHORT_FOLLOW_UP_MINUTES * 60_000) {
      return { groupId: last.groupId, groupName: last.groupName, smallTalk: false };
    }
    return { groupId: "topic:general", groupName: "General", smallTalk: false };
  }

  // Words from every recent turn of each group, newest group first.
  const byGroup = new Map<string, { name: string; words: Set<string> }>();
  for (const r of recent) {
    const g = byGroup.get(r.groupId) ?? { name: r.groupName, words: new Set<string>() };
    for (const s of stems(r.text)) g.words.add(s);
    for (const s of stems(r.groupName)) g.words.add(s);
    byGroup.set(r.groupId, g);
  }
  for (const [groupId, g] of byGroup) {
    const shared = [...mine].filter((s) => g.words.has(s)).length;
    // A one-word group name ("Godfatherism") is specific enough for one shared word; broader names need two.
    const needed = g.name.trim().split(/\s+/).length === 1 ? 1 : 2;
    if (shared >= needed) return { groupId, groupName: g.name, smallTalk: false };
  }

  const name = titleFor(text);
  return { groupId: `topic:${slug(name)}`, groupName: name, smallTalk: false };
}
