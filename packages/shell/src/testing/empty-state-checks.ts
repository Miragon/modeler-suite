import { SHELL, defaultMessages, type Size } from "../core/index.js";
import type { MenuEntryFacts } from "./facts.js";
import { BoxComparison } from "./geometry.js";
import { ShortcutChipChecks } from "./key-shortcut-checks.js";
import type { RecordedKey } from "./page-tools.js";
import type { EmptyStateFacts } from "./web-facts.js";
import { PageLanguage } from "./web-checks.js";

/** The web app's start screen as the `emptyState` case reads it (guide §8). */
export class StartScreenChecks {
  private constructor(private readonly facts: EmptyStateFacts) {}

  static of(facts: EmptyStateFacts): StartScreenChecks {
    return new StartScreenChecks(facts);
  }

  /** The start screen of guide §8 as `show.emptyState` leaves it. */
  problems(container: Size, lang: string): string[] {
    const facts = this.facts;

    const problems: string[] = [];
    if (!facts.shown)
      problems.push('empty-state: the root lacks data-empty-state="shown" after show.emptyState');
    const card = facts.card;
    if (!card?.visible)
      return [...problems, "empty-state: the card is not visible after show.emptyState"];
    problems.push(
      ...new BoxComparison(card.box, container).mismatches({
        name: "empty-state",
        expected: {
          centerX: container.width / 2,
          centerY: container.height / 2,
          width: Math.min(400, container.width - 2 * SHELL.edge),
        },
      }),
    );
    if (!card.labelledBy)
      problems.push("empty-state: the card is not labelled by its title (aria-labelledby)");
    problems.push(...this.#kometProblems());
    if (facts.heading?.tag !== "h1") {
      problems.push(
        `empty-state: the title is ${facts.heading ? `a <${facts.heading.tag}>` : "missing"}, expected an <h1>`,
      );
    }
    problems.push(...this.#buttonProblems(lang));
    for (const part of facts.work) {
      if (part.visible) {
        problems.push(
          `empty-state: ${part.name} is visible behind the start screen; it hides the work chrome (guide §8)`,
        );
      }
    }
    if (!facts.canvasInert) {
      problems.push(
        "empty-state: the canvas slot is not inert behind the start screen; nothing else takes a click or the Tab (guide §8)",
      );
    }
    if (!facts.legalVisible)
      problems.push(
        "empty-state: the legal line is not visible; a public page always shows it (guide §8)",
      );
    return problems;
  }

  #kometProblems(): string[] {
    const { komet } = this.facts;
    if (!komet) return ["empty-state: no Komet <img> on the card (guide §2, §8)"];
    const problems: string[] = [];
    if (komet.alt !== "") {
      problems.push(
        `empty-state: the Komet has ${komet.alt === null ? "no alt" : `alt="${komet.alt}"`}; it is decorative, alt="" (guide §8)`,
      );
    }
    if (Math.abs(komet.width - 64) > 1 || Math.abs(komet.height - 64) > 1) {
      problems.push(
        `empty-state: the Komet is ${StartScreenChecks.round(komet.width)} × ${StartScreenChecks.round(komet.height)}px, expected 64 × 64 (guide §8)`,
      );
    }
    return problems;
  }

  #buttonProblems(lang: string): string[] {
    const facts = this.facts;
    const [primary, ghost, ...rest] = facts.buttons;
    if (!primary) return ['empty-state: no "New diagram" button on the card (guide §8)'];
    const problems: string[] = [];
    if (primary.variant !== "primary") {
      problems.push(
        `empty-state: the first button "${primary.name}" is ${primary.variant ?? "no"} variant, expected the blue primary "New diagram" first (guide §8)`,
      );
    }
    if (ghost && ghost.variant !== "ghost") {
      problems.push(
        `empty-state: the second button "${ghost.name}" is ${ghost.variant ?? "no"} variant, expected the ghost "Show example" (guide §8)`,
      );
    }
    if (rest.length > 0)
      problems.push(
        `empty-state: ${facts.buttons.length} buttons on the card; exactly two actions (guide §8)`,
      );
    for (const button of [primary, ghost]) {
      if (button && Math.abs(button.height - SHELL.entry) > 1) {
        problems.push(
          `empty-state: "${button.name}" is ${StartScreenChecks.round(button.height)}px high, expected ${SHELL.entry}px (guide §8)`,
        );
      }
    }
    if (new PageLanguage(lang).speaksEnglish()) {
      if (primary.name !== defaultMessages.newDiagram) {
        problems.push(
          `empty-state: the primary button reads "${primary.name}", expected "${defaultMessages.newDiagram}" (guide §2)`,
        );
      }
      if (ghost && ghost.name !== defaultMessages.showExample) {
        problems.push(
          `empty-state: the ghost button reads "${ghost.name}", expected "${defaultMessages.showExample}" (guide §2)`,
        );
      }
    }
    return problems;
  }

