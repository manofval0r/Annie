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

export function normalizeDiscordInteraction(rawPayload: any): NormalizedMessage | null {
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
