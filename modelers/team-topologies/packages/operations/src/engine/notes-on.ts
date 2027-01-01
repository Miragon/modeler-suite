/** The annotations on each element of a topology, read once: for a `remove` of a batch, and for the triangles that lanes give up. */
import { cut, quoted } from "@miragon/modeler-operations";

import type { TextAnnotation } from "./draft.js";
import { ListsByKey } from "./lists-by-key.js";
import type { BatchReport } from "./report.js";
import type { TopologyDraft } from "./topology-draft.js";

export class NotesOn {
  readonly #draft: TopologyDraft;
  readonly #report: BatchReport;
  /** in the topology's order */
  readonly #notes = new ListsByKey<TextAnnotation>();

  constructor(draft: TopologyDraft, report: BatchReport) {
    this.#draft = draft;
    this.#report = report;
    for (const note of draft.annotations())
      if (note.attachedTo !== undefined) this.#notes.add(note.attachedTo, note);
  }

  /** the element is gone, its notes stay on nothing */
  detach(id: string): void {
    for (const note of this.on(id)) {
      delete note.attachedTo;
      this.#report.changed(note.id, `annotation ${cut(note.id)}: detached, ${cut(id)} removed`);
    }
  }

  /** `other` stands for the element from now on */
  attach(id: string, other: string): void {
    for (const note of this.on(id)) {
      note.attachedTo = other;
      const what = `annotation ${cut(note.id)}`;
      if (this.#draft.fresh.has(note.id)) {
        this.#report.withdraw(note.id);
        this.#report.created(note.id, `${what} ${quoted(note.text)} on ${cut(other)}`);
      } else this.#report.changed(note.id, `${what}: on ${cut(other)}`);
    }
  }

  /** those on an element, in the topology's order */
  on(id: string): TextAnnotation[] {
    return this.#notes.of(id).filter((n) => this.#draft.holds(n));
  }
}
