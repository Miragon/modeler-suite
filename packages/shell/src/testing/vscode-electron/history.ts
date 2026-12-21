import type { PlatformKeys } from "./launch.js";
import type { VsCodeSmokeHistoryResult, VsCodeSmokeHistoryView } from "./result.js";
import { Poll } from "./wait.js";
import type { CanvasFacts, ViewFacts } from "./webview.js";
import { CanvasSnapshot } from "./canvas-facts.js";
import { SCALE_TOLERANCE, ViewSnapshot } from "./view-snapshot.js";

const LISTED_IDS = 3;

/** What the history step reads and does in a running VS Code. */
export interface HistorySession {
  keys: PlatformKeys;
  /** A Playwright chord, its key last as a `KeyboardEvent.code` (`Control+Equal`) or a letter (`Control+z`). */
  press(chord: string): Promise<void>;
  /** Clears the webview's text selection and focuses the canvas `<svg>`; whether it holds the focus then. */
  focusCanvas(): Promise<boolean>;
  canvas(): Promise<CanvasFacts>;
  view(): Promise<ViewFacts>;
  /** The active editor has unsaved changes. */
  dirty(): Promise<boolean>;
}

export interface HistoryCheckOptions {
  /** The canvas as the edit left it, which the redo has to bring back. */
  edited: CanvasFacts;
  /** The canvas as the fixture shows it, which the undo has to bring back. */
  original: CanvasFacts;
  /** How many document edits the edit made: the redo and the undo press their key that often. */
  steps: number;
  /** How long the canvas may take to show what a document change did to it. */
  canvasTimeoutMs: number;
  /** How long a key may take to change the view, and the view to settle on what it kept. */
  effectTimeoutMs: number;
  /** How long the view must hold after it matched, since a refit may follow an import. */
  graceMs: number;
  intervalMs: number;
}

/**
 * Checks undo and redo in the webview: one run on one session, which collects its result and
 * failures.
 */
export class HistoryCheck {
  readonly #session: HistorySession;
  readonly #options: HistoryCheckOptions;
  readonly #failures: string[] = [];
  readonly #result: VsCodeSmokeHistoryResult = {};

  private constructor(session: HistorySession, options: HistoryCheckOptions) {
    this.#session = session;
    this.#options = options;
  }

  /**
   * The history step (0.8): the redo of the edit and the undo that takes it back again leave the
   * view and the selection alone. The host owns the document's history (guide §13.5), so a key
   * reaches VS Code, VS Code changes the text, and the webview imports it; what the user zoomed
   * and selected has to survive that import. To make that count, the step first zooms away from the
   * fit and selects every element, then presses the redo key, then the undo key.
   */
  static async run(
    session: HistorySession,
    options: HistoryCheckOptions,
  ): Promise<{ result: VsCodeSmokeHistoryResult; failures: string[] }> {
    return new HistoryCheck(session, options).#run();
  }

