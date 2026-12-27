import type { ElectronApplication } from "playwright-core";
import type { HiddenSession } from "./hidden.js";
import type { HistorySession } from "./history.js";
import type { KeysSession } from "./keys-check.js";
import { MotionCheck, type MotionSession, type ReduceMotionSetting } from "./motion.js";
import type { ReloadSession } from "./reload.js";
import type { VsCodeSmokeStep } from "./result.js";
import type { ElectronMain, SessionRun, SettingsWriter, WorkbenchState } from "./smoke-session.js";
import { THEME_RETRY_AFTER_MS, ThemeSwitch } from "./theme-switch.js";
import type { VsCodeColorTheme } from "./themes.js";
import { POLL_INTERVAL_MS } from "./wait.js";
import { WebviewProbes } from "./webview.js";
import type { Workbench } from "./workbench.js";

/**
 * The reads and presses each step's check makes in the running VS Code, on one workbench, with the
 * settings writer and the workbench state the steps share.
 */
export class WorkbenchSessions {
  readonly #workbench: Workbench;
  readonly #run: SessionRun;
  readonly #settings: SettingsWriter;
  readonly #state: WorkbenchState;

  constructor(
    workbench: Workbench,
    run: SessionRun,
    settings: SettingsWriter,
    state: WorkbenchState,
  ) {
    this.#workbench = workbench;
    this.#run = run;
    this.#settings = settings;
    this.#state = state;
  }

  /** The motion step's reads and presses (see `MotionCheck.run`). */
  motion(): MotionSession {
    const workbench = this.#workbench;
    const { context, html } = workbench;
    return {
      keys: context.keys,
      press: (chord) => context.page.keyboard.press(chord),
      focusCanvas: () => workbench.focusWebviewCanvas(),
      setReduceMotion: (setting) => this.#applyReduceMotion(setting, "motion"),
      webviewMotion: () => workbench.webviewMotion(),
      scale: () => workbench.canvasScale(),
      watchViews: () => html.evaluate(WebviewProbes.watchViewFramesProbe),
      takeViews: () => html.evaluate(WebviewProbes.takeViewFramesProbe),
    };
  }

  /** The hidden step's reads and presses (see `HiddenCheck.run`). */
  hidden(): HiddenSession {
    const workbench = this.#workbench;
    const { context, html } = workbench;
    return {
      keys: context.keys,
      press: (chord) => context.page.keyboard.press(chord),
      focusCanvas: () => workbench.focusWebviewCanvas(),
      scale: () => workbench.canvasScale(),
      view: () => html.evaluate(WebviewProbes.viewFactsProbe),
      canvas: () => workbench.canvasFacts(),
      startWatching: async () => {
        await html.evaluate(WebviewProbes.markDocumentProbe);
        await html.evaluate(WebviewProbes.installKeyRecorderProbe);
        return html.evaluate(WebviewProbes.installSizeRecorderProbe);
      },
      stillMarked: () => html.evaluate(WebviewProbes.documentMarkedProbe),
      takeKeys: () => html.evaluate(WebviewProbes.takeKeyRecordsProbe),
      takeSizes: () => html.evaluate(WebviewProbes.takeSizeRecordsProbe),
      webviewShown: () => workbench.webviewFrameShown(),
      textEditorActive: () => context.page.evaluate(WebviewProbes.activeTextEditorProbe),
      dirty: () => workbench.dirty(),
      workbenchThemeType: async () =>
        ThemeSwitch.workbenchThemeOf(
          await context.page.evaluate(WebviewProbes.workbenchClassesProbe),
        ).type,
      switchTheme: (theme) => this.#switchTheme(theme, "hidden"),
      webviewShowsTheme: async (theme) => (await workbench.awaitWebviewTheme(theme)).failure,
    };
  }

  /** The reload step's reads and presses (see `ReloadCheck.run`). */
  reload(): ReloadSession {
    const workbench = this.#workbench;
    const { context, html } = workbench;
    return {
      keys: context.keys,
      press: (chord) => context.page.keyboard.press(chord),
      focusCanvas: () => workbench.focusWebviewCanvas(),
      scale: () => workbench.canvasScale(),
      view: () => html.evaluate(WebviewProbes.viewFactsProbe),
      canvas: () => workbench.canvasFacts(),
      dirty: () => workbench.dirty(),
      setReduceMotion: (setting) => this.#applyReduceMotion(setting, "reload"),
      webviewMotion: () => workbench.webviewMotion(),
      legendOpen: () => html.evaluate(WebviewProbes.legendOpenProbe),
      toggleLegend: () => html.evaluate(WebviewProbes.toggleLegendProbe),
      markWebview: () => html.evaluate(WebviewProbes.markDocumentProbe),
      webviewMarked: () => html.evaluate(WebviewProbes.documentMarkedProbe),
      reloadWindow: () => workbench.reloadWindow(),
      webviewShowsWorkbenchTheme: async () => {
        const theme = this.#state.shownTheme;
        if (!theme) return undefined;
        return (await workbench.awaitWebviewTheme(theme)).failure;
      },
    };
  }

