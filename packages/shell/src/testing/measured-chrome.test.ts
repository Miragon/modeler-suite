import { describe, expect, it } from "vitest";

import {
  toastStackBottom,
  toastStackWidth,
  zoomRowRaised,
  type ChromeIsland,
  type PaletteRow,
  type Size,
} from "../core/index.js";
import {
  buildShell,
  buildWebShell,
  clearShellPage,
  clearWebPage,
  place,
  useSerializingPage,
} from "../../test/support/probe-page.js";
import type { ChromeMeasurement, IslandBox } from "./geometry.js";
import { ChromeContainer } from "./chrome-container.js";
import {
  expectedChromeBoxes,
  measureChrome,
  MeasuredChrome,
  ZOOM_PANEL_WIDTH,
} from "./measured-chrome.js";

const WIDE: Size = { width: 1280, height: 900 };
const NARROW: Size = { width: 720, height: 700 };
const VERY_NARROW: Size = { width: 420, height: 700 };

/** A box from its anchor edges, the way the CSS places islands. */
function anchored(
  container: Size,
  size: { width: number; height: number },
  anchor: { left?: number; right?: number; top?: number; bottom?: number; centerX?: number },
): IslandBox {
  const left =
    anchor.left ??
    (anchor.right !== undefined
      ? container.width - anchor.right - size.width
      : (anchor.centerX ?? container.width / 2) - size.width / 2);
  const top = anchor.top ?? container.height - (anchor.bottom ?? 0) - size.height;
  return { left, top, width: size.width, height: size.height };
}

interface Layout {
  container?: Size;
  paletteRow?: PaletteRow;
  open?: Partial<ChromeMeasurement["open"]>;
  islands?: Partial<Record<ChromeIsland, IslandBox>>;
}

/** A conforming IDE measurement: menu, palette, zoom panel at their anchors. */
function measurement({
  container = WIDE,
  paletteRow,
  open = {},
  islands = {},
}: Layout = {}): ChromeMeasurement {
  const row = paletteRow ?? (container.width <= 760 ? "second-row" : "top");
  return {
    container,
    paletteRow: row,
    open: {
      legend: false,
      inspector: false,
      problems: false,
      emptyState: false,
      primaryCollapsed: false,
      zoomRaised: false,
      ...open,
    },
    islands: {
      menu: { left: 12, top: 12, width: 40, height: 40 },
      palette: anchored(container, { width: 160, height: 40 }, { top: row === "top" ? 12 : 64 }),
      zoom: anchored(container, { width: 173, height: 40 }, { right: 12, bottom: 12 }),
      ...islands,
    },
  };
}

