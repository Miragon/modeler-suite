import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { VsCodeThemeKind } from "../vscode-theme-kind.js";
import {
  type ChromePresence,
  screenshotFileName,
  SmokeReport,
  type VsCodeSmokeThemeResult,
} from "./result.js";
import type { ThemeCheckOptions } from "./smoke-session.js";
import { Stopwatch } from "./stopwatch.js";
import { ThemeSwitch, type WorkbenchThemeSwitch } from "./theme-switch.js";
import type { VsCodeColorTheme } from "./themes.js";
import { POLL_INTERVAL_MS } from "./wait.js";
import { WebviewProbes, type WebviewThemeFacts } from "./webview.js";
import { Workbench } from "./workbench.js";

/** What the themes step saw of one color theme. */
interface ThemeCheckOutcome {
  result: VsCodeSmokeThemeResult;
  failures: string[];
  workbench: WorkbenchThemeSwitch;
}

/**
 * The themes step's check of one color theme after another: the workbench switches, the webview
 * follows with the theme bridge's appearance, the chrome stays and a screenshot shows it.
 */
export class ThemeCheck {
  readonly #workbench: Workbench;
  readonly #options: ThemeCheckOptions;

  constructor(workbench: Workbench, options: ThemeCheckOptions) {
    this.#workbench = workbench;
    this.#options = options;
  }

  async check(theme: VsCodeColorTheme): Promise<ThemeCheckOutcome> {
    const stopwatch = new Stopwatch();
    const options = this.#options;
    const failures: string[] = [];
    const expected = VsCodeThemeKind.of(theme.kind).webviewAppearance(options.themes);

    // VS Code watches its settings file: the theme changes the way a user's setting change does.
    const workbench = await ThemeSwitch.switchWorkbenchTheme({
      theme,
      writeSettings: options.writeSettings,
      readWorkbench: () =>
        this.#workbench.context.page.evaluate(WebviewProbes.workbenchClassesProbe),
      timeoutMs: options.timeoutMs,
      intervalMs: POLL_INTERVAL_MS,
      names: options.shownThemes,
      log: options.log,
    });
    let facts: WebviewThemeFacts | undefined;
    if (!workbench.switched) {
      failures.push(ThemeSwitch.missedThemeSwitch(theme, workbench, options.shownThemes));
    } else {
      options.shownThemes.set(ThemeSwitch.workbenchThemeKey(workbench.shown), theme.name);
      const shown = await this.#workbench.awaitWebviewTheme(theme);
      facts = shown.facts;
      if (shown.failure) failures.push(shown.failure);
    }
    await this.#workbench.settle();
    const chrome: ChromePresence = await this.#workbench.html.evaluate(
      WebviewProbes.chromeProbe,
      options.islands,
    );
    const missing = SmokeReport.missingChrome(options.islands, chrome);
    if (missing) failures.push(`${theme.name}: ${missing}`);
    const screenshot = workbench.switched ? await this.#screenshot(theme) : undefined;
    return {
      result: {
        theme,
        expected,
        observed: facts ? Workbench.appearanceOf(facts) : undefined,
        bodyClasses: facts?.bodyClasses ?? [],
        chrome,
        screenshot,
        ms: stopwatch.elapsed(),
        ok: failures.length === 0,
      },
      failures,
      workbench,
    };
  }

  /** The window under `theme`, when there is a `screenshotDir`; its path. */
  async #screenshot(theme: VsCodeColorTheme): Promise<string | undefined> {
    const { screenshotDir, name } = this.#options;
    if (!screenshotDir) return undefined;
    await mkdir(screenshotDir, { recursive: true });
    const screenshot = join(resolve(screenshotDir), screenshotFileName(name, theme));
    // CSS pixels: the same image size on a Retina Mac and on a CI runner
    await this.#workbench.context.page.screenshot({ path: screenshot, scale: "css" });
    return screenshot;
  }
}
