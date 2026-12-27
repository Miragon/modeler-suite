import { describe, expect, it } from "vitest";
import { ModelerThemes } from "./modeler-themes.js";

describe("ModelerThemes.expectedAppearance", () => {
  it("never shows a mode the modeler cannot show, and lets high contrast through", () => {
    expect(ModelerThemes.of(["light"]).expectedAppearance({ theme: "dark" })).toEqual({
      theme: "light",
    });
    expect(
      ModelerThemes.of(["light"]).expectedAppearance({ theme: "dark", kontrast: "hoch" }),
    ).toEqual({
      theme: "light",
      kontrast: "hoch",
    });
    expect(ModelerThemes.of(["light", "dark"]).expectedAppearance({ theme: "dark" })).toEqual({
      theme: "dark",
    });
    expect(() => ModelerThemes.of([]).expectedAppearance({ theme: "dark" })).toThrow(
      /harness.themes is empty/,
    );
  });
});

describe("ModelerThemes.expectedWebMode (guide §13.3)", () => {
  it("expects light for a light-only modeler, the system or the choice for a dark-capable one", () => {
    expect(
      ModelerThemes.of(["light"]).expectedWebMode({ theme: "dark", kontrast: "hoch" }, "dark"),
    ).toEqual({
      carrier: "light",
      effective: { theme: "light", kontrast: "hoch" },
    });
    expect(
      ModelerThemes.of(["light", "dark"]).expectedWebMode({ theme: "dark" }, "system"),
    ).toEqual({
      carrier: "system",
      effective: { theme: "dark" },
    });
    expect(ModelerThemes.of(["light", "dark"]).expectedWebMode({ theme: "dark" }, "light")).toEqual(
      {
        carrier: "light",
        effective: { theme: "light" },
      },
    );
  });
});