  async #run(): Promise<{ result: VsCodeSmokeHistoryResult; failures: string[] }> {
    if (!(await this.#session.focusCanvas())) {
      this.#failures.push("the canvas <svg> did not take the focus");
      return { result: this.#result, failures: this.#failures };
    }
    const kept = await this.#zoomAndSelect();
    const previous = await this.#redo(kept);
    await this.#undo(previous);
    await this.#leaveClean();
    return { result: this.#result, failures: this.#failures };
  }

  #poll(timeoutMs = this.#options.effectTimeoutMs): Poll {
    return new Poll(timeoutMs, this.#options.intervalMs);
  }

  #label(chord: string): string {
    return HistoryCheck.#labelOf(chord, this.#options.steps);
  }

  async #pressSteps(chord: string): Promise<void> {
    for (let step = 0; step < this.#options.steps; step++) await this.#session.press(chord);
  }

  /** Zooms away from the fit and selects every element; the view the history has to keep. */
  async #zoomAndSelect(): Promise<ViewFacts> {
    const session = this.#session;
    const { modifier } = session.keys;
    const fitScale = (await session.view()).scale;
    let zoomed = false;
    for (const chord of [`${modifier}+Equal`, `${modifier}+Minus`]) {
      await session.press(chord);
      const moved = await this.#poll().until(
        () => session.view(),
        (view) => Math.abs(view.scale - fitScale) > SCALE_TOLERANCE,
      );
      if (moved.met) {
        zoomed = true;
        break;
      }
    }
    if (!zoomed) {
      this.#failures.push(
        `${modifier}+Equal and ${modifier}+Minus left the zoom at ${Math.round(fitScale * 100)}%, so the view the history has to keep is the one a refit would restore`,
      );
    }

    const selectAll = `${modifier}+KeyA`;
    await session.press(selectAll);
    const selected = await this.#poll().until(
      () => session.view(),
      (view) => view.selected.length > 0,
    );
    if (!selected.met) {
      this.#failures.push(
        `${selectAll} selected no element of the canvas, so the history has no selection to keep`,
      );
    }
    await Poll.delay(this.#options.graceMs);

    const kept = await session.view();
    this.#result.before = HistoryCheck.#summarize(kept);
    return kept;
  }

  /** Redoes the edit; the view the undo has to keep. */
  async #redo(kept: ViewFacts): Promise<ViewFacts> {
    const session = this.#session;
    const options = this.#options;
    const { redo } = session.keys;
    await this.#pressSteps(redo);
    const redone = await this.#poll(options.canvasTimeoutMs).until(
      () => session.canvas(),
      CanvasSnapshot.showsEdit(options.original, options.edited),
    );
    if (!redone.met) {
      this.#failures.push(
        `${this.#label(redo)} did not bring the edit back: the canvas shows ${CanvasSnapshot.of(redone.value).describe()}, after the edit ${CanvasSnapshot.of(options.edited).describe()}`,
      );
      return kept;
    }
    // A canvas that shows the same shapes before and after the edit cannot tell a redo from none.
    const changedDocument = await this.#poll().until(
      () => session.dirty(),
      (dirty) => dirty,
    );
    if (!changedDocument.met) {
      this.#failures.push(
        `${this.#label(redo)} did not change the document: VS Code does not call it changed, so the canvas did not come from the redo`,
      );
    }
    const previous = await this.#checkViewKept(kept, this.#label(redo));
    this.#result.afterRedo = HistoryCheck.#summarize(previous);
    return previous;
  }

  /** Undoes the edit again; the view and selection have to be `previous`. */
  async #undo(previous: ViewFacts): Promise<void> {
    const options = this.#options;
    const { undo } = this.#session.keys;
    await this.#pressSteps(undo);
    const undone = await this.#poll(options.canvasTimeoutMs).until(
      () => this.#session.canvas(),
      (facts) => CanvasSnapshot.of(facts).same(options.original),
    );
    if (!undone.met) {
      this.#failures.push(
        `${this.#label(undo)} after the redo did not bring the canvas back: it shows ${CanvasSnapshot.of(undone.value).describe()}, before the edit ${CanvasSnapshot.of(options.original).describe()}`,
      );
      return;
    }
    const afterUndo = await this.#checkViewKept(previous, this.#label(undo));
    this.#result.afterUndo = HistoryCheck.#summarize(afterUndo);
  }

  /**
   * The undo takes the document back to the text on disk; if VS Code still calls it changed, save,
   * so that closing VS Code does not wait on a prompt.
   */
  async #leaveClean(): Promise<void> {
    const session = this.#session;
    const clean = await this.#poll().until(
      () => session.dirty(),
      (dirty) => !dirty,
    );
    if (clean.met) return;
    await session.press(session.keys.save);
    await this.#poll(this.#options.canvasTimeoutMs).until(
      () => session.dirty(),
      (dirty) => !dirty,
    );
  }

  /**
   * Waits for the view and the selection to be what `previous` was, then holds that for `graceMs`
   * and reports what differs. A modeler restores both right after an import, so the first read after
   * the canvas changed already shows them; the wait is for a host that restores late.
   */
  async #checkViewKept(previous: ViewFacts, label: string): Promise<ViewFacts> {
    const session = this.#session;
    const failures = this.#failures;
    const kept = (view: ViewFacts) => {
      const { lost, gained } = ViewSnapshot.of(previous).selectionChangeTo(view);
      return (
        ViewSnapshot.of(previous).same(view) &&
        lost.length === 0 &&
        gained.length === 0 &&
        !ViewSnapshot.of(previous).replacedEveryId(view)
      );
    };
    const settled = await this.#poll().until(() => session.view(), kept);
    await Poll.delay(this.#options.graceMs);
    const now = settled.met ? await session.view() : settled.value;
    if (!ViewSnapshot.of(previous).same(now)) {
      failures.push(
        `${label} moved the view: ${HistoryCheck.#describeViewport(previous)} before, ${HistoryCheck.#describeViewport(now)} after`,
      );
    }
    if (ViewSnapshot.of(previous).replacedEveryId(now)) {
      failures.push(
        `${label} gave every selected element a new id (${HistoryCheck.#listIds(previous.selected)} are not on the canvas any more), so the selection cannot be followed`,
      );
    }
    const { lost, gained } = ViewSnapshot.of(previous).selectionChangeTo(now);
    if (lost.length > 0) {
      failures.push(
        `${label} dropped the selection of ${HistoryCheck.#listIds(lost)}, which ${lost.length === 1 ? "is" : "are"} still on the canvas`,
      );
    }
    if (gained.length > 0) {
      failures.push(
        `${label} selected ${HistoryCheck.#listIds(gained)}, which ${gained.length === 1 ? "was" : "were"} not selected before`,
      );
    }
    return now;
  }

  static #summarize(view: ViewFacts): VsCodeSmokeHistoryView {
    return { zoom: Math.round(view.scale * 100), selected: view.selected.length };
  }

  static #describeViewport(view: ViewFacts): string {
    return `zoom ${HistoryCheck.#summarize(view).zoom}% at ${Math.round(view.translateX)}, ${Math.round(view.translateY)}`;
  }

  static #listIds(ids: readonly string[]): string {
    const listed = ids.slice(0, LISTED_IDS).join(", ");
    return ids.length > LISTED_IDS ? `${listed} and ${ids.length - LISTED_IDS} more` : listed;
  }

  static #labelOf(chord: string, steps: number): string {
    return steps > 1 ? `${chord} ${steps} times` : chord;
  }
}