  /** The history step's reads and presses (see `HistoryCheck.run`). */
  history(): HistorySession {
    const workbench = this.#workbench;
    const { context, html } = workbench;
    return {
      keys: context.keys,
      press: (chord) => context.page.keyboard.press(chord),
      focusCanvas: () => html.evaluate(WebviewProbes.focusCanvasProbe),
      canvas: () => workbench.canvasFacts(),
      view: () => html.evaluate(WebviewProbes.viewFactsProbe),
      dirty: () => workbench.dirty(),
    };
  }

  /** The keys step's reads and presses (see `KeysCheck.run`). */
  keys(app: ElectronApplication): KeysSession {
    const { context, html } = this.#workbench;
    return {
      keys: context.keys,
      press: (chord) => context.page.keyboard.press(chord),
      focusCanvas: async () => {
        await html.evaluate(WebviewProbes.installKeyRecorderProbe);
        return html.evaluate(WebviewProbes.focusCanvasProbe);
      },
      readout: () => html.evaluate(WebviewProbes.zoomReadoutProbe),
      takeKeyRecords: () => html.evaluate(WebviewProbes.takeKeyRecordsProbe),
      selectedElements: () => html.evaluate(WebviewProbes.selectedElementsProbe),
      textSelection: () => html.evaluate(WebviewProbes.textSelectionProbe),
      workbenchFocus: () => context.page.evaluate(WebviewProbes.workbenchFocusProbe),
      windowZoom: async () => ({
        // VS Code zooms its window with webFrame.setZoomLevel, which the sandboxed workbench page
        // cannot read back; the main process can, and the page's pixel ratio follows the zoom.
        levels: await app.evaluate(({ BrowserWindow }: ElectronMain) =>
          BrowserWindow.getAllWindows()
            .sort((first, second) => first.id - second.id)
            .map((window) => window.webContents.getZoomLevel()),
        ),
        devicePixelRatio: await context.page.evaluate(WebviewProbes.devicePixelRatioProbe),
      }),
      clipboard: () =>
        app.evaluate(({ clipboard }: ElectronMain) => ({
          formats: clipboard.availableFormats(),
          text: clipboard.readText(),
        })),
    };
  }

  /** Writes `workbench.reduceMotion` and waits for `.monaco-workbench` to show it; whether it did. */
  async #applyReduceMotion(
    setting: ReduceMotionSetting,
    logPrefix: VsCodeSmokeStep,
  ): Promise<boolean> {
    const run = this.#run;
    const { page } = this.#workbench.context;
    const wanted = MotionCheck.workbenchMotionFor(setting);
    const { applied, writes } = await MotionCheck.writeWorkbenchSetting({
      write: () => this.#settings.writeReduceMotion(setting),
      applied: async () =>
        MotionCheck.workbenchMotionOf(await page.evaluate(WebviewProbes.workbenchClassesProbe)) ===
        wanted,
      timeoutMs: run.timeoutMs,
      retryAfterMs: Math.min(THEME_RETRY_AFTER_MS, run.timeoutMs / 4),
      intervalMs: POLL_INTERVAL_MS,
    });
    if (writes > 1) {
      run.log(
        `${logPrefix}: VS Code ${applied ? "applied" : "never applied"} workbench.reduceMotion "${setting}", written ${writes} times`,
      );
    }
    return applied;
  }

  /**
   * Switches the workbench to `theme` as the themes step does; why it did not, or undefined. The
   * workbench state remembers the theme it shows for the steps after.
   */
  async #switchTheme(
    theme: VsCodeColorTheme,
    logPrefix: VsCodeSmokeStep,
  ): Promise<string | undefined> {
    const run = this.#run;
    const state = this.#state;
    const { page } = this.#workbench.context;
    const switched = await ThemeSwitch.switchWorkbenchTheme({
      theme,
      writeSettings: this.#settings.writeSettings,
      readWorkbench: () => page.evaluate(WebviewProbes.workbenchClassesProbe),
      timeoutMs: run.timeoutMs,
      intervalMs: POLL_INTERVAL_MS,
      names: state.shownThemes,
      log: (line) => run.log(`${logPrefix}: ${line}`),
    });
    if (!switched.switched) {
      state.shownTheme = undefined;
      return ThemeSwitch.missedThemeSwitch(theme, switched, state.shownThemes);
    }
    state.shownThemes.set(ThemeSwitch.workbenchThemeKey(switched.shown), theme.name);
    state.shownTheme = theme;
    return undefined;
  }
}
