import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeTeamTopologiesText } from "@miragon/team-topologies-renderer";
import { EXAMPLE_MAP } from "team-topologies-ide-editor/examples";
import { TopologyReading } from "./topology-reading.js";

/** Team Topologies in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "team-topology",
  name: "Team Topology",
  collectionName: "Team Topologies",
  fileSuffix: ".tt",
  exampleText: EXAMPLE_MAP,
  merge: mergeTeamTopologiesText,
  findings: (text) => new TopologyReading(text).findings(),
  outline: (text) => new TopologyReading(text).outline(),
};
