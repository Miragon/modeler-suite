/**
 * The ways in which a batch can be drawn, each tried on a copy of its own where the ones before it
 * are refused. On lanes a team that the batch makes another type gets the place of that type
 * (teams-anew.ts): all of them do, or else each that can. Then every team stays where it stands.
 * Each of these is also tried with a team under the end of its lane, not beside it, and with one
 * that comes to a lane from the teams beside them.
 */
import { type EngineRefusal, isEngineRefusal, type ParsedOp } from "@miragon/modeler-operations";

import { type BatchWay, type DrawnBatch, TopologyBatch } from "./apply.js";
import type { TtDocument } from "./draft.js";
import type { OfferedBatches } from "./offered-batches.js";

/** as many teams of another type are tried one by one */
const MANY = 8;

/** the batch as drawn, or what refuses it */
type Outcome = DrawnBatch | EngineRefusal;

export class BatchWays {
  readonly #ops: readonly ParsedOp[];
  readonly #read: () => TtDocument;
  readonly #offered: OfferedBatches;
  /** the teams that the batch makes another type, as the last way read them */
  #retyped: readonly string[] = [];

  /** `read`: the topology, a copy of its own each time; `offered`: the batches that a refusal may offer */
  constructor(ops: readonly ParsedOp[], read: () => TtDocument, offered: OfferedBatches) {
    this.#ops = ops;
    this.#read = read;
    this.#offered = offered;
  }

  /** the first way that is drawn; else throws the refusal that says what is in the way */
  run(): DrawnBatch {
    const isRetyped = this.#ops.some(({ verb }) => verb === "retype");
    const leaving = isRetyped ? this.#leaving() : undefined;
    if (leaving !== undefined && !isEngineRefusal(leaving)) return leaving;
    const still = this.#tried({}, true);
    if (!isEngineRefusal(still)) return still;
    if (leaving === undefined || !this.#isLater(leaving, still)) throw still;
    // once more, now with what to send
    const offering = this.#tried({ leaving: "all" }, true);
    if (!isEngineRefusal(offering)) return offering;
    throw offering;
  }

  /** with each team of another type in the place of that, or those of them that can go */
  #leaving(): Outcome {
    const all = this.#tried({ leaving: "all" });
    const teams = this.#retyped;
    if (!isEngineRefusal(all) || teams.length < 2 || teams.length > MANY) return all;
    const going = new Set<string>();
    let some: Outcome = all;
    for (const id of teams) {
      const other = this.#tried({ leaving: new Set([...going, id]) });
      if (isEngineRefusal(other)) continue;
      some = other;
      going.add(id);
    }
    return some;
  }

  /** the batch done one way, and where that is refused in the ways next to it; `isOffering`: a refusal offers an op to send */
  #tried(way: BatchWay, isOffering = false): Outcome {
    const batch = new TopologyBatch(this.#read(), way);
    try {
      // columns have their own offers
      return {
        batch,
        placed: batch.run(this.#ops, isOffering && batch.areLanes ? this.#offered : undefined),
      };
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      this.#retyped = batch.retyped;
      return this.#further(batch, way, e);
    }
  }

  /** the ways next to one that was refused; the refusal of that, or one that says more */
  #further(batch: TopologyBatch, way: BatchWay, refusal: EngineRefusal): Outcome {
    const isPlain = !way.isUnder && !way.isComing;
    if (batch.mayGoUnder && !way.isUnder) {
      const under = this.#tried({ ...way, isUnder: true });
      if (!isEngineRefusal(under)) return under;
    }
    if (!batch.mayCome || !isPlain) return refusal;
    const coming = this.#tried({ ...way, isComing: true });
    if (!isEngineRefusal(coming)) return coming;
    // that two teams do not face each other says less than what is in the way of one that goes there
    const isApart = refusal.code === "not-facing" && refusal.details.send === undefined;
    return isApart && coming.code === "no-room" ? coming : refusal;
  }

  /**
   * Whether the refusal with the teams in their new places names a later op than the one in place,
   * which comes after all ops where it names none, or the same: then what it says holds for the
   * other ops alone too. A retype that it names is not in the way, as in place that changes a type alone.
   */
  #isLater(leaving: EngineRefusal, still: EngineRefusal): boolean {
    const { op } = leaving.details;
    if (op === undefined || this.#ops[op]?.verb === "retype") return false;
    return op >= (still.details.op ?? Infinity);
  }
}
