import { INVALID_STATUS_DELAY_MS, type ShellHost, type Size } from "../core/index.js";
import {
  type FocusPlaceFacts,
  type MenuEntryFacts,
  type MenuFacts,
  type ReadOnlyStateFacts,
  type SurroundFacts,
  type ZoomButton,
} from "./facts.js";
import { type PaletteEntryState } from "./palette-facts.js";
import { type CanvasLayerFacts, type ShapeFacts } from "./diagram-facts.js";
import type { AbsentFeature, ShowHook } from "./harness.js";
import { ShortcutChipChecks } from "./key-shortcut-checks.js";
import type { LeftoverFacts, RecordedKey } from "./page-tools.js";

/**
 * The `aria-keyshortcuts` the zoom buttons announce on one platform.
 */
export class ZoomShortcuts {
  readonly #platform: "mac" | "other";

  constructor(platform: "mac" | "other") {
    this.#platform = platform;
  }

  /*
   * The judgements of the cases, as pure functions of what the probes saw. Each returns readable
   * problems (empty = conforming), so a case can report all of them at once.
   */
  /** `aria-keyshortcuts` of the zoom panel (guide §5.6, WAI-ARIA key names). */
  expected(): Record<ZoomButton, string> {
    const platform = this.#platform;
    const modifier = platform === "mac" ? "Meta" : "Control";
    return {
      in: `${modifier}+= ${modifier}+Plus`,
      out: `${modifier}+-`,
      actual: `${modifier}+0`,
      fit: "Shift+1",
    };
  }
}

/**
 * The Tab stops of the chrome, in the order Tab reaches them.
 */
export class TabSequence {
  readonly #stops: readonly TabStop[];

  constructor(stops: readonly TabStop[]) {
    this.#stops = stops;
  }

  /**
   * Tab from the menu trigger (guide §5.14): the primary action (web app), the palette's one tab
   * stop, then the canvas `<svg>`; nothing else in between (a renderer's own `tabindex` on
   * `.djs-container` would be an extra, unnamed stop). With `primary` the web app shows one, and
   * Tab from the trigger lands on it first.
   */
  problems(primary = false): string[] {
    const stops = this.#stops;
    const [first, second, third] = stops;
    const sequence = first?.kind === "primary" ? [second, third] : [first, second];
    const [palette, canvas] = sequence;
    const problems: string[] = [];
    if (primary && first?.kind !== "primary") {
      problems.push(
        `tab order: Tab from the menu trigger lands on ${first?.description ?? "nothing"}, expected the primary action (top left, top right, top centre, guide §5.14)`,
      );
    }
    if (palette?.kind !== "palette") {
      problems.push(
        `tab order: Tab from the menu trigger lands on ${palette?.description ?? "nothing"}, expected the palette's roving entry (guide §5.14)`,
      );
    } else if (canvas?.kind !== "canvas") {
      problems.push(
        `tab order: Tab from the palette lands on ${canvas?.description ?? "nothing"}, expected the canvas <svg> (an unexpected tab stop, guide §5.14)`,
      );
    }
    return problems;
  }
}

/**
 * Where the focus went after each chrome control handed it back.
 */
export class FocusHandBack {
  readonly #steps: readonly FocusHandBackStep[];

  constructor(steps: readonly FocusHandBackStep[]) {
    this.#steps = steps;
  }

  /**
   * Guide §5.8: after a pointer click on chrome that acts on the canvas the focus is on the canvas
   * `<svg>`, so Delete, the arrows and undo act at once; after Enter or Space it stays on the control,
   * so a keyboard user can press again, and for a menu entry it returns to the trigger (§5.4).
   */
  problems(): string[] {
    const steps = this.#steps;
    return steps.flatMap(({ control, by, focus, menuEntry, primaryAction }) => {
      const guide = `${menuEntry ? "§5.4, " : ""}${primaryAction ? "§5.7, " : ""}§5.8`;
      if (by === "pointer") {
        return focus.canvas
          ? []
          : [
              `focus: after a click on ${control} the focus is on ${focus.focused}, expected the canvas <svg>, so its keys act at once (guide ${guide})`,
            ];
      }
      if (focus.control) return [];
      return [
        menuEntry
          ? `focus: after ${by} on ${control} the focus is on ${focus.focused}, expected the menu trigger, where the keyboard left the menu (guide §5.4)`
          : `focus: after ${by} on ${control} the focus is on ${focus.focused}, expected it to stay on ${control}, so the next press acts again (guide ${guide})`,
      ];
    });
  }
}

