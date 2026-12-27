import {
  CHROME_ISLANDS,
  LEGAL_LINE_HEIGHT,
  PALETTE_CLEARANCE,
  SHELL,
  legalLineHeight,
  toastStackBottom,
  toastStackWidth,
  zoomRowRaised,
  type ChromeIsland,
  type Insets,
  type ShellHost,
  type Size,
} from "../core/index.js";
import { ChromeContainer } from "./chrome-container.js";
import {
  BoxComparison,
  DEFAULT_ROOT,
  GEOMETRY_TOLERANCE_PX,
  type BoxLimits,
  type ChromeMeasurement,
  type ExpectedBox,
  type Rectangle,
} from "./geometry.js";
import type { PageLike } from "./page.js";
import type { RelativeBox, ToolWindow } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

/** `[−] [NN%] [+] | [Fit]` with a 56px readout (guide §5.1, §5.8): 1+3+32+2+56+2+32+2+5+2+32+3+1. */
export const ZOOM_PANEL_WIDTH = 173;

/** Height of one line of the web app's legal line under the bottom-left stack (guide §5.10). */
const LEGAL_LINE = LEGAL_LINE_HEIGHT;

/** The web app's start screen card: `min(400px, 100% − 24px)` wide (guide §8). */
const EMPTY_STATE_MAX_WIDTH = 400;

/** The web app's problems list above the pill: `min(320px, 100% − 24px)` wide, at most 320 high (guide §5.10). */
const POPOVER_MAX_WIDTH = 320;
const POPOVER_MAX_HEIGHT = 320;

/** Minimum width of the legend card (guide §5.10). */
const LEGEND_MIN_WIDTH = 184;

const STATUS_MAX_WIDTH = 560;
const SHEET_MAX_HEIGHT_SHARE = 0.45;

type MeasureResult = { error: string } | (ChromeMeasurement & { duplicates: string[] });

/** Measures the islands of the shell under `root` (default `.cd-shell`) in the page. */
export async function measureChrome(
  page: PageLike,
  root: string = DEFAULT_ROOT,
): Promise<ChromeMeasurement> {
  const result = await KitPage.of(page).inPage(MeasuredChrome.measureProbe, {
    root,
    islands: CHROME_ISLANDS,
  });
  if ("error" in result) throw new Error(`@miragon/modeler-shell conformance: ${result.error}`);
  if (result.duplicates.length > 0) {
    const names = [...new Set(result.duplicates)]
      .map((name) => `[data-chrome="${name}"]`)
      .join(", ");
    throw new Error(`@miragon/modeler-shell conformance: more than one visible ${names}`);
  }
  return {
    container: result.container,
    paletteRow: result.paletteRow,
    islands: result.islands,
    open: result.open,
    ...(result.toastCardWidth !== undefined ? { toastCardWidth: result.toastCardWidth } : {}),
  };
}

/** What the guide expects of the chrome in a measured state. */
export interface ChromeExpectations {
  boxes: Partial<Record<ChromeIsland, ExpectedBox>>;
  limits: Partial<Record<ChromeIsland, BoxLimits>>;
  /** Islands that must be visible. */
  required: ChromeIsland[];
  /** Islands that must not be visible, with the rule that hides them. */
  hidden: Partial<Record<ChromeIsland, string>>;
}

/** Why an island of the web column never shows in the IDE and embedded hosts (guide §5.2). */
const WEB_ONLY: Partial<Record<ChromeIsland, string>> = {
  primary: "the top right stays empty in IDE and embedded hosts (guide §5.7)",
  legal:
    "the legal line belongs to the web app; an IDE or an embedding host carries its own (guide §5.2)",
  "empty-state":
    "IDE and embedded hosts have no start screen; they show the empty-file hint (guide §13.5)",
  "drop-zone":
    "IDE and embedded hosts have no drop zone; their files belong to the host (guide §5.2)",
};

/** The boxes guide §5.2–§5.12 expects for what was measured (anchors per host and breakpoint). */
export function expectedChromeBoxes(
  measurement: ChromeMeasurement,
  host: ShellHost,
): Partial<Record<ChromeIsland, ExpectedBox>> {
  return MeasuredChrome.of(measurement).expectations(host).boxes;
}

