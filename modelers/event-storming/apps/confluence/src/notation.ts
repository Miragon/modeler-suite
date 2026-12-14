import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeStormText } from "@miragon/event-storming-renderer";
import { withExampleInserted } from "event-storming-ide-editor/examples";
import { BoardReading } from "./board-reading.js";

/** Event Storming in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "event-storming-board",
  name: "Event Storming board",
  collectionName: "Event Storming",
  fileSuffix: ".storm",
  exampleText: withExampleInserted(""),
  merge: mergeStormText,
  findings: (text) => new BoardReading(text).findings(),
  outline: (text) => new BoardReading(text).outline(),
};
