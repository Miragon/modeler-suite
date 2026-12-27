import { afterEach, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { Modeler, cmConnectHandlesModule } from "@miragon/context-maps-renderer";
import { emptyDocument, type CmDocument } from "@miragon/context-maps-schema-model";
import { draft, type Draft } from "./support/draft";

/**
 * The keyboard acts only while the canvas itself has the focus (diagram-js 15's rule), so every
 * pointer action that leaves the focus elsewhere and opens nothing hands it back to the canvas.
 * No modeler shell here: hosts that embed the renderer without it must get the same.
 */

const wrappers: HTMLElement[] = [];

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.remove();
});

function mapDocument(): Draft<CmDocument> {
  const doc = draft(emptyDocument("m"));
  doc.contexts = [
    { id: "a", label: "A", position: { x: 100, y: 200 }, size: { width: 200, height: 110 } },
    { id: "b", label: "B", position: { x: 600, y: 200 }, size: { width: 200, height: 110 } },
  ];
  doc.relationships = [{ id: "r", from: "a", to: "b", pattern: "customer-supplier" }];
  return doc;
}

interface Mounted {
  modeler: Modeler;
  wrapper: HTMLElement;
  container: HTMLElement;
  svg: SVGSVGElement;
  /** Page text beside the canvas, the kind of host content a click moves the focus away to. */
  text: HTMLElement;
}

function mount(additionalModules: (typeof cmConnectHandlesModule)[] = []): Mounted {
  const wrapper = document.createElement("div");
  wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:700px";
  const text = document.createElement("p");
  text.textContent = "Host text";
  text.style.cssText = "margin:0;height:40px";
  const container = document.createElement("div");
  container.style.cssText = "width:900px;height:640px";
  wrapper.append(text, container);
  document.body.appendChild(wrapper);
  wrappers.push(wrapper);
  const modeler = new Modeler({ container, additionalModules });
  modeler.importDocument(mapDocument());
  const svg = container.querySelector<SVGSVGElement>(".djs-container > svg")!;
  return { modeler, wrapper, container, svg, text };
}

function select(modeler: Modeler, id: string): void {
  const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
  modeler.get<{ select(element: unknown): void }>("selection").select(registry.get(id));
}

function exists(modeler: Modeler, id: string): boolean {
  return modeler.get<{ get(id: string): unknown }>("elementRegistry").get(id) !== undefined;
}

/** A click with no pointer behind it, the one Enter or Space on a focused entry sends. */
function keyboardClick(entry: HTMLElement): void {
  entry.tabIndex = 0;
  entry.focus();
  entry.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
}

function padEntry(container: HTMLElement, action: string): HTMLElement {
  const entry = container.querySelector<HTMLElement>(
    `.djs-context-pad.open [data-action="${action}"]`,
  );
  expect(entry, `pad entry "${action}"`).not.toBeNull();
  return entry!;
}

function paletteEntry(container: HTMLElement, action: string): HTMLElement {
  return container.querySelector<HTMLElement>(`.djs-palette [data-action="${action}"]`)!;
}

