import { afterEach, describe, expect, it } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import { Modeler } from "../../src/index.js";
import type EvolutionGrid from "../../src/draw/EvolutionGrid.js";
import { SNAP_TOLERANCE_SCREEN_PX } from "../../src/snapping/StageSnapping.js";
import "../../src/assets/wardley.css";
import { TEA_SHOP, type LinkHandlers } from "./support/tea-shop-chrome.js";

let container: HTMLElement | undefined;
let modeler: Modeler | undefined;

function mount(width = 1024, height = 768, links: LinkHandlers = {}): Modeler {
  container = document.createElement("div");
  document.body.appendChild(container);
  // The viewer sizes its container from these options (default 100%), not from inline styles.
  modeler = new Modeler({ container, width, height, ...links });
  return modeler;
}

afterEach(() => {
  modeler?.destroy();
  container?.remove();
  modeler = undefined;
  container = undefined;
});

describe("stage snapping", () => {
  it("uses a screen-pixel tolerance at zoom 3", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const canvas = target.get<Canvas>("canvas");
    const eventBus = target.get<EventBus>("eventBus");
    const grid = target.get<EvolutionGrid>("evolutionGrid");
    canvas.zoom(3);
    const boundaryX = grid.toCanvas({ evolution: grid.getBoundaries()[2], visibility: 0.5 }).x;

    const snappedX = (diagramOffset: number): number => {
      let seen = Number.NaN;
      const capture = (event: unknown) => {
        const moveEvent = event as { x: number; stopPropagation(): void };
        seen = moveEvent.x;
        moveEvent.stopPropagation();
      };
      eventBus.on("resize.move", 1400, capture);
      eventBus.fire("resize.move", { x: boundaryX + diagramOffset, dx: 0, context: {} });
      eventBus.off("resize.move", capture);
      return seen;
    };

    const toleranceInDiagramUnits = SNAP_TOLERANCE_SCREEN_PX / 3;
    expect(snappedX(toleranceInDiagramUnits * 0.8)).toBeCloseTo(boundaryX, 5);
    // 6 diagram px are 18 screen px at zoom 3 — far outside the 8 screen-px zone.
    expect(snappedX(6)).toBeCloseTo(boundaryX + 6, 5);
  });
});
