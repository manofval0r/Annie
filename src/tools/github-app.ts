/**
 * GitHub through a GitHub App: people press Connect and pick which repositories she may read. No token to paste.
 * She only ever gets read access, because that is all the app asks for.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { decryptSecret, encryptSecret } from "../core/crypto.js";
import { hmacSign } from "../core/session.js";

interface Db {
  prepare(sql: string): { bind(...v: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> } };
}

const env = (k: string) => (process.env[k] || "").trim();
export const githubReady = () => Boolean(env("GITHUB_APP_CLIENT_ID") && env("GITHUB_APP_CLIENT_SECRET") && env("GITHUB_APP_SLUG"));
const CALLBACK = () => env("GITHUB_REDIRECT_URI") || "https://anny-bre.pages.dev/auth/github/callback";
const HOUR = 3600_000;

export interface GitHubState {
  userId: string;
  app: boolean;
}

/** Who started this, signed, so the answer can only be used by them. */
export function signGitHubState(s: GitHubState, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify([s.userId, s.app ? 1 : 0, now + HOUR])).toString("base64url");
  return `${body}.${hmacSign(`github.${body}`)}`;
}

export function readGitHubState(state: string, now = Date.now()): GitHubState | null {
  const [body = "", sig = ""] = state.split(".");
  const a = Buffer.from(sig);
  const b = Buffer.from(hmacSign(`github.${body}`));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [userId, app, until] = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as [string, number, number];
  return until > now ? { userId, app: app === 1 } : null;
}

// Made again from the state when the answer comes back, so there is nothing to store.
const verifier = (state: string) => hmacSign(`github-pkce.${state}`);

export function githubSignInUrl(who: GitHubState): string {
  const state = signGitHubState(who);
  return `https://github.com/login/oauth/authorize?${new URLSearchParams({
    client_id: env("GITHUB_APP_CLIENT_ID"),
    redirect_uri: CALLBACK(),
    state,
    code_challenge: createHash("sha256").update(verifier(state)).digest("base64url"),
    code_challenge_method: "S256",
  })}`;
}

interface Tokens {
  access: string;
  refresh?: string;
  expiresAt?: number;
}

async function askForTokens(body: Record<string, string>): Promise<Tokens | null> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "AnnieAgent/1.0" },
    body: new URLSearchParams({ client_id: env("GITHUB_APP_CLIENT_ID"), client_secret: env("GITHUB_APP_CLIENT_SECRET"), ...body }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  // GitHub answers 200 even for a refused code.
  const d = res?.ok ? ((await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number }) : {};
  if (!d.access_token) return null;
  return { access: d.access_token, refresh: d.refresh_token, expiresAt: d.expires_in ? Date.now() + d.expires_in * 1000 : undefined };
}

async function save(db: Db, userId: string, t: Tokens) {
  await db
    .prepare(
      `INSERT INTO oauth_connections (id, user_id, provider, encrypted_access_token, encrypted_refresh_token, scopes, created_at)
       VALUES (?, ?, 'github', ?, ?, 'read', ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET encrypted_access_token = excluded.encrypted_access_token,
         encrypted_refresh_token = excluded.encrypted_refresh_token, scopes = excluded.scopes`
    )
    .bind(`oc-github-${userId}`, userId, encryptSecret(JSON.stringify([t.access, t.expiresAt ?? 0])), t.refresh ? encryptSecret(t.refresh) : null, new Date().toISOString())
    .run();
}

const api = (path: string, token?: string) =>
  fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "AnnieAgent/1.0", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
  });

/** Finishes a sign-in. `next` is GitHub's page for picking repositories, when none are picked yet. */
export async function finishGitHub(db: Db, code: string, state: string, caller: string | null): Promise<{ ok: boolean; next?: string }> {
  const who = readGitHubState(state);
  if (!who || !code || who.userId !== caller) return { ok: false };
  const t = await askForTokens({ code, redirect_uri: CALLBACK(), code_verifier: verifier(state) });
  if (!t) return { ok: false };
  await save(db, who.userId, t);
  const res = await api("/user/installations?per_page=1", t.access).catch(() => null);
  const picked = res?.ok ? ((await res.json()) as { total_count?: number }).total_count : 1;
  return picked ? { ok: true } : { ok: true, next: `https://github.com/apps/${env("GITHUB_APP_SLUG")}/installations/new` };
}

