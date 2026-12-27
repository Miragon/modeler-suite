import { describe, expect, it } from "vitest";
import { chromeShortcutRows, defaultMessages } from "@miragon/modeler-shell/core";
import { BOARD_EXPORT_LABEL, BoardShortcuts } from "../src/shortcuts.js";

const rowsFor = (platform: "mac" | "other"): Record<string, readonly string[]> => {
  const groups = new BoardShortcuts({ platform, messages: defaultMessages }).groups();
  expect(groups.map((group) => group.title)).toEqual(["Edit"]);
  return Object.fromEntries((groups[0]?.rows ?? []).map((row) => [row.action, row.keys]));
};

describe("the rows of the board's shortcuts dialog", () => {
  it("name the board's keys as a keyboard without a Command key has them", () => {
    expect(rowsFor("other")).toEqual({
      Undo: ["Ctrl+Z"],
      Redo: ["Ctrl+Y"],
      "Delete the selection": ["Del", "Backspace"],
      "Move the selection": ["←", "→", "↑", "↓"],
      "Add to the selection": ["Ctrl+click"],
      "Select with a box": ["Shift+drag"],
      "Edit a note or a model": ["Double-click"],
      "Finish a note": ["Esc", "Ctrl+Enter"],
    });
  });

  it("name them as a Mac has them", () => {
    expect(rowsFor("mac")).toMatchObject({
      Undo: ["⌘Z"],
      Redo: ["⌘⇧Z"],
      "Delete the selection": ["⌫", "⌦"],
      "Add to the selection": ["⌘ click"],
      "Select with a box": ["⇧ drag"],
      "Finish a note": ["Esc", "⌘Enter"],
    });
  });

  it("take the names of the keys from the shell's messages", () => {
    const messages = {
      ...defaultMessages,
      shortcutsEdit: "Bearbeiten",
      keyNames: { ...defaultMessages.keyNames, ctrl: "Strg", shift: "Umschalt" },
    };
    const [group] = new BoardShortcuts({ platform: "other", messages }).groups();
    expect(group?.title).toBe("Bearbeiten");
    expect(group?.rows.find((row) => row.action === "Undo")?.keys).toEqual(["Strg+Z"]);
    expect(group?.rows.find((row) => row.action === "Select with a box")?.keys).toEqual([
      "Umschalt+drag",
    ]);
  });

  it("have no File group where the host owns the file: an IDE binds those keys itself", () => {
    for (const options of [undefined, {}, { fileKeys: false }, { fileKeys: undefined }]) {
      const groups = new BoardShortcuts({ platform: "other", messages: defaultMessages }).groups(
        options,
      );
      expect(groups.map((group) => group.title)).toEqual(["Edit"]);
    }
  });

  it("list a web app's two file keys first, the download under its menu label", () => {
    const chrome = { platform: "other" as const, messages: defaultMessages };
    const groups = new BoardShortcuts(chrome).groups({ fileKeys: true });

    expect(groups.map((group) => group.title)).toEqual(["File", "Edit"]);
    expect(groups[0]?.rows).toEqual([
      { action: "Open…", keys: ["Ctrl+O"] },
      { action: "Export as .board", keys: ["Ctrl+S"] },
    ]);
    expect(BOARD_EXPORT_LABEL).toBe("Export as .board");
    // the board's own rows are the ones a host without file keys gets
    expect(groups[1]).toEqual(new BoardShortcuts(chrome).groups()[0]);
  });

  it("name the file keys as a Mac has them", () => {
    const [file] = new BoardShortcuts({ platform: "mac", messages: defaultMessages }).groups({
      fileKeys: true,
    });

    expect(file?.rows.map((row) => row.keys)).toEqual([["⌘O"], ["⌘S"]]);
  });

  it("name a pasted and a dropped picture only for a board that keeps pictures", () => {
    const chrome = { platform: "other" as const, messages: defaultMessages };
    const picture = (options?: Parameters<BoardShortcuts["groups"]>[0]) =>
      new BoardShortcuts(chrome)
        .groups(options)
        .flatMap((group) => group.rows)
        .filter((row) => row.action === "Add a picture");

    expect(picture()).toEqual([]);
    expect(picture({ pictures: undefined })).toEqual([]);
    // a browser hands the page every dropped file
    expect(picture({ pictures: "drop" })).toEqual([
      { action: "Add a picture", keys: ["Ctrl+V", "Drop"] },
    ]);
    // the row is the last of the board's own, behind the file keys of a web app
    const groups = new BoardShortcuts(chrome).groups({ fileKeys: true, pictures: "drop" });
    expect(groups.map((group) => group.title)).toEqual(["File", "Edit"]);
    expect(groups[1]?.rows.at(-1)?.action).toBe("Add a picture");
  });

  it("name the drop with Shift where the host takes any other one for itself, as VS Code does", () => {
    const rows = (platform: "mac" | "other") =>
      new BoardShortcuts({ platform, messages: defaultMessages })
        .groups({ pictures: "shift-drop" })[0]
        ?.rows.find((row) => row.action === "Add a picture");

    expect(rows("other")?.keys).toEqual(["Ctrl+V", "Shift+drop"]);
    expect(rows("mac")?.keys).toEqual(["⌘V", "⇧ drop"]);
  });

  it("leave the zoom and fit keys to the shell, which adds them itself", () => {
    const chrome = chromeShortcutRows({ platform: "other", lang: "en", messages: defaultMessages });
    const own = Object.keys(rowsFor("other"));
    expect(chrome.map((row) => row.action).filter((action) => own.includes(action))).toEqual([]);
  });
});
