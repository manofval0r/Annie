/** What an answer says was done, against what really was. The agent only reads: it can make a file, and nothing else. */
const CLAIM = /\bI(?:['’]ve| have)?(?: just| now| also| already| successfully)* (sent|emailed|booked|reserved|added|scheduled|set up|set|created|made|saved|paid|cancell?ed|deleted|archived|forwarded|replied|ordered|bought|purchased)\b/i;
/** Says it might, or was never, done. */
const NOT_A_CLAIM = /\b(?:if|once|when|until|unless|should|shall|would|could|after)\b[^.]*\bI\b|\?\s*$/i;
/** The same thing said by her earlier, when a tool did do it, is a fact and not a claim. */
const ROOT: Record<string, RegExp> = {
  "set up": /\b(?:set|scheduled|done)\b/i,
  set: /\b(?:set|scheduled|done)\b/i,
  added: /\b(?:added|scheduled|done)\b/i,
  scheduled: /\b(?:set|scheduled|done)\b/i,
};

const sentences = (text: string) => text.match(/[^\n.!?]+(?:\.(?=\S)[^\n.!?]*)*[.!?]*["”)*_]*|\n+/g) ?? [];

/** The sentences that say something was done which nothing did. */
export function falseClaims(answer: string, talk = "", madeFile = false): string[] {
  const hers = talk.split("\n").filter((l) => l.startsWith("You:")).join("\n");
  return sentences(answer)
    .map((s) => s.trim())
    .filter((s) => {
      const verb = CLAIM.exec(s)?.[1].toLowerCase();
      if (!verb || NOT_A_CLAIM.test(s)) return false;
      if (madeFile && /^(?:created|made|saved)$/.test(verb)) return false;
      return !(ROOT[verb] ?? new RegExp(`\\b${verb}\\b`, "i")).test(hers);
    });
}

/** The answer without them, and plainly saying so. */
export function withoutClaims(answer: string, claims: string[]): string {
  if (!claims.length) return answer;
  let left = answer;
  for (const c of claims) left = left.replace(c, "");
  left = left.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return `${left}${left ? "\n\n" : ""}I have not done that yet. Tell me to go ahead and I will.`;
}

/** A tool's own words for not having worked. Finding nothing is not a failure. */
export const didNotWork = (result: string) => /^(?:The tool failed\.|Not available\.|I (?:could not|couldn't) (?:reach|check|load|open)\b|[\w .]{2,60} refused that:)/i.test(result.trim());

const WHAT: Record<string, string> = { calendar: "your calendar", email: "your email", open_email: "that email", search: "the web", page: "that page", showtimes: "the cinemas", document: "the document", use: "that service" };
/** One line naming what could not be checked, unless a later try worked. */
export function failureLine(failed: Iterable<string>): string {
  const names = [...new Set(failed)].map((t) => WHAT[t] ?? t);
  return names.length ? `\n\n_I could not check ${names.join(" or ")} just now._` : "";
}
