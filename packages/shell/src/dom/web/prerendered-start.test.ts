import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  PRERENDERED_ATTRIBUTE,
  commandKeyLabel,
  defaultMessages,
  webStartMarkup,
} from "../../core/index.js";
import { cleanup, installFakes } from "../../../test/support/dom.js";
import { mountShell } from "../mount.js";
import { createEmptyState } from "./empty-state.js";

beforeEach(installFakes);
afterEach(cleanup);

const START = {
  title: "Wardley Maps Modeler",
  text: "See where your strategy should move.",
  komet: "/miragon-komet-blau.svg",
  dropHint: "Or drop a .wmap, .owm, or .json file here",
};

/** What a layout reads of a card: its markup without the ids and the attributes only one has. */
function layoutMarkup(card: Element): string {
  const copy = card.cloneNode(true) as Element;
  for (const element of [copy, ...copy.querySelectorAll("*")]) {
    for (const name of [
      "id",
      "aria-labelledby",
      "hidden",
      "data-mac",
      "data-mac-keyshortcuts",
      "aria-keyshortcuts",
    ]) {
      element.removeAttribute(name);
    }
  }
  return copy.outerHTML.replace(/>\s+</g, "><");
}

describe("the static start screen of webStartMarkup", () => {
  it("is the card createEmptyState builds, element for element and text for text", () => {
    const real = createEmptyState({
      ownerDocument: document,
      messages: defaultMessages,
      options: { ...START, onNewDiagram() {}, onShowExample() {} },
      dropHint: START.dropHint,
      open: {
        onSelect() {},
        shortcut: commandKeyLabel("O", "other", defaultMessages.keyNames),
      },
      titleId: "cd-shell-empty-state-title-1",
      onLeave() {},
    });
    const page = document.createElement("div");
    page.innerHTML = webStartMarkup({
      ...START,
      showExample: true,
      dropZone: true,
      openFile: { shortcut: true },
    });
    const prerendered = page.querySelector('[data-chrome="empty-state"]');

    expect(prerendered).not.toBeNull();
    expect(layoutMarkup(prerendered!)).toBe(layoutMarkup(real.element));
  });

  it.each([
    ["Open… without a shortcut", { shortcut: false }, true, true],
    ["neither Open… nor the example", undefined, false, true],
    ["no drop zone, as the board's", { shortcut: true }, true, false],
  ] as const)("matches the card with %s", (_variant, openFile, showExample, dropZone) => {
    const real = createEmptyState({
      ownerDocument: document,
      messages: defaultMessages,
      options: { ...START, onNewDiagram() {}, ...(showExample ? { onShowExample() {} } : {}) },
      dropHint: dropZone ? START.dropHint : undefined,
      open: openFile
        ? {
            onSelect() {},
            ...(openFile.shortcut
              ? { shortcut: commandKeyLabel("O", "other", defaultMessages.keyNames) }
              : {}),
          }
        : undefined,
      titleId: "cd-shell-empty-state-title-1",
      onLeave() {},
    });
    const page = document.createElement("div");
    page.innerHTML = webStartMarkup({ ...START, showExample, dropZone, openFile });

    expect(layoutMarkup(page.querySelector('[data-chrome="empty-state"]')!)).toBe(
      layoutMarkup(real.element),
    );
  });

  it("gives way to the shell's own card when the web host mounts", () => {
    const root = document.createElement("div");
    root.id = "app";
    root.innerHTML = webStartMarkup({
      ...START,
      showExample: true,
      dropZone: true,
      openFile: { shortcut: true },
    });
    document.body.append(root);

    const shell = mountShell(root, {
      host: "web",
      platform: "other",
      lang: "en",
      emptyState: { ...START, onNewDiagram() {}, onShowExample() {} },
    });
    shell.setEmptyState(true);

    expect(root.querySelector(`[${PRERENDERED_ATTRIBUTE}]`)).toBeNull();
    expect(root.querySelectorAll('[data-chrome="empty-state"]')).toHaveLength(1);
    expect(root.querySelector("script")).toBeNull();
    // It continues the static card in place, and rises in as usual once it came back.
    const card = root.querySelector('[data-chrome="empty-state"]')!;
    expect(card.hasAttribute("data-continues-prerendered")).toBe(true);
    shell.setEmptyState(false);
    shell.setEmptyState(true);
    expect(card.hasAttribute("data-continues-prerendered")).toBe(false);
    shell.destroy();
  });
});