describe("expectedChromeBoxes", () => {
  it("anchors menu, palette and zoom panel in a wide IDE container", () => {
    expect(expectedChromeBoxes(measurement(), "ide")).toEqual({
      menu: { left: 12, top: 12, width: 40, height: 40 },
      palette: { top: 12, height: 40, centerX: 640 },
      zoom: { right: 12, bottom: 12, width: ZOOM_PANEL_WIDTH, height: 40 },
    });
  });

  it("puts the palette in the second row at top 64 and the status box at top 116", () => {
    const status = anchored(NARROW, { width: 400, height: 48 }, { top: 116 });
    const boxes = expectedChromeBoxes(
      measurement({ container: NARROW, islands: { status } }),
      "ide",
    );
    expect(boxes.palette).toEqual({ top: 64, height: 40, centerX: 360 });
    expect(boxes.status).toEqual({ top: 116, centerX: 360 });
  });

  it("puts the status box at top 64 under a top-row palette", () => {
    const status = anchored(WIDE, { width: 400, height: 48 }, { top: 64 });
    expect(expectedChromeBoxes(measurement({ islands: { status } }), "ide").status).toEqual({
      top: 64,
      centerX: 640,
    });
  });

  it.each([
    ["ide", false, 12, 12],
    ["ide", true, 12, 60],
    ["embedded", true, 12, 60],
    ["web", false, 40, 40],
    ["web", true, 40, 88],
  ] as const)(
    "stacks pill and legend bottom-left (%s host, pill %s)",
    (host, pill, pillBottom, legendBottom) => {
      const islands: Partial<Record<ChromeIsland, IslandBox>> = {
        legend: anchored(WIDE, { width: 200, height: 120 }, { left: 12, bottom: legendBottom }),
      };
      if (pill)
        islands.problems = anchored(
          WIDE,
          { width: 120, height: 40 },
          { left: 12, bottom: pillBottom },
        );
      const boxes = expectedChromeBoxes(
        measurement({ islands, open: { legend: true, problems: pill } }),
        host,
      );
      expect(boxes.legend).toEqual({ left: 12, bottom: legendBottom });
      if (pill) expect(boxes.problems).toEqual({ left: 12, bottom: pillBottom, height: 40 });
      else expect(boxes.problems).toBeUndefined();
    },
  );

  it.each([
    ["ide", false, 60],
    ["ide", true, 60],
    ["web", false, 60],
    ["web", true, 88],
  ] as const)(
    "lifts the legend above the bottom row up to 440px (%s host, pill %s)",
    (host, pill, bottom) => {
      const islands: Partial<Record<ChromeIsland, IslandBox>> = {
        legend: anchored(VERY_NARROW, { width: 200, height: 120 }, { left: 12, bottom }),
      };
      if (pill) {
        islands.problems = anchored(
          VERY_NARROW,
          { width: 120, height: 40 },
          {
            left: 12,
            bottom: host === "web" ? 40 : 12,
          },
        );
      }
      const boxes = expectedChromeBoxes(
        measurement({ container: VERY_NARROW, islands, open: { legend: true, problems: pill } }),
        host,
      );
      expect(boxes.legend).toEqual({ left: 12, bottom });
    },
  );

  it("docks an open inspector on the right above 760px and centres the status box left of it", () => {
    const inspector = anchored(WIDE, { width: 288, height: 300 }, { top: 64, right: 12 });
    const status = anchored(WIDE, { width: 400, height: 48 }, { top: 64, centerX: 490 });
    const boxes = expectedChromeBoxes(
      measurement({ islands: { inspector, status }, open: { inspector: true } }),
      "ide",
    );
    expect(boxes.inspector).toEqual({ top: 64, right: 12, width: 288 });
    expect(boxes.status).toEqual({ top: 64, centerX: 490 });
  });

  it("turns the inspector into a bottom sheet up to 760px and hides zoom, pill and legend", () => {
    const inspector = anchored(NARROW, { width: 696, height: 200 }, { left: 12, bottom: 12 });
    const state = measurement({
      container: NARROW,
      islands: { inspector },
      open: { inspector: true, legend: true, problems: true },
    });
    const expectations = MeasuredChrome.of(state).expectations("ide");
    expect(expectations.boxes.inspector).toEqual({ left: 12, right: 12, bottom: 12 });
    expect(expectations.boxes.zoom).toBeUndefined();
    expect(expectations.required).toEqual(["menu", "palette"]);
    expect(Object.keys(expectations.hidden)).toEqual(
      expect.arrayContaining(["zoom", "problems", "legend"]),
    );
    expect(expectations.boxes.status).toBeUndefined();
  });

  it("anchors a web app's primary action top right and keeps that corner empty elsewhere", () => {
    const primary = anchored(WIDE, { width: 96, height: 40 }, { top: 12, right: 12 });
    expect(expectedChromeBoxes(measurement({ islands: { primary } }), "web").primary).toEqual({
      top: 12,
      right: 12,
      height: 40,
    });
    expect(
      expectedChromeBoxes(measurement({ islands: { primary } }), "ide").primary,
    ).toBeUndefined();
  });
});

