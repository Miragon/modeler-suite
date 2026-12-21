/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent, cdp } from "vitest/browser";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type { Element } from "diagram-js/lib/model/Types";
import { Modeler } from "../../src/index.js";
import {
  isEventStormingConnection,
  isEventStormingShape,
  type EventStormingConnection,
  type EventStormingShape,
} from "../../src/model/index.js";
import type EventStormingColorPicker from "../../src/color-picker/EventStormingColorPicker.js";
import type EventStormingLabelEditing from "../../src/label-editing/EventStormingLabelEditing.js";
import "../../src/assets/event-storming.css";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";

const DSL = `title Hidden chrome
command Place Order [200, 300]
event Order Placed [440, 300]
note Remember the budget [320, 520]
Place Order -> Order Placed`;

/**
 * The ways a host hides a board it keeps. The browser moves the focus off the hidden control only
 * at its next rendering update, so each case presses its keys at the still-focused control first.
 */
const hostHidings = [
  {
    how: "made it inert",
    hide: (host: HTMLElement) => (host.inert = true),
    show: (host: HTMLElement) => (host.inert = false),
  },
  {
    how: "hid it with display: none",
    hide: (host: HTMLElement) => (host.style.display = "none"),
    show: (host: HTMLElement) => host.style.removeProperty("display"),
  },
  {
    how: "hid it with visibility: hidden",
    hide: (host: HTMLElement) => host.style.setProperty("visibility", "hidden"),
    show: (host: HTMLElement) => host.style.removeProperty("visibility"),
  },
];

