import { SHELL, decideTopRow, legalLineHeight, type Size } from "../core/index.js";
import type { AriaFacts } from "./facts.js";
import { BoxComparison, GEOMETRY_TOLERANCE_PX, type IslandBox } from "./geometry.js";
import type { TopRowFacts } from "./web-facts.js";
import { ElementText } from "./element-text.js";
import { MIRAGON_HOME, MIRAGON_IMPRESSUM, MIRAGON_DATENSCHUTZ } from "./web-checks.js";

/**
 * The web app's top row, sampled at several widths.
 */
export class TopRow {
  readonly #samples: readonly TopRowFacts[];

  constructor(samples: readonly TopRowFacts[]) {
    this.#samples = samples;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in web-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  // ---- webChrome ----
  /** The labelled width of the primary action: its widest measurement while it showed the label. */
  labelledWidth(): number | undefined {
    const samples = this.#samples;
    const widths = samples.flatMap((sample) =>
      sample.primary && !sample.primary.collapsed && sample.primary.label
        ? [sample.primary.box.width]
        : [],
    );
    return widths.length > 0 ? Math.max(...widths) : undefined;
  }

  /**
   * Guide §5.15 at every measured width: the primary action loses its label before the palette
   * moves to the second row (`decideTopRow` with the measured widths); collapsed it is 40 × 40, keeps
   * its `aria-label` and has no `aria-describedby`. A width where a 1px difference flips the
   * decision is left out.
   */
  problems(withLabel: number, name: string): string[] {
    const samples = this.#samples;
    const problems: string[] = [];
    for (const sample of samples) {
      const { container, paletteWidth, menuRight, primary } = sample;
      if (!primary || paletteWidth === null || menuRight === null) continue;
      const decide = (palette: number, labelled: number) =>
        decideTopRow({
          containerWidth: container.width,
          paletteWidth: palette,
          menuRight,
          primary: { withLabel: labelled, iconOnly: SHELL.row },
        });
      const expected = decide(paletteWidth, withLabel);
      const low = decide(paletteWidth - 1, withLabel - 1);
      const high = decide(paletteWidth + 1, withLabel + 1);
      const at = `[${TopRow.#round(container.width)}px wide]`;
      if (
        low.paletteRow === high.paletteRow &&
        low.primaryLabel === high.primaryLabel &&
        expected.paletteRow === low.paletteRow &&
        expected.primaryLabel === low.primaryLabel
      ) {
        const collapsed = expected.primaryLabel === "collapsed";
        if (collapsed && !primary.collapsed) {
          problems.push(
            expected.paletteRow === "top"
              ? `${at} primary: shows its label, but the ${TopRow.#round(paletteWidth)}px palette fits the top row only beside the icon; the label collapses first (guide §5.15)`
              : `${at} primary: shows its label, but it no longer fits next to the menu trigger (data-primary="collapsed", guide §5.15)`,
          );
        }
        if (!collapsed && primary.collapsed) {
          problems.push(
            `${at} primary: collapsed although its ${TopRow.#round(withLabel)}px label fits (guide §5.15)`,
          );
        }
        if (expected.paletteRow !== sample.paletteRow) {
          problems.push(
            expected.paletteRow === "top"
              ? `${at} palette: in the second row although it fits the top row beside the collapsed primary action; the label collapses first (guide §5.15)`
              : `${at} palette: in the top row although it keeps less than 16px to the primary action even icon only (guide §5.15)`,
          );
        }
      }
      if (primary.collapsed) {
        if (Math.abs(primary.box.width - SHELL.row) > GEOMETRY_TOLERANCE_PX + 1e-6) {
          problems.push(
            `${at} primary: ${TopRow.#round(primary.box.width)}px wide while collapsed, expected ${SHELL.row}px`,
          );
        }
        if (primary.label)
          problems.push(`${at} primary: collapsed, but its label "${primary.label}" still shows`);
        if (primary.ariaLabel !== name) {
          problems.push(
            `${at} primary: the aria-label is "${primary.ariaLabel ?? ""}" while collapsed; it keeps "${name}" (guide §5.15)`,
          );
        }
      } else if (!primary.label) {
        problems.push(
          `${at} primary: shows no label although the root lacks data-primary="collapsed"`,
        );
      }
      if (primary.describedBy) {
        problems.push(
          `${at} primary: aria-describedby="${primary.describedBy}"; its tooltip repeats the name (API.md, Primary action)`,
        );
      }
    }
    return problems;
  }
}

/**
 * The tooltip of the web app's primary action.
 */
export class PrimaryTooltip {
  readonly #tooltip: string | null;