describe("MeasuredChrome.problems", () => {
  it("passes conforming layouts in every breakpoint", () => {
    expect(MeasuredChrome.of(measurement()).problems("ide")).toEqual([]);
    expect(MeasuredChrome.of(measurement({ container: NARROW })).problems("ide")).toEqual([]);
    expect(MeasuredChrome.of(measurement({ container: VERY_NARROW })).problems("embedded")).toEqual(
      [],
    );
  });

  it("reports a missing required island", () => {
    const state = measurement();
    delete state.islands.zoom;
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      'zoom: [data-chrome="zoom"] is missing or not visible',
    ]);
  });

  it("reports an island shifted by 2px", () => {
    const state = measurement();
    state.islands.zoom = { ...state.islands.zoom!, left: state.islands.zoom!.left + 2 };
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "zoom: right is 10px, expected 12px (±1px)",
    ]);
  });

  it("requires the second row up to 760px", () => {
    const state = measurement({ container: NARROW, paletteRow: "top" });
    expect(MeasuredChrome.of(state).problems("ide")).toContain(
      'palette: data-palette="top" in a 720px wide container; up to 760px it is "second-row" (guide §5.15)',
    );
  });

  it("rejects the second row above 760px when the palette fits the top row", () => {
    const state = measurement({ paletteRow: "second-row" });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "palette: in the second row although the top row keeps 508px to the menu trigger (at least 16px suffice, guide §5.15)",
    ]);
  });

  it("accepts the second row above 760px for a palette too wide for the top row", () => {
    const container = { width: 900, height: 900 };
    const state = measurement({
      container,
      paletteRow: "second-row",
      islands: { palette: { left: 12, top: 64, width: 876, height: 40 } },
    });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([]);
  });

  it("keeps 16px between the menu trigger and a top-row palette", () => {
    const container = { width: 800, height: 900 };
    const state = measurement({
      container,
      islands: { palette: anchored(container, { width: 680, height: 40 }, { top: 12 }) },
    });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "palette: left is 60px, at least 68px expected",
    ]);
  });

  it("caps the second-row palette at the container width minus 24px", () => {
    const state = measurement({
      container: VERY_NARROW,
      islands: { palette: { left: 4, top: 64, width: 412, height: 40 } },
    });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "palette: width is 412px, at most 396px expected",
    ]);
  });

  it("keeps the top right empty outside the web app", () => {
    const primary = anchored(WIDE, { width: 96, height: 40 }, { top: 12, right: 12 });
    expect(MeasuredChrome.of(measurement({ islands: { primary } })).problems("ide")).toEqual([
      "primary: visible, but the top right stays empty in IDE and embedded hosts (guide §5.7)",
    ]);
  });

  it("reports zoom, pill and legend left visible under an open bottom sheet", () => {
    const inspector = anchored(NARROW, { width: 696, height: 200 }, { left: 12, bottom: 12 });
    const state = measurement({
      container: NARROW,
      islands: { inspector },
      open: { inspector: true },
    });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "zoom: visible, but hidden while the inspector is a bottom sheet (guide §5.11)",
    ]);
  });

  it("limits the bottom sheet to 45% of the container height", () => {
    const inspector = anchored(NARROW, { width: 696, height: 400 }, { left: 12, bottom: 12 });
    const state = measurement({
      container: NARROW,
      islands: { inspector },
      open: { inspector: true },
    });
    delete state.islands.zoom;
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "inspector: height is 400px, at most 315px expected",
    ]);
  });

  it("keeps the side inspector 64px above the bottom", () => {
    const inspector = anchored(WIDE, { width: 288, height: 800 }, { top: 64, right: 12 });
    const state = measurement({ islands: { inspector }, open: { inspector: true } });
    expect(MeasuredChrome.of(state).problems("ide")).toEqual([
      "inspector: bottom is 36px, at least 64px expected",
    ]);
  });

  it("checks the root's state attributes against what is visible", () => {
    const pill = anchored(WIDE, { width: 120, height: 40 }, { left: 12, bottom: 12 });
    expect(MeasuredChrome.of(measurement({ open: { problems: true } })).problems("ide")).toEqual([
      'problems: the root carries data-problems="shown", but the island is not visible',
    ]);
    expect(MeasuredChrome.of(measurement({ islands: { problems: pill } })).problems("ide")).toEqual(
      ['problems: visible, but the root lacks data-problems="shown"'],
    );
  });

  it("requires the legend to be at least 184px wide", () => {
    const legend = anchored(WIDE, { width: 150, height: 100 }, { left: 12, bottom: 12 });
    expect(
      MeasuredChrome.of(measurement({ islands: { legend }, open: { legend: true } })).problems(
        "ide",
      ),
    ).toEqual(["legend: width is 150px, at least 184px expected"]);
  });
});