describe("the board's own chrome on a board the host hides", () => {
  let host: HTMLElement;
  let modeler: Modeler;
  const keysAtWindow: string[] = [];
  const countKeyAtWindow = (event: KeyboardEvent) => keysAtWindow.push(event.key);

  beforeEach(async () => {
    host = document.createElement("div");
    const container = document.createElement("div");
    container.style.width = "1024px";
    container.style.height = "768px";
    host.appendChild(container);
    document.body.appendChild(host);
    modeler = new Modeler({ container });
    await modeler.importDSL(DSL);
    window.addEventListener("keydown", countKeyAtWindow);
  });

  afterEach(() => {
    window.removeEventListener("keydown", countKeyAtWindow);
    keysAtWindow.length = 0;
    modeler.destroy();
    host.remove();
  });

  function labelEditing(): EventStormingLabelEditing {
    return modeler.get<EventStormingLabelEditing>("eventStormingLabelEditing");
  }

  function shapeOfType(type: string): EventStormingShape {
    const shape = modeler
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isEventStormingShape(element) && element.eventStormingType === type);
    if (!shape) throw new Error(`no ${type} on the board`);
    return shape as unknown as EventStormingShape;
  }

  function arrow(): EventStormingConnection {
    const connection = modeler
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isEventStormingConnection(element));
    if (!connection) throw new Error("no arrow on the board");
    return connection as unknown as EventStormingConnection;
  }

  function openField(): HTMLElement {
    const field = host.querySelector<HTMLElement>(".event-storming-label-input");
    if (!field) throw new Error("no label editor open");
    expect(document.activeElement).toBe(field);
    return field;
  }

  function pressKey(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  /** Each key reaches the page untouched: not prevented and on to the window. */
  function expectLeftToPage(target: EventTarget, keys: readonly KeyboardEventInit[]): void {
    for (const init of keys) {
      const before = keysAtWindow.length;
      const name = `${init.ctrlKey ? "Ctrl+" : ""}${init.key}`;
      expect(pressKey(target, init).defaultPrevented, name).toBe(false);
      expect(keysAtWindow.length, `${name} at the window`).toBe(before + 1);
    }
  }

  function stickyCount(): number {
    return modeler.get<ElementRegistry>("elementRegistry").filter(isEventStormingShape).length;
  }

  it.each(hostHidings)(
    "the palette toolbar neither triggers an entry nor moves the focus once the host $how",
    ({ hide, show }) => {
      const create = host.querySelector<HTMLElement>(
        '.djs-palette .entry[data-action="create.event"]',
      )!;
      create.focus();
      const before = stickyCount();
      hide(host);
      expect(document.activeElement).toBe(create);

      expectLeftToPage(
        create,
        ["Enter", " ", "ArrowRight", "ArrowLeft", "Home", "End"].map((key) => ({ key })),
      );
      expect(stickyCount()).toBe(before);
      expect(document.activeElement).toBe(create);

      show(host);
      expect(pressKey(create, { key: "Enter" }).defaultPrevented).toBe(true);
      expect(stickyCount()).toBe(before + 1);
    },
  );

  it.each(hostHidings)(
    "the sticky editor neither saves nor closes once the host $how",
    ({ hide, show }) => {
      labelEditing().activate(shapeOfType("event"));
      const field = openField() as HTMLTextAreaElement;
      field.value = "Order Shipped";
      hide(host);

      expectLeftToPage(field, [
        { key: "Enter", ctrlKey: true },
        { key: "Escape" },
        { key: "ArrowDown" },
      ]);
      expect(field.isConnected).toBe(true);
      expect(modeler.exportDSL()).toContain("event Order Placed");

      show(host);
      expect(pressKey(field, { key: "Enter", ctrlKey: true }).defaultPrevented).toBe(true);
      expect(field.isConnected).toBe(false);
      expect(modeler.exportDSL()).toContain("event Order Shipped");
    },
  );

  it.each(hostHidings)(
    "the note editor neither saves, formats nor closes once the host $how",
    ({ hide, show }) => {
      labelEditing().activate(shapeOfType("note"));
      const editor = openField();
      hide(host);

      expectLeftToPage(editor, [
        { key: "Enter", ctrlKey: true },
        { key: "b", ctrlKey: true },
        { key: "Escape" },
      ]);
      expect(editor.isConnected).toBe(true);

      show(host);
      expect(pressKey(editor, { key: "Escape" }).defaultPrevented).toBe(true);
      expect(editor.isConnected).toBe(false);
    },
  );

  it.each(hostHidings)(
    "the arrow label editor neither saves nor closes once the host $how",
    ({ hide, show }) => {
      labelEditing().activateConnection(arrow());
      const field = openField() as HTMLInputElement;
      field.value = "always";
      hide(host);

      expectLeftToPage(field, [{ key: "Enter" }, { key: "Escape" }]);
      expect(field.isConnected).toBe(true);
      expect(arrow().linkLabel).toBeUndefined();

      show(host);
      expect(pressKey(field, { key: "Enter" }).defaultPrevented).toBe(true);
      expect(field.isConnected).toBe(false);
      expect(arrow().linkLabel).toBe("always");
    },
  );

  it.each(hostHidings)(
    "the colour picker stays open on Escape once the host $how",
    async ({ hide, show }) => {
      modeler
        .get<EventStormingColorPicker>("eventStormingColorPicker")
        .open(shapeOfType("event"), 200, 200);
      // The picker listens for Escape on the document from the next task on.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const picker = host.querySelector<HTMLElement>(".event-storming-color-picker")!;
      const swatch = picker.querySelector<HTMLButtonElement>("button")!;
      swatch.focus();
      hide(host);

      expectLeftToPage(swatch, [{ key: "Escape" }]);
      expect(picker.isConnected).toBe(true);

      show(host);
      pressKey(swatch, { key: "Escape" });
      expect(picker.isConnected).toBe(false);
    },
  );

  it.each(hostHidings)(
    "Enter on a swatch the browser turns into a click picks no colour once the host $how",
    async ({ hide, show }) => {
      const event = shapeOfType("event");
      modeler.get<EventStormingColorPicker>("eventStormingColorPicker").open(event, 200, 200);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const picker = host.querySelector<HTMLElement>(".event-storming-color-picker")!;
      const swatch = picker.querySelectorAll<HTMLButtonElement>("button")[1]!;
      swatch.focus();

      // A real key, which the browser turns into a click; the host hides the board before any frame.
      window.addEventListener("keydown", () => hide(host), { capture: true, once: true });
      await userEvent.keyboard("{Enter}");
      expect(event.color).toBeUndefined();
      expect(picker.isConnected).toBe(true);

      show(host);
      swatch.focus();
      await userEvent.keyboard("{Enter}");
      expect(event.color).toBeDefined();
      expect(picker.isConnected).toBe(false);
    },
  );

  it.each(hostHidings)(
    "the change type menu picks no type once the host $how",
    async ({ hide, show }) => {
      const popupMenu = modeler.get<PopupMenu>("popupMenu");
      popupMenu.open(
        shapeOfType("command") as unknown as Element,
        "event-storming-element-settings",
        {
          x: 200,
          y: 200,
        },
      );
      const focused = document.activeElement as HTMLElement;
      expect(focused.closest(".djs-popup")).not.toBeNull();
      // The menu selects its first entry once more after the first paint, as a user sees it.
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      // Arrow keys pick an entry other than the sticky's own type, which wears the check mark.
      while (host.querySelector(".djs-popup .entry.selected")?.textContent?.includes("✓")) {
        pressKey(focused, { key: "ArrowDown" });
        await Promise.resolve();
      }
      const before = modeler.exportDSL();
      hide(host);

      expectLeftToPage(focused, [{ key: "Enter" }]);
      expect(modeler.exportDSL()).toBe(before);
      expect(popupMenu.isOpen()).toBe(true);
      expect(document.activeElement).toBe(focused);

      show(host);
      expect(pressKey(focused, { key: "Enter" }).defaultPrevented).toBe(true);
      expect(modeler.exportDSL()).not.toContain("command Place Order");
    },
  );
});

const MOTION_DSL = `title Motion
event Order Placed [200, 300]
event Order Paid [440, 300]
note Remember the budget [320, 520]`;

type Chrome = "context pad" | "note toolbar" | "label suggestion" | "colour picker";

