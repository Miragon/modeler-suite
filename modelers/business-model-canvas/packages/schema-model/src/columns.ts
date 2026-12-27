/** How many stickies stand side by side in each block of the top row: the canvas's width. */
export const STICKY_COLUMNS = [2, 3, 4] as const;
export type StickyColumns = (typeof STICKY_COLUMNS)[number];
export const DEFAULT_STICKY_COLUMNS: StickyColumns = 2;

export function isStickyColumns(value: unknown): value is StickyColumns {
  return STICKY_COLUMNS.includes(value as StickyColumns);
}
