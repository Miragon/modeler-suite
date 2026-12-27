import type { NotationDescriptor } from "@miragon/modeler-api";
import { NewBoard } from "../new-model.js";
import { BoardReading } from "./board-reading.js";
import { EXAMPLE_BOARD, StormExample } from "./example.js";
import { StormTextMerge } from "./merge.js";

/** Event Storming as a host without a canvas needs it: Confluence, VS Code's extension side, agents. */
export const eventStormingNotation: NotationDescriptor = {
  id: "event-storming",
  name: "Event Storming board",
  collectionName: "Event Storming",
  fileSuffixes: [".storm"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: EXAMPLE_BOARD,
  newModelText: (title) => new NewBoard(title).text(),
  withExampleInserted: (documentText) => new StormExample(documentText).insertedIntoDocument(),
  merge: (lastSyncedText, externalText, draftText) =>
    new StormTextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new BoardReading(text).findings(),
  outline: (text) => new BoardReading(text).outline(),
};
