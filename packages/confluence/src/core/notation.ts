import type { ModelTextMerge } from "@miragon/modeler-api";

/** What a reader sees in a model, as text: sections of lines, for page exports and agents. */
export interface ModelOutline {
  readonly sections: readonly { readonly title: string; readonly lines: readonly string[] }[];
}

/**
 * One notation in Confluence, as its modeler provides it. Everything that differs between Event
 * Storming, Wardley Maps and the others is here; the rest of the package knows no notation.
 */
export interface ConfluenceNotation {
  /** The custom content and macro module key in the manifest, such as `event-storming-board`. */
  readonly moduleKey: string;
  /** What a model is called, such as "Event Storming board". */
  readonly name: string;
  /** The file suffix of the model's text, such as `.storm`. */
  readonly fileSuffix: string;
  /** The text a new model starts with. */
  readonly exampleText: string;
  readonly merge: ModelTextMerge;
  /** What the notation's parser cannot read in a text; empty when it reads all of it. */
  findings(text: string): readonly string[];
  outline(text: string): ModelOutline;
}