/**
 * The legend as the modeler starts at each size.
 */
export class LegendStart {
  readonly #facts: LegendStartFacts;

  constructor(facts: LegendStartFacts) {
    this.#facts = facts;
  }

  /**
   * Guide §5.10: without a stored state the legend starts closed in every container (product decision
   * of 2026-10-24, which replaced 0.4's open above 440px width and 820px height).
   */
  problems(): string[] {
    const facts = this.#facts;
    if (!facts.open) return [];
    const at = `${Math.round(facts.container.width)} × ${Math.round(facts.container.height)}`;
    return [
      `legend: open on first load in a ${at} container; without a stored state it starts closed in every container, and only a stored legend.open opens it on mount (guide §5.10)`,
    ];
  }
}

/**
 * The document after the chrome was resized.
 */
export class KeptDocument {
  readonly #facts: KeptDocumentFacts;

  constructor(facts: KeptDocumentFacts) {
    this.#facts = facts;
  }

  /**
   * `legendStart` needs a new document per `open`: the shell decides the legend's start state once per
   * mount, so in a kept page the second size would read the first one's state.
   */
  problems(): string[] {
    const { size, kept } = this.#facts;
    if (!kept) return [];
    return [
      `harness: open kept the page's document at ${size.width} × ${size.height} (a navigation that changes only the URL fragment keeps it), so the shell did not mount again and the legend kept its earlier start state; open loads a new document, as on a first visit (for example after page.goto("about:blank"))`,
    ];
  }
}

/**
 * The palette entries' shortcut chips.
 */
export class PaletteShortcuts {
  readonly #entries: readonly PaletteShortcutFacts[];

  constructor(entries: readonly PaletteShortcutFacts[]) {
    this.#entries = entries;
  }

  /**
   * Guide §5.6: an entry whose tooltip shows a shortcut carries `aria-keyshortcuts`, which names keys
   * (`shortcutChipProblems`).
   */
  problems(): string[] {
    const entries = this.#entries;
    return entries.flatMap((entry) => {
      const where = `palette: entry "${entry.action}"`;
      const problems = new ShortcutChipChecks(where, entry.chip).problems(entry.keyShortcuts);
      if (problems.length > 0 || !entry.chip || entry.keyShortcuts) return problems;
      return [
        `${where} shows the shortcut "${entry.chip}" in its tooltip but has no aria-keyshortcuts (guide §5.6)`,
      ];
    });
  }
}

/**
 * The keys pressed in an open menu.
 */
export class MenuKeyPresses {
  readonly #pressed: readonly string[];

  constructor(pressed: readonly string[]) {
    this.#pressed = pressed;
  }

  /**
   * The keys an open menu consumes (↑ ↓ Home End, a letter) never reach a `keydown` listener on
   * `document`: a modeler's document keyboard would act on them (Event Storming moves the selection
   * on ↑/↓).
   */
  reachedDocumentProblems(documentKeys: readonly RecordedKey[]): string[] {
    const pressed = this.#pressed;
    const reached = new Set(documentKeys.map((key) => key.key));
    return pressed
      .filter((key) => reached.has(key))
      .map(
        (key) =>
          `menu: ${key} in the open menu reached a keydown listener on document; a modeler's document keyboard acts on it (stop it at the menu, guide §5.4)`,
      );
  }
}

/**
 * The menu as it is open or closed.
 */
export class MenuState {
  readonly #facts: MenuFacts;

  constructor(facts: MenuFacts) {
    this.#facts = facts;
  }

