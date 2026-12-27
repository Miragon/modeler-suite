import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import {
  BLOCK_HEADING_HEIGHT,
  BLOCK_PADDING,
  BusinessModelCanvas,
  type BlockId,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { parseText } from "@miragon/business-model-canvas-dsl";
import {
  createCollaborativeModeler,
  type CollaborativeDiagram,
  type StickyFactory,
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
const blockRect = (blockId: string) =>
  BusinessModelCanvas.of(parseText(modeler.exportText()).document)
    .layout()
    .blocks.find((block) => block.blockId === blockId)!.rect;

/** The ids of each block's stickies, in order. */
const placed = (): Partial<Record<BlockId, string[]>> =>
  Object.fromEntries(
    parseText(modeler.exportText()).document.blocks.map((block) => [
      block.blockId,
      block.items.map((item) => item.id),
    ]),
  );

const stickyIn = (id: string): Sticky | undefined =>
  BusinessModelCanvas.of(parseText(modeler.exportText()).document).sticky(id)?.sticky;
function moveCentreTo(id: string, point: { x: number; y: number }): void {
  const shape = sticky(id);
  const delta = {
    x: point.x - (shape.x + shape.width / 2),
    y: point.y - (shape.y + shape.height / 2),
  };
  service<Modeling>("modeling").moveElements([shape], delta);
}

describe("dropping a sticky", () => {
  it("lands in the block under its centre, at the slot there, as one undo step", () => {
    const partners = blockRect("key-partners");
    moveCentreTo("pay", { x: partners.x + 40, y: partners.y + 100 });
    expect(placed()).toEqual({
      "customer-segments": ["shoppers"],
      "value-propositions": ["order", "ship"],
      "key-partners": ["pay"],
    });
    expect(sticky("pay")).toMatchObject({
      x: partners.x + BLOCK_PADDING,
      y: partners.y + BLOCK_HEADING_HEIGHT,
    });
    expect(sticky("ship").y).toBe(sticky("order").y);
    service<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(orders);
    expect(sticky("ship").y).toBeGreaterThan(sticky("order").y);
  });

  it("takes the slot before the sticky whose left half it covers", () => {
    const order = sticky("order");
    moveCentreTo("ship", { x: order.x + 10, y: order.y + 10 });
    expect(placed()["value-propositions"]).toEqual(["ship", "order", "pay"]);
  });

  it("forward in its own block takes the slot before the sticky whose left half it covers", () => {
    const ship = sticky("ship");
    moveCentreTo("order", { x: ship.x + 10, y: ship.y + 10 });
    expect(placed()["value-propositions"]).toEqual(["pay", "order", "ship"]);
  });

  it("nudged a little stays where it is", () => {
    const order = sticky("order");
    moveCentreTo("order", { x: order.x + order.width / 2 + 10, y: order.y + order.height / 2 });
    expect(modeler.exportText()).toBe(orders);
  });

  it("outside the canvas lands in the nearest block", () => {
    moveCentreTo("pay", { x: 99_999, y: 99_999 });
    expect(placed()["revenue-streams"]).toEqual(["pay"]);
  });

  it("a new sticky has no colour", () => {
    const segments = blockRect("customer-segments");
    const created = service<StickyFactory>("stickyFactory").createNew("Retailers");
    const root = service<Canvas>("canvas").getRootElement() as Shape;
    service<Modeling>("modeling").createShape(
      created,
      { x: segments.x + 60, y: segments.y + 200 },
      root,
    );
    expect(stickyIn(created.id)).toMatchObject({ text: "Retailers" });
    expect(stickyIn(created.id)!.color).toBeUndefined();
  });

  it("a deleted sticky leaves the document, its block stays", () => {
    service<Modeling>("modeling").removeElements([sticky("shoppers")]);
    expect(placed()["customer-segments"]).toEqual([]);
  });
});
