import { ModelOutline, type NotationDescriptor } from "@miragon/modeler-api";
import { ConfluenceNotation } from "../src/core/index.js";

/** A notation for the package's own tests: a board whose text holds anything and finds nothing. */
export function testNotation(
  change: Partial<NotationDescriptor> = {},
  refusals?: (text: string) => readonly string[],
): ConfluenceNotation {
  const notation: NotationDescriptor = {
    id: "board",
    name: "Board",
    collectionName: "Boards",
    fileSuffixes: [".board"],
    themes: ["light"],
    exampleText: "",
    newModelText: () => "",
    withExampleInserted: (text) => text,
    merge: (_base, _external, draft) => draft,
    findings: () => [],
    outline: () => new ModelOutline([]),
    ...change,
  };
  return ConfluenceNotation.of({ moduleKey: "board", notation, refusals });
}
