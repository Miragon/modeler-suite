import type { NotationDescriptor } from "@miragon/modeler-api";
import { NewContextMap } from "../new-model.js";
import { ContextMapReading } from "./context-map-reading.js";
import { SAMPLE_DOCUMENT } from "../sample.js";
import { ExampleMap } from "./example.js";
import { ContextMapMerge } from "./merge.js";

const example = new ExampleMap(SAMPLE_DOCUMENT);

/** Context Maps as a host without a canvas needs it: Confluence, VS Code's extension side, agents. */
export const contextMapsNotation: NotationDescriptor = {
  id: "context-maps",
  name: "Context Map",
  collectionName: "Context Maps",
  fileSuffixes: [".cm", ".cm.json"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: example.text(),
  newModelText: (title) => new NewContextMap(title).text(),
  withExampleInserted: (documentText) => example.insertInto(documentText),
  merge: (lastSyncedText, externalText, draftText) =>
    new ContextMapMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new ContextMapReading(text).findings(),
  outline: (text) => new ContextMapReading(text).outline(),
};
