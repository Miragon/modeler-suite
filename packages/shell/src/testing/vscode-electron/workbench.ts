import { readFile, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Locator } from "playwright-core";
import { REDUCED_MOTION_CLASS, ShellAppearance, type Appearance } from "../../core/index.js";
import { VsCodeThemeKind, WEBVIEW_THEME_BODY_CLASSES } from "../vscode-theme-kind.js";
import { ExtensionLog } from "./logs.js";
import { REDUCE_MOTION_BODY_CLASS } from "./motion.js";
import type { SessionRun, VsCodeSmokeContext } from "./smoke-session.js";
import { ThemeAppearance, type VsCodeColorTheme } from "./themes.js";
import { POLL_INTERVAL_MS, Poll } from "./wait.js";
import { WebviewErrors, type WebviewErrorWatch } from "./webview-errors.js";
import {
  type CanvasFacts,
  type WebviewMotion,
  WebviewProbes,
  type WebviewThemeFacts,
} from "./webview.js";

/**
 * The VS Code of one smoke session once it launched: its window and the modeler's webview, which
 * the steps read and drive.
 */
export class Workbench {
  readonly context: VsCodeSmokeContext;
  readonly #run: SessionRun;

  constructor(context: VsCodeSmokeContext, run: SessionRun) {
    this.context = context;
    this.#run = run;
  }

  /** The workbench may show other webviews; the outer frame's URL names the owning extension. */
  static frameSelector(extensionId: string | undefined): string {
    return extensionId
      ? `iframe.webview[src*="extensionId=${extensionId}&" i], iframe.webview[src$="extensionId=${extensionId}" i]`
      : "iframe.webview";
  }

  /** `text`, followed by the errors the extension's webview reported, when there were any. */
  static withWebviewErrors(text: string, errors: WebviewErrorWatch): string {
    const reported = WebviewErrors.describeWebviewErrors(errors);
    return reported ? `${text}; ${reported}` : text;
  }

  static appearanceOf(facts: WebviewThemeFacts): Appearance | undefined {
    if (facts.theme !== "light" && facts.theme !== "dark") return undefined;
    return facts.kontrast === "hoch"
      ? { theme: facts.theme, kontrast: "hoch" }
      : { theme: facts.theme };
  }

  /** The webview document's `<html>`, where the probes run. */
  get html(): Locator {
    return this.context.webview.locator("html");
  }

  canvasFacts(): Promise<CanvasFacts> {
    return this.html.evaluate(WebviewProbes.canvasFactsProbe);
  }

  /** Whether VS Code calls the active editor's document changed. */
  dirty(): Promise<boolean> {
    return this.context.page.evaluate(WebviewProbes.activeEditorDirtyProbe);
  }

  async settle(): Promise<void> {
    await this.html.evaluate(WebviewProbes.settleProbe);
    await this.context.page.evaluate(WebviewProbes.settleProbe);
  }

  webviewMotion(): Promise<WebviewMotion> {
    return this.html.evaluate(WebviewProbes.webviewMotionProbe, {
      body: REDUCE_MOTION_BODY_CLASS,
      html: REDUCED_MOTION_CLASS,
    });
  }

  async canvasScale(): Promise<number> {
    return (await this.html.evaluate(WebviewProbes.viewFactsProbe)).scale;
  }

