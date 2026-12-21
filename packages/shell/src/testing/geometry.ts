import type { ChromeIsland, PaletteRow, Size } from "../core/index.js";

/** Every island box must match within this many pixels (guide §13.4). */
export const GEOMETRY_TOLERANCE_PX = 1;

/**
 * `getBoundingClientRect()` relative to the shell root's padding box, where its absolutely
 * positioned islands anchor (a border on the root, as in a framed foreign page, does not count).
 */
export interface IslandBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ChromeMeasurement {
  container: Size;
  /** From the root's `data-palette` attribute. */
  paletteRow: PaletteRow;
  /** The visible islands, found by `[data-chrome]`. */
  islands: Partial<Record<ChromeIsland, IslandBox>>;
  /**
   * State attributes of the root: `[data-legend="open"]`, `[data-inspector="open"]`,
   * `[data-problems="shown"]`, and in the web host `[data-empty-state="shown"]`,
   * `[data-primary="collapsed"]` and `[data-zoom-row="raised"]`.
   */
  open: {
    legend: boolean;
    inspector: boolean;
    problems: boolean;
    emptyState: boolean;
    primaryCollapsed: boolean;
    zoomRaised: boolean;
  };
  /** Width of the widest visible toast card (`[data-status]` in the stack); absent without a toast. */
  toastCardWidth?: number;
}

/** Constraints of one island; every given field must hold within `GEOMETRY_TOLERANCE_PX`. */
export interface ExpectedBox {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  width?: number;
  height?: number;
  /** Horizontal centre relative to the root. */
  centerX?: number;
  /** Vertical centre relative to the root (the web app's empty-state card). */
  centerY?: number;
}

export const DEFAULT_ROOT = ".cd-shell";

/** Upper and lower limits the guide gives as "at least" and "at most" (guide §5.4 to §5.15). */
export interface BoxLimits {
  minWidth?: number;
  maxWidth?: number;
  maxHeight?: number;
  minLeft?: number;
  minRight?: number;
  minBottom?: number;
}

/** The work chrome the web app's start screen hides (guide §8: only the card and the legal line show). */
export const WORK_CHROME: readonly ChromeIsland[] = [
  "menu",
  "primary",
  "palette",
  "zoom",
  "problems",
  "legend",
  "status",
  "inspector",
];

/** The arguments of `BoxComparison#mismatches`. */
interface BoxExpectation {
  readonly name: string;
  readonly expected: ExpectedBox;
  readonly tolerance?: number;
}

/** The arguments of `BoxComparison#limitViolations`. */
interface BoxLimitCheck {
  readonly name: string;
  readonly limits: BoxLimits;
  readonly tolerance?: number;
}

/**
 * One measured box in its container, compared with the box expected and with its limits.
 */
export class BoxComparison {
  readonly #actual: Required<ExpectedBox>;

  constructor(box: IslandBox, container: Size) {
    this.#actual = {
      left: box.left,
      top: box.top,
      right: container.width - box.left - box.width,
      bottom: container.height - box.top - box.height,
      width: box.width,
      height: box.height,
      centerX: box.left + box.width / 2,
      centerY: box.top + box.height / 2,
    };
  }

  static round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /** Every field of `expected` that the box misses by more than `tolerance`, as readable problems. */
  mismatches({ name, expected, tolerance = GEOMETRY_TOLERANCE_PX }: BoxExpectation): string[] {
    const actual = this.#actual;
    return (Object.keys(expected) as Array<keyof ExpectedBox>).flatMap((field) => {
      const want = expected[field];
      if (want === undefined) return [];
      const have = actual[field];
      return Math.abs(have - want) > tolerance + 1e-6
        ? [
            `${name}: ${field} is ${BoxComparison.round(have)}px, expected ${BoxComparison.round(want)}px (±${tolerance}px)`,
          ]
        : [];
    });
  }

  /** Every limit the box breaks by more than `tolerance`. */
  limitViolations({ name, limits, tolerance = GEOMETRY_TOLERANCE_PX }: BoxLimitCheck): string[] {
    const actual = this.#actual;
    const problems: string[] = [];
    const atLeast = (field: string, have: number, limit: number | undefined) => {
      if (limit !== undefined && have < limit - tolerance - 1e-6) {
        problems.push(
          `${name}: ${field} is ${BoxComparison.round(have)}px, at least ${BoxComparison.round(limit)}px expected`,
        );
      }
    };
    const atMost = (field: string, have: number, limit: number | undefined) => {
      if (limit !== undefined && have > limit + tolerance + 1e-6) {
        problems.push(
          `${name}: ${field} is ${BoxComparison.round(have)}px, at most ${BoxComparison.round(limit)}px expected`,
        );
      }
    };
    atLeast("width", actual.width, limits.minWidth);
    atMost("width", actual.width, limits.maxWidth);
    atMost("height", actual.height, limits.maxHeight);
    atLeast("left", actual.left, limits.minLeft);
    atLeast("right", actual.right, limits.minRight);
    atLeast("bottom", actual.bottom, limits.minBottom);
    return problems;
  }
}

/** A rectangle relative to the shell root's padding box, by its edges. */
export interface Rectangle {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
