/** Measures, from its start on, how long a step or a run took, in whole milliseconds. */
export class Stopwatch {
  readonly #started = performance.now();

  elapsed(): number {
    return Math.round(performance.now() - this.#started);
  }
}
