import { siteMatches } from "./logins.js";

/** What someone can say yes to on a website. Each yes covers one kind of thing, on one site, for one run. */
export type SiteYes = "cancel" | "delete" | "submit" | "change";

const CANCEL = /\b(?:cancel(?:l?ation)?|unsubscribe|end (?:my )?(?:membership|subscription|plan|trial)|stop (?:membership|subscription|renewal)|turn off (?:auto[- ]?)?renew(?:al)?|don'?t renew)\b/i;
const DELETE = /\b(?:delete|remove|deactivate|erase|close (?:my )?account|sign out (?:of )?all|log out (?:of )?all)\b/i;
const CHANGE = /\b(?:upgrade|downgrade|switch plan|change plan|renew|restart|resume|transfer|withdraw|i agree|accept (?:and|&|the|offer)|authori[sz]e|allow access|reset|save changes)\b/i;
const SUBMIT = /\b(?:submit|register|sign\s*up|create\s+account|send|post|publish|apply|subscribe|join|book|reserve|confirm|finish|complete)\b/i;

/** What pressing something with this label would do, when that is not simply looking around. */
export function riskOf(label: string, role: string): SiteYes | null {
  const text = label.trim();
  // "Cancel" alone closes a box; "Cancel membership" does not.
  if (/^(?:cancel|no thanks|not now|close|dismiss)$/i.test(text)) return null;
  if (CANCEL.test(text)) return "cancel";
  if (DELETE.test(text)) return "delete";
  if (CHANGE.test(text)) return "change";
  return role === "link" ? null : SUBMIT.test(text) ? "submit" : null;
}

/** A yes to cancelling also covers the "Confirm" that follows it, and nothing else. */
export const covers = (yes: SiteYes | undefined, risk: SiteYes): boolean => yes === risk || ((yes === "cancel" || yes === "delete" || yes === "change") && risk === "submit");

/** "Yes, cancel on netflix.com: <task>" is the tap that allows it once. */
export const yesPhrase = (yes: SiteYes, site: string, task: string) => `Yes, ${yes} on ${site}: ${task}`;

export function readYes(text: string): { yes: SiteYes; site: string; task: string } | null {
  const m = text.match(/^yes,?\s+(cancel|delete|submit|change) on ([a-z0-9.-]+\.[a-z]{2,}):\s*([\s\S]+)$/i);
  return m ? { yes: m[1].toLowerCase() as SiteYes, site: m[2].toLowerCase(), task: m[3].trim() } : null;
}

const ON_A_SITE = /\b(?:cancel|unsubscribe|log ?in(?:to)?|sign ?in(?:to)?|subscriptions?|membership|my account|my plan|my orders?|my bookings?|renewal|renew)\b/i;

/**
 * "Cancel my Netflix subscription" -> netflix.com, when they gave the address or saved a login for it.
 * A name alone is never looked up on the web: a search result is the wrong place to type a password.
 */
export function siteFor(text: string, savedSites: string[]): string | null {
  if (!ON_A_SITE.test(text) || /\b(?:remind(?:er)?s?|alarm|event|meeting|appointment|routine|automation|e-?mails?|inbox)\b/i.test(text)) return null;
  const typed = text.match(/\b((?:[a-z0-9-]+\.)+(?:com|net|org|io|tv|app|co|ng|uk|co\.uk|com\.ng|dev|ai|me))\b(?!@)/i);
  if (typed && !new RegExp(`@\\S*${typed[1].replace(/\./g, "\\.")}`, "i").test(text)) return typed[1].toLowerCase();
  const words = text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/);
  const joined = ` ${words.join(" ")} `;
  return savedSites.find((s) => {
    const name = s.replace(/^www\./, "").split(".").slice(0, -1).filter((p) => !/^(?:co|com|org|net|www|app|account|accounts)$/.test(p)).at(-1);
    return Boolean(name && name.length > 2 && (joined.includes(` ${name} `) || joined.replace(/ /g, "").includes(name) && name.length > 5));
  }) ?? null;
}

/** The page to start on: the link they gave if it is on that site, else its front page. */
export function startUrl(text: string, site: string): string {
  const link = text.match(/\bhttps:\/\/[^\s<>"']+/i)?.[0].replace(/[).,;!?]+$/, "");
  try {
    if (link && staysOn(new URL(link).hostname, site)) return link;
  } catch {
    // not a link after all
  }
  return `https://${site}`;
}

/** Whether the browser may go to `host` while it is signed in as someone on `site`. */
export const staysOn = (host: string, site: string): boolean => siteMatches(host, site.replace(/^www\./, ""));
