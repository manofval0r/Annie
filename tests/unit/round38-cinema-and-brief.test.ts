import { describe, expect, it } from "vitest";
import { runA2ANegotiation } from "../../src/tools/a2a.js";

describe("Round 38: Cinema A2A extraction & empty-seats fallback", () => {
  it("extracts movie title cleanly before interrogative clause ('doomsday are there any free seats?')", async () => {
    const res = await runA2ANegotiation({
      origin: "https://annie.example",
      prompt: "book me two tickets to doomsday are there any free seats?",
      existingCinemaSeats: [],
    });

    expect(res.venueType).toBe("cinema");
    expect(res.venueName.toLowerCase()).toContain("doomsday");
    expect(res.seatsOrParty).toMatch(/^Seats [EFG]\d/);
    expect(res.seatsOrParty).not.toBe("Seats ");
  });

  it("never emits empty '(Seats )' when every seat in the grid is already taken", async () => {
    const allTaken: string[] = [];
    for (const row of ["E", "F", "G"]) {
      for (let col = 1; col <= 8; col++) allTaken.push(`${row}${col}`);
    }

    const res = await runA2ANegotiation({
      origin: "https://annie.example",
      prompt: "book me 2 tickets to Doomsday tonight",
      existingCinemaSeats: allTaken,
    });

    expect(res.venueType).toBe("cinema");
    expect(res.seatsOrParty).toBe("Best available seats");
    expect(res.seatsOrParty).not.toMatch(/^\s*Seats\s*$/);
  });
});
