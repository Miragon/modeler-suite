// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { parseDSL, serializeDSL } from "@miragon/event-storming-dsl";
import { PLACEHOLDER_LABELS, isPlaceholderLabel } from "@miragon/event-storming-schema-model";
import { STICKY_STYLES } from "../src/draw/index.js";
import { STICKY_KINDS, type EventStormingShape } from "../src/model/index.js";
import { BoardStickies } from "../src/vocabulary/index.js";

function shape(
  id: string,
  eventStormingType: EventStormingShape["eventStormingType"],
  eventStormingLabel: string,
  extra: Partial<EventStormingShape> = {},
): EventStormingShape {
  return {
    id,
    eventStormingType,
    eventStormingLabel,
    x: 0,
    y: 0,
    width: 130,
    height: 90,
    ...extra,
  } as EventStormingShape;
}

describe("BoardStickies.labelled", () => {
  it("reads the stickies of the vocabulary kinds, without placeholders, blanks or the one edited", () => {
    const shapes = [
      shape("event_a", "event", "Order Placed"),
      shape("event_b", "event", "Domain Event"),
      shape("event_c", "event", "Domain Event 2"),
      shape("event_d", "event", "Domain Event Two"),
      shape("event_e", "event", "", { provisional: true }),
      shape("hotspot_a", "hotspot", "Why?"),
      shape("note_a", "note", "Ask legal"),
      shape("cmd_a", "command", "Place Order"),
    ];
    const registry = { getAll: () => [...shapes, { id: "arrow_1", waypoints: [] }] };
    expect(new BoardStickies(registry as unknown as ElementRegistry).labelled("cmd_a")).toEqual([
      { id: "event_a", elementType: "event", label: "Order Placed" },
      { id: "event_d", elementType: "event", label: "Domain Event Two" },
    ]);
  });

  it("leaves out the placeholder the palette and the keys give a new sticky of each kind", () => {
    for (const kind of STICKY_KINDS) {
      expect(STICKY_STYLES[kind].label).toBe(PLACEHOLDER_LABELS[kind]);
      const shapes = [
        shape(`${kind}_new`, kind, STICKY_STYLES[kind].label),
        shape(`${kind}_next`, kind, `${STICKY_STYLES[kind].label} 12`),
      ];
      const registry = { getAll: () => shapes };
      expect(new BoardStickies(registry as unknown as ElementRegistry).labelled()).toEqual([]);
    }
  });

  it("leaves out the palette's placeholder of every kind on a sticky of every kind, as a retype keeps it", () => {
    const shapes = STICKY_KINDS.flatMap((placeholderKind) =>
      STICKY_KINDS.flatMap((kind) => [
        shape(`${kind}_was_${placeholderKind}`, kind, STICKY_STYLES[placeholderKind].label),
        shape(`${kind}_next_${placeholderKind}`, kind, `${STICKY_STYLES[placeholderKind].label} 2`),
      ]),
    );
    const named = shape("aggregate_store", "aggregate", "Domain Event Store");
    const registry = { getAll: () => [...shapes, named] };
    expect(new BoardStickies(registry as unknown as ElementRegistry).labelled()).toEqual([
      { id: "aggregate_store", elementType: "aggregate", label: "Domain Event Store" },
    ]);
  });

  it("knows the name the .storm file writes for an empty sticky as its kind's placeholder", () => {
    for (const kind of STICKY_KINDS) {
      const board = parseDSL(`title Blank\n${kind} Named [0, 0] (id blank)`);
      const emptied = {
        ...board,
        elements: board.elements.map((element) => ({ ...element, label: "" })),
      };
      const [reopened] = parseDSL(serializeDSL(emptied)).elements;
      expect(reopened!.label).toBe(PLACEHOLDER_LABELS[kind]);
      expect(isPlaceholderLabel(kind, "")).toBe(true);
      expect(isPlaceholderLabel(kind, reopened!.label)).toBe(true);
    }
  });
});
