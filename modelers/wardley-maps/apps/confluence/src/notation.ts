import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

/** Wardley Maps in Confluence: its manifest's module key and the notation's descriptor. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "wardley-map",
  notation: wardleyNotation,
});
