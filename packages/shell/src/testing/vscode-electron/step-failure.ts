/** A failure the driver words itself keeps all its lines; Playwright's errors keep their first. */
export class StepFailure extends Error {
  /** The text a step's failure shows: all of a `StepFailure`, the first line of any other error. */
  static messageOf(error: unknown): string {
    if (error instanceof StepFailure) return error.message;
    return (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
  }
}
