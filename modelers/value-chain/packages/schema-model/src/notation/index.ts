import { ModelOutline, type NotationDescriptor } from "@miragon/modeler-api";
import { NewValueChain } from "../new-model.js";
import { ChainReading } from "./chain-reading.js";
import { DocumentText } from "./document-text.js";
import { PorterExample } from "./example.js";
import { ValueChainTextMerge } from "./merge.js";

export type { DocumentFindingCode } from "./document-text.js";

/** Value chains as a host without a canvas needs them: Confluence, VS Code's extension side, agents. */
export const valueChainNotation: NotationDescriptor = {
  id: "value-chain",
  name: "Value Chain",
  collectionName: "Value Chains",
  fileSuffixes: [".vc", ".vc.json"],
  // Light only until the Miragon modelers move to dark together (guide §13.5).
  themes: Object.freeze(["light"] as const),
  exampleText: PorterExample.text,
  newModelText: (title) => new NewValueChain(title).text(),
  withExampleInserted: (documentText) => new PorterExample(documentText).withExampleInserted(),
  merge: (lastSyncedText, externalText, draftText) =>
    new ValueChainTextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new DocumentText(text).findings(),
  outline: (text) => {
    const document = new DocumentText(text).document();
    return document ? new ChainReading(document).outline() : new ModelOutline([]);
  },
};
