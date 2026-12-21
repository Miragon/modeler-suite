import type { PlatformKeys } from "./launch.js";
import { MotionCheck, type ReduceMotionSetting } from "./motion.js";
import type { VsCodeSmokeReloadResult } from "./result.js";
import { Poll } from "./wait.js";
import type { CanvasFacts, ViewFacts, WebviewMotion } from "./webview.js";
import { CanvasSnapshot } from "./canvas-facts.js";
import { SCALE_TOLERANCE, ViewSnapshot } from "./view-snapshot.js";

/** When the reduced motion at start is checked. */
const AFTER_REDUCED_RELOAD = 'after the reload with workbench.reduceMotion "on"';

/** What the reload step reads and does in a running VS Code. */
export interface ReloadSession {
  keys: PlatformKeys;
  /** A Playwright chord, its key last as a `KeyboardEvent.code` (`Shift+Digit1`) or a letter (`Control+y`). */
  press(chord: string): Promise<void>;
  /** Clears the webview's text selection and focuses the canvas `<svg>`; whether it holds the focus then. */
  focusCanvas(): Promise<boolean>;
  /** The canvas's zoom, the scale of the viewport's matrix. */
  scale(): Promise<number>;
  view(): Promise<ViewFacts>;
  canvas(): Promise<CanvasFacts>;
  /** The active editor has unsaved changes. */
  dirty(): Promise<boolean>;
  /** Writes `workbench.reduceMotion` and waits for the workbench to show it; whether it did. */
  setReduceMotion(setting: ReduceMotionSetting): Promise<boolean>;
  webviewMotion(): Promise<WebviewMotion>;
  /** Whether the shell's legend is open; null without one. */
  legendOpen(): Promise<boolean | null>;
  /** Toggles the legend through its menu entry; its state then, null without a legend or entry. */
  toggleLegend(): Promise<boolean | null>;
  /** Marks the webview's document, so that a new one shows. */
  markWebview(): Promise<void>;
  webviewMarked(): Promise<boolean>;
  /**
   * Runs Developer: Reload Window and waits until the modeler's editor shows its canvas again; why
   * the window did not reload or the editor did not come back, or undefined.
   */
  reloadWindow(): Promise<string | undefined>;
  /** Waits until the webview shows the theme the workbench shows; why it does not, or undefined. */
  webviewShowsWorkbenchTheme(): Promise<string | undefined>;
}

export interface ReloadCheckOptions {
  /** The canvas as the edit left it, which the redo brings back before the reload. */
  edited: CanvasFacts;
  /** The canvas as the fixture shows it. */
  original: CanvasFacts;
  /** How many document edits the edit made: the redo presses its key that often. */
  steps: number;
  /** How long the canvas may take to show what a document change or the reload did to it. */
  canvasTimeoutMs: number;
  /** How long a key may take to show its effect, and the webview to follow a setting. */
  effectTimeoutMs: number;
  /** How long the restored view has to hold, since a late fit may follow the first import. */
  graceMs: number;
  /** How long the webview gets to store its view and legend (`persistView` writes 250 ms after the view rests). */
  stateWriteMs: number;
  /** How long a fit animates (`FIT_ANIMATION_MS`). */
  fitAnimationMs: number;
  intervalMs: number;
}

/** The view, canvas and document state the webview stored before the reload. */
interface BeforeReload {
  view: ViewFacts;
  canvas: CanvasFacts;
  dirty: boolean;
}

/**
 * Checks the webview after a window reload: one run on one session, which collects its result and
 * failures.
 */
export class ReloadCheck {
  readonly #session: ReloadSession;
  readonly #options: ReloadCheckOptions;
  readonly #failures: string[] = [];
  readonly #result: VsCodeSmokeReloadResult = {};

  private constructor(session: ReloadSession, options: ReloadCheckOptions) {
    this.#session = session;
    this.#options = options;
  }

  /**
   * The reload step (0.8): Developer: Reload Window brings the modeler's editor back as it was.
   * Before the reload the step turns `workbench.reduceMotion` on, redoes the edit and saves it, so
   * that the document differs from the one VS Code opened at start, fits, zooms away from the fit and
   * toggles the legend where there is one, then gives the webview `stateWriteMs` to store the view
   * and the legend (`vscode.setState`). After the reload the webview has to be a new document that
   * starts under reduced motion, the document has to be as saved (the canvas shows the edit, and VS
   * Code does not call it changed once `graceMs` has passed), the view has to be the stored one and
   * not the first fit, held for `graceMs`, the legend has to be as it was (unless it has no menu entry
   * to toggle it with), and the webview has to show the workbench's theme.
   * The edit is saved rather than left unsaved because a smoke run is an extension development host,
   * for which VS Code keeps no backups: an unsaved change cannot survive the reload there.
   */
  static async run(
    session: ReloadSession,
    options: ReloadCheckOptions,
  ): Promise<{ result: VsCodeSmokeReloadResult; failures: string[] }> {
    return new ReloadCheck(session, options).#run();
  }

