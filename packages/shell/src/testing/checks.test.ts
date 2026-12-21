import { beforeEach, describe, expect, it } from "vitest";

import { cleanup, installFakes, mount, setBox } from "../../test/support/dom.js";
import { useSerializingPage } from "../../test/support/probe-page.js";
import type { MenuGroups } from "../dom/types.js";
import {
  type LockedShapeFacts,
  ZoomShortcuts,
  TabSequence,
  FocusHandBack,
  LegendStart,
  KeptDocument,
  PaletteShortcuts,
  MenuKeyPresses,
  MenuState,
  MenuEntries,
  Leftovers,
  AbsentIslands,
  Surround,
  PaletteEntries,
  ReadOnlyState,
  LockedShape,
  OverlayLayers,
} from "./checks.js";
import { type MenuEntryFacts, type MenuFacts, type MenuItemFacts, ShellProbes } from "./facts.js";
import { type PaletteEntryState } from "./palette-facts.js";
import { type ShapeFacts } from "./diagram-facts.js";
import type { ElementFacts, LeftoverFacts, RecordedKey } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

function element(tag: string, attributes: Record<string, string> = {}, text = ""): ElementFacts {
  return { tag, description: tag, attributes, text, visible: true, disabled: false };
}

describe("ZoomShortcuts.expected", () => {
  it("names the WAI-ARIA keys of the user's platform", () => {
    expect(new ZoomShortcuts("mac").expected()).toEqual({
      in: "Meta+= Meta+Plus",
      out: "Meta+-",
      actual: "Meta+0",
      fit: "Shift+1",
    });
    expect(new ZoomShortcuts("other").expected()).toEqual({
      in: "Control+= Control+Plus",
      out: "Control+-",
      actual: "Control+0",
      fit: "Shift+1",
    });
  });
});

describe("the tab sequence, palette shortcuts and menu keys", () => {
  it("accepts trigger → palette → canvas, with the web app's primary action first", () => {
    const palette = { description: "div.entry", kind: "palette" } as const;
    const canvas = { description: "svg", kind: "canvas" } as const;
    expect(
      new TabSequence([palette, canvas, { description: "button", kind: "other" }]).problems(),
    ).toEqual([]);
    expect(
      new TabSequence([{ description: "button", kind: "primary" }, palette, canvas]).problems(),
    ).toEqual([]);
  });

  it("names an extra tab stop between palette and canvas, and a palette Tab skips", () => {
    const extra = { description: 'div.djs-container[tabindex="0"]', kind: "other" } as const;
    expect(
      new TabSequence([
        { description: "div.entry", kind: "palette" },
        extra,
        { description: "svg", kind: "canvas" },
      ]).problems(),
    ).toEqual([
      'tab order: Tab from the palette lands on div.djs-container[tabindex="0"], expected the canvas <svg> (an unexpected tab stop, guide §5.14)',
    ]);
    expect(new TabSequence([extra]).problems()).toEqual([
      `tab order: Tab from the menu trigger lands on div.djs-container[tabindex="0"], expected the palette's roving entry (guide §5.14)`,
    ]);
  });

  it("wants aria-keyshortcuts on a palette entry whose tooltip shows a shortcut", () => {
    expect(
      new PaletteShortcuts([
        { action: "lasso-tool", chip: "L", keyShortcuts: "L" },
        { action: "hand-tool", chip: "H", keyShortcuts: null },
        { action: "create.box", chip: "", keyShortcuts: null },
      ]).problems(),
    ).toEqual([
      'palette: entry "hand-tool" shows the shortcut "H" in its tooltip but has no aria-keyshortcuts (guide §5.6)',
    ]);
  });

  it("wants a palette entry's aria-keyshortcuts to name keys, not characters", () => {
    expect(
      new PaletteShortcuts([
        { action: "lasso-tool", chip: "L", keyShortcuts: "Shift+?" },
        { action: "hand-tool", chip: "H", keyShortcuts: "Equal" },
        { action: "create.note", chip: "/", keyShortcuts: "/" },
        { action: "create.box", chip: "B", keyShortcuts: "B" },
        { action: "help", chip: "?", keyShortcuts: null },
        { action: "create.mention", chip: "@", keyShortcuts: "Shift+2" },
        { action: "create.list", chip: "[", keyShortcuts: null },
      ]).problems(),
    ).toEqual([
      'palette: entry "lasso-tool" has aria-keyshortcuts="Shift+?", which names the character "?", not a key (guide §5.6)',
      'palette: entry "hand-tool" has aria-keyshortcuts="Equal", a KeyboardEvent code; name the key as WAI-ARIA does (guide §5.6)',
      'palette: entry "create.note" has aria-keyshortcuts="/" for the chip "/", expected "/ Shift+7": the keys of the US, then the German layout (guide §5.6)',
      'palette: entry "help" has no aria-keyshortcuts for the chip "?", expected "Shift+/ Shift+ß": the keys of the US, then the German layout (guide §5.6)',
      'palette: entry "create.mention" shows the shortcut "@" on a character that needs AltGr or ⌥, sits on a dead key or is missing on the US or the German layout; guide §5.6 rules such a shortcut out',
      'palette: entry "create.list" shows the shortcut "[" on a character that needs AltGr or ⌥, sits on a dead key or is missing on the US or the German layout; guide §5.6 rules such a shortcut out',
    ]);
  });

  it("reports menu keys that reached a document listener", () => {
    const recorded = (key: string): RecordedKey => ({
      key,
      code: key,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: true,
    });
    expect(new MenuKeyPresses(["ArrowUp", "ArrowDown"]).reachedDocumentProblems([])).toEqual([]);
    expect(
      new MenuKeyPresses(["ArrowUp", "ArrowDown"]).reachedDocumentProblems([recorded("ArrowDown")]),
    ).toEqual([
      "menu: ArrowDown in the open menu reached a keydown listener on document; a modeler's document keyboard acts on it (stop it at the menu, guide §5.4)",
    ]);
  });

  it("puts Tab from the menu trigger on the primary action first", () => {
    const palette = { description: "div.entry", kind: "palette" } as const;
    const canvas = { description: "svg", kind: "canvas" } as const;
    expect(
      new TabSequence([{ description: "button", kind: "primary" }, palette, canvas]).problems(true),
    ).toEqual([]);
    expect(
      new TabSequence([palette, canvas, { description: "button", kind: "primary" }]).problems(true),
    ).toEqual([
      "tab order: Tab from the menu trigger lands on div.entry, expected the primary action (top left, top right, top centre, guide §5.14)",
    ]);
  });
});

