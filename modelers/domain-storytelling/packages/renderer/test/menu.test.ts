import { describe, expect, it, vi } from "vitest";
import { diagramMenu } from "../src/diagram-menu/index.js";

const replay = {
  isPossible: () => true,
  isRunning: () => false,
  start: () => undefined,
  stop: () => undefined,
};
const model = { replay, showStoryProperties: () => undefined, showStoryIcons: () => undefined };
const exports = { png: { onSelect: () => undefined }, svg: { onSelect: () => undefined } };
const showKeyboardShortcuts = () => undefined;

describe("diagramMenu", () => {
  it("opens the story's properties and its icons from the Model group", () => {
    const showStoryProperties = vi.fn();
    const showStoryIcons = vi.fn();
    const menu = diagramMenu({
      model: { replay, showStoryProperties, showStoryIcons },
      exports,
      showKeyboardShortcuts,
    });
    expect(menu.model.map(({ kind, id, label }) => [kind, id, label])).toEqual([
      ["checkbox", "replay-story", "Replay story"],
      ["dialog", "story-properties", "Story properties…"],
      ["dialog", "story-icons", "Icons…"],
    ]);
    for (const [index, opened] of [showStoryProperties, showStoryIcons].entries()) {
      const entry = menu.model[index + 1]!;
      expect(entry).not.toHaveProperty("keepEnabledWhenReadOnly");
      if (entry.kind === "dialog") entry.onSelect();
      expect(opened).toHaveBeenCalledOnce();
    }
  });

  it("toggles the replay, on a read-only story too, and only for a story that has sentences", () => {
    const state = { possible: false, running: false };
    const toggled = {
      isPossible: () => state.possible,
      isRunning: () => state.running,
      start: vi.fn(() => void (state.running = true)),
      stop: vi.fn(() => void (state.running = false)),
    };
    const [entry] = diagramMenu({
      model: { ...model, replay: toggled },
      exports,
      showKeyboardShortcuts,
    }).model;
    if (entry?.kind !== "checkbox") throw new Error("the replay is no toggle");
    expect(entry.keepEnabledWhenReadOnly).toBe(true);
    expect(entry.disabled!()).toBe(true);
    state.possible = true;
    expect(entry.disabled!()).toBe(false);

    expect(entry.checked()).toBe(false);
    entry.onToggle(true);
    expect(toggled.start).toHaveBeenCalledOnce();
    expect(entry.checked()).toBe(true);
    entry.onToggle(false);
    expect(toggled.stop).toHaveBeenCalledOnce();
  });

  it("offers Export as PNG before SVG and the shortcuts dialog under Help", () => {
    const png = vi.fn();
    const svg = vi.fn();
    const shortcuts = vi.fn();
    const menu = diagramMenu({
      model,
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
      model,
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
