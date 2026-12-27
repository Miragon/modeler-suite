import { afterEach, expect, test } from "vitest";
import { contextMapMenu } from "@miragon/context-maps-renderer";

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

test("the menu offers the four exports with PNG first and the shortcuts dialog under Help", () => {
  const selected: string[] = [];
  const exportOf = (name: string) => ({ onSelect: () => selected.push(name) });
  const menu = contextMapMenu({
    exports: {
      png: exportOf("png"),
      svg: exportOf("svg"),
      json: exportOf("json"),
      cml: exportOf("cml"),
    },
    showKeyboardShortcuts: () => selected.push("shortcuts"),
  });
  expect(menu.model).toEqual([]);
  expect(menu.export.map((entry) => entry.label)).toEqual([
    "Export as PNG",
    "Export as SVG",
    "Export as JSON",
    "Export as CML",
  ]);
  expect(menu.export.map((entry) => entry.icon)).toEqual([
    "file-image",
    "file-code-corner",
    undefined,
    undefined,
  ]);
  expect(menu.help).toMatchObject([{ kind: "dialog", label: "Keyboard shortcuts…" }]);
  for (const entry of [...menu.export, ...menu.help]) entry.onSelect();
  expect(selected).toEqual(["png", "svg", "json", "cml", "shortcuts"]);
});

test("a title entry joins the Model group when the host can rename the map", () => {
  const opened: string[] = [];
  const noExport = { onSelect: () => undefined };
  const menu = contextMapMenu({
    exports: { png: noExport, svg: noExport, json: { ...noExport, shortcut: "⌘S" }, cml: noExport },
    showKeyboardShortcuts: () => undefined,
    editTitle: () => opened.push("title"),
  });
  expect(menu.model).toMatchObject([{ kind: "dialog", id: "map-title", label: "Map title…" }]);
  expect(menu.export[2]).toMatchObject({ label: "Export as JSON", shortcut: "⌘S" });
  menu.model[0]!.onSelect();
  expect(opened).toEqual(["title"]);
});
