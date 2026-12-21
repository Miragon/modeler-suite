import { describe, expect, it } from "vitest";
import type { AriaFacts } from "./facts.js";
import { MIRAGON_DATENSCHUTZ, MIRAGON_HOME, MIRAGON_IMPRESSUM } from "./web-checks.js";
import {
  TopRow,
  PrimaryTooltip,
  PrimaryActivation,
  LegalLinks,
  ZoomRow,
} from "./top-row-checks.js";
import type { TopRowFacts } from "./web-facts.js";

describe("the web app's top row (guide §5.15)", () => {
  /** The web demo's top row: menu right edge 52, a 648px palette, a 94px labelled Share action. */
  const sample = (
    width: number,
    state: {
      collapsed?: boolean;
      row?: "top" | "second-row";
      label?: string | null;
      primaryWidth?: number;
    } = {},
  ): TopRowFacts => {
    const collapsed = state.collapsed ?? false;
    const primaryWidth = state.primaryWidth ?? (collapsed ? 40 : 94);
    return {
      container: { width, height: 900 },
      paletteRow: state.row ?? "top",
      paletteWidth: 648,
      menuRight: 52,
      primary: {
        box: { left: width - 12 - primaryWidth, top: 12, width: primaryWidth, height: 40 },
        client: { x: width - 12 - primaryWidth / 2, y: 32 },
        collapsed,
        ariaLabel: "Share",
        describedBy: null,
        label: state.label !== undefined ? state.label : collapsed ? null : "Share",
      },
    };
  };

  it("takes the labelled width from the widest labelled measurement", () => {
    expect(new TopRow([sample(1280), sample(880, { collapsed: true })]).labelledWidth()).toBe(94);
    expect(new TopRow([sample(880, { collapsed: true })]).labelledWidth()).toBeUndefined();
  });

  it("accepts label, then icon only, then the second row with the label back", () => {
    expect(
      new TopRow([
        sample(1280),
        sample(904),
        sample(880, { collapsed: true }),
        sample(808, { collapsed: true }),
        sample(760, { row: "second-row" }),
      ]).problems(94, "Share"),
    ).toEqual([]);
  });

  it("reports a label that should have collapsed, and a collapse that came too early", () => {
    expect(new TopRow([sample(856)]).problems(94, "Share")).toEqual([
      "[856px wide] primary: shows its label, but the 648px palette fits the top row only beside the icon; the label collapses first (guide §5.15)",
    ]);
    expect(new TopRow([sample(1280, { collapsed: true })]).problems(94, "Share")).toEqual([
      "[1280px wide] primary: collapsed although its 94px label fits (guide §5.15)",
    ]);
  });

  it("reports a palette that moved before the label collapsed, or stayed when even the icon is too close", () => {
    expect(
      new TopRow([sample(856, { collapsed: true, row: "second-row" })]).problems(94, "Share"),
    ).toEqual([
      "[856px wide] palette: in the second row although it fits the top row beside the collapsed primary action; the label collapses first (guide §5.15)",
    ]);
    expect(
      new TopRow([sample(776, { row: "top", collapsed: true })]).problems(94, "Share"),
    ).toEqual([
      "[776px wide] primary: collapsed although its 94px label fits (guide §5.15)",
      "[776px wide] palette: in the top row although it keeps less than 16px to the primary action even icon only (guide §5.15)",
    ]);
  });

  it("leaves a width alone where 1px flips the decision", () => {
    // 892px: the labelled action keeps exactly 16px to the palette
    expect(
      new TopRow([sample(892, { collapsed: true }), sample(892)]).problems(94, "Share"),
    ).toEqual([]);
  });

  it("wants a collapsed action 40 wide, without its label, with its name and no description", () => {
    const broken = sample(856, { collapsed: true, primaryWidth: 60, label: "Share" });
    broken.primary!.ariaLabel = "";
    broken.primary!.describedBy = "cd-shell-tooltip-1";
    expect(new TopRow([broken]).problems(94, "Share")).toEqual([
      "[856px wide] primary: 60px wide while collapsed, expected 40px",
      '[856px wide] primary: collapsed, but its label "Share" still shows',
      '[856px wide] primary: the aria-label is "" while collapsed; it keeps "Share" (guide §5.15)',
      '[856px wide] primary: aria-describedby="cd-shell-tooltip-1"; its tooltip repeats the name (API.md, Primary action)',
    ]);
    expect(new TopRow([sample(1280, { label: null })]).problems(94, "Share")).toEqual([
      '[1280px wide] primary: shows no label although the root lacks data-primary="collapsed"',
    ]);
  });

  it("shows the chrome tooltip only while collapsed, with the label", () => {
    expect(new PrimaryTooltip("Share").problems(true, "Share", 856)).toEqual([]);
    expect(new PrimaryTooltip(null).problems(false, "Share", 1280)).toEqual([]);
    expect(new PrimaryTooltip(null).problems(true, "Share", 856)).toEqual([
      '[856px wide] primary: no chrome tooltip while collapsed; it shows the label "Share" (guide §5.15)',
    ]);
    expect(new PrimaryTooltip("Menu").problems(true, "Share", 856)).toEqual([
      '[856px wide] primary: the tooltip while collapsed reads "Menu", expected "Share"',
    ]);
    expect(new PrimaryTooltip("Share").problems(false, "Share", 1280)).toEqual([
      '[1280px wide] primary: a tooltip "Share" while the label shows; only the collapsed action has one',
    ]);
  });

  it("wants one click from the pointer and one from Enter", () => {
    expect(new PrimaryActivation({ pointer: 1, enter: 1 }).problems()).toEqual([]);
    expect(new PrimaryActivation({ pointer: 2, enter: 0 }).problems()).toEqual([
      "primary: a pointer click reached it 2 times, expected once",
      "primary: Enter on the focused primary action clicked it 0 times, expected once (keyboard activation)",
    ]);
  });
});

