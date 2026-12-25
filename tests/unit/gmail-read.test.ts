import { describe, expect, it } from "vitest";
import { parseIntentDeterministic } from "../../src/llm/provider.js";
import { askedEmail, emailText, followUpEmail } from "../../src/tools/gmail-read.js";

const data = (s: string) => Buffer.from(s).toString("base64url");

describe("reading one email", () => {
  it("tells one email apart from the whole inbox, in either spelling", () => {
    expect(askedEmail("Summarise this email")).toEqual({ place: 0, from: "" });
    expect(askedEmail("summarize the second email")).toEqual({ place: 1, from: "" });
    expect(askedEmail("what does the email from Ada say")).toEqual({ place: 0, from: "Ada" });
    for (const t of ["summarize my emails", "email summary", "check my inbox", "send an email to Ada"]) expect(askedEmail(t)).toBeNull();
    expect(parseIntentDeterministic("Summarise this email").params).toMatchObject({ open: 0 });
  });

  it("takes the plain text, else strips the HTML", () => {
    expect(emailText({ parts: [{ mimeType: "text/html", body: { data: data("<p>no</p>") } }, { mimeType: "text/plain", body: { data: data("Pay  Friday") } }] })).toBe("Pay Friday");
    expect(emailText({ mimeType: "text/html", body: { data: data("<style>a{}</style><p>Hello&nbsp;there</p>") } })).toBe("Hello there");
  });
});

describe("follow-ups", () => {
  it("knows 'it' means an email only right after email talk", () => {
    expect(followUpEmail("summarise it", "check my inbox")).toEqual({ place: 0, from: "" });
    expect(followUpEmail("what does the second one say?", "any unread emails?")).toEqual({ place: 1, from: "" });
    expect(followUpEmail("summarise it", "what's the weather")).toBeNull();
    expect(followUpEmail("remind me about it", "check my inbox")).toBeNull();
  });
});
