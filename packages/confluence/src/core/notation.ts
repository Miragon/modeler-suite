import type { ModelTextMerge } from "@miragon/modeler-api";
import type { ModelOutline } from "./model-outline.js";

/**
 * One notation in Confluence, as its modeler provides it. Everything that differs between Event
 * Storming, Wardley Maps and the others is here; the rest of the package knows no notation.
 */
export interface ConfluenceNotation {
  /** The custom content and macro module key in the manifest, such as `event-storming-board`. */
  readonly moduleKey: string;
  /** What a model is called, such as "Event Storming board". */
  readonly name: string;
  /** What the notation's models are called together, as a filter: "Wardley Maps". */
  readonly collectionName: string;
  /** The file suffix of the model's text, such as `.storm`. */
  readonly fileSuffix: string;
  /** The text a new model starts with. */
  readonly exampleText: string;
  readonly merge: ModelTextMerge;
  /** What the notation's parser cannot read in a text; empty when it reads all of it. */
  findings(text: string): readonly string[];
  outline(text: string): ModelOutline;
}
