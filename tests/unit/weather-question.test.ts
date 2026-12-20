import { describe, expect, it } from "vitest";
import { parseWeatherQuestion, weatherFollowUp } from "../../src/tools/weather-card.js";

describe("weather questions", () => {
  it("takes a place typed in lowercase", () => {
    expect(parseWeatherQuestion("weather in lagos")).toEqual({ place: "Lagos" });
    expect(parseWeatherQuestion("what's the weather in port harcourt today")).toEqual({ place: "Port Harcourt" });
    expect(parseWeatherQuestion("how hot is it in the morning")).toEqual({ place: null });
    expect(parseWeatherQuestion("Whats the weather like?")).toEqual({ place: null });
  });

  it("reads a bare place as the rest of the question before it", () => {
    expect(weatherFollowUp("In lagos", "Whats the weather like?")).toEqual({ place: "Lagos" });
    expect(weatherFollowUp("In lagos", "remind me to call Ada")).toBeNull();
    expect(weatherFollowUp("in five minutes remind me", "weather?")).toBeNull();
  });
});
