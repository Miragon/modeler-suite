import { describe, expect, it } from "vitest";
import { ShortcutKeys, type ShortcutsChrome } from "../src/index.js";

function chrome(platform: ShortcutsChrome["platform"]): ShortcutsChrome {
  return {
    platform,
    lang: "de",
    messages: {
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomToActual: (percent) => `Zoom to ${percent}`,
      fit: "Fit",
      keyNames: { ctrl: "Strg", shift: "Umschalt", plus: "Plus", minus: "Minus" },
    },
  };
}

describe("ShortcutKeys", () => {
  it("names the keys of macOS with symbols", () => {
    const keys = ShortcutKeys.of(chrome("mac"));
    expect(keys.command("O")).toBe("⌘O");
    expect(keys.redo()).toEqual(["⌘⇧Z"]);
    expect(keys.remove()).toEqual(["⌫"]);
    expect(keys.coarseArrows()).toEqual(["⇧←", "⇧↑", "⇧→", "⇧↓"]);
    expect(keys.shiftDrag()).toBe("⇧ Drag");
    expect(keys.viewGroup().rows.map((row) => row.keys)).toEqual([["⌘+"], ["⌘−"], ["⌘0"], ["⇧1"]]);
  });

  it("names the keys elsewhere in the chrome's words, with the percentage in its language", () => {
    const keys = ShortcutKeys.of(chrome("other"));
    expect(keys.undo()).toEqual(["Strg+Z"]);
    expect(keys.redo()).toEqual(["Strg+Umschalt+Z", "Strg+Y"]);
    expect(keys.remove()).toEqual(["Del", "Backspace"]);
    expect(keys.shiftDrag()).toBe("Umschalt+Drag");
    expect(keys.openFileRow()).toEqual({ action: "Open…", keys: ["Strg+O"] });
    const view = keys.viewGroup();
    expect(view.title).toBe("View");
    expect(view.rows.map((row) => row.keys)).toEqual([
      ["Strg+Plus"],
      ["Strg+Minus"],
      ["Strg+0"],
      ["Umschalt+1"],
    ]);
    expect(view.rows[2]!.action).toMatch(/^Zoom to 100\s%$/);
  });
});
