import { ensureConnectTables } from "./connect.js";
import { ensurePlanTables } from "./plans.js";
/**
 * Export and deletion of one user's data.
 * Export lists only what the person made or owns, with explicit columns, so secrets (tokens, passwords,
 * shared secrets, webhook targets) never leave the server. Deletion removes every table that has the user's rows.
 */

export interface AccountStatement {
  bind(...values: unknown[]): AccountStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface AccountDb {
  prepare(query: string): AccountStatement;
  batch(statements: AccountStatement[]): Promise<unknown>;
}

interface ExportSpec {
  key: string;
  table: string;
  columns: string[];
  order?: string;
}

const EXPORT_SPECS: ExportSpec[] = [
  { key: "chat", table: "chat_messages", columns: ["id", "role", "text", "channel", "created_at"], order: "created_at" },
  { key: "reminders", table: "reminders", columns: ["id", "title", "location_label", "event_at", "notify_at", "channel", "status"], order: "event_at" },
  { key: "expenses", table: "expense_ledger", columns: ["id", "vendor", "amount", "currency", "category", "occurred_at"], order: "occurred_at" },
  { key: "budgets", table: "expense_budgets", columns: ["category", "monthly_limit", "currency"] },
  { key: "subscriptions", table: "subscriptions", columns: ["id", "vendor", "amount", "currency", "cadence", "next_renewal_at", "created_at"] },
  { key: "places", table: "saved_places", columns: ["id", "label", "address", "lat", "lon"] },
  { key: "memories", table: "memories", columns: ["id", "category", "content", "created_at"], order: "id" },
  {
    key: "automations",
    table: "automations",
    columns: ["id", "kind", "title", "timezone", "trigger_json", "pre_alerts_json", "condition_json", "action_json", "status", "created_at"],
  },
  { key: "bookings", table: "a2a_bookings", columns: ["id", "venue_type", "venue_name", "slot_label", "seats_or_party", "status", "confirmation_code", "created_at"] },
  { key: "watchers", table: "background_tasks", columns: ["id", "url", "label", "status", "created_at"] },
  { key: "preferences", table: "user_preferences", columns: ["timezone", "quiet_enabled", "quiet_start", "quiet_end"] },
  { key: "digest", table: "digest_preferences", columns: ["section", "muted", "snoozed_until"] },
  { key: "recentFiles", table: "recent_files", columns: ["block", "created_at"] },
  { key: "lists", table: "list_items", columns: ["list", "item", "created_at"] },
  { key: "peers", table: "peer_contacts", columns: ["id", "friend_name", "peer_handle", "created_at"] },
];

const MAX_ROWS = 20_000;

export interface UserExport {
  exportedAt: string;
  profile: { id: string; email: string; name: string | null; created_at: string } | null;
  [section: string]: unknown;
}

export async function exportUserData(db: AccountDb, userId: string): Promise<UserExport> {
  const profile = await db
    .prepare("SELECT id, email, name, created_at FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string; email: string; name: string | null; created_at: string }>()
    .catch(() => null);
  const out: UserExport = { exportedAt: new Date().toISOString(), profile: profile ?? null };
  for (const spec of EXPORT_SPECS) {
    const order = spec.order ? ` ORDER BY ${spec.order}` : "";
    out[spec.key] = await db
      .prepare(`SELECT ${spec.columns.join(", ")} FROM ${spec.table} WHERE user_id = ?${order} LIMIT ${MAX_ROWS}`)
      .bind(userId)
      .all()
      .then((r) => r.results)
      .catch(() => []);
  }
  return out;
}

/** Tables whose rows carry the user's id in `user_id`. Order does not matter: the delete is one batch. */
const USER_TABLES = [
  "chat_messages",
  "channel_identities",
  "link_codes",
  "oauth_connections",
  "saved_places",
  "approvals",
  "reminders",
  "memories",
  "calendar_tokens",
  "background_tasks",
  "a2a_bookings",
  "push_subscriptions",
  "subscriptions",
  "automations",
  "notification_channels",
  "peer_profiles",
  "peer_contacts",
  "peer_proposals",
  "user_preferences",
  "peer_agent_history",
  "quiet_digest_queue",
  "delivery_tags",
  "pending_asks",
  "focus",
  "last_actions",
  "mcp_servers",
  "passkeys",
  "passkey_challenges",
  "caldav_accounts",
  "expense_ledger",
  "expense_budgets",
  "digest_preferences",
  "turn_context",
  "app_login_codes",
  "app_sessions",
  "device_tokens",
  "seen_sessions",
  "usage_days",
  "waitlist",
  "preferred_names",
  "about_me",
  "saved_logins",
  "list_items",
  "recent_files",
  "open_browsers",
  "shown_emails",
  "on_screen",
  "settled",
  "connect_pending",
  "connect_asks",
  "service_asks",
  "documents",
];

interface VectorIndex {
  deleteByIds?(ids: string[]): Promise<unknown>;
}

/** Removes the user and everything they own in one atomic batch, then clears their memory vectors (best effort). */
export async function deleteUserAccount(db: AccountDb, userId: string, vectorize?: VectorIndex): Promise<void> {
  const memoryIds = await db
    .prepare("SELECT id FROM memories WHERE user_id = ?")
    .bind(userId)
    .all<{ id: number }>()
    .then((r) => r.results.map((m) => `mem-${m.id}`))
    .catch(() => [] as string[]);

  await ensurePlanTables(db as unknown as Parameters<typeof ensurePlanTables>[0]); // the batch below fails on a missing table
  await ensureConnectTables(db as unknown as Parameters<typeof ensureConnectTables>[0]);
  await db.batch([
    db.prepare("DELETE FROM events WHERE run_id IN (SELECT id FROM runs WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM kill_flags WHERE run_id IN (SELECT id FROM runs WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM runs WHERE user_id = ?").bind(userId),
    ...USER_TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId)),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);

  if (vectorize?.deleteByIds) {
    for (let i = 0; i < memoryIds.length; i += 100) {
      await vectorize.deleteByIds(memoryIds.slice(i, i + 100)).catch(() => {});
    }
  }
}

/** Tables a guest's own things live in. Sign-in secrets, devices and peer keys stay behind on purpose. */
const GUEST_MOVE_TABLES = [
  "chat_messages",
  "saved_places",
  "reminders",
  "memories",
  "background_tasks",
  "subscriptions",
  "automations",
  "expense_ledger",
  "expense_budgets",
  "user_preferences",
  "digest_preferences",
];

/**
 * When a guest (`web:...`) signs in, their chat, reminders and notes follow them to the account.
 * `UPDATE OR IGNORE` skips rows that would clash with ones the account already has; leftovers are removed.
 */
export async function mergeGuestData(db: AccountDb, guestId: string, accountId: string): Promise<void> {
  if (!guestId.startsWith("web:") || guestId === accountId) return;
  await db.batch([
    ...GUEST_MOVE_TABLES.map((t) => db.prepare(`UPDATE OR IGNORE ${t} SET user_id = ? WHERE user_id = ?`).bind(accountId, guestId)),
    ...GUEST_MOVE_TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(guestId)),
  ]);
  // The name is moved on its own: before anyone has set one, the table is not there.
  try {
    await db.batch([
      db.prepare("UPDATE OR IGNORE preferred_names SET user_id = ? WHERE user_id = ?").bind(accountId, guestId),
      db.prepare("DELETE FROM preferred_names WHERE user_id = ?").bind(guestId),
      db.prepare("UPDATE OR IGNORE about_me SET user_id = ? WHERE user_id = ?").bind(accountId, guestId),
      db.prepare("DELETE FROM about_me WHERE user_id = ?").bind(guestId),
      db.prepare("UPDATE OR IGNORE saved_logins SET user_id = ? WHERE user_id = ?").bind(accountId, guestId),
      db.prepare("DELETE FROM saved_logins WHERE user_id = ?").bind(guestId),
      db.prepare("UPDATE OR IGNORE list_items SET user_id = ? WHERE user_id = ?").bind(accountId, guestId),
      db.prepare("DELETE FROM list_items WHERE user_id = ?").bind(guestId),
      db.prepare("UPDATE OR REPLACE recent_files SET user_id = ? WHERE user_id = ?").bind(accountId, guestId),
    ]);
  } catch {
    /* nothing to move */
  }
}
