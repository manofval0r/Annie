import type { WebPushNotificationPayload } from "./web-push.js";

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface DeviceToken {
  id: string;
  token: string;
}

/** The Firebase service-account JSON, kept as one Worker secret. Anything unusable gives null. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    if (typeof sa.project_id === "string" && typeof sa.client_email === "string" && typeof sa.private_key === "string") {
      return { project_id: sa.project_id, client_email: sa.client_email, private_key: sa.private_key };
    }
  } catch {
    // fall through
  }
  return null;
}

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

// One token serves about an hour; keep it per Worker instance.
let cached: { email: string; token: string; expires: number } | null = null;

async function accessToken(sa: ServiceAccount, doFetch: typeof fetch): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === sa.client_email && cached.expires - 60 > now) return cached.token;

  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await doFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`Firebase sign-in failed (${res.status})`);
  const out = (await res.json()) as { access_token: string; expires_in: number };
  cached = { email: sa.client_email, token: out.access_token, expires: now + out.expires_in };
  return out.access_token;
}

/**
 * Sends the notification to each phone as a data message, so the app builds the notification itself
 * (buttons, channel, quiet handling). Returns how many were accepted and which tokens Firebase says are gone.
 */
export async function sendFcm(
  sa: ServiceAccount,
  devices: DeviceToken[],
  payload: WebPushNotificationPayload,
  doFetch: typeof fetch = fetch
): Promise<{ sent: number; expiredIds: string[] }> {
  if (devices.length === 0) return { sent: 0, expiredIds: [] };
  const bearer = await accessToken(sa, doFetch);
  const data: Record<string, string> = { title: payload.title, body: payload.body };
  if (payload.url) data.url = payload.url;
  if (payload.tag) data.tag = payload.tag;
  if (payload.actions?.length) data.actions = JSON.stringify(payload.actions);

  let sent = 0;
  const expiredIds: string[] = [];
  await Promise.all(
    devices.map(async (d) => {
      const res = await doFetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
        body: JSON.stringify({ message: { token: d.token, data, android: { priority: "HIGH" } } }),
      }).catch(() => null);
      if (!res) return;
      if (res.ok) sent++;
      // 404 = the app was uninstalled or its token replaced; 400 = the token is malformed.
      else if (res.status === 404 || res.status === 400) expiredIds.push(d.id);
    })
  );
  return { sent, expiredIds };
}
