/**
 * A connect to a lane that a platform serves already, or serves through another connect of
 * the batch: a stack has one triangle, which stands for them all, with the aliases, the
 * notes, and what it lacks of a label and colours.
 */
import { cut, idList, quoted } from "@miragon/modeler-operations";

import type { InteractionShape } from "./draft.js";
import { NAMED } from "./named.js";
import type { NotesOn } from "./notes-on.js";
import type { BatchParts } from "./parts.js";
import type { ConnectRequest } from "./requests.js";

/** what a connect may have set of its interaction */
const OWN_KEYS = ["label", "fill", "stroke"] as const;

export class StandIn {
  readonly #parts: BatchParts;
  readonly #notes: NotesOn;
  readonly #there: InteractionShape;
  readonly #kept: string[] = [];
  readonly #taken: string[] = [];

  /** `there`: the interaction that stays */
  constructor(parts: BatchParts, notes: NotesOn, there: string) {
    this.#parts = parts;
    this.#notes = notes;
    this.#there = parts.draft.interaction(there);
  }

  /** takes the place of the interactions that `connects` asked for */
  run(platform: string, connects: readonly ConnectRequest[]): void {
    const { report, draft } = this.#parts;
    const { id } = this.#there;
    for (const { id: asked, verb } of connects) {
      const shape = draft.interaction(asked);
      this.#replace(shape);
      // one that a `set` made a service was there before the batch
      if (verb !== undefined)
        report.removed(
          asked,
          `${shape.mode} interaction ${cut(asked)}, which ${cut(id)} stands for`,
        );
      else report.withdraw(asked);
    }
    if (this.#taken.length > 0) {
      const line = `x-as-a-service interaction ${cut(id)}: ${this.#taken.join("; ")}`;
      if (draft.fresh.has(id)) report.note(line);
      else report.changed(id, line);
    }
    const lanes = idList([...new Set(connects.map(({ ends }) => ends[1]))], NAMED, "and");
    const kept = this.#kept.length > 0 ? `; it keeps ${this.#kept.join(" and ")}` : "";
    report.note(
      `${cut(platform)} serves ${lanes} through ${cut(id)}, the one triangle of its stack${kept}`,
    );
  }

  #replace(asked: InteractionShape): void {
    const { draft, refs, requests } = this.#parts;
    const { id } = this.#there;
    draft.drop(draft.elements.get(asked.id)!);
    refs.standIn(asked.id, id);
    requests.standIn(asked.id, id);
    this.#handOver(asked);
    this.#notes.attach(asked.id, id);
  }

  /** what the batch set of the interaction it asked for */
  #handOver(asked: InteractionShape): void {
    const there = this.#there;
    for (const key of OWN_KEYS) {
      const [value, has] = [asked[key], there[key]];
      if (value === undefined || value === has) continue;
      const isLabel = key === "label";
      if (has === undefined) {
        there[key] = value;
        this.#taken.push(isLabel ? `label ${quoted(value)}` : `set ${key}`);
      } else
        this.#kept.push(isLabel ? `its label ${quoted(has)} (not ${quoted(value)})` : `its ${key}`);
    }
  }
}
