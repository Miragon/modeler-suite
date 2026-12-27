import { defaultMessages, type ShellHost } from "../core/index.js";
import type { EmptyHintFacts, EmptyViewFacts } from "./empty-file-facts.js";
import type { ReadOnlyStateFacts } from "./facts.js";
import type { ShapeFacts } from "./diagram-facts.js";
import type { RelativeBox } from "./page-tools.js";
import { GEOMETRY_TOLERANCE_PX, type Rectangle } from "./geometry.js";
import type { EmptyHintExpectation, FirstElementPlacement } from "./empty-file-options.js";
import type { EmptyDocument, ShellSkip } from "./harness.js";
import { PageLanguage } from "./web-checks.js";

/** The reserved keys of `ShellConformanceHarness.documents`, in the order the case opens them. */
export const EMPTY_DOCUMENTS: readonly EmptyDocument[] = ["empty", "blank"];

/**
 * Guide §5.5: Enter places an element in the middle of the free rectangle and 24px diagonally
 * further while that spot is taken. Half that step still reads as the middle; a snap to the
 * notation's grid stays inside it.
 */
const FIRST_ELEMENT_TOLERANCE_PX = 12;

/** A view matrix ("a b c d e f") moved by more than this is a moved view. */
const VIEW_TOLERANCE_PX = 1;
const SCALE_TOLERANCE = 0.001;

/** The arguments of `emptyHintProblems`. */
interface EmptyHintJudgement {
  readonly hint: EmptyHintFacts;
  readonly free: Rectangle;
  readonly host: ShellHost;
  readonly lang: string;
  readonly expected?: EmptyHintExpectation;
}

/**
 * The empty documents a host has to open.
 */
export class EmptyDocuments {
  readonly #host: ShellHost;

  constructor(host: ShellHost) {
    this.#host = host;
  }

  /**
   * Every host has an empty diagram to start from; an IDE host also opens files of zero bytes,
   * which nothing but the user's own file system writes.
   */
  required(): EmptyDocument[] {
    const host = this.#host;
    return host === "ide" ? ["empty", "blank"] : ["empty"];
  }

  /** One skip per reserved key `documents` lacks on `host`. */
  skips(documents: readonly string[]): ShellSkip[] {
    const what: Record<EmptyDocument, string> = {
      empty:
        "the empty diagram (100 %, the empty-file hint in the middle of the free rectangle, gone with the first element) was not verified",
      blank: "a file of zero bytes, an empty file and not an invalid one, was not verified",
    };
    return this.required()
      .filter((key) => !documents.includes(key))
      .map((key) => ({ hook: "documents", reason: `documents has no "${key}": ${what[key]}` }));
  }
}

/**
 * The free rectangle of the canvas, where the hint and a first element belong.
 */
class FreeArea {
  readonly #free: Rectangle;

  constructor(free: Rectangle) {
    this.#free = free;
  }

  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  static centreOf(box: { left: number; top: number; width: number; height: number }): {
    x: number;
    y: number;
  } {
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  centre(): { x: number; y: number } {
    const free = this.#free;
    return { x: (free.left + free.right) / 2, y: (free.top + free.bottom) / 2 };
  }

  offCentre(point: { x: number; y: number }, tolerance: number): boolean {
    const centre = this.centre();
    return (
      Math.abs(point.x - centre.x) > tolerance + 1e-6 ||
      Math.abs(point.y - centre.y) > tolerance + 1e-6
    );
  }

  static at(point: { x: number; y: number }): string {
    return `(${FreeArea.#round(point.x)}, ${FreeArea.#round(point.y)})px`;
  }

  outside(point: { x: number; y: number }): boolean {
    const free = this.#free;
    return (
      point.x < free.left || point.x > free.right || point.y < free.top || point.y > free.bottom
    );
  }
}

/**
 * The view of an empty document as it opened.
 */
export class EmptyView {
  readonly #opened: EmptyViewFacts;

  constructor(opened: EmptyViewFacts) {
    this.#opened = opened;
  }

  /** Two views alike within a pixel of translation and a thousandth of scale. */
  static sameView(view: string | null, other: string | null): boolean {
    if (view === other) return true;
    const parse = (matrix: string | null) => matrix?.split(" ").map(Number) ?? [];
    const [a = NaN, b = NaN, c = NaN, d = NaN, e = NaN, f = NaN] = parse(view);
    const [a2 = NaN, b2 = NaN, c2 = NaN, d2 = NaN, e2 = NaN, f2 = NaN] = parse(other);
    return (
      [a - a2, b - b2, c - c2, d - d2].every((delta) => Math.abs(delta) <= SCALE_TOLERANCE) &&
      [e - e2, f - f2].every((delta) => Math.abs(delta) <= VIEW_TOLERANCE_PX)
    );
  }

