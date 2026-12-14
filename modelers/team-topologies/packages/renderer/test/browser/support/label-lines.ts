import { expect } from "vitest";
import { Modeler } from "@miragon/team-topologies-renderer";
import type { TtDocument } from "@miragon/team-topologies-schema-model";

const SUB_PIXEL = 0.5;

/** 133 characters of ordinary mixed-case prose, several lines in a 200 wide annotation. */
export const LONG_ANNOTATION_TEXT =
  "The platform group also looks after the internal tooling and decides with each team when a shared service is ready to be handed over.";

/** A modeler in a 900 × 640 host with `document` imported; `destroy` removes both. */
export function renderedModeler(document: TtDocument): { modeler: Modeler; destroy(): void } {
  const container = window.document.createElement("div");
  container.style.width = "900px";
  container.style.height = "640px";
  window.document.body.appendChild(container);
  const modeler = new Modeler({ container });
  modeler.importDocument(document);
  return {
    modeler,
    destroy() {
      modeler.destroy();
      container.remove();
    },
  };
}

/** The `<text>` lines the renderer drew for the element's label. */
export function drawnLabelLines(modeler: Modeler, elementId: string): SVGTextElement[] {
  const registry = modeler.get<{ getGraphics(id: string): SVGElement }>("elementRegistry");
  return [...registry.getGraphics(elementId).querySelectorAll<SVGTextElement>(".djs-visual text")];
}

/** The width the label's own typography gives `text`, measured by the SVG, not by the renderer. */
function drawnWidth(styleOf: SVGTextElement, text: string): number {
  const probe = styleOf.cloneNode() as SVGTextElement;
  probe.textContent = text;
  styleOf.parentNode?.appendChild(probe);
  const width = probe.getComputedTextLength();
  probe.remove();
  return width;
}

/** Like a text box: no line runs past the text area, and every line breaks only when its next word no longer fits. */
export function expectFilledLikeATextBox(lines: SVGTextElement[], textAreaWidth: number): void {
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines) {
    expect(line.getComputedTextLength()).toBeLessThanOrEqual(textAreaWidth + SUB_PIXEL);
  }
  lines.slice(0, -1).forEach((line, index) => {
    const nextWord = (lines[index + 1].textContent ?? "").split(" ")[0];
    const withNextWord = drawnWidth(line, `${line.textContent} ${nextWord}`);
    expect(withNextWord).toBeGreaterThan(textAreaWidth);
  });
}