/** How far the bottom-row probes stand from the 8px limit, on either side; more than the 1px tolerance. */
const BOTTOM_ROW_PROBE_PX = 4;

/** A container width the kit measures at, and the distance the rule under test sees there. */
export interface BottomRowProbe {
  width: number;
  distance: number;
}

/** What the anchors of several islands depend on in a measured state and its host. */
interface ChromeState {
  readonly host: ShellHost;
  readonly web: boolean;
  /** The web app's start screen shows (guide §8). */
  readonly startScreen: boolean;
  /** The web app's zoom row stands above the legal line (guide §5.10). */
  readonly raised: boolean;
  /** The open inspector is a bottom sheet (guide §5.11). */
  readonly sheet: boolean;
  readonly legalHeight: number;
}

/** A measured state of the chrome, and what guide §5.2 to §5.15 expect of it. */
export class MeasuredChrome {
  private constructor(private readonly measurement: ChromeMeasurement) {}

  static of(measurement: ChromeMeasurement): MeasuredChrome {
    return new MeasuredChrome(measurement);
  }

  /** The anchors and limits of guide §5.2 to §5.15 for `measurement` in `host`. */
  expectations(host: ShellHost): ChromeExpectations {
    const state = this.state(host);
    const expectations: ChromeExpectations = {
      boxes: {},
      limits: {},
      // Behind the start screen the work chrome is hidden; where it shows anyway, it still stands at its anchor.
      required: state.startScreen ? ["empty-state"] : ["menu", "palette"],
      hidden: {},
    };
    if (state.web) expectations.required.push("legal");
    this.expectTopRow(state, expectations);
    this.expectBottomRow(state, expectations);
    this.expectInspector(state, expectations);
    this.expectStatus(expectations);
    if (state.web) this.expectWebColumn(state, expectations);
    else this.hideWebColumn(state, expectations);
    this.expectProblemsPopover(state, expectations);
    return expectations;
  }

  private state(host: ShellHost): ChromeState {
    const { islands, open } = this.measurement;
    const web = host === "web";
    return {
      host,
      web,
      startScreen: web && open.emptyState,
      raised: web && open.zoomRaised,
      sheet: MeasuredChrome.sheetOpen(this.measurement),
      // A narrow container wraps the legal line; the stack above it stands on its whole lines.
      legalHeight: legalLineHeight(web ? islands.legal?.height : undefined),
    };
  }

  /** The menu trigger and the palette, in the top row or the second row (guide §5.4, §5.5, §5.15). */
  private expectTopRow(state: ChromeState, { boxes, limits }: ChromeExpectations): void {
    const { container, islands, paletteRow } = this.measurement;
    const { edge, row, free } = SHELL;
    const secondRow = paletteRow === "second-row";
    boxes.menu = { left: edge, top: edge, width: row, height: row };
    boxes.palette = { top: secondRow ? free : edge, height: row, centerX: container.width / 2 };
    const menu = islands.menu;
    const primary = state.web ? islands.primary : undefined;
    if (secondRow) {
      limits.palette = { maxWidth: container.width - 2 * edge };
      return;
    }
    limits.palette = {};
    if (menu) limits.palette.minLeft = menu.left + menu.width + PALETTE_CLEARANCE;
    // Guide §5.15: 16px to every island of the top row, the primary action included.
    if (primary) limits.palette.minRight = container.width - primary.left + PALETTE_CLEARANCE;
  }

  /** The zoom panel, the problems pill and the legend, hidden under a bottom sheet (guide §5.8 to §5.12). */
  private expectBottomRow(state: ChromeState, expectations: ChromeExpectations): void {
    const { boxes, limits, hidden, required } = expectations;
    const { container, islands, open } = this.measurement;
    const { edge, gap, row } = SHELL;
    if (state.sheet) {
      const reason = "hidden while the inspector is a bottom sheet (guide §5.11)";
      hidden.zoom = reason;
      hidden.problems = reason;
      hidden.legend = reason;
      return;
    }
    if (!state.startScreen) required.push("zoom");
    const legalStack = edge + state.legalHeight + gap;
    boxes.zoom = {
      right: edge,
      bottom: state.raised ? legalStack : edge,
      width: ZOOM_PANEL_WIDTH,
      height: row,
    };
    const stackBase = state.web ? legalStack : edge;
    if (islands.problems) boxes.problems = { left: edge, bottom: stackBase, height: row };
    if (islands.legend) {
      const besidePill = open.problems ? stackBase + row + gap : stackBase;
      const aboveBottomRow = (state.raised ? legalStack : edge) + row + gap;
      const bottom = MeasuredChrome.isVeryNarrow(container)
        ? Math.max(besidePill, aboveBottomRow)
        : besidePill;
      boxes.legend = { left: edge, bottom };
      limits.legend = { minWidth: LEGEND_MIN_WIDTH };
    }
  }