  async #run(): Promise<{ result: VsCodeSmokeReloadResult; failures: string[] }> {
    const session = this.#session;
    const outcome = () => ({ result: this.#result, failures: this.#failures });
    if (!(await session.focusCanvas())) {
      this.#failures.push("the canvas <svg> did not take the focus");
      return outcome();
    }

    const reducedMotion = await session.setReduceMotion("on");
    if (!reducedMotion) {
      this.#failures.push(
        'VS Code did not apply workbench.reduceMotion "on" before the reload, so the reduced motion at start was not checked',
      );
    }
    await this.#redoAndSave();
    const fitScale = await this.#fitAndZoomAway();
    const legendExpected = await this.#toggleLegend();
    const before = await this.#storeState(legendExpected);
    if (!(await this.#reload())) return outcome();

    if (reducedMotion) await this.#checkMotionAtStart();
    await this.#checkCanvas(before.canvas);
    const after = await this.#checkView(before, fitScale);
    const legendAfter = await this.#checkLegend(legendExpected);
    const missedTheme = await session.webviewShowsWorkbenchTheme();
    if (missedTheme) this.#failures.push(`after the reload, ${missedTheme}`);
    this.#result.after = {
      zoom: Math.round(after.view.scale * 100),
      dirty: after.dirty,
      ...(legendAfter === null ? {} : { legendOpen: legendAfter }),
    };
    return outcome();
  }

  #poll(timeoutMs = this.#options.effectTimeoutMs): Poll {
    return new Poll(timeoutMs, this.#options.intervalMs);
  }

  /** Redoes the edit and saves it, so that the document differs from the one VS Code opened. */
  async #redoAndSave(): Promise<void> {
    const session = this.#session;
    const options = this.#options;
    const { redo, save } = session.keys;
    const redoLabel = options.steps > 1 ? `${redo} ${options.steps} times` : redo;
    for (let step = 0; step < options.steps; step++) await session.press(redo);
    const redone = await this.#poll(options.canvasTimeoutMs).until(
      () => session.canvas(),
      CanvasSnapshot.showsEdit(options.original, options.edited),
    );
    if (!redone.met) {
      this.#failures.push(
        `${redoLabel} did not bring the edit back (the canvas shows ${CanvasSnapshot.of(redone.value).describe()}), so the reload had no saved edit to show`,
      );
      return;
    }
    const changed = await this.#poll().until(
      () => session.dirty(),
      (dirty) => dirty,
    );
    if (!changed.met) {
      this.#failures.push(ReloadCheck.#noEditToShow(redoLabel));
      return;
    }
    await session.press(save);
    const clean = await this.#poll(options.canvasTimeoutMs).until(
      () => session.dirty(),
      (dirty) => !dirty,
    );
    if (!clean.met) this.#failures.push(`${save} left the redone edit unsaved before the reload`);
  }

  /** Fits, then zooms away from the fit; the scale of the fit. */
  async #fitAndZoomAway(): Promise<number> {
    const session = this.#session;
    const { modifier } = session.keys;
    await session.press("Shift+Digit1");
    // Read once a fit that glides (reduced motion missed) has ended, not on its way.
    await Poll.delay(this.#options.fitAnimationMs);
    const fitScale = (await this.#poll().untilSettled(() => session.scale())).value;
    if (!(await MotionCheck.zoomAway(session, this.#options))) {
      this.#failures.push(
        `${modifier}+Equal and ${modifier}+Minus left the zoom at the fit, so a fit after the reload would not show`,
      );
    }
    return fitScale;
  }

  /** Toggles the legend where there is one; whether it has to be open after the reload. */
  async #toggleLegend(): Promise<boolean | undefined> {
    const session = this.#session;
    const legendBefore = await session.legendOpen();
    if (legendBefore === null) return undefined;
    const toggled = await session.toggleLegend();
    // A legend without its menu entry (`menuEntry: false`) is the modeler's choice, not a failure.
    if (toggled === null) {
      this.#result.legendWithoutMenuEntry = true;
      return undefined;
    }
    if (toggled === legendBefore) {
      this.#failures.push(
        `the legend's menu entry left the legend ${ReloadCheck.#legendState(legendBefore)}, so its stored state was not checked`,
      );
      return undefined;
    }
    return toggled;
  }

  /** Gives the webview the time to store its state; what it stored. */
  async #storeState(legendExpected: boolean | undefined): Promise<BeforeReload> {
    const session = this.#session;
    await Poll.delay(this.#options.stateWriteMs);
    const view = await session.view();
    const canvas = await session.canvas();
    const dirty = await session.dirty();
    this.#result.before = {
      zoom: Math.round(view.scale * 100),
      dirty,
      ...(legendExpected === undefined ? {} : { legendOpen: legendExpected }),
    };
    return { view, canvas, dirty };
  }

  /** Reloads the window; whether the webview came back as a new document. */
  async #reload(): Promise<boolean> {
    const session = this.#session;
    await session.markWebview();
    // The legend's menu entry took the focus; the reload key goes through the canvas, as a user's.
    await session.focusCanvas();
    const notReloaded = await session.reloadWindow();
    if (notReloaded) {
      this.#failures.push(notReloaded);
      return false;
    }
    if (await session.webviewMarked()) {
      this.#failures.push(
        "Developer: Reload Window left the webview's document as it was, so it restored nothing",
      );
      return false;
    }
    return true;
  }

  async #checkMotionAtStart(): Promise<void> {
    const motion = await this.#poll().until(
      () => this.#session.webviewMotion(),
      (shown) => shown.body && shown.html,
    );
    this.#result.reducedMotionAtStart = motion.met;
    this.#failures.push(...MotionCheck.missedMotion(motion.value, true, AFTER_REDUCED_RELOAD));
  }

  async #checkCanvas(canvasBefore: CanvasFacts): Promise<void> {
    const restoredCanvas = await this.#poll(this.#options.canvasTimeoutMs).until(
      () => this.#session.canvas(),
      (facts) => CanvasSnapshot.of(facts).similar(canvasBefore),
    );
    if (restoredCanvas.met) return;
    const shown = CanvasSnapshot.of(restoredCanvas.value).similar(this.#options.original)
      ? "the fixture as VS Code opened it at start"
      : CanvasSnapshot.of(restoredCanvas.value).describe();
    this.#failures.push(
      `after the reload the canvas shows ${shown}, not the document as saved before it (${CanvasSnapshot.of(canvasBefore).describe()})`,
    );
  }

  /** Waits for the stored view and holds it for `graceMs`; the view and document state then. */
  async #checkView(
    before: BeforeReload,
    fitScale: number,
  ): Promise<{ view: ViewFacts; dirty: boolean }> {
    const session = this.#session;
    const restoredView = await this.#poll().until(
      () => session.view(),
      (view) => ViewSnapshot.of(before.view).same(view),
    );
    await Poll.delay(this.#options.graceMs);
    const after = restoredView.met ? await session.view() : restoredView.value;
    // Read after the grace, or a webview that echoes its first import back as an edit would pass.
    const dirtyAfter = await session.dirty();
    if (dirtyAfter && !before.dirty) {
      this.#failures.push(
        "VS Code calls the document changed after the reload, though it was saved before it",
      );
    }
    if (!ViewSnapshot.of(before.view).same(after)) {
      const fitted =
        Math.abs(after.scale - fitScale) <= SCALE_TOLERANCE
          ? ", the fit: the stored view has to win over the first fit"
          : "";
      this.#failures.push(
        `the reload did not restore the view: ${ReloadCheck.#describeView(before.view)} before, ${ReloadCheck.#describeView(after)} after${fitted}`,
      );
    }
    return { view: after, dirty: dirtyAfter };
  }

  /** Whether the legend is open after the reload, or null when it was not checked or is gone. */
  async #checkLegend(legendExpected: boolean | undefined): Promise<boolean | null> {
    if (legendExpected === undefined) return null;
    const legendAfter = await this.#session.legendOpen();
    if (legendAfter === null) this.#failures.push("the legend is gone after the reload");
    else if (legendAfter !== legendExpected) {
      this.#failures.push(
        `the legend is ${ReloadCheck.#legendState(legendAfter)} after the reload, it was ${ReloadCheck.#legendState(legendExpected)} before`,
      );
    }
    return legendAfter;
  }

  static #describeView(view: ViewFacts): string {
    return `zoom ${Math.round(view.scale * 100)}% at ${Math.round(view.translateX)}, ${Math.round(view.translateY)}`;
  }

  static #legendState(open: boolean): string {
    return open ? "open" : "closed";
  }

  static #noEditToShow(redoLabel: string): string {
    return `${redoLabel} did not change the document, so the reload had no edit to show`;
  }
}
