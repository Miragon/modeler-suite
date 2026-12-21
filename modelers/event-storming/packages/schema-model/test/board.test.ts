import { describe, it, expect } from "vitest";
import {
  Board,
  CURRENT_SCHEMA_VERSION,
  createEmptyBoard,
  type ActorElement,
  type AggregateElement,
  type CommandElement,
  type DomainEventElement,
  type DrawingElement,
  type EventStormingBoard,
  type NoteElement,
  type ReadModelElement,
} from "../src/index.js";
import {
  CODE_POINT_ORDER,
  LOCALES,
  SHUFFLED_IDS,
  withDefaultLocale,
} from "./support/default-locale.js";

function boardWith(...elements: EventStormingBoard["elements"]): Board {
  return Board.of({ ...createEmptyBoard("T"), elements });
}

const event: DomainEventElement = {
  id: "event_x",
  elementType: "event",
  label: "Order Placed",
  position: { x: 620, y: 300 },
};

const note: NoteElement = {
  id: "note_1",
  elementType: "note",
  label: "Big-picture session",
  position: { x: 80, y: 80 },
};

describe("Board", () => {
  it("withElementAt sets the position immutably", () => {
    const before = boardWith(event);
    const after = before.withElementAt("event_x", { x: 100, y: -40 });
    expect(before.document.elements[0]).toBe(event);
    expect(after.document.elements[0]?.position).toEqual({ x: 100, y: -40 });
  });

  it("withElementMovedBy shifts the position by the delta and keeps the other fields", () => {
    const colored: DomainEventElement = { ...event, color: "#ff0000" };
    const after = boardWith(colored).withElementMovedBy("event_x", { dx: -20, dy: 35 });
    const x = after.document.elements[0];
    expect(x?.position).toEqual({ x: 600, y: 335 });
    expect(x?.label).toBe("Order Placed");
    expect(x?.color).toBe("#ff0000");
  });

  it("withElementMovedBy translates a drawing's points together with its position", () => {
    const drawing: DrawingElement = {
      id: "draw_1",
      elementType: "drawing",
      label: "",
      position: { x: 100, y: 100 },
      points: [
        { x: 100, y: 100 },
        { x: 200, y: 150 },
      ],
      strokeStyle: "dashed",
    };
    const after = boardWith(drawing).withElementMovedBy("draw_1", { dx: 10, dy: -10 });
    const d = after.document.elements[0];
    expect(d?.elementType === "drawing" && d.points).toEqual([
      { x: 110, y: 90 },
      { x: 210, y: 140 },
    ]);
    expect(d?.position).toEqual({ x: 110, y: 90 });
  });

  it("withElementAt throws for unknown ids", () => {
    expect(() => boardWith(event).withElementAt("missing", { x: 0, y: 0 })).toThrow(
      'Element "missing" not found.',
    );
  });

  it("withStickyKind retypes a sticky preserving id, label, position and color", () => {
    const command: CommandElement = {
      id: "cmd_1",
      elementType: "command",
      label: "Place Order",
      position: { x: 240, y: 300 },
      color: "#00ff00",
    };
    const after = boardWith(command).withStickyKind("cmd_1", "event");
    expect(after.document.elements[0]).toEqual({
      id: "cmd_1",
      elementType: "event",
      label: "Place Order",
      position: { x: 240, y: 300 },
      color: "#00ff00",
    });
  });

  it("withStickyKind throws on notes and drawings", () => {
    expect(() => boardWith(note).withStickyKind("note_1", "event")).toThrow(
      'withStickyKind only applies to stickies; "note_1" is note.',
    );
  });

  it("withColor sets and withoutColor removes the override", () => {
    const set = boardWith(event).withColor("event_x", "#123456");
    expect(set.document.elements[0]?.color).toBe("#123456");
    const cleared = set.withoutColor("event_x");
    const x = cleared.document.elements[0];
    expect(x && "color" in x).toBe(false);
  });

  it("withRowsAligned snaps sticky y to per-kind lanes and leaves notes and drawings untouched", () => {
    const readmodel: ReadModelElement = {
      id: "read_1",
      elementType: "readmodel",
      label: "Order Status",
      position: { x: 600, y: 95 },
    };
    const aggregate: AggregateElement = {
      id: "agg_1",
      elementType: "aggregate",
      label: "Order",
      position: { x: 400, y: 280 },
    };
    const after = boardWith(readmodel, aggregate, event, note).withRowsAligned();
    expect(after.document.elements.find((e) => e.id === "read_1")?.position).toEqual({
      x: 600,
      y: 120,
    });
    expect(after.document.elements.find((e) => e.id === "agg_1")?.position).toEqual({
      x: 400,
      y: 320,
    });
    expect(after.document.elements.find((e) => e.id === "event_x")?.position).toEqual({
      x: 620,
      y: 420,
    });
    expect(after.document.elements.find((e) => e.id === "note_1")).toBe(note);
  });

  it("withTimelineSpread redistributes sticky x in timeline order starting at the minimum x", () => {
    const actor: ActorElement = {
      id: "actor_1",
      elementType: "actor",
      label: "Customer",
      position: { x: 100, y: 220 },
    };
    const command: CommandElement = {
      id: "cmd_1",
      elementType: "command",
      label: "Place Order",
      position: { x: 500, y: 320 },
    };
    const bunched: DomainEventElement = { ...event, position: { x: 300, y: 420 } };
    const board = boardWith(command, actor, bunched, note);
    const after = board.withTimelineSpread();
    expect(after.document.elements.find((e) => e.id === "actor_1")?.position).toEqual({
      x: 100,
      y: 220,
    });
    expect(after.document.elements.find((e) => e.id === "event_x")?.position).toEqual({
      x: 280,
      y: 420,
    });
    expect(after.document.elements.find((e) => e.id === "cmd_1")?.position).toEqual({
      x: 460,
      y: 320,
    });
    expect(after.document.elements.find((e) => e.id === "note_1")).toBe(note);
    // Input stays untouched and a custom gap is honored.
    expect(board.document.elements.find((e) => e.id === "cmd_1")?.position.x).toBe(500);
    const tight = board.withTimelineSpread({ gap: 10 });
    expect(tight.document.elements.find((e) => e.id === "cmd_1")?.position.x).toBe(120);
  });
});

