import type { NormalizedMessage } from "../core/types.js";

function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim();
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Verifies Discord HTTP Interaction Ed25519 signature using standard Web Crypto (zero dependencies, Workers + Node 24 safe).
 */
export async function verifyDiscordSignature(
  headers: Headers,
  rawBody: string,
  publicKeyHex = process.env.DISCORD_PUBLIC_KEY || ""
): Promise<boolean> {
  const sigHex = headers.get("x-signature-ed25519") || "";
  const timestamp = headers.get("x-signature-timestamp") || "";
  if (!publicKeyHex || !sigHex || !timestamp) return false;

  const keyBytes = hexToBytes(publicKeyHex);
  const sigBytes = hexToBytes(sigHex);
  if (!keyBytes || !sigBytes || keyBytes.length !== 32 || sigBytes.length !== 64) return false;

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes.buffer as ArrayBuffer,
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const data = new TextEncoder().encode(timestamp + rawBody);
    return await crypto.subtle.verify("Ed25519", cryptoKey, sigBytes.buffer as ArrayBuffer, data);
  } catch {
    return false;
  }
}

/** Only the person who asked sees it. */
export const EPHEMERAL = 64;

/** A reply for Discord: at most 2,000 characters, no link previews, and choices as buttons that say their own words. */
export function discordMessage(text: string, choices: string[] = [], links: Array<{ label: string; url?: string }> = []) {
  const buttons = [
    ...links.filter((b) => b.url?.startsWith("https://")).map((b) => ({ type: 2, style: 5, label: b.label.slice(0, 80), url: b.url })),
    // The words travel in the button, which holds 100 characters; a longer choice is left to be typed.
    ...choices.filter((c) => c.length <= 96).map((c) => ({ type: 2, style: 2, label: c.slice(0, 80), custom_id: `say:${c}` })),
  ].slice(0, 5);
  const content = text.length > 1950 ? `${text.slice(0, text.lastIndexOf("\n", 1900) > 900 ? text.lastIndexOf("\n", 1900) : 1900)}\n…` : text;
  return { content, flags: 4, allowed_mentions: { parse: [] }, components: buttons.length ? [{ type: 1, components: buttons }] : [] };
}

/** The form for something they spent: what and how much. */
export const expenseForm = () => ({
  type: 9,
  data: {
    custom_id: "expense",
    title: "Add an expense",
    components: [
      { type: 18, label: "What was it for?", component: { type: 4, custom_id: "vendor", style: 1, max_length: 50, required: true } },
      { type: 18, label: "How much?", description: "For example ₦4,500 or $12", component: { type: 4, custom_id: "amount", style: 1, max_length: 30, required: true } },
    ],
  },
});

/** What they put in the form, as a sentence the spending list already understands. Null when it is not that form. */
export function expenseSaid(payload: any): string | null {
  if (payload?.type !== 5 || payload?.data?.custom_id !== "expense") return null;
  const field = (id: string) => String((payload.data.components ?? []).map((c: any) => c?.component).find((c: any) => c?.custom_id === id)?.value ?? "").replace(/\s+/g, " ").trim();
  const amount = field("amount");
  return `I spent ${/^[\d.,]+$/.test(amount) ? `₦${amount}` : amount} at ${field("vendor").replace(/^./, (c) => c.toUpperCase())}`;
}

/** Puts the answer in place of "Annie is thinking…". */
export async function finishDiscordReply(payload: { application_id?: string; token?: string }, message: ReturnType<typeof discordMessage>): Promise<void> {
  if (!/^\d{5,25}$/.test(payload.application_id ?? "") || !/^[\w.-]{20,400}$/.test(payload.token ?? "")) return;
  const res = await fetch(`https://discord.com/api/v10/webhooks/${payload.application_id}/${payload.token}/messages/@original`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(6_000),
    redirect: "manual",
  }).catch(() => null);
  if (!res?.ok) console.warn(`discord answer not placed: ${res?.status ?? "no reply"}`);
}

export function normalizeDiscordInteraction(rawPayload: any): NormalizedMessage | null {
  // Type 3 = a button press: it says the words it carries.
  const pressed = rawPayload?.type === 3 ? String(rawPayload?.data?.custom_id ?? "") : "";
  if (pressed.startsWith("say:")) rawPayload = { ...rawPayload, type: 2, data: { name: "annie", options: [{ value: pressed.slice(4) }] } };
  const spent = expenseSaid(rawPayload);
  if (spent) rawPayload = { ...rawPayload, type: 2, data: { name: "annie", options: [{ value: spent }] } };
  // Type 2 = APPLICATION_COMMAND (e.g., /brief, /remind input:"...", /annie prompt:"...")
  if (rawPayload?.type !== 2) return null;
  const userId = rawPayload?.member?.user?.id || rawPayload?.user?.id;
  const cmdName = String(rawPayload?.data?.name || "").trim().toLowerCase();
  const options = Array.isArray(rawPayload?.data?.options) ? rawPayload.data.options : [];
  const promptOpt = options.find((o: any) => typeof o?.value === "string");
  const optVal = String(promptOpt?.value || "").trim();
  const text =
    cmdName && cmdName !== "annie"
      ? (optVal ? `/${cmdName} ${optVal}` : `/${cmdName}`)
      : (optVal || cmdName);
  if (!userId || !text) return null;

  return {
    channel: "discord",
    senderId: String(userId),
    text,
    messageId: `dc-${rawPayload.id || Date.now()}`,
    timestamp: new Date().toISOString(),
  };
}

export function pickStatusEmoji(intent: string, status: string): string {
  if (status === "awaiting_approval") return "🤔";
  if (intent === "quarantined") return "🛡️";
  if (intent === "schedule_reminder" || intent === "book_venue") return "🎉";
  return "👍";
}