describe("MeasuredChrome.fitInsets and freeRectangle", () => {
  it("are the guide's table in the top row and the second row", () => {
    expect(MeasuredChrome.of(measurement()).fitInsets("ide")).toEqual({
      top: 88,
      right: 24,
      bottom: 64,
      left: 24,
    });
    expect(MeasuredChrome.of(measurement()).freeRectangle("ide")).toEqual({
      left: 24,
      top: 88,
      right: 1256,
      bottom: 836,
    });
    expect(MeasuredChrome.of(measurement({ container: NARROW })).fitInsets("embedded")).toEqual({
      top: 140,
      right: 24,
      bottom: 64,
      left: 24,
    });
  });

  it("count the web app's pill, never another host's", () => {
    const withPill = measurement({ open: { problems: true } });
    expect(MeasuredChrome.of(withPill).fitInsets("web").bottom).toBe(92);
    expect(MeasuredChrome.of(withPill).fitInsets("ide").bottom).toBe(64);
  });

  it("count an open legend above 440px and a side inspector", () => {
    const legend = anchored(WIDE, { width: 200, height: 120 }, { left: 12, bottom: 12 });
    const inspector = anchored(WIDE, { width: 288, height: 700 }, { right: 12, top: 64 });
    expect(
      MeasuredChrome.of(
        measurement({ open: { legend: true, inspector: true }, islands: { legend, inspector } }),
      ).fitInsets("ide"),
    ).toEqual({ top: 88, right: 324, bottom: 64, left: 236 });
    const narrowLegend = anchored(
      VERY_NARROW,
      { width: 200, height: 120 },
      { left: 12, bottom: 64 },
    );
    expect(
      MeasuredChrome.of(
        measurement({
          container: VERY_NARROW,
          open: { legend: true },
          islands: { legend: narrowLegend },
        }),
      ).fitInsets("ide").left,
    ).toBe(24);
  });

  it("end at the bottom sheet's top edge plus 12, where the legend does not count", () => {
    const sheet = anchored(NARROW, { width: 696, height: 300 }, { left: 12, bottom: 12 });
    const legend = anchored(NARROW, { width: 200, height: 120 }, { left: 12, bottom: 12 });
    const facts = measurement({
      container: NARROW,
      open: { inspector: true, legend: true },
      islands: { inspector: sheet, legend },
    });
    expect(MeasuredChrome.of(facts).fitInsets("ide")).toEqual({
      top: 140,
      right: 24,
      bottom: 324,
      left: 24,
    });
  });

  it("span the whole container on an axis the insets leave no room on", () => {
    const low = measurement({ container: { width: 1280, height: 120 } });
    expect(MeasuredChrome.of(low).freeRectangle("ide")).toEqual({
      left: 24,
      top: 0,
      right: 1256,
      bottom: 120,
    });
  });
});