  /**
   * Guide §8 (design system 1.15.0): with an Open… in the File group the start screen's hint ends in a
   * text link to it, "Open a file…", with Open…'s shortcut chip and `aria-keyshortcuts`: the menu is
   * hidden there and a drop needs a pointer, so it is the keyboard's way to a file. It is underlined
   * at rest like a link in body text (§3.5): against the hint's quiet text its colour alone reaches
   * 1.16:1, dark 1.15:1.
   */
  openProblems(open: MenuEntryFacts | undefined, lang: string): string[] {
    const facts = this.facts;

    if (!open) return [];
    const link = facts.openLink;
    if (!link) {
      return [
        "empty-state: the File group has Open…, but the hint does not end in a text link to it; on the start screen it is the keyboard's way to a file (guide §8)",
      ];
    }
    const problems: string[] = [];
    if (new PageLanguage(lang).speaksEnglish() && link.name !== defaultMessages.openFileLink) {
      problems.push(
        `empty-state: the hint ends in "${link.name}", expected the link "${defaultMessages.openFileLink}" (guide §8)`,
      );
    }
    if (open.keyShortcuts && link.keyShortcuts !== open.keyShortcuts) {
      problems.push(
        `empty-state: "${link.name}" has ${link.keyShortcuts ? `aria-keyshortcuts="${link.keyShortcuts}"` : "no aria-keyshortcuts"}, expected "${open.keyShortcuts}" like the File group's Open…`,
      );
    }
    problems.push(
      ...new ShortcutChipChecks(`empty-state: "${link.name}"`, link.chip ?? "").problems(
        link.keyShortcuts,
      ),
    );
    if (open.shortcut && link.chip !== open.shortcut) {
      problems.push(
        `empty-state: "${link.name}" shows ${link.chip ? `the chip "${link.chip}"` : "no shortcut chip"}, expected "${open.shortcut}" like the File group's Open… (guide §8)`,
      );
    }
    if (!link.underlined) {
      problems.push(
        `empty-state: "${link.name}" is not underlined at rest; beside the hint's quiet text its colour alone does not mark it as a link (guide §3.5, §8, WCAG 1.4.1)`,
      );
    }
    return problems;
  }

  /** After "New diagram": the card gone, the work chrome back, the focus on the canvas (guide §8). */
  afterStartProblems(focus: { owner: string; description: string }): string[] {
    const facts = this.facts;

    const problems: string[] = [];
    const after = 'after "New diagram"';
    if (facts.shown)
      problems.push(`empty-state: ${after} the root still carries data-empty-state="shown"`);
    if (facts.card?.visible) problems.push(`empty-state: ${after} the card still shows`);
    for (const name of ["menu", "palette", "zoom"]) {
      const part = facts.work.find((candidate) => candidate.name === name);
      if (part && !part.visible) problems.push(`empty-state: ${after} the ${name} is still hidden`);
    }
    if (facts.canvasInert) problems.push(`empty-state: ${after} the canvas slot is still inert`);
    if (focus.owner !== "canvas") {
      problems.push(
        `empty-state: ${after} the focus is on ${focus.description}, expected the canvas <svg> (API.md, Empty state)`,
      );
    }
    return problems;
  }

  /*
   * The judgements of the web app's start screen (guide §8), as pure functions of what the probes in
   * web-facts.ts saw.
   */
  private static round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /** Tab on the start screen: only the card's buttons and the legal links (guide §8). */
  static emptyStateTabProblems(
    owners: ReadonlyArray<{ owner: string; description: string }>,
  ): string[] {
    const problems: string[] = [];
    for (const stop of owners) {
      if (["empty-state", "legal", "toasts", "body", "outside"].includes(stop.owner)) continue;
      problems.push(
        `empty-state: Tab reaches ${stop.description} (${stop.owner}) behind the start screen; only the card and the legal links take the focus (guide §8)`,
      );
    }
    if (!owners.some((stop) => stop.owner === "empty-state")) {
      problems.push("empty-state: Tab never reaches the card's buttons");
    }
    if (!owners.some((stop) => stop.owner === "legal"))
      problems.push("empty-state: Tab never reaches the legal links");
    return [...new Set(problems)];
  }

  /**
   * A chrome key behind the start screen (API.md, Empty state): it zooms no diagram, and it reaches
   * the browser unprevented, which zooms the page (WCAG 1.4.4: there is no diagram to zoom instead).
   */
  static emptyStateKeyProblems(
    key: string,
    before: number | null,
    after: number | null,
    keys: readonly RecordedKey[],
  ): string[] {
    const problems: string[] = [];
    if (after !== before) {
      problems.push(
        `empty-state: ${key} behind the start screen changed the zoom from ${before ?? "?"}% to ${after ?? "?"}%; the chrome keys zoom no diagram there`,
      );
    }
    if (keys.some((recorded) => recorded.defaultPrevented)) {
      problems.push(
        `empty-state: ${key} behind the start screen arrived prevented; with no diagram to zoom the browser keeps its page zoom (WCAG 1.4.4)`,
      );
    }
    return problems;
  }
}
