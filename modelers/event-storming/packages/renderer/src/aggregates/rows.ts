import type { AggregateGroup, NamedStickies } from "@miragon/event-storming-schema-model";

// The rows of the "Aggregates…" dialog (issue #116) as data, for a host's own dialog: one row per
// aggregate in reading order, each line a command, its aggregate and the events that follow.

export type AggregateEntryKind = "aggregate" | "command" | "event";

/** A name in the table, and the stickies a click on it selects. */
export interface AggregateTableEntry {
  readonly kind: AggregateEntryKind;
  /** The name as the table shows it: its preferred spelling, on one line. */
  readonly label: string;
  readonly elementIds: readonly string[];
}

/** A command and the events it leads to through the aggregate. */
export interface AggregateTableLine {
  /** None on the line of the events that no command leads to, and on an aggregate's only line. */
  readonly command: AggregateTableEntry | undefined;
  readonly events: readonly AggregateTableEntry[];
}

export interface AggregateTableRow {
  readonly aggregate: AggregateTableEntry;
  /** At least one. */
  readonly lines: readonly AggregateTableLine[];
}

const UNNAMED: Readonly<Record<AggregateEntryKind, string>> = {
  aggregate: "Unnamed aggregate",
  command: "Unnamed command",
  event: "Unnamed event",
};

/** A name of the table, read from the stickies that carry it. */
class AggregateEntry {
  readonly #kind: AggregateEntryKind;

  constructor(kind: AggregateEntryKind) {
    this.#kind = kind;
  }

  of(named: NamedStickies): AggregateTableEntry {
    const kind = this.#kind;
    const label = named.label.replace(/\s+/g, " ").trim();
    return { kind, label: label === "" ? UNNAMED[kind] : label, elementIds: named.elementIds };
  }
}

/**
 * One row per group of `groupByAggregate`: a line per command with the events its pairs lead to,
 * one last line for events no command leads to, and an empty line for an aggregate with neither.
 */
export function aggregateTableRows(groups: readonly AggregateGroup[]): AggregateTableRow[] {
  const aggregateEntry = new AggregateEntry("aggregate");
  const commandEntry = new AggregateEntry("command");
  const eventEntry = new AggregateEntry("event");
  return groups.map((group) => {
    const lines: AggregateTableLine[] = group.commands.map((command) => ({
      command: commandEntry.of(command),
      events: group.pairs
        .filter((pair) => pair.command === command)
        .map((pair) => eventEntry.of(pair.event)),
    }));
    const unpaired = group.events.filter((event) =>
      group.pairs.every((pair) => pair.event !== event),
    );
    if (unpaired.length > 0 || lines.length === 0) {
      lines.push({
        command: undefined,
        events: unpaired.map((event) => eventEntry.of(event)),
      });
    }
    return { aggregate: aggregateEntry.of(group.aggregate), lines };
  });
}
