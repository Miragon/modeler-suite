import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeOwmText } from "@miragon/wardley-renderer";
import { withExampleInserted } from "wardley-maps-ide-editor/examples";
import { MapReading } from "./map-reading.js";

/** Wardley Maps in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "wardley-map",
  name: "Wardley Map",
  collectionName: "Wardley Maps",
  fileSuffix: ".wmap",
  exampleText: withExampleInserted(""),
  merge: mergeOwmText,
  findings: (text) => new MapReading(text).findings(),
  outline: (text) => new MapReading(text).outline(),
};