  /**
   * Guide §5.9 and §13.5: an empty diagram opens at 100 %, without a fit. Where the content bounds
   * hold a plot that always counts (Wardley), Fit is enabled and the diagram opens fitted to it, so a
   * click on Fit (`refitted`) leaves the view as it was.
   */
  problems(refitted: EmptyViewFacts | undefined): string[] {
    const opened = this.#opened;
    if (opened.zoom === null) return ['zoom: no readout [data-zoom="actual"] showing a percentage'];
    if (opened.fitDisabled) {
      return opened.zoom === 100
        ? []
        : [
            `zoom: the empty diagram opens at ${opened.zoom}%, expected 100 %: with nothing to fit (Fit is aria-disabled) it opens at 100 %, without a fit (guide §5.9, §13.5)`,
          ];
    }
    if (!refitted) return [];
    if (refitted.zoom === opened.zoom && EmptyView.sameView(refitted.view, opened.view)) return [];
    return [
      `zoom: Fit is enabled, so the content bounds hold a plot that always counts, but the empty diagram did not open fitted to it: a click on Fit moved the view from ${opened.zoom}% to ${refitted.zoom ?? "?"}% (guide §5.9, §13.5)`,
    ];
  }
}

/**
 * The empty-file hint, judged against the free rectangle and the host's language.
 */
export class EmptyHint {
  readonly #judgement: EmptyHintJudgement;

  constructor(judgement: EmptyHintJudgement) {
    this.#judgement = judgement;
  }

  /**
   * Guide §13.5 and, for the web app, §8 (design system 1.23.0): the empty-file hint stands in the
   * middle of the free rectangle, says "Pick a tool from the palette to start.", and in the web app
   * shows no "Insert example" (the File group has "Show example"); no start screen competes with it.
   * A tool in another language (`lang`, `<html lang>`) says both in its own words (guide §2), so
   * there the hint needs a line and outside the web app at most one button.
   */
  problems(): string[] {
    const { hint, free, host, lang, expected = "shown" } = this.#judgement;
    const english = new PageLanguage(lang).speaksEnglish();
    const problems: string[] = [];
    const rule = host === "web" ? "guide §8, §13.5" : "guide §13.5";
    if (hint.startScreen) {
      problems.push(
        host === "web"
          ? "start screen: the card still shows on the empty diagram; once it is gone the middle shows the empty-file hint (guide §8)"
          : `start screen: a start screen card in the ${host} host; it shows the empty-file hint instead (guide §13.5)`,
      );
    }
    if (expected === "none") {
      if (hint.visible) {
        problems.push(
          `hint: the empty-file hint (.cd-shell-hint) shows, although the modeler's empty canvas explains itself (emptyHint: "none")`,
        );
      }
      return problems;
    }
    if (!hint.visible) {
      problems.push(
        `hint: no visible empty-file hint (.cd-shell-hint) on the empty diagram; it says "${defaultMessages.emptyHint}" in the middle of the free rectangle (${rule})`,
      );
      return problems;
    }
    if (english && hint.text !== defaultMessages.emptyHint) {
      problems.push(
        `hint: reads "${hint.text}", expected "${defaultMessages.emptyHint}" (guide §2, §13.5)`,
      );
    } else if (!english && !hint.text) {
      problems.push(
        `hint: its line (.cd-shell-hint-text) says nothing; it says "${defaultMessages.emptyHint}" in the tool's language (guide §2, §13.5)`,
      );
    }
    if (!hint.content) {
      problems.push(`hint: .cd-shell-hint is visible but shows nothing (${rule})`);
    } else {
      const centre = FreeArea.centreOf(hint.content);
      if (new FreeArea(free).offCentre(centre, GEOMETRY_TOLERANCE_PX)) {
        problems.push(
          `hint: its content is centred at ${FreeArea.at(centre)}, expected the middle of the free rectangle at ${FreeArea.at(new FreeArea(free).centre())} (guide §5.9, §13.5)`,
        );
      }
    }
    const named = (actions: readonly string[]) => actions.map((action) => `"${action}"`).join(", ");
    if (host === "web") {
      if (hint.actions.length > 0) {
        problems.push(
          `hint: shows ${named(hint.actions)} in the web app; there it has no "${defaultMessages.insertExample}", the File group's "${defaultMessages.showExample}" opens the example (guide §8)`,
        );
      }
    } else if (english) {
      const foreign = hint.actions.filter((action) => action !== defaultMessages.insertExample);
      if (foreign.length > 0) {
        problems.push(
          `hint: shows ${named(foreign)}; besides its line it holds only "${defaultMessages.insertExample}" (guide §13.5)`,
        );
      }
    } else if (hint.actions.length > 1) {
      problems.push(
        `hint: shows ${named(hint.actions)}; besides its line it holds at most one button, "${defaultMessages.insertExample}" in the tool's language (guide §2, §13.5)`,
      );
    }
    return problems;
  }
}

/**
 * The state of an empty document, which is no invalid one.
 */
export class EmptyNotInvalid {
  readonly #state: ReadOnlyStateFacts;

  constructor(state: ReadOnlyStateFacts) {
    this.#state = state;
  }