  /**
   * An open menu (guide §5.4): expanded trigger, labelled `role="menu"`, named items, shortcut chips
   * that assistive technology hears, by keys and not characters (§5.6), focus.
   */
  openProblems(focus?: "first" | "last"): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    if (facts.expanded !== "true") {
      problems.push(`menu: aria-expanded is "${facts.expanded ?? ""}" while open, expected "true"`);
    }
    const menu = facts.menu;
    if (!menu) return [...problems, 'menu: no visible role="menu" after opening'];
    if (!menu.attributes["aria-label"]) problems.push("menu: the dropdown has no aria-label");
    if (facts.controls && menu.attributes["id"] !== facts.controls) {
      problems.push(
        `menu: the visible dropdown is #${menu.attributes["id"] ?? ""}, the trigger controls #${facts.controls}`,
      );
    }
    if (facts.items.length === 0) problems.push("menu: the dropdown has no menuitem");
    facts.items.forEach((item, index) => {
      const label = item.name || `item ${index + 1}`;
      if (!item.name) problems.push(`menu: ${label} has no accessible name`);
      if (item.role !== "menuitem" && item.checked !== "true" && item.checked !== "false") {
        problems.push(`menu: "${label}" (${item.role}) has aria-checked "${item.checked ?? ""}"`);
      }
      if (item.role === "menuitemradio" && !item.group) {
        problems.push(`menu: radio "${label}" is not in a labelled role="group"`);
      }
      if (item.haspopup === "dialog" && !item.name.endsWith("…")) {
        problems.push(`menu: "${label}" opens a dialog, so its label ends with "…" (U+2026)`);
      }
      if (item.shortcut && !item.keyShortcuts && !item.description.includes(item.shortcut)) {
        problems.push(
          `menu: "${label}" shows the shortcut "${item.shortcut}" but names it neither in aria-keyshortcuts nor in its description (guide §5.6)`,
        );
      }
      problems.push(
        ...new ShortcutChipChecks(`menu: "${label}"`, item.shortcut).problems(item.keyShortcuts),
      );
    });
    if (focus && facts.items.length > 0) {
      const expected = focus === "first" ? 0 : facts.items.length - 1;
      if (facts.active !== expected) {
        problems.push(
          `menu: focus is on ${facts.active < 0 ? "no entry" : `entry ${facts.active + 1}`}, expected the ${focus} entry`,
        );
      }
    }
    return problems;
  }

  closedProblems(focusOnTrigger: boolean): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    if (facts.expanded !== "false")
      problems.push(`menu: aria-expanded is "${facts.expanded ?? ""}" after closing`);
    if (facts.menu) problems.push("menu: the dropdown is still visible after Escape");
    if (focusOnTrigger && !facts.activeIsTrigger)
      problems.push("menu: Escape did not return the focus to the trigger");
    return problems;
  }
}

/**
 * The menu's entries before a change, which the entries after it are compared with.
 */
export class MenuEntries {
  readonly #before: readonly MenuEntryFacts[];

  constructor(before: readonly MenuEntryFacts[]) {
    this.#before = before;
  }

  /**
   * The File and Model entries guide §5.4 hands to the canvas after a pointer click: an enabled,
   * non-destructive `menuitem` that opens no dialog in the modeler (`aria-haspopup="dialog"`).
   */
  static isCanvasAction(entry: MenuEntryFacts): boolean {
    return (
      entry.role === "menuitem" &&
      (entry.group === "file" || entry.group === "model") &&
      entry.menuId !== null &&
      entry.popup !== "dialog" &&
      !entry.disabled &&
      !entry.danger
    );
  }

  /**
   * Guide §13.5 and the product decision on view toggles: on a read-only canvas the Legend toggle,
   * export and help stay usable. The shell renders its `MenuGroups` as Model, Export, Help, empty
   * groups left out, so only the first group can be Model: an entry in a later one that read-only
   * newly disabled is a problem.
   */
  readOnlyProblems(after: readonly MenuEntryFacts[]): string[] {
    const before = this.#before;
    const problems: string[] = [];
    const key = (entry: MenuEntryFacts) => `${entry.menuId ?? ""}\u0000${entry.name}`;
    const enabledBefore = new Set(before.filter((entry) => !entry.disabled).map(key));
    for (const entry of after) {
      if (!entry.disabled) continue;
      if (entry.menuId === LEGEND_MENU_ID && entry.role === "menuitemcheckbox") {
        problems.push(
          "menu: the Legend toggle is aria-disabled on the read-only canvas; a view-only toggle stays usable (guide §13.5)",
        );
      } else if (entry.group !== "model" && enabledBefore.has(key(entry))) {
        problems.push(
          `menu: "${entry.name}" is aria-disabled on the read-only canvas; export and help stay usable (guide §13.5)`,
        );
      }
    }
    return problems;
  }
}

/**
 * What the shell left in the page after `destroy`.
 */
export class Leftovers {
  readonly #facts: LeftoverFacts;

  constructor(facts: LeftoverFacts) {
    this.#facts = facts;
  }

