import type { PatchSource } from "./patch-source.js";

export type Mode = "minimal" | "rewrite";
type Status = "same" | "changed" | "deleted";

interface Brace {
  readonly pipelineId: string;
  readonly end: "open" | "close";
}

/** What changed against the source, by statement key. */
export interface LineChanges {
  readonly mode: Mode;
  readonly textBefore: ReadonlyMap<string, string>;
  readonly textAfter: ReadonlyMap<string, string>;
  readonly reparented: ReadonlySet<string>;
  /** Pipelines whose children no longer span the range their line leaves out. */
  readonly unspanned: ReadonlySet<string>;
  /** The rawPassthrough indexes the edited map no longer holds. */
  readonly removedPassthrough: ReadonlySet<number>;
}

/** The lines of the source, each kept, rewritten or dropped as its statements changed. */
export class LinePatcher {
  readonly #source: PatchSource;
  readonly #changes: LineChanges;
  readonly #primaryKeysByLine: string[][];
  readonly #secondaryKeysByLine: string[][];
  readonly #passthroughByLine: number[][];
  readonly #bracesByLine: Brace[][];

  constructor(source: PatchSource, changes: LineChanges) {
    this.#source = source;
    this.#changes = changes;
    const { lines, sourceMap } = source;
    const { textBefore } = changes;
    this.#primaryKeysByLine = LinePatcher.#listsByLine<string>(lines.length);
    for (const [key, line] of sourceMap.primaryLineOf) {
      if (textBefore.has(key)) this.#primaryKeysByLine[line - 1]?.push(key);
    }
    this.#secondaryKeysByLine = LinePatcher.#listsByLine<string>(lines.length);
    for (const [key, secondaryLines] of sourceMap.secondaryLinesOf) {
      if (!textBefore.has(key)) continue;
      for (const line of secondaryLines) this.#secondaryKeysByLine[line - 1]?.push(key);
    }
    this.#passthroughByLine = LinePatcher.#listsByLine<number>(lines.length);
    sourceMap.passthrough.forEach((entry, index) =>
      this.#passthroughByLine[entry.line - 1]?.push(index),
    );
    this.#bracesByLine = LinePatcher.#listsByLine<Brace>(lines.length);
    for (const [pipelineId, block] of sourceMap.blocks) {
      if (block.open !== undefined) {
        this.#bracesByLine[block.open - 1]?.push({ pipelineId, end: "open" });
      }
      if (block.close !== undefined) {
        this.#bracesByLine[block.close - 1]?.push({ pipelineId, end: "close" });
      }
    }
  }

  /** Each line as patched, null for a dropped one; null for all when the mode cannot say the edit. */
  patch(): (string | null)[] | null {
    const result: (string | null)[] = [];
    for (let index = 0; index < this.#source.lines.length; index++) {
      const patched = this.#patchLine(index);
      if (patched === undefined) return null;
      result.push(patched);
    }
    return result;
  }

  #statusOf(key: string): Status {
    const { mode, textBefore, textAfter, reparented, unspanned } = this.#changes;
    const written = textAfter.get(key);
    if (written === undefined || reparented.has(key)) return "deleted";
    if (mode === "rewrite" || written !== textBefore.get(key) || unspanned.has(key)) {
      return "changed";
    }
    return "same";
  }

  /** A block goes with its pipeline or its last child; an empty block of a kept pipeline stays. */
  #braceRemoved(pipelineId: string): boolean {
    const { textBefore, textAfter } = this.#changes;
    return (
      !textAfter.has(`block-open:${pipelineId}`) &&
      (textBefore.has(`block-open:${pipelineId}`) || !textAfter.has(`element:${pipelineId}`))
    );
  }

  /** The line as patched: null drops it, undefined means this mode cannot patch it. */
  #patchLine(index: number): string | null | undefined {
    const line = this.#source.lines[index]!;
    const shape = this.#source.shapes[index]!;
    const primaries = this.#primaryKeysByLine[index]!;
    const removedPassthrough = this.#passthroughByLine[index]!.filter((entry) =>
      this.#changes.removedPassthrough.has(entry),
    );
    const braces = this.#bracesByLine[index]!;
    const changed =
      primaries.some((key) => this.#statusOf(key) !== "same") ||
      this.#secondaryKeysByLine[index]!.some((key) => this.#statusOf(key) !== "same") ||
      removedPassthrough.length > 0 ||
      braces.some((brace) => this.#braceRemoved(brace.pipelineId));
    if (!changed) return line.text;
    if (!shape.editable || primaries.length > 1) return undefined;
    if (removedPassthrough.some((entry) => this.#source.sourceMap.passthrough[entry]!.isComment)) {
      return undefined;
    }
    const statement = this.#statementOf(index, primaries[0], removedPassthrough.length > 0);
    const assembled = this.#withBraces(index, primaries[0], statement);
    if (assembled === undefined) return undefined;
    if (assembled) return shape.commentHead + shape.indent + assembled + shape.commentTail;
    // A removed statement keeps the comment around it (the head still closes its block comment).
    if (shape.commentHead) return shape.commentHead + shape.commentTail;
    return shape.commentTail ? shape.indent + shape.commentTail.trimStart() : null;
  }

  /** The statement a line now holds: null keeps it as written, an empty one removes it. */
  #statementOf(
    index: number,
    primary: string | undefined,
    passthroughRemoved: boolean,
  ): string | null {
    if (primary !== undefined) {
      const status = this.#statusOf(primary);
      if (status === "changed") return this.#changes.textAfter.get(primary)!.trim();
      return status === "deleted" ? "" : null;
    }
    return this.#secondaryKeysByLine[index]!.length || passthroughRemoved ? "" : null;
  }

  /**
   * The statement with the block braces of its line: a leading `{`, a trailing `}`, or the `{`
   * ending a pipeline line. Undefined when the braces sit where a patch cannot keep them.
   */
  #withBraces(
    index: number,
    primary: string | undefined,
    statement: string | null,
  ): string | undefined {
    const braces = this.#bracesByLine[index]!;
    const open = braces.find((brace) => brace.end === "open");
    const close = braces.find((brace) => brace.end === "close");
    let rest = this.#source.shapes[index]!.code;
    let prefix = "";
    let suffix = "";
    if (open && primary !== `element:${open.pipelineId}` && rest.startsWith("{")) {
      prefix = this.#braceRemoved(open.pipelineId) ? "" : "{";
      rest = rest.slice(1).trimStart();
    } else if (open && rest.endsWith("{")) {
      suffix = this.#braceRemoved(open.pipelineId) ? "" : "{";
      rest = rest.slice(0, -1).trimEnd();
    } else if (open) return undefined;
    if (close && rest.endsWith("}") && !(open && suffix)) {
      suffix = this.#braceRemoved(close.pipelineId) ? "" : "}";
      rest = rest.slice(0, -1).trimEnd();
    } else if (close) return undefined;
    return [prefix, statement ?? rest, suffix].filter(Boolean).join(" ");
  }

  static #listsByLine<T>(lineCount: number): T[][] {
    return Array.from({ length: lineCount }, () => []);
  }
}
