import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeContextMapText } from "@miragon/context-maps-renderer";
import { EXAMPLE_MAP } from "context-maps-ide-editor/examples";
import { ContextMapReading } from "./context-map-reading.js";

/** Context Maps in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "context-map",
  name: "Context Map",
  collectionName: "Context Maps",
  fileSuffix: ".cm",
  exampleText: EXAMPLE_MAP,
  merge: mergeContextMapText,
  findings: (text) => new ContextMapReading(text).findings(),
  outline: (text) => new ContextMapReading(text).outline(),
};