describe("the web column (0.2)", () => {
  /** The legal line as the web demo renders it: about 380px of text at left 12, bottom 12. */
  const legal = (container: Size) =>
    anchored(container, { width: 380, height: 20 }, { left: 12, bottom: 12 });
  const primary = (container: Size, width = 94) =>
    anchored(container, { width, height: 40 }, { top: 12, right: 12 });
  /** A conforming web app: menu, palette, zoom panel, primary action and legal line at their anchors. */
  const web = (layout: Layout = {}): ChromeMeasurement => {
    const container = layout.container ?? WIDE;
    return measurement({
      ...layout,
      islands: { legal: legal(container), primary: primary(container), ...layout.islands },
    });
  };
  const raisedZoom = (container: Size) =>
    anchored(container, { width: 173, height: 40 }, { right: 12, bottom: 40 });

  it("passes a conforming web app in every breakpoint, the raised zoom row included", () => {
    expect(MeasuredChrome.of(web()).problems("web")).toEqual([]);
    expect(MeasuredChrome.of(web({ container: NARROW })).problems("web")).toEqual([]);
    const narrowest = web({
      container: VERY_NARROW,
      open: { zoomRaised: true },
      islands: { zoom: raisedZoom(VERY_NARROW) },
    });
    expect(MeasuredChrome.of(narrowest).problems("web")).toEqual([]);
  });

  it("anchors the primary action top right, 40 wide while collapsed", () => {
    const collapsed = web({
      open: { primaryCollapsed: true },
      islands: { primary: primary(WIDE, 40) },
    });
    expect(expectedChromeBoxes(collapsed, "web").primary).toEqual({
      top: 12,
      right: 12,
      height: 40,
      width: 40,
    });
    expect(MeasuredChrome.of(collapsed).problems("web")).toEqual([]);
    const labelled = web({ open: { primaryCollapsed: true } });
    expect(MeasuredChrome.of(labelled).problems("web")).toEqual([
      "primary: width is 94px, expected 40px (±1px)",
    ]);
  });

  it("keeps a top-row palette 16px from the primary action (guide §5.15)", () => {
    const container = { width: 1000, height: 900 };
    const wide = web({
      container,
      islands: { palette: anchored(container, { width: 800, height: 40 }, { top: 12 }) },
    });
    expect(MeasuredChrome.of(wide).expectations("web").limits.palette).toEqual({
      minLeft: 68,
      minRight: 122,
    });
    expect(MeasuredChrome.of(wide).problems("web")).toEqual([
      "palette: right is 100px, at least 122px expected",
    ]);
  });

  it("accepts the second row above 760px only once even the icon keeps less than 16px", () => {
    const container = { width: 900, height: 900 };
    const fits = web({
      container,
      paletteRow: "second-row",
      islands: { palette: { left: 100, top: 64, width: 700, height: 40 } },
    });
    expect(MeasuredChrome.of(fits).problems("web")).toEqual([
      "palette: in the second row although the top row keeps 48px to the menu trigger and 48px to the primary action's icon (at least 16px suffice, guide §5.15)",
    ]);
    const tight = web({
      container,
      paletteRow: "second-row",
      islands: { palette: { left: 55, top: 64, width: 790, height: 40 } },
    });
    expect(MeasuredChrome.of(tight).problems("web")).toEqual([]);
  });

  it("stands the legal line at left 12, bottom 12, 20 high, required in the web app", () => {
    const off = web({ islands: { legal: { left: 12, top: 862, width: 380, height: 24 } } });
    expect(MeasuredChrome.of(off).problems("web")).toEqual([
      "legal: bottom is 14px, expected 12px (±1px)",
      "legal: height is 24px, expected 20px (±1px)",
    ]);
    const missing = web();
    delete missing.islands.legal;
    expect(MeasuredChrome.of(missing).problems("web")).toEqual([
      'legal: [data-chrome="legal"] is missing or not visible',
    ]);
  });

  it("raises the zoom panel to 40 and, up to 440px, the legend to 88 with data-zoom-row", () => {
    const legend = anchored(VERY_NARROW, { width: 200, height: 120 }, { left: 12, bottom: 88 });
    const state = web({
      container: VERY_NARROW,
      open: { zoomRaised: true, legend: true },
      islands: { zoom: raisedZoom(VERY_NARROW), legend },
    });
    const boxes = expectedChromeBoxes(state, "web");
    expect(boxes.zoom).toEqual({ right: 12, bottom: 40, width: ZOOM_PANEL_WIDTH, height: 40 });
    expect(boxes.legend).toEqual({ left: 12, bottom: 88 });
    expect(MeasuredChrome.of(state).problems("web")).toEqual([]);
  });

  it("reports a zoom row that does not follow zoomRowRaised (guide §5.10)", () => {
    const raisedWithRoom = web({ open: { zoomRaised: true }, islands: { zoom: raisedZoom(WIDE) } });
    expect(MeasuredChrome.of(raisedWithRoom).webRowProblems("web")).toEqual([
      'zoom: the root carries data-zoom-row="raised" although the zoom panel keeps 703px to the legal line (at least 8px)',
    ]);
    const meeting = web({ container: VERY_NARROW });
    const legalBox = meeting.islands.legal!;
    const zoomBox = meeting.islands.zoom!;
    const raised = zoomRowRaised({
      containerWidth: VERY_NARROW.width,
      legalRight: legalBox.left + legalBox.width,
      zoomWidth: zoomBox.width,
    });
    expect(MeasuredChrome.of(meeting).webRowProblems("web")).toEqual(
      raised
        ? [
            'zoom: -157px between the legal line and the zoom panel, but the root lacks data-zoom-row="raised" (below 8px the zoom panel stands above the legal line)',
          ]
        : [],
    );
  });

  it("leaves a gap within the tolerance of 8px to either decision", () => {
    const container = { width: 1280, height: 900 };
    const borderline = web({
      container,
      islands: { legal: { left: 12, top: 868, width: 1080 - 12 - 8.5, height: 20 } },
    });
    expect(MeasuredChrome.of(borderline).webRowProblems("web")).toEqual([]);
  });

  it("checks data-primary and data-zoom-row against what is visible", () => {
    const hidden = web({ open: { primaryCollapsed: true } });
    delete hidden.islands.primary;
    expect(MeasuredChrome.of(hidden).webRowProblems("web")).toEqual([
      'primary: the root carries data-primary="collapsed", but no primary action is visible',
    ]);
    expect(
      MeasuredChrome.of(
        measurement({ open: { primaryCollapsed: true, zoomRaised: true } }),
      ).webRowProblems("ide"),
    ).toEqual([
      'primary: the root carries data-primary="collapsed" outside the web app',
      'zoom: the root carries data-zoom-row="raised" outside the web app',
    ]);
  });

  it("opens the problems list 8px above the pill, at most min(320px, 100% − 24px) × 320", () => {
    const pill = anchored(WIDE, { width: 120, height: 40 }, { left: 12, bottom: 40 });
    const list = anchored(WIDE, { width: 320, height: 200 }, { left: 12, bottom: 88 });
    const state = web({
      open: { problems: true },
      islands: { problems: pill, "problems-popover": list },
    });
    expect(expectedChromeBoxes(state, "web")["problems-popover"]).toEqual({ left: 12, bottom: 88 });
    expect(MeasuredChrome.of(state).problems("web")).toEqual([]);
    const tooBig = web({
      open: { problems: true },
      islands: {
        problems: pill,
        "problems-popover": { ...list, width: 330, top: list.top - 140, height: 340 },
      },
    });
    expect(MeasuredChrome.of(tooBig).problems("web")).toEqual([
      "problems-popover: width is 330px, at most 320px expected",
      "problems-popover: height is 340px, at most 320px expected",
    ]);
    expect(
      MeasuredChrome.of(
        web({ container: VERY_NARROW, open: { problems: true }, islands: { problems: pill } }),
      ).expectations("web").limits["problems-popover"],
    ).toEqual({ maxWidth: 320, maxHeight: 320 });
    const alone = web({ islands: { "problems-popover": list } });
    expect(MeasuredChrome.of(alone).problems("web")).toEqual([
      "problems-popover: visible, but the problems list opens only above a visible pill (guide §5.10)",
    ]);
    expect(
      MeasuredChrome.of(measurement({ islands: { "problems-popover": list } })).problems("ide"),
    ).toEqual([
      "problems-popover: visible, but the IDE host opens its Problems view, never a list of its own (guide §5.10)",
    ]);
  });

  it("centres the toast stack at toastStackBottom of the measured bottom row", () => {
    const state = web();
    const obstacles = [
      ChromeContainer.of(WIDE).bottomObstacle(state.islands.zoom!),
      ChromeContainer.of(WIDE).bottomObstacle(state.islands.legal!),
    ];
    const bottom = toastStackBottom({ containerWidth: WIDE.width, obstacles });
    const toasts = anchored(WIDE, { width: toastStackWidth(WIDE.width), height: 42 }, { bottom });
    state.islands.toasts = toasts;
    expect(expectedChromeBoxes(state, "web").toasts).toEqual({
      centerX: 640,
      width: toastStackWidth(WIDE.width),
      bottom,
    });
    expect(MeasuredChrome.of(state).problems("web")).toEqual([]);
    state.islands.toasts = { ...toasts, top: toasts.top - 10 };
    expect(MeasuredChrome.of(state).problems("web")).toEqual([
      `toasts: bottom is ${bottom + 10}px, expected ${bottom}px (±1px)`,
    ]);
    expect(MeasuredChrome.of(measurement({ islands: { toasts } })).problems("ide")).toEqual([
      "toasts: visible, but the IDE host shows no toasts; the extension shows the host's notification (guide §13.5)",
    ]);
    expect(MeasuredChrome.of(measurement({ islands: { toasts } })).problems("embedded")).toEqual([
      "toasts: visible, but the embedded host shows no toasts; the embedding host shows its own feedback (guide §5.2, §9)",
    ]);
  });

  it("stands the bottom-left stack and the raised zoom panel on a wrapped legal line", () => {
    const container = { width: 320, height: 700 };
    const wrapped = anchored(container, { width: 296, height: 40 }, { left: 12, bottom: 12 });
    const state = web({
      container,
      open: { problems: true, zoomRaised: true },
      islands: {
        legal: wrapped,
        primary: primary(container, 40),
        problems: anchored(container, { width: 120, height: 40 }, { left: 12, bottom: 60 }),
        zoom: anchored(container, { width: 173, height: 40 }, { right: 12, bottom: 60 }),
      },
    });
    const expected = expectedChromeBoxes(state, "web");
    expect(expected.legal).toEqual({ left: 12, bottom: 12, height: 40 });
    expect(expected.problems).toMatchObject({ bottom: 60 });
    expect(expected.zoom).toMatchObject({ bottom: 60 });
    expect(MeasuredChrome.of(state).expectations("web").limits.legal).toEqual({ maxWidth: 296 });
    expect(MeasuredChrome.of(state).fitInsets("web").bottom).toBe(112);
    const overflowing = web({ container, islands: { legal: { ...wrapped, width: 380 } } });
    expect(MeasuredChrome.of(overflowing).problems("web")).toContain(
      "legal: width is 380px, at most 296px expected",
    );
  });

  it("lifts the toast stack only where its widest card would meet the bottom row", () => {
    // The legal line with a GitHub link ends 7.5px before the 480px stack's column.
    const state = web({
      islands: { legal: { left: 12, top: WIDE.height - 32, width: 380.5, height: 20 } },
    });
    const narrowCard = { ...state, toastCardWidth: 146 };
    narrowCard.islands = {
      ...state.islands,
      toasts: anchored(WIDE, { width: 480, height: 42 }, { bottom: 12 }),
    };
    expect(expectedChromeBoxes(narrowCard, "web").toasts?.bottom).toBe(12);
    expect(MeasuredChrome.of(narrowCard).problems("web")).toEqual([]);
    const wideCard = { ...narrowCard, toastCardWidth: 480 };
    expect(expectedChromeBoxes(wideCard, "web").toasts?.bottom).toBe(40);
  });

  it("centres the start screen card both ways, the work chrome no longer required", () => {
    const card = { left: 440, top: 300, width: 400, height: 300 };
    const state = measurement({
      open: { emptyState: true },
      islands: { legal: legal(WIDE), "empty-state": card },
    });
    for (const name of ["menu", "palette", "zoom"] as const) delete state.islands[name];
    expect(MeasuredChrome.of(state).expectations("web").required).toEqual(["empty-state", "legal"]);
    expect(expectedChromeBoxes(state, "web")["empty-state"]).toEqual({
      centerX: 640,
      centerY: 450,
      width: 400,
    });
    expect(MeasuredChrome.of(state).problems("web")).toEqual([]);
    state.islands["empty-state"] = { ...card, left: 450, top: 302, width: 380 };
    expect(MeasuredChrome.of(state).problems("web")).toEqual([
      "empty-state: centerY is 452px, expected 450px (±1px)",
      "empty-state: width is 380px, expected 400px (±1px)",
    ]);
    const narrow = measurement({ container: VERY_NARROW, open: { emptyState: true } });
    expect(
      MeasuredChrome.of({ ...narrow, islands: { "empty-state": card } }).expectations("web").boxes[
        "empty-state"
      ],
    ).toEqual({
      centerX: 210,
      centerY: 350,
      width: 396,
    });
  });

  it("checks data-empty-state against the card", () => {
    const card = { left: 440, top: 300, width: 400, height: 300 };
    expect(MeasuredChrome.of(web({ islands: { "empty-state": card } })).problems("web")).toEqual([
      'empty-state: visible, but the root lacks data-empty-state="shown"',
    ]);
    const missing = measurement({ open: { emptyState: true }, islands: { legal: legal(WIDE) } });
    expect(MeasuredChrome.of(missing).problems("web")).toEqual([
      'empty-state: [data-chrome="empty-state"] is missing or not visible',
      'empty-state: the root carries data-empty-state="shown", but the island is not visible',
    ]);
  });

  it("insets the drop zone 12px on every side", () => {
    const zone = { left: 12, top: 12, width: 1256, height: 876 };
    expect(MeasuredChrome.of(web({ islands: { "drop-zone": zone } })).problems("web")).toEqual([]);
    expect(
      MeasuredChrome.of(web({ islands: { "drop-zone": { ...zone, width: 1260 } } })).problems(
        "web",
      ),
    ).toEqual(["drop-zone: right is 8px, expected 12px (±1px)"]);
  });

  it("never shows the web column in the IDE and embedded hosts", () => {
    const islands = {
      legal: legal(WIDE),
      "empty-state": { left: 440, top: 300, width: 400, height: 300 },
      "drop-zone": { left: 12, top: 12, width: 1256, height: 876 },
    };
    expect(MeasuredChrome.of(measurement({ islands })).problems("embedded")).toEqual([
      "legal: visible, but the legal line belongs to the web app; an IDE or an embedding host carries its own (guide §5.2)",
      "empty-state: visible, but IDE and embedded hosts have no start screen; they show the empty-file hint (guide §13.5)",
      "drop-zone: visible, but IDE and embedded hosts have no drop zone; their files belong to the host (guide §5.2)",
      'empty-state: visible, but the root lacks data-empty-state="shown"',
    ]);
  });

  it("keeps 92px at the bottom of the fit with the zoom panel raised", () => {
    expect(
      MeasuredChrome.of(web({ container: VERY_NARROW, open: { zoomRaised: true } })).fitInsets(
        "web",
      ).bottom,
    ).toBe(92);
    expect(MeasuredChrome.of(web({ container: VERY_NARROW })).fitInsets("web").bottom).toBe(64);
  });
});

