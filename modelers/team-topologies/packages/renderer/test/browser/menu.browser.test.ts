import { afterEach, describe, expect, test, vi } from "vitest";
import {
  SHORTCUTS_DIALOG_KEY,
  diagramMenu,
  type DiagramMenuActions,
  type DiagramMenuEntry,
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

function actions(overrides: Partial<DiagramMenuActions> = {}) {
  const selected: string[] = [];
  const exportOf = (name: string) => ({ onSelect: () => selected.push(name) });
  return {
    selected,
    actions: {
      exports: { png: exportOf("png"), svg: exportOf("svg") },
      showKeyboardShortcuts: () => selected.push("shortcuts"),
      ...overrides,
    } satisfies DiagramMenuActions,
    exportOf,
  };
}

function ids(entries: readonly DiagramMenuEntry[]): string[] {
  return entries.map((entry) => entry.id);
}

describe("diagramMenu", () => {
  test("has Model, Export with PNG before SVG, and Help, in the shapes the shell's menu takes", () => {
    const { actions: menuActions, selected } = actions();
    const menu = diagramMenu(menuActions);

    expect(menu.model).toEqual([]);
    expect(ids(menu.export)).toEqual(["export-png", "export-svg"]);
    expect(menu.export.map((entry) => [entry.kind, entry.label, entry.icon])).toEqual([
      ["action", "Export as PNG", "file-image"],
      ["action", "Export as SVG", "file-code-corner"],
    ]);
    expect(menu.help).toEqual([
      expect.objectContaining({
        kind: "dialog",
        id: "keyboard-shortcuts",
        label: "Keyboard shortcuts…",
        icon: "keyboard",
      }),
    ]);
    expect(menu.help[0]).not.toHaveProperty("shortcut");

    for (const entry of [...menu.export, ...menu.help]) entry.onSelect();
    expect(selected).toEqual(["png", "svg", "shortcuts"]);
  });

  test("adds the JSON export with its key chip only where the host offers it", () => {
    const { actions: menuActions, exportOf, selected } = actions();
    const menu = diagramMenu({
      ...menuActions,
      exports: { ...menuActions.exports, json: { ...exportOf("json"), shortcut: "⌘S" } },
    });

    expect(ids(menu.export)).toEqual(["export-png", "export-svg", "export-json"]);
    expect(menu.export[2]).toEqual(
      expect.objectContaining({ kind: "action", label: "Export as JSON", shortcut: "⌘S" }),
    );
    expect(menu.export[2]).not.toHaveProperty("icon");
    expect(menu.export[0]).not.toHaveProperty("shortcut");
    menu.export[2]!.onSelect();
    expect(selected).toEqual(["json"]);
  });

  test('puts "Diagram title…" into the Model group where the host renames the diagram', () => {
    const editTitle = vi.fn();
    const { actions: menuActions } = actions({ editTitle });
    const [entry, ...rest] = diagramMenu(menuActions).model;

    expect(rest).toEqual([]);
    expect(entry).toEqual(
      expect.objectContaining({ kind: "dialog", id: "diagram-title", label: "Diagram title…" }),
    );
    // It changes the document, so a read-only canvas disables it.
    expect(entry).not.toHaveProperty("keepEnabledWhenReadOnly");
    entry!.onSelect();
    expect(editTitle).toHaveBeenCalledOnce();
  });

  test("shows the host's key for the shortcuts dialog as the entry's chip", () => {
    const { actions: menuActions } = actions({ shortcutsKey: SHORTCUTS_DIALOG_KEY });
    expect(diagramMenu(menuActions).help[0]).toEqual(
      expect.objectContaining({ label: "Keyboard shortcuts…", shortcut: "?" }),
    );
  });
});
