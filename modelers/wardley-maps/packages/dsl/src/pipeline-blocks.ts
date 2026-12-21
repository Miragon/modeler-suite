import type { Finding } from "./diagnostics.js";
import { DslNumber } from "./dsl-number.js";
import { DslLine } from "./lexer.js";
import type { PendingPipeline } from "./pending-statements.js";
import { PipelineStatement } from "./pipeline-statement.js";
import type { ReadingState } from "./reading-state.js";
import { StatementParts } from "./statement-parts.js";
import { PIPELINE_SUFFIXES, SuffixReader, type Report } from "./suffix-reader.js";

/** The `{` and `}` lines of a pipeline block. */
interface BlockLines {
  open?: number;
  close?: number;
}

/**
 * The `pipeline` lines of a map and their `{ … }` blocks: a block binds only to the directly
 * preceding pipeline line, and its `component Name [maturity]` lines are the pipeline's children.
 */
export class PipelineBlocks {
  readonly #state: ReadingState;
  readonly #pending: PendingPipeline[] = [];
  /** Candidate for a `{` block opening: a block binds only to the directly preceding pipeline line. */
  #lastPipeline: PendingPipeline | null = null;
  #blockPipeline: PendingPipeline | null = null;
  #blockOpening = { line: 0, text: "" };
  readonly #blockLines = new Map<PendingPipeline, BlockLines>();

  constructor(state: ReadingState) {
    this.#state = state;
  }

  /** The pipelines read, in source order. */
  get pending(): readonly PendingPipeline[] {
    return this.#pending;
  }

  /** The `{` and `}` lines of each pipeline's block. */
  get blockLines(): ReadonlyMap<PendingPipeline, Readonly<BlockLines>> {
    return this.#blockLines;
  }

  /** Whether a block is open, so a `component` line may be its child. */
  get isOpen(): boolean {
    return this.#blockPipeline !== null;
  }

  /** A line other than a block child comes between a pipeline line and a `{`. */
  forgetLastPipeline(): void {
    this.#lastPipeline = null;
  }

  #recordBlockLine(pipeline: PendingPipeline, end: "open" | "close"): void {
    const lines = this.#blockLines.get(pipeline) ?? {};
    lines[end] = this.#state.lineNo;
    this.#blockLines.set(pipeline, lines);
  }

  open(): void {
    if (this.#lastPipeline) {
      this.#blockPipeline = this.#lastPipeline;
      this.#recordBlockLine(this.#blockPipeline, "open");
      this.#blockOpening = { line: this.#state.lineNo, text: this.#state.currentLine };
    } else this.#reportStrayBlockOpening();
    this.#lastPipeline = null;
  }

  #reportStrayBlockOpening(): void {
    this.#state.diag(
      "block-open-ignored",
      'Ignored "{": a block must directly follow a pipeline line',
    );
  }

  close(): void {
    if (this.#blockPipeline) {
      this.#recordBlockLine(this.#blockPipeline, "close");
      this.#blockPipeline = null;
    } else this.#state.diag("block-close-ignored", 'Ignored "}": no pipeline block is open');
    this.#lastPipeline = null;
  }

  /** A `}` at the end of a block's last line. */
  closeAtLineEnd(): void {
    if (!this.#blockPipeline) return;
    this.#recordBlockLine(this.#blockPipeline, "close");
    this.#blockPipeline = null;
  }

  endUnclosed(): void {
    if (!this.#blockPipeline) return;
    this.#state.diag(
      "pipeline-block-unclosed",
      `Pipeline block of "${this.#blockPipeline.name}" is never closed: add "}"`,
      this.#blockOpening.line,
      this.#blockOpening.text,
    );
    this.#blockPipeline = null;
  }

  /** A `component Name [maturity]` line of the open block; false when it is no child. */
  readChild(after: string): boolean {
    const state = this.#state;
    const blockPipeline = this.#blockPipeline!;
    const child = new StatementParts(state.report).blockChild(after);
    if (child) {
      blockPipeline.children.push({
        ...child,
        maturity: state.clamp(child.maturity),
        lineNo: state.lineNo,
        text: state.currentLine,
      });
      return true;
    }
    if (new DslLine(after).splitAtCoords()?.name) {
      state.diag(
        "block-component-misplaced",
        `Component with [visibility, maturity] inside the block of pipeline "${blockPipeline.name}" is not a child: use [maturity]`,
      );
    }
    return false;
  }

  /** `pipeline X [s, e]`, `pipeline X` (block form, range from children) — optionally with `{` at the end. */
  readPipeline(line: string, after: string): void {
    const state = this.#state;
    this.endUnclosed();
    let body = after;
    let opensBlock = false;
    while (body.endsWith("{")) {
      if (opensBlock) this.#reportStrayBlockOpening();
      opensBlock = true;
      body = body.slice(0, -1).trim();
    }
    const { name, range, suffixText, misplaced } = PipelineStatement.splitLine(body);
    if (!name) return state.failed(line);
    if (range && !range.coords) state.reportUnreadableNumbers([range.tuple]);
    state.reportMisplacedSuffix(
      misplaced,
      "before the coordinates is read as part of the name",
      "write it after them",
    );
    const notes: Finding[] = [];
    const note: Report = (code, message) => notes.push({ code, message });
    // Project extension `(y 0.x)`: the OWM pipeline line has no slot for the height —
    // without it a standalone pipeline snaps back to visibility 0.5 on every round trip.
    const suffix = new SuffixReader(PIPELINE_SUFFIXES, note).read(suffixText);
    const coords = range?.coords;
    const pending: PendingPipeline = {
      name,
      lineNo: state.lineNo,
      text: state.currentLine,
      ...(coords ? { start: state.clamp(coords.a), end: state.clamp(coords.b) } : {}),
      ...(suffix.height !== undefined
        ? { visibility: new DslNumber(state.clamp(suffix.height, note)).roundedAsWritten() }
        : {}),
      ...(suffix.color ? { color: suffix.color } : {}),
      notes,
      raw: line.slice(0, line.length - after.length) + body,
      children: [],
    };
    this.#pending.push(pending);
    if (opensBlock) {
      this.#blockPipeline = pending;
      this.#recordBlockLine(pending, "open");
      this.#blockOpening = { line: state.lineNo, text: state.currentLine };
    } else this.#lastPipeline = pending;
  }
}