  /** Nothing of the shell remains after `destroy` (API.md, `destroy()`). */
  problems(host: ShellHost): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    for (const element of facts.classedElements) problems.push(`${element} is left after destroy`);
    const ownDocument = host !== "embedded";
    for (const name of facts.documentClasses) {
      if (ownDocument && name === "cd-shell-document") continue;
      problems.push(`<html> keeps the class ${name} after destroy`);
    }
    for (const element of facts.chromeElements) problems.push(`${element} is left after destroy`);
    for (const name of facts.rootClasses)
      problems.push(`the root keeps the class ${name} after destroy`);
    const written = ownDocument
      ? SHELL_ROOT_ATTRIBUTES
      : [...SHELL_ROOT_ATTRIBUTES, ...EMBEDDED_ROOT_ATTRIBUTES];
    for (const name of facts.rootAttributes) {
      if (written.includes(name)) problems.push(`the root keeps ${name} after destroy`);
    }
    for (const error of facts.errors) {
      if (!BENIGN_ERRORS.test(error))
        problems.push(`the page reported an error after destroy: ${error}`);
    }
    return problems;
  }
}

/**
 * The islands `harness.absent` says the modeler has none of.
 */
export class AbsentIslands {
  readonly #absent: readonly AbsentFeature[] | undefined;

  constructor(absent: readonly AbsentFeature[] | undefined) {
    this.#absent = absent;
  }

  /** The islands of `absent` (its state `invalid` has no island). */
  islands(): AbsentIsland[] {
    const absent = this.#absent;
    return ABSENT_ISLANDS.filter((island) => absent?.includes(island));
  }

  /** An island the harness declares absent must never show. */
  problems(visible: ReadonlySet<string>): string[] {
    const absent = this.#absent;
    return new AbsentIslands(absent)
      .islands()
      .filter((island) => visible.has(island))
      .map((island) => `${island}: visible, but harness.absent says the modeler has no ${island}`);
  }
}

/**
 * What the shell keeps around the canvas.
 */
export class Surround {
  readonly #facts: SurroundFacts;

  constructor(facts: SurroundFacts) {
    this.#facts = facts;
  }

  /** Guide §10.1: the surround of the canvas is a container painted in `--cd-ui-grund`, in both modes. */
  problems(): string[] {
    const facts = this.#facts;
    if (!facts.container) return ["canvas surround: no .djs-container in the root to check"];
    if (!facts.painted) {
      return [
        "canvas surround: nothing from .djs-container out to the root paints a background colour; the surround is var(--cd-ui-grund) (guide §10.1)",
      ];
    }
    if (facts.painted.color === facts.grund) return [];
    return [
      `canvas surround: ${facts.painted.description} paints ${facts.painted.color}, but --cd-ui-grund resolves to ${facts.grund}; the surround follows the mode (guide §10.1)`,
    ];
  }
}

/**
 * The palette's entries.
 */
export class PaletteEntries {
  readonly #entries: readonly PaletteEntryState[];

  constructor(entries: readonly PaletteEntryState[]) {
    this.#entries = entries;
  }

  /** Lasso, Hand and the other tools of the `tools` group; every other entry is a notation preview. */
  static isTool(entry: Pick<PaletteEntryState, "action" | "group">): boolean {
    return entry.group === "tools" || entry.action.endsWith("-tool");
  }

  /** The first entry that creates something: outside the tools group and not a tool. */
  firstCreating(): PaletteEntryState | undefined {
    const entries = this.#entries;
    return entries.find((entry) => !PaletteEntries.isTool(entry));
  }

  /** Guide §13.5: every palette entry that changes something is aria-disabled, Lasso and Hand stay active. */
  readOnlyProblems(): string[] {
    const entries = this.#entries;
    return entries.flatMap((entry) => {
      const staysActive = READ_ONLY_PALETTE_ACTIONS.includes(entry.action);
      if (staysActive && entry.disabled) {
        return [
          `palette: "${entry.action}" is aria-disabled on the read-only canvas; Lasso and Hand stay active (guide §13.5)`,
        ];
      }
      if (!staysActive && !entry.disabled) {
        return [
          `palette: "${entry.action}" is not aria-disabled on the read-only canvas (guide §13.5)`,
        ];
      }
      return [];
    });
  }
}

/** The root attributes the shell writes (API.md, DOM; the web host's state attributes included). */
const SHELL_ROOT_ATTRIBUTES = [
  "data-cd-shell-host",
  "data-palette",
  "data-legend",
  "data-inspector",
  "data-problems",
  "data-readonly",
  "data-primary",
  "data-zoom-row",
  "data-empty-state",
  "data-drop",
];

