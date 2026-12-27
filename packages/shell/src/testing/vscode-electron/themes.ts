import type { Appearance } from "../../core/index.js";
import type { ColorThemeKind } from "../vscode-theme-kind.js";

/** A VS Code color theme the smoke test switches to through `workbench.colorTheme`. */
export interface VsCodeColorTheme {
  /** File-name-safe id, used in screenshot names: `light`, `dark`, `high-contrast-dark`, `high-contrast-light`. */
  id: string;
  /** The value of `workbench.colorTheme`. */
  name: string;
  /** `vscode.ColorThemeKind` of the theme. */
  kind: ColorThemeKind;
}

/** VS Code's four default themes, one per `ColorThemeKind`. */
export const VSCODE_COLOR_THEMES: readonly VsCodeColorTheme[] = [
  { id: "light", name: "Default Light Modern", kind: 1 },
  { id: "dark", name: "Default Dark Modern", kind: 2 },
  { id: "high-contrast-dark", name: "Default High Contrast", kind: 3 },
  { id: "high-contrast-light", name: "Default High Contrast Light", kind: 4 },
];

/**
 * An appearance the smoke test read, as its summary and failures name it.
 */
export class ThemeAppearance {
  constructor(private readonly appearance: Appearance | undefined) {}

  /** `light`, `dark`, `light, hoch`; `no data-cd-theme` without one. */
  describe(): string {
    const appearance = this.appearance;
    if (!appearance) return "no data-cd-theme";
    return appearance.kontrast ? `${appearance.theme}, ${appearance.kontrast}` : appearance.theme;
  }
}