  /**
   * Focuses the canvas `<svg>`, and first the webview's frame when the workbench's focus is elsewhere
   * (after another editor was in front of it, or a reload), so that the keys after it reach the
   * canvas and not VS Code's own bindings, such as its window zoom. Whether the frame and the canvas
   * hold the focus: the `<svg>` takes it inside its own frame even while the workbench's focus is in
   * another editor.
   */
  async focusWebviewCanvas(): Promise<boolean> {
    const { page } = this.context;
    const focus = await page.evaluate(WebviewProbes.workbenchFocusProbe);
    if (
      !focus.webview &&
      !(await page.evaluate(
        WebviewProbes.focusFrameProbe,
        Workbench.frameSelector(this.#run.extensionId),
      ))
    ) {
      return false;
    }
    return this.html.evaluate(WebviewProbes.focusCanvasProbe);
  }

  /** Whether the workbench shows the modeler's webview frame. */
  async webviewFrameShown(): Promise<boolean> {
    const frameSelector = Workbench.frameSelector(this.#run.extensionId);
    return (
      (await this.context.page.evaluate(WebviewProbes.webviewFrameShownProbe, frameSelector)) ===
      true
    );
  }

  /** The modeler's editor is in front: no text editor is active and the workbench shows its frame. */
  async modelerEditorInFront(): Promise<boolean> {
    if (await this.context.page.evaluate(WebviewProbes.activeTextEditorProbe)) return false;
    return this.webviewFrameShown();
  }

  /**
   * Waits until the webview shows `theme`: VS Code's classes on `<body>` and the appearance the theme
   * bridge has to show for the run's themes on `<html>`, without the shell's transition stop. The
   * last facts read, and why they do not show it.
   */
  async awaitWebviewTheme(
    theme: VsCodeColorTheme,
  ): Promise<{ facts: WebviewThemeFacts; failure?: string | undefined }> {
    const expected = VsCodeThemeKind.of(theme.kind).webviewAppearance(this.#run.themes);
    const bodyClasses = [...VsCodeThemeKind.of(theme.kind).webviewBodyClasses()].sort().join(" ");
    const shown = await new Poll(this.#run.timeoutMs, POLL_INTERVAL_MS).until(
      () => this.html.evaluate(WebviewProbes.webviewThemeProbe, WEBVIEW_THEME_BODY_CLASSES),
      (value) =>
        value.bodyClasses.join(" ") === bodyClasses &&
        !value.switching &&
        ShellAppearance.of(expected).equals(Workbench.appearanceOf(value)),
    );
    const facts = shown.value;
    if (facts.bodyClasses.join(" ") !== bodyClasses) {
      return {
        facts,
        failure: `${theme.name}: the webview's body has "${facts.bodyClasses.join(" ")}", VS Code's classes are "${bodyClasses}"`,
      };
    }
    if (!ShellAppearance.of(expected).equals(Workbench.appearanceOf(facts))) {
      return {
        facts,
        failure:
          `${theme.name}: the webview shows ${new ThemeAppearance(Workbench.appearanceOf(facts)).describe()}, ` +
          `the theme bridge has to show ${new ThemeAppearance(expected).describe()}`,
      };
    }
    return { facts };
  }

  /**
   * Developer: Reload Window through its key (Cmd/Ctrl+R, bound in an extension development host),
   * then waits for a new workbench document, the shell's menu and a shape on the canvas; why one of
   * them did not come, with the errors the webview reported meanwhile, or undefined.
   */
  async reloadWindow(): Promise<string | undefined> {
    const { page } = this.context;
    const chord = `${this.context.keys.modifier}+KeyR`;
    const poll = new Poll(this.#run.timeoutMs, POLL_INTERVAL_MS);
    const seconds = `${this.#run.timeoutMs / 1000} s`;
    await page.evaluate(WebviewProbes.markDocumentProbe);
    const errors = WebviewErrors.watchWebviewErrors(page, this.#run.webviewOwner);
    try {
      await page.keyboard.press(chord);
      const reloaded = await poll.until(
        // The old document's context goes away during the reload: no answer yet.
        () => page.evaluate(WebviewProbes.documentMarkedProbe).catch(() => true),
        (marked) => !marked,
      );
      if (!reloaded.met)
        return `${chord} (Developer: Reload Window) left the window as it was for ${seconds}`;
      const menu = this.context.webview.locator('[data-chrome="menu"]');
      const shown = await poll.until(
        () => menu.isVisible().catch(() => false),
        (visible) => visible,
      );
      if (!shown.met) {
        return Workbench.withWebviewErrors(
          `after Developer: Reload Window the custom editor did not show the shell's menu within ${seconds}`,
          errors,
        );
      }
      const drawn = await poll.until(
        () => this.canvasFacts().catch(() => undefined),
        (facts) => (facts?.shapes ?? 0) > 0,
      );
      if (!drawn.met) {
        return Workbench.withWebviewErrors(
          `after Developer: Reload Window the canvas showed no element within ${seconds}`,
          errors,
        );
      }
      return undefined;
    } finally {
      errors.stop();
    }
  }

  /**
   * The activation failures of the modeler's extension in VS Code's extension host logs, read while
   * the temporary profile still exists.
   */
  async activationFailures(): Promise<string[]> {
    const id = this.#run.extensionId;
    if (!id) return [];
    const logsDir = join(this.#run.paths.userDataDir, "logs");
    const files = await readdir(logsDir, { recursive: true }).catch((): string[] => []);
    const logs = await Promise.all(
      files
        .filter((file) => basename(file) === "exthost.log")
        .map((file) => readFile(join(logsDir, file), "utf8").catch(() => "")),
    );
    return logs.flatMap((log) => new ExtensionLog(log).activationFailures(id));
  }
}
