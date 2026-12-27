/** What a contract call rejects with for something it caught: an `Error`, whatever was thrown. */
export class CaughtError {
  private constructor(private readonly thrown: unknown) {}

  static of(thrown: unknown): Error {
    return new CaughtError(thrown).asError();
  }

  asError(): Error {
    return this.thrown instanceof Error ? this.thrown : new Error(String(this.thrown));
  }
}
