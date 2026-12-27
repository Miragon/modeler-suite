import { MAX_JUMP_VIEWS } from "../media-checks.js";
import type { PlatformKeys } from "./launch.js";
import type { VsCodeSmokeMotionResult } from "./result.js";
import { Poll } from "./wait.js";
import type { WebviewMotion } from "./webview.js";
import { SCALE_TOLERANCE } from "./view-snapshot.js";

/** The values of `workbench.reduceMotion` the driver writes; VS Code's default is `auto`. */
export type ReduceMotionSetting = "on" | "off";

/** What `.monaco-workbench` shows of VS Code's reduced motion. */
export type WorkbenchMotion = "reduced" | "enabled";

/**
 * Checks the webview under the workbench's reduced motion: one run on one session, which collects
 * its result and failures.
 */
export class MotionCheck {
  readonly #session: MotionSession;
  readonly #options: MotionCheckOptions;
  readonly #failures: string[] = [];
  readonly #result: VsCodeSmokeMotionResult = {};

  private constructor(session: MotionSession, options: MotionCheckOptions) {
    this.#session = session;
    this.#options = options;
  }

  /**
   * VS Code's own reading of `workbench.reduceMotion`, from the classes of `.monaco-workbench`:
   * `reduce-motion` or `enable-motion` in VS Code 1.96, `monaco-reduce-motion` or
   * `monaco-enable-motion` in later releases; undefined with neither.
   */
  static workbenchMotionOf(classes: readonly string[]): WorkbenchMotion | undefined {
    const present = new Set(classes);
    if (present.has("monaco-reduce-motion") || present.has("reduce-motion")) return "reduced";
    if (present.has("monaco-enable-motion") || present.has("enable-motion")) return "enabled";
    return undefined;
  }

  static workbenchMotionFor(setting: ReduceMotionSetting): WorkbenchMotion {
    return setting === "on" ? "reduced" : "enabled";
  }

  /**
   * Writes a setting and waits for the workbench to show it. VS Code notices the write through its
   * file watcher, which now and then misses one (the themes step sees that too), so a write that
   * shows nothing after `retryAfterMs` is written again, until `timeoutMs`.
   */
  static async writeWorkbenchSetting(
    options: SettingWriteOptions,
  ): Promise<{ applied: boolean; writes: number }> {
    const deadline = performance.now() + options.timeoutMs;
    let writes = 0;
    for (;;) {
      await options.write();
      writes += 1;
      const waitMs = Math.max(0, Math.min(options.retryAfterMs, deadline - performance.now()));
      const shown = await new Poll(waitMs, options.intervalMs).until(
        options.applied,
        (applied) => applied,
      );
      if (shown.met) return { applied: true, writes };
      if (performance.now() >= deadline) return { applied: false, writes };
    }
  }

