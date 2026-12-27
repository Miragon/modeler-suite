/** How long the driver waits between two reads of VS Code or the webview. */
export const POLL_INTERVAL_MS = 100;

/**
 * Reads until a value holds or settles, within a timeout and at an interval.
 */
export class Poll {
  constructor(
    private readonly timeoutMs: number,
    private readonly intervalMs: number,
  ) {}

  /** Reads until `done` holds or the timeout passed, and returns the last value either way. */
  async until<T>(
    read: () => Promise<T>,
    done: (value: T) => boolean,
  ): Promise<{ value: T; met: boolean }> {
    const deadline = performance.now() + this.timeoutMs;
    for (;;) {
      const value = await read();
      if (done(value)) return { value, met: true };
      if (performance.now() >= deadline) return { value, met: false };
      await Poll.delay(this.intervalMs);
    }
  }

  /**
   * Reads until two reads an interval apart agree or the timeout passed, and returns the last value
   * either way.
   */
  async untilSettled<T>(read: () => Promise<T>): Promise<{ value: T; met: boolean }> {
    const deadline = performance.now() + this.timeoutMs;
    let previous = await read();
    for (;;) {
      await Poll.delay(this.intervalMs);
      const value = await read();
      if (value === previous) return { value, met: true };
      if (performance.now() >= deadline) return { value, met: false };
      previous = value;
    }
  }

  static delay(ms: number) {
    return new Promise<void>((done) => setTimeout(done, ms));
  }
}