describe("Board.timeline", () => {
  const board: EventStormingBoard = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    config: { title: "Timeline" },
    elements: [
      { id: "event_late", elementType: "event", label: "Late", position: { x: 400, y: 100 } },
      { id: "actor_first", elementType: "actor", label: "First", position: { x: -80, y: 300 } },
      { id: "note_tie", elementType: "note", label: "Tie B", position: { x: 200, y: 120 } },
      { id: "cmd_tie", elementType: "command", label: "Tie A", position: { x: 200, y: 120 } },
      { id: "agg_below", elementType: "aggregate", label: "Below", position: { x: 200, y: 320 } },
    ],
    edges: [],
  };

  it("orders elements by x, then y, then id", () => {
    expect(
      Board.of(board)
        .timeline()
        .map((el) => el.id),
    ).toEqual(["actor_first", "cmd_tie", "note_tie", "agg_below", "event_late"]);
  });

  it("does not mutate the board", () => {
    const before = board.elements.map((el) => el.id);
    Board.of(board).timeline();
    expect(board.elements.map((el) => el.id)).toEqual(before);
  });

  it.each(LOCALES)(
    "orders stickies on the same spot by the code points of their ids, also on a machine whose default locale is %s",
    (locale) => {
      const onOneSpot: EventStormingBoard = {
        ...board,
        elements: SHUFFLED_IDS.map((id) => ({
          id,
          elementType: "event",
          label: id,
          position: { x: 200, y: 120 },
        })),
      };
      withDefaultLocale(locale, () => {
        expect(
          Board.of(onOneSpot)
            .timeline()
            .map((el) => el.id),
        ).toEqual(CODE_POINT_ORDER);
      });
    },
  );
});