  static #showsMotion(motion: WebviewMotion, reduced: boolean): boolean {
    return motion.body === reduced && motion.html === reduced;
  }

  /** Why the webview does not show `reduced`: VS Code's body class, the shell's mirror, or both. */
  static missedMotion(motion: WebviewMotion, reduced: boolean, when: string): string[] {
    const failures: string[] = [];
    const has = (present: boolean) => (present ? "still has" : "has no");
    if (motion.body !== reduced) {
      failures.push(
        `${when}, the webview's <body> ${has(motion.body)} ${REDUCE_MOTION_BODY_CLASS}, which VS Code's webview sets for workbench.reduceMotion`,
      );
    }
    if (motion.html !== reduced) {
      failures.push(
        `${when}, the webview's <html> ${has(motion.html)} cd-shell-reduce-motion, the shell's mirror of ${REDUCE_MOTION_BODY_CLASS}`,
      );
    }
    return failures;
  }

  /**
   * Zooms the canvas away from where it is (Cmd/Ctrl+=, or Cmd/Ctrl+- where it cannot zoom in
   * further) and waits until the zoom holds still, so that a fit after it has somewhere to go;
   * whether the zoom changed.
   */
  static async zoomAway(
    session: Pick<MotionSession, "keys" | "press" | "scale">,
    options: Pick<MotionCheckOptions, "effectTimeoutMs" | "intervalMs">,
  ): Promise<boolean> {
    const { modifier } = session.keys;
    const start = await session.scale();
    for (const chord of [`${modifier}+Equal`, `${modifier}+Minus`]) {
      await session.press(chord);
      const moved = await new Poll(options.effectTimeoutMs, options.intervalMs).until(
        () => session.scale(),
        (scale) => Math.abs(scale - start) > SCALE_TOLERANCE,
      );
      if (moved.met) {
        await new Poll(options.effectTimeoutMs, options.intervalMs).untilSettled(() =>
          session.scale(),
        );
        return true;
      }
    }
    return false;
  }

  /**
   * The motion step (0.8): VS Code's `workbench.reduceMotion` reaches the modeler. With the setting
   * "on", the workbench shows it, VS Code's webview puts `vscode-reduce-motion` on `<body>` and the
   * shell mirrors it as `cd-shell-reduce-motion` on `<html>`, and an explicit fit (Shift+1) jumps
   * instead of gliding (guide §5.9, §7). With the setting "off" again, both classes go. The views of
   * a fit without reduced motion are counted for comparison, not checked: a slow machine may draw
   * few frames of a glide.
   */
  static async run(
    session: MotionSession,
    options: MotionCheckOptions,
  ): Promise<{ result: VsCodeSmokeMotionResult; failures: string[] }> {
    return new MotionCheck(session, options).#run();
  }

  async #run(): Promise<{ result: VsCodeSmokeMotionResult; failures: string[] }> {
    const failures = this.#failures;
    if (!(await this.#session.focusCanvas())) {
      failures.push("the canvas <svg> did not take the focus");
      return { result: this.#result, failures };
    }

    if (await this.#follow("on")) {
      const fit = await this.#recordFit();
      if ("failure" in fit) failures.push(`under reduced motion, ${fit.failure}`);
      else {
        this.#result.reducedFitViews = fit.views.length;
        if (fit.views.length > MAX_JUMP_VIEWS) {
          failures.push(
            `Shift+Digit1 passed through ${fit.views.length - 1} views under reduced motion; an explicit fit jumps there (guide §5.9, §7)`,
          );
        }
      }
    }

    if (await this.#follow("off")) {
      const fit = await this.#recordFit();
      if (!("failure" in fit)) this.#result.enabledFitViews = fit.views.length;
    }
    return { result: this.#result, failures };
  }

  /** Writes `setting`; whether the workbench applied it and the webview shows it. */
  async #follow(setting: ReduceMotionSetting): Promise<boolean> {
    const session = this.#session;
    if (!(await session.setReduceMotion(setting))) {
      this.#failures.push(
        `VS Code did not apply workbench.reduceMotion "${setting}": .monaco-workbench never showed ${MotionCheck.workbenchMotionFor(setting)} motion`,
      );
      return false;
    }
    const reduced = setting === "on";
    const shown = await new Poll(this.#options.effectTimeoutMs, this.#options.intervalMs).until(
      () => session.webviewMotion(),
      (motion) => MotionCheck.#showsMotion(motion, reduced),
    );
    this.#failures.push(
      ...MotionCheck.missedMotion(shown.value, reduced, `with workbench.reduceMotion "${setting}"`),
    );
    return shown.met;
  }

  /**
   * Zooms away, then presses Shift+1 while the views are recorded; the views of the fit, or why
   * there was nothing to see.
   */
  async #recordFit(): Promise<{ views: string[] } | { failure: string }> {
    const session = this.#session;
    const { modifier } = session.keys;
    if (!(await MotionCheck.zoomAway(session, this.#options))) {
      return {
        failure: `${modifier}+Equal and ${modifier}+Minus left the zoom as it was, so Shift+Digit1 had nothing to fit`,
      };
    }
    if (!(await session.watchViews())) return { failure: "the canvas has no viewport to watch" };
    await session.press("Shift+Digit1");
    // A glide lasts the animation; its last frames have arrived by the end of a second one.
    await Poll.delay(this.#options.graceMs + 2 * this.#options.fitAnimationMs);
    const views = await session.takeViews();
    if (views.length < 2) {
      return {
        failure: "Shift+Digit1 left the view as it was, so whether the fit jumps was not seen",
      };
    }
    return { views };
  }
}

export interface SettingWriteOptions {
  /** Writes the setting into the profile's `settings.json`. */
  write(): Promise<void>;
  /** Whether the workbench shows the setting. */
  applied(): Promise<boolean>;
  /** The whole wait, every write included. */
  timeoutMs: number;
  /** How long VS Code gets to notice one write before the next. */
  retryAfterMs: number;
  intervalMs: number;
}

/** What the motion step reads and does in a running VS Code. */
export interface MotionSession {
  keys: PlatformKeys;
  /** A Playwright chord, its key last as a `KeyboardEvent.code` (`Shift+Digit1`). */
  press(chord: string): Promise<void>;
  /** Clears the webview's text selection and focuses the canvas `<svg>`; whether it holds the focus then. */
  focusCanvas(): Promise<boolean>;
  /** Writes `workbench.reduceMotion` and waits for the workbench to show it; whether it did. */
  setReduceMotion(setting: ReduceMotionSetting): Promise<boolean>;
  webviewMotion(): Promise<WebviewMotion>;
  /** The canvas's zoom, the scale of the viewport's matrix. */
  scale(): Promise<number>;
  /** Starts recording the views the canvas shows, frame by frame; false without a canvas. */
  watchViews(): Promise<boolean>;
  /** Stops the recording: the views it saw, the one it started on first. */
  takeViews(): Promise<string[]>;
}

export interface MotionCheckOptions {
  /** How long the webview may take to follow the setting, and a key to show its effect. */
  effectTimeoutMs: number;
  /** How long a fit animates (`FIT_ANIMATION_MS`). */
  fitAnimationMs: number;
  /** How long a key may take to reach the webview. */
  graceMs: number;
  intervalMs: number;
}

/** The body class of VS Code's webview for `workbench.reduceMotion`. */
export const REDUCE_MOTION_BODY_CLASS = "vscode-reduce-motion";
