/**
 * Whether an empty diagram shows the empty-file hint: `"shown"` (default), or `"none"` for a
 * notation whose empty canvas explains itself, such as the Business Model Canvas, where every
 * empty block carries a hint of its own.
 */
export type EmptyHintExpectation = "shown" | "none";

/** Where Enter on the palette places the first element of an empty document. */
export type FirstElementPlacement = "centre" | "slot";