const noChip = { shortcut: "", keyShortcuts: null, description: "" };

function openMenu(overrides: Partial<MenuFacts> = {}): MenuFacts {
  return {
    expanded: "true",
    controls: "cd-shell-menu-1",
    menu: element("div", { id: "cd-shell-menu-1", role: "menu", "aria-label": "Menu" }),
    items: [
      {
        role: "menuitemradio",
        name: "Big picture",
        checked: "true",
        disabled: null,
        haspopup: null,
        group: "Level",
        ...noChip,
      },
      {
        role: "menuitemcheckbox",
        name: "Snap to grid",
        checked: "false",
        disabled: null,
        haspopup: null,
        group: null,
        ...noChip,
      },
      {
        role: "menuitem",
        name: "Export as PNG",
        checked: null,
        disabled: null,
        haspopup: null,
        group: null,
        ...noChip,
      },
      {
        role: "menuitem",
        name: "Keyboard shortcuts…",
        checked: null,
        disabled: null,
        haspopup: "dialog",
        group: null,
        ...noChip,
      },
    ],
    active: 0,
    activeIsTrigger: false,
    ...overrides,
  };
}

describe("menu checks", () => {
  it("accepts an open menu focused on its first entry", () => {
    expect(new MenuState(openMenu()).openProblems("first")).toEqual([]);
    expect(new MenuState(openMenu({ active: 3 })).openProblems("last")).toEqual([]);
  });

  it("reports state, names, groups and focus", () => {
    const facts = openMenu({
      expanded: "false",
      active: -1,
      items: [
        {
          role: "menuitemradio",
          name: "Big picture",
          checked: null,
          disabled: null,
          haspopup: null,
          group: null,
          ...noChip,
        },
        {
          role: "menuitem",
          name: "Keyboard shortcuts...",
          checked: null,
          disabled: null,
          haspopup: "dialog",
          group: null,
          ...noChip,
        },
        {
          role: "menuitem",
          name: "",
          checked: null,
          disabled: null,
          haspopup: null,
          group: null,
          ...noChip,
        },
      ],
    });
    expect(new MenuState(facts).openProblems("first")).toEqual([
      'menu: aria-expanded is "false" while open, expected "true"',
      'menu: "Big picture" (menuitemradio) has aria-checked ""',
      'menu: radio "Big picture" is not in a labelled role="group"',
      'menu: "Keyboard shortcuts..." opens a dialog, so its label ends with "…" (U+2026)',
      "menu: item 3 has no accessible name",
      "menu: focus is on no entry, expected the first entry",
    ]);
  });

  it("requires that assistive technology hears a shortcut chip, by aria-keyshortcuts or the description", () => {
    const action = (overrides: Partial<MenuItemFacts>): MenuItemFacts => ({
      role: "menuitem",
      name: "Export as SVG",
      checked: null,
      disabled: null,
      haspopup: null,
      group: null,
      ...noChip,
      ...overrides,
    });
    const facts = openMenu({
      items: [
        action({ shortcut: "⌘E", keyShortcuts: "Meta+E" }),
        action({ name: "Go to diagram", shortcut: "G then D", description: "G then D" }),
        action({
          name: "Keyboard shortcuts…",
          haspopup: "dialog",
          shortcut: "?",
          keyShortcuts: "Shift+/ Shift+ß",
        }),
        action({ name: "Print", shortcut: "⌘P" }),
        action({
          name: "About",
          shortcut: "F1",
          keyShortcuts: "",
          description: "Version and licences",
        }),
      ],
    });
    expect(new MenuState(facts).openProblems("first")).toEqual([
      'menu: "Print" shows the shortcut "⌘P" but names it neither in aria-keyshortcuts nor in its description (guide §5.6)',
      'menu: "About" shows the shortcut "F1" but names it neither in aria-keyshortcuts nor in its description (guide §5.6)',
    ]);
  });

  it("requires aria-keyshortcuts to name the keys of a chip's character, for US and German", () => {
    const dialog = (keyShortcuts: string, shortcut = "?"): MenuItemFacts => ({
      role: "menuitem",
      name: "Keyboard shortcuts…",
      checked: null,
      disabled: null,
      haspopup: "dialog",
      group: null,
      shortcut,
      keyShortcuts,
      description: "",
    });
    const problems = (item: MenuItemFacts) =>
      new MenuState(openMenu({ items: [item] })).openProblems();
    expect(problems(dialog("Shift+/ Shift+ß"))).toEqual([]);
    expect(problems(dialog("?"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="?", which names the character "?", not a key; expected "Shift+/ Shift+ß" (guide §5.6)',
    ]);
    expect(problems(dialog("Shift+?"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="Shift+?", which names the character "?", not a key; expected "Shift+/ Shift+ß" (guide §5.6)',
    ]);
    expect(problems(dialog("Shift+/"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="Shift+/" for the chip "?", expected "Shift+/ Shift+ß": the keys of the US, then the German layout (guide §5.6)',
    ]);
    expect(problems(dialog("Shift+ß Shift+/"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="Shift+ß Shift+/" for the chip "?", expected "Shift+/ Shift+ß": the keys of the US, then the German layout (guide §5.6)',
    ]);
    expect(problems(dialog("Meta+= Meta+Plus", "⌘+"))).toEqual([]);
    expect(problems(dialog("Meta+Shift+= Meta+Plus", "⌘+"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="Meta+Shift+= Meta+Plus" for the chip "⌘+", expected "Meta+= Meta+Plus": the keys of the US, then the German layout (guide §5.6)',
    ]);
    expect(problems(dialog("Meta++", "⌘+"))).toEqual([
      'menu: "Keyboard shortcuts…" has aria-keyshortcuts="Meta++", which names the character "+", not a key; expected "Meta+= Meta+Plus" (guide §5.6)',
    ]);
    // The opt-out ariaKeyShortcuts: "" makes the chip the description, which §5.6 does not allow
    // for a character that needs ⇧.
    expect(problems({ ...dialog("", "?"), keyShortcuts: null, description: "?" })).toEqual([
      'menu: "Keyboard shortcuts…" has no aria-keyshortcuts for the chip "?", expected "Shift+/ Shift+ß": the keys of the US, then the German layout (guide §5.6)',
    ]);
    expect(
      problems({ ...dialog("", "G then D"), keyShortcuts: null, description: "G then D" }),
    ).toEqual([]);
    const ruledOut =
      'menu: "Keyboard shortcuts…" shows the shortcut "@" on a character that needs AltGr or ⌥, sits on a dead key or is missing on the US or the German layout; guide §5.6 rules such a shortcut out';
    expect(problems({ ...dialog("", "@"), keyShortcuts: null, description: "@" })).toEqual([
      ruledOut,
    ]);
    expect(problems(dialog("Shift+2", "@"))).toEqual([ruledOut]);
  });

  it("requires the closed menu to hand the focus back to the trigger", () => {
    const closed = openMenu({
      expanded: "false",
      menu: null,
      items: [],
      active: -1,
      activeIsTrigger: true,
    });
    expect(new MenuState(closed).closedProblems(true)).toEqual([]);
    expect(new MenuState({ ...closed, activeIsTrigger: false }).closedProblems(true)).toEqual([
      "menu: Escape did not return the focus to the trigger",
    ]);
  });
});

function leftovers(overrides: Partial<LeftoverFacts> = {}): LeftoverFacts {
  return {
    classedElements: [],
    documentClasses: ["cd-shell-document"],
    chromeElements: [],
    rootClasses: [],
    rootAttributes: ["id"],
    errors: [],
    ...overrides,
  };
}

describe("Leftovers.problems", () => {
  it("accepts a clean page and the host's own document class", () => {
    expect(new Leftovers(leftovers()).problems("ide")).toEqual([]);
  });

  it("reports elements, classes, attributes and errors the shell left", () => {
    const facts = leftovers({
      classedElements: ["div.cd-shell-tooltip"],
      documentClasses: ["cd-shell-document", "cd-shell-no-transition"],
      chromeElements: ['div.cd-shell-zoom[data-chrome="zoom"]'],
      rootClasses: ["cd-shell"],
      rootAttributes: ["id", "data-palette", "data-cd-shell-host"],
      errors: [
        "ResizeObserver loop completed with undelivered notifications.",
        "TypeError: x is null",
      ],
    });
    expect(new Leftovers(facts).problems("embedded")).toEqual([
      "div.cd-shell-tooltip is left after destroy",
      "<html> keeps the class cd-shell-document after destroy",
      "<html> keeps the class cd-shell-no-transition after destroy",
      'div.cd-shell-zoom[data-chrome="zoom"] is left after destroy',
      "the root keeps the class cd-shell after destroy",
      "the root keeps data-palette after destroy",
      "the root keeps data-cd-shell-host after destroy",
      "the page reported an error after destroy: TypeError: x is null",
    ]);
  });

  it("wants an embedded root to drop its own mode, an own document's root has none to drop", () => {
    const facts = leftovers({ rootAttributes: ["id", "data-cd-theme", "data-cd-kontrast"] });
    expect(new Leftovers(facts).problems("embedded")).toEqual([
      "<html> keeps the class cd-shell-document after destroy",
      "the root keeps data-cd-theme after destroy",
      "the root keeps data-cd-kontrast after destroy",
    ]);
    expect(new Leftovers(facts).problems("ide")).toEqual([]);
  });

  it("finds the web app's root state attributes after destroy", () => {
    const facts: LeftoverFacts = {
      classedElements: [],
      documentClasses: [],
      chromeElements: [],
      rootClasses: [],
      rootAttributes: ["id", "data-primary", "data-zoom-row", "data-empty-state", "data-drop"],
      errors: [],
    };
    expect(new Leftovers(facts).problems("web")).toEqual([
      "the root keeps data-primary after destroy",
      "the root keeps data-zoom-row after destroy",
      "the root keeps data-empty-state after destroy",
      "the root keeps data-drop after destroy",
    ]);
  });
});

describe("absent islands", () => {
  it("names only the islands of absent, never its invalid state", () => {
    expect(new AbsentIslands(["invalid", "inspector", "legend"]).islands()).toEqual([
      "legend",
      "inspector",
    ]);
    expect(new AbsentIslands(undefined).islands()).toEqual([]);
  });

  it("reports an absent island that shows anyway", () => {
    expect(
      new AbsentIslands(["legend", "inspector"]).problems(new Set(["menu", "palette", "legend"])),
    ).toEqual(["legend: visible, but harness.absent says the modeler has no legend"]);
    expect(new AbsentIslands(undefined).problems(new Set(["legend"]))).toEqual([]);
  });
});

describe("Surround.problems", () => {
  const grund = "rgb(249, 247, 247)";

  it("accepts a surround painted in --cd-ui-grund", () => {
    expect(
      new Surround({
        container: true,
        painted: { description: "div.cd-shell-canvas", color: grund },
        grund,
      }).problems(),
    ).toEqual([]);
  });

  it("names the painting element and both colours when the surround leaves the mode", () => {
    expect(
      new Surround({
        container: true,
        painted: { description: "div.djs-container", color: "rgb(8, 10, 32)" },
        grund,
      }).problems(),
    ).toEqual([
      "canvas surround: div.djs-container paints rgb(8, 10, 32), but --cd-ui-grund resolves to rgb(249, 247, 247); the surround follows the mode (guide §10.1)",
    ]);
  });

  it("wants something to paint the surround, and a canvas to check", () => {
    expect(new Surround({ container: true, painted: null, grund }).problems()).toEqual([
      expect.stringMatching(
        /nothing from \.djs-container out to the root paints a background colour/,
      ),
    ]);
    expect(new Surround({ container: false, painted: null, grund }).problems()).toEqual([
      "canvas surround: no .djs-container in the root to check",
    ]);
  });
});

describe("LegendStart.problems", () => {
  it.each([
    [390, 844],
    [441, 900],
    [1280, 900],
  ])("accepts a legend closed on first load at %i × %i", (width, height) => {
    expect(new LegendStart({ container: { width, height }, open: false }).problems()).toEqual([]);
  });

  it("reports a legend that opens on first load on a phone", () => {
    expect(
      new LegendStart({ container: { width: 390, height: 844 }, open: true }).problems(),
    ).toEqual([
      "legend: open on first load in a 390 × 844 container; without a stored state it starts closed in every container, and only a stored legend.open opens it on mount (guide §5.10)",
    ]);
  });

  it.each([
    [441, 900],
    [1280, 900],
  ])(
    "reports a legend that opens on first load above 440px and 820px, as 0.4 did (%i × %i)",
    (width, height) => {
      expect(new LegendStart({ container: { width, height }, open: true }).problems()).toEqual([
        `legend: open on first load in a ${width} × ${height} container; without a stored state it starts closed in every container, and only a stored legend.open opens it on mount (guide §5.10)`,
      ]);
    },
  );
});

describe("KeptDocument.problems", () => {
  it("accepts an open that loaded a new document", () => {
    expect(new KeptDocument({ size: { width: 441, height: 900 }, kept: false }).problems()).toEqual(
      [],
    );
  });

  it("blames the harness for an open that kept the page's document", () => {
    expect(new KeptDocument({ size: { width: 441, height: 900 }, kept: true }).problems()).toEqual([
      'harness: open kept the page\'s document at 441 × 900 (a navigation that changes only the URL fragment keeps it), so the shell did not mount again and the legend kept its earlier start state; open loads a new document, as on a first visit (for example after page.goto("about:blank"))',
    ]);
  });
});

describe("FocusHandBack.problems", () => {
  const onCanvas = { focused: "svg", canvas: true, control: false };
  const onControl = { focused: "button.cd-shell-target", canvas: false, control: true };

  it("accepts the canvas after a pointer click and the control after Enter or Space", () => {
    expect(
      new FocusHandBack([
        { control: "zoom in", by: "pointer", focus: onCanvas },
        { control: 'palette tool "lasso-tool"', by: "pointer", focus: onCanvas },
        { control: "zoom in", by: "Enter", focus: onControl },
        { control: "zoom in", by: "Space", focus: onControl },
      ]).problems(),
    ).toEqual([]);
  });

  it("reports a click that leaves the focus off the canvas, and a key that moves it", () => {
    expect(
      new FocusHandBack([
        { control: "fit", by: "pointer", focus: onControl },
        {
          control: 'palette tool "lasso-tool"',
          by: "pointer",
          focus: { ...onControl, focused: "div.entry", control: false },
        },
        { control: "zoom in", by: "Enter", focus: onCanvas },
        {
          control: "zoom in",
          by: "Space",
          focus: { focused: "<body>", canvas: false, control: false },
        },
      ]).problems(),
    ).toEqual([
      "focus: after a click on fit the focus is on button.cd-shell-target, expected the canvas <svg>, so its keys act at once (guide §5.8)",
      'focus: after a click on palette tool "lasso-tool" the focus is on div.entry, expected the canvas <svg>, so its keys act at once (guide §5.8)',
      "focus: after Enter on zoom in the focus is on svg, expected it to stay on zoom in, so the next press acts again (guide §5.8)",
      "focus: after Space on zoom in the focus is on <body>, expected it to stay on zoom in, so the next press acts again (guide §5.8)",
    ]);
  });

  it("wants a clicked File or Model action on the canvas and Enter on it back on the trigger (guide §5.4)", () => {
    const onTrigger = {
      focused: 'button.cd-shell-menu-trigger[data-chrome="menu"]',
      canvas: false,
      control: true,
    };
    const control = 'menu entry "New diagram"';
    expect(
      new FocusHandBack([
        { control, by: "pointer", focus: onCanvas, menuEntry: true },
        { control, by: "Enter", focus: onTrigger, menuEntry: true },
      ]).problems(),
    ).toEqual([]);
    expect(
      new FocusHandBack([
        { control, by: "pointer", focus: onTrigger, menuEntry: true },
        { control, by: "Enter", focus: onCanvas, menuEntry: true },
      ]).problems(),
    ).toEqual([
      'focus: after a click on menu entry "New diagram" the focus is on button.cd-shell-menu-trigger[data-chrome="menu"], expected the canvas <svg>, so its keys act at once (guide §5.4, §5.8)',
      'focus: after Enter on menu entry "New diagram" the focus is on svg, expected the menu trigger, where the keyboard left the menu (guide §5.4)',
    ]);
  });
});

describe("FocusHandBack.problems for the primary action (guide §5.7)", () => {
  const onCanvas = { focused: "svg", canvas: true, control: false };
  const onButton = {
    focused: 'button.cd-shell-primary[data-chrome="primary"]',
    canvas: false,
    control: true,
  };
  const control = 'the primary action "Share"';

  it("accepts the canvas after a pointer click and the button after Enter or Space", () => {
    expect(
      new FocusHandBack([
        { control, by: "pointer", focus: onCanvas, primaryAction: true },
        { control, by: "Enter", focus: onButton, primaryAction: true },
        { control, by: "Space", focus: onButton, primaryAction: true },
      ]).problems(),
    ).toEqual([]);
  });

  it("reports a click that keeps the focus on the button, and a key that moves it", () => {
    expect(
      new FocusHandBack([
        { control, by: "pointer", focus: onButton, primaryAction: true },
        { control, by: "Enter", focus: onCanvas, primaryAction: true },
      ]).problems(),
    ).toEqual([
      'focus: after a click on the primary action "Share" the focus is on button.cd-shell-primary[data-chrome="primary"], expected the canvas <svg>, so its keys act at once (guide §5.7, §5.8)',
      'focus: after Enter on the primary action "Share" the focus is on svg, expected it to stay on the primary action "Share", so the next press acts again (guide §5.7, §5.8)',
    ]);
  });
});

describe("MenuEntries.isCanvasAction", () => {
  const entry = (overrides: Partial<MenuEntryFacts>): MenuEntryFacts => ({
    name: "New diagram",
    role: "menuitem",
    menuId: "new-diagram",
    disabled: false,
    group: "file",
    value: null,
    checked: null,
    icon: true,
    popup: null,
    keyShortcuts: null,
    shortcut: null,
    danger: false,
    ...overrides,
  });

  it("takes the enabled File and Model actions without a dialog", () => {
    expect(MenuEntries.isCanvasAction(entry({}))).toBe(true);
    expect(MenuEntries.isCanvasAction(entry({ group: "model", menuId: "arrange" }))).toBe(true);
  });

  it("leaves out Export and Help, dialogs, toggles, locked and destructive entries", () => {
    expect(MenuEntries.isCanvasAction(entry({ group: "export" }))).toBe(false);
    expect(MenuEntries.isCanvasAction(entry({ group: "help" }))).toBe(false);
    expect(MenuEntries.isCanvasAction(entry({ popup: "dialog" }))).toBe(false);
    expect(MenuEntries.isCanvasAction(entry({ role: "menuitemcheckbox", group: "model" }))).toBe(
      false,
    );
    expect(MenuEntries.isCanvasAction(entry({ disabled: true }))).toBe(false);
    expect(MenuEntries.isCanvasAction(entry({ danger: true }))).toBe(false);
    expect(MenuEntries.isCanvasAction(entry({ menuId: null }))).toBe(false);
  });
});

function shape(id: string, overrides: Partial<ShapeFacts> = {}): ShapeFacts {
  return {
    id,
    selected: false,
    transform: "matrix(1 0 0 1 100 100)",
    size: { width: 120, height: 80 },
    box: { left: 580, top: 410, width: 120, height: 80 },
    client: { x: 640, y: 450 },
    hit: true,
    ...overrides,
  };
}

describe("read-only checks", () => {
  const status = (role: string, visible = true): ElementFacts => ({
    ...element("div", { "data-chrome": "status", role, "data-severity": "danger" }),
    visible,
  });

  it("wants data-readonly on the root and the status box as an alert", () => {
    expect(new ReadOnlyState({ readOnly: true, status: status("alert") }).problems()).toEqual([]);
    expect(new ReadOnlyState({ readOnly: false, status: status("status") }).problems()).toEqual([
      "read-only: the root has no data-readonly 800ms after show.invalid",
      'read-only: the status box of an invalid file has role "status", expected "alert" (guide §13.5)',
    ]);
    expect(new ReadOnlyState({ readOnly: true, status: null }).problems()).toEqual([
      "read-only: the status box is not visible 800ms after show.invalid (guide §5.12)",
    ]);
  });

  const entry = (action: string, disabled: boolean, group = "tools"): PaletteEntryState => ({
    action,
    group,
    pressed: false,
    disabled,
    client: { x: 0, y: 0 },
  });

  it("wants every palette entry aria-disabled but Lasso and Hand", () => {
    expect(
      new PaletteEntries([
        entry("lasso-tool", false),
        entry("hand-tool", false),
        entry("space-tool", true),
        entry("create.box", true, "shapes"),
      ]).readOnlyProblems(),
    ).toEqual([]);
    expect(
      new PaletteEntries([
        entry("lasso-tool", true),
        entry("space-tool", false),
        entry("create.box", false, "shapes"),
      ]).readOnlyProblems(),
    ).toEqual([
      'palette: "lasso-tool" is aria-disabled on the read-only canvas; Lasso and Hand stay active (guide §13.5)',
      'palette: "space-tool" is not aria-disabled on the read-only canvas (guide §13.5)',
      'palette: "create.box" is not aria-disabled on the read-only canvas (guide §13.5)',
    ]);
  });

  const item = (
    name: string,
    group: "model" | "export" | "help",
    disabled: boolean,
    menuId: string | null = null,
  ): MenuEntryFacts => ({
    name,
    role: menuId === "legend" ? "menuitemcheckbox" : "menuitem",
    menuId,
    disabled,
    group,
    value: null,
    checked: menuId === "legend" ? "true" : null,
    icon: false,
    popup: null,
    keyShortcuts: null,
    shortcut: null,
    danger: false,
  });

  it("keeps the Legend toggle, export and help usable; Model entries may lock", () => {
    const before = [
      item("Snap to grid", "model", false, "snap"),
      item("Legend", "model", false, "legend"),
      item("Export as PNG", "export", false, "export-png"),
      item("Export as SVG", "export", true, "export-svg"),
      item("Keyboard shortcuts…", "help", false, "shortcuts"),
    ];
    const locked = [
      item("Snap to grid", "model", true, "snap"),
      item("Legend", "model", false, "legend"),
      item("Export as PNG", "export", false, "export-png"),
      item("Export as SVG", "export", true, "export-svg"),
      item("Keyboard shortcuts…", "help", false, "shortcuts"),
    ];
    expect(new MenuEntries(before).readOnlyProblems(locked)).toEqual([]);
    const overLocked = locked.map((entry) => ({ ...entry, disabled: true }));
    expect(new MenuEntries(before).readOnlyProblems(overLocked)).toEqual([
      "menu: the Legend toggle is aria-disabled on the read-only canvas; a view-only toggle stays usable (guide §13.5)",
      'menu: "Export as PNG" is aria-disabled on the read-only canvas; export and help stay usable (guide §13.5)',
      'menu: "Keyboard shortcuts…" is aria-disabled on the read-only canvas; export and help stay usable (guide §13.5)',
    ]);
  });

  it("tells the groups apart by name, also when the menu has no Model group", () => {
    const before = [
      item("Export as PNG", "export", false, "export-png"),
      item("Keyboard shortcuts…", "help", false, "shortcuts"),
    ];
    const overLocked = before.map((entry) => ({ ...entry, disabled: true }));
    expect(new MenuEntries(before).readOnlyProblems(overLocked)).toEqual([
      'menu: "Export as PNG" is aria-disabled on the read-only canvas; export and help stay usable (guide §13.5)',
      'menu: "Keyboard shortcuts…" is aria-disabled on the read-only canvas; export and help stay usable (guide §13.5)',
    ]);
  });

  const locked = (overrides: Partial<LockedShapeFacts> = {}): LockedShapeFacts => ({
    contextPadEntries: [],
    dragged: { before: shape("a"), after: shape("a", { client: { x: 700, y: 450 } }) },
    textFields: [],
    kept: { Delete: true, Backspace: true },
    ...overrides,
  });

  it("accepts a shape that only gets selected, also when the canvas pans", () => {
    expect(new LockedShape(locked()).problems()).toEqual([]);
  });

  it("reports the context pad, a move, a resize, a label editor and a delete", () => {
    expect(
      new LockedShape(
        locked({
          contextPadEntries: ["delete"],
          dragged: {
            before: shape("a"),
            after: shape("a", {
              transform: "matrix(1 0 0 1 140 100)",
              size: { width: 160, height: 80 },
            }),
          },
          textFields: ["div.djs-direct-editing-content"],
          kept: { Delete: false, Backspace: true },
        }),
      ).problems(),
    ).toEqual([
      'read-only: selecting "a" shows the context pad (delete) (guide §13.5)',
      'read-only: a 40px drag changed "a" (transform "matrix(1 0 0 1 100 100)" → "matrix(1 0 0 1 140 100)", 120 × 80 → 160 × 80) (guide §13.5)',
      'read-only: a double-click on "a" opens a text field (div.djs-direct-editing-content) (guide §13.5)',
      'read-only: Delete on the canvas deleted "a" (guide §13.5)',
    ]);
    expect(
      new LockedShape(locked({ dragged: { before: shape("a"), after: undefined } })).problems(),
    ).toEqual(['read-only: a 40px drag removed "a" from the canvas (guide §13.5)']);
  });
});

describe("OverlayLayers.problems", () => {
  const toolbar = { description: "div.note-toolbar", zIndex: 300 };
  const popup = { description: "div.djs-popup", zIndex: 200 };
  const prompt = { description: "div.pad-prompt", zIndex: 210 };
  const rule =
    "above the palette at 110; an overlay that stays (a toolbar, a prompt, a label editor) lies at 100 or below, only a popup that closes on a pan or zoom may cover the palette (guide §5.13)";

  it("passes a state without layers above the limit, and popups that close on a zoom", () => {
    expect(
      new OverlayLayers({
        state: "as opened",
        palette: 110,
        before: [],
        afterZoom: null,
      }).problems(),
    ).toEqual([]);
    expect(
      new OverlayLayers({
        state: 'after a click on context-pad entry "change-kind" of "a"',
        palette: 110,
        before: [popup],
        afterZoom: { stays: [], back: [] },
      }).problems(),
    ).toEqual([]);
  });

  it("fails a layer above the limit that stays when the view zooms, not one that came with the zoom", () => {
    expect(
      new OverlayLayers({
        state: 'with "a" selected',
        palette: 110,
        before: [toolbar, popup],
        afterZoom: {
          stays: [toolbar, { description: "div.hover-tooltip", zIndex: 1000 }],
          back: [],
        },
      }).problems(),
    ).toEqual([
      `canvas: div.note-toolbar lies at z-index 300 in .djs-container with "a" selected and stays when the view zooms, ${rule}`,
    ]);
  });

  it("fails a layer above the limit that only hides while the view changes", () => {
    expect(
      new OverlayLayers({
        state: 'after a click on context-pad entry "note" of "a"',
        palette: 110,
        before: [prompt, popup],
        afterZoom: {
          stays: [],
          back: [prompt, { description: "div.hover-tooltip", zIndex: 1000 }],
        },
      }).problems(),
    ).toEqual([
      `canvas: div.pad-prompt lies at z-index 210 in .djs-container after a click on context-pad entry "note" of "a" and comes back once the zoomed view has settled, ${rule}`,
    ]);
  });

  it("puts a layer above the palette only where its z-index is, the limit otherwise", () => {
    const stays = (zIndex: number, palette: number | null) => {
      const layer = { description: "div.pad-prompt", zIndex };
      return new OverlayLayers({
        state: 'with "a" selected',
        palette,
        before: [layer],
        afterZoom: { stays: [layer], back: [] },
      })
        .problems()
        .map((problem) => problem.slice(0, problem.indexOf(";")));
    };
    const start = "canvas: div.pad-prompt lies at z-index";
    const middle = 'in .djs-container with "a" selected and stays when the view zooms';
    expect(stays(105, 110)).toEqual([
      `${start} 105 ${middle}, above the limit of 100 (the palette lies at 110)`,
    ]);
    expect(stays(110, 110)).toEqual([
      `${start} 110 ${middle}, above the limit of 100 (the palette lies at 110)`,
    ]);
    expect(stays(111, 110)).toEqual([`${start} 111 ${middle}, above the palette at 110`]);
    expect(stays(300, null)).toEqual([`${start} 300 ${middle}, above the limit of 100`]);
  });

  it("reports a state whose layers no zoom could test", () => {
    expect(
      new OverlayLayers({
        state: "as opened",
        palette: null,
        before: [popup],
        afterZoom: null,
      }).problems(),
    ).toEqual([
      "canvas: neither Cmd/Ctrl+Plus nor Cmd/Ctrl+Minus at the canvas changed the view as opened, so whether div.djs-popup at z-index 200 closes on a zoom was not verified",
    ]);
  });
});

describe("the shell's own menu through the kit", () => {
  const page = useSerializingPage(cleanup);
  beforeEach(installFakes);

  /** The menu open on `groups`, every item and chip with a box, read by the kit's menu probe. */
  async function openShellMenu(groups: MenuGroups) {
    const { shell } = mount({ menu: groups });
    shell.menu.open();
    const { dropdown } = shell.menu;
    const boxed = dropdown.querySelectorAll("[role^='menuitem'], .cd-shell-menu-shortcut");
    for (const element of [dropdown, ...boxed]) {
      setBox(element, { left: 12, top: 60, width: 248, height: 36 });
    }
    return {
      dropdown,
      facts: async () => (await KitPage.of(page).inPage(ShellProbes.menuProbe, { root: "#app" }))!,
    };
  }

  /** The menu open on a Help group of one dialog entry with the "?" chip. */
  async function openDialogEntry(label: string) {
    const { dropdown, facts } = await openShellMenu({
      help: [{ kind: "dialog", id: "shortcuts", label, shortcut: "?", onSelect() {} }],
    });
    expect(dropdown.querySelector(".cd-shell-menu-shortcut")?.textContent).toBe("?");
    return facts();
  }

  it("passes a dialog entry with a shortcut chip: the chip is no part of its name", async () => {
    const facts = await openDialogEntry("Keyboard shortcuts…");
    expect(facts.items.map((item) => item.name)).toEqual(["Keyboard shortcuts…"]);
    expect(new MenuState(facts).openProblems("first")).toEqual([]);
  });

  it("still fails a dialog entry whose label lacks the ellipsis, chip or not", async () => {
    const facts = await openDialogEntry("Keyboard shortcuts");
    expect(new MenuState(facts).openProblems("first")).toEqual([
      'menu: "Keyboard shortcuts" opens a dialog, so its label ends with "…" (U+2026)',
    ]);
  });

  it("passes chips aria-keyshortcuts cannot name, as they describe their entries", async () => {
    const { dropdown, facts } = await openShellMenu({
      export: [
        { kind: "action", id: "goto", label: "Go to diagram", shortcut: "G then D", onSelect() {} },
        {
          kind: "action",
          id: "print",
          label: "Print",
          shortcut: "⌘P",
          ariaKeyShortcuts: "",
          onSelect() {},
        },
      ],
    });
    const described = await facts();
    expect(described.items.map(({ name, description }) => [name, description])).toEqual([
      ["Go to diagram", "G then D"],
      ["Print", "⌘P"],
    ]);
    expect(new MenuState(described).openProblems("first")).toEqual([]);
    for (const item of dropdown.querySelectorAll("[aria-describedby]")) {
      item.removeAttribute("aria-describedby");
    }
    expect(new MenuState(await facts()).openProblems("first")).toEqual([
      'menu: "Go to diagram" shows the shortcut "G then D" but names it neither in aria-keyshortcuts nor in its description (guide §5.6)',
      'menu: "Print" shows the shortcut "⌘P" but names it neither in aria-keyshortcuts nor in its description (guide §5.6)',
    ]);
  });
});