describe("legal line content and the zoom row", () => {
  const links = (): AriaFacts["legalLinks"] => [
    {
      text: "© 2026 Miragon GmbH",
      href: MIRAGON_HOME,
      lang: null,
      target: "_blank",
      rel: "noopener noreferrer",
    },
    {
      text: "Impressum",
      href: MIRAGON_IMPRESSUM,
      lang: "de",
      target: "_blank",
      rel: "noopener noreferrer",
    },
    {
      text: "Datenschutz",
      href: MIRAGON_DATENSCHUTZ,
      lang: "de",
      target: "_blank",
      rel: "noopener noreferrer",
    },
  ];

  it("starts with the copyright, then Impressum and Datenschutz with the kit's URLs", () => {
    expect(new LegalLinks(links()).problems()).toEqual([]);
    const wrong = links();
    wrong[0] = { ...wrong[0]!, href: "https://miragon.io" };
    wrong[2] = { ...wrong[2]!, href: "https://www.miragon.io/privacy/" };
    expect(new LegalLinks(wrong).problems()).toEqual([
      'legal: the copyright links "https://miragon.io", expected https://www.miragon.io/',
      'legal: "Datenschutz" links "https://www.miragon.io/privacy/", expected https://www.miragon.io/datenschutz/',
    ]);
    expect(new LegalLinks([links()[1]!, links()[0]!]).problems()).toEqual([
      'legal: the line starts with "Impressum", expected the copyright "© <year> Miragon GmbH" (guide §5.10)',
      'legal: the links read "Impressum", "© 2026 Miragon GmbH"; expected the copyright, "Impressum", "Datenschutz", then the modeler\'s links (guide §5.10)',
    ]);
  });

  it("stands the zoom panel at 12px, at 40px while raised", () => {
    const container = { width: 420, height: 700 };
    const low = { left: 235, top: 648, width: 173, height: 40 };
    expect(new ZoomRow(low).bottomProblems(false, container)).toEqual([]);
    expect(new ZoomRow(low).bottomProblems(true, container)).toEqual([
      "[420px wide, raised] zoom: bottom is 12px, expected 40px (±1px)",
    ]);
    expect(new ZoomRow(undefined).bottomProblems(true, container)).toEqual([]);
  });
});
