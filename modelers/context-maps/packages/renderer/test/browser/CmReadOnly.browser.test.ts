import { afterEach, expect, test } from "vitest";
import { Modeler } from "@miragon/context-maps-renderer";
import type { CmContext, CmLabelEditing, CmReadOnly } from "@miragon/context-maps-renderer";
import { parseDocumentText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

const wrappers: HTMLElement[] = [];

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.remove();
});

function mountModeler(options: ConstructorParameters<typeof Modeler>[0] = {}): Modeler {
  const wrapper = document.createElement("div");
  wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:640px";
  const container = document.createElement("div");
  wrapper.append(container);
  document.body.appendChild(wrapper);
  wrappers.push(wrapper);
  const modeler = new Modeler({ container, ...options });
  modeler.importDocument(SAMPLE_DOCUMENT);
  return modeler;
}

function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function canvasSvg(modeler: Modeler): SVGSVGElement {
  return modeler.container.querySelector<SVGSVGElement>(".djs-container > svg")!;
}

interface SelectionLike {
  get(): Array<{ id: string }>;
  select(elements: unknown): void;
}

test("the read-only lock leaves no context pad, move, delete or label editor", () => {
  const modeler = mountModeler();
  try {
    const lock = modeler.get<CmReadOnly>("cmReadOnly");
    const registry = modeler.get<{ get(id: string): CmContext }>("elementRegistry");
    const selection = modeler.get<SelectionLike>("selection");
    const rules = modeler.get<{ allowed(action: string, context: unknown): unknown }>("rules");
    const context = registry.get("ctx_cfp");

    lock.setReadOnly(true);
    selection.select(context);
    expect(modeler.container.querySelectorAll(".djs-context-pad .entry")).toHaveLength(0);
    expect(rules.allowed("elements.move", { shapes: [context], delta: { x: 40, y: 0 } })).toBe(
      false,
    );
    press(canvasSvg(modeler), { key: "Delete" });
    expect(registry.get("ctx_cfp")).toBeDefined();
    modeler.get<CmLabelEditing>("cmLabelEditing").activate(context);
    expect(modeler.get<CmLabelEditing>("cmLabelEditing").openEdit()).toBeUndefined();
    expect(press(canvasSvg(modeler), { key: "a", metaKey: true }).defaultPrevented).toBe(true);

    const title = modeler.exportDocument().title;
    modeler.setMeta({ title: "Renamed on a locked canvas" });
    expect(modeler.exportDocument().title).toBe(title);

    lock.setReadOnly(false);
    selection.select(context);
    expect(modeler.container.querySelectorAll(".djs-context-pad .entry").length).toBeGreaterThan(0);
  } finally {
    modeler.destroy();
  }
});
