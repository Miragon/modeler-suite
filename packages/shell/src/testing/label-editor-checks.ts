import { type LabelEditorFacts } from "./diagram-facts.js";

/**
 * The label editor as a creation or a step left it.
 */
export class LabelEditorState {
  readonly #facts: LabelEditorFacts;

  constructor(facts: LabelEditorFacts) {
    this.#facts = facts;
  }

  /** The focused field holds the typed text. */
  holdsTyped(typed: string): boolean {
    const facts = this.#facts;
    return facts.editing && facts.text.includes(typed);
  }

  /** Right after `labelEditor.open`: the editor has the focus and the typed text. */
  openProblems(typed: string): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    if (typed === "") {
      problems.push(
        "label editor: labelEditor.open typed nothing, so the case would prove nothing",
      );
    } else if (!facts.editing) {
      problems.push(
        `label editor: after labelEditor.open the focus is on ${facts.focused}, expected the label editor (a text field) holding "${typed}"`,
      );
    } else if (!new LabelEditorState(facts).holdsTyped(typed)) {
      problems.push(
        `label editor: after labelEditor.open the focused field holds "${facts.text}", expected the typed "${typed}"`,
      );
    }
    return problems;
  }

  /**
   * Whether `view` (`LabelEditorFacts.view`, the viewport layer's matrix as six numbers) shows 100 %
   * as the shell's Cmd/Ctrl+0 reads it, the one view it leaves as it is: both scales exactly 1 in
   * the probe's three decimals, the rounding of diagram-js's `canvas.zoom()`. `false` for a view
   * that is no such matrix.
   */
  static isViewAtActualSize(view: string | null): boolean {
    const values = view?.trim().split(/\s+/).map(Number) ?? [];
    if (values.length !== 6 || !values.every(Number.isFinite)) return false;
    const [scaleX, , , scaleY] = values;
    return scaleX === 1 && scaleY === 1;
  }
}

/**
 * One step in the label editor: what was typed, and the editor and view after it.
 */
export class LabelEditorStep {
  readonly #facts: LabelEditorStepFacts;

  constructor(facts: LabelEditorStepFacts) {
    this.#facts = facts;
  }

  /**
   * A view change the host makes never commits the open label editor (contract L5), and it leaves the
   * editor open with the typed text: L5 only recommends that, the shell kit requires it.
   */
  problems(): string[] {
    const facts = this.#facts;
    const { step, typed, after } = facts;
    const problems: string[] = [];
    if (after.view === null || after.view === facts.viewBefore) {
      problems.push(
        `label editor: ${step} left the view as it was, so it proved nothing about a view change`,
      );
    }
    if (facts.documentChanged) {
      problems.push(
        `label editor: ${step} committed the open label editor (documentState changed); a view change the host makes never commits it (contract L5)`,
      );
    } else if (!after.editing) {
      problems.push(
        `label editor: after ${step} the focus is on ${after.focused}, not in the label editor; it stays open with the typed "${typed}" (L5 recommends it, the shell kit requires it)`,
      );
    } else if (!new LabelEditorState(after).holdsTyped(typed)) {
      problems.push(
        `label editor: after ${step} the focused field holds "${after.text}", expected the typed "${typed}" (L5 recommends it, the shell kit requires it)`,
      );
    }
    return problems;
  }
}

/**
 * Whether a step changed the document.
 */
export class DocumentChange {
  readonly #documentChanged: boolean;

  constructor(documentChanged: boolean) {
    this.#documentChanged = documentChanged;
  }

  /**
   * After every step kept the editor open: the user's own commit, a click on an empty spot of the
   * canvas, must show in `documentState`, or the steps proved nothing.
   */
  labelCommitProblems(): string[] {
    const documentChanged = this.#documentChanged;
    return documentChanged
      ? []
      : [
          "label editor: a click on an empty spot of the canvas after the view changes left documentState as it was, so the case proved nothing; labelEditor.open types text the element's label does not hold yet, and documentState shows the commit a click elsewhere makes",
        ];
  }

  /** Guide §13.5: nothing a user tries on the locked canvas reaches the document. */
  readOnlyProblems(): string[] {
    const documentChanged = this.#documentChanged;
    return documentChanged
      ? [
          "read-only: Enter on the palette, a drag, a double-click and Delete on the locked canvas changed documentState; a read-only canvas changes no document (guide §13.5)",
        ]
      : [];
  }
}

/** One view change the shell made over the open label editor, and what it left. */
export interface LabelEditorStepFacts {
  /** What the kit did ("a click on Fit", "Shift+1 on the canvas"). */
  step: string;
  /** What `labelEditor.open` typed. */
  typed: string;
  /** The view before the step (`LabelEditorFacts.view`). */
  viewBefore: string | null;
  after: LabelEditorFacts;
  /** Whether `documentState` after the step differs from the one when `labelEditor.open` resolved. */
  documentChanged: boolean;
}
