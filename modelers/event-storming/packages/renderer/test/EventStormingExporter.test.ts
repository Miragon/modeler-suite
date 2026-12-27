import { describe, it, expect } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { EventStormingBoard } from "@miragon/event-storming-schema-model";
import EventStormingImporter from "../src/io/EventStormingImporter.js";
import EventStormingExporter from "../src/io/EventStormingExporter.js";
import EventStormingElementFactory from "../src/elements/EventStormingElementFactory.js";
import type BoardBounds from "../src/board-bounds/BoardBounds.js";
import type { EventStormingShape } from "../src/model/index.js";
import { NoteBox } from "../src/draw/index.js";
import { ROOT_ID } from "../src/io/index.js";

/** Importer + exporter over the same shape store — the mock factory returns plain attrs. */
function ioHarness() {
  const shapes: EventStormingShape[] = [];
  let root: Record<string, unknown> | undefined;
  const rawFactory = {
    createShape: (attrs: Record<string, unknown>) => attrs,
    createConnection: (attrs: Record<string, unknown>) => attrs,
    createRoot: (attrs: Record<string, unknown>) => attrs,
  } as unknown as ElementFactory;
  const canvas = {
    getRootElement: () => {
      if (!root) throw new Error("no root yet");
      return root;
    },
    setRootElement: (r: Record<string, unknown>) => (root = r),
    getRootElements: () => (root ? [root] : []),
    getSize: () => ({ width: 0, height: 0 }),
    addShape: (shape: EventStormingShape) => shapes.push(shape),
    addConnection: () => {},
    viewbox: () => {},
  } as unknown as Canvas;
  const rootRegistry = {
    getAll: () => [],
    get: (id: string) => (id === ROOT_ID ? root : undefined),
  };
  const importer = new EventStormingImporter(
    canvas,
    rawFactory,
    new EventStormingElementFactory(rawFactory, { getAll: () => [] } as unknown as ElementRegistry),
    { contentBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }) } as unknown as BoardBounds,
    { fire: () => {} } as unknown as EventBus,
    rootRegistry as unknown as ElementRegistry,
  );
  const exporter = new EventStormingExporter({
    ...rootRegistry,
    getAll: () => shapes,
  } as unknown as ElementRegistry);
  const byId = (id: string) => shapes.find((s) => s.id === id);
  return { importer, exporter, byId };
}

function board(elements: unknown[]): EventStormingBoard {
  return { config: { title: "Fixture" }, elements, edges: [] } as unknown as EventStormingBoard;
}

describe("EventStormingExporter: note size, import -> export round-trip", () => {
  it("imports a manual `size` as the note box (centered) and exports it back verbatim", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        {
          id: "note_kickoff",
          elementType: "note",
          label: "Kickoff",
          position: { x: 300, y: 200 },
          size: { width: 240, height: 160 },
        },
      ]),
    );

    const shape = byId("note_kickoff")!;
    expect(shape.width).toBe(240);
    expect(shape.height).toBe(160);
    expect(shape.x).toBe(300 - 240 / 2);
    expect(shape.y).toBe(200 - 160 / 2);

    const exported = exporter.export().elements.find((e) => e.id === "note_kickoff");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect(exported.size).toEqual({ width: 240, height: 160 });
    expect(exported.position).toEqual({ x: 300, y: 200 });
  });

  it("keeps auto notes size-less: text metrics on import, NO `size` on export", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        { id: "note_hint", elementType: "note", label: "Hint", position: { x: 100, y: 100 } },
      ]),
    );

    const metrics = new NoteBox("Hint").metrics();
    expect(byId("note_hint")!.width).toBe(metrics.width);
    expect(byId("note_hint")!.height).toBe(metrics.height);

    const exported = exporter.export().elements.find((e) => e.id === "note_hint");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect("size" in exported).toBe(false);
  });

  it("exports the auto-vs-manual verdict from the CURRENT box, not the imported flag", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        { id: "note_hint", elementType: "note", label: "Hint", position: { x: 100, y: 100 } },
      ]),
    );

    // A resize (e.g. the stock shape.resize command) mutates the box in place — the exporter
    // must pick it up as manual without any extra bookkeeping.
    const shape = byId("note_hint")!;
    shape.width = 240;
    shape.height = 160;

    const exported = exporter.export().elements.find((e) => e.id === "note_hint");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect(exported.size).toEqual({ width: 240, height: 160 });
  });
});

describe("EventStormingExporter: note align, import -> export round-trip", () => {
  it("mirrors NoteElement.align into the DI props and exports it back", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        {
          id: "note_kickoff",
          elementType: "note",
          label: "Kickoff",
          position: { x: 300, y: 200 },
          align: { horizontal: "center", vertical: "middle" },
        },
      ]),
    );

    const shape = byId("note_kickoff")!;
    expect(shape.alignHorizontal).toBe("center");
    expect(shape.alignVertical).toBe("middle");

    const exported = exporter.export().elements.find((e) => e.id === "note_kickoff");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect(exported.align).toEqual({ horizontal: "center", vertical: "middle" });
  });

  it("keeps unaligned notes align-free (defaults never serialize)", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        { id: "note_hint", elementType: "note", label: "Hint", position: { x: 100, y: 100 } },
      ]),
    );

    expect(byId("note_hint")!.alignHorizontal).toBeUndefined();
    expect(byId("note_hint")!.alignVertical).toBeUndefined();

    const exported = exporter.export().elements.find((e) => e.id === "note_hint");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect("align" in exported).toBe(false);
  });

  it("collapses explicitly-default axes to absent on export", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        {
          id: "note_hint",
          elementType: "note",
          label: "Hint",
          position: { x: 100, y: 100 },
          align: { horizontal: "left", vertical: "bottom" },
        },
      ]),
    );

    // The default axis never reaches the DI props; the deviating one does.
    expect(byId("note_hint")!.alignHorizontal).toBeUndefined();
    expect(byId("note_hint")!.alignVertical).toBe("bottom");

    // An editor writing defaults back (instead of deleting the props) still exports canonically.
    byId("note_hint")!.alignVertical = "top";
    const exported = exporter.export().elements.find((e) => e.id === "note_hint");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect("align" in exported).toBe(false);
  });

  it("exports the CURRENT align DI props (edits picked up without extra bookkeeping)", () => {
    const { importer, exporter, byId } = ioHarness();
    importer.import(
      board([
        { id: "note_hint", elementType: "note", label: "Hint", position: { x: 100, y: 100 } },
      ]),
    );

    byId("note_hint")!.alignHorizontal = "right";
    const exported = exporter.export().elements.find((e) => e.id === "note_hint");
    if (exported?.elementType !== "note") throw new Error("note missing");
    expect(exported.align).toEqual({ horizontal: "right" });
  });
});
