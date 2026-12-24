import { describe, expect, it } from "vitest";
import { describeShown, pointedAt, type Shown } from "../../src/core/on-screen.js";

const mail = (id: string, from: string, title: string): Shown => ({ kind: "email", id, from, title });
// The list Annie showed on 24 December.
const unread = [mail("m1", "Rive", "Rive Realm now pays creators"), mail("m2", "Glassdoor Jobs", "5 new jobs"), mail("m3", "Mobbin", "Holiday deal")];
const older = [mail("r9", "Rive", "Introducing the Rive CLI"), mail("m9", "Indeed", "Web Developer Intern")];

describe("what a message points at", () => {
  it.each([
    ["Tell me more about the rive email", "m1"],
    ["tell me about the Rive email.", "m1"],
    ["can you open the glasdoor email", "m2"],
    ["What does the second one say?", "m2"],
    ["tell me more about it", "m1"],
    ["summarise that email", "m1"],
    ["read the last one", "m3"],
    ["Open email: Holiday deal", "m3"],
    ["okay, open the indeed email", "m9"],
  ])("%s", (said, id) => expect(pointedAt(said, [unread, older])?.id).toBe(id));

  it.each(["show me the rive emails", "tell me about all rive emails", "find the rive email from last year", "reply to the rive email", "remind me about the rive email", "tell me about the netflix email", "what's the weather", "tell me about the history of Rome", "check my unread emails", "what is the capital of France", "/brief"])(
    "leaves alone: %s",
    (said) => expect(pointedAt(said, [unread, older])).toBeNull()
  );

  it("takes a bare number as the next of the list", () => {
    expect(pointedAt("and the third?", [[unread[1]], unread, older])?.id).toBe("m3");
    expect(pointedAt("what about the second one", [unread])?.id).toBe("m2");
    expect(pointedAt("the first world war", [unread])).toBeNull();
  });

  it("counts in the list, even after one email of it was opened", () => {
    expect(pointedAt("open the second one", [[unread[0]], unread])?.id).toBe("m2");
    expect(pointedAt("what does it say", [[unread[1]], unread])?.id).toBe("m2");
  });

  it("names each thing once for the model", () => {
    const { text, refs } = describeShown([[unread[0]], unread]);
    expect(text.split("\n")).toHaveLength(3);
    expect(refs.get("E2")?.id).toBe("m2");
  });
});
