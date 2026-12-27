/**
 * The address the page was opened at, as the web app reads it.
 */
export class PageAddress {
  constructor(private readonly search: string) {}

  /** Whether the page was opened to bring the example back: `?reset` in its address. */
  resetRequested(): boolean {
    return new URLSearchParams(this.search).has("reset");
  }
}
