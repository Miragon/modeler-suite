import { describe, expect, it } from "vitest";

import { ThemeAppearance, VSCODE_COLOR_THEMES } from "./themes.js";
import { VsCodeThemeKind, WEBVIEW_THEME_BODY_CLASSES } from "../vscode-theme-kind.js";

describe("VSCODE_COLOR_THEMES", () => {
  it("are VS Code's four default themes, one per color theme kind", () => {
    expect(VSCODE_COLOR_THEMES.map(({ id, name, kind }) => [id, name, kind])).toEqual([
      ["light", "Default Light Modern", 1],
      ["dark", "Default Dark Modern", 2],
      ["high-contrast-dark", "Default High Contrast", 3],
      ["high-contrast-light", "Default High Contrast Light", 4],
    ]);
  });

  it("have ids usable in file names", () => {
    for (const { id } of VSCODE_COLOR_THEMES) expect(id).toMatch(/^[a-z-]+$/);
  });
});

describe("VsCodeThemeKind.workbenchClass", () => {
  it("is the theme type class of .monaco-workbench", () => {
    expect(
      [1, 2, 3, 4].map((kind) => VsCodeThemeKind.of(kind as 1 | 2 | 3 | 4).workbenchClass()),
    ).toEqual(["vs", "vs-dark", "hc-black", "hc-light"]);
  });
});

describe("VsCodeThemeKind.webviewBodyClasses", () => {
  it("gives High Contrast Light both high-contrast classes, as VS Code does for older extensions", () => {
    expect(VsCodeThemeKind.of(1).webviewBodyClasses()).toEqual(["vscode-light"]);
    expect(VsCodeThemeKind.of(2).webviewBodyClasses()).toEqual(["vscode-dark"]);
    expect(VsCodeThemeKind.of(3).webviewBodyClasses()).toEqual(["vscode-high-contrast"]);
    expect(VsCodeThemeKind.of(4).webviewBodyClasses()).toEqual([
      "vscode-high-contrast",
      "vscode-high-contrast-light",
    ]);
  });

  it("are sorted and among the classes the driver reads", () => {
    for (const kind of [1, 2, 3, 4] as const) {
      const classes = VsCodeThemeKind.of(kind).webviewBodyClasses();
      expect([...classes].sort()).toEqual(classes);
      for (const name of classes) expect(WEBVIEW_THEME_BODY_CLASSES).toContain(name);
    }
  });
});

describe("VsCodeThemeKind.webviewAppearance", () => {
  it("keeps a light-only modeler light and passes high contrast", () => {
    expect(
      [1, 2, 3, 4].map((kind) =>
        VsCodeThemeKind.of(kind as 1 | 2 | 3 | 4).webviewAppearance(["light"]),
      ),
    ).toEqual([
      { theme: "light" },
      { theme: "light" },
      { theme: "light", kontrast: "hoch" },
      { theme: "light", kontrast: "hoch" },
    ]);
  });

  it("follows the theme for a dark-capable modeler", () => {
    expect(
      [1, 2, 3, 4].map((kind) =>
        VsCodeThemeKind.of(kind as 1 | 2 | 3 | 4).webviewAppearance(["light", "dark"]),
      ),
    ).toEqual([
      { theme: "light" },
      { theme: "dark" },
      { theme: "dark", kontrast: "hoch" },
      { theme: "light", kontrast: "hoch" },
    ]);
  });
});

describe("describeAppearance", () => {
  it("names the theme and the contrast", () => {
    expect(new ThemeAppearance({ theme: "dark" }).describe()).toBe("dark");
    expect(new ThemeAppearance({ theme: "light", kontrast: "hoch" }).describe()).toBe(
      "light, hoch",
    );
    expect(new ThemeAppearance(undefined).describe()).toBe("no data-cd-theme");
  });
});
