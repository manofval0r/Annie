import { describe, expect, it } from "vitest";
import { around, pageWords } from "../../src/tools/read-page.js";
import { datedDays, filmsOn, filmTimes, showtimes, venuesFor } from "../../src/tools/showtimes.js";

const silverbird = `<nav><a>Now Showing</a></nav><div><h2>Avengers: Doomsday</h2><span>02 hours 45 minutes</span><p>Showtime: FRI-WED: To be updated 25th December<br/>THUR: 12:30pm 3:30pm 6:30pm 9:30pm</p><p>Release: Dec 17, 2026</p></div><div><h2>Dune: Part Three</h2><p>THUR: 1:20pm</p><p>Release: Dec 17, 2026</p></div>`;
const genesis = `<h3>AVENGERS: DOOMSDAY</h3><p>Heroes must unite</p><div>09:55</div><div>12:45</div><div>09:55 Morning Show</div><div>12:45 Morning Show</div><h3>DUNE PART 3</h3><div>22:25</div>`;

describe("cinema times", () => {
  it("reads one film's times and stops at the next film", () => {
    expect(filmTimes(pageWords(silverbird), "avengers doomsday")).toBe('"Avengers: Doomsday" Showtime: FRI-WED: To be updated 25th December THUR: 12:30pm 3:30pm 6:30pm 9:30pm');
    expect(filmTimes(pageWords(genesis), "Avengers Doomsday")).toBe('"AVENGERS: DOOMSDAY" 09:55 12:45');
    expect(filmTimes(pageWords(genesis), "Wicked")).toBeNull();
    expect(filmsOn(pageWords(genesis))).toEqual(["AVENGERS: DOOMSDAY", "DUNE PART 3"]);
  });

  it("finds the cinema they mean", () => {
    expect(venuesFor("silverbird ikeja city mall").map((v) => v.name)).toEqual(["Silverbird Ikeja City Mall"]);
    expect(venuesFor("Lagos")).toHaveLength(5);
    expect(venuesFor("Lagos, Nigeria; usual cinema none").every((v) => v.city === "lagos")).toBe(true);
    expect(venuesFor("genesis abuja").map((v) => v.name)).toEqual(["Genesis Ceddi Plaza, Abuja"]);
  });

  it("says so when a page does not open, and never fills the gap", async () => {
    const out = await showtimes("Avengers Doomsday", "silverbird ikeja", new Date("2026-12-24T09:00:00Z"), "Africa/Lagos", async () => {
      throw new Error("down");
    });
    expect(out).toContain("did not open");
    expect(out.split("\n").slice(1).join()).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it("puts the date to a day", () => {
    expect(datedDays("Showtime: FRI-WED: To be updated 25th December THUR: 12:30pm", new Date("2026-12-24T00:00:00Z"))).toBe(
      "Showtime: Friday 25 December to Wednesday 30 December: To be updated 25th December Thursday 24 December (today): 12:30pm"
    );
  });
});

describe("reading a page", () => {
  it("drops the menu and keeps headlines", () => {
    expect(pageWords("<head><title>x</title></head><nav>Home Sport</nav><h2>Ceasefire &amp; talks</h2><p>In  force</p><script>1</script>")).toBe("## Ceasefire & talks\nIn force");
  });
  it("finds the part that matters on a long page", () => {
    const long = `${"filler line\n".repeat(900)}## Doomsday\n7:00pm\n${"more\n".repeat(900)}`;
    expect(around(long, "doomsday times")).toContain("7:00pm");
  });
});
