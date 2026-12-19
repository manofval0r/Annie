export interface TurnEntity {
  index: number;
  title: string;
  meta?: string;
}

export interface TurnContextSnapshot {
  topic: string;
  location?: string;
  entities: TurnEntity[];
  offeredAction?: string;
  expiresAt: string;
}

export interface ResolvedFollowUp {
  rewrittenText: string;
  intentHint?: "web_search" | "schedule_reminder";
  matchedEntity: TurnEntity;
}

const GENERIC_HEADINGS_RE =
  /^(?:upcoming|movies|films|releases|recommendations|options|here\s+are|summary|note|tip|why|where|date|release\s+date)$/i;

/**
 * Deterministically extracts numbered/bulleted recommended items (e.g. `• **Dune: Part Three** (Dec 18) — ...`)
 * from an assistant recommendation reply so the next short user reply ("the second one", "book #1") resolves cleanly.
 */
export function extractTurnContext(
  query: string,
  replyText: string,
  location?: string,
  now = new Date()
): TurnContextSnapshot | null {
  const entities: TurnEntity[] = [];
  const seen = new Set<string>();
  const lines = replyText.split(/\r?\n/);

  for (const rawLine of lines) {
    if (entities.length >= 6) break;
    const line = rawLine.trim();
    if (!line) continue;

    let title = "";
    let meta = "";

    // Pattern 1: Markdown bullet or numbered item with **Title**
    const bulletBold = line.match(/^(?:[-*•]|\d+[.)])\s+\*\*([^*]{2,80})\*\*\s*(?:\(([^)]{2,40})\))?/);
    // "**Humidity**: 41 %" is a reading, not something to pick.
    if (bulletBold && /^(?:[-*•]|\d+[.)])\s+\*\*[^*]+?(?::\*\*|\*\*\s*:)\s*[$€£₦+-]?\d/.test(line)) continue;
    if (bulletBold) {
      title = bulletBold[1].trim();
      meta = (bulletBold[2] || "").trim();
      if (!meta) {
        const dashDate = line.match(/[—–-]\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})/i);
        if (dashDate) meta = dashDate[1].trim();
      }
    } else if (line.startsWith("|") && line.endsWith("|") && !/^\|\s*:?-{2,}/.test(line)) {
      // Pattern 2: Markdown table row
      const cells = line.slice(1, -1).split("|").map((c) => c.replace(/\*\*/g, "").trim()).filter(Boolean);
      if (cells.length >= 2 && !/^(?:release|date|film|title|movie|name|place|venue)$/i.test(cells[0])) {
        const firstIsDate = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{4}-\d{2}-\d{2})/i.test(cells[0]);
        title = firstIsDate ? cells[1] : cells[0];
        meta = firstIsDate ? cells[0] : cells[1];
      }
    }

    title = title.replace(/[:–—-]+$/, "").trim();
    if (!title || title.length < 2 || GENERIC_HEADINGS_RE.test(title)) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entities.push({ index: entities.length + 1, title, ...(meta ? { meta } : {}) });
  }

  if (entities.length === 0) return null;

  const combined = `${query} ${replyText}`.toLowerCase();
  const topic = /\b(movie|movies|cinema|cinemas|theater|theaters|theatre|showtime|film|films)\b/.test(combined)
    ? "movies"
    : /\b(restaurant|restaurants|food|cafe|bar|dinner|lunch|eat|ramen|pizza)\b/.test(combined)
      ? "places"
      : /\b(concert|concerts|festival|event|events|match|game|tickets?)\b/.test(combined)
        ? "events"
        : "recommendations";

  const offeredAction = /\b(showtime|book|ticket|reserve)\b/.test(replyText.toLowerCase())
    ? "check_showtimes_or_book"
    : /\b(remind|reminder|calendar)\b/.test(replyText.toLowerCase())
      ? "set_reminder"
      : "more_details";

  const expiresAt = new Date(now.getTime() + 30 * 60_000).toISOString();
  return {
    topic,
    ...(location ? { location } : {}),
    entities,
    offeredAction,
    expiresAt,
  };
}

export function formatTurnContextForPrompt(ctx: TurnContextSnapshot): string {
  const list = ctx.entities
    .slice(0, 6)
    .map((e) => `#${e.index} ${e.title}${e.meta ? ` (${e.meta})` : ""}`)
    .join(", ");
  const loc = ctx.location ? ` in ${ctx.location}` : "";
  const offer = ctx.offeredAction ? ` | Offered next step: ${ctx.offeredAction}` : "";
  return `Active recent recommendations (${ctx.topic}${loc}): ${list}${offer}.`;
}

