function b64UrlToBuf(b64u: string): ArrayBuffer {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function bufToB64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Updates the installed PWA icon badge with the user's pending approvals count.
 * Safe no-op on browsers without Badging API support.
 */
export function syncAppBadge(count: number): void {
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === "function") {
      void nav.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof nav.clearAppBadge === "function") {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}

/**
 * Registers Annie's frontend tools with Chrome/W3C WebMCP (`navigator.modelContext`)
 * when available, enabling browser-native agent inspection & invocation.
 */
export function registerAnnieWebMcp(handlers: {
  onOpenTab: (tab: "chat" | "reminders" | "integrations" | "devices" | "monitor") => void;
  onAskAnnie: (prompt: string) => void;
}): void {
  const nav = navigator as Navigator & {
    modelContext?: {
      registerTool?: (tool: {
        name: string;
        description: string;
        inputSchema: Record<string, unknown>;
        execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
      }) => void;
    };
  };
  const register = nav.modelContext?.registerTool;
  if (typeof register !== "function") return;

  try {
    register.call(nav.modelContext, {
      name: "annie_open_tab",
      description: "Switch Annie web UI to chat, autopilot (reminders), integrations, devices, or monitor.",
      inputSchema: {
        type: "object",
        properties: { tab: { type: "string", enum: ["chat", "reminders", "integrations", "devices", "monitor"] } },
        required: ["tab"],
      },
      execute: (args) => {
        const tab = String(args.tab || "chat") as "chat" | "reminders" | "integrations" | "devices" | "monitor";
        handlers.onOpenTab(tab);
        return { ok: true, tab };
      },
    });
    register.call(nav.modelContext, {
      name: "annie_ask",
      description: "Send a natural-language request or slash command to Annie.",
      inputSchema: {
        type: "object",
        properties: { prompt: { type: "string" } },
        required: ["prompt"],
      },
      execute: (args) => {
        const prompt = String(args.prompt || "").trim();
        if (prompt) handlers.onAskAnnie(prompt);
        return { ok: Boolean(prompt) };
      },
    });
  } catch {
    // ignore if browser blocks duplicate registration
  }
}

export async function registerPasskeyClient(label = "My Device"): Promise<{ ok: boolean; error?: string }> {
  if (!window.PublicKeyCredential || !navigator.credentials?.create) {
    return { ok: false, error: "Passkeys are not supported in this browser." };
  }
  const optRes = await fetch("/api/auth/passkey/register/options", { method: "POST" });
  const opts = (await optRes.json().catch(() => null)) as {
    challenge: string;
    rp: { name: string; id: string };
    user: { id: string; name: string; displayName: string };
    error?: string;
  } | null;
  if (!optRes.ok || !opts?.challenge) return { ok: false, error: opts?.error || "Could not start passkey setup" };

  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: b64UrlToBuf(opts.challenge),
      rp: opts.rp,
      user: {
        id: new TextEncoder().encode(opts.user.id),
        name: opts.user.name,
        displayName: opts.user.displayName,
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return { ok: false, error: "Passkey creation cancelled." };

  const resp = cred.response as AuthenticatorAttestationResponse & { getPublicKey?: () => ArrayBuffer | null };
  const spki = resp.getPublicKey?.();
  if (!spki) return { ok: false, error: "Browser did not expose SPKI public key (requires P-256 passkey)." };

  const verifyRes = await fetch("/api/auth/passkey/register/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credentialId: cred.id,
      clientDataJSON: bufToB64Url(resp.clientDataJSON),
      publicKeySpki: bufToB64Url(spki),
      expectedChallenge: opts.challenge,
      label,
    }),
  });
  const out = (await verifyRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return verifyRes.ok && out.ok ? { ok: true } : { ok: false, error: out.error || "Passkey verification failed" };
}

export async function signInWithPasskeyClient(): Promise<{ ok: boolean; error?: string }> {
  if (!window.PublicKeyCredential || !navigator.credentials?.get) {
    return { ok: false, error: "Passkeys are not supported in this browser." };
  }
  const optRes = await fetch("/api/auth/passkey/login/options", { method: "POST" });
  const opts = (await optRes.json().catch(() => null)) as {
    challenge: string;
    rpId: string;
    error?: string;
  } | null;
  if (!optRes.ok || !opts?.challenge) return { ok: false, error: opts?.error || "Could not start passkey login" };

  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: b64UrlToBuf(opts.challenge),
      rpId: opts.rpId,
      userVerification: "preferred",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return { ok: false, error: "Passkey sign-in cancelled." };

  const resp = cred.response as AuthenticatorAssertionResponse;
  const verifyRes = await fetch("/api/auth/passkey/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credentialId: cred.id,
      clientDataJSON: bufToB64Url(resp.clientDataJSON),
      authenticatorData: bufToB64Url(resp.authenticatorData),
      signature: bufToB64Url(resp.signature),
      expectedChallenge: opts.challenge,
    }),
  });
  const out = (await verifyRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return verifyRes.ok && out.ok ? { ok: true } : { ok: false, error: out.error || "Passkey sign-in failed" };
}
