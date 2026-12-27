import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ElectronApplication } from "playwright-core";
import { FIT_ANIMATION_MS } from "../../core/index.js";
import { CanvasSnapshot } from "./canvas-facts.js";
import { EditorOpening } from "./editor-opening.js";
import { HiddenCheck } from "./hidden.js";
import { HistoryCheck } from "./history.js";
import { KeysCheck } from "./keys-check.js";
import {
  DEFAULT_WINDOW_SIZE,
  platformKeys,
  vsCodeEnvironment,
  vsCodeLaunchArgs,
  vsCodeUserSettings,
} from "./launch.js";
import { MotionCheck, type ReduceMotionSetting } from "./motion.js";
import { ReloadCheck } from "./reload.js";
import { SmokeReport } from "./result.js";
import type {
  SessionRun,
  SettingsWriter,
  VsCodeSmokeContext,
  WorkbenchState,
} from "./smoke-session.js";
import { StepFailure } from "./step-failure.js";
import { SavedText } from "./save.js";
import { ThemeCheck } from "./theme-check.js";
import { ThemeAppearance, VSCODE_COLOR_THEMES } from "./themes.js";
import { POLL_INTERVAL_MS, Poll } from "./wait.js";
import { WebviewErrors, type WebviewErrorWatch } from "./webview-errors.js";
import { type CanvasFacts, WebviewProbes } from "./webview.js";
import { Workbench } from "./workbench.js";
import { WorkbenchSessions } from "./workbench-sessions.js";

/** How long a saved text the parser rejects has to stay unchanged before the save step fails. */
const SAVE_SETTLE_MS = 1_000;
/** How long a key may take until the canvas shows what it did, at most `timeoutMs`. */
const KEY_EFFECT_TIMEOUT_MS = 5_000;
/** VS Code acts on a key the webview forwards through two `postMessage` hops. */
const KEY_GRACE_MS = 300;
/** A late refit or restore after an import moves the view within this time. */
const VIEW_SETTLE_MS = 500;
/** `persistView` writes the view 250 ms after it rests, and VS Code takes the state over by message. */
const STATE_WRITE_MS = 1_000;

/** The canvas the open step showed, and the edit, once the undo brought the canvas back. */
interface UndoneEdit {
  original: CanvasFacts;
  edited: CanvasFacts;
}

/**
 * One session of the smoke in a real VS Code: its steps from the launch to the last workbench
 * step, with what the workbench shows and the driver wrote into the profile.
 */
export class SmokeSession {
  readonly #run: SessionRun;
  readonly #settingsFile: string;
  readonly #state: WorkbenchState;
  readonly #settings: SettingsWriter;

