import { describe, expect, it, vi } from "vitest";
import { diagramMenu } from "../src/diagram-menu/index.js";

describe("diagramMenu", () => {
  it("offers Export as PNG before SVG and the shortcuts dialog under Help", () => {
    const png = vi.fn();
    const svg = vi.fn();
    const shortcuts = vi.fn();
    const menu = diagramMenu({
      exports: { png: { onSelect: png }, svg: { onSelect: svg } },
      showKeyboardShortcuts: shortcuts,
    });
    expect(menu.export.map(({ id, label, icon }) => [id, label, icon])).toEqual([
      ["export-png", "Export as PNG", "file-image"],
      ["export-svg", "Export as SVG", "file-code-corner"],
    ]);
    expect(menu.help).toEqual([
      expect.objectContaining({
        kind: "dialog",
        id: "keyboard-shortcuts",
        label: "Keyboard shortcuts…",
        icon: "keyboard",
      }),
    ]);
    menu.export[0]!.onSelect();
    menu.export[1]!.onSelect();
    menu.help[0]!.onSelect();
    expect([png, svg, shortcuts].map((handler) => handler.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("adds Export as EGN with its key where the host is not the file", () => {
    const menu = diagramMenu({
      exports: {
        png: { onSelect: () => undefined },
        svg: { onSelect: () => undefined },
        egn: { onSelect: () => undefined, shortcut: "⌘S" },
      },
      showKeyboardShortcuts: () => undefined,
    });
    expect(menu.export.at(-1)).toMatchObject({
      id: "export-egn",
      label: "Export as EGN",
      shortcut: "⌘S",
    });
    expect(menu.export.at(-1)).not.toHaveProperty("icon");
  });
});
