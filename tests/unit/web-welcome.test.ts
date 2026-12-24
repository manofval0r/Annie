import { describe, expect, it } from "vitest";
import { setWelcomed, welcomed } from "../../web/src/components/profile.js";

const store = (kept: Record<string, string> = {}) => ({ getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } });

describe("the web's welcome step", () => {
  it("shows once, and never again after it is answered or skipped, whoever signs in next", () => {
    const s = store();
    expect(welcomed(s, "web:1")).toBe(false);
    setWelcomed(s);
    expect(welcomed(s, "web:1")).toBe(true);
    expect(welcomed(s, "usr-2")).toBe(true);
  });
  it("leaves alone anyone the older welcomes already asked", () => {
    expect(welcomed(store({ "annie-onboarded": "1" }), "web:1")).toBe(true);
    expect(welcomed(store({ "annie-named:usr-2": "1" }), "usr-2")).toBe(true);
  });
  it("stays away when the browser keeps nothing, rather than asking on every visit", () => {
    expect(welcomed({ getItem: () => { throw new Error("blocked"); } }, "web:1")).toBe(true);
  });
});