  /** The inspector: docked on the right, or a bottom sheet up to `SHELL.narrow` (guide §5.11). */
  private expectInspector(state: ChromeState, { boxes, limits }: ChromeExpectations): void {
    const { container, islands } = this.measurement;
    const { edge, free, inspectorWidth } = SHELL;
    if (!islands.inspector) return;
    if (state.sheet) {
      boxes.inspector = { left: edge, right: edge, bottom: edge };
      limits.inspector = { maxHeight: container.height * SHEET_MAX_HEIGHT_SHARE };
    } else {
      boxes.inspector = { top: free, right: edge, width: inspectorWidth };
      limits.inspector = { minBottom: free };
    }
  }

  /** The status box, centred in the strip a side inspector leaves (guide §5.12). */
  private expectStatus({ boxes, limits }: ChromeExpectations): void {
    const { container, islands, open, paletteRow } = this.measurement;
    const { edge, row, free, inspectorWidth } = SHELL;
    if (!islands.status) return;
    const sideInspector = open.inspector && !MeasuredChrome.isNarrow(container);
    const strip = sideInspector ? container.width - edge - inspectorWidth : container.width;
    boxes.status = {
      top: paletteRow === "second-row" ? free + row + edge : free,
      centerX: strip / 2,
    };
    limits.status = {
      minLeft: edge,
      maxWidth: Math.min(STATUS_MAX_WIDTH, container.width - 2 * edge),
    };
  }

  /** The web column: primary action, legal line, start screen, drop zone and toasts (guide §5.7, §8, §9). */
  private expectWebColumn(state: ChromeState, { boxes, limits }: ChromeExpectations): void {
    const measurement = this.measurement;
    const { container, islands, open } = measurement;
    const { edge, row } = SHELL;
    if (islands.primary) {
      boxes.primary = { top: edge, right: edge, height: row };
      if (open.primaryCollapsed) boxes.primary.width = row;
    }
    boxes.legal = { left: edge, bottom: edge, height: state.legalHeight };
    limits.legal = { maxWidth: container.width - 2 * edge };
    if (islands["empty-state"]) {
      boxes["empty-state"] = {
        centerX: container.width / 2,
        centerY: container.height / 2,
        width: Math.min(EMPTY_STATE_MAX_WIDTH, container.width - 2 * edge),
      };
    }
    if (islands["drop-zone"])
      boxes["drop-zone"] = { left: edge, top: edge, right: edge, bottom: edge };
    if (islands.toasts) {
      const obstacles = (["zoom", "legal", "problems"] as const).flatMap((name) => {
        const box = islands[name];
        return box ? [ChromeContainer.of(container).bottomObstacle(box)] : [];
      });
      boxes.toasts = {
        centerX: container.width / 2,
        width: toastStackWidth(container.width),
        bottom: toastStackBottom({
          containerWidth: container.width,
          obstacles,
          cardWidth: measurement.toastCardWidth,
        }),
      };
    }
  }

  /** Why the IDE and embedded hosts show nothing of the web column (guide §5.2). */
  private hideWebColumn(state: ChromeState, { hidden }: ChromeExpectations): void {
    Object.assign(hidden, WEB_ONLY);
    hidden.toasts =
      state.host === "ide"
        ? "the IDE host shows no toasts; the extension shows the host's notification (guide §13.5)"
        : "the embedded host shows no toasts; the embedding host shows its own feedback (guide §5.2, §9)";
  }