  constructor(run: SessionRun) {
    this.#run = run;
    this.#settingsFile = join(run.paths.userDataDir, "User", "settings.json");
    const startTheme = run.colorThemes[0] ?? VSCODE_COLOR_THEMES[0]!;
    this.#state = { colorTheme: startTheme.name, shownTheme: startTheme, shownThemes: new Map() };
    this.#settings = {
      writeSettings: (colorTheme) => {
        this.#state.colorTheme = colorTheme;
        return this.#writeSettingsFile();
      },
      writeReduceMotion: (setting: ReduceMotionSetting) => {
        this.#state.reduceMotion = setting;
        return this.#writeSettingsFile();
      },
    };
  }

  /** The driver's steps, then the modeler's `custom` step once the fixture showed. */
  async run(): Promise<void> {
    const opened = await this.#steps();
    const run = this.#run;
    const custom = run.options.custom;
    if (!custom) return;
    if (opened) await run.step("custom", () => custom(opened));
    else run.log("custom: skipped, the open step did not show the fixture");
  }

  /** The driver's steps from the launch to the last workbench step; the context once the fixture showed. */
  async #steps(): Promise<VsCodeSmokeContext | undefined> {
    const run = this.#run;
    await this.#prepareProfile();
    const launched = await this.#launch();
    if (!launched) return undefined;
    const workbench = new Workbench(launched.context, run);
    const sessions = new WorkbenchSessions(workbench, run, this.#settings, this.#state);

    const before = await run.step("open", () => this.#open(workbench, launched.errors));
    if (!before) return undefined;
    const edited = await run.step("edit", () => this.#edit(workbench));
    const saved = edited === true && (await run.step("save", () => this.#save(workbench))) === true;
    // What the redo of the history and the reload step has to bring back, read before the undo takes it away.
    const undone = saved ? await this.#undo(workbench, before) : undefined;
    await run.step("themes", () => this.#themes(workbench));

    const app = run.launched.app;
    // After the themes, so the zoom and the selection it leaves are in no screenshot.
    if (run.keys && app) await run.step("keys", () => this.#keys(sessions, app));
    // After the keys, which leave nothing in the document that would end the redo history.
    if (run.history) await this.#history(sessions, undone, saved);
    if (run.workbench) await this.#workbenchSteps(workbench, sessions, undone, saved);
    return launched.context;
  }

  /** The user settings of the smoke's VS Code, with the workbench state's theme and motion. */
  #writeSettingsFile(): Promise<void> {
    const run = this.#run;
    const { options } = run;
    return writeFile(
      this.#settingsFile,
      JSON.stringify(
        vsCodeUserSettings({
          colorTheme: this.#state.colorTheme,
          fileName: options.fixture.fileName,
          viewType: run.viewType,
          extra: {
            ...(this.#state.reduceMotion
              ? { "workbench.reduceMotion": this.#state.reduceMotion }
              : {}),
            ...options.settings,
          },
        }),
        null,
        2,
      ),
    );
  }

  /** The profile's folders and settings, and the fixture and its `files` in the workspace. */
  async #prepareProfile(): Promise<void> {
    const { paths, options } = this.#run;
    await mkdir(join(paths.userDataDir, "User"), { recursive: true });
    await mkdir(paths.extensionsDir, { recursive: true });
    await mkdir(paths.workspaceDir, { recursive: true });
    await writeFile(paths.file, options.fixture.text);
    for (const [path, text] of Object.entries(options.fixture.files ?? {})) {
      const file = join(paths.workspaceDir, ...path.split("/"));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
    }
    await this.#writeSettingsFile();
  }

  /** The launch step; the context and the watch of the webview's errors from the first window on. */
  async #launch(): Promise<{ context: VsCodeSmokeContext; errors: WebviewErrorWatch } | undefined> {
    const run = this.#run;
    const { options, paths, timeoutMs } = run;
    let errors: WebviewErrorWatch | undefined;
    const context = await run.step("launch", async (): Promise<VsCodeSmokeContext> => {
      const app = await run.peers.launch({
        executablePath: run.executablePath,
        args: vsCodeLaunchArgs(run.extensionPath, paths),
        env: vsCodeEnvironment(process.env),
        timeout: timeoutMs,
      });
      run.launched.app = app;
      const page = await app.firstWindow({ timeout: timeoutMs });
      // from the first window on: the webview can throw before the open step starts
      errors = WebviewErrors.watchWebviewErrors(page, run.webviewOwner);
      // an `edit` of the modeler's own waits as long as the driver does
      page.setDefaultTimeout(timeoutMs);
      await page.waitForSelector(".monaco-workbench", { timeout: timeoutMs });
      const size = options.windowSize ?? DEFAULT_WINDOW_SIZE;
      await app.evaluate(({ BrowserWindow }, { width, height }) => {
        BrowserWindow.getAllWindows()[0]?.setContentSize(width, height);
      }, size);
      const webview = page
        .locator(Workbench.frameSelector(run.extensionId))
        .first()
        .contentFrame()
        .locator("iframe#active-frame")
        .contentFrame();
      return {
        page,
        webview,
        keys: platformKeys(process.platform),
        timeoutMs,
        workspaceDir: paths.workspaceDir,
      };
    });
    return context && errors ? { context, errors } : undefined;
  }

  /** The open step: the custom editor, ready, with the shell's chrome; the canvas it shows. */
  async #open(workbench: Workbench, errors: WebviewErrorWatch): Promise<CanvasFacts> {
    const run = this.#run;
    const opening = new EditorOpening(workbench, run, errors);
    try {
      const shown = await opening.showCustomEditor();
      if (shown !== "shown") throw new StepFailure(await opening.openFailure(shown));
      await opening.readyUnlessThrown(run.options.ready ?? SmokeSession.#defaultReady);
      await workbench.settle();
      run.result.chrome = await workbench.html.evaluate(WebviewProbes.chromeProbe, run.islands);
      const missing = SmokeReport.missingChrome(run.islands, run.result.chrome);
      if (missing) run.failures.add("open", Workbench.withWebviewErrors(missing, errors));
      const facts = await workbench.canvasFacts();
      run.log(`open: ${run.viewType} shows ${CanvasSnapshot.of(facts).describe()}`);
      return facts;
    } catch (error) {
      if (error instanceof StepFailure) throw error;
      throw new StepFailure(Workbench.withWebviewErrors(StepFailure.messageOf(error), errors));
    } finally {
      errors.stop();
    }
  }

  static async #defaultReady(context: VsCodeSmokeContext): Promise<void> {
    const shown = await new Poll(context.timeoutMs, POLL_INTERVAL_MS).until(
      () => context.webview.locator("html").evaluate(WebviewProbes.canvasFactsProbe),
      (facts) => facts.shapes > 0,
    );
    if (!shown.met) throw new Error("the canvas shows no element of the fixture");
  }

  #poll(): Poll {
    return new Poll(this.#run.timeoutMs, POLL_INTERVAL_MS);
  }

  async #edit(workbench: Workbench): Promise<boolean> {
    const { options } = this.#run;
    await (options.edit ?? SmokeSession.createFromPalette)(workbench.context);
    const changed = await this.#poll().until(
      () => workbench.dirty(),
      (value) => value,
    );
    if (!changed.met)
      throw new Error("the document did not change (its editor never turned dirty)");
    return true;
  }

  /**
   * The default `edit`: Enter on the first creating palette entry (the shell places the element in
   * the free area and selects it), then Escape for a label editor the creation opened.
   */
  static async createFromPalette(context: VsCodeSmokeContext): Promise<void> {
    const html = context.webview.locator("html");
    const before = await html.evaluate(WebviewProbes.canvasFactsProbe);
    const action = await html.evaluate(WebviewProbes.focusCreatingEntryProbe);
    if (!action) throw new Error("the palette has no enabled entry that creates an element");
    await context.page.keyboard.press("Enter");
    const created = await new Poll(context.timeoutMs, POLL_INTERVAL_MS).until(
      () => html.evaluate(WebviewProbes.canvasFactsProbe),
      (facts) => facts.shapes > before.shapes,
    );
    if (!created.met) throw new Error(`Enter on the palette entry "${action}" added no element`);
    await context.page.keyboard.press("Escape");
  }

  async #save(workbench: Workbench): Promise<boolean> {
    const { options, paths, timeoutMs, failures, result, log } = this.#run;
    const { context } = workbench;
    await context.page.keyboard.press(context.keys.save);
    const { clean, diskTimeoutMs, written } = await SavedText.readSaveOnceClean({
      dirty: () => workbench.dirty(),
      file: paths.file,
      previous: options.fixture.text,
      parse: options.parse,
      timeoutMs,
      intervalMs: POLL_INTERVAL_MS,
      settleMs: SAVE_SETTLE_MS,
    });
    if (written.status === "unchanged")
      throw new Error(`${context.keys.save} wrote nothing to disk`);
    if (!clean) failures.add("save", "the editor is still dirty after the save");
    if (written.status === "unsettled") {
      throw new Error(`the file was still changing ${diskTimeoutMs} ms after the save`);
    }
    if (written.status === "unparseable") {
      throw new Error(
        `the saved text does not parse: ${StepFailure.messageOf(written.error)} ` +
          `(${Buffer.byteLength(written.text)} bytes on disk, unchanged for ${written.unchangedMs} ms)`,
      );
    }
    log(
      `save: ${Buffer.byteLength(written.text)} bytes on disk, read complete after ${written.waitedMs} ms`,
    );
    result.saved = { text: written.text, parsed: written.parsed };
    return true;
  }

  /** The undo step; the edit the history and the reload redo, once the undo brought the canvas back. */
  async #undo(workbench: Workbench, before: CanvasFacts): Promise<UndoneEdit | undefined> {
    const run = this.#run;
    let edited: CanvasFacts | undefined;
    await run.step("undo", async () => {
      const { context } = workbench;
      if (run.history || run.workbench) edited = await workbench.canvasFacts();
      for (let index = 0; index < (run.options.undoSteps ?? 1); index++) {
        await context.page.keyboard.press(context.keys.undo);
      }
      const restored = await this.#poll().until(
        () => workbench.canvasFacts(),
        (facts) => CanvasSnapshot.of(facts).same(before),
      );
      if (!restored.met) {
        run.failures.add(
          "undo",
          `${context.keys.undo} did not bring the canvas back: it shows ${CanvasSnapshot.of(restored.value).describe()}, ` +
            `before the edit ${CanvasSnapshot.of(before).describe()}`,
        );
      }
      await this.#poll().until(
        () => workbench.dirty(),
        (value) => value,
      );
      await context.page.keyboard.press(context.keys.save);
      const original = run.options.fixture.text;
      const reverted = await this.#poll().until(
        () => readFile(run.paths.file, "utf8"),
        (text) => text === original,
      );
      if (!reverted.met) {
        throw new Error(
          `${context.keys.undo} and ${context.keys.save} did not restore the fixture's text`,
        );
      }
      run.result.undone = restored.met;
    });
    return run.result.undone && edited ? { original: before, edited } : undefined;
  }

  async #themes(workbench: Workbench): Promise<void> {
    const run = this.#run;
    const { islands, timeoutMs, log, options } = run;
    // The keyboard edit leaves the canvas focused; its focus ring would show in every screenshot.
    await workbench.html.evaluate(WebviewProbes.blurProbe);
    const themeCheck = new ThemeCheck(workbench, {
      themes: run.themes,
      islands,
      timeoutMs,
      writeSettings: this.#settings.writeSettings,
      shownThemes: this.#state.shownThemes,
      log: (line) => log(`themes: ${line}`),
      screenshotDir: options.screenshotDir,
      name: run.name,
    });
    for (const theme of run.colorThemes) {
      const checked = await themeCheck.check(theme);
      this.#state.shownTheme = checked.workbench.switched ? theme : undefined;
      run.result.themes.push(checked.result);
      for (const failure of checked.failures) run.failures.add("themes", failure);
      const switched = checked.workbench.switched
        ? `switched in ${checked.workbench.ms} ms`
        : "never switched";
      log(
        `themes: ${theme.name}, the workbench ${switched}, the webview shows ${new ThemeAppearance(checked.result.observed).describe()}`,
      );
    }
  }

  #effectTimeoutMs(): number {
    return Math.min(KEY_EFFECT_TIMEOUT_MS, this.#run.timeoutMs);
  }

  async #keys(sessions: WorkbenchSessions, app: ElectronApplication): Promise<void> {
    const run = this.#run;
    const checked = await KeysCheck.run(sessions.keys(app), {
      effectTimeoutMs: this.#effectTimeoutMs(),
      graceMs: KEY_GRACE_MS,
      intervalMs: POLL_INTERVAL_MS,
      fitAnimationMs: FIT_ANIMATION_MS,
    });
    run.result.keys = checked.result;
    for (const failure of checked.failures) run.failures.add("keys", failure);
    run.log(`keys: ${SmokeReport.describeKeys(checked.result)}`);
  }

  async #history(
    sessions: WorkbenchSessions,
    undone: UndoneEdit | undefined,
    saved: boolean,
  ): Promise<void> {
    const run = this.#run;
    if (!undone) {
      run.log(
        saved
          ? "history: skipped, the undo step did not bring the canvas back"
          : "history: skipped, the edit was not saved, so there was nothing to undo",
      );
      return;
    }
    await run.step("history", async () => {
      const checked = await HistoryCheck.run(sessions.history(), {
        edited: undone.edited,
        original: undone.original,
        steps: run.options.undoSteps ?? 1,
        canvasTimeoutMs: run.timeoutMs,
        effectTimeoutMs: this.#effectTimeoutMs(),
        graceMs: VIEW_SETTLE_MS,
        intervalMs: POLL_INTERVAL_MS,
      });
      run.result.history = checked.result;
      for (const failure of checked.failures) run.failures.add("history", failure);
      run.log(`history: ${SmokeReport.describeHistory(checked.result)}`);
    });
  }

  /** Reduced motion, a hidden tab and Developer: Reload Window, after the history, which needs the redo the undo step left. */
  async #workbenchSteps(
    workbench: Workbench,
    sessions: WorkbenchSessions,
    undone: UndoneEdit | undefined,
    saved: boolean,
  ): Promise<void> {
    const run = this.#run;
    await run.step("motion", async () => {
      const checked = await MotionCheck.run(sessions.motion(), {
        effectTimeoutMs: this.#effectTimeoutMs(),
        fitAnimationMs: FIT_ANIMATION_MS,
        graceMs: KEY_GRACE_MS,
        intervalMs: POLL_INTERVAL_MS,
      });
      run.result.motion = checked.result;
      for (const failure of checked.failures) run.failures.add("motion", failure);
      run.log(`motion: ${SmokeReport.describeMotion(checked.result)}`);
    });

    await run.step("hidden", async () => {
      const checked = await HiddenCheck.run(sessions.hidden(), {
        effectTimeoutMs: this.#effectTimeoutMs(),
        graceMs: VIEW_SETTLE_MS,
        intervalMs: POLL_INTERVAL_MS,
        colorThemes: run.colorThemes,
      });
      run.result.hidden = checked.result;
      for (const failure of checked.failures) run.failures.add("hidden", failure);
      run.log(`hidden: ${SmokeReport.describeHidden(checked.result)}`);
    });

    if (!undone) {
      run.log(
        saved
          ? "reload: skipped, the undo step did not bring the canvas back, so there is no edit to redo"
          : "reload: skipped, the edit was not saved, so there is no edit to redo",
      );
      return;
    }
    // The reload step redoes the edit once more.
    await this.#reload(workbench, sessions, undone);
  }

  async #reload(
    workbench: Workbench,
    sessions: WorkbenchSessions,
    undone: UndoneEdit,
  ): Promise<void> {
    const run = this.#run;
    const inFront = await new Poll(this.#effectTimeoutMs(), POLL_INTERVAL_MS).until(
      () => workbench.modelerEditorInFront(),
      (shown) => shown,
    );
    if (!inFront.met) {
      run.log("reload: skipped, the hidden step left another editor in front of the modeler's");
      return;
    }
    await run.step("reload", async () => {
      const checked = await ReloadCheck.run(sessions.reload(), {
        edited: undone.edited,
        original: undone.original,
        steps: run.options.undoSteps ?? 1,
        canvasTimeoutMs: run.timeoutMs,
        effectTimeoutMs: this.#effectTimeoutMs(),
        graceMs: VIEW_SETTLE_MS,
        stateWriteMs: STATE_WRITE_MS,
        fitAnimationMs: FIT_ANIMATION_MS,
        intervalMs: POLL_INTERVAL_MS,
      });
      run.result.reload = checked.result;
      for (const failure of checked.failures) run.failures.add("reload", failure);
      run.log(`reload: ${SmokeReport.describeReload(checked.result)}`);
    });
  }
}
