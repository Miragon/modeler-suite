import { afterEach, expect, test } from "vitest";
import { Modeler, hoverTipFor } from "@miragon/context-maps-renderer";
import { parseDocumentText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

test("hovering an element shows its own data in a tooltip inside the canvas", () => {
  const wrapper = document.createElement("div");
  wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:640px";
  const container = document.createElement("div");
  wrapper.append(container);
  document.body.append(wrapper);
  const modeler = new Modeler({ container });
  cleanups.push(() => {
    modeler.destroy();
    wrapper.remove();
  });
  modeler.importDocument(SAMPLE_DOCUMENT);
  const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
  const eventBus = modeler.get<{ fire(event: string, payload: unknown): void }>("eventBus");

  const tooltip = container.querySelector<HTMLElement>(".djs-container > .cm-hover-tooltip")!;
  expect(tooltip.hidden).toBe(true);
  eventBus.fire("element.hover", {
    element: registry.get("ctx_cfp"),
    originalEvent: new MouseEvent("mouseover", { clientX: 200, clientY: 200 }),
  });
  expect(tooltip.hidden).toBe(false);
  expect(tooltip.textContent).toContain("CfP Management");
  expect(tooltip.textContent).toContain("Team: Program Team");
  eventBus.fire("element.out", { element: registry.get("ctx_cfp") });
  expect(tooltip.hidden).toBe(true);

  expect(hoverTipFor(registry.get("rel_submission_evaluation"))).toEqual({
    title: "Upstream-Downstream · submissions API",
    body: "RESTful HTTP",
  });
});
