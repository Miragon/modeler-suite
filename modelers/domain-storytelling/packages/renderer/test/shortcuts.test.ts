import { describe, expect, it } from "vitest";
import { diagramShortcuts, type ShortcutsChrome } from "../src/diagram-menu/index.js";

const MESSAGES: ShortcutsChrome["messages"] = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomToActual: (percent) => `Zoom to ${percent}`,
  fit: "Fit to view",
  keyNames: { ctrl: "Ctrl", shift: "Shift", plus: "Plus", minus: "Minus" },
};

describe("diagramShortcuts", () => {
  it("names the keys per platform, the chrome's zoom keys as its tooltips do", () => {
    const mac = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES });
    expect(mac.map((group) => group.title)).toEqual(["View", "Edit", "Tools", "Replay"]);
    expect(mac[0]!.rows.slice(0, 4)).toEqual([
      { action: "Zoom in", keys: ["⌘+"] },
      { action: "Zoom out", keys: ["⌘−"] },
      { action: "Zoom to 100%", keys: ["⌘0"] },
      { action: "Fit to view", keys: ["⇧1"] },
    ]);
    const other = diagramShortcuts({ platform: "other", lang: "de", messages: MESSAGES });
    expect(other[0]!.rows[2]).toEqual({
      action: `Zoom to ${new Intl.NumberFormat("de", { style: "percent" }).format(1)}`,
      keys: ["Ctrl+0"],
    });
    expect(other[1]!.rows.find((row) => row.action === "Redo")!.keys).toEqual([
      "Ctrl+Shift+Z",
      "Ctrl+Y",
    ]);
    expect(other[1]!.rows.find((row) => row.action === "Delete")!.keys).toEqual([
      "Del",
      "Backspace",
    ]);
  });

  it("lists the arrow keys that move the selection, as the other modelers do", () => {
    const [, edit] = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES });
    expect(edit!.rows.slice(-2)).toEqual([
      { action: "Move selection", keys: ["←", "↑", "→", "↓"] },
      { action: "Move selection in large steps", keys: ["⇧←", "⇧↑", "⇧→", "⇧↓"] },
    ]);
  });

  it("lists the tools of the palette with the keys their entries show", () => {
    const groups = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES });
    const tools = groups.find(({ title }) => title === "Tools")!;
    expect(tools.rows.map((row) => [row.action, row.keys])).toEqual([
      ["Lasso", ["L"]],
      ["Lasso by dragging", ["⇧ Drag"]],
      ["Hand", ["H"]],
      ["Hand while held", ["Space"]],
      ["Space", ["S"]],
    ]);
  });

  it("lists the keys of a running replay last", () => {
    const replay = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES }).at(-1)!;
    expect(replay.title).toBe("Replay");
    expect(replay.rows.map((row) => [row.action, row.keys])).toEqual([
      ["Next sentence", ["→", "Page Down"]],
      ["Previous sentence", ["←", "Page Up"]],
      ["First sentence", ["Home"]],
      ["Last sentence", ["End"]],
      ["Exit replay", ["Esc"]],
    ]);
  });

  it("puts the web app's File keys first, Export as EGN among them", () => {
    const groups = diagramShortcuts(
      { platform: "other", lang: "en", messages: { ...MESSAGES, openFile: "Open file…" } },
      { fileKeys: true },
    );
    expect(groups[0]).toEqual({
      title: "File",
      rows: [
        { action: "Open file…", keys: ["Ctrl+O"] },
        { action: "Export as EGN", keys: ["Ctrl+S"] },
      ],
    });
  });
});
