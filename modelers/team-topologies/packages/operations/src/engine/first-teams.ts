/**
 * A batch on a topology without stream-aligned teams: the first ones become lanes, or
 * columns where the ops put one beside another, and where lanes cannot say what they ask for (two
 * teams that work with a platform which serves a third), which a line of the report says. Columns
 * that would say more or less than that are none: the answer is that of the lanes.
 */
import { type EngineRefusal, isEngineRefusal, type ParsedOp } from "@miragon/modeler-operations";
import { lanesStackedAbove } from "@miragon/team-topologies-schema-model/interactions";

import { type DrawnBatch, TopologyBatch } from "./apply.js";
import { TeamArrangement } from "./arrangement.js";
import { BatchOp } from "./batch-op.js";
import type { TtDocument } from "./draft.js";
import { PairEnds } from "./ends.js";
import type { OfferedBatches } from "./offered-batches.js";

export class FirstTeams {
  readonly #read: () => TtDocument;
  readonly #ops: readonly ParsedOp[];
  readonly #offered: OfferedBatches;

  /** `read`: the topology as it is, a copy of its own each time; `offered`: the batches a refusal may offer */
  constructor(read: () => TtDocument, ops: readonly ParsedOp[], offered: OfferedBatches) {
    this.#read = read;
    this.#ops = ops;
    this.#offered = offered;
  }

  static isDue({ nodes }: TtDocument): boolean {
    return !nodes.some(({ type }) => type === "stream-aligned");
  }

  run(): DrawnBatch {
    let lanes: DrawnBatch;
    try {
      lanes = this.#draw("lanes");
    } catch (e) {
      return this.#columns(FirstTeams.#refusal(e));
    }
    return this.#areColumns(lanes.batch.doc) ? this.#columns(lanes) : lanes;
  }

  /** whether the ops ask for columns: they put teams beside each other, and leave the place of no other open */
  #areColumns(drawn: TtDocument): boolean {
    const ops = this.#ops.map((op) => new BatchOp(op));
    const moved = new Set(ops.flatMap(({ at, value }) => (at.verb === "move" ? value.ids : [])));
    const isOpen = (op: BatchOp): boolean =>
      op.value.kind === "stream-aligned" &&
      op.hint() === undefined &&
      !moved.has(op.value.as ?? op.value.id);
    const open = ops.filter((op) => op.at.verb === "add" && isOpen(op));
    return open.length < 2 && TeamArrangement.areAbreast(drawn.nodes);
  }

  #draw(arrangement: "lanes" | "columns"): DrawnBatch {
    const batch = new TopologyBatch(this.#read(), { began: arrangement });
    return { batch, placed: batch.run(this.#ops, this.#offered) };
  }

  /** `lanes`: what those answer, where columns are no better */
  #columns(lanes: DrawnBatch | EngineRefusal): DrawnBatch {
    try {
      const columns = this.#draw("columns");
      if (FirstTeams.#isRight(columns.batch.doc))
        return isEngineRefusal(lanes) ? FirstTeams.#instead(columns, lanes) : columns;
    } catch (e) {
      const other = FirstTeams.#refusal(e);
      // an op that helps in columns helps the batch, where lanes know of none
      const isHelp = other.details?.send !== undefined;
      if (isEngineRefusal(lanes) && lanes.details?.send === undefined && isHelp) throw other;
    }
    if (isEngineRefusal(lanes)) throw lanes;
    return lanes;
  }

  /** the columns say why they are no lanes, as every later batch keeps them */
  static #instead({ batch, placed }: DrawnBatch, { message }: EngineRefusal): DrawnBatch {
    // what its first clause says: the others offer another batch
    const [why] = message.replace(/^op \d+ \(\w+\): /, "").split("; ");
    return { batch, placed: [`drawn in columns, not lanes: ${why}`, ...placed] };
  }

  /** what the other arrangement may answer; an error of the engine's own goes on */
  static #refusal(e: unknown): EngineRefusal {
    if (isEngineRefusal(e) && e.category !== "internal") return e;
    throw e;
  }

  /**
   * Whether every service reads as one (none is that of a platform beside a subsystem), and no
   * platform serves a lane that no op names (one that a move puts above a lane it does serve).
   */
  static #isRight(doc: TtDocument): boolean {
    const { byId } = new PairEnds(doc);
    const services = doc.interactions.filter(({ mode }) => mode === "x-as-a-service");
    if (services.some(({ id }) => byId.get(id)?.provider === undefined)) return false;
    const ends = [...byId.values()];
    return lanesStackedAbove(doc, ends).every(({ provider, lanes }) =>
      lanes.every((lane) => ends.some((e) => e.provider === provider && e.between?.[0] === lane)),
    );
  }
}