describe("MeasuredChrome: the probes of the bottom row", () => {
  const bottomRow = (
    islands: ChromeMeasurement["islands"],
    toastCardWidth?: number,
  ): ChromeMeasurement => ({
    container: { width: 1280, height: 900 },
    paletteRow: "top",
    islands,
    open: {
      legend: false,
      inspector: false,
      problems: false,
      emptyState: false,
      primaryCollapsed: false,
      zoomRaised: false,
    },
    ...(toastCardWidth === undefined ? {} : { toastCardWidth }),
  });
  const legal = { left: 12, top: 868, width: 380.5, height: 20 };
  const zoom = { left: 1095, top: 848, width: 173, height: 40 };

  it("probes the zoom row 4px on either side of its 8px limit to the measured legal line", () => {
    // 12 + 380.5 + 4 + 173 + 12 = 581.5
    expect(MeasuredChrome.of(bottomRow({ legal, zoom })).zoomRowProbes()).toEqual([
      { distance: 4, width: 582 },
      { distance: 12, width: 590 },
    ]);
    expect(MeasuredChrome.of(bottomRow({ zoom })).zoomRowProbes()).toEqual([]);
  });

  it("probes the toast stack where the widest card's column keeps 12px and 4px to the bottom row", () => {
    // beside the legal line 2 × (392.5 + 12) + 398.7 = 1207.7, beside the zoom panel 2 × 197 + 398.7
    expect(MeasuredChrome.of(bottomRow({ legal, zoom }, 398.7)).toastLiftProbes()).toEqual([
      { distance: 12, width: 1208 },
      { distance: 4, width: 1192 },
    ]);
    // without a legal line the zoom panel decides: 2 × (12 + 12 + 173) + 200
    expect(MeasuredChrome.of(bottomRow({ zoom }, 200)).toastLiftProbes()).toEqual([
      { distance: 12, width: 594 },
      { distance: 4, width: 578 },
    ]);
    expect(MeasuredChrome.of(bottomRow({ legal, zoom })).toastLiftProbes()).toEqual([]);
  });
});

