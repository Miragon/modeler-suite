import { describe, expect, it } from "vitest";
import { mapMenu, type MapMenuEntry } from "../src/map-menu/index.js";

const noop = () => undefined;

function select(entry: MapMenuEntry | undefined): void {
  if (!entry || entry.kind === "checkbox") throw new Error("not an entry that runs an action");
  entry.onSelect();
}

/** Explore mode as the menu sees it, with a count of its toggles. */
function exploreMode() {
  const state = { active: false, toggles: 0 };
  return {
    state,
    isActive: () => state.active,
    toggle: () => {
      state.active = !state.active;
      state.toggles += 1;
    },
  };
}

describe("mapMenu", () => {
  const menu = mapMenu({
    mapSize: noop,
    axisLabels: noop,
    exports: {
      png: { onSelect: noop },
      svg: { onSelect: noop },
      transparentPng: { onSelect: noop },
    },
    showKeyboardShortcuts: noop,
  });

  it("puts the two popovers in the Model group, as dialog entries that change the document", () => {
    expect(menu.model.map((entry) => [entry.kind, entry.id, entry.label])).toEqual([
      ["dialog", "map-size", "Map size…"],
      ["dialog", "x-axis-labels", "X-axis labels…"],
    ]);
    for (const entry of menu.model) {
      expect(entry.keepEnabledWhenReadOnly).toBeUndefined();
      expect(entry.icon).toBeUndefined();
      expect(entry.disabled).toBeUndefined();
    }
  });

  it("exports PNG first, then SVG, then the transparent variant (guide §5.4)", () => {
    expect(menu.export.map((entry) => [entry.label, entry.icon])).toEqual([
      ["Export as PNG", "file-image"],
      ["Export as SVG", "file-code-corner"],
      ["Export as PNG (4×, transparent)", undefined],
    ]);
  });

  it("offers the keyboard shortcuts in the Help group", () => {
    expect(menu.help.map((entry) => [entry.kind, entry.label, entry.icon])).toEqual([
      ["dialog", "Keyboard shortcuts…", "keyboard"],
    ]);
    expect(menu.help[0]).not.toHaveProperty("shortcut");
  });

  it("shows the chip of a key the host binds to the keyboard shortcuts", () => {
    const web = mapMenu({
      mapSize: noop,
      axisLabels: noop,
      exports: { png: { onSelect: noop }, svg: { onSelect: noop } },
      showKeyboardShortcuts: noop,
      shortcutsKey: "?",
    });
    expect(web.help[0]).toMatchObject({
      kind: "dialog",
      label: "Keyboard shortcuts…",
      shortcut: "?",
    });
  });

  it('puts "Map title…" first in the Model group where the host offers it', () => {
    let opened = 0;
    const withTitle = mapMenu({
      mapTitle: () => (opened += 1),
      mapSize: noop,
      axisLabels: noop,
      exports: { png: { onSelect: noop }, svg: { onSelect: noop } },
      showKeyboardShortcuts: noop,
    });
    expect(withTitle.model.map((entry) => [entry.kind, entry.id, entry.label])).toEqual([
      ["dialog", "map-title", "Map title…"],
      ["dialog", "map-size", "Map size…"],
      ["dialog", "x-axis-labels", "X-axis labels…"],
    ]);
    expect(withTitle.model[0]!.keepEnabledWhenReadOnly).toBeUndefined();
    select(withTitle.model[0]);
    expect(opened).toBe(1);
  });

  describe("with explore mode", () => {
    const explore = exploreMode();
    const exploring = mapMenu({
      explore,
      mapTitle: noop,
      mapSize: noop,
      axisLabels: noop,
      exports: { png: { onSelect: noop }, svg: { onSelect: noop } },
      showKeyboardShortcuts: noop,
    });

    it('starts the Model group with the "Explore mode" checkbox', () => {
      expect(exploring.model.map((entry) => [entry.kind, entry.id, entry.label])).toEqual([
        ["checkbox", "explore-mode", "Explore mode"],
        ["dialog", "map-title", "Map title…"],
        ["dialog", "map-size", "Map size…"],
        ["dialog", "x-axis-labels", "X-axis labels…"],
      ]);
      expect(exploring.model[0]!.icon).toBeUndefined();
    });

    it("keeps only the checkbox enabled on a read-only canvas, as it changes no document", () => {
      expect(exploring.model.map((entry) => entry.keepEnabledWhenReadOnly)).toEqual([
        true,
        undefined,
        undefined,
        undefined,
      ]);
      expect(exploring.model[0]!.disabled).toBeUndefined();
    });

    it("checks the checkbox and disables the entries that change the document while exploring", () => {
      const checkbox = exploring.model[0]!;
      if (checkbox.kind !== "checkbox") throw new Error("the first Model entry is no checkbox");
      const documentEntries = exploring.model.slice(1);
      explore.state.active = false;
      expect(checkbox.checked()).toBe(false);
      expect(documentEntries.map((entry) => entry.disabled?.())).toEqual([false, false, false]);
      explore.state.active = true;
      expect(checkbox.checked()).toBe(true);
      expect(documentEntries.map((entry) => entry.disabled?.())).toEqual([true, true, true]);
      expect(exploring.export.every((entry) => entry.disabled === undefined)).toBe(true);
      expect(exploring.help.every((entry) => entry.disabled === undefined)).toBe(true);
    });

    it("toggles explore mode to the state the checkbox asks for, never past it", () => {
      const checkbox = exploring.model[0]!;
      if (checkbox.kind !== "checkbox") throw new Error("the first Model entry is no checkbox");
      explore.state.active = false;
      explore.state.toggles = 0;
      checkbox.onToggle(true);
      expect(explore.state).toEqual({ active: true, toggles: 1 });
      checkbox.onToggle(true);
      expect(explore.state).toEqual({ active: true, toggles: 1 });
      checkbox.onToggle(false);
      expect(explore.state).toEqual({ active: false, toggles: 2 });
    });
  });

  it("adds the map file and JSON to the Export group, the file with its key chip", () => {
    const web = mapMenu({
      mapSize: noop,
      axisLabels: noop,
      exports: {
        png: { onSelect: noop },
        svg: { onSelect: noop },
        transparentPng: { onSelect: noop },
        json: { onSelect: noop },
        wmap: { onSelect: noop, shortcut: "⌘S" },
      },
      showKeyboardShortcuts: noop,
    });
    expect(web.export.map((entry) => [entry.id, entry.label])).toEqual([
      ["export-png", "Export as PNG"],
      ["export-svg", "Export as SVG"],
      ["export-png-transparent", "Export as PNG (4×, transparent)"],
      ["export-json", "Export as JSON"],
      ["export-wmap", "Export as .wmap"],
    ]);
    expect(web.export.at(-1)).toMatchObject({ kind: "action", shortcut: "⌘S" });
  });
});
