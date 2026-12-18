/** Starter prompts for an empty chat. They follow what the person has connected, then fall back to general ones. */
const BY_PROVIDER: Array<[string, string]> = [
  ["google_gmail", "Check my unread Gmail threads for bills or renewals"],
  ["google_calendar", "Add a reminder to my Google Calendar for tomorrow at 9am"],
  ["google_search_console", "Check my Search Console stats"],
  ["github", "Check open pull requests on my GitHub repos"],
  ["treg", "Check my analytics via Treg"],
];

const DEFAULTS = [
  "Brief me for today",
  "Remind me to go to school Tuesday 6pm",
  "Find a pharmacy near school",
  "Check public holidays this month",
];

export function suggestPrompts(connectedProviders: Iterable<string>): string[] {
  const connected = new Set(connectedProviders);
  const prompts = BY_PROVIDER.filter(([p]) => connected.has(p)).map(([, text]) => text);
  for (const d of DEFAULTS) if (!prompts.includes(d)) prompts.push(d);
  return prompts.slice(0, 4);
}
