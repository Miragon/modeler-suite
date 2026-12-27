import type { PaletteReadOnlyState } from "./types.js";

/**
 * The lock of `setReadOnly(true)` and its marks, which may follow after a delay.
 */
export class ReadOnlyLock {
  #locked = false;
  #shown = false;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** `apply` runs after every change of the lock or its marks, `isClosed` stops a late mark. */
  constructor(
    private readonly apply: () => void,
    private readonly isClosed: () => boolean,
  ) {}

  get locked(): boolean {
    return this.#locked;
  }

  get shown(): boolean {
    return this.#shown;
  }

  state(): PaletteReadOnlyState {
    return { locked: this.#locked, shown: this.#shown };
  }

  set(locked: boolean, delayMs: number): void {
    if (!locked) {
      this.cancel();
      this.#locked = false;
      this.#shown = false;
    } else {
      this.#locked = true;
      // Repeated invalid imports while typing keep the first timer, like the status box.
      if (!this.#shown && this.#timer === undefined) {
        if (delayMs > 0) this.#timer = setTimeout(() => this.#showMarks(), delayMs);
        else this.#shown = true;
      }
    }
    this.apply();
  }

  cancel(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #showMarks(): void {
    this.#timer = undefined;
    if (this.isClosed() || !this.#locked) return;
    this.#shown = true;
    this.apply();
  }
}
