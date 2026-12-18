import { describe, expect, it } from "vitest";
import { deliveryReceipt, readTags, scheduleReceipt, sendNames } from "../../src/core/tags.js";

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
