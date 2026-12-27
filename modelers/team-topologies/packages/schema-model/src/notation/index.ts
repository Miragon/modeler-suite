import type { NotationDescriptor } from "@miragon/modeler-api";
import { NewTopology } from "../new-model.js";
import { EXAMPLE_TEXT, ExampleInsertion } from "./example.js";
import { TopologyMerge } from "./merge.js";
import { TopologyReading } from "./topology-reading.js";

/** Team Topologies as a host without a canvas needs it: Confluence, VS Code's extension side, agents. */
export const teamTopologiesNotation: NotationDescriptor = {
  id: "team-topologies",
  name: "Team Topology",
  collectionName: "Team Topologies",
  fileSuffixes: [".tt", ".ttm.json"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: EXAMPLE_TEXT,
  newModelText: (title) => new NewTopology(title).text(),
  withExampleInserted: (text) => new ExampleInsertion(text).result(),
  merge: (lastSyncedText, externalText, draftText) =>
    new TopologyMerge(lastSyncedText, externalText, draftText).result(),
  findings: (text) => new TopologyReading(text).findings(),
  outline: (text) => new TopologyReading(text).outline(),
};
