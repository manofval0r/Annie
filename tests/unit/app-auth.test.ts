import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createLoginCode,
  isPkceChallenge,
  redeemLoginCode,
  refreshAppSession,
  revokeAppSession,
  signAccessToken,
  verifyAccessToken,
} from "../../src/core/app-auth.js";
import { signSessionToken, verifySessionToken } from "../../src/core/session.js";

const T0 = Date.parse("2026-12-15T09:00:00Z");
const MIN = 60_000;
const DAY = 86_400_000;
const USER = "usr-g-ada";
const VERIFIER = "v".repeat(43);
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("migrations/0018_app_sessions.sql", "utf8"));
  const stmt = (query: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(query, v),
    first: async () => (sql.prepare(query).get(...(args as never[])) as never) ?? null,
    run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...(args as never[])).changes) } }),
  });
  return { sql, prepare: (query: string) => stmt(query) };
}

describe("app access tokens", () => {
  it("name the user until they expire after 15 minutes", () => {
    const token = signAccessToken(USER, T0);
    expect(verifyAccessToken(token, T0 + 14 * MIN)).toBe(USER);
    expect(verifyAccessToken(token, T0 + 15 * MIN)).toBeNull();
  });

  it("are refused when tampered with", () => {
    const [prefix, , sig] = signAccessToken(USER, T0).split(".");
    const other = signAccessToken("usr-g-eve", T0).split(".")[1];
    expect(verifyAccessToken(`${prefix}.${other}.${sig}`, T0)).toBeNull();
    for (const bad of ["", "annie_at.", "annie_at.a.b", "nonsense"]) expect(verifyAccessToken(bad, T0)).toBeNull();
  });

  it("and web cookies cannot stand in for each other", () => {
    const access = signAccessToken(USER, T0);
    const cookie = signSessionToken(USER, T0);
    expect(verifySessionToken(access, T0)).toBeNull();
    expect(verifySessionToken(access.slice("annie_at.".length), T0)).toBeNull();
    expect(verifyAccessToken(cookie, T0)).toBeNull();
    expect(verifyAccessToken(`annie_at.${cookie}`, T0)).toBeNull();
  });
});

describe("app sign-in codes and sessions", () => {
  let db: ReturnType<typeof makeD1>;
  beforeEach(() => {
    db = makeD1();
  });
  const signIn = async (now = T0) =>
    (await redeemLoginCode(db as never, await createLoginCode(db as never, USER, CHALLENGE, now), VERIFIER, now))!;
  const refresh = (token: string, now: number) => refreshAppSession(db as never, token, now);

  it("accept only S256-shaped challenges", () => {
    expect(isPkceChallenge(CHALLENGE)).toBe(true);
    for (const bad of [undefined, "", "short", `${CHALLENGE}=`, "a".repeat(42) + "!"]) expect(isPkceChallenge(bad)).toBe(false);
  });

  it("a code signs in once", async () => {
    const code = await createLoginCode(db as never, USER, CHALLENGE, T0);
    const results = await Promise.all([1, 2].map(() => redeemLoginCode(db as never, code, VERIFIER, T0)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.find(Boolean)).toMatchObject({ userId: USER });
  });

  it("a code is useless with the wrong verifier, and is then spent", async () => {
    const code = await createLoginCode(db as never, USER, CHALLENGE, T0);
    expect(await redeemLoginCode(db as never, code, "x".repeat(43), T0)).toBeNull();
    expect(await redeemLoginCode(db as never, code, VERIFIER, T0)).toBeNull();
  });

  it("a code expires after 2 minutes", async () => {
    const code = await createLoginCode(db as never, USER, CHALLENGE, T0);
    expect(await redeemLoginCode(db as never, code, VERIFIER, T0 + 2 * MIN)).toBeNull();
  });

  it("stores neither codes nor refresh tokens in plain text", async () => {
    const code = await createLoginCode(db as never, USER, CHALLENGE, T0);
    const { refreshToken } = await signIn();
    const rows = JSON.stringify([
      db.sql.prepare("SELECT * FROM app_login_codes").all(),
      db.sql.prepare("SELECT * FROM app_sessions").all(),
    ]);
    expect(rows).not.toContain(code);
    expect(rows).not.toContain(refreshToken);
  });

  it("each refresh returns a new token that works in turn", async () => {
    const first = await signIn();
    const second = (await refresh(first.refreshToken, T0 + 15 * MIN))!;
    expect(second.userId).toBe(USER);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    const third = (await refresh(second.refreshToken, T0 + 30 * MIN))!;
    expect(third.refreshToken).not.toBe(second.refreshToken);
  });

  it("a retry after a lost reply gets the same new token", async () => {
    const first = await signIn();
    const [a, b] = await Promise.all([refresh(first.refreshToken, T0 + MIN), refresh(first.refreshToken, T0 + MIN)]);
    const retry = await refresh(first.refreshToken, T0 + 2 * MIN);
    expect(b).toEqual(a);
    expect(retry).toEqual(a);
    expect(await refresh(a!.refreshToken, T0 + 20 * MIN)).not.toBeNull();
  });

  it("an old token used later ends the session for everyone holding it", async () => {
    const first = await signIn();
    const second = (await refresh(first.refreshToken, T0 + MIN))!;
    expect(await refresh(first.refreshToken, T0 + 4 * MIN)).toBeNull();
    expect(await refresh(second.refreshToken, T0 + 4 * MIN)).toBeNull();
  });

  it("a forged token neither works nor ends the real session", async () => {
    const { refreshToken } = await signIn();
    const forged = refreshToken.slice(0, -4) + (refreshToken.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(await refresh(forged, T0 + MIN)).toBeNull();
    await revokeAppSession(db as never, forged);
    expect(await refresh(refreshToken, T0 + MIN)).not.toBeNull();
  });

  it("a session ends 60 days after its last use, not its first", async () => {
    const first = await signIn();
    const second = (await refresh(first.refreshToken, T0 + 59 * DAY))!;
    const third = (await refresh(second.refreshToken, T0 + 118 * DAY))!;
    expect(third).not.toBeNull();
    expect(await refresh(third.refreshToken, T0 + 178 * DAY)).toBeNull();
  });

  it("signing out ends that phone only", async () => {
    const phone = await signIn();
    const tablet = await signIn();
    await revokeAppSession(db as never, phone.refreshToken);
    expect(await refresh(phone.refreshToken, T0 + MIN)).toBeNull();
    expect(await refresh(tablet.refreshToken, T0 + MIN)).not.toBeNull();
  });
});