  /** The problems list, above the pill outside the IDE host (guide §5.10). */
  private expectProblemsPopover(state: ChromeState, expectations: ChromeExpectations): void {
    const { boxes, limits, hidden } = expectations;
    const { container, islands } = this.measurement;
    const { edge, gap } = SHELL;
    if (state.host === "ide") {
      hidden["problems-popover"] =
        "the IDE host opens its Problems view, never a list of its own (guide §5.10)";
      return;
    }
    const pill = islands.problems;
    if (!pill) {
      hidden["problems-popover"] =
        "the problems list opens only above a visible pill (guide §5.10)";
      return;
    }
    boxes["problems-popover"] = { left: edge, bottom: container.height - pill.top + gap };
    limits["problems-popover"] = {
      maxWidth: Math.min(POPOVER_MAX_WIDTH, container.width - 2 * edge),
      maxHeight: POPOVER_MAX_HEIGHT,
    };
  }

  /**
   * The fit insets of guide §5.9 for what was measured, recomputed from the guide's table: top 88
   * (second row 140), sides 24, bottom 64 (web app with the pill or the zoom panel raised above the
   * legal line 92); right 12 + 288 + 24 with a side
   * inspector; left 12 + legend width + 24 with an open legend in a container wider than 440px; with
   * a bottom sheet the bottom is the distance to its top edge plus 12, and the legend does not count.
   */
  fitInsets(host: ShellHost): Insets {
    const measurement = this.measurement;

    const { container, islands, open, paletteRow } = measurement;
    const insets: Insets = {
      top: paletteRow === "second-row" ? SHELL.fitInsetTopSecondRow : SHELL.fitInsetTop,
      right: SHELL.fitInsetSide,
      bottom:
        host === "web" && (open.problems || open.zoomRaised)
          ? SHELL.fitInsetBottomWeb + legalLineHeight(islands.legal?.height) - LEGAL_LINE
          : SHELL.fitInsetBottom,
      left: SHELL.fitInsetSide,
    };
    if (MeasuredChrome.sheetOpen(measurement)) {
      const sheet = islands.inspector;
      insets.bottom = sheet ? container.height - sheet.top + SHELL.edge : SHELL.fitInsetBottom;
      return insets;
    }
    if (open.inspector) insets.right = SHELL.edge + SHELL.inspectorWidth + SHELL.fitInsetSide;
    const legend = islands.legend;
    if (open.legend && legend && legend.width > 0 && container.width > SHELL.veryNarrow) {
      insets.left = SHELL.edge + legend.width + SHELL.fitInsetSide;
    }
    return insets;
  }

  /**
   * The free rectangle of guide §5.9: the container minus `fitInsets`. Where the insets
   * leave no room on an axis, that axis spans the whole container (as the fit centres there).
   */
  freeRectangle(host: ShellHost): Rectangle {
    const measurement = this.measurement;

    const { container } = measurement;
    const insets = this.fitInsets(host);
    const horizontal = container.width - insets.left - insets.right > 0;
    const vertical = container.height - insets.top - insets.bottom > 0;
    return {
      left: horizontal ? insets.left : 0,
      top: vertical ? insets.top : 0,
      right: horizontal ? container.width - insets.right : container.width,
      bottom: vertical ? container.height - insets.bottom : container.height,
    };
  }

