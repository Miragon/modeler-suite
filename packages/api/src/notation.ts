import type { AppearanceTheme } from "./appearance-theme.js";
import type { ModelTextMerge } from "./merge.js";

/** An error leaves the text unreadable as a model; a warning keeps the model and its line. */
export type FindingSeverity = "error" | "warning";

/**
 * What a notation's parser found in a text that the notation does not say. Hosts switch on the
 * `code`, which stays (`<subject>-<problem>`, such as `arrow-unknown-end`); the message may be
 * reworded.
 */
export interface Finding {
  readonly code: string;
  readonly severity: FindingSeverity;
  /** The line of the text, counted from 1. */
  readonly line: number;
  /**
   * Where on that line the finding starts, counted from 1; without it the finding is about the
   * whole line. `endLine` and `endColumn` close the range, the end column exclusive.
   */
  readonly column?: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly message: string;
  /** The part of the line the finding is about, as the text has it. */
  readonly text?: string;
}

export interface OutlineSection {
  readonly title: string;
  readonly lines: readonly string[];
}

/** What a reader sees in a model, as text: sections of lines, for page exports and agents. */
export class ModelOutline {
  readonly sections: readonly OutlineSection[];

  constructor(sections: readonly OutlineSection[]) {
    this.sections = sections;
  }

  /** The sections as Markdown, a heading and a list each. */
  markdownLines(): string[] {
    return this.sections.flatMap((section) => [
      "",
      `## ${section.title}`,
      ...section.lines.map((line) => `- ${line}`),
    ]);
  }
}

/**
 * One notation as a host needs it without a canvas: its names and file suffixes, the texts a model
 * starts from, the three-way merge of two edits, what its parser finds in a text and what a reader
 * sees in it. A modeler's format package exports it from its `./notation` entry; Confluence, the VS
 * Code extension and agents read it there, never from the renderer.
 */
export interface NotationDescriptor {
  /** The notation's stable id, as `ModelerMeta.notation` names it, such as `event-storming`. */
  readonly id: string;
  /** What one model is called, such as "Event Storming board". */
  readonly name: string;
  /** What the notation's models are called together, such as "Event Storming". */
  readonly collectionName: string;
  /** The suffixes of its files, such as `.storm`; a new file gets the first. */
  readonly fileSuffixes: readonly [string, ...string[]];
  /** The themes its canvas draws in, `light` first; a host offers no other. */
  readonly themes: readonly AppearanceTheme[];
  /** A whole example model, the one the web app and "Insert example" show. */
  readonly exampleText: string;
  /** The text of a new, empty model with this title, exactly as the notation writes it. */
  newModelText(title: string): string;
  /** The text with the example's content added and everything it held kept. */
  withExampleInserted(text: string): string;
  readonly merge: ModelTextMerge;
  findings(text: string): readonly Finding[];
  outline(text: string): ModelOutline;
}
