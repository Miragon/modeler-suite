import { modelerSuite } from "../../../package.json";

/**
 * The start screen's card, as the app hands it to mountShell and as the Vite config writes it into
 * index.html before the script runs (webStartMarkup): the same texts, so the card stays in place
 * when the shell takes over. Its help line is the listing's claim.
 */
export const START_SCREEN = {
  // One line on the start card, as the other modelers' cards read.
  title: "Team Topologies Modeler",
  text: modelerSuite.listing.claim,
  // The same types the reject toast names (the accept list's extensions).
  dropHint: "Or drop a .tt, .ttm.json, or .json file here",
};

/**
 * Where the app keeps a document it restores over the start screen (persistence.ts): a stored one
 * hides the static card before the first paint, as a document in the address does.
 */
export const STORED_DOCUMENT_KEYS: readonly string[] = ["tt-modeler:document:v1"];
