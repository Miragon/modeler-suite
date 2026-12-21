import type { MergeResult } from "./merge.js";

/**
 * The match of one text's lines against another text's lines, along a longest common subsequence:
 * the lines both share at the start and the end match at once, the changed middle between them by a
 * table or a shortest edit script.
 */
class LineMatcher {
  readonly #a: readonly string[];
  readonly #b: readonly string[];
  readonly #match: Int32Array;
  readonly #start: number;
  readonly #rows: number;
  readonly #columns: number;

  constructor(a: readonly string[], b: readonly string[]) {
    this.#a = a;
    this.#b = b;
    this.#match = new Int32Array(a.length).fill(-1);
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) {
      this.#match[start] = start;
      start += 1;
    }
    let endA = a.length;
    let endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
      endA -= 1;
      endB -= 1;
      this.#match[endA] = endB;
    }
    this.#start = start;
    this.#rows = endA - start;
    this.#columns = endB - start;
  }

  /** The lines of `text` with their line breaks, so a text without a final break merges as written. */
  static linesOf(text: string): string[] {
    return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  }

  /**
   * For each line of `a`, the index of the line of `b` it matches in a longest common subsequence,
   * or -1. A changed middle of up to MAX_MATCH_CELLS cells matches by the table; a larger one along
   * a shortest edit script, which a few changes keep short. `undefined` when that script needs more
   * than MAX_MATCH_CELLS / (rows + columns) edits, which keeps its work within the table's.
   */
  matchLines(): Int32Array | undefined {
    const rows = this.#rows;
    const columns = this.#columns;
    if (rows === 0 || columns === 0) return this.#match;
    if (rows * columns <= MAX_MATCH_CELLS) {
      this.#matchByTable();
      return this.#match;
    }
    const trace = this.#furthestReachPerEdit(Math.floor(MAX_MATCH_CELLS / (rows + columns)));
    if (!trace) return undefined;
    this.#matchAlongEditScript(trace);
    return this.#match;
  }

  /** Matches the middle along a longest common subsequence, from a table of rows × columns cells. */
  #matchByTable(): void {
    const a = this.#a;
    const b = this.#b;
    const start = this.#start;
    const rows = this.#rows;
    const columns = this.#columns;
    const width = columns + 1;
    const lengths = new Uint32Array((rows + 1) * width);
    for (let i = rows - 1; i >= 0; i--) {
      for (let j = columns - 1; j >= 0; j--) {
        lengths[i * width + j] =
          a[start + i] === b[start + j]
            ? lengths[(i + 1) * width + j + 1]! + 1
            : Math.max(lengths[(i + 1) * width + j]!, lengths[i * width + j + 1]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < rows && j < columns) {
      if (a[start + i] === b[start + j]) {
        this.#match[start + i] = start + j;
        i += 1;
        j += 1;
      } else if (lengths[(i + 1) * width + j]! >= lengths[i * width + j + 1]!) i += 1;
      else j += 1;
    }
  }

  /**
   * Whether the edit that reaches `diagonal` after `edits` edits inserts a line of `b` (coming from
   * `diagonal + 1`) rather than drops one of `a` (from `diagonal - 1`); `index` is the position of
   * `diagonal` in `reach`, the furthest line of `a` on each diagonal after `edits - 1` edits.
   */
  static #arrivesByInsertion(
    reach: Int32Array,
    index: number,
    diagonal: number,
    edits: number,
  ): boolean {
    return diagonal === -edits || (diagonal !== edits && reach[index - 1]! < reach[index + 1]!);
  }

  /**
   * Myers' shortest edit script ("An O(ND) Difference Algorithm and Its Variations", 1986) on the
   * middle: for each number of edits short of the script's length, the furthest line of `a` reached
   * on each diagonal from `-edits` to `edits`; `undefined` when the script needs more than
   * `maxEdits` edits. Each diagonal compares a line pair at most once, so the work is about
   * `(rows + columns) × maxEdits` comparisons.
   */
  #furthestReachPerEdit(maxEdits: number): Int32Array[] | undefined {
    const a = this.#a;
    const b = this.#b;
    const start = this.#start;
    const rows = this.#rows;
    const columns = this.#columns;
    const center = maxEdits + 1;
    const furthest = new Int32Array(2 * maxEdits + 3);
    const trace: Int32Array[] = [];
    for (let edits = 0; edits <= maxEdits; edits++) {
      for (let diagonal = -edits; diagonal <= edits; diagonal += 2) {
        const index = center + diagonal;
        let x = LineMatcher.#arrivesByInsertion(furthest, index, diagonal, edits)
          ? furthest[index + 1]!
          : furthest[index - 1]! + 1;
        let y = x - diagonal;
        while (x < rows && y < columns && a[start + x] === b[start + y]) {
          x += 1;
          y += 1;
        }
        furthest[index] = x;
        if (x >= rows && y >= columns) return trace;
      }
      trace.push(furthest.slice(center - edits, center + edits + 1));
    }
    return undefined;
  }

  /** Matches the middle along the edit script `trace` holds, walking it back from its end. */
  #matchAlongEditScript(trace: readonly Int32Array[]): void {
    const start = this.#start;
    let x = this.#rows;
    let y = this.#columns;
    for (let edits = trace.length; edits > 0; edits--) {
      const reach = trace[edits - 1]!;
      const diagonal = x - y;
      const previousDiagonal = LineMatcher.#arrivesByInsertion(
        reach,
        diagonal + edits - 1,
        diagonal,
        edits,
      )
        ? diagonal + 1
        : diagonal - 1;
      const previousX = reach[previousDiagonal + edits - 1]!;
      const previousY = previousX - previousDiagonal;
      while (x > previousX && y > previousY) {
        x -= 1;
        y -= 1;
        this.#match[start + x] = start + y;
      }
      x = previousX;
      y = previousY;
    }
    while (x > 0 && y > 0) {
      x -= 1;
      y -= 1;
      this.#match[start + x] = start + y;
    }
  }
}

