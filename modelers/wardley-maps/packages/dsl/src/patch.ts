import type { WardleyMap } from "@miragon/wardley-schema-model";
import { DslNumber } from "./dsl-number.js";
import { parseDSL } from "./parser.js";
import { PipelineStatement } from "./pipeline-statement.js";
import { KeyedLines, serializeDSL, type KeyedLine } from "./serializer.js";
import { PatchSource } from "./patch-source.js";
import { SourceAlignment } from "./patch-alignment.js";
import { LinePatcher, type Mode } from "./patch-lines.js";
import { InsertionPlan, type Insertion } from "./patch-insertions.js";

/**
 * How `patchDSL` produced its text: `patched` rewrote only the changed statements, `rewritten`
 * rewrote every statement in place (comments, blank lines and order kept), `serialized` fell back
 * to `serializeDSL`, `unchanged` returned the original text because the map could not be
 * serialized at all.
 */
export type PatchOutcome = "patched" | "rewritten" | "serialized" | "unchanged";

/**
 * Writes `map` back into `originalText`, the text it was read from, and keeps everything the edit
 * did not touch verbatim: comments, blank lines, line order, number formatting, unknown lines and
 * the line breaks. Changed statements are rewritten in place the way `serializeDSL` writes them,
 * removed ones are deleted and new ones are inserted after the last statement of their kind. The
 * result always reads back as the same map as `serializeDSL(map)`; when a patch cannot guarantee
 * that, the result is `serializeDSL(map)` itself, in the line break style of the source. Never
 * throws.
 */
export function patchDSL(
  originalText: string,
  map: WardleyMap,
  options: PatchOptions = {},
): string {
  return new DslPatch(originalText, map, options).withOutcome().text;
}

export interface PatchOptions {
  /**
   * The map `originalText` was last written from, in the caller's ids. An editor that keeps the
   * ids of its first read (instead of re-reading every patched text) passes it, so an element
   * renamed twice is still recognised: the re-read text derives its id from the first new name.
   */
  readonly previous?: WardleyMap;
}

/** Writes a changed map back into the text it was read from (`patchDSL`). */
export class DslPatch {
  readonly #originalText: string;
  readonly #map: WardleyMap;
  readonly #options: PatchOptions;

  constructor(originalText: string, map: WardleyMap, options: PatchOptions = {}) {
    this.#originalText = originalText;
    this.#map = map;
    this.#options = options;
  }

  /** `patchDSL`, also telling how the text was produced. */
  withOutcome(): { readonly text: string; readonly outcome: PatchOutcome } {
    const map = this.#map;
    const original = typeof this.#originalText === "string" ? this.#originalText : "";
    let canonical: string;
    try {
      canonical = serializeDSL(map);
    } catch {
      return { text: original, outcome: "unchanged" };
    }
    try {
      const expected = DslPatch.#fingerprint(parseDSL(canonical));
      const source = new PatchSource(original);
      const edited = new SourceAlignment(source.map).align(map, this.#options.previous);
      for (const mode of ["minimal", "rewrite"] as const) {
        const text = DslPatch.#patchLines(source, edited, mode);
        if (text !== null && DslPatch.#fingerprint(parseDSL(text)) === expected) {
          return { text, outcome: mode === "minimal" ? "patched" : "rewritten" };
        }
      }
      return { text: source.withLineBreaks(canonical), outcome: "serialized" };
    } catch {
      return { text: canonical, outcome: "serialized" };
    }
  }

  static #isRawKey(key: string) {
    return key.startsWith("raw:");
  }

  static #keyedTexts(lines: readonly KeyedLine[]): Map<string, string> {
    return new Map(
      lines.filter((line) => !DslPatch.#isRawKey(line.key)).map((line) => [line.key, line.text]),
    );
  }