  /** Guide §13.5: an empty file is a new diagram, never an invalid one (read-only with the status box). */
  problems(): string[] {
    const state = this.#state;
    const problems: string[] = [];
    if (state.readOnly) {
      problems.push(
        "invalid file: the empty diagram is read-only (data-readonly); an empty file is a new diagram, not an invalid one (guide §13.5)",
      );
    }
    if (state.status?.visible) {
      problems.push(
        `invalid file: the status box shows "${state.status.text}" on the empty diagram; an empty file is a new diagram, not an invalid one (guide §5.12, §13.5)`,
      );
    }
    return problems;
  }
}

/**
 * The first element placed on an empty document.
 */
export class FirstElement {
  readonly #facts: FirstElementFacts;

  constructor(facts: FirstElementFacts) {
    this.#facts = facts;
  }

  /**
   * Guide §13.5: the hint goes with the first element; §5.5: Enter places it in the middle of the
   * free rectangle, where the hint stood; §5.9: an element created on the canvas never fits.
   */
  problems(): string[] {
    const facts = this.#facts;
    const known = new Set(facts.before.map((shape) => shape.id));
    const added = facts.after.filter((shape) => !known.has(shape.id));
    const pressed = `Enter on palette entry "${facts.entry}"`;
    if (added.length === 0) {
      return [
        `first element: ${pressed} added no element, so the hint's leaving with the first element was not verified (guide §5.5)`,
      ];
    }
    if (added.length > 1) {
      return [
        `first element: ${pressed} added ${added.length} elements (${added.map((shape) => shape.id).join(", ")}), expected exactly one (guide §5.5)`,
      ];
    }
    const [shape] = added as [ShapeFacts];
    const problems: string[] = [];
    if (facts.hint.visible) {
      problems.push(
        `hint: still visible after ${pressed} placed "${shape.id}"; the hint goes with the first element (guide §13.5)`,
      );
    }
    if (
      facts.viewAfter.zoom !== facts.viewBefore.zoom ||
      !EmptyView.sameView(facts.viewAfter.view, facts.viewBefore.view)
    ) {
      problems.push(
        `view: placing the first element moved the view (${facts.viewBefore.zoom ?? "?"}% before, ${facts.viewAfter.zoom ?? "?"}% after); an element created on the canvas never fits (guide §5.9)`,
      );
    }
    const centre = FreeArea.centreOf(facts.bounds ?? shape.box);
    if (facts.placement === "slot") {
      if (new FreeArea(facts.free).outside(centre)) {
        problems.push(
          `first element: "${shape.id}" is centred at ${FreeArea.at(centre)}, outside the free rectangle; its slot must show without moving the view (guide §5.5, §5.9)`,
        );
      }
      return problems;
    }
    if (new FreeArea(facts.free).offCentre(centre, FIRST_ELEMENT_TOLERANCE_PX)) {
      problems.push(
        `first element: "${shape.id}" is centred at ${FreeArea.at(centre)}, expected the middle of the free rectangle at ${FreeArea.at(new FreeArea(facts.free).centre())}, where the hint stood: Enter places it there while that spot is free (guide §5.5, §5.9)`,
      );
    }
    return problems;
  }
}

/**
 * The last element deleted from a document, which brings the hint back.
 */
export class LastElement {
  readonly #facts: LastElementFacts;

  constructor(facts: LastElementFacts) {
    this.#facts = facts;
  }

  /** Guide §8 (design system 1.23.0) and §13.5: deleting the last element empties the diagram again, and the hint returns. */
  problems(host: ShellHost, lang: string, expected: EmptyHintExpectation = "shown"): string[] {
    const facts = this.#facts;
    if (facts.removedBy === "Escape") {
      return [
        `last element: Escape, pressed to close a label editor on the new "${facts.id}", removed it, so Delete on the last element and the hint's return after it were not verified`,
      ];
    }
    if (facts.removedBy === null) {
      return [
        `last element: Delete on the selected "${facts.id}" kept it, so the hint's return on an emptied diagram was not verified`,
      ];
    }
    return new EmptyHint({
      hint: facts.hint,
      free: facts.free,
      host,
      lang,
      expected,
    })
      .problems()
      .map((problem) => `after Delete removed the last element: ${problem}`);
  }
}

export interface FirstElementFacts {
  /** The palette entry Enter was pressed on. */
  entry: string;
  before: readonly ShapeFacts[];
  after: readonly ShapeFacts[];
  /** The new element's own bounds (`elementBoundsProbe`); without them its visual box stands in. */
  bounds?: RelativeBox | null | undefined;
  hint: EmptyHintFacts;
  viewBefore: EmptyViewFacts;
  viewAfter: EmptyViewFacts;
  free: Rectangle;
  /**
   * Where the notation puts it: `"centre"` (default) in the middle of the free rectangle, `"slot"`
   * in a slot of its own layout, which then only has to lie in the free rectangle.
   */
  placement?: FirstElementPlacement | undefined;
}

export interface LastElementFacts {
  /** The element the case placed and then deleted. */
  id: string;
  /**
   * What took it off the canvas: Delete on the selected element, already the Escape that closed
   * a label editor on it, or nothing.
   */
  removedBy: "Delete" | "Escape" | null;
  hint: EmptyHintFacts;
  free: Rectangle;
}
