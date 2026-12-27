import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import {
  type BlockId,
  type CanvasDocument,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { parseText, serializeText } from "@miragon/business-model-canvas-dsl";
import {
  createCollaborativeModeler,
  type CanvasModeling,
  type CollaborativeDiagram,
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
/** The ids of each block's stickies, in order. */
const placed = (): Partial<Record<BlockId, string[]>> =>
  Object.fromEntries(
    parseText(modeler.exportText()).document.blocks.map((block) => [
      block.blockId,
      block.items.map((item) => item.id),
    ]),
  );

/** A canvas of blocks, a sticky an id (its text the id capitalised) or a sticky's fields. */
function canvasText(blocks: Partial<Record<BlockId, (string | Partial<Sticky>)[]>>): string {
  const sticky = (entry: string | Partial<Sticky>): Sticky => {
    const fields = typeof entry === "string" ? { id: entry } : entry;
    const id = fields.id!;
    return { text: id[0]!.toUpperCase() + id.slice(1), attributes: [], notes: [], ...fields, id };
  };
  const document: CanvasDocument = {
    header: [],
    notes: [],
    extras: [],
    blocks: Object.entries(blocks).map(([blockId, items]) => ({
      blockId: blockId as BlockId,
      items: items!.map(sticky),
      notes: [],
      attributes: [],
    })),
  };
  return serializeText(document);
}

describe("moving a sticky by key", () => {
  it("follows the blocks as the canvas shows them, not their order in the file", async () => {
    await modeler.importText(canvasText({ "key-activities": ["build"], channels: ["fair"] }));
    service<CanvasModeling>("canvasModeling").moveByKey("build", "right");
    expect(placed()["value-propositions"]).toEqual(["build"]);
    service<CanvasModeling>("canvasModeling").moveByKey("fair", "left");
    expect(placed()["value-propositions"]).toEqual(["build", "fair"]);
  });

  it("moves into the block below at the edge of a stacked block with Alt+↓", async () => {
    await modeler.importText(
      canvasText({ "key-activities": ["build"], "key-resources": ["code"] }),
    );
    service<CanvasModeling>("canvasModeling").moveByKey("build", "down");
    expect(placed()["key-resources"]).toEqual(["build", "code"]);
  });
});
