import { beforeEach, describe, expect, it } from "vitest";
import { LegendPreference } from "../src/preferences";

beforeEach(() => localStorage.clear());

describe("the legend state", () => {
  it("is unknown before the first toggle and then follows it", () => {
    const preference = new LegendPreference();
    expect(preference.read()).toBeUndefined();
    preference.write(false);
    expect(preference.read()).toBe(false);
    preference.write(true);
    expect(preference.read()).toBe(true);
  });
});