  /** The rawPassthrough indexes of `before` that `after` no longer holds, and the entries it adds. */
  static #diffPassthrough(
    before: readonly KeyedLine[],
    after: readonly KeyedLine[],
  ): { removed: Set<number>; added: KeyedLine[] } {
    const remainingByText = new Map<string, number[]>();
    for (const line of before.filter((entry) => DslPatch.#isRawKey(entry.key))) {
      const indexes = remainingByText.get(line.text) ?? [];
      indexes.push(Number(line.key.slice("raw:".length)));
      remainingByText.set(line.text, indexes);
    }
    const added: KeyedLine[] = [];
    for (const line of after.filter((entry) => DslPatch.#isRawKey(entry.key))) {
      if (remainingByText.get(line.text)?.shift() === undefined) added.push(line);
    }
    return { removed: new Set([...remainingByText.values()].flat()), added };
  }

  static #pipelineOfEachChild(map: WardleyMap): Map<string, string> {
    const pipelineById = new Map<string, string>();
    for (const el of map.elements) {
      if (el.elementType === "component" && el.pipelineId !== undefined) {
        pipelineById.set(el.id, el.pipelineId);
      }
    }
    return pipelineById;
  }

  /** Children that moved to another pipeline: their line leaves one block and joins the other. */
  static #reparentedChildKeys(source: WardleyMap, edited: WardleyMap): Set<string> {
    const pipelineBefore = DslPatch.#pipelineOfEachChild(source);
    const keys = new Set<string>();
    for (const [id, pipelineId] of DslPatch.#pipelineOfEachChild(edited)) {
      const previous = pipelineBefore.get(id);
      if (previous !== undefined && previous !== pipelineId) keys.add(`child:${id}`);
    }
    return keys;
  }

  /**
   * A pipeline line written without a range takes it from its children, so it needs the range
   * written out once its children no longer span exactly the pipeline's range.
   */
  static #pipelinesNoLongerSpannedByChildren(
    edited: WardleyMap,
    rangeFromChildren: ReadonlySet<string>,
  ): Set<string> {
    const keys = new Set<string>();
    if (rangeFromChildren.size === 0) return keys;
    const evolutionsByPipeline = new Map<string, number[]>();
    for (const el of edited.elements) {
      if (el.elementType !== "component" || el.pipelineId === undefined) continue;
      const evolutions = evolutionsByPipeline.get(el.pipelineId) ?? [];
      evolutions.push(new DslNumber(el.position.evolution).roundedAsWritten());
      evolutionsByPipeline.set(el.pipelineId, evolutions);
    }
    for (const el of edited.elements) {
      if (el.elementType !== "pipeline" || !rangeFromChildren.has(el.id)) continue;
      const evolutions = evolutionsByPipeline.get(el.id) ?? [];
      const read =
        evolutions.length > 0
          ? PipelineStatement.widenEmptyRange({
              start: Math.min(...evolutions),
              end: Math.max(...evolutions),
            })
          : undefined;
      const spanned =
        read !== undefined &&
        read.start === new DslNumber(el.evolutionStart).roundedAsWritten() &&
        read.end === new DslNumber(el.evolutionEnd).roundedAsWritten();
      if (!spanned) keys.add(`element:${el.id}`);
    }
    return keys;
  }

  /** Returns the patched text, or null when this mode cannot express the edit. */
  static #patchLines(source: PatchSource, edited: WardleyMap, mode: Mode): string | null {
    const { lines, sourceMap } = source;
    const hints = { urlReferences: sourceMap.urlReferences };
    const before = KeyedLines.of(source.map, hints).lines;
    const after = KeyedLines.of(edited, hints).lines;
    const textBefore = DslPatch.#keyedTexts(before);
    const textAfter = DslPatch.#keyedTexts(after);
    const passthrough = DslPatch.#diffPassthrough(before, after);
    const reparented = DslPatch.#reparentedChildKeys(source.map, edited);
    const result = new LinePatcher(source, {
      mode,
      textBefore,
      textAfter,
      reparented,
      unspanned: DslPatch.#pipelinesNoLongerSpannedByChildren(edited, sourceMap.rangeFromChildren),
      removedPassthrough: passthrough.removed,
    }).patch();
    if (!result) return null;
    const insertions = new InsertionPlan(source, {
      edited,
      after,
      textBefore,
      textAfter,
      reparented,
    }).plan();
    if (!insertions) return null;
    passthrough.added.forEach((line, index) => {
      InsertionPlan.add(insertions, {
        afterLine: lines.length - 1,
        text: line.text,
        order: after.length + index,
      });
    });
    return DslPatch.#assemble(source, result, insertions);
  }

  static #assemble(
    source: PatchSource,
    result: readonly (string | null)[],
    insertions: ReadonlyMap<number, Insertion[]>,
  ): string {
    const output: { text: string; lineBreak: string }[] = [];
    const insertAfter = (line: number) => {
      const list = [...(insertions.get(line) ?? [])].sort((a, b) => a.order - b.order);
      for (const { text } of list) output.push({ text, lineBreak: "" });
    };
    insertAfter(-1);
    result.forEach((text, index) => {
      if (text !== null) output.push({ text, lineBreak: source.lines[index]!.lineBreak });
      insertAfter(index);
    });
    return output
      .map(({ text, lineBreak }, index) => {
        const isLast = index === output.length - 1;
        if (isLast && !source.endsWithLineBreak) return text;
        return text + (lineBreak || source.lineBreak);
      })
      .join("");
  }

  /** Rounds numbers as the serializer writes them and orders object keys, so equal maps compare equal. */
  static #normalized(value: unknown): unknown {
    if (typeof value === "number") return new DslNumber(value).roundedAsWritten();
    if (Array.isArray(value)) return value.map(DslPatch.#normalized);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, entry]) => entry !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, entry]) => [key, DslPatch.#normalized(entry)]),
      );
    }
    return value;
  }

  /**
   * The meaning of a map, independent of ids (derived from names and order) and statement order:
   * elements and edges reference each other by type and label.
   */
  static #fingerprint(map: WardleyMap): string {
    const elementById = new Map(map.elements.map((el) => [el.id, el]));
    const reference = (id: string) => {
      const el = elementById.get(id);
      return el ? `${el.elementType}:${el.label}` : `?${id}`;
    };
    const entries = [`config ${JSON.stringify(DslPatch.#normalized(map.config))}`];
    for (const el of map.elements) {
      const { id: _id, ...rest } = el;
      const described: Record<string, unknown> = { ...rest };
      if (el.elementType === "component" && el.pipelineId !== undefined) {
        described["pipelineId"] = reference(el.pipelineId);
      }
      if (el.elementType === "pipeline") described["childIds"] = el.childIds.map(reference).sort();
      entries.push(`element ${JSON.stringify(DslPatch.#normalized(described))}`);
    }
    for (const edge of map.edges) {
      const { id: _id, ...rest } = edge;
      const described = { ...rest, from: reference(edge.from), to: reference(edge.to) };
      entries.push(`edge ${JSON.stringify(DslPatch.#normalized(described))}`);
    }
    for (const raw of map.rawPassthrough ?? []) entries.push(`raw ${raw}`);
    return entries.sort().join("\n");
  }
}
