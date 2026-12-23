/**
 * An answer as Annie would say it: no marks, no addresses, tables and code left to the screen, and not the
 * whole of a long one. Same rules as the app's spoken() (Voice.kt). Comes back in sentences, because
 * browsers cut a long piece of speech off.
 */
export function spoken(md: string, limit = 600): string[] {
  const text = md
    .replace(/```[\s\S]*?(```|$)/g, "\nThere's some code on the screen.\n")
    .replace(/(^|\n)(\s*\|.*\n)(\s*\|?[\s:|-]+\|?\s*\n)((\s*\|.*(\n|$))*)/g, "\nThere's a table on the screen.\n")
    .replace(/!?\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "the link")
    .replace(/^\s{0,3}(#{1,6}|>)\s*/gm, "")
    .replace(/^\s*([-*•]|\d{1,3}[.)])\s+/gm, "")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|\W)[*_]([^*_\n]+)[*_](?=\W|$)/g, "$1$2")
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "");
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => /[\p{L}\p{N}]/u.test(l));
  const out: string[] = [];
  let used = 0;
  for (const line of lines) {
    const whole = /[.!?:,…]$/.test(line) ? line : `${line}.`;
    for (const s of whole.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) ?? [whole]) {
      if (used && used + s.length > limit) return [...out, "The rest is on the screen."];
      // A full stop inside a number or a name does not end a sentence.
      if (out.length && !/[.!?:,…]\s*$/.test(out[out.length - 1])) out[out.length - 1] += s;
      else if (out.length && /\d\.$/.test(out[out.length - 1]) && /^\d/.test(s)) out[out.length - 1] += s;
      else out.push(s.trim());
      used += s.length;
    }
  }
  return out;
}

/**
 * True for words that must not be sent because a voice said them. While something waits for a tap, that is
 * anything like a yes. At any time it is a confirmation the server would act on: they all begin with "yes"
 * ("YES disconnect", "Yes, do it: ...", "Yes, cancel on netflix.com: ..."). A plain "yes please" to an
 * ordinary question still goes. Same rule as the app's isSpokenYes() (Voice.kt).
 */
export function isSpokenYes(text: string, needsTap: boolean): boolean {
  const t = text.trim().replace(/^[^\p{L}\p{N}]+/u, "");
  if (/^yes\b[\s,.:!-]*(apr\b|disconnect|do it|use (my|the) saved|sign in|log ?in|(cancel|delete|submit|change|send|pay|buy|book|confirm)\b)/i.test(t)) return true;
  return needsTap && /^(yes|yeah|yep|yup|ok|okay|sure|approve|confirm|go ahead|do it|send it|book it|pay it)\b/i.test(t);
}
