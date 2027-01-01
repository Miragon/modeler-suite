/**
 * The Team Topology engine (docs/local-designiq-phase-2.md, 4.4): a batch of
 * operations or a layout mode on a `.tt` or `.ttm.json` text, read and written
 * with the schema model the canvas uses (read.ts). Pure and synchronous inside
 * (the contract's promise only wraps it): the ops are checked against their
 * closed schemas before the text is read (ops.ts), then applied in order and
 * placed (apply.ts, place.ts), every pair of the topology kept.
 *
 * The text it answers is the serializer's canonical form, read back before it
 * is answered; a file that was not in it is normalized with a note, a file of
 * an older version is written as version 3 with a note. An element whose numbers
 * the write rounds is named in a line (rounding.ts).
 */
import type {
  EngineContext,
  EngineOutput,
  ModelEngine,
  ModelLayoutMode,
  ParsedOp,
} from "@miragon/modeler-operations";
import {
  cut,
  EngineRefusal,
  isEngineRefusal,
  parseOps,
  WORD_CAP,
} from "@miragon/modeler-operations";

import { type BatchWay, type DrawnBatch, TopologyBatch } from "./apply.js";
import { OutOfBounds } from "./bounds.js";
import type { TtDocument } from "./draft.js";
import { FirstTeams } from "./first-teams.js";
import type { LayoutResult } from "./layout.js";
import { OfferedBatches } from "./offered-batches.js";
import { CATALOG, FORMATS, HINTS, SPECS } from "./ops.js";
import { TopologyText } from "./read.js";
import { Redraw } from "./redraw.js";
import { Repair } from "./repair.js";
import { Rounding } from "./rounding.js";
import { TeamsAnew } from "./teams-anew.js";
import { Tidy } from "./tidy.js";

const LAYOUT_MODES: readonly ModelLayoutMode[] = ["tidy", "redraw", "repair"];

/** a call of the engine on a text */
class EngineCall {
  readonly #text: string;
  readonly #ctx: EngineContext;

  constructor(text: string, ctx: EngineContext) {
    this.#text = text;
    this.#ctx = ctx;
  }

  /** one batch on the text */
  apply(raw: readonly unknown[]): EngineOutput {
    const { words } = this.#ctx;
    const ops = parseOps(
      raw,
      { specs: SPECS, placement: HINTS, formats: FORMATS },
      words.operations,
    );
    const source = new TopologyText(this.#text);
    const read = source.read(words);
    const { batch, placed } = EngineCall.#drawn(ops, () => source.read(words).doc);
    const { created, aliases, changed, removed, notes, ids } = batch.report;
    const format = [...placed, ...new Rounding(batch.doc).lines()];
    const text = this.#written(batch.doc, "the change");
    return {
      text,
      unchanged: text === this.#text,
      report: {
        created: [...created],
        ...(Object.keys(aliases).length > 0 ? { aliases: { ...aliases } } : {}),
        changed: [...changed],
        removed: [...removed],
        notes: [...read.notes, ...notes],
        ...(format.length > 0 ? { format } : {}),
      },
      ids: { created: [...ids.created], changed: [...ids.changed], removed: [...ids.removed] },
    };
  }

  /** `read`: the topology, a copy of its own each time; `offered`: the batches that a refusal may offer */
  static #drawn(
    ops: readonly ParsedOp[],
    read: () => TtDocument,
    offered: OfferedBatches = new OfferedBatches(
      read,
      ops,
      (others, further) => EngineCall.#drawn(others, read, further).batch.doc,
    ),
  ): DrawnBatch {
    const doc = read();
    if (FirstTeams.isDue(doc)) return new FirstTeams(read, ops, offered).run();
    const batch = new TopologyBatch(doc);
    const leaving = { isLeaving: true };
    const isRetyped = batch.areLanes && TeamsAnew.areRetyped(ops);
    const first = isRetyped ? EngineCall.#tried(ops, read, leaving) : undefined;
    if (first !== undefined && !isEngineRefusal(first)) return first;
    try {
      // a refusal offers an op to send on lanes alone
      return { batch, placed: batch.run(ops, batch.areLanes ? offered : undefined) };
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      let refusal = e;
      const ways: readonly BatchWay[] = [
        ...(batch.mayGoUnder ? [{ isUnder: true }] : []),
        ...(batch.mayCome ? [{ isComing: true }] : []),
      ];
      for (const way of ways) {
        const other = EngineCall.#tried(ops, read, way);
        if (!isEngineRefusal(other)) return other;
        // that two teams do not face each other says less than what is in the way of one that goes there
        const isApart = e.code === "not-facing" && e.details.send === undefined;
        if (way.isComing && isApart && other.code === "no-room") refusal = other;
      }
      // of the two refusals the one of a later op says what is in the way; now with what to send
      if (first !== undefined && EngineCall.#isLater(first, e, ops))
        new TopologyBatch(read(), leaving).run(ops, offered);
      throw refusal;
    }
  }

  /** the batch done another way, or what refuses it there */
  static #tried(
    ops: readonly ParsedOp[],
    read: () => TtDocument,
    way: BatchWay,
  ): DrawnBatch | EngineRefusal {
    const batch = new TopologyBatch(read(), way);
    try {
      return { batch, placed: batch.run(ops) };
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      if (!batch.mayGoUnder || way.isUnder) return e;
      const other = EngineCall.#tried(ops, read, { ...way, isUnder: true });
      return isEngineRefusal(other) ? e : other;
    }
  }

