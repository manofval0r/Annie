import type { IntentName, PolicyDecision, ToolRisk } from "./types.js";

export const ALLOWED_INTENTS: ReadonlySet<IntentName> = new Set([
  "schedule_reminder",
  // Routines, /autopilot and /quiet. Anything a routine sends out still asks first.
  "manage_automation",
  "delete_reminder",
  "calendar_list",
  "plan_weekend",
  "triage_renewal",
  "check_status",
  "pro_analytics",
  "github_check",
  "gmail_check",
  "gmail_action",
  "lookup_info",
  "grocery_check",
  "nearby_places",
  "daily_briefing",
  "rss_check",
  "browse_web",
  "book_venue",
  "watch_url",
  "web_search",
  "plan_schedule",
  "currency_convert",
  "remember_note",
  "recall_memory",
  "link_channel",
  "approve_action",
  // Saying no must always work.
  "decline_action",
  "cancel_run",
  "help",
]);

export const ALLOWED_OUTBOUND_HOSTS: ReadonlySet<string> = new Set([
  "router.project-osrm.org",
  "api.openrouteservice.org",
  "nominatim.openstreetmap.org",
  "geocoding-api.open-meteo.com",
  "api.open-meteo.com",
  "air-quality-api.open-meteo.com",
  "overpass-api.de",
  "date.nager.at",
  "api.frankfurter.app",
  "open.er-api.com",
  "world.openfoodfacts.org",
  "en.wikipedia.org",
  "hn.algolia.com",
  "html.duckduckgo.com",
  "api.tavily.com",
  "api.search.brave.com",
  "api.exa.ai",
  "api.duckduckgo.com",
  "news.google.com",
  "ntfy.sh",
  "api.telegram.org",
  "graph.facebook.com",
  "treg.to",
  "api.telnyx.com",
  "api.groq.com",
  "gateway.ai.cloudflare.com",
  "generativelanguage.googleapis.com",
  "gmail.googleapis.com",
  "www.googleapis.com",
  "tasks.googleapis.com",
  "openidconnect.googleapis.com",
  "oauth2.googleapis.com",
  "api.github.com",
]);

const PRIVATE_IP_PATTERNS = [
  /^localhost\.?$/i,
  /\.localhost\.?$/i,
  /^0\./,
  /^127\./,
  /^10\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^::$/,
  /^::1$/,
  /^::ffff:/i,
  /^f[cd][0-9a-f]{2}:/i,
  /^fe[89ab][0-9a-f]:/i,
];

export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return PRIVATE_IP_PATTERNS.some((re) => re.test(host));
}

const PAYMENT_TOOLS = new Set(["execute_payment", "stripe_charge", "send_money"]);

export interface PolicyContext {
  runId: string;
  userId: string;
  intent: IntentName;
  estimatedCostUsd: number;
  toolName: string;
  risk: ToolRisk;
  rawArgs: Record<string, unknown>;
  killed: boolean;
  activeApproval: {
    id: string;
    runId: string;
    userId: string;
    action: string;
    used: boolean;
  } | null;
}

export function isUrlAllowed(rawUrl: string): { allowed: boolean; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { allowed: false, reason: "Invalid URL" };
  }

  if (parsed.protocol !== "https:") {
    return { allowed: false, reason: `HTTPS required, got: ${parsed.protocol}` };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (PRIVATE_IP_PATTERNS.some((re) => re.test(host))) {
    return { allowed: false, reason: `SSRF blocked private host: ${host}` };
  }

  if (!ALLOWED_OUTBOUND_HOSTS.has(host)) {
    return { allowed: false, reason: `Host not in static allow-list: ${host}` };
  }

  return { allowed: true, reason: "Host allow-listed" };
}

export function evaluatePolicy(ctx: PolicyContext): PolicyDecision {
  if (ctx.killed) {
    return { allowed: false, reason: "Run aborted: killed_by_user" };
  }

  if (!ALLOWED_INTENTS.has(ctx.intent)) {
    return { allowed: false, reason: `Intent not allow-listed: ${ctx.intent}` };
  }

  // Hard-coded payment block in demo build
  const allowPayments = process.env.ALLOW_PAYMENTS === "true";
  if (PAYMENT_TOOLS.has(ctx.toolName) && !allowPayments) {
    return {
      allowed: false,
      reason: "Blocked in code: ALLOW_PAYMENTS=false in demo build",
    };
  }

  const rawMax = process.env.MAX_ESTIMATED_COST_USD ?? "0.01";
  const maxCost = Number(rawMax);
  if (!Number.isFinite(maxCost) || maxCost < 0 || !Number.isFinite(ctx.estimatedCostUsd) || ctx.estimatedCostUsd < 0) {
    return { allowed: false, reason: "Invalid cost estimate or MAX_ESTIMATED_COST_USD" };
  }
  if (ctx.estimatedCostUsd > maxCost) {
    return {
      allowed: false,
      requiresApproval: true,
      reason: `Estimated cost $${ctx.estimatedCostUsd.toFixed(4)} exceeds cap $${maxCost}`,
    };
  }

  if (ctx.risk === "irreversible") {
    const validApproval =
      ctx.activeApproval &&
      !ctx.activeApproval.used &&
      ctx.activeApproval.runId === ctx.runId &&
      ctx.activeApproval.userId === ctx.userId &&
      ctx.activeApproval.action === ctx.toolName;
    if (!validApproval) {
      return {
        allowed: false,
        requiresApproval: true,
        reason: `Irreversible action '${ctx.toolName}' requires single-use YES <id> approval`,
      };
    }
  }

  return { allowed: true, reason: "Policy checks passed" };
}
