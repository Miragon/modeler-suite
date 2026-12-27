import type { NotationDescriptor } from "@miragon/modeler-api";
import { WorkspaceSkeleton } from "../edit/index.js";
import { BOOKSHOP_EXAMPLE, ExampleInsertion } from "./example.js";
import { C4TextMerge } from "./merge.js";
import { WorkspaceReading } from "./workspace-reading.js";

/** The C4 model as a host without a canvas needs it: VS Code's extension side, agents. */
export const c4Notation: NotationDescriptor = {
  id: "c4",
  name: "C4 diagram",
  collectionName: "C4 model",
  fileSuffixes: [".c4", ".dsl"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: BOOKSHOP_EXAMPLE,
  newModelText: (title) => WorkspaceSkeleton.titled(title).text(),
  // A workspace that holds more than the skeleton New writes stays as it is.
  withExampleInserted: (text) => new ExampleInsertion(text).inserted() ?? text,
  merge: (lastSyncedText, externalText, draftText) =>
    new C4TextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new WorkspaceReading(text).findings(),
  outline: (text) => new WorkspaceReading(text).outline(),
};
