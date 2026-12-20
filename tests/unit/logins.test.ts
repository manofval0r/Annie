import { describe, expect, it } from "vitest";
import { normalizeSite, siteMatches } from "../../src/core/logins.js";
import { fillLoginPlaceholders } from "../../src/tools/browser.js";

const login = { site: "netflix.com", username: "me@x.test", password: "s3cret!" };

describe("saved logins stay on their own site", () => {
  it("cleans a site name and matches only it and its sub-domains", () => {
    expect(normalizeSite("https://www.Netflix.com/login")).toBe("netflix.com");
    expect(normalizeSite("not a site")).toBeNull();
    expect(siteMatches("www.netflix.com", "netflix.com")).toBe(true);
    expect(siteMatches("accounts.netflix.com", "netflix.com")).toBe(true);
    expect(siteMatches("netflix.com.evil.test", "netflix.com")).toBe(false);
    expect(siteMatches("evilnetflix.com", "netflix.com")).toBe(false);
  });

  it("fills the password only into a password field on the right site", () => {
    expect(fillLoginPlaceholders("{{password}}", { type: "password" }, "www.netflix.com", login)).toBe("s3cret!");
    expect(fillLoginPlaceholders("{{username}}", { type: "email" }, "netflix.com", login)).toBe("me@x.test");
    expect(fillLoginPlaceholders("{{password}}", { type: "text" }, "netflix.com", login)).toBeNull();
    expect(fillLoginPlaceholders("{{username}}", { type: "password" }, "netflix.com", login)).toBeNull();
    expect(fillLoginPlaceholders("{{password}}", { type: "password" }, "phish.test", login)).toBeNull();
    expect(fillLoginPlaceholders("{{password}}", { type: "password" }, "netflix.com", undefined)).toBeNull();
  });
});