/** Past diagram-js' scheduled pad and popup updates. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 50));
}

test("a pointer on the palette hands the keys to the canvas", async () => {
  const { modeler, container, svg } = mount();
  try {
    select(modeler, "a");
    await userEvent.click(paletteEntry(container, "lasso-tool"));
    expect(document.activeElement).toBe(svg);
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{Delete}");
    expect(exists(modeler, "a")).toBe(false);

    await userEvent.click(paletteEntry(container, "context.core"));
    expect(document.activeElement).toBe(svg);
    await userEvent.click(svg, { position: { x: 450, y: 520 } });
    expect(modeler.exportDocument().contexts).toHaveLength(2);
    expect(document.activeElement).toBe(svg);
    await userEvent.keyboard("{Delete}");
    expect(modeler.exportDocument().contexts.map((context) => context.id)).toEqual(["b"]);
  } finally {
    modeler.destroy();
  }
});

test("Enter or Space on a focused tool entry leave the focus on the entry", () => {
  const { modeler, container } = mount();
  try {
    const lasso = paletteEntry(container, "lasso-tool");
    keyboardClick(lasso);
    expect(document.activeElement).toBe(lasso);
  } finally {
    modeler.destroy();
  }
});

test("Enter or Space on an entry that goes away with its action hand the keys to the canvas", async () => {
  const { modeler, container, svg } = mount();
  try {
    select(modeler, "b");
    await settle();
    keyboardClick(padEntry(container, "delete"));
    expect(exists(modeler, "b")).toBe(false);
    expect(document.activeElement).toBe(svg);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(exists(modeler, "b")).toBe(true);
  } finally {
    modeler.destroy();
  }
});

test("pad entries that open nothing hand the keys to the canvas", async () => {
  const { modeler, container, svg } = mount();
  try {
    select(modeler, "r");
    await settle();
    await userEvent.click(padEntry(container, "swap-ends"));
    expect(document.activeElement).toBe(svg);
    expect(modeler.exportDocument().relationships[0]?.from).toBe("b");
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(modeler.exportDocument().relationships[0]?.from).toBe("a");

    select(modeler, "b");
    await settle();
    await userEvent.click(padEntry(container, "delete"));
    expect(exists(modeler, "b")).toBe(false);
    expect(document.activeElement).toBe(svg);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(exists(modeler, "b")).toBe(true);

    select(modeler, "a");
    await settle();
    await userEvent.click(padEntry(container, "connect"));
    expect(document.activeElement).toBe(svg);
    await userEvent.keyboard("{Escape}");
  } finally {
    modeler.destroy();
  }
});

test("pad entries that open a menu, an editor or a prompt keep the focus there", async () => {
  const { modeler, container } = mount();
  try {
    const opened: Record<string, string> = {
      pattern: ".djs-popup",
      "edit-label": ".djs-direct-editing-parent",
      description: ".cm-pad-prompt",
    };
    for (const [action, selector] of Object.entries(opened)) {
      select(modeler, "r");
      await settle();
      await userEvent.click(padEntry(container, action));
      await settle();
      expect(document.activeElement?.closest(selector), action).not.toBeNull();
      await userEvent.keyboard("{Escape}");
      await settle();
    }

    select(modeler, "a");
    await settle();
    await userEvent.click(padEntry(container, "append-context"));
    await settle();
    expect(document.activeElement?.closest(".djs-popup")).not.toBeNull();
  } finally {
    modeler.destroy();
  }
});

test("a press on a connect handle hands the keys to the canvas", async () => {
  const { modeler, container, svg, text } = mount([cmConnectHandlesModule]);
  try {
    svg.focus();
    await userEvent.click(text);
    select(modeler, "a");
    expect(document.activeElement).toBe(document.body);

    const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
    const canvas = modeler.get<{ getGraphics(element: unknown): SVGElement }>("canvas");
    const eventBus = modeler.get<{ createEvent(data: unknown): Event }>("eventBus");
    const dragging = modeler.get<{
      hover(event: Event): void;
      move(event: Event): void;
      end(): void;
    }>("dragging");
    // The rules allow one relationship per pair of contexts.
    modeler
      .get<{ removeElements(elements: unknown[]): void }>("modeling")
      .removeElements([registry.get("r")]);
    const target = registry.get("b");
    const handle = container.querySelector<HTMLElement>('.cm-connect-handle[data-side="right"]')!;
    handle.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 340, clientY: 295 }),
    );
    dragging.move(eventBus.createEvent({ x: 500, y: 255, clientX: 500, clientY: 295 }));
    dragging.hover(eventBus.createEvent({ element: target, gfx: canvas.getGraphics(target) }));
    dragging.move(eventBus.createEvent({ x: 700, y: 255, clientX: 700, clientY: 295 }));
    dragging.end();
    expect(modeler.exportDocument().relationships).toMatchObject([{ from: "a", to: "b" }]);
    expect(document.activeElement).toBe(svg);

    await userEvent.keyboard("{Control>}z{/Control}");
    expect(modeler.exportDocument().relationships).toEqual([]);
  } finally {
    modeler.destroy();
  }
});
