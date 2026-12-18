import { describe, expect, it } from "vitest";
import { buildWeatherCard, parseWeatherQuestion } from "../../src/tools/weather-card.js";

describe("parseWeatherQuestion", () => {
  it("finds the place in common phrasings", () => {
    expect(parseWeatherQuestion("what's the weather in Lagos?")).toEqual({ place: "Lagos" });
    expect(parseWeatherQuestion("Weather in Port Harcourt today")).toEqual({ place: "Port Harcourt" });
    expect(parseWeatherQuestion("how hot is it in Kano right now")).toEqual({ place: "Kano" });
    expect(parseWeatherQuestion("Lagos weather")).toEqual({ place: "Lagos" });
  });

  it("asks for the home place when none is named", () => {
    expect(parseWeatherQuestion("what's the weather?")).toEqual({ place: null });
    expect(parseWeatherQuestion("is it going to rain today")).toEqual({ place: null });
    expect(parseWeatherQuestion("weather here")).toEqual({ place: null });
  });

  it("ignores questions that only mention the word", () => {
    expect(parseWeatherQuestion("remind me to take an umbrella if the weather turns bad")).toBeNull();
    expect(parseWeatherQuestion("write a poem about weather")).toBeNull();
    expect(parseWeatherQuestion("whether or not to go")).toBeNull();
    expect(parseWeatherQuestion("what is the capital of Nigeria")).toBeNull();
    expect(parseWeatherQuestion("what temperature does water boil at")).toBeNull();
    expect(parseWeatherQuestion("sales forecast in Q3")).toBeNull();
    // Only a current reading exists, so a question about tomorrow goes to the normal answer.
    expect(parseWeatherQuestion("will it rain in Abuja tomorrow")).toBeNull();
  });
});

describe("buildWeatherCard", () => {
  it("makes a card and a plain sentence", () => {
    const { card, text } = buildWeatherCard("Lagos", { tempC: 31, rainProbability: 60, summary: "likely rain", uvIndex: 8, aqiAdvisory: "Poor air" }, "2026-12-17T10:00:00Z");
    expect(card).toEqual({
      type: "weather",
      place: "Lagos",
      tempC: 31,
      rainProbability: 60,
      summary: "likely rain",
      uvIndex: 8,
      airNote: "Poor air",
      asOf: "2026-12-17T10:00:00Z",
    });
    expect(text).toContain("31");
    expect(text).toContain("Lagos");
    expect(text).toMatch(/rain/);
  });

  it("leaves out the optional fields when unknown", () => {
    const { card } = buildWeatherCard("Kano", { tempC: 22, rainProbability: 0, summary: "mostly dry" }, "2026-12-17T10:00:00Z");
    expect(card).not.toHaveProperty("uvIndex");
    expect(card).not.toHaveProperty("airNote");
  });
});
