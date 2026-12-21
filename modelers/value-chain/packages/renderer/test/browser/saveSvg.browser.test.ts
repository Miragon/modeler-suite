import { afterEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import {
  createCollaborativeModeler,
  type CollaborativeValueChainModeler,
} from "../../src/index.js";
import "../../src/assets/value-chain.css";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

describe("saveSVG", () => {
  const PORTER = valueChainNotation.exampleText;

  const mounted: CollaborativeValueChainModeler[] = [];

  function mount(): CollaborativeValueChainModeler {
    const modeler = createCollaborativeModeler();
    modeler.attachTo(attachedHost());
    mounted.push(modeler);
    return modeler;
  }

  afterEach(() => {
    for (const modeler of mounted.splice(0)) modeler.destroy();
  });

  it("exports the canvas, not an <svg> a host put in front of it, without its live attributes", async () => {
    const modeler = mount();
    await modeler.importText(PORTER);
    const container = modeler.diagram.get<Canvas>("canvas").getContainer();
    // What a host chrome does: the palette, with its icon <svg>s, in front of the canvas.
    const palette = document.createElement("div");
    palette.innerHTML = '<svg class="palette-icon"><path d="M0 0h1"/></svg>';
    container.prepend(palette);
    const canvasSvg = container.querySelector(":scope > svg")!;
    canvasSvg.setAttribute("role", "application");
    canvasSvg.setAttribute("aria-label", "Value chain diagram");

    const { svg } = modeler.diagram.saveSVG();

    expect(svg).toContain("Operations");
    expect(svg).not.toContain("palette-icon");
    expect(svg).not.toMatch(/ (tabindex|role|aria-label)=/);
  });
});
