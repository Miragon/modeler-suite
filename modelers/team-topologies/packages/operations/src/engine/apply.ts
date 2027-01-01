/**
 * A batch of Team Topology operations on a topology (docs/local-designiq-phase-2.md,
 * 4.4): the model ops in their order, then the placement pass (place.ts), which
 * places what the batch added, moves what it moved, seats what it connected and
 * keeps every pair. An id never changes: a rename is a label, a retype a team's type.
 * No element changes its size but a platform that widens, a flow of change that goes on
 * reaching over the teams (flow-spans.ts), an interaction the batch connected and then
 * set to another mode, and what spans several lanes (lane-batch.ts).
 *
 * The connect rules hold for every op that could break them, not only for connect:
 * a `set` of an interaction's mode and a `retype` (service-rules.ts), and a `remove`
 * that would leave an interaction on teams it did not connect (removed-teams.ts).
 */
import { cut, joinWords, type ParsedOp, quoted } from "@miragon/modeler-operations";
import type { TeamType } from "@miragon/team-topologies-schema-model";

import type { Began } from "./arrangement.js";
import { BatchOp } from "./batch-op.js";
import type { TtDocument } from "./draft.js";
import { ElementWords } from "./element-words.js";
import { KeyChanges } from "./key-changes.js";
import { LaneBatch } from "./lane-batch.js";
import { NewElement } from "./new-element.js";
import { NewInteraction } from "./new-interaction.js";
import type { OfferedBatches } from "./offered-batches.js";
import { HINTS } from "./ops.js";
import { BatchParts } from "./parts.js";
import { Removal } from "./remove.js";
import type { BatchReport } from "./report.js";
import { ServiceRules } from "./service-rules.js";

/** a batch that has run, and the lines of where it put things */
export interface DrawnBatch {
  readonly batch: TopologyBatch;
  readonly placed: readonly string[];
}

export class TopologyBatch {
  readonly #parts: BatchParts;
  /** the stream-aligned teams drawn as lanes; undefined where they are columns */
  readonly #lanes: LaneBatch | undefined;

  /**
   * `doc`: the batch's own, which it changes; `began`: what its stream-aligned teams count as, where
   * that is not for the drawing to say; `isUnder`: whether teams go under the end of a lane that they are
   * to work with, not beside it
   */
  constructor(doc: TtDocument, began?: Began, isUnder = false) {
    this.#parts = new BatchParts(doc, began);
    if (this.#parts.draft.began === "lanes") this.#lanes = new LaneBatch(this.#parts, isUnder);
  }

  /** whether the ops add and connect alone, which ends nothing */
  static #areMore(ops: readonly ParsedOp[]): boolean {
    return ops.every(({ verb }) => ["add", "connect", "title"].includes(verb));
  }

  /** the topology as the batch leaves it */
  get doc(): TtDocument {
    return this.#parts.draft.doc;
  }

  /** whether the topology had its stream-aligned teams as lanes */
  get areLanes(): boolean {
    return this.#lanes !== undefined;
  }

  /** whether a team went beside a lane that could go under the end of that */
  get mayGoUnder(): boolean {
    return this.#lanes?.mayGoUnder === true;
  }

  /** what the ops did */
  get report(): BatchReport["result"] {
    const { result } = this.#parts.report;
    return {
      ...result,
      created: this.#eachOnce(result.created),
      changed: this.#eachOnce(result.changed),
      removed: this.#eachOnce(result.removed),
      notes: this.#eachOnce(result.notes),
    };
  }

  /** the ops in their order, then the placement; answers the lines of what that did; `offered`: the batches a refusal may offer */
  run(ops: readonly ParsedOp[], offered?: OfferedBatches): string[] {
    for (const parsed of ops) this.#run(parsed.verb, new BatchOp(parsed));
    const { draft, connections, requests, removedTeams, report } = this.#parts;
    this.#lanes?.run(offered);
    removedTeams.check(draft, connections);
    const placed = requests.run(draft, connections, offered);
    const drawn = this.#lanes?.lines() ?? [];
    for (const line of this.#lanes?.check(TopologyBatch.#areMore(ops)) ?? []) report.note(line);
    return this.#eachOnce([...drawn, ...placed]);
  }

  /** an op sent twice says the same again: the last stays, as what came between may have undone the first; columns say every line */
  #eachOnce(lines: readonly string[]): string[] {
    return this.#lanes === undefined ? [...lines] : [...new Set(lines.toReversed())].reverse();
  }

  #run(verb: string, op: BatchOp): void {
    switch (verb) {
      case "add":
        new NewElement(this.#parts, op).run();
        break;
      case "connect":
        new NewInteraction(this.#parts, op).run();
        break;
      case "set":
        new KeyChanges(this.#parts, op).run();
        break;
      case "retype":
        this.#retype(op);
        break;
      case "move":
        this.#move(op);
        break;
      case "remove":
        new Removal(this.#parts, op).run();
        break;
      case "title":
        this.#title(op);
        break;
    }
  }

  #retype(op: BatchOp): void {
    const { draft, refs, report, connections } = this.#parts;
    const element = refs.element(op.value.id as string, op);
    const { id } = element.shape;
    if (element.kind !== "team") {
      const instead = element.kind === "interaction" ? " (set changes an interaction's mode)" : "";
      throw op.usage(
        `${cut(id)} is ${new ElementWords(element).aKind}; retype takes a team${instead}`,
        [id],
      );
    }
    const team = element.shape;
    const was = team.type;
    const type = op.value.kind as TeamType;
    if (type === was) return;
    if (type === "platform") new ServiceRules(draft, connections).checkPlatform(id, op);
    team.type = type;
    report.changed(id, `team ${cut(id)}: ${was} -> ${type}`);
  }

  #move(op: BatchOp): void {
    const { refs, requests } = this.#parts;
    const hint = refs.anchor(op);
    if (hint === undefined)
      throw op.usage(`move names where, with one of ${joinWords(HINTS, "or")}`);
    const ids = (op.value.ids as string[]).map((ref) => refs.element(ref, op).shape.id);
    requests.add({ kind: "move", ids, op: op.at.op, hint });
  }

  #title(op: BatchOp): void {
    const title = op.value.name as string;
    if (this.#parts.draft.setTitle(title))
      this.#parts.report.changedTopology(`title ${quoted(title)}`);
  }
}
