import { parseDSL } from "@miragon/event-storming-dsl";
import {
  groupByAggregate,
  sortByTimeline,
  type ElementType,
} from "@miragon/event-storming-schema-model";

const KIND_NAMES: Record<Exclude<ElementType, "drawing">, string> = {
  event: "Domain event",
  command: "Command",
  actor: "Actor",
  aggregate: "Aggregate",
  policy: "Policy",
  readmodel: "Read model",
  external: "External system",
  hotspot: "Hotspot",
  note: "Note",
};

export interface BoardOutline {
  /** Every sticky, left to right along the timeline: "Domain event: Order placed". */
  readonly timeline: readonly string[];
  /** Each named aggregate with the commands and events its arrows reach. */
  readonly aggregates: readonly { name: string; commands: string[]; events: string[] }[];
}

/** What a reader of the board sees, as text: for the page export and for agents. */
export function outlineBoard(stormText: string): BoardOutline {
  const board = parseDSL(stormText);
  const timeline = sortByTimeline(board).flatMap(({ elementType, label }) =>
    elementType === "drawing" || label.trim() === ""
      ? []
      : [`${KIND_NAMES[elementType]}: ${label}`],
  );
  const aggregates = groupByAggregate(board)
    .filter((group) => group.aggregate.key !== "")
    .map((group) => ({
      name: group.aggregate.label,
      commands: group.commands.map((command) => command.label),
      events: group.events.map((event) => event.label),
    }));
  return { timeline, aggregates };
}
