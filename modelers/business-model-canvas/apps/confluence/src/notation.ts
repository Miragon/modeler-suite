import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

/** Business Model Canvas in Confluence: its manifest's module key and the notation's descriptor. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "business-model-canvas",
  notation: businessModelCanvasNotation,
});
