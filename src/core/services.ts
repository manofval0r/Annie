/** The outside services we checked: each lets people sign in on its own page, with nothing to paste. */
export interface Service {
  id: string;
  name: string;
  url: string;
  /** What it gives them, for the card. */
  can: string;
  /** Other words that mean it. */
  also?: string;
}

export const SERVICES: Service[] = [
  { id: "notion", name: "Notion", url: "https://mcp.notion.com/mcp", can: "Search, read and write your pages" },
  { id: "todoist", name: "Todoist", url: "https://ai.todoist.net/mcp", can: "See, add and finish your tasks" },
  { id: "linear", name: "Linear", url: "https://mcp.linear.app/mcp", can: "Find and update your issues" },
  { id: "calendly", name: "Calendly", url: "https://mcp.calendly.com", can: "See bookings and share your links" },
  { id: "canva", name: "Canva", url: "https://mcp.canva.com/mcp", can: "Find and start designs" },
  { id: "airtable", name: "Airtable", url: "https://mcp.airtable.com/mcp", can: "Read and update your bases" },
  { id: "atlassian", name: "Jira and Confluence", url: "https://mcp.atlassian.com/v1/mcp", can: "Find and update issues and pages", also: "jira|confluence|atlassian" },
  { id: "clickup", name: "ClickUp", url: "https://mcp.clickup.com/mcp", can: "See and update your tasks" },
  { id: "monday", name: "monday.com", url: "https://mcp.monday.com/mcp", can: "Read and update your boards", also: "monday\\.com|monday board" },
  { id: "dropbox", name: "Dropbox", url: "https://mcp.dropbox.com/mcp", can: "Find your files" },
  { id: "miro", name: "Miro", url: "https://mcp.miro.com", can: "Read your boards" },
  { id: "figma", name: "Figma", url: "https://mcp.figma.com/mcp", can: "Read your design files" },
  { id: "granola", name: "Granola", url: "https://mcp.granola.ai/mcp", can: "Search your meeting notes" },
  { id: "intercom", name: "Intercom", url: "https://mcp.intercom.com/mcp", can: "Look up customer conversations" },
  { id: "stripe", name: "Stripe", url: "https://mcp.stripe.com", can: "Look up payments and customers" },
  { id: "paypal", name: "PayPal", url: "https://mcp.paypal.com/mcp", can: "Look up invoices and payments" },
  { id: "sentry", name: "Sentry", url: "https://mcp.sentry.dev/mcp", can: "Look up errors in your apps" },
  { id: "vercel", name: "Vercel", url: "https://mcp.vercel.com", can: "Check your projects and deployments" },
  { id: "supabase", name: "Supabase", url: "https://mcp.supabase.com/mcp", can: "Look at your projects and data" },
  { id: "cloudflare", name: "Cloudflare", url: "https://mcp.cloudflare.com/mcp", can: "Check your sites and Workers" },
  { id: "webflow", name: "Webflow", url: "https://mcp.webflow.com/mcp", can: "Read and update your sites" },
  { id: "wix", name: "Wix", url: "https://mcp.wix.com/mcp", can: "Read and update your sites" },
  { id: "huggingface", name: "Hugging Face", url: "https://huggingface.co/mcp", can: "Search models and papers" },
  { id: "zapier", name: "Zapier", url: "https://mcp.zapier.com/api/mcp/mcp", can: "Reach thousands of other apps through your Zapier" },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Names that are also everyday words count only when written as a name. */
const EVERYDAY = new Set(["linear", "monday.com", "stripe", "granola"]);
const names = (s: { name: string; also?: string }) => s.also ?? escape(s.name);
export const says = (text: string, s: { name: string; also?: string }) => new RegExp(`\\b(?:${names(s)})\\b`, EVERYDAY.has(s.name.toLowerCase()) ? "" : "i").test(text);

/** A service they want used in this message, not one they are asking about. */
export function wantsService(text: string): Service | null {
  // Their mail, calendar and reminders are done here, whatever service those mention. So are questions about how to do something.
  if (/\b(?:e-?mails?|gmail|inbox|receipts?|remind(?:er|ers)?|calendar|meeting|schedule|alarm|subscription|message|text|call)\b|\bhow (?:do|can|to|does|would)\b/i.test(text)) return null;
  if (/^\s*(?:what|who)(?:'s| is| are| was)\s+\w+\s*\??$|\b(?:news|stock|share price|founder|ceo|alternatives?|review|versus|vs\.?|compared?|how much (?:is|does))\b/i.test(text)) return null;
  const s = SERVICES.find((x) => says(text, x));
  if (!s) return null;
  const n = names(s);
  const uses = new RegExp(`\\b(?:my|our|in|on|from|to|into|via|through|using|use|with|check|open|search|connect|link|add|sync)\\s+(?:(?:my|our|the)\\s+)?(?:${n})\\b|\\b(?:${n})\\s+(?:page|pages|task|tasks|issue|issues|board|boards|file|files|doc|docs|database|design|designs|project|projects|notes?|account|workspace|tickets?|bookings?)\\b`, "i");
  return uses.test(text) ? s : null;
}

export const serviceNamed = (name: string) => SERVICES.find((s) => s.id === name.trim().toLowerCase() || says(name, s)) ?? null;