/** What an embedded root carries on top (its own mode). */
const EMBEDDED_ROOT_ATTRIBUTES = ["data-cd-theme", "data-cd-kontrast"];

/** Messages of benign browser reports that are no shell error. */
const BENIGN_ERRORS = /ResizeObserver loop/;

/** The islands a harness may list as `absent`, as far as `geometry` and `aria` see them. */
export type AbsentIsland = Extract<ShowHook, "legend" | "inspector" | "problems" | "status">;

const ABSENT_ISLANDS: readonly AbsentIsland[] = ["legend", "inspector", "problems", "status"];

/**
 * The chrome while the modeler is read-only.
 */
export class ReadOnlyState {
  readonly #facts: ReadOnlyStateFacts;

  constructor(facts: ReadOnlyStateFacts) {
    this.#facts = facts;
  }

  /** The read-only marks once the invalid-file state shows (guide §5.12, §13.5). */
  problems(): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    const after = `${INVALID_STATUS_DELAY_MS}ms after show.invalid`;
    if (!facts.readOnly) problems.push(`read-only: the root has no data-readonly ${after}`);
    const status = facts.status;
    if (!status?.visible) {
      problems.push(`read-only: the status box is not visible ${after} (guide §5.12)`);
    } else if (status.attributes.role !== "alert") {
      problems.push(
        `read-only: the status box of an invalid file has role "${status.attributes.role ?? ""}", expected "alert" (guide §13.5)`,
      );
    }
    return problems;
  }
}

/**
 * A shape the read-only canvas must not move.
 */
export class LockedShape {
  readonly #facts: LockedShapeFacts;

  constructor(facts: LockedShapeFacts) {
    this.#facts = facts;
  }

  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  problems(): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    const { before, after } = facts.dragged;
    if (facts.contextPadEntries.length > 0) {
      problems.push(
        `read-only: selecting "${before.id}" shows the context pad (${facts.contextPadEntries.join(", ")}) (guide §13.5)`,
      );
    }
    if (!after) {
      problems.push(`read-only: a 40px drag removed "${before.id}" from the canvas (guide §13.5)`);
    } else if (
      after.transform !== before.transform ||
      Math.abs(after.size.width - before.size.width) > 0.5 ||
      Math.abs(after.size.height - before.size.height) > 0.5
    ) {
      problems.push(
        `read-only: a 40px drag changed "${before.id}" (transform "${before.transform}" → "${after.transform}", ${LockedShape.#round(before.size.width)} × ${LockedShape.#round(before.size.height)} → ${LockedShape.#round(after.size.width)} × ${LockedShape.#round(after.size.height)}) (guide §13.5)`,
      );
    }
    if (facts.textFields.length > 0) {
      problems.push(
        `read-only: a double-click on "${before.id}" opens a text field (${facts.textFields.join(", ")}) (guide §13.5)`,
      );
    }
    for (const key of ["Delete", "Backspace"] as const) {
      if (!facts.kept[key])
        problems.push(`read-only: ${key} on the canvas deleted "${before.id}" (guide §13.5)`);
    }
    return problems;
  }
}

/**
 * The canvas's overlay layers.
 */
export class OverlayLayers {
  readonly #facts: OverlayLayerFacts;

  constructor(facts: OverlayLayerFacts) {
    this.#facts = facts;
  }

  /**
   * Guide §5.13: above the palette lie only popups a user opens briefly, which close on a pan or zoom
   * (and tooltips while the pointer rests, which the kit parks away). A layer above the limit that is
   * still there after the view zoomed, or that only hid while the view changed, stays, and so must
   * lie at the limit or below.
   */
  problems(): string[] {
    const facts = this.#facts;
    if (facts.before.length === 0) return [];
    const listed = facts.before
      .map((layer) => `${layer.description} at z-index ${layer.zIndex}`)
      .join(", ");
    if (facts.afterZoom === null) {
      return [
        `canvas: neither Cmd/Ctrl+Plus nor Cmd/Ctrl+Minus at the canvas changed the view ${facts.state}, so whether ${listed} closes on a zoom was not verified`,
      ];
    }
    const { palette } = facts;
    const above = (layer: CanvasLayerFacts) =>
      palette !== null && layer.zIndex > palette
        ? `above the palette at ${palette}`
        : `above the limit of ${OVERLAY_LAYER_LIMIT}${palette === null ? "" : ` (the palette lies at ${palette})`}`;
    const seen = (layer: CanvasLayerFacts) =>
      facts.before.some((before) => before.description === layer.description);
    const problem = (layer: CanvasLayerFacts, behaviour: string) =>
      `canvas: ${layer.description} lies at z-index ${layer.zIndex} in .djs-container ${facts.state} and ${behaviour}, ${above(layer)}; an overlay that stays (a toolbar, a prompt, a label editor) lies at ${OVERLAY_LAYER_LIMIT} or below, only a popup that closes on a pan or zoom may cover the palette (guide §5.13)`;
    return [
      ...facts.afterZoom.stays
        .filter(seen)
        .map((layer) => problem(layer, "stays when the view zooms")),
      ...facts.afterZoom.back
        .filter(seen)
        .map((layer) => problem(layer, "comes back once the zoomed view has settled")),
    ];
  }
}

