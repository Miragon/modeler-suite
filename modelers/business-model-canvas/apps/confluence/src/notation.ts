import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeCanvasText } from "@miragon/business-model-canvas-renderer";
import { EXAMPLE_DOCUMENT } from "business-model-canvas-ide-editor/examples";
import { CanvasReading } from "./canvas-reading.js";

/** Business Model Canvas in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "business-model-canvas",
  name: "Business Model Canvas",
  collectionName: "Business Model Canvas",
  fileSuffix: ".bmc",
  exampleText: EXAMPLE_DOCUMENT,
  merge: mergeCanvasText,
  findings: (text) => new CanvasReading(text).findings(),
  outline: (text) => new CanvasReading(text).outline(),
};