/** Their GitHub token, renewed when it has run out. Null when GitHub is not connected. */
export async function githubToken(db: Db, userId: string, spent?: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT encrypted_access_token AS a, encrypted_refresh_token AS r FROM oauth_connections WHERE user_id = ? AND provider = 'github'")
    .bind(userId)
    .first<{ a: string; r: string | null }>();
  if (!row) return null;
  const saved = decryptSecret(row.a);
  if (saved.startsWith("sandbox")) return null;
  // One pasted before sign-in existed is the token itself.
  if (!saved.startsWith("[")) return saved;
  const [access, until] = JSON.parse(saved) as [string, number];
  if (!until || until > Date.now() + 60_000) return access;
  if (!row.r) return null;
  const fresh = await askForTokens({ grant_type: "refresh_token", refresh_token: decryptSecret(row.r) });
  // A renewal works once. If another request got there first, its token is saved by now.
  if (!fresh) return spent === row.r ? null : githubToken(db, userId, row.r);
  await save(db, userId, fresh);
  return fresh.access;
}

/** Takes back the access on GitHub's side too. Best effort: the saved copy is deleted either way. */
export async function revokeGitHub(db: Db, userId: string): Promise<void> {
  const token = githubReady() ? await githubToken(db, userId) : null;
  // Only ours to cancel; one they pasted is theirs.
  if (!token?.startsWith("ghu_")) return;
  await fetch(`https://api.github.com/applications/${env("GITHUB_APP_CLIENT_ID")}/grant`, {
    method: "DELETE",
    headers: {
      Authorization: `Basic ${Buffer.from(`${env("GITHUB_APP_CLIENT_ID")}:${env("GITHUB_APP_CLIENT_SECRET")}`).toString("base64")}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "AnnieAgent/1.0",
    },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(8_000),
  });
}

interface Item {
  title: string;
  number: number;
  html_url: string;
  updated_at: string;
  pull_request?: unknown;
  user?: { login?: string };
}

const line = (i: Item) => {
  const repo = /github\.com\/([^/]+\/[^/]+)\//.exec(i.html_url)?.[1] ?? "";
  const title = i.title.replace(/[\[\]\r\n]+/g, " ").slice(0, 120);
  return `- [${repo} ${i.pull_request ? "pull request" : "issue"} ${i.number}: ${title}](${i.html_url}) by ${i.user?.login ?? "someone"}, updated ${i.updated_at.slice(0, 10)}`;
};

/** One repository's open work, or everything waiting for this person when no repository is named. */
export async function readGitHub(token: string | null, repo?: string): Promise<string> {
  if (repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return "That is not a repository name. It looks like owner/name.";
    const res = await api(`/repos/${repo}/issues?state=open&per_page=10`, token ?? undefined).catch(() => null);
    if (res?.status === 404) return `I cannot see ${repo}. ${token ? "If it is private, give me access to it on GitHub." : "If it is private, connect GitHub first."}`;
    if (!res?.ok) return `GitHub did not answer for ${repo} (${res?.status ?? "no connection"}).`;
    const items = (await res.json()) as Item[];
    if (!items.length) return `**${repo}** has nothing open.`;
    const prs = items.filter((i) => i.pull_request).length;
    return `**${repo}**: ${prs} open pull request${prs === 1 ? "" : "s"} and ${items.length - prs} open issue${items.length - prs === 1 ? "" : "s"}${items.length === 10 ? " in the newest 10" : ""}.\n${items.map(line).join("\n")}`;
  }
  if (!token) return "GitHub is not connected. They can connect it in Integrations.";
  const asks = [
    // GitHub refuses a search that does not say issue or pull request.
    ["Waiting for your review", "is:pull-request is:open review-requested:@me"],
    ["Issues assigned to you", "is:issue is:open assignee:@me"],
    ["Your open pull requests", "is:pull-request is:open author:@me"],
  ] as const;
  const parts = await Promise.all(
    asks.map(async ([name, q]) => {
      const res = await api(`/search/issues?${new URLSearchParams({ q, sort: "updated", per_page: "5" })}`, token).catch(() => null);
      if (!res?.ok) return { name, failed: true, items: [] as Item[] };
      return { name, failed: false, items: ((await res.json()) as { items: Item[] }).items };
    })
  );
  const failed = parts.filter((p) => p.failed).map((p) => p.name.toLowerCase());
  const found = parts.filter((p) => p.items.length).map((p) => `**${p.name}**\n${p.items.map(line).join("\n")}`);
  return [found.join("\n\n") || (failed.length ? "" : "Nothing on GitHub is waiting for you."), failed.length ? `I could not check: ${failed.join(", ")}.` : ""].filter(Boolean).join("\n\n");
}
