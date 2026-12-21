/** An object without its fields whose value is `undefined` (exactOptionalPropertyTypes). */
export class DefinedFields<T extends Record<string, unknown>> {
  readonly fields: T;

  constructor(record: T) {
    const defined: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record))
      if (value !== undefined) defined[key] = value;
    this.fields = defined as T;
  }
}
