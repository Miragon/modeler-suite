import type { NotationDescriptor } from "@miragon/modeler-api";
import { NewMap } from "../new-model.js";
import { EXAMPLE_MAP, ExampleInsertion } from "./example.js";
import { MapReading } from "./map-reading.js";
import { OwmTextMerge } from "./merge.js";

/** Wardley Maps as a host without a canvas needs it: Confluence, VS Code's extension side, agents. */
export const wardleyNotation: NotationDescriptor = {
  id: "wardley",
  name: "Wardley Map",
  collectionName: "Wardley Maps",
  fileSuffixes: [".wmap", ".owm"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: EXAMPLE_MAP,
  newModelText: (title) => new NewMap(title).text(),
  withExampleInserted: (documentText) => new ExampleInsertion(documentText).into(),
  merge: (lastSyncedText, externalText, draftText) =>
    new OwmTextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new MapReading(text).findings(),
  outline: (text) => new MapReading(text).outline(),
};