  constructor(tooltip: string | null) {
    this.#tooltip = tooltip;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in web-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /** The chrome tooltip of the primary action: only while collapsed, with its label (guide §5.15). */
  problems(collapsed: boolean, name: string, width: number): string[] {
    const tooltip = this.#tooltip;
    const at = `[${PrimaryTooltip.#round(width)}px wide]`;
    if (collapsed && tooltip === null) {
      return [
        `${at} primary: no chrome tooltip while collapsed; it shows the label "${name}" (guide §5.15)`,
      ];
    }
    if (collapsed && tooltip !== null && !ElementText.normalize(tooltip).startsWith(name)) {
      return [
        `${at} primary: the tooltip while collapsed reads "${ElementText.normalize(tooltip)}", expected "${name}"`,
      ];
    }
    if (!collapsed && tooltip !== null) {
      return [
        `${at} primary: a tooltip "${ElementText.normalize(tooltip)}" while the label shows; only the collapsed action has one`,
      ];
    }
    return [];
  }
}

/**
 * What a click on the web app's primary action did.
 */
export class PrimaryActivation {
  readonly #clicks: { pointer: number; enter: number };

  constructor(clicks: { pointer: number; enter: number }) {
    this.#clicks = clicks;
  }

  /** A key on the primary action: a native button turns Enter into one click (guide §5.7). */
  problems(): string[] {
    const clicks = this.#clicks;
    const problems: string[] = [];
    if (clicks.pointer !== 1)
      problems.push(`primary: a pointer click reached it ${clicks.pointer} times, expected once`);
    if (clicks.enter !== 1) {
      problems.push(
        `primary: Enter on the focused primary action clicked it ${clicks.enter} times, expected once (keyboard activation)`,
      );
    }
    return problems;
  }
}

/**
 * The links of the web app's legal line.
 */
export class LegalLinks {
  readonly #links: AriaFacts["legalLinks"];

  constructor(links: AriaFacts["legalLinks"]) {
    this.#links = links;
  }

  /** The legal line's content (guide §5.10, docs-site kit `miragon/legal.ts`). */
  problems(): string[] {
    const links = this.#links;
    const problems: string[] = [];
    const [copyright, impressum, datenschutz] = links;
    if (!copyright || !copyright.text.startsWith("©") || !copyright.text.includes("Miragon GmbH")) {
      problems.push(
        `legal: the line starts with "${copyright?.text ?? ""}", expected the copyright "© <year> Miragon GmbH" (guide §5.10)`,
      );
    } else if (copyright.href !== MIRAGON_HOME) {
      problems.push(`legal: the copyright links "${copyright.href}", expected ${MIRAGON_HOME}`);
    }
    const expected: Array<[typeof impressum, string, string]> = [
      [impressum, "Impressum", MIRAGON_IMPRESSUM],
      [datenschutz, "Datenschutz", MIRAGON_DATENSCHUTZ],
    ];
    for (const [link, text, href] of expected) {
      if (link?.text !== text) {
        problems.push(
          `legal: the links read ${links.map((entry) => `"${entry.text}"`).join(", ")}; expected the copyright, "Impressum", "Datenschutz", then the modeler's links (guide §5.10)`,
        );
        break;
      }
      if (link.href !== href)
        problems.push(`legal: "${text}" links "${link.href}", expected ${href}`);
    }
    return [...new Set(problems)];
  }
}

/**
 * The zoom row, raised above the legal line in the web app.
 */
export class ZoomRow {
  readonly #zoom: IslandBox | undefined;

  constructor(zoom: IslandBox | undefined) {
    this.#zoom = zoom;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in web-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /**
   * The zoom panel's bottom in the web app: 12px, 40px while `data-zoom-row="raised"` (on a legal line
   * that wraps, 8px above its measured `legalHeight`).
   */
  bottomProblems(raised: boolean, container: Size, legalHeight?: number): string[] {
    const zoom = this.#zoom;
    if (!zoom) return [];
    const bottom = raised ? SHELL.edge + legalLineHeight(legalHeight) + SHELL.gap : SHELL.edge;
    return new BoxComparison(zoom, container)
      .mismatches({ name: "zoom", expected: { bottom } })
      .map(
        (problem) =>
          `[${ZoomRow.#round(container.width)}px wide${raised ? ", raised" : ""}] ${problem}`,
      );
  }
}
