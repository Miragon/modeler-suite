import { SHELL, type BottomObstacle, type Size } from "../core/index.js";
import {
  BoxComparison,
  GEOMETRY_TOLERANCE_PX,
  type ExpectedBox,
  type IslandBox,
} from "./geometry.js";

const DROPDOWN_MAX_WIDTH = 320;
const TOOLTIP_MAX_WIDTH = 280;

/** Which island a tooltip belongs to decides its row (guide §5.6). */
export type TooltipRow = "top" | "second-row" | "bottom";

/** The container the chrome's islands stand in, and where an island in it belongs. */
export class ChromeContainer {
  private constructor(
    private readonly size: Size,
    private readonly tolerance: number,
  ) {}

  static of(size: Size, tolerance = GEOMETRY_TOLERANCE_PX): ChromeContainer {
    return new ChromeContainer(size, tolerance);
  }

  /** The bottom of an island as `toastStackBottom` sees it (guide §8, the bottom row since design system 1.15.0). */
  bottomObstacle(box: IslandBox): BottomObstacle {
    return { left: box.left, right: box.left + box.width, top: this.size.height - box.top };
  }

  /** Where the dropdown opens (guide §5.4): under the trigger, at least 248px, inside the container. */
  dropdownProblems(box: IslandBox): string[] {
    const container = this.size;
    const tolerance = this.tolerance;
    const { edge, gap, row, menuMinWidth } = SHELL;
    return [
      ...new BoxComparison(box, container).mismatches({
        name: "dropdown",
        expected: { top: edge + row + gap, left: edge },
        tolerance,
      }),
      ...new BoxComparison(box, container).limitViolations({
        name: "dropdown",
        limits: {
          minWidth: menuMinWidth,
          maxWidth: Math.min(DROPDOWN_MAX_WIDTH, container.width - 2 * edge),
          minBottom: edge,
        },
        tolerance,
      }),
    ];
  }

  /**
   * Where the chrome tooltip of a control stands (guide §5.6, §5.15): 8px below the top row
   * (`top: 60px`) or the second row (`top: 112px`), 8px above the bottom row (`bottom: 60px`, above
   * the web app's raised zoom row `bottom: 88px`: give its `bottomRow` of 40); centred on its
   * control in every row, the second one included, and shifted to keep 12px to the sides.
   */
  tooltipProblems(
    tooltip: IslandBox,
    anchor: IslandBox,
    row: TooltipRow,
    bottomRow: number = SHELL.edge,
  ): string[] {
    const container = this.size;
    const tolerance = this.tolerance;
    const { edge, gap, row: rowHeight, free } = SHELL;
    const clamp = (centred: number) =>
      Math.max(edge, Math.min(centred, container.width - edge - tooltip.width));
    const expectedAt = (left: number): ExpectedBox =>
      row === "bottom"
        ? { left, bottom: bottomRow + rowHeight + gap }
        : { left, top: (row === "top" ? edge : free) + rowHeight + gap };
    return [
      ...new BoxComparison(tooltip, container).mismatches({
        name: "tooltip",
        expected: expectedAt(clamp(anchor.left + anchor.width / 2 - tooltip.width / 2)),
        tolerance,
      }),
      ...new BoxComparison(tooltip, container).limitViolations({
        name: "tooltip",
        limits: {
          minLeft: edge,
          minRight: edge,
          maxWidth: Math.min(TOOLTIP_MAX_WIDTH, container.width - 2 * edge),
        },
        tolerance,
      }),
    ];
  }
}
