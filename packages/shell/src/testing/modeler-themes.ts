import type { Appearance, AppearanceChoice, Theme } from "../core/index.js";

/** What the web app's `<html>` carries and shows for a requested appearance (guide §13.3). */
export interface ExpectedWebMode {
  /** `data-cd-theme` on `<html>`. */
  carrier: Theme | "system";
  /** The mode the page shows under the emulated system preference. */
  effective: Appearance;
}

/**
 * The modes a modeler declares (`harness.themes`) and what the kit expects it to show for a
 * requested appearance, computed independently of the shell under test.
 */
export class ModelerThemes {
  private constructor(private readonly themes: readonly Theme[]) {}

  static of(themes: readonly Theme[]): ModelerThemes {
    return new ModelerThemes(themes);
  }

  /** The decision of guide §13.5. */
  expectedAppearance(requested: Appearance): Appearance {
    const fallback = this.themes[0];
    if (fallback === undefined)
      throw new Error("@miragon/modeler-shell conformance: harness.themes is empty");
    const theme = this.themes.includes(requested.theme) ? requested.theme : fallback;
    return requested.kontrast ? { theme, kontrast: requested.kontrast } : { theme };
  }

  /** The web app's mode under the stored `choice` and the emulated system preference. */
  expectedWebMode(requested: Appearance, choice: AppearanceChoice): ExpectedWebMode {
    const kontrast = requested.kontrast ? { kontrast: requested.kontrast } : {};
    if (!this.themes.includes("dark"))
      return { carrier: "light", effective: { theme: "light", ...kontrast } };
    if (choice === "system")
      return { carrier: "system", effective: { theme: requested.theme, ...kontrast } };
    return { carrier: choice, effective: { theme: choice, ...kontrast } };
  }
}
