/**
 * What a batch of Team Topology operations did, in lines of ids (cut as the outline
 * cuts them), kind words, names and key names, and the ids whose name, kind or pair
 * it changed, whole, for the gate's safety net.
 */
import { cut } from "@miragon/modeler-operations";

/** a batch's report, and the ids of what it touched */
interface BatchResult {
  readonly created: readonly string[];
  readonly changed: readonly string[];
  readonly removed: readonly string[];
  readonly notes: readonly string[];
  readonly aliases: Readonly<Record<string, string>>;
  readonly ids: {
    readonly created: readonly string[];
    readonly changed: readonly string[];
    readonly removed: readonly string[];
  };
}

/** a line of the report, and the element it declares; none for a change of the topology itself */
interface Entry {
  readonly id: string | undefined;
  readonly line: string;
}

/** the lines of one kind, and the ids they declare */
class Entries {
  #entries: Entry[] = [];
  readonly #settled = new Set<Entry>();

  add(entry: Entry): void {
    this.#entries.push(entry);
  }

  /** what was said of an element so far stays: a remove took it, and another one may get its id */
  settle(id: string): void {
    for (const entry of this.#entries) if (entry.id === id) this.#settled.add(entry);
  }

  /** takes back what was said of an element */
  withdraw(id: string): void {
    this.#entries = this.#entries.filter((e) => e.id !== id || this.#settled.has(e));
  }

  get lines(): string[] {
    return this.#entries.map(({ line }) => line);
  }

  /** one for each line that is about an element */
  get ids(): string[] {
    return this.#entries.flatMap(({ id }) => (id === undefined ? [] : [id]));
  }

  has(id: string): boolean {
    return this.#entries.some((e) => e.id === id);
  }
}

/** the report of a batch while its ops run */
export class BatchReport {
  readonly #created = new Entries();
  readonly #changed = new Entries();
  readonly #removed = new Entries();
  readonly #notes: string[] = [];
  readonly #aliases: Record<string, string> = {};

  get result(): BatchResult {
    return {
      created: this.#created.lines,
      changed: this.#changed.lines,
      removed: this.#removed.lines,
      notes: [...this.#notes],
      aliases: { ...this.#aliases },
      ids: {
        created: this.#created.ids,
        // each once, however many lines name it
        changed: [...new Set(this.#changed.ids)],
        removed: this.#removed.ids,
      },
    };
  }

  created(id: string, line: string): void {
    this.#created.add({ id, line });
  }

  changed(id: string, line: string): void {
    this.#changed.add({ id, line });
  }

  /** a change of the topology itself, which declares no element */
  changedTopology(line: string): void {
    this.#changed.add({ id: undefined, line });
  }

  removed(id: string, line: string): void {
    this.#created.settle(id);
    this.#changed.settle(id);
    this.#removed.add({ id, line });
  }

  /** an element the batch added is not there in the end, as if no op had asked for it */
  withdraw(id: string): void {
    this.#created.withdraw(id);
    this.#changed.withdraw(id);
  }

  /** whether an op of the batch removed something of that id */
  hasRemoved(id: string): boolean {
    return this.#removed.has(id);
  }

  note(line: string): void {
    this.#notes.push(line);
  }

  alias(as: string, id: string): void {
    this.#aliases[as] = cut(id);
  }
}
