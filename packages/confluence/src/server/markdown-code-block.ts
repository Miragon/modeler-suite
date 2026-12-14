/**
 * A model's text as a Markdown code block for an agent. The fence is longer than any run of
 * backticks in the text, so no model can close the block early and put text of its own outside it,
 * where the agent would read it as the tool's words.
 */
export class MarkdownCodeBlock {
  constructor(readonly text: string) {}

  lines(): string[] {
    const longestRun = Math.max(0, ...(this.text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(Math.max(3, longestRun + 1));
    return [fence, this.text.trimEnd(), fence];
  }
}
