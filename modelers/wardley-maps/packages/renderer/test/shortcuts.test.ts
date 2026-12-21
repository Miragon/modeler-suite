import { describe, expect, it } from "vitest";
import { mapShortcuts, type ShortcutsChrome } from "../src/map-menu/index.js";

function chrome(platform: "mac" | "other"): ShortcutsChrome {
  return {
    platform,
    lang: "en",
    messages: {
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomToActual: (percent) => `Zoom to ${percent}`,
      fit: "Fit to view",
      keyNames: { ctrl: "Ctrl", shift: "Shift", plus: "Plus", minus: "Minus" },
    },
  };
}

describe("mapShortcuts", () => {
  it("groups the shortcuts as View, Edit, the tools and the map", () => {
    expect(mapShortcuts(chrome("mac")).map((group) => group.title)).toEqual([
      "View",
      "Edit",
      "Tools",
      "Map",
    ]);
  });

  it("names the zoom keys as the zoom panel does: 100 % on ⌘0, fit on Shift+1", () => {
    const view = (platform: "mac" | "other") =>
      mapShortcuts(chrome(platform))[0]!.rows.map((row) => [row.action, ...row.keys]);
    expect(view("mac")).toEqual([
      ["Zoom in", "⌘+"],
      ["Zoom out", "⌘−"],
      ["Zoom to 100%", "⌘0"],
      ["Fit to view", "⇧1"],
    ]);
    expect(view("other")).toEqual([
      ["Zoom in", "Ctrl+Plus"],
      ["Zoom out", "Ctrl+Minus"],
      ["Zoom to 100%", "Ctrl+0"],
      ["Fit to view", "Shift+1"],
    ]);
  });

  it("leads with the web app's File keys and lists its shortcuts key where it binds them", () => {
    const groups = (platform: "mac" | "other") =>
      mapShortcuts(chrome(platform), { fileKeys: true, shortcutsKey: "?" });
    expect(groups("mac").map((group) => group.title)).toEqual([
      "File",
      "View",
      "Edit",
      "Tools",
      "Map",
    ]);
    expect(groups("mac")[0]!.rows).toEqual([
      { action: "Open…", keys: ["⌘O"] },
      { action: "Export as .wmap", keys: ["⌘S"] },
      { action: "Paste OWM text or a share link", keys: ["⌘V"] },
    ]);
    expect(groups("other")[0]!.rows.map((row) => row.keys)).toEqual([
      ["Ctrl+O"],
      ["Ctrl+S"],
      ["Ctrl+V"],
    ]);
    expect(groups("mac")[1]!.rows.at(-1)).toEqual({ action: "Keyboard shortcuts", keys: ["?"] });
    const localized = {
      ...chrome("other"),
      messages: { ...chrome("other").messages, openFile: "Öffnen …" },
    };
    expect(mapShortcuts(localized, { fileKeys: true })[0]!.rows[0]!.action).toBe("Öffnen …");
  });

  it("lists the key that breaks the line in a name, next to the key that saves a note", () => {
    const edit = (platform: "mac" | "other") =>
      mapShortcuts(chrome(platform))[1]!.rows.map((row) => [row.action, ...row.keys]);
    expect(edit("mac")).toEqual(
      expect.arrayContaining([
        ["Break the line in a name", "⇧↵"],
        ["Save a note while editing", "⌘↵"],
      ]),
    );
    expect(edit("other")).toEqual(
      expect.arrayContaining([
        ["Break the line in a name", "Shift+Enter"],
        ["Save a note while editing", "Ctrl+Enter"],
      ]),
    );
  });

  it("names the break key as the chrome's key table does in another language", () => {
    const german = {
      ...chrome("other"),
      messages: {
        ...chrome("other").messages,
        keyNames: { ctrl: "Strg", shift: "Umschalt", plus: "Plus", minus: "Minus" },
      },
    };
    expect(
      mapShortcuts(german)[1]!.rows.find((row) => row.action.startsWith("Break"))?.keys,
    ).toEqual(["Umschalt+Enter"]);
  });

  it("lists the single-key tools the canvas binds", () => {
    const tools = mapShortcuts(chrome("other"))[2]!.rows;
    const single = Object.fromEntries(
      tools
        .filter((row) => row.keys.length === 1 && row.keys[0]!.length === 1)
        .map((row) => [row.keys[0], row.action]),
    );
    expect(single).toEqual({
      C: "Component",
      U: "User (anchor)",
      N: "Note",
      P: "Pipeline",
      A: "Connect from the selected node",
      L: "Lasso",
      E: "Explore mode",
      "↓": "Explore: show dependencies",
      "↑": "Explore: show dependents",
      H: "Explore: hide",
      B: "Explore: step back",
      R: "Explore: start over",
      F: "Explore: faded rest",
    });
  });

  it("lists explore mode's keys in the Tools group, the whole chain on Shift and an arrow", () => {
    const explore = (platform: "mac" | "other") =>
      mapShortcuts(chrome(platform))
        .find((group) => group.title === "Tools")!
        .rows.filter((row) => row.action.startsWith("Explore"))
        .map((row) => [row.action, ...row.keys]);
    expect(explore("mac")).toEqual([
      ["Explore mode", "E"],
      ["Explore: show dependencies", "↓"],
      ["Explore: show dependents", "↑"],
      ["Explore: show all dependencies", "⇧ ↓"],
      ["Explore: show all dependents", "⇧ ↑"],
      ["Explore: hide", "H"],
      ["Explore: step back", "B"],
      ["Explore: start over", "R"],
      ["Explore: faded rest", "F"],
    ]);
    expect(explore("other").slice(3, 5)).toEqual([
      ["Explore: show all dependencies", "Shift+↓"],
      ["Explore: show all dependents", "Shift+↑"],
    ]);
  });
});