describe("measureChrome", () => {
  const page = useSerializingPage(clearShellPage);

  it("measures the visible islands relative to the root's padding box", async () => {
    buildShell();
    await expect(measureChrome(page)).resolves.toEqual({
      container: { width: 720, height: 700 },
      paletteRow: "second-row",
      open: {
        legend: true,
        inspector: false,
        problems: true,
        emptyState: false,
        primaryCollapsed: false,
        zoomRaised: false,
      },
      islands: {
        menu: { left: 12, top: 12, width: 40, height: 40 },
        palette: { left: 280, top: 64, width: 160, height: 40 },
        problems: { left: 12, top: 648, width: 120, height: 40 },
        legend: { left: 12, top: 500, width: 200, height: 140 },
        zoom: { left: 535, top: 648, width: 173, height: 40 },
      },
    });
  });

  it("rejects a missing root and duplicated islands", async () => {
    await expect(measureChrome(page, ".nothing")).rejects.toThrow(
      'no element matches the shell root selector ".nothing"',
    );
    const root = buildShell();
    const copy = root.querySelector('[data-chrome="zoom"]')!.cloneNode() as HTMLElement;
    place(copy, 10, 10, 10, 10);
    root.append(copy);
    await expect(measureChrome(page)).rejects.toThrow('more than one visible [data-chrome="zoom"]');
  });
});

describe("measureChrome in the web column (0.2)", () => {
  const page = useSerializingPage(clearWebPage);

  it("measures the web app's state attributes", async () => {
    buildWebShell();
    const measured = await measureChrome(page);
    expect(measured.open).toEqual({
      legend: false,
      inspector: false,
      problems: true,
      emptyState: true,
      primaryCollapsed: true,
      zoomRaised: true,
    });
    expect(Object.keys(measured.islands).sort()).toEqual(
      [
        "menu",
        "palette",
        "primary",
        "problems",
        "legal",
        "toasts",
        "empty-state",
        "drop-zone",
        "problems-popover",
      ].sort(),
    );
  });
});
