/*
 * View preferences of this browser, not map content: they stay out of the share link. A blocked
 * storage (private mode, a policy) keeps the default and the choice for the page.
 */
const LEGEND_OPEN_KEY = "cm-modeler:legend-open";

export class LegendPreference {
  constructor(private readonly storageKey = LEGEND_OPEN_KEY) {}

  /** Whether the legend was open when this browser last showed it; undefined before the first toggle. */
  read(): boolean | undefined {
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored === null ? undefined : stored === "1";
    } catch {
      return undefined;
    }
  }

  write(open: boolean): void {
    try {
      localStorage.setItem(this.storageKey, open ? "1" : "0");
    } catch {
      // The choice still holds for this page.
    }
  }
}
