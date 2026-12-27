/*
 * View preferences of this browser, not board content: they stay out of the share link. A blocked
 * storage (private mode, a policy) keeps the default and the choice for the page.
 */
const TYPE_CAPTIONS_KEY = "event-storming.typeCaptions";

/** A view preference of this browser that is on or off. */
class BrowserPreference {
  readonly #key: string;

  constructor(key: string) {
    this.#key = key;
  }

  read(): boolean | undefined {
    try {
      const stored = localStorage.getItem(this.#key);
      return stored === null ? undefined : stored !== "0";
    } catch {
      return undefined;
    }
  }

  write(visible: boolean): void {
    try {
      localStorage.setItem(this.#key, visible ? "1" : "0");
    } catch {
      // The choice still holds for this page.
    }
  }
}

/** Whether the board shows its type captions, as this browser keeps it. */
export const TYPE_CAPTIONS_PREFERENCE = new BrowserPreference(TYPE_CAPTIONS_KEY);
