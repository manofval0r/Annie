import { describe, expect, it } from "vitest";
import { isSpokenYes, spoken } from "../../web/src/components/spoken.js";

describe("what Annie says out loud", () => {
  it("reads words, not marks", () => {
    expect(spoken("## Friday\n1. **Dinner** at [Terra Kulture](https://a.b/c_(d)) 🍽️\n- See https://a.b/c for more").join(" ")).toBe("Friday. Dinner at Terra Kulture. See the link for more.");
    expect(spoken("It costs 3.50 today. *Soon* snake_case_name goes.").join(" ")).toBe("It costs 3.50 today. Soon snake_case_name goes.");
  });
  it("leaves tables and code to the screen", () => {
    expect(spoken("Here:\n\n| City | Temp |\n|---|---|\n| Lagos | 31 |\n\nWarm.\n```js\nx()\n```").join(" ")).toBe("Here: There's a table on the screen. Warm. There's some code on the screen.");
  });
  it("cuts a long answer short", () => {
    const said = spoken(Array.from({ length: 40 }, (_, i) => `This is sentence number ${i} of a long answer.`).join(" "));
    expect(said.at(-1)).toBe("The rest is on the screen.");
    expect(said.join(" ").length).toBeLessThan(700);
    expect(spoken("")).toEqual([]);
  });
});

describe("a yes said out loud", () => {
  it("never answers what waits for a tap", () => {
    for (const t of ["yes", "Yes, send it now", "yeah go on", "OK", "  \"Yes\"", "go ahead", "YES disconnect", "Yes, use my saved login for a.com and continue: book it"]) expect(isSpokenYes(t, true), t).toBe(true);
    for (const t of ["no", "what does it say", "yesterday's meeting", "change the time to 7", "okra soup"]) expect(isSpokenYes(t, true), t).toBe(false);
  });
  it("never confirms anything, even with nothing on the screen", () => {
    for (const t of ["yes disconnect", "Yes, do it: pay the bill", "yes cancel on netflix.com my plan", "YES apr-1f3c", "yes use my saved login for a.com"]) expect(isSpokenYes(t, false), t).toBe(true);
    for (const t of ["yes please", "yes, tomorrow too", "ok thanks", "yes and what about Friday"]) expect(isSpokenYes(t, false), t).toBe(false);
  });
});
