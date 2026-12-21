import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { parseDSLWithDiagnostics, type ParseResult } from "../parser.js";
import { groupByAggregate, Board, type ElementType } from "@miragon/event-storming-schema-model";

/**
 * A board's `.storm` text, read once: what the parser could not read, and what a reader sees on
 * the board (every sticky along the timeline, then the aggregates).
 */
export class BoardReading {
  static readonly #KIND_NAMES: Record<Exclude<ElementType, "drawing">, string> = {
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

  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseDSLWithDiagnostics(text);
  }

  /** The parser keeps every line it cannot read, so each finding is a warning. */
  findings(): Finding[] {
    return this.#parsed.diagnostics.map(({ code, line, message, text }) => ({
      code,
      severity: "warning",
      line,
      message,
      text,
    }));
  }

  timeline(): string[] {
    return Board.of(this.#parsed.board)
      .timeline()
      .flatMap(({ elementType, label }) =>
        elementType === "drawing" || label.trim() === ""
          ? []
          : [`${BoardReading.#KIND_NAMES[elementType]}: ${label}`],
      );
  }

  /** Each named aggregate with the commands and events its arrows reach. */
  aggregates(): string[] {
    return groupByAggregate(this.#parsed.board)
      .filter((group) => group.aggregate.key !== "")
      .map((group) => {
        const handled = [...group.commands, ...group.events].map((sticky) => sticky.label);
        return `${group.aggregate.label}: ${handled.join(", ") || "no commands or events yet"}`;
      });
  }

  outline(): ModelOutline {
    const aggregates = this.aggregates();
    return new ModelOutline([
      { title: "Timeline", lines: this.timeline() },
      ...(aggregates.length > 0 ? [{ title: "Aggregates", lines: aggregates }] : []),
    ]);
  }
}
