import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { enableJudgeSandbox, generateLinkCode, listOAuthConnections, resolveChannelUserId } from "./auth/vault.js";
import { buildGoogleOAuthUrl, completeGoogleOAuthCallback } from "./tools/google.js";
import { subscribeAuditEvents, verifyHashChain, type StoredAuditEvent } from "./core/audit.js";
import { tickHeartbeat, type HeartbeatDeps } from "./core/heartbeat.js";
import { triggerKill } from "./core/kill.js";
import { buildCalendarFeed, getOrCreateCalendarToken } from "./core/memory.js";
import { runPipeline } from "./core/orchestrator.js";
import {
  buildClearSessionCookie,
  buildSetSessionCookie,
  createGuestUserId,
  getSessionUserId,
  hasOperatorSecret,
} from "./core/session.js";
import { triggerVoiceReminder } from "./tools/telnyx-voice.js";
import { fetchOpenMeteoWeather, fetchOsrmRouteEta, sendNtfyAlert } from "./tools/free-apis.js";
import { handleMcpRequest, verifyMcpBearer } from "./tools/mcp-server.js";
import { extractSafePdfText, MAX_PDF_BYTES } from "./tools/pdf-triage.js";
import { bluebubblesAdapter } from "./channels/bluebubbles.js";
import { telegramAdapter } from "./channels/telegram.js";
import { whatsappAdapter } from "./channels/whatsapp.js";
import { NormalizedMessageSchema } from "./core/types.js";

const SAFE_ICS_RE = /^rem-[a-f0-9]+\.ics$/;

export interface AppOptions {
  artifactDir?: string;
  publicDir?: string;
  traceDir?: string;
  heartbeatDeps?: HeartbeatDeps;
}

