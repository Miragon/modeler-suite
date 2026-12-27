import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  commandKeyLabel,
  defaultMessages,
  PRERENDERED_ATTRIBUTE,
  webStartMarkup,
} from "../../core/index.js";
import type { EmptyStateOptions, FileMenuAction } from "../types.js";
import { WebEmptyState } from "./empty-state.js";
import { cleanup, installFakes } from "../../../test/support/dom.js";
import { mountShell } from "../mount.js";

const KOMET = "/miragon-komet-blau.svg";

function emptyState(
  options: Partial<EmptyStateOptions> = {},
  { dropHint, open }: { dropHint: string | undefined; open?: FileMenuAction | undefined } = {
    dropHint: "Or drop a file here",
  },
) {
  const calls: string[] = [];
  const card = new WebEmptyState({
    ownerDocument: document,
    messages: defaultMessages,
    options: {
      title: "Event Storming Modeler",
      text: "Start a new diagram, or explore the example.",
      komet: KOMET,
      onNewDiagram: () => calls.push("new-diagram"),
      onShowExample: () => calls.push("show-example"),
      ...options,
    },
    dropHint,
    open,
    titleId: "cd-shell-empty-state-title-1",
    onLeave: () => calls.push("leave"),
  });
  document.body.append(card.element);
  return { card, calls };
}

function buttons(element: HTMLElement): HTMLButtonElement[] {
  return [...element.querySelectorAll("button")];
}

describe("empty state (guide §8)", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("is a section named by its h1 and hidden until shown", () => {
    const { card } = emptyState();
    const section = card.element;
    expect(section.tagName).toBe("SECTION");
    expect(section.className).toBe("cd-shell-empty-state");
    expect(section.getAttribute("data-chrome")).toBe("empty-state");
    expect(section.getAttribute("aria-labelledby")).toBe("cd-shell-empty-state-title-1");
    expect(section.querySelector("h1")?.id).toBe("cd-shell-empty-state-title-1");
    expect(section.hidden).toBe(true);
    expect(card.isShown()).toBe(false);
  });

  it("holds the Komet, title, help, the two buttons and the drop hint, in this order", () => {
    const { card } = emptyState();
    const [mark, title, text, actions, hint] = [...card.element.children];
    expect(mark?.tagName).toBe("IMG");
    expect(mark?.className).toBe("cd-shell-empty-state-mark");
    expect(mark?.getAttribute("src")).toBe(KOMET);
    expect(mark?.getAttribute("width")).toBe("64");
    expect(mark?.getAttribute("height")).toBe("64");
    expect(mark?.getAttribute("alt")).toBe("");
    expect(mark?.getAttribute("draggable")).toBe("false");
    expect(title?.tagName).toBe("H1");
    expect(title?.className).toBe("cd-shell-empty-state-title");
    expect(title?.textContent).toBe("Event Storming Modeler");
    expect(text?.className).toBe("cd-shell-empty-state-text");
    expect(text?.textContent).toBe("Start a new diagram, or explore the example.");
    expect(actions?.className).toBe("cd-shell-empty-state-actions");
    expect(hint?.className).toBe("cd-shell-empty-state-hint");
    expect(hint?.textContent).toBe("Or drop a file here");
    expect(card.element.children).toHaveLength(5);
  });

  it("puts the blue New diagram before the ghost Show example", () => {
    const { card } = emptyState();
    expect(
      buttons(card.element).map((button) => ({
        type: button.getAttribute("type"),
        className: button.className,
        variant: button.getAttribute("data-variant"),
        label: button.textContent,
      })),
    ).toEqual([
      { type: "button", className: "cd-shell-button", variant: "primary", label: "New diagram" },
      { type: "button", className: "cd-shell-button", variant: "ghost", label: "Show example" },
    ]);
  });

  it("leaves the start screen before it runs a button's handler", () => {
    const { card, calls } = emptyState();
    const [newDiagram, showExample] = buttons(card.element);
    newDiagram?.click();
    showExample?.click();
    expect(calls).toEqual(["leave", "new-diagram", "leave", "show-example"]);
  });

  it("has no Show example without onShowExample", () => {
    const { card } = emptyState({ onShowExample: undefined });
    expect(buttons(card.element).map((button) => button.textContent)).toEqual(["New diagram"]);
  });

  it("shows the drop hint only with a drop zone", () => {
    const withoutDropZone = emptyState({}, { dropHint: undefined });
    expect(withoutDropZone.card.element.querySelector(".cd-shell-empty-state-hint")).toBeNull();
    expect(
      emptyState({}, { dropHint: "Or drop a .storm file" }).card.element.querySelector(
        ".cd-shell-empty-state-hint",
      )?.textContent,
    ).toBe("Or drop a .storm file");
  });

  it("ends the hint in a text link to the File group's Open…, which keeps the card", () => {
    const opened: string[] = [];
    const { card, calls } = emptyState(
      {},
      {
        dropHint: "Or drop a .storm file here",
        open: { onSelect: () => opened.push("open"), shortcut: "⌘O" },
      },
    );
    const hint = card.element.querySelector(".cd-shell-empty-state-hint");
    const link = hint?.querySelector<HTMLButtonElement>("button.cd-shell-empty-state-open");
    expect(hint?.textContent).toBe("Or drop a .storm file here · Open a file… ⌘O");
    expect(link?.type).toBe("button");
    expect(link?.textContent).toBe("Open a file…");
    expect(link?.getAttribute("aria-keyshortcuts")).toBe("Meta+O");
    expect(link?.hasAttribute("data-variant")).toBe(false);
    expect(hint?.querySelector("kbd")?.getAttribute("aria-hidden")).toBe("true");
    expect(link?.parentElement?.className).toBe("cd-shell-empty-state-open-item");
    expect(link?.parentElement?.lastElementChild?.tagName).toBe("KBD");
    link?.click();
    expect(opened).toEqual(["open"]);
    expect(calls).toEqual([]);
    // Still exactly two buttons as actions: the link is part of the hint.
    expect(
      [...card.element.querySelectorAll(".cd-shell-empty-state-actions button")].map(
        (button) => button.textContent,
      ),
    ).toEqual(["New diagram", "Show example"]);
  });

  it("offers Open… without a drop zone, and no chip without a shortcut", () => {
    const { card } = emptyState({}, { dropHint: undefined, open: { onSelect() {}, dialog: true } });
    const hint = card.element.querySelector(".cd-shell-empty-state-hint");
    expect(hint?.textContent).toBe("Open a file…");
    const link = hint?.querySelector("button");
    expect(link?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(link?.hasAttribute("aria-keyshortcuts")).toBe(false);
    expect(hint?.querySelector("kbd")).toBeNull();
  });

  it("shows, hides and removes itself", () => {
    const { card } = emptyState();
    card.setShown(true);
    expect(card.isShown()).toBe(true);
    expect(card.element.hidden).toBe(false);
    card.setShown(false);
    expect(card.isShown()).toBe(false);
    card.destroy();
    expect(card.element.isConnected).toBe(false);
  });
});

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
  beforeEach(installFakes);
  afterEach(cleanup);

  it("is the card createEmptyState builds, element for element and text for text", () => {
    const real = new WebEmptyState({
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
    const real = new WebEmptyState({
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
