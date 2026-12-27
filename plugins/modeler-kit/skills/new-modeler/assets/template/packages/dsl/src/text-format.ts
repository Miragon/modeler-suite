import type { DiagramDocument, DiagramNode } from '@miragon/__NOTATION__-schema-model';

/*
 * The text format, one statement per line (replace it with your notation's grammar):
 *
 *   title Order fulfilment
 *   node order "Place order" [120, 80]
 *   # a comment, or any line this version does not understand, is kept as it is
 *
 * The parser is lenient: a line it cannot read stays in `passthrough` and comes back on export,
 * so a half-typed line never loses the rest of the document.
 */

/**
 * What a finding is about, as `<subject>-<problem>`: a host switches on the code, while the
 * message's words may change.
 */
export type DiagnosticCode = 'node-unreadable' | 'statement-unknown';

export interface Diagnostic {
  code: DiagnosticCode;
  /** 1-based line number. */
  line: number;
  message: string;
}

export interface ParseResult {
  document: DiagramDocument;
  diagnostics: Diagnostic[];
}

const TITLE = /^title\s+(\S.*)$/;

/** The statement of one node, `node <id> "<label>" [x, y]`: how it is read and written. */
class NodeStatement {
  static readonly #PATTERN =
    /^node\s+([A-Za-z_][A-Za-z0-9_-]*)\s+"((?:[^"\\]|\\.)*)"\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]$/;

  readonly #line: string;

  constructor(line: string) {
    this.#line = line;
  }

  static of(node: DiagramNode): NodeStatement {
    const label = node.label.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
    return new NodeStatement(
      `node ${node.id} "${label}" [${Math.round(node.x)}, ${Math.round(node.y)}]`,
    );
  }

  /** The node the line declares, `undefined` when the line is no node statement. */
  node(): DiagramNode | undefined {
    const match = NodeStatement.#PATTERN.exec(this.#line);
    if (!match) return undefined;
    const [, id, label, x, y] = match as unknown as [string, string, string, string, string];
    return { id, label: label.replace(/\\(.)/g, '$1'), x: Number(x), y: Number(y) };
  }

  toString(): string {
    return this.#line;
  }
}

export function parseText(text: string): ParseResult {
  const nodes: DiagramNode[] = [];
  const passthrough: string[] = [];
  const diagnostics: Diagnostic[] = [];
  let title: string | undefined;

  text.split(/\r\n|\n|\r/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '') return;
    const titleMatch = TITLE.exec(line);
    if (titleMatch && title === undefined) {
      title = titleMatch[1]!.trim();
      return;
    }
    const node = new NodeStatement(line).node();
    if (node) {
      nodes.push(node);
      return;
    }
    passthrough.push(line);
    if (!line.startsWith('#')) {
      diagnostics.push(
        line.startsWith('node')
          ? {
              code: 'node-unreadable',
              line: index + 1,
              message: 'Expected node <id> "<label>" [x, y].',
            }
          : {
              code: 'statement-unknown',
              line: index + 1,
              message: `Unknown statement "${line.split(/\s/)[0]}", kept as it is.`,
            },
      );
    }
  });

  return {
    document: { ...(title === undefined ? {} : { title }), nodes, passthrough },
    diagnostics,
  };
}

/**
 * The canonical text: the title, the nodes in document order, then the passthrough lines. A
 * fixpoint of its own parser (law L2), so opening a canonical file never rewrites it.
 */
export function serializeText(document: DiagramDocument): string {
  const lines: string[] = [];
  if (document.title !== undefined && document.title.trim() !== '') {
    lines.push(`title ${document.title.trim()}`);
  }
  for (const node of document.nodes) lines.push(NodeStatement.of(node).toString());
  lines.push(...document.passthrough);
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`;
}
