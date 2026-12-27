import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { teamTopologiesNotation as notation } from "@miragon/team-topologies-schema-model/notation";

/** An agent's save is refused for the errors only: a dangling annotation is a warning, and saves. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "team-topology",
  notation,
  refusals: (text) =>
    notation
      .findings(text)
      .filter((finding) => finding.severity === "error")
      .map(({ line, column, message }) =>
        column === undefined
          ? `line ${line}: ${message}`
          : `line ${line}, column ${column}: ${message}`,
      ),
});
