interface Identified {
  readonly id: string;
}

/** Items in the order of their ids by UTF-16 code unit, the same on every machine. */
export class CodeUnitOrder<T extends Identified> {
  readonly #items: Iterable<T>;

  constructor(items: Iterable<T>) {
    this.#items = items;
  }

  sorted(): T[] {
    return [...this.#items].sort((first, second) => CodeUnitOrder.compareIds(first, second));
  }

  // Not localeCompare: its order follows the runtime's locale and ICU data, so two machines would
  // put the same board in different orders.
  static compareIds(first: Identified, second: Identified): number {
    return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
  }
}
