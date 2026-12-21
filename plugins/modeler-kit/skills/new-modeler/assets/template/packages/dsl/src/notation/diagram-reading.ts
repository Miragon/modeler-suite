import { ModelOutline, type Finding } from '@miragon/modeler-api';
import { validateDocument } from '@miragon/__NOTATION__-schema-model';
import { parseText, type ParseResult } from '../text-format.js';

/**
 * A diagram's text, read once: what the parser kept without reading it, what the canvas refuses,
 * and what a reader sees in it.
 */
export class DiagramReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseText(text);
  }

  /**
   * A line the parser keeps is a warning, as the canvas stays editable (guide §13.5: a document
   * with a model has problems, not an invalid file). A document the canvas cannot show at all (two
   * nodes with one id) is an error on line 1, and the IDE hosts lock the canvas.
   */
  findings(): Finding[] {
    const findings: Finding[] = this.#parsed.diagnostics.map(({ code, line, message }) => ({
      code,
      severity: 'warning',
      line,
      message,
    }));
    const refusal = this.#refusal();
    if (refusal !== undefined) {
      findings.push({ code: 'diagram-unreadable', severity: 'error', line: 1, message: refusal });
    }
    return findings;
  }

  outline(): ModelOutline {
    const { nodes } = this.#parsed.document;
    return new ModelOutline([
      { title: 'Nodes', lines: nodes.map((node) => node.label.trim() || node.id) },
    ]);
  }

  #refusal(): string | undefined {
    try {
      validateDocument(this.#parsed.document);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }
}
