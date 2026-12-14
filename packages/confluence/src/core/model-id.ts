/**
 * A model's id in Confluence: the id of its custom content. Checked once, where it is made.
 */
export class ModelId {
  private constructor(readonly value: string) {}

  static of(value: string): ModelId {
    if (!/^[^\s/]+$/.test(value)) throw new Error(`Not a model id: "${value}"`);
    return new ModelId(value);
  }

  /** The model's realtime channel: its open copies and the MCP tools meet on it. */
  realtimeChannel(): string {
    return `miragon-model-${this.value}`;
  }

  equals(other: ModelId): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
