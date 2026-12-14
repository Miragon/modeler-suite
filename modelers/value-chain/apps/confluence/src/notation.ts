import type { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { mergeValueChainText } from "@miragon/value-chain-renderer";
import { EXAMPLE_DOCUMENT } from "value-chain-ide-editor/examples";
import { ValueChainReading } from "./value-chain-reading.js";

/** Value Chain in Confluence: what the shared host, MCP tools and page export need of it. */
export const confluenceNotation: ConfluenceNotation = {
  moduleKey: "value-chain",
  name: "Value Chain",
  collectionName: "Value Chains",
  fileSuffix: ".vc",
  exampleText: EXAMPLE_DOCUMENT,
  merge: mergeValueChainText,
  findings: (text) => new ValueChainReading(text).findings(),
  outline: (text) => new ValueChainReading(text).outline(),
};
