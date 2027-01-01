/**
 * A `remove` of a batch: a team goes with its interactions, and an annotation on
 * what goes is detached.
 */
import { cut, isEngineRefusal, quoted } from "@miragon/modeler-operations";

import type { BatchOp } from "./batch-op.js";
import type { TeamNode } from "./draft.js";
import { ElementWords } from "./element-words.js";
import type { TopologyElement } from "./elements.js";
import { NotesOn } from "./notes-on.js";
import type { BatchParts } from "./parts.js";

export class Removal {
  readonly #parts: BatchParts;
  readonly #op: BatchOp;
  readonly #notes: NotesOn;
  readonly #gone: string[] = [];

  constructor(parts: BatchParts, op: BatchOp) {
    this.#parts = parts;
    this.#op = op;
    this.#notes = new NotesOn(parts.draft, parts.report);
  }

  run(): void {
    for (const ref of this.#op.value.ids as string[]) {
      const element = this.#element(ref);
      if (element?.kind === "team") this.#removeTeam(element.shape);
      else if (element !== undefined) this.#remove(element);
    }
    this.#parts.requests.checkNeighbours(this.#gone, this.#op);
  }

  /** undefined for one that is not there, where the op says `ifExists` */
  #element(ref: string): TopologyElement | undefined {
    try {
      return this.#parts.refs.element(ref, this.#op);
    } catch (e) {
      if (isEngineRefusal(e) && e.code === "not-found" && this.#op.value.ifExists === true)
        return undefined;
      throw e;
    }
  }

  #removeTeam(team: TeamNode): void {
    const { draft, report, connections, removedTeams } = this.#parts;
    // read before the team goes
    const interactions = connections.on(team.id).filter((id) => !this.#goesOn(id, team));
    this.#drop({ kind: "team", shape: team });
    report.removed(team.id, `${team.type} team ${cut(team.id)} ${quoted(team.label)}`);
    removedTeams.add(team.id, this.#op);
    for (const id of interactions) {
      const shape = draft.interaction(id);
      this.#drop({ kind: "interaction", shape });
      report.removed(id, `${shape.mode} interaction ${cut(id)}, with ${cut(team.id)}`);
    }
  }

  /** whether a platform serves a stack through the interaction, which may have other lanes (triangles.ts) */
  #goesOn(interaction: string, { type }: TeamNode): boolean {
    const { draft, connections } = this.#parts;
    if (draft.began !== "lanes" || type !== "stream-aligned") return false;
    const provider = connections.before.get(interaction)?.provider ?? "";
    return draft.typeOf(provider) === "platform";
  }

  #remove(element: TopologyElement): void {
    const { id } = element.shape;
    const { kind, name } = new ElementWords(element);
    if (element.kind === "interaction") this.#parts.connections.end(id);
    this.#drop(element);
    const named = name !== undefined && element.kind !== "interaction" ? ` ${quoted(name)}` : "";
    this.#parts.report.removed(id, `${kind} ${cut(id)}${named}`);
  }

  #drop(element: TopologyElement): void {
    const { draft, connections, requests } = this.#parts;
    const { id } = element.shape;
    this.#gone.push(id);
    if (element.kind === "interaction") connections.forget(id);
    requests.end(id);
    draft.drop(element);
    if (element.kind !== "annotation") this.#notes.detach(id);
  }
}
