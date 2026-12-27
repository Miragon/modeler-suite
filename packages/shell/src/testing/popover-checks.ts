import { LEGAL_LINE_HEIGHT, SHELL, defaultMessages, type Size } from "../core/index.js";
import { BoxComparison, GEOMETRY_TOLERANCE_PX } from "./geometry.js";
import type { LegalLineFacts, PopoverFacts } from "./web-facts.js";
import { PageLanguage } from "./web-checks.js";

/**
 * The keys pressed in the problems list's popover, and where the focus went.
 */
export class PopoverKeySteps {
  readonly #steps: readonly PopoverKeyStep[];

  constructor(steps: readonly PopoverKeyStep[]) {
    this.#steps = steps;
  }

  /**
   * Guide §5.10, §12 (WCAG 2.1.1): the keyboard reaches every row of the problems list, text rows
   * without an element too, and each focused row scrolls into the list's visible part.
   */
  problems(rowCount: number): string[] {
    const steps = this.#steps;
    const problems: string[] = [];
    for (const step of steps) {
      if (step.focused?.index !== step.expected) {
        problems.push(
          `problems-popover: ${step.key} reaches ${step.focused ? `row ${step.focused.index + 1}` : "no row"}, expected row ${step.expected + 1} of ${rowCount}; the keyboard reads every row, text rows too (guide §5.10, WCAG 2.1.1)`,
        );
      } else if (!step.focused.inView) {
        problems.push(
          `problems-popover: row ${step.expected + 1} takes the focus on ${step.key} but stays scrolled out of the list`,
        );
      }
    }
    return problems;
  }
}

/**
 * The problems list's popover, open or closed.
 */
export class PopoverState {
  readonly #facts: PopoverFacts;

  constructor(facts: PopoverFacts) {
    this.#facts = facts;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in web-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /** The problems list once the pill opened it (guide §5.10). */
  openProblems(container: Size, lang: string): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    const popover = facts.popover;
    if (!popover?.visible)
      return ["problems-popover: a click on the pill shows no problems list (guide §5.10)"];
    if (popover.attributes.role !== "dialog") {
      problems.push(`problems-popover: role "${popover.attributes.role ?? ""}", expected "dialog"`);
    }
    if (popover.attributes["aria-modal"] === "true")
      problems.push('problems-popover: aria-modal="true"; it is not modal');
    if (!popover.title) {
      problems.push("problems-popover: not labelled by its title (aria-labelledby)");
    } else if (
      new PageLanguage(lang).speaksEnglish() &&
      popover.title !== defaultMessages.problemsTitle
    ) {
      problems.push(
        `problems-popover: titled "${popover.title}", expected "${defaultMessages.problemsTitle}" (guide §5.10)`,
      );
    }
    if (facts.pill?.attributes["aria-expanded"] !== "true") {
      problems.push(
        `problems: aria-expanded is "${facts.pill?.attributes["aria-expanded"] ?? ""}" while the list is open, expected "true"`,
      );
    }
    if (facts.rows.length === 0) {
      problems.push(
        "problems-popover: the list has no rows; show.problems passes items in the web host",
      );
    }
    for (const row of facts.rows) {
      if (row.height < SHELL.entry - GEOMETRY_TOLERANCE_PX) {
        problems.push(
          `problems-popover: the row "${row.text}" is ${PopoverState.#round(row.height)}px high, at least ${SHELL.entry}px (guide §5.10)`,
        );
      }
      if (!row.icon)
        problems.push(`problems-popover: the row "${row.text}" has no severity icon (guide §5.10)`);
    }
    if (facts.focus !== "popover") {
      problems.push(
        `problems-popover: opening it leaves the focus on ${facts.focused}; it moves to the first row (API.md, Problems popover)`,
      );
    }
    const pill = facts.pill;
    if (pill) {
      problems.push(
        ...new BoxComparison(popover.box, container).mismatches({
          name: "problems-popover",
          expected: { left: SHELL.edge, bottom: container.height - pill.box.top + SHELL.gap },
        }),
      );
      if (
        popover.box.width >
        Math.min(320, container.width - 2 * SHELL.edge) + GEOMETRY_TOLERANCE_PX + 1e-6
      ) {
        problems.push(
          `problems-popover: width is ${PopoverState.#round(popover.box.width)}px, at most ${PopoverState.#round(Math.min(320, container.width - 2 * SHELL.edge))}px expected`,
        );
      }
      if (popover.box.height > 320 + GEOMETRY_TOLERANCE_PX + 1e-6) {
        problems.push(
          `problems-popover: height is ${PopoverState.#round(popover.box.height)}px, at most 320px expected`,
        );
      }
    }
    return problems;
  }