/**
 * The work the line matching may spend on the changed middle of two texts: the cells of its table,
 * or, past them, about as many line comparisons along a shortest edit script.
 */
const MAX_MATCH_CELLS = 4_000_000;

/**
 * The three-way merge of two texts line by line (diff3): between the lines neither side changed,
 * the side that changed a region wins, both sides making the same change agree, and two different
 * changes of one region (two insertions at one place included) conflict. The conflicts name the
 * regions as lines of `lastSynced`. For a notation whose text is its own source (a DSL kept
 * losslessly), which the modeler then has to parse to know the result is valid.
 */
export function mergeTextLines(
  lastSynced: string,
  external: string,
  draft: string,
): MergeResult<string> {
  // M1 holds for any two texts: these return before the line matching, which gives up on a side
  // that rewrote too much of a large text.
  if (external === lastSynced || external === draft) return { merged: draft };
  if (draft === lastSynced) return { merged: external };
  const base = LineMatcher.linesOf(lastSynced);
  const outside = LineMatcher.linesOf(external);
  const mine = LineMatcher.linesOf(draft);
  const toOutside = new LineMatcher(base, outside).matchLines();
  if (!toOutside) return { conflictingIds: ["the whole text"] };
  const toMine = new LineMatcher(base, mine).matchLines();
  if (!toMine) return { conflictingIds: ["the whole text"] };
  const sameLines = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((line, index) => line === b[index]);
  const merged: string[] = [];
  const conflictingIds: string[] = [];
  let baseStart = 0;
  let outsideStart = 0;
  let mineStart = 0;
  for (;;) {
    let stable = baseStart;
    while (stable < base.length && (toOutside[stable] === -1 || toMine[stable] === -1)) stable += 1;
    const outsideEnd = stable < base.length ? toOutside[stable]! : outside.length;
    const mineEnd = stable < base.length ? toMine[stable]! : mine.length;
    const baseRegion = base.slice(baseStart, stable);
    const outsideRegion = outside.slice(outsideStart, outsideEnd);
    const mineRegion = mine.slice(mineStart, mineEnd);
    if (sameLines(outsideRegion, baseRegion)) merged.push(...mineRegion);
    else if (sameLines(mineRegion, baseRegion) || sameLines(outsideRegion, mineRegion)) {
      merged.push(...outsideRegion);
    } else conflictingIds.push(`lines ${baseStart + 1}-${Math.max(stable, baseStart + 1)}`);
    if (stable >= base.length) break;
    merged.push(base[stable]!);
    baseStart = stable + 1;
    outsideStart = outsideEnd + 1;
    mineStart = mineEnd + 1;
  }
  return conflictingIds.length > 0 ? { conflictingIds } : { merged: merged.join("") };
}
