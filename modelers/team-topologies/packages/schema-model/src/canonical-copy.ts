/** The canonical copy of the fields this modeler does not know; not part of the package's API. */

/**
 * A container in several places is copied at each, so one holding its level below twice doubles the
 * memory per level: a copy counts the entries of every container it copies again.
 */
const MAX_REPEATED_ENTRIES = 1_000_000;

/**
 * A copier for one document. JSON objects have no key order, so nested keys are sorted too: equal
 * data, equal bytes. A value that sits in several places is copied at each of them, and its
 * entries count at every place after the first: past {@link MAX_REPEATED_ENTRIES} such repeated
 * entries it throws, and so does a value that contains itself.
 */
export class CanonicalCopier {
  // Only the containers on the current path: one object in several places is no cycle.
  readonly #ancestors = new Set<object>();
  readonly #copiedContainers = new WeakSet<object>();
  #repeatedEntries = 0;

  /** Copies one value into canonical form. */
  copy(value: unknown): unknown {
    if (value === null || typeof value !== "object") return value;
    if (this.#ancestors.has(value)) throw new Error("Cannot serialize a cyclic document.");
    if (this.#copiedContainers.has(value)) {
      this.#repeatedEntries += Array.isArray(value) ? value.length : Object.keys(value).length;
      if (this.#repeatedEntries > MAX_REPEATED_ENTRIES) {
        throw new Error(
          `Cannot serialize a document whose shared objects and arrays would repeat more than ${MAX_REPEATED_ENTRIES} entries.`,
        );
      }
    } else {
      this.#copiedContainers.add(value);
    }
    this.#ancestors.add(value);
    const record = value as Record<string, unknown>;
    const copied = Array.isArray(value)
      ? value.map((item: unknown) => this.copy(item))
      : Object.fromEntries(
          Object.keys(record)
            .filter((key) => record[key] !== undefined)
            .sort()
            .map((key) => [key, this.copy(record[key])]),
        );
    this.#ancestors.delete(value);
    return copied;
  }

  /** The fields of `value` outside `knownFields`, copied, or undefined when there are none. */
  foreignFields(
    value: object,
    knownFields: readonly string[],
  ): Readonly<Record<string, unknown>> | undefined {
    const record = value as Record<string, unknown>;
    const names = Object.keys(record)
      .filter((name) => !knownFields.includes(name) && record[name] !== undefined)
      .sort();
    if (names.length === 0) return undefined;
    return Object.fromEntries(names.map((name) => [name, this.copy(record[name])]));
  }

  /**
   * `known` followed by the foreign fields of `source`, copied. Built from entries, never by
   * assignment, so a field named `__proto__` stays a field instead of replacing the prototype.
   */
  withForeignFields<T extends object>(
    known: T,
    source: object | undefined,
    knownFields: readonly string[],
  ): T {
    const foreign = source ? this.foreignFields(source, knownFields) : undefined;
    if (!foreign) return known;
    return Object.fromEntries([...Object.entries(known), ...Object.entries(foreign)]) as T;
  }
}
