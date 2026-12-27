import { afterEach, describe, expect, test } from "vitest";
import {
  diagramShortcuts,
  type ShortcutsChrome,
  type TitleDialogChrome,
} from "@miragon/team-topologies-renderer";

/*
 * What a host's chrome shows around the canvas, from the renderer alone (designIQ mounts no modeler
 * shell): the menu entries, the shortcut groups and the title dialog, styled by the renderer's
 * stylesheet.
 */

const cleanups: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** The chrome a host hands the dialogs: a root with a menu trigger, the shell's messages. */
function chrome(platform: "mac" | "other" = "other"): ShortcutsChrome &
  TitleDialogChrome & {
    messages: ShortcutsChrome["messages"] & TitleDialogChrome["messages"];
    menu: { trigger: HTMLButtonElement };
  } {
  const root = document.createElement("div");
  const trigger = document.createElement("button");
  trigger.textContent = "Menu";
  root.append(trigger);
  document.body.append(root);
  cleanups.push(() => root.remove());
  return {
    root,
    platform,
    lang: "en",
    menu: { trigger },
    messages: {
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomToActual: (percent) => `Zoom to ${percent}`,
      fit: "Fit to view",
      close: "Close",
      keyNames: { ctrl: "Ctrl", shift: "Shift", plus: "Plus", minus: "Minus" },
    },
  };
}

describe("diagramShortcuts", () => {
  test("names the View keys like the chrome's tooltips, per platform", () => {
    const [mac] = diagramShortcuts(chrome("mac"));
    const [other] = diagramShortcuts(chrome("other"));

    expect(mac).toEqual({
      title: "View",
      rows: [
        { action: "Zoom in", keys: ["⌘+"] },
        { action: "Zoom out", keys: ["⌘−"] },
        { action: "Zoom to 100%", keys: ["⌘0"] },
        { action: "Fit to view", keys: ["⇧1"] },
      ],
    });
    expect(other?.rows.map((row) => row.keys[0])).toEqual([
      "Ctrl+Plus",
      "Ctrl+Minus",
      "Ctrl+0",
      "Shift+1",
    ]);
  });

  test("names the lasso Lasso, the guide's shared term, in the Tools rows", () => {
    const tools = (platform: "mac" | "other") =>
      diagramShortcuts(chrome(platform)).find((group) => group.title === "Tools");
    expect(tools("mac")?.rows[0]).toEqual({ action: "Lasso by dragging", keys: ["⇧ Drag"] });
    expect(tools("other")?.rows[0]).toEqual({ action: "Lasso by dragging", keys: ["Shift+Drag"] });
  });

  test("leads with the web app's File keys and lists its dialog key under View when asked", () => {
    const host = chrome("other");
    expect(diagramShortcuts(host).map((group) => group.title)).toEqual(["View", "Edit", "Tools"]);

    const [file, view] = diagramShortcuts(host, { fileKeys: true });
    expect(file).toEqual({
      title: "File",
      rows: [
        { action: "Open…", keys: ["Ctrl+O"] },
        { action: "Export as JSON", keys: ["Ctrl+S"] },
      ],
    });
    expect(view?.rows.at(-1)).toEqual({ action: "Keyboard shortcuts", keys: ["?"] });
    expect(
      diagramShortcuts(host).some((group) => group.rows.some((row) => row.keys.includes("?"))),
    ).toBe(false);
  });
});
