import { describe, expect, it } from "vitest";
import { deliveryReceipt, nextOccurrence, readPlace, readTags, scheduleReceipt, sendNames, shorten } from "../../src/core/tags.js";

describe("readTags", () => {
  it("reads delivery and timing tags and takes them out of the words", () => {
    const { tags, text } = readTags("remind me to call Tobi at 5 #now #telegram #email");
    expect(tags).toMatchObject({ when: "now", send: ["telegram", "email"] });
    expect(text).toBe("remind me to call Tobi at 5");
  });

  it("keeps old names working, and #phone means a notification", () => {
    expect(readTags("x #urgent").tags.when).toBe("now");
    expect(readTags("x #quiet").tags.when).toBe("later");
    expect(readTags("x #push #phone").tags.send).toEqual(["push"]);
  });

  it("lets the last of a one-only family win, and stacks send tags", () => {
    expect(readTags("#now x #later").tags.when).toBe("later");
    expect(readTags("#short #detail x").tags.length).toBe("detail");
    expect(readTags("x #daily #weekly").tags.repeat).toBe("weekly");
    expect(readTags("x #discord #discord #phone").tags.send).toEqual(["discord", "push"]);
  });

  it("leaves words that are not tags alone", () => {
    for (const s of ["post #marketing ideas", "see https://x.com/page#now", "issue no#now", "#nowadays", "#later2"]) {
      const out = readTags(s);
      expect(out.text).toBe(s);
      expect(out.tags.when).toBeNull();
    }
  });

  it("reads the safety tags in any letter case", () => {
    expect(readTags("#ASK email Ada #Draft #private").tags).toMatchObject({ ask: true, draft: true, private: true });
  });

  it("keeps the line breaks of a longer message", () => {
    expect(readTags("first line #now\nsecond line").text).toBe("first line \nsecond line");
  });
});

describe("receipts say what happened", () => {
  it("names one, two or three places", () => {
    expect(sendNames(["telegram"])).toBe("Telegram");
    expect(sendNames(["push", "telegram", "email"])).toBe("your phone, Telegram and your email");
  });

  it("says what could not be done", () => {
    expect(deliveryReceipt(["push"], ["telegram"])).toBe("Sent to your phone. I couldn't reach Telegram: connect it in Settings.");
    expect(deliveryReceipt([], [])).toBe("");
  });

  it("says when a scheduled thing will reach the person", () => {
    expect(scheduleReceipt(readTags("#later").tags)).toBe("No buzz: it goes in your morning brief.");
    expect(scheduleReceipt(readTags("#now #discord").tags)).toBe("I'll send it to Discord. It will buzz you even in quiet hours.");
  });
});

describe("#short", () => {
  it("keeps two sentences and drops the rest", () => {
    expect(shorten("One. Two! Three?\n\nMore below.")).toBe("One. Two!");
    expect(shorten("It is 30.5C today.")).toBe("It is 30.5C today.");
    expect(shorten("word ".repeat(200)).length).toBeLessThanOrEqual(280);
  });
});

describe("place tags", () => {
  it("takes out the person's own places only", () => {
    expect(readPlace("meet Ada #school #gym", ["home", "School"])).toEqual({ place: "School", text: "meet Ada #gym" });
    expect(readPlace("meet Ada", ["home"])).toEqual({ place: null, text: "meet Ada" });
  });
});

describe("repeat tags", () => {
  it("moves on a day, a weekday or a week at the same time", () => {
    expect(nextOccurrence("2026-03-06T09:00:00.000Z", "daily", "UTC")).toBe("2026-03-07T09:00:00.000Z");
    // 6 March 2026 is a Friday.
    expect(nextOccurrence("2026-03-06T09:00:00.000Z", "weekdays", "UTC")).toBe("2026-03-09T09:00:00.000Z");
    expect(nextOccurrence("2026-03-06T09:00:00.000Z", "weekly", "UTC")).toBe("2026-03-13T09:00:00.000Z");
  });

  it("keeps the clock time across a summer-time change", () => {
    // London moves from UTC to UTC+1 on 29 March 2026.
    expect(nextOccurrence("2026-03-28T09:00:00.000Z", "daily", "Europe/London")).toBe("2026-03-29T08:00:00.000Z");
  });
});
