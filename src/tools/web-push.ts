import { buildPushPayload, type PushMessage, type PushSubscription, type VapidKeys } from "@block65/webcrypto-web-push";
import { validateBrowseUrl } from "./browser.js";

export interface StoredPushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  actions?: Array<{ action: string; title: string }>;
}

export function isValidPushEndpoint(endpoint: string): boolean {
  return validateBrowseUrl(endpoint).ok;
}

/**
 * Sends encrypted RFC 8291/8292 Web Push notifications to all stored browser subscriptions
 * using pure Web Crypto (Cloudflare Workers native) and returns any expired 404/410 IDs to prune.
 */
export async function sendWebPushToSubscriptions(
  subscriptions: StoredPushSubscription[],
  payload: WebPushNotificationPayload,
  vapid: VapidKeys
): Promise<{ sent: number; expiredIds: string[] }> {
  let sent = 0;
  const expiredIds: string[] = [];

  if (!vapid.publicKey || !vapid.privateKey || !vapid.subject || subscriptions.length === 0) {
    return { sent, expiredIds };
  }

  const message: PushMessage = {
    data: JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "https://anny-bre.pages.dev",
      tag: payload.tag || "annie-alert",
      ...(payload.actions && payload.actions.length > 0 ? { actions: payload.actions.slice(0, 2) } : {}),
    }),
    options: { ttl: 3600 },
  };

  for (const sub of subscriptions) {
    if (!isValidPushEndpoint(sub.endpoint)) {
      expiredIds.push(sub.id);
      continue;
    }
    try {
      const pushSub: PushSubscription = {
        endpoint: sub.endpoint,
        expirationTime: null,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      };
      const req = await buildPushPayload(message, pushSub, vapid);
      const res = await fetch(sub.endpoint, {
        method: req.method,
        headers: req.headers,
        body: req.body,
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        sent++;
      } else if (res.status === 404 || res.status === 410) {
        expiredIds.push(sub.id);
      }
    } catch {
      // non-fatal per-subscription delivery error
    }
  }

  return { sent, expiredIds };
}
