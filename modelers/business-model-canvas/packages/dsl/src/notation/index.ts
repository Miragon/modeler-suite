import type { NotationDescriptor } from "@miragon/modeler-api";
import { newModelText } from "../new-model.js";
import { CanvasReading } from "./canvas-reading.js";
import { EXAMPLE_TEXT, ExampleInsertion } from "./example.js";
import { CanvasTextMerge } from "./merge.js";

export { NEW_CANVAS_TITLE } from "../new-model.js";

/** The Business Model Canvas as a host without a canvas needs it. */
export const businessModelCanvasNotation: NotationDescriptor = {
  id: "business-model-canvas",
  name: "Business Model Canvas",
  collectionName: "Business Model Canvas",
  fileSuffixes: [".bmc"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: EXAMPLE_TEXT,
  newModelText,
  withExampleInserted: (text) => new ExampleInsertion(text).result(),
  merge: (lastSyncedText, externalText, draftText) =>
    new CanvasTextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new CanvasReading(text).findings(),
  outline: (text) => new CanvasReading(text).outline(),
};