/** One Tab stop as the kit's tab-sequence probe saw it. */
export interface TabStop {
  description: string;
  /** What the stop is: the palette's roving entry, the canvas `<svg>`, the web app's primary action. */
  kind: "palette" | "canvas" | "primary" | "other";
}

/** One activation of a chrome control by the kit and where the focus went afterwards. */
export interface FocusHandBackStep {
  /** The control as a problem names it: "zoom in", "palette tool \"lasso-tool\"". */
  control: string;
  /** A pointer click, or the key that activated the focused control. */
  by: "pointer" | "Enter" | "Space";
  /** `focus.control` tells whether the focus is on the control, or for a menu entry on the trigger. */
  focus: FocusPlaceFacts;
  /** A menu entry: Enter and Space return the focus to the menu trigger (guide §5.4). */
  menuEntry?: boolean;
  /** The web app's primary action (guide §5.7): Enter and Space leave the focus on the button. */
  primaryAction?: boolean;
}

/** The legend right after `open`, without a stored state (guide §5.10). */
export interface LegendStartFacts {
  container: Size;
  /** The root carries `data-legend="open"` or the card is visible. */
  open: boolean;
}

/** Whether `open` at `size` kept the page's document, as the page tools found it still installed. */
export interface KeptDocumentFacts {
  size: Size;
  kept: boolean;
}

/** A palette entry with the keyboard focus: its tooltip's chip and what it names for assistive technology. */
export interface PaletteShortcutFacts {
  action: string;
  /** Text of the visible tooltip's `kbd` chip; empty without a chip. */
  chip: string;
  keyShortcuts: string | null;
}

/** The palette entries that stay active on a read-only canvas (guide §13.5), named independently of the shell. */
const READ_ONLY_PALETTE_ACTIONS: readonly string[] = ["lasso-tool", "hand-tool"];

/** The shell's own Legend toggle in the Model group. */
const LEGEND_MENU_ID = "legend";

/** What the read-only lock must keep from a shape (guide §13.5): no context pad, move, resize, delete or label editor. */
export interface LockedShapeFacts {
  /** Context-pad entries visible after clicking the shape. */
  contextPadEntries: readonly string[];
  /** The shape before and after a 40px drag (`undefined`: gone). */
  dragged: { before: ShapeFacts; after: ShapeFacts | undefined };
  /** Text fields inside `.djs-container` after a double-click on the shape. */
  textFields: readonly string[];
  /** Whether the shape is still there after Delete, then after Backspace. */
  kept: { Delete: boolean; Backspace: boolean };
}

/**
 * Guide §5.13: the highest `z-index` an overlay that stays in the canvas may take (a toolbar, its
 * own context pad, a prompt, the label editor), under the palette at 110.
 */
export const OVERLAY_LAYER_LIMIT = 100;

/** The canvas layers above `OVERLAY_LAYER_LIMIT` in one state, before and after a zoom. */
export interface OverlayLayerFacts {
  /** Where the kit looked: `as opened`, `with "box" selected`, `after a click on context-pad entry "note"`. */
  state: string;
  /** The palette's `z-index`. */
  palette: number | null;
  /** The layers above the limit in that state. */
  before: readonly CanvasLayerFacts[];
  /**
   * What the kit saw of them while it watched after a zoom at the canvas changed the view; `null`
   * when no zoom key did.
   */
  afterZoom: {
    /** Layers that never closed. */
    stays: readonly CanvasLayerFacts[];
    /** Layers that closed and showed again (on diagram-js's late `canvas.viewbox.changed`). */
    back: readonly CanvasLayerFacts[];
  } | null;
}
