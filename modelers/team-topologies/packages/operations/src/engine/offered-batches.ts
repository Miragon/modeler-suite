/**
 * The batches that the refusals of one offer to send, on a topology drawn as lanes: each is
 * run whole before it is offered. It has to pass, or to be refused with a further op to send,
 * to end no service that no op ends, and to leave every lane of the topology in its stack.
 */
import { isEngineRefusal, type ParsedOp } from "@miragon/modeler-operations";

import type { TtDocument } from "./draft.js";
import { DrawnStacks } from "./drawn-stacks.js";
import { PairEnds } from "./ends.js";
import type { Offer } from "./rehearsal.js";
import { ServedLanes } from "./served-lanes.js";
import { Ties } from "./ties.js";

/** how many batches are run for the offer of one refusal: each takes as long as the batch itself */
const TRIES = 24;

/** runs a batch from the topology as it is, whose refusals offer what `offered` has */
type Run = (ops: readonly ParsedOp[], offered: OfferedBatches) => TtDocument;

export class OfferedBatches {
  readonly #read: () => TtDocument;
  readonly #ops: readonly ParsedOp[];
  readonly #run: Run;
  readonly #tries: { left: number };

  /** `read`: the topology before the batch, a copy of its own each time; `tries`: shared by the offers that an offer leads to */
  constructor(read: () => TtDocument, ops: readonly ParsedOp[], run: Run, tries = { left: TRIES }) {
    this.#read = read;
    this.#ops = ops;
    this.#run = run;
    this.#tries = tries;
  }

  /** whether the ops up to the offer pass, and the whole batch passes or gets a further offer */
  has(offer: Offer): boolean {
    const [upTo, others] = this.#with(offer);
    if (this.#movesLane(offer.send, offer.op) || this.#outcome(upTo) !== "passes") return false;
    // the same batch need not run twice
    return others.length === 0 || this.#outcome([...upTo, ...others]) !== "refused";
  }

  /** whether the whole batch passes with ops sent before one of its own, for a refusal that says what these end or ask for */
  passes(sends: readonly Offer["send"][], op: number): boolean {
    if (this.#tries.left === 0) return false;
    this.#tries.left--;
    const sent = sends.map((send) => OfferedBatches.#parsed(send, op));
    const ops = [...this.#ops.slice(0, op), ...sent, ...this.#ops.slice(op)];
    try {
      // a refusal of that needs no offer, which would run it again and so on
      this.#run(...this.#numbered(ops, { left: 0 }));
      return true;
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      return false;
    }
  }

  /** the ops up to an offer, and those after it */
  #with({ send, op, isFirst }: Offer): readonly [ParsedOp[], ParsedOp[]] {
    const sent = OfferedBatches.#parsed(send, op);
    const upTo = [...this.#ops.slice(0, op), sent, ...(isFirst ? [this.#ops[op]!] : [])];
    return [upTo, this.#ops.slice(op + 1)];
  }

  static #parsed(send: Offer["send"], index: number): ParsedOp {
    return { index, verb: send.op as string, value: { ...send } };
  }

  #outcome(ops: readonly ParsedOp[]): "passes" | "goes on" | "refused" {
    if (this.#tries.left === 0) return "refused";
    this.#tries.left--;
    try {
      return this.#endsService(this.#run(...this.#numbered(ops))) ? "refused" : "passes";
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      return e.details?.send === undefined ? "refused" : "goes on";
    }
  }

  /** a batch of these ops, and what its refusals may offer */
  #numbered(ops: readonly ParsedOp[], tries = this.#tries): Parameters<Run> {
    const numbered = ops.map((op, index) => ({ ...op, index }));
    return [numbered, new OfferedBatches(this.#read, numbered, this.#run, tries)];
  }

  /**
   * A lane leaves its stack with a move, also where the batch makes it another team. One that
   * stands in none, beside or below its platform, may go into one, and so may one that no platform
   * serves, or none any more, before a connect that gives it to one, but not to have the platform
   * of the others there serve it too
   */
  #movesLane({ op, ids, ...hint }: Offer["send"], at: number): boolean {
    if (op !== "move") return false;
    const doc = this.#read();
    const moved = doc.nodes.filter(
      ({ id, type }) => type === "stream-aligned" && (ids as readonly string[]).includes(id),
    );
    if (moved.length === 0) return false;
    if (!("above" in hint) && !("below" in hint)) return true;
    const ends = new PairEnds(doc);
    const served = new ServedLanes(doc, ends);
    const teams = { teams: doc.nodes, flows: doc.flows, notes: [] };
    const drawn = new DrawnStacks(teams, served, new Ties(ends));
    const inStack = moved.filter(({ id }) => {
      const { lanes, platforms } = drawn.of(id);
      return lanes.length + platforms.length > 1;
    });
    const lanes = inStack.map(({ id }) => id);
    const isService = this.#ops[at]!.value.mode === "x-as-a-service";
    const platforms = lanes.flatMap((lane) => [...served.servingOf(lane)]);
    // where no platform serves them, only the lanes of another stack are a place to go to
    const isIn = (anchor: unknown): boolean =>
      lanes.some((id) => drawn.of(id).lanes.includes(anchor as string));
    const mayGo = platforms.length > 0 || ("below" in hint && !isIn(hint.below));
    const anchor = (hint.below ?? hint.above) as string;
    return lanes.length > 0 && !(isService && mayGo && this.#areLeft(lanes, at, anchor));
  }

  /**
   * Whether no platform serves the lanes any more after the ops before a connect, and the lane they
   * are to go to is served by its platform, one of the batch or none
   */
  #areLeft(lanes: readonly string[], at: number, anchor: string): boolean {
    const ops = this.#ops.slice(0, at);
    const { provider } = this.#ops[at]!.value;
    const before = this.#read();
    try {
      const offered = new OfferedBatches(this.#read, ops, this.#run, { left: 0 });
      const doc = ops.length === 0 ? before : this.#run(ops, offered);
      const now = new ServedLanes(doc, new PairEnds(doc));
      const isNew = (id: string): boolean => !before.nodes.some((team) => team.id === id);
      const there = now.servingOf(anchor);
      const isTheirs = there.some((id) => id === provider || isNew(id));
      return (there.length === 0 || isTheirs) && !lanes.some((lane) => now.isServed(lane));
    } catch (e) {
      if (!isEngineRefusal(e)) throw e;
      return false;
    }
  }

  /** whether a platform serves a lane less that is still there, though no op took its triangle */
  #endsService(drawn: TtDocument): boolean {
    const doc = this.#read();
    const before = new PairEnds(doc);
    const modes = new Map(drawn.interactions.map(({ id, mode }) => [id, mode]));
    const teams = new Set(drawn.nodes.map(({ id }) => id));
    // a triangle that went with its lane has the platform serve the others through another one
    const isEnded = (id: string, lane: string): boolean =>
      modes.has(id) ? modes.get(id) !== "x-as-a-service" : teams.has(lane);
    const ended = new Set(
      [...before.byId].flatMap(([id, { provider, between }]) =>
        provider !== undefined && isEnded(id, between![0]) ? [provider] : [],
      ),
    );
    return new ServedLanes(doc, before).isLessIn(
      new ServedLanes(drawn, new PairEnds(drawn)),
      (team) => !teams.has(team) || ended.has(team),
    );
  }
}