  /**
   * Every deviation of a measured state from guide §5.2 to §5.15: missing and unexpected islands,
   * boxes and limits, the palette row decision and the root's state attributes.
   */
  problems(host: ShellHost, tolerance: number = GEOMETRY_TOLERANCE_PX): string[] {
    const measurement = this.measurement;

    const { container, islands, open, paletteRow } = measurement;
    const expectations = this.expectations(host);
    const problems: string[] = [];
    const sheet = MeasuredChrome.sheetOpen(measurement);

    for (const name of expectations.required) {
      if (!islands[name])
        problems.push(`${name}: [data-chrome="${name}"] is missing or not visible`);
    }
    for (const name of CHROME_ISLANDS) {
      const box = islands[name];
      if (!box) continue;
      const expected = expectations.boxes[name];
      if (!expected) {
        const reason = expectations.hidden[name] ?? "no anchor of the guide applies";
        problems.push(`${name}: visible, but ${reason}`);
        continue;
      }
      problems.push(...new BoxComparison(box, container).mismatches({ name, expected, tolerance }));
      const limits = expectations.limits[name];
      if (limits)
        problems.push(
          ...new BoxComparison(box, container).limitViolations({ name, limits, tolerance }),
        );
    }

    if (MeasuredChrome.isNarrow(container) && paletteRow !== "second-row") {
      problems.push(
        `palette: data-palette="${paletteRow}" in a ${BoxComparison.round(container.width)}px wide container; up to ${SHELL.narrow}px it is "second-row" (guide §5.15)`,
      );
    }
    const palette = islands.palette;
    const menu = islands.menu;
    const primary = host === "web" ? islands.primary : undefined;
    if (paletteRow === "second-row" && !MeasuredChrome.isNarrow(container) && palette && menu) {
      const clipped = palette.width >= container.width - 2 * SHELL.edge - tolerance;
      const topRowLeft = (container.width - palette.width) / 2;
      const toMenu = topRowLeft - menu.left - menu.width;
      // Guide §5.15: the primary action loses its label before the palette moves, so it counts icon only.
      const toPrimary = primary
        ? container.width - SHELL.edge - SHELL.row - (topRowLeft + palette.width)
        : Number.POSITIVE_INFINITY;
      const fits =
        toMenu >= PALETTE_CLEARANCE + tolerance && toPrimary >= PALETTE_CLEARANCE + tolerance;
      if (!clipped && fits) {
        const kept = primary
          ? `${BoxComparison.round(toMenu)}px to the menu trigger and ${BoxComparison.round(toPrimary)}px to the primary action's icon`
          : `${BoxComparison.round(toMenu)}px to the menu trigger`;
        problems.push(
          `palette: in the second row although the top row keeps ${kept} (at least ${PALETTE_CLEARANCE}px suffice, guide §5.15)`,
        );
      }
    }

    const state = (
      island: ChromeIsland,
      flag: boolean,
      attribute: string,
      hiddenBySheet: boolean,
    ) => {
      const shown = Boolean(islands[island]);
      if (flag && !shown && !hiddenBySheet) {
        problems.push(`${island}: the root carries ${attribute}, but the island is not visible`);
      }
      if (!flag && shown) problems.push(`${island}: visible, but the root lacks ${attribute}`);
    };
    state("problems", open.problems, 'data-problems="shown"', sheet || open.emptyState);
    state("legend", open.legend, 'data-legend="open"', sheet || open.emptyState);
    state("inspector", open.inspector, 'data-inspector="open"', open.emptyState);
    state("empty-state", open.emptyState, 'data-empty-state="shown"', false);
    problems.push(...this.webRowProblems(host, tolerance));

    return problems;
  }

  /**
   * The web app's state attributes for its top and bottom rows: `data-primary="collapsed"` only with
   * a visible primary action, and `data-zoom-row="raised"` exactly when the zoom panel at
   * `bottom: 12px` would keep less than 8px to the legal line (`zoomRowRaised`, guide §5.10 since
   * design system 1.15.0).
   */
  webRowProblems(host: ShellHost, tolerance: number = GEOMETRY_TOLERANCE_PX): string[] {
    const measurement = this.measurement;

    const { container, islands, open } = measurement;
    const problems: string[] = [];
    if (host !== "web") {
      if (open.primaryCollapsed)
        problems.push('primary: the root carries data-primary="collapsed" outside the web app');
      if (open.zoomRaised)
        problems.push('zoom: the root carries data-zoom-row="raised" outside the web app');
      return problems;
    }
    if (open.primaryCollapsed && !islands.primary && !open.emptyState) {
      problems.push(
        'primary: the root carries data-primary="collapsed", but no primary action is visible',
      );
    }
    const legal = islands.legal;
    const zoom = islands.zoom;
    if (legal && zoom) {
      const legalRight = legal.left + legal.width;
      const gap = container.width - SHELL.edge - zoom.width - legalRight;
      const raised = zoomRowRaised({
        containerWidth: container.width,
        legalRight,
        zoomWidth: zoom.width,
      });
      // A gap within the tolerance of the 8px limit may go either way.
      const borderline = Math.abs(gap - SHELL.gap) <= tolerance;
      if (raised && !open.zoomRaised && !borderline) {
        problems.push(
          `zoom: ${BoxComparison.round(gap)}px between the legal line and the zoom panel, but the root lacks data-zoom-row="raised" (below ${SHELL.gap}px the zoom panel stands above the legal line)`,
        );
      }
      if (!raised && open.zoomRaised && !borderline) {
        problems.push(
          `zoom: the root carries data-zoom-row="raised" although the zoom panel keeps ${BoxComparison.round(gap)}px to the legal line (at least ${SHELL.gap}px)`,
        );
      }
    }
    return problems;
  }