  /** The problems list after a way of closing it (guide §5.10, API.md). */
  closedProblems(how: "Escape" | "an outside click" | "a row with an element"): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    if (facts.popover?.visible) problems.push(`problems-popover: ${how} does not close the list`);
    if (facts.pill && facts.pill.attributes["aria-expanded"] !== "false") {
      problems.push(
        `problems: aria-expanded is "${facts.pill.attributes["aria-expanded"] ?? ""}" after ${how}, expected "false"`,
      );
    }
    if (how === "Escape" && facts.focus !== "pill") {
      problems.push(
        `problems-popover: Escape leaves the focus on ${facts.focused}, expected the pill`,
      );
    }
    if (how === "an outside click" && facts.focus === "pill") {
      problems.push(
        "problems-popover: an outside click moved the focus to the pill; it closes without moving the focus",
      );
    }
    if (how === "a row with an element" && facts.focus !== "canvas") {
      problems.push(
        `problems-popover: a row with an element leaves the focus on ${facts.focused}, expected the canvas`,
      );
    }
    return problems;
  }
}

/**
 * The web app's legal line, its reach and its wrap.
 */
export class LegalLine {
  readonly #facts: LegalLineFacts;

  constructor(facts: LegalLineFacts) {
    this.#facts = facts;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in web-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /**
   * Guide §5.10, WCAG 1.4.10: in the narrowest container every legal link lies whole inside the legal
   * line and the container, so Impressum and Datenschutz are never cut off or scrolled away.
   */
  reachProblems(): string[] {
    const facts = this.#facts;
    const legal = facts.legal;
    if (!legal) return [];
    const width = LegalLine.#round(facts.container.width);
    const problems: string[] = [];
    for (const link of facts.links) {
      const box = link.box;
      const inside =
        box.left >= Math.max(0, legal.left) - GEOMETRY_TOLERANCE_PX &&
        box.left + box.width <=
          Math.min(legal.left + legal.width, facts.container.width) + GEOMETRY_TOLERANCE_PX &&
        box.top >= legal.top - GEOMETRY_TOLERANCE_PX &&
        box.top + box.height <= legal.top + legal.height + GEOMETRY_TOLERANCE_PX;
      if (!inside) {
        problems.push(
          `legal: [${width}px wide] "${link.text}" is cut off or scrolled out of the legal line; it wraps instead (guide §5.10, WCAG 1.4.10)`,
        );
      }
    }
    return problems;
  }

  /**
   * Guide §5.10 (design system 1.15.0): a legal line too wide for its container wraps between its
   * entries, never inside one, and each separator travels with the link after it, so no line ends
   * in a separator.
   */
  wrapProblems(): string[] {
    const facts = this.#facts;
    if (!facts.legal) return [];
    const width = LegalLine.#round(facts.container.width);
    const problems: string[] = [];
    for (const link of facts.links) {
      if (link.lines.length > 1) {
        problems.push(
          `legal: [${width}px wide] "${link.text}" breaks across ${link.lines.length} lines; the line wraps between its entries (guide §5.10)`,
        );
      }
    }
    for (const separator of facts.separators) {
      const next = separator.next === null ? undefined : facts.links[separator.next];
      const line = next?.lines[0];
      if (!next || line === undefined) continue;
      if (Math.abs(separator.centerY - line) >= LEGAL_LINE_HEIGHT / 2) {
        problems.push(
          `legal: [${width}px wide] the separator before "${next.text}" ends the line above; each separator travels with the link after it (guide §5.10)`,
        );
      }
    }
    return problems;
  }
}

/** One ArrowDown (or End) in the open problems list: the row it should reach, and the one it did. */
export interface PopoverKeyStep {
  key: string;
  expected: number;
  focused: { index: number; inView: boolean } | null;
}
