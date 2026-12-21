import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import {
  type BlockId,
  type CanvasDocument,
  type NotesScope,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { parseText, serializeText } from "@miragon/business-model-canvas-dsl";
import {
  createCollaborativeModeler,
  type CollaborativeDiagram,
  type StickyShape,
} from "../../src/index.js";
import type { HostLauncher } from "../../src/host-launcher/index.js";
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

describe("the context pad", () => {
  type Entries = Record<string, { action: { click: (event: Event) => void } }>;
  const entriesOf = (id: string): Entries =>
    (
      service<{ getEntries(target: unknown): Entries }>("contextPad") as unknown as {
        _getProviders(): Array<{ getContextPadEntries?(element: unknown): Entries }>;
      }
    )
      ._getProviders()
      .reduce<Entries>(
        (all, provider) => ({ ...all, ...provider.getContextPadEntries?.(sticky(id)) }),
        {},
      );

  it("offers add, edit, colour and delete on a sticky, and nothing under the lock", () => {
    expect(Object.keys(entriesOf("pay"))).toEqual([
      "append.sticky",
      "edit-text",
      "color",
      "delete",
    ]);
    service<{ setReadOnly(readOnly: boolean): void }>("readOnly").setReadOnly(true);
    expect(entriesOf("pay")).toEqual({});
  });

  it("opens the notes of a sticky once a host shows notes, with a new note when it has none", () => {
    const opened: Array<[NotesScope, boolean]> = [];
    service<HostLauncher>("hostLauncher").registerNotes((scope, addNote) =>
      opened.push([scope, addNote]),
    );
    expect(Object.keys(entriesOf("pay"))).toEqual([
      "append.sticky",
      "edit-text",
      "color",
      "notes",
      "delete",
    ]);
    entriesOf("pay")["notes"]!.action.click(new MouseEvent("click"));
    expect(opened).toEqual([[{ kind: "sticky", id: "pay" }, true]]);
  });

  it("adds a sticky after the last one of a full row in its own block, not the one below", async () => {
    await modeler.importText(
      canvasText({ "key-activities": ["build", "run"], "key-resources": ["code"] }),
    );
    entriesOf("run")["append.sticky"]!.action.click(new MouseEvent("click"));
    expect(placed()["key-activities"]).toEqual(["build", "run", expect.any(String)]);
    expect(placed()["key-resources"]).toEqual(["code"]);
  });

  it("adds a sticky right after this one, in the same block, as one undo step", () => {
    entriesOf("order")["append.sticky"]!.action.click(new MouseEvent("click"));
    expect(placed()["value-propositions"]).toEqual(["order", expect.any(String), "pay", "ship"]);
    service<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(orders);
  });
});