  /**
   * Container widths where the zoom panel at `right: 12px` keeps 4px and 12px to the legal line as
   * measured (both visible, the line on one line): one on each side of `zoomRowRaised`'s 8px, which
   * the 24px steps of `webChrome` can step over. Raised at 4px, not at 12px (design system 1.15.0).
   */
  zoomRowProbes(): BottomRowProbe[] {
    const measurement = this.measurement;

    const { legal, zoom } = measurement.islands;
    if (!legal || !zoom) return [];
    const legalRight = legal.left + legal.width;
    return [SHELL.gap - BOTTOM_ROW_PROBE_PX, SHELL.gap + BOTTOM_ROW_PROBE_PX].map((distance) => ({
      distance,
      width: Math.round(legalRight + distance + zoom.width + SHELL.edge),
    }));
  }

  /**
   * Container widths where the centred column of the widest toast card keeps 12px and 4px to the
   * nearer of the legal line (left of the column) and the zoom panel (right of it), both as
   * measured: at 12px the stack stays at `bottom: 12px` although a wider column (the stack's 480px)
   * would come closer, at 4px it rises above that obstacle (guide §8, design system 1.15.0).
   */
  toastLiftProbes(): BottomRowProbe[] {
    const measurement = this.measurement;

    const card = measurement.toastCardWidth;
    const { legal, zoom } = measurement.islands;
    if (card === undefined || (!legal && !zoom)) return [];
    return [SHELL.gap + BOTTOM_ROW_PROBE_PX, SHELL.gap - BOTTOM_ROW_PROBE_PX].map((distance) => {
      const besideLegal = legal ? 2 * (legal.left + legal.width + distance) + card : 0;
      const besideZoom = zoom ? 2 * (distance + SHELL.edge + zoom.width) + card : 0;
      return { distance, width: Math.ceil(Math.max(besideLegal, besideZoom)) };
    });
  }

  static measureProbe({
    root,
    islands,
  }: {
    root: string;
    islands: readonly string[];
  }): MeasureResult {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return { error: `no element matches the shell root selector "${root}"` };
    const boxes: Partial<Record<string, RelativeBox>> = {};
    const duplicates: string[] = [];
    for (const element of rootElement.querySelectorAll("[data-chrome]")) {
      const name = element.getAttribute("data-chrome") ?? "";
      if (!islands.includes(name) || !tools.visible(element)) continue;
      if (boxes[name]) {
        duplicates.push(name);
        continue;
      }
      boxes[name] = tools.box(element, rootElement);
    }
    const cardWidths = [
      ...rootElement.querySelectorAll<HTMLElement>('[data-chrome="toasts"] > [data-status]'),
    ]
      .filter((card) => tools.visible(card))
      .map((card) => card.getBoundingClientRect().width);
    return {
      ...(cardWidths.length > 0 ? { toastCardWidth: Math.max(...cardWidths) } : {}),
      container: tools.container(rootElement),
      paletteRow: rootElement.getAttribute("data-palette") === "second-row" ? "second-row" : "top",
      islands: boxes,
      open: {
        legend: rootElement.getAttribute("data-legend") === "open",
        inspector: rootElement.getAttribute("data-inspector") === "open",
        problems: rootElement.getAttribute("data-problems") === "shown",
        emptyState: rootElement.getAttribute("data-empty-state") === "shown",
        primaryCollapsed: rootElement.getAttribute("data-primary") === "collapsed",
        zoomRaised: rootElement.getAttribute("data-zoom-row") === "raised",
      },
      duplicates,
    };
  }

  private static isNarrow(container: Size): boolean {
    return container.width <= SHELL.narrow;
  }

  private static isVeryNarrow(container: Size): boolean {
    return container.width <= SHELL.veryNarrow;
  }

  /** The open inspector is a bottom sheet up to `SHELL.narrow` (guide §5.11). */
  private static sheetOpen(measurement: ChromeMeasurement): boolean {
    return measurement.open.inspector && MeasuredChrome.isNarrow(measurement.container);
  }
}
