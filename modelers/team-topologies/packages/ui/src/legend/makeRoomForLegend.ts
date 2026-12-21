import type Selection from "diagram-js/lib/features/selection/Selection";

/** The width up to which the modeler shell's inspector is a bottom sheet (guide §5.11). */
const NARROW_SCREEN_QUERY = "(max-width: 760px)";

/**
 * A host calls this before it shows the legend: on a narrow screen, where the inspector's sheet
 * would hide it, the sheet, which follows the selection, closes.
 */
export function makeRoomForLegend(selection: Pick<Selection, "select">): void {
  let narrowScreen: boolean;
  try {
    narrowScreen = window.matchMedia(NARROW_SCREEN_QUERY).matches;
  } catch {
    narrowScreen = false;
  }
  if (narrowScreen) selection.select(null);
}
