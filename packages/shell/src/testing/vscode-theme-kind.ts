import {
  appearanceFromColorThemeKind,
  resolveAppearance,
  type Appearance,
  type Theme,
} from "../core/index.js";

/** `vscode.ColorThemeKind`: 1 Light, 2 Dark, 3 High Contrast, 4 High Contrast Light. */
export type ColorThemeKind = 1 | 2 | 3 | 4;

const WORKBENCH_CLASSES: Readonly<Record<ColorThemeKind, string>> = {
  1: "vs",
  2: "vs-dark",
  3: "hc-black",
  4: "hc-light",
};

// In the order VS Code's webview host page sets them: High Contrast Light keeps
// `vscode-high-contrast` for older extensions, so it carries both.
const WEBVIEW_BODY_CLASSES: Readonly<Record<ColorThemeKind, readonly string[]>> = {
  1: ["vscode-light"],
  2: ["vscode-dark"],
  3: ["vscode-high-contrast"],
  4: ["vscode-high-contrast-light", "vscode-high-contrast"],
};

/** Every theme class VS Code puts on a webview's `<body>`. */
export const WEBVIEW_THEME_BODY_CLASSES: readonly string[] = [
  "vscode-light",
  "vscode-dark",
  "vscode-high-contrast",
  "vscode-high-contrast-light",
];

/**
 * A VS Code color theme kind and what VS Code shows under it: the workbench's class, the webview's
 * body classes and what the shell's theme bridge shows in the webview.
 */
export class VsCodeThemeKind {
  private constructor(readonly kind: ColorThemeKind) {}

  static of(kind: ColorThemeKind): VsCodeThemeKind {
    return new VsCodeThemeKind(kind);
  }

  /** The VS Code color theme that requests `appearance` (guide §13.3). */
  static requesting(appearance: Appearance): VsCodeThemeKind {
    if (appearance.kontrast) return new VsCodeThemeKind(appearance.theme === "dark" ? 3 : 4);
    return new VsCodeThemeKind(appearance.theme === "dark" ? 2 : 1);
  }

  /** The class `.monaco-workbench` carries under the theme. */
  workbenchClass(): string {
    return WORKBENCH_CLASSES[this.kind];
  }

  /** The theme classes of a webview's `<body>` under the theme, sorted. */
  webviewBodyClasses(): readonly string[] {
    return [...WEBVIEW_BODY_CLASSES[this.kind]].sort();
  }

  /** The same classes in the order VS Code's webview host page adds them, as the stub does. */
  hostPageBodyClasses(): readonly string[] {
    return WEBVIEW_BODY_CLASSES[this.kind];
  }

  /**
   * What the shell's theme bridge shows in the webview under the theme, for a modeler that declares
   * `themes` (without a `colorTheme` setting): `["light"]` stays light, high contrast passes.
   */
  webviewAppearance(themes: readonly Theme[]): Appearance {
    return resolveAppearance(appearanceFromColorThemeKind(this.kind), themes);
  }
}