const CHROME: readonly Chrome[] = [
  "context pad",
  "note toolbar",
  "label suggestion",
  "colour picker",
];

/** The class the Miragon modeler shell sets on <html> for VS Code's workbench.reduceMotion. */
const SHELL_REDUCE_MOTION = "cd-shell-reduce-motion";

/**
 * The board's own canvas chrome under `prefers-reduced-motion: reduce` (guide §5.14, §7): no hover
 * fades and no movement. Without that wish the hovers fade in 150ms on `--cd-ease`.
 */
describe("the canvas chrome's motion", () => {
  let container: HTMLElement;
  let modeler: Modeler;

  beforeEach(async () => {
    container = document.createElement("div");
    document.body.append(container);
    modeler = new Modeler({ container, width: 1024, height: 768, fitOnImport: false });
    await modeler.importDSL(MOTION_DSL);
  });

  afterEach(async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    document.documentElement.classList.remove(SHELL_REDUCE_MOTION);
    modeler.destroy();
    container.remove();
  });

  function shapeLabelled(label: string): EventStormingShape {
    const shape = modeler
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isEventStormingShape(element) && element.eventStormingLabel === label);
    if (!shape) throw new Error(`no ${label} on the board`);
    return shape as unknown as EventStormingShape;
  }

  function labelEditing(): EventStormingLabelEditing {
    return modeler.get<EventStormingLabelEditing>("eventStormingLabelEditing");
  }

  /** Opens the chrome and gives the element whose hover would move. */
  function open(chrome: Chrome): HTMLElement {
    switch (chrome) {
      case "context pad":
        modeler
          .get<ContextPad>("contextPad")
          .open(shapeLabelled("Order Paid") as unknown as Element);
        return shown(".djs-context-pad .entry.event-storming-cp-entry");
      case "note toolbar":
        labelEditing().activate(shapeLabelled("Remember the budget"));
        return shown(".event-storming-note-toolbar button");
      case "label suggestion": {
        labelEditing().activate(shapeLabelled("Order Paid"));
        const field = shown<HTMLTextAreaElement>(".event-storming-label-input");
        field.value = "Order";
        field.dispatchEvent(new Event("input"));
        return shown(".event-storming-label-suggestion");
      }
      case "colour picker":
        modeler
          .get<EventStormingColorPicker>("eventStormingColorPicker")
          .open(shapeLabelled("Order Paid"), 200, 200);
        return shown(".event-storming-cp-swatch");
    }
  }

  function shown<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = container.querySelector<T>(selector);
    if (!element) throw new Error(`nothing shows ${selector}`);
    return element;
  }

  async function reduceMotion(): Promise<void> {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
  }

  /** The items of a computed list value, split at the commas outside parentheses. */
  function listed(value: string): Set<string> {
    return new Set(value.split(/,\s*(?![^()]*\))/));
  }

  it.each(CHROME)("fades the %s's hover in 150ms on --cd-ease", (chrome) => {
    const style = getComputedStyle(open(chrome));

    expect(listed(style.transitionDuration)).toEqual(new Set(["0.15s"]));
    expect(listed(style.transitionTimingFunction)).toEqual(
      new Set(["cubic-bezier(0.4, 0, 0.2, 1)"]),
    );
  });

  it.each(CHROME)("switches the %s's transitions off under reduced motion", async (chrome) => {
    const element = open(chrome);
    await reduceMotion();

    const style = getComputedStyle(element);
    expect([style.transitionProperty, style.transitionDuration]).toEqual(["none", "0s"]);
  });

  it("grows a hovered colour swatch, and keeps it still under reduced motion", async () => {
    const swatch = open("colour picker");
    await userEvent.hover(swatch);
    await vi.waitFor(() =>
      expect(getComputedStyle(swatch).transform).toBe("matrix(1.1, 0, 0, 1.1, 0, 0)"),
    );
    await userEvent.unhover(swatch);

    await reduceMotion();
    await userEvent.hover(swatch);
    expect(swatch.matches(":hover")).toBe(true);
    expect(getComputedStyle(swatch).transform).toBe("none");
  });

  // The host asks for it although the OS does not: VS Code's workbench.reduceMotion, which the
  // shell only shortens the transitions for, so a swatch would still jump to its grown size.
  it.each(CHROME)(
    "switches the %s's transitions off when the shell asks for reduced motion",
    (chrome) => {
      const element = open(chrome);
      document.documentElement.classList.add(SHELL_REDUCE_MOTION);

      const style = getComputedStyle(element);
      expect([style.transitionProperty, style.transitionDuration]).toEqual(["none", "0s"]);
    },
  );

  it("keeps a hovered colour swatch still when the shell asks for reduced motion", async () => {
    const swatch = open("colour picker");
    document.documentElement.classList.add(SHELL_REDUCE_MOTION);
    await userEvent.hover(swatch);
    expect(swatch.matches(":hover")).toBe(true);
    expect(getComputedStyle(swatch).transform).toBe("none");
  });
});
