// The serializer writes numbers rounded to three decimals; beyond this magnitude that output
// switches to exponent notation or loses digits, so the value would not read back the same.
const MAX_UNCLAMPED_MAGNITUDE = 1e12;

/** A number as the DSL writes it and reads it back. */
export class DslNumber {
  readonly #value: number;

  constructor(value: number) {
    this.#value = value;
  }

  /** Whether the model can hold the number unclamped (offsets, sizes) and write it back unchanged. */
  isRoundTrippable(): boolean {
    return Number.isFinite(this.#value) && Math.abs(this.#value) <= MAX_UNCLAMPED_MAGNITUDE;
  }

  /** The number when the model can hold it unclamped, otherwise null. */
  roundTrippableOrNull(): number | null {
    return this.isRoundTrippable() ? this.#value : null;
  }

  /** The number rounded to the three decimals the serializer writes. */
  roundedAsWritten(): number {
    return Math.round(this.#value * 1000) / 1000;
  }
}
