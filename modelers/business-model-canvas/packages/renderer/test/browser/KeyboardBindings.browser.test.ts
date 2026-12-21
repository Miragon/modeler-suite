import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { type BlockId } from "@miragon/business-model-canvas-schema-model";
import { parseText } from "@miragon/business-model-canvas-dsl";
import {
  createCollaborativeModeler,
  type CollaborativeDiagram,
  type StickyShape,
} from "../../src/index.js";
import orders from "./fixtures/orders.bmc?raw";

let modeler: CollaborativeDiagram;
let host: HTMLElement;

beforeEach(async () => {
  modeler = createCollaborativeModeler();
  host = attachedHost();
  modeler.attachTo(host);
  await modeler.importText(orders);
});

afterEach(() => {
  modeler.destroy();
  host.parentElement?.remove();
});

const service = <T>(name: string): T => modeler.diagram.get<T>(name);
const sticky = (id: string) => service<ElementRegistry>("elementRegistry").get(id) as StickyShape;
/** The ids of each block's stickies, in order. */
const placed = (): Partial<Record<BlockId, string[]>> =>
  Object.fromEntries(
    parseText(modeler.exportText()).document.blocks.map((block) => [
      block.blockId,
      block.items.map((item) => item.id),
    ]),
  );

describe("the keyboard", () => {
  const altArrow = (key: string) => {
    service<Selection>("selection").select(sticky("pay"));
    const svg = service<Canvas>("canvas").getContainer().querySelector("svg")!;
    svg.focus();
    svg.dispatchEvent(
      new KeyboardEvent("keydown", { key, altKey: true, bubbles: true, cancelable: true }),
    );
  };

  it("moves a sticky up within its block with Alt+↑", () => {
    altArrow("ArrowUp");
    expect(placed()["value-propositions"]).toEqual(["pay", "order", "ship"]);
  });

  it("moves a sticky to the end of the block beside it with Alt+→", () => {
    altArrow("ArrowRight");
    expect(placed()["customer-relationships"]).toEqual(["pay"]);
  });

  it("moves nothing on a locked canvas", () => {
    service<{ setReadOnly(readOnly: boolean): void }>("readOnly").setReadOnly(true);
    altArrow("ArrowUp");
    expect(modeler.exportText()).toBe(orders);
  });
});
