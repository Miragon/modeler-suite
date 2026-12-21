import { afterEach, expect, test } from "vitest";
import { Modeler } from "@miragon/context-maps-renderer";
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

function canvasSvg(modeler: Modeler): SVGSVGElement {
  return modeler.container.querySelector<SVGSVGElement>(".djs-container > svg")!;
}

test("the SVG export takes the canvas, also when a palette icon comes first", () => {
  const modeler = mountModeler();
  try {
    const container = modeler.container.querySelector(".djs-container")!;
    const palette = container.querySelector(".djs-palette")!;
    container.insertBefore(palette, canvasSvg(modeler));
    canvasSvg(modeler).setAttribute("role", "application");
    canvasSvg(modeler).setAttribute("aria-label", "Context map");

    const { svg } = modeler.saveSVG();
    expect(svg).toContain('data-element-id="ctx_cfp"');
    expect(svg).not.toMatch(/<svg[^>]*(tabindex|role=|aria-label)/);
  } finally {
    modeler.destroy();
  }
});
