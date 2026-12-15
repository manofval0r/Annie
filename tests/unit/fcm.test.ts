import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { parseServiceAccount, sendFcm } from "../../src/tools/fcm.js";

function account() {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return JSON.stringify({
    project_id: "demo-1",
    client_email: "push@demo-1.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}

describe("parseServiceAccount", () => {
  it("accepts a service account and rejects junk", () => {
    expect(parseServiceAccount(account())?.project_id).toBe("demo-1");
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount("not json")).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ project_id: "x" }))).toBeNull();
  });
});

describe("sendFcm", () => {
  const payload = { title: "Reminder", body: "Stretch", url: "https://anny-bre.pages.dev", actions: [{ action: "a", title: "A" }] };

  function fakeFetch(statusFor: (token: string) => number) {
    const calls: Array<{ url: string; body: any; auth?: string }> = [];
    const fn = (async (url: string, init: any) => {
      if (String(url).includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
      const body = JSON.parse(init.body);
      calls.push({ url: String(url), body, auth: init.headers.authorization });
      return new Response("{}", { status: statusFor(body.message.token) });
    }) as unknown as typeof fetch;
    return { fn, calls };
  }

  it("sends a data-only message to each phone and reports dead tokens", async () => {
    const sa = parseServiceAccount(account())!;
    const { fn, calls } = fakeFetch((t) => (t === "dead" ? 404 : 200));
    const out = await sendFcm(sa, [{ id: "1", token: "live" }, { id: "2", token: "dead" }], payload, fn);
    expect(out).toEqual({ sent: 1, expiredIds: ["2"] });
    expect(calls[0].url).toBe("https://fcm.googleapis.com/v1/projects/demo-1/messages:send");
    expect(calls[0].auth).toBe("Bearer tok");
    expect(calls[0].body.message.notification).toBeUndefined();
    expect(calls[0].body.message.data).toMatchObject({ title: "Reminder", body: "Stretch", url: "https://anny-bre.pages.dev" });
    expect(JSON.parse(calls[0].body.message.data.actions)).toEqual([{ action: "a", title: "A" }]);
  });

  it("keeps a token when Firebase has a temporary fault", async () => {
    const sa = parseServiceAccount(account())!;
    const { fn } = fakeFetch(() => 503);
    expect(await sendFcm(sa, [{ id: "1", token: "t" }], payload, fn)).toEqual({ sent: 0, expiredIds: [] });
  });

  it("does nothing without phones", async () => {
    const sa = parseServiceAccount(account())!;
    const { fn, calls } = fakeFetch(() => 200);
    expect(await sendFcm(sa, [], payload, fn)).toEqual({ sent: 0, expiredIds: [] });
    expect(calls).toHaveLength(0);
  });
});
