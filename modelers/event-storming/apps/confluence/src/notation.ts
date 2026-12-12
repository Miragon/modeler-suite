import type { ConfluenceNotation, ModelOutline } from "@miragon/modeler-confluence/server";
import { parseDSL, parseDSLWithDiagnostics } from "@miragon/event-storming-dsl";
import { mergeStormText } from "@miragon/event-storming-renderer";
import {
  groupByAggregate,
  sortByTimeline,
  type ElementType,
} from "@miragon/event-storming-schema-model";
import { withExampleInserted } from "event-storming-ide-editor/examples";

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

/** What a reader sees on a board: every sticky along the timeline, then the aggregates. */
function outline(text: string): ModelOutline {
  const board = parseDSL(text);
  const timeline = sortByTimeline(board).flatMap(({ elementType, label }) =>
    elementType === "drawing" || label.trim() === ""
      ? []
      : [`${KIND_NAMES[elementType]}: ${label}`],
  );
  const aggregates = groupByAggregate(board)
    .filter((group) => group.aggregate.key !== "")
    .map((group) => {
      const handled = [...group.commands, ...group.events].map((sticky) => sticky.label);
      return `${group.aggregate.label}: ${handled.join(", ") || "no commands or events yet"}`;
    });
  return {
    sections: [
      { title: "Timeline", lines: timeline },
      ...(aggregates.length > 0 ? [{ title: "Aggregates", lines: aggregates }] : []),
    ],
  };
}

/** Event Storming in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "event-storming-board",
  name: "Event Storming board",
  fileSuffix: ".storm",
  exampleText: withExampleInserted(""),
  merge: mergeStormText,
  findings: (text) =>
    parseDSLWithDiagnostics(text).diagnostics.map(
      (finding) => `line ${finding.line}: ${finding.message} (${finding.text})`,
    ),
  outline,
};