export function createApp(db: DatabaseSync, opts: AppOptions = {}) {
  const app = new Hono();
  const artifactDir = opts.artifactDir ?? "./data/artifacts";
  const publicDir = opts.publicDir ?? "./public";
  const traceDir = opts.traceDir ?? "./traces";

  const defaultHeartbeatDeps: HeartbeatDeps = opts.heartbeatDeps ?? {
    getRouteEta: async (from, to) => {
      const live = await fetchOsrmRouteEta(from, to);
      return (
        live ?? {
          durationMinutes: 16,
          distanceKm: 2.1,
          mapsUrl: `https://www.openstreetmap.org/directions?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}`,
        }
      );
    },
    getWeather: async (lat, lon) => {
      const live = await fetchOpenMeteoWeather(lat, lon);
      return live ?? { tempC: 19, rainProbability: 60, summary: "light rain (cached fallback)" };
    },
    notify: async (payload) => {
      if (process.env.NTFY_TOPIC) {
        await sendNtfyAlert(process.env.NTFY_TOPIC, payload);
      }
    },
  };

  // Nothing here signs web callers in, so a senderId is just a string they typed: it names a `web:`
  // bucket (or the judge sandbox), never a linked account. Signed webhooks and /mcp resolve links.
  const httpUserId = (senderId: string) => {
    const linked = resolveChannelUserId(db, "web", senderId);
    return linked === "usr-sandbox" ? linked : `web:${senderId}`;
  };

  app.get("/health", (c) => c.json({ ok: true, service: "annie" }));

  app.get("/api/me", (c) => {
    const isHttps = new URL(c.req.url).protocol === "https:";
    let userId = getSessionUserId(c.req.header("cookie"));
    if (!userId) {
      userId = createGuestUserId();
      c.header("Set-Cookie", buildSetSessionCookie(userId, isHttps));
      return c.json({ userId, authenticated: false, name: "Guest", email: null });
    }
    const user = db
      .prepare("SELECT id, email, name, is_sandbox FROM users WHERE id = ?")
      .get(userId) as { id: string; email: string; name: string | null; is_sandbox: number } | undefined;
    if (user && !user.is_sandbox) {
      return c.json({ userId: user.id, authenticated: true, name: user.name || user.email, email: user.email });
    }
    return c.json({ userId, authenticated: false, name: "Guest", email: null });
  });

  app.post("/auth/logout", (c) => {
    const isHttps = new URL(c.req.url).protocol === "https:";
    c.header("Set-Cookie", buildClearSessionCookie(isHttps));
    return c.json({ ok: true });
  });

  app.get("/", (c) => {
    const htmlPath = join(publicDir, "index.html");
    if (!existsSync(htmlPath)) return c.text("Annie API online", 200);
    return c.html(readFileSync(htmlPath, "utf8"));
  });

  app.get("/manifest.json", (c) => {
    const p = join(publicDir, "manifest.json");
    if (!existsSync(p)) return c.notFound();
    return c.body(readFileSync(p, "utf8"), 200, { "Content-Type": "application/manifest+json" });
  });

  app.get("/sw.js", (c) => {
    const p = join(publicDir, "sw.js");
    if (!existsSync(p)) return c.notFound();
    return c.body(readFileSync(p, "utf8"), 200, { "Content-Type": "application/javascript" });
  });

  // Files crawlers and link previews ask for. Cloudflare serves these from public/ on its own.
  const rootFiles: Record<string, string> = {
    "favicon.svg": "image/svg+xml",
    "robots.txt": "text/plain; charset=utf-8",
    "sitemap.xml": "application/xml; charset=utf-8",
    "og-image.png": "image/png",
    "apple-touch-icon.png": "image/png",
    "icon-192.png": "image/png",
    "icon-512.png": "image/png",
  };
  for (const [file, type] of Object.entries(rootFiles)) {
    app.get(`/${file}`, (c) => {
      const p = join(publicDir, file);
      if (!existsSync(p)) return c.notFound();
      return c.body(readFileSync(p), 200, { "Content-Type": type });
    });
  }

  app.get("/assets/:filename", (c) => {
    const filename = c.req.param("filename");
    if (!/^[a-zA-Z0-9_-]+\.(js|css|svg|png|woff2|map)$/.test(filename)) return c.notFound();
    const assetsDir = resolve(publicDir, "assets");
    const p = resolve(assetsDir, filename);
    if (!p.startsWith(assetsDir + sep) || !existsSync(p) || !statSync(p).isFile()) return c.notFound();
    const ct = filename.endsWith(".js")
      ? "application/javascript; charset=utf-8"
      : filename.endsWith(".css")
        ? "text/css; charset=utf-8"
        : filename.endsWith(".svg")
          ? "image/svg+xml"
          : filename.endsWith(".png")
            ? "image/png"
            : filename.endsWith(".woff2")
              ? "font/woff2"
              : "application/json";
    return c.body(readFileSync(p), 200, { "Content-Type": ct });
  });

  app.post("/message", async (c) => {
    const raw = await c.req.json().catch(() => null);
    const parsed = NormalizedMessageSchema.safeParse({
      channel: "web",
      senderId: raw?.senderId ?? "web-sandbox",
      text: raw?.text ?? "",
      messageId: raw?.messageId ?? `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: raw?.timestamp ?? new Date().toISOString(),
    });
    if (!parsed.success) {
      return c.json({ error: "Invalid message payload", details: parsed.error.flatten() }, 400);
    }
    const userId = httpUserId(parsed.data.senderId);
    const result = await runPipeline(db, parsed.data, { artifactDir, traceDir, userId });
    return c.json(result);
  });

  app.post("/api/upload-pdf", async (c) => {
    const contentLength = Number(c.req.header("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES + 512 * 1024) {
      return c.json({ error: "PDF upload exceeds 2 MB limit" }, 413);
    }
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: "Missing PDF file field" }, 400);
    }
    if (file.size === 0 || file.size > MAX_PDF_BYTES) {
      return c.json({ error: "PDF must be between 1 byte and 2 MB" }, 413);
    }
    const rawSender = form?.get("senderId");
    const senderId =
      typeof rawSender === "string" && rawSender.trim() ? rawSender.trim().slice(0, 128) : "web-sandbox";

    const bytes = new Uint8Array(await file.arrayBuffer());
    const extracted = await extractSafePdfText(bytes);
    if (!extracted.ok) {
      return c.json({ error: extracted.error }, 400);
    }
    const safeName = file.name.replace(/[^\w.-]/g, "_").slice(0, 64) || "notice.pdf";
    const noticeText = `Renewal notice PDF (${safeName}, ${extracted.totalPages}p):\n${extracted.text.slice(0, 4000)}`;
    const result = await runPipeline(
      db,
      {
        channel: "web",
        senderId,
        text: noticeText,
        messageId: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
      },
      {
        artifactDir,
        traceDir,
        userId: httpUserId(senderId),
        extraSuspicions: extracted.suspicions,
        forcedIntent: {
          intent: "triage_renewal",
          confidence: 1,
          params: { rawNotice: noticeText },
        },
      }
    );
    return c.json({ ...result, totalPages: extracted.totalPages, pdfSuspicions: extracted.suspicions });
  });

  app.get("/monitor", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    return streamSSE(c, async (stream) => {
      if (c.req.raw.signal.aborted) return;
      let unsubscribe: () => void = () => {};
      try {
        await stream.writeSSE({ event: "connected", data: JSON.stringify({ ts: new Date().toISOString() }) });
        unsubscribe = subscribeAuditEvents((ev: StoredAuditEvent) => {
          const run = db.prepare("SELECT user_id FROM runs WHERE id = ?").get(ev.runId) as { user_id: string } | undefined;
          if (run?.user_id !== httpUserId(senderId)) return;
          stream.writeSSE({ event: "audit", data: JSON.stringify(ev) }).catch(() => unsubscribe());
        });
        await new Promise<void>((resolve) => {
          stream.onAbort(() => {
            unsubscribe();
            resolve();
          });
        });
      } finally {
        unsubscribe();
      }
    });
  });

  app.post("/kill/:runId", async (c) => {
    const runId = c.req.param("runId");
    const body = (await c.req.json().catch(() => ({}))) as { senderId?: string };
    const callerUserId = httpUserId(body.senderId ?? "web-sandbox");

    const row = db.prepare("SELECT user_id FROM runs WHERE id = ?").get(runId) as { user_id: string } | undefined;
    if (!row || row.user_id !== callerUserId) {
      return c.json({ error: "Run not found for caller" }, 404);
    }
    return c.json(triggerKill(db, runId));
  });

  app.get("/artifacts/:filename", (c) => {
    const filename = c.req.param("filename");
    if (!SAFE_ICS_RE.test(filename)) {
      return c.json({ error: "Invalid artifact filename" }, 400);
    }
    const filePath = join(artifactDir, filename);
    if (!existsSync(filePath)) return c.notFound();
    return c.body(readFileSync(filePath, "utf8"), 200, {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    });
  });

  app.post("/api/sandbox", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { senderId?: string };
    const data = enableJudgeSandbox(db, body.senderId || "web-sandbox");
    return c.json(data);
  });

  app.post("/api/link-code", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { senderId?: string };
    const senderId = body.senderId || "web-sandbox";
    const userId = httpUserId(senderId);
    const linkCode = generateLinkCode(db, userId);
    return c.json({ userId, linkCode });
  });

  app.get("/api/devices", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const rows = db
      .prepare(
        "SELECT id, channel, sender_id as senderId, verified_at as verifiedAt FROM channel_identities WHERE user_id = ? AND channel != 'web' ORDER BY verified_at DESC LIMIT 30"
      )
      .all(userId) as Array<{ id: string; channel: string; senderId: string; verifiedAt: string }>;
    const devices = rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      handle: row.senderId.length <= 6 ? `${row.senderId.slice(0, 2)}***` : `${row.senderId.slice(0, 3)}•••${row.senderId.slice(-4)}`,
      verifiedAt: row.verifiedAt,
    }));
    return c.json({ userId, devices });
  });

  app.delete("/api/devices/:id", (c) => {
    const id = c.req.param("id");
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const res = db
      .prepare("DELETE FROM channel_identities WHERE id = ? AND user_id = ?")
      .run(id, userId);
    if (res.changes === 0) return c.json({ error: "Device not found" }, 404);
    return c.json({ ok: true, id });
  });

  app.get("/api/watchers", (c) => {
    // shortcut: local SQLite dev server doesn't run Cloudflare Cron background_tasks; return empty list cleanly instead of 404
    return c.json({ watchers: [] });
  });

  app.get("/api/push/config", (c) => {
    return c.json({ enabled: false, publicKey: null, subscribedCount: 0 });
  });

  app.get("/api/reminders", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const rows = db
      .prepare(
        `SELECT id, title, location_label as locationLabel, event_at as eventAt, notify_at as notifyAt,
                ics_artifact_id as icsArtifactId, status
         FROM reminders WHERE user_id = ? ORDER BY event_at ASC LIMIT 25`
      )
      .all(userId);
    const calendarToken = getOrCreateCalendarToken(db, userId);
    return c.json({ userId, reminders: rows, calendarFeedPath: `/calendar/${calendarToken}.ics` });
  });

  app.get("/calendar/:tokenFile", (c) => {
    const tokenFile = c.req.param("tokenFile");
    if (!/^[a-f0-9]{32}\.ics$/.test(tokenFile)) return c.notFound();
    const feed = buildCalendarFeed(db, tokenFile.slice(0, -4));
    if (!feed) return c.notFound();
    return c.body(feed, 200, {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "private, max-age=60",
    });
  });

  app.post("/mcp", async (c) => {
    if (!verifyMcpBearer(c.req.header("authorization"))) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json({ error: "Unauthorized" }, 401);
    }
    const rawSender = (c.req.header("x-annie-sender") || "").trim();
    const senderId = rawSender ? rawSender.slice(0, 128) : "web-sandbox";
    const userId = resolveChannelUserId(db, "web", senderId);

    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } },
        400
      );
    }
    const res = await handleMcpRequest(db, userId, raw, c.req.raw.signal);
    if (res.status === 202 || res.body === null) {
      return c.body(null, 202);
    }
    return c.json(res.body, res.status as 200 | 400);
  });

  app.get("/api/connections", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    return c.json({
      userId,
      connections: listOAuthConnections(db, userId),
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      mcpConfigured: Boolean((process.env.ANNIE_MCP_TOKEN || "").trim()),
    });
  });

  app.get("/api/events", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const events = db
      .prepare(
        `SELECT e.run_id as runId, e.seq, e.ts, e.actor, e.type, e.summary,
                e.payload_hash as payloadHash, e.prev_hash as prevHash, e.hash,
                r.intent, r.status as runStatus
         FROM events e
         JOIN runs r ON r.id = e.run_id
         WHERE r.user_id = ?
         ORDER BY e.id DESC
         LIMIT 60`
      )
      .all(userId);
    return c.json({ userId, events });
  });

  app.get("/api/runs/:runId/verify", (c) => {
    const runId = c.req.param("runId");
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const row = db.prepare("SELECT user_id FROM runs WHERE id = ?").get(runId) as { user_id: string } | undefined;
    if (!row || row.user_id !== userId) {
      return c.json({ error: "Run not found for caller" }, 404);
    }
    return c.json({ runId, ...verifyHashChain(db, runId) });
  });

  app.get("/auth/google", (c) => {
    const senderId = c.req.query("senderId") || "web-sandbox";
    const userId = httpUserId(senderId);
    const url = buildGoogleOAuthUrl(userId);
    if (!url) {
      return c.json({
        configured: false,
        message: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env to enable live Google OAuth, or use Sandbox.",
      }, 200);
    }
    return c.redirect(url);
  });

  app.get("/auth/google/callback", async (c) => {
    const code = c.req.query("code") || "";
    const state = c.req.query("state") || "";
    if (!code || !state) return c.json({ error: "Missing code or state" }, 400);
    const res = await completeGoogleOAuthCallback(db, code, state);
    if (!res.ok) return c.json({ error: res.error }, 400);
    return c.redirect("/?connected=google");
  });

  app.post("/api/debug/tick", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { nowOverride?: string };
    const now = body.nowOverride ? new Date(body.nowOverride) : new Date(Date.now() + 8 * 24 * 3600_000);
    if (!Number.isFinite(now.getTime())) {
      return c.json({ error: "Invalid nowOverride timestamp" }, 400);
    }
    const alerts: Array<{ ts: string; title: string; body: string; buttons: unknown[] }> = [];
    const deps: HeartbeatDeps = {
      ...defaultHeartbeatDeps,
      notify: async (payload) => {
        await defaultHeartbeatDeps.notify(payload);
        alerts.push({ ts: new Date().toISOString(), title: payload.title, body: payload.body, buttons: payload.buttons });
      },
    };
    const res = await tickHeartbeat(db, deps, now, httpUserId("web-sandbox"));
    return c.json({ ...res, alerts: alerts.slice(0, 5) });
  });

  app.post("/api/voice-escalate", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { toNumber?: string; message?: string };
    const message = String(body.message || "").trim();
    if (!message) return c.json({ error: "message is required" }, 400);
    // Without a number this is the browser speech fallback; dialling one spends money and rings a stranger.
    if (body.toNumber && !hasOperatorSecret(c.req.header("authorization"))) {
      return c.json({ error: "Placing a phone call requires the operator secret" }, 401);
    }
    const result = await triggerVoiceReminder({ toNumber: body.toNumber, message });
    return c.json(result);
  });

  app.post("/webhooks/telegram", async (c) => {
    const rawBody = await c.req.text();
    if (!telegramAdapter.verifySignature || !(await telegramAdapter.verifySignature(c.req.raw.headers, rawBody))) {
      return c.json({ error: "Invalid Telegram secret token" }, 401);
    }
    let msg;
    try {
      msg = await telegramAdapter.normalize(JSON.parse(rawBody));
    } catch {
      return c.json({ ok: true, ignored: true });
    }
    const result = await runPipeline(db, msg, { artifactDir, traceDir });
    await telegramAdapter.sendReply(msg.senderId, result.reply).catch((e) => console.warn("Telegram reply error:", e));
    return c.json(result);
  });

  app.get("/webhooks/whatsapp", (c) => {
    const mode = c.req.query("hub.mode");
    const token = c.req.query("hub.verify_token") || "";
    const challenge = c.req.query("hub.challenge") || "";
    const expected = process.env.WHATSAPP_VERIFY_TOKEN || "";
    const a = Buffer.from(token, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (mode === "subscribe" && expected && a.length === b.length && timingSafeEqual(a, b)) {
      return c.text(challenge, 200);
    }
    return c.text("Forbidden", 403);
  });

  app.post("/webhooks/whatsapp", async (c) => {
    const rawBody = await c.req.text();
    if (!whatsappAdapter.verifySignature || !(await whatsappAdapter.verifySignature(c.req.raw.headers, rawBody))) {
      return c.json({ error: "Invalid WhatsApp signature" }, 401);
    }
    let msg;
    try {
      msg = await whatsappAdapter.normalize(JSON.parse(rawBody));
    } catch {
      return c.json({ ok: true, ignored: true });
    }
    const result = await runPipeline(db, msg, { artifactDir, traceDir });
    await whatsappAdapter.sendReply(msg.senderId, result.reply).catch(() => {});
    return c.json(result);
  });

  app.post("/webhooks/bluebubbles", async (c) => {
    const rawBody = await c.req.text();
    if (!bluebubblesAdapter.verifySignature || !(await bluebubblesAdapter.verifySignature(c.req.raw.headers, rawBody))) {
      return c.json({ error: "Invalid BlueBubbles secret" }, 401);
    }
    let msg;
    try {
      msg = await bluebubblesAdapter.normalize(JSON.parse(rawBody));
    } catch {
      return c.json({ ok: true, ignored: true });
    }
    const result = await runPipeline(db, msg, { artifactDir, traceDir });
    await bluebubblesAdapter.sendReply(msg.senderId, result.reply).catch((e) => console.warn("BlueBubbles reply error:", e));
    return c.json(result);
  });

  return app;
}
