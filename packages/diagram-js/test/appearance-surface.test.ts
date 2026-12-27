import { describe, expect, it } from "vitest";
import { appearanceSurface } from "../src/index.js";

describe("appearanceSurface", () => {
  it("writes a theme it draws, falls back to the first, and marks high contrast", () => {
    const container = document.createElement("div");
    const surface = appearanceSurface(
      () => container,
      ["light", "dark"],
      () => false,
    );
    surface.set({ theme: "dark", contrast: "high" });
    expect(container.dataset["cdTheme"]).toBe("dark");
    expect(container.dataset["cdKontrast"]).toBe("hoch");
    surface.set({ theme: "sepia" } as never);
    expect(container.dataset["cdTheme"]).toBe("light");
    expect(container.dataset["cdKontrast"]).toBeUndefined();
    surface.set(null as never);
    expect(container.dataset["cdTheme"]).toBe("light");
  });

  it("does nothing once the modeler is destroyed", () => {
    const container = document.createElement("div");
    appearanceSurface(
      () => container,
      ["light"],
      () => true,
    ).set({ theme: "light" });
    expect(container.hasAttribute("data-cd-theme")).toBe(false);
  });
});
