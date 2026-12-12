/**
 * A version of a model as Confluence counts them; `none` is a model with no version yet.
 */
export class ModelVersion {
  static readonly none = new ModelVersion(0);

  private constructor(readonly number: number) {}

  static of(number: number): ModelVersion {
    if (!Number.isInteger(number) || number < 0) throw new Error(`Not a model version: ${number}`);
    return number === 0 ? ModelVersion.none : new ModelVersion(number);
  }

  next(): ModelVersion {
    return new ModelVersion(this.number + 1);
  }

  isNewerThan(other: ModelVersion): boolean {
    return this.number > other.number;
  }

  equals(other: ModelVersion): boolean {
    return this.number === other.number;
  }

  toString(): string {
    return String(this.number);
  }
}
