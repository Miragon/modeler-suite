import { describe, expect, it } from "vitest";
import { diagramShortcuts, type ShortcutsChrome } from "../src/index.js";

const MESSAGES: ShortcutsChrome["messages"] = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomToActual: (percent) => `Zoom to ${percent}`,
  fit: "Fit to view",
  keyNames: { ctrl: "Ctrl", shift: "Shift", plus: "Plus", minus: "Minus" },
};

describe("diagramShortcuts", () => {
  it("names the chrome keys as the zoom panel does, per platform", () => {
    const mac = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES });
    expect(mac.map((group) => group.title)).toEqual(["View", "Edit", "Tools"]);
    expect(mac[0]!.rows.slice(0, 4)).toEqual([
      { action: "Zoom in", keys: ["⌘+"] },
      { action: "Zoom out", keys: ["⌘−"] },
      { action: "Zoom to 100%", keys: ["⌘0"] },
      { action: "Fit to view", keys: ["⇧1"] },
    ]);
    const other = diagramShortcuts({ platform: "other", lang: "en", messages: MESSAGES });
    expect(other[0]!.rows[0]).toEqual({ action: "Zoom in", keys: ["Ctrl+Plus"] });
    expect(other[1]!.rows.find((row) => row.action === "Redo")?.keys).toEqual([
      "Ctrl+Shift+Z",
      "Ctrl+Y",
    ]);
  });

  it("lists the value chain tools with their single keys", () => {
    const tools = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES })[2]!;
    expect(tools.rows.filter((row) => row.keys.length === 1 && row.keys[0]!.length === 1)).toEqual([
      { action: "Lasso", keys: ["L"] },
      { action: "Hand", keys: ["H"] },
      { action: "Space", keys: ["S"] },
      { action: "Connect", keys: ["C"] },
    ]);
  });

  it("puts the web app's file keys first, named as the File and Export entries are", () => {
    const groups = diagramShortcuts(
      { platform: "other", lang: "en", messages: { ...MESSAGES, openFile: "Open…" } },
      { fileKeys: true },
    );
    expect(groups.map((group) => group.title)).toEqual(["File", "View", "Edit", "Tools"]);
    expect(groups[0]!.rows).toEqual([
      { action: "Open…", keys: ["Ctrl+O"] },
      { action: "Export as JSON", keys: ["Ctrl+S"] },
    ]);
    const mac = diagramShortcuts(
      { platform: "mac", lang: "en", messages: MESSAGES },
      { fileKeys: true },
    );
    expect(mac[0]!.rows.map((row) => row.keys)).toEqual([["⌘O"], ["⌘S"]]);
  });

  it("leaves the File group out where the host owns the file (VS Code)", () => {
    const groups = diagramShortcuts({ platform: "mac", lang: "en", messages: MESSAGES });
    expect(groups.some((group) => group.title === "File")).toBe(false);
  });
});
