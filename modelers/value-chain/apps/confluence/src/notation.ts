import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

/** Value Chain in Confluence: its manifest's module key and the notation's descriptor. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "value-chain",
  notation: valueChainNotation,
});
