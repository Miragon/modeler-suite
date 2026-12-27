import type { Appearance } from "../core/index.js";
import type { ShowHooks } from "./harness.js";
export { CREATE_WAIT_MS, HOVER_MARGIN_MS, PARK, POLL_MS } from "./kit-page.js";

/*
 * What every case shares: its appearance and islands. Its sizes are the `CaseSizes`', its outcomes
 * the `CaseOutcome`'s; opening the harness, polling and the pointer and menu moves are the
 * `KitPage`'s.
 */

export const LIGHT: Appearance = { theme: "light" };

/** Shown in this order, so the legend is measured without and then with the pill. */
export const SHOWN_ISLANDS = [
  "legend",
  "problems",
  "status",
  "inspector",
] as const satisfies ReadonlyArray<keyof ShowHooks>;