  /**
   * Whether the one names a later op than the other, which comes after all where it names none.
   * A retype that it names is not in the way: in place that changes no more than a type.
   */
  static #isLater(one: EngineRefusal, other: EngineRefusal, ops: readonly ParsedOp[]): boolean {
    const { op } = one.details;
    if (op === undefined || ops[op]?.verb === "retype") return false;
    return op > (other.details.op ?? Infinity);
  }

  /** a layout pass on the text */
  layout(mode: ModelLayoutMode): EngineOutput {
    if (!LAYOUT_MODES.includes(mode)) {
      throw new EngineRefusal(
        "usage",
        `the Team Topology has no layout mode ${cut(String(mode), WORD_CAP)}; its modes: ${LAYOUT_MODES.join(", ")}`,
        "usage",
      );
    }
    const { doc, notes } = new TopologyText(this.#text).read(this.#ctx.words);
    const done = this.#layOut(doc, mode);
    const text = this.#written(doc, mode);
    const format = [...done.format, ...new Rounding(doc).lines()];
    return {
      text,
      unchanged: text === this.#text,
      report: {
        created: [],
        changed: [],
        removed: [],
        notes: [...notes, ...done.notes],
        ...(format.length > 0 ? { format } : {}),
      },
      ids: { created: [], changed: [], removed: [] },
    };
  }

  #layOut(doc: TtDocument, mode: ModelLayoutMode): LayoutResult {
    switch (mode) {
      case "tidy":
        return new Tidy(doc, this.#ctx.words).run();
      case "redraw":
        return new Redraw(doc, this.#ctx.words).run();
      case "repair":
        return new Repair(doc).run();
    }
  }

  /** the text of a topology `what` changed, after a net: nothing the engine changed lies outside its bounds */
  #written(doc: TtDocument, what: string): string {
    const far = OutOfBounds.first(doc);
    if (far !== undefined) throw far.after(what);
    return new TopologyText(this.#text).rewritten(doc);
  }
}

export const teamTopologyEngine: ModelEngine = {
  notation: "team-topologies",
  catalog: CATALOG,
  layoutModes: LAYOUT_MODES,
  apply: async (text, ops, ctx) => new EngineCall(text, ctx).apply(ops),
  layout: async (text, mode, ctx) => new EngineCall(text, ctx).layout(mode),
};
