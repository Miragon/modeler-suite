/** The modes a Miragon modeler can show (guide §13.3). */
export type Theme = "light" | "dark";

/** High contrast; written as `data-cd-kontrast="hoch"` on the same element as `data-cd-theme`. */
export type Kontrast = "hoch";

export interface Appearance {
  theme: Theme;
  kontrast?: Kontrast | undefined;
}

/**
 * The one appearance decision of guide §13.5: a theme the modeler cannot show is never shown
 * (`themes[0]` wins, so `["light"]` stays light whatever the host requests); `kontrast` always
 * passes through. Throws when `themes` is empty.
 */
export function resolveAppearance(requested: Appearance, themes: readonly Theme[]): Appearance {
  const [fallback] = themes;
  if (fallback === undefined) {
    throw new Error(
      "@miragon/modeler-shell: resolveAppearance needs at least one theme the modeler can show",
    );
  }
  const theme = themes.includes(requested.theme) ? requested.theme : fallback;
  return ShellAppearance.of({ theme, kontrast: requested.kontrast }).plain();
}

/**
 * The appearance VS Code requests for `vscode.window.activeColorTheme.kind`:
 * 1 Light → light, 2 Dark → dark, 3 HighContrast → dark + hoch, 4 HighContrastLight → light + hoch;
 * any other value → light.
 */
export function appearanceFromColorThemeKind(kind: number): Appearance {
  switch (kind) {
    case 2:
      return { theme: "dark" };
    case 3:
      return { theme: "dark", kontrast: "hoch" };
    case 4:
      return { theme: "light", kontrast: "hoch" };
    default:
      return { theme: "light" };
  }
}

/** The values of the setting `miragon.<modeler>.colorTheme` (it ships once a modeler can show dark). */
export type ColorThemeSetting = "automatic" | "light" | "dark";

/**
 * The requested appearance in an IDE host: the setting's theme unless it is `automatic` (or
 * missing), the contrast always from the color theme kind.
 */
export function requestedAppearance(
  kind: number,
  setting?: ColorThemeSetting | undefined,
): Appearance {
  const fromKind = appearanceFromColorThemeKind(kind);
  const theme = setting === "light" || setting === "dark" ? setting : fromKind.theme;
  return ShellAppearance.of({ theme, kontrast: fromKind.kontrast }).plain();
}

/**
 * The fallback signal inside a VS Code webview: the body classes `vscode-high-contrast-light`
 * (checked first, VS Code adds `vscode-high-contrast` to it as well), `vscode-high-contrast`,
 * `vscode-dark`, `vscode-light`. `undefined` when none is set. Never use them for styling.
 */
export function appearanceFromBodyClasses(classes: Iterable<string>): Appearance | undefined {
  const present = new Set(classes);
  if (present.has("vscode-high-contrast-light")) return { theme: "light", kontrast: "hoch" };
  if (present.has("vscode-high-contrast")) return { theme: "dark", kontrast: "hoch" };
  if (present.has("vscode-dark")) return { theme: "dark" };
  if (present.has("vscode-light")) return { theme: "light" };
  return undefined;
}

/**
 * VS Code's `workbench.reduceMotion` as the webview sees it: the body class `vscode-reduce-motion`
 * (the webview host page sets it). Never use it for styling; the shell mirrors it as
 * `REDUCED_MOTION_CLASS` on `<html>`.
 */
export function reducedMotionFromBodyClasses(classes: Iterable<string>): boolean {
  return new Set(classes).has("vscode-reduce-motion");
}

/**
 * On `<html>` while the host asks for reduced motion although the OS does not (VS Code's
 * `workbench.reduceMotion`): the shell's animations stop as under `prefers-reduced-motion`, and an
 * explicit fit jumps.
 */
export const REDUCED_MOTION_CLASS = "cd-shell-reduce-motion";

export interface AppearanceAttributes {
  "data-cd-theme": Theme;
  "data-cd-kontrast"?: Kontrast;
}

/**
 * An appearance as the shell writes it: plain and JSON-safe (only the one known `kontrast` passes,
 * no `kontrast: undefined` key), as the attributes of `<html>` or the modeler container, and
 * compared by both attributes.
 */
export class ShellAppearance {
  private constructor(
    readonly theme: Theme,
    readonly kontrast: Kontrast | undefined,
  ) {}

  static of(appearance: Appearance): ShellAppearance {
    return new ShellAppearance(
      appearance.theme,
      appearance.kontrast === "hoch" ? appearance.kontrast : undefined,
    );
  }

  /** The plain appearance, without a `kontrast` key when there is none. */
  plain(): Appearance {
    return this.kontrast ? { theme: this.theme, kontrast: this.kontrast } : { theme: this.theme };
  }

  /** The attributes for `<html>` (own document) or the modeler container (foreign page). */
  attributes(): AppearanceAttributes {
    return this.kontrast
      ? { "data-cd-theme": this.theme, "data-cd-kontrast": this.kontrast }
      : { "data-cd-theme": this.theme };
  }

  /** Whether `other` shows the same, both attributes. */
  equals(other: Appearance | undefined): boolean {
    return (
      other !== undefined &&
      other.theme === this.theme &&
      (other.kontrast === "hoch" ? "hoch" : undefined) === this.kontrast
    );
  }
}