const ORDINAL_PATTERNS: Array<[RegExp, number]> = [
  [/(?:\b(?:first|1st|number\s*1|option\s*1)\b|(?:^|\s)#1\b)/i, 1],
  [/(?:\b(?:second|2nd|number\s*2|option\s*2)\b|(?:^|\s)#2\b)/i, 2],
  [/(?:\b(?:third|3rd|number\s*3|option\s*3)\b|(?:^|\s)#3\b)/i, 3],
  [/(?:\b(?:fourth|4th|number\s*4|option\s*4)\b|(?:^|\s)#4\b)/i, 4],
  [/(?:\b(?:fifth|5th|number\s*5|option\s*5)\b|(?:^|\s)#5\b)/i, 5],
  [/(?:\b(?:sixth|6th|number\s*6|option\s*6)\b|(?:^|\s)#6\b)/i, 6],
];

const BARE_AFFIRM_RE =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|please|yes\s+please|go\s+ahead|do\s+it|check\s+showtimes?|book\s+it|book\s+a\s+ticket)\b[.!?]*$/i;

const FOLLOWUP_ACTION_RE =
  /\b(showtimes?|book|ticket|tickets|reserve|remind|reminder|calendar|more\s+about|details|trailer|review|reviews|cast|where\s+is\s+it|what\s+time|friday|saturday|sunday|tonight|tomorrow|weekend)\b/i;

/**
 * Resolves short follow-up turns ("yes, the second one for Friday", "book #1", "remind me about Dune")
 * against the user's active TurnContextSnapshot.
 */
export function resolveFollowUpReference(
  userText: string,
  ctx?: TurnContextSnapshot | null
): ResolvedFollowUp | null {
  if (!ctx || ctx.entities.length === 0) return null;
  const clean = userText.trim();
  if (!clean || clean.length > 140 || clean.startsWith("/")) return null;

  let matched: TurnEntity | undefined;

  // 1. Explicit ordinal or index ("the second one", "#2", "last one")
  for (const [re, idx] of ORDINAL_PATTERNS) {
    if (re.test(clean)) {
      matched = ctx.entities.find((e) => e.index === idx);
      break;
    }
  }
  if (!matched && /\b(?:last\s+one|the\s+last)\b/i.test(clean)) {
    matched = ctx.entities[ctx.entities.length - 1];
  }

  // 2. Direct entity title match (only if user also signals a follow-up action)
  if (!matched && FOLLOWUP_ACTION_RE.test(clean)) {
    const lower = clean.toLowerCase();
    matched = ctx.entities.find((e) => {
      const full = e.title.toLowerCase();
      if (lower.includes(full)) return true;
      const primaryWord = full.split(/[:\s-]+/).find((w) => w.length >= 4);
      return Boolean(primaryWord && new RegExp(`\\b${primaryWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(clean));
    });
  }

  // 3. Bare affirmation ("yes", "sure", "check showtimes") -> top recommendation
  if (!matched && BARE_AFFIRM_RE.test(clean)) {
    matched = ctx.entities[0];
  }

  if (!matched) return null;

  const wantsReminder = /\b(remind|reminder|calendar|alert\s+me)\b/i.test(clean);
  if (wantsReminder) {
    const whenPart = matched.meta ? ` on ${matched.meta}` : "";
    return {
      rewrittenText: `Remind me about ${matched.title}${whenPart}`,
      intentHint: "schedule_reminder",
      matchedEntity: matched,
    };
  }

  const locPart = ctx.location ? ` near ${ctx.location}` : "";
  const timeMatch = clean.match(/\b(tonight|tomorrow|this\s+weekend|friday|saturday|sunday|monday|tuesday|wednesday|thursday)(?:\s+(?:morning|afternoon|evening|night))?\b/i);
  const timePart = timeMatch ? ` for ${timeMatch[0]}` : "";
  const wantsBookingOrShowtimes =
    ctx.topic === "movies" ||
    ctx.offeredAction === "check_showtimes_or_book" ||
    /\b(showtimes?|book|ticket|tickets|reserve)\b/i.test(clean);

  const rewrittenText = wantsBookingOrShowtimes
    ? `Check live showtimes, venues, and ticket booking options for ${matched.title}${locPart}${timePart}`
    : `Give me current details, reviews, and practical info for ${matched.title}${locPart}${timePart}`;

  return {
    rewrittenText,
    intentHint: "web_search",
    matchedEntity: matched,
  };
}

export function buildTurnFollowUpActions(ctx: TurnContextSnapshot): {
  followUps: string[];
  telegramButtons: Array<{ label: string; action: string }>;
} {
  const top = ctx.entities[0];
  if (!top) return { followUps: [], telegramButtons: [] };
  const shortTitle = top.title.length > 22 ? `${top.title.slice(0, 20)}…` : top.title;

  if (ctx.topic === "movies") {
    return {
      followUps: [
        `Check showtimes for ${top.title}`,
        `Remind me about ${top.title}${top.meta ? ` (${top.meta})` : ""}`,
      ],
      telegramButtons: [
        { label: `Showtimes: ${shortTitle}`, action: "turn_act:show_1" },
        { label: `Remind me (#1)`, action: "turn_act:rem_1" },
      ],
    };
  }
  return {
    followUps: [
      `Tell me more about ${top.title}`,
      `Remind me about ${top.title}`,
    ],
    telegramButtons: [
      { label: `Details: ${shortTitle}`, action: "turn_act:show_1" },
      { label: `Remind me (#1)`, action: "turn_act:rem_1" },
    ],
  };
}
