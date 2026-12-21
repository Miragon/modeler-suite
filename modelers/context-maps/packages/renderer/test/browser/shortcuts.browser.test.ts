import { afterEach, expect, test } from "vitest";
import { contextMapShortcuts } from "@miragon/context-maps-renderer";
import * as renderer from "@miragon/context-maps-renderer";

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const SHORTCUT_MESSAGES = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomToActual: (percent: string) => `Zoom to ${percent}`,
  fit: "Fit to view",
  keyNames: { ctrl: "Ctrl", shift: "Shift", plus: "Plus", minus: "Minus" },
};

test("the shortcuts dialog's groups name the zoom keys as the chrome's tooltips do", () => {
  const groups = contextMapShortcuts({
    platform: "other",
    lang: "en",
    messages: SHORTCUT_MESSAGES,
  });
  expect(groups.map((group) => group.title)).toEqual(["View", "Edit", "Tools"]);
  expect(groups[0]!.rows).toContainEqual({ action: "Zoom in", keys: ["Ctrl+Plus"] });
  expect(groups[0]!.rows).toContainEqual({ action: "Zoom to 100%", keys: ["Ctrl+0"] });
});

test("the web app's file keys lead the shortcuts dialog's groups", () => {
  const groups = contextMapShortcuts(
    { platform: "mac", lang: "en", messages: SHORTCUT_MESSAGES },
    { fileKeys: true },
  );
  expect(groups.map((group) => group.title)).toEqual(["File", "View", "Edit", "Tools"]);
  expect(groups[0]!.rows).toEqual([
    { action: "Open…", keys: ["⌘O"] },
    { action: "Export as JSON", keys: ["⌘S"] },
  ]);
});

/** Every selector of the page's style sheets, the ones inside `@layer`, `@media` and `@scope` too. */
function selectorsOf(rules: CSSRuleList): string[] {
  return [...rules].flatMap((rule) => [
    ...(rule instanceof CSSStyleRule ? [rule.selectorText] : []),
    ...("cssRules" in rule ? selectorsOf((rule as CSSGroupingRule).cssRules) : []),
  ]);
}

test("the renderer leaves the keyboard shortcuts dialog to the shell: no dialog of its own, no rules for one", () => {
  expect(Object.keys(renderer)).not.toContain("createShortcutsDialog");
  expect(Object.keys(renderer)).toContain("contextMapShortcuts");
  const selectors = [...document.styleSheets].flatMap((sheet) => selectorsOf(sheet.cssRules));
  expect(selectors).toContain(".cm-title-dialog");
  expect(selectors.filter((selector) => selector.includes("cm-shortcuts"))).toEqual([]);
});
