import "diagram-js/assets/diagram-js.css";

import type { FreeAreaInsets } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import ContextPadModule from "diagram-js/lib/features/context-pad";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import { afterEach, describe, expect, it } from "vitest";
import { ContextPadPlacement } from "../../src/index.js";
import { diagramWith } from "../diagram.js";

const HOST = { width: 600, height: 400 };
const INSETS: FreeAreaInsets = { top: 80, right: 24, bottom: 60, left: 24 };
const PAD = { width: 90, height: 120 };

/** A canvas of 600 × 400 with one shape of 100 × 60 at `at`, selected, so its pad is open. */
async function padOf(at: { x: number; y: number }, config?: object): Promise<DOMRect> {
  const diagram = diagramWith(ContextPadModule, {
    __init__: ["contextPadPlacement"],
    contextPadPlacement: ["type", ContextPadPlacement],
    "config.contextPadPlacement": ["value", config],
  });
  const container = diagram.get<Canvas>("canvas").getContainer();
  container.parentElement!.style.cssText = `position: fixed; inset: 0 auto auto 0; width: ${HOST.width}px; height: ${HOST.height}px;`;
  diagram.get<ContextPad>("contextPad").registerProvider({
    getContextPadEntries: () => ({
      delete: {
        html: `<div class="entry" style="width: ${PAD.width}px; height: ${PAD.height}px"></div>`,
        action: () => undefined,
      },
    }),
  });
  const canvas = diagram.get<Canvas>("canvas");
  canvas.resized();
  canvas.viewbox({ x: 0, y: 0, ...HOST });
  const shape = canvas.addShape(
    diagram.get<ElementFactory>("elementFactory").createShape({ ...at, width: 100, height: 60 }),
  ) as Shape;
  diagram.get<Selection>("selection").select(shape);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return container.querySelector(".djs-context-pad")!.getBoundingClientRect();
}

describe("ContextPadPlacement", () => {
  afterEach(() => document.body.replaceChildren());

  it("leaves a pad that fits where diagram-js puts it", async () => {
    const pad = await padOf({ x: 100, y: 100 }, { freeArea: { insets: () => INSETS } });
    expect(pad.left).toBeCloseTo(208, 0);
    expect(pad.top).toBeCloseTo(100, 0);
  });

  it("flips at the right edge of the free area and moves up at its lower one", async () => {
    const pad = await padOf({ x: 450, y: 330 }, { freeArea: { insets: () => INSETS } });
    expect(pad.right).toBeCloseTo(450 - 8, 0);
    expect(pad.bottom).toBeCloseTo(HOST.height - INSETS.bottom, 0);
  });

  it("keeps inside the container where the host names no free area", async () => {
    const pad = await padOf({ x: 100, y: 330 });
    expect(pad.left).toBeCloseTo(208, 0);
    expect(pad.bottom).toBeCloseTo(HOST.height, 0);
  });
});
