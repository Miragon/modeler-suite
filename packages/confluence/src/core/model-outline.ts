export interface OutlineSection {
  readonly title: string;
  readonly lines: readonly string[];
}

/**
 * What a reader sees in a model, as text: sections of lines, for page exports and agents.
 */
export class ModelOutline {
  constructor(readonly sections: readonly OutlineSection[]) {}

  /** The sections as Markdown, one heading and list per section. */
  markdownLines(): string[] {
    return this.sections.flatMap((section) => [
      "",
      `## ${section.title}`,
      ...section.lines.map((line) => `- ${line}`),
    ]);
  }
}
