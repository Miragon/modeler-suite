import { rmSync } from "node:fs";
import { access, mkdtemp, readFile, realpath } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ProgressReport, ProgressReporter } from "@vscode/test-electron";
import type { ElectronApplication } from "playwright-core";
import type { ChromeIsland } from "../../core/index.js";
import { SharedCache } from "./cache.js";
import {
  customEditorViewType,
  defaultVsCodeCachePath,
  extensionIdOf,
  type ExtensionManifest,
  LaunchPath,
  resolveExtensionMain,
  vsCodeSmokeSkip,
} from "./launch.js";
import { SmokeFailures, type VsCodeSmokeResult, type VsCodeSmokeStep } from "./result.js";
import { SmokeSession } from "./session.js";
import type { Peers, SessionRun, VsCodeSmokeContext, VsCodeSmokeOptions } from "./smoke-session.js";
import { StepFailure } from "./step-failure.js";
import { Stopwatch } from "./stopwatch.js";
import { VSCODE_COLOR_THEMES } from "./themes.js";
import type { WebviewOwner } from "./webview-errors.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const CLOSE_TIMEOUT_MS = 10_000;
const DEFAULT_CHROME: readonly ChromeIsland[] = ["menu", "palette", "zoom"];

/** What a run knows of the modeler's extension before it resolves VS Code. */
interface SmokeExtension {
  extensionPath: string;
  manifest: ExtensionManifest;
  viewType: string;
  extensionId: string | undefined;
  webviewOwner: WebviewOwner;
}

/** What a run settled before it starts: its options, the extension, the peers and the skipped steps. */
interface SmokeSetup {
  options: VsCodeSmokeOptions;
  extension: SmokeExtension;
  peers: Peers;
  skipped: ReturnType<typeof vsCodeSmokeSkip>;
  /** Started with the run, before its options were checked. */
  stopwatch: Stopwatch;
}

/**
 * One run of the smoke: its options, the failures and the result it collects, and its steps around
 * the session in VS Code (resolve and close).
 */
class VsCodeSmoke {
  readonly #setup: SmokeSetup;
  readonly #options: VsCodeSmokeOptions;
  readonly #log: (line: string) => void;
  readonly #failures = new SmokeFailures();
  readonly #result: VsCodeSmokeResult;

  private constructor(setup: SmokeSetup) {
    this.#setup = setup;
    this.#options = setup.options;
    this.#log = setup.options.log ?? (() => undefined);
    this.#result = {
      ok: false,
      failures: this.#failures.list,
      extensionId: setup.extension.extensionId,
      viewType: setup.extension.viewType,
      chrome: {},
      undone: false,
      themes: [],
      timings: {},
    };
  }

  /** Checks the options, loads the peers and runs the smoke. */
  static async run(options: VsCodeSmokeOptions): Promise<VsCodeSmokeResult> {
    const stopwatch = new Stopwatch();
    const skipped = vsCodeSmokeSkip(process.env);
    VsCodeSmoke.#checkFixture(options);
    const extension = await VsCodeSmoke.#extension(options);
    const peers = await VsCodeSmoke.#loadPeers();
    return new VsCodeSmoke({ options, extension, peers, skipped, stopwatch }).#run();
  }

  async #run(): Promise<VsCodeSmokeResult> {
    const result = this.#result;
    const executablePath = await this.#step("resolve", () => this.#resolve());
    result.executablePath = executablePath;
    if (executablePath) await this.#session(executablePath);
    result.timings.total = this.#setup.stopwatch.elapsed();
    result.ok = this.#failures.list.length === 0;
    return result;
  }

  /** Runs and times one step; a throw becomes the step's failure and the result `undefined`. */
  async #step<T>(name: VsCodeSmokeStep, run: () => Promise<T>): Promise<T | undefined> {
    const stopwatch = new Stopwatch();
    this.#log(`${name} …`);
    try {
      return await run();
    } catch (error) {
      this.#failures.add(name, StepFailure.messageOf(error));
      return undefined;
    } finally {
      this.#result.timings[name] = stopwatch.elapsed();
    }
  }

  static #checkFixture(options: VsCodeSmokeOptions): void {
    const { fileName } = options.fixture;
    if (!new LaunchPath(fileName).isPlainFileName()) {
      throw new Error(`runVsCodeSmoke: the fixture needs a plain file name, not "${fileName}"`);
    }
    for (const path of Object.keys(options.fixture.files ?? {})) {
      if (!new LaunchPath(path).isInWorkspace() || path === fileName) {
        throw new Error(
          `runVsCodeSmoke: the fixture's file "${path}" needs a relative path inside the workspace, other than the fixture's own`,
        );
      }
    }
  }

  static async #extension(options: VsCodeSmokeOptions): Promise<SmokeExtension> {
    const { fileName } = options.fixture;
    const extensionPath = resolve(options.extensionPath);
    const manifest = await VsCodeSmoke.#readManifest(extensionPath);
    const viewType = options.viewType ?? customEditorViewType(manifest, fileName);
    if (!viewType)
      throw new Error(`runVsCodeSmoke: no custom editor of ${extensionPath} opens ${fileName}`);
    if (manifest.main && !resolveExtensionMain(extensionPath, manifest.main)) {
      throw new Error(
        `runVsCodeSmoke: the extension is not built, ${join(extensionPath, manifest.main)} is missing`,
      );
    }
    const extensionId = extensionIdOf(manifest);
    // The webview's resource URLs name the folder VS Code loaded, which may be the real path.
    const realExtensionPath = await realpath(extensionPath).catch(() => extensionPath);
    return {
      extensionPath,
      manifest,
      viewType,
      extensionId,
      webviewOwner: {
        extensionId,
        extensionFolders: [...new Set([extensionPath, realExtensionPath])],
      },
    };
  }

  /** The resolve step: VS Code in the shared cache, downloaded where missing; its executable. */
  async #resolve(): Promise<string> {
    const { options, peers, extension } = this.#setup;
    const result = this.#result;
    const log = this.#log;
    let lastTenth = -1;
    const reporter: ProgressReporter = {
      report(report: ProgressReport) {
        const stage = String(report.stage);
        if (stage === "resolvedVersion" && "version" in report)
          result.vscodeVersion = report.version;
        if (stage === "downloading" && "bytesSoFar" in report && report.totalBytes > 0) {
          const tenth = Math.floor((report.bytesSoFar / report.totalBytes) * 10);
          if (tenth !== lastTenth)
            log(`resolve: downloading VS Code, ${(lastTenth = tenth) * 10} %`);
        }
      },
      error(error: unknown) {
        log(`resolve: ${StepFailure.messageOf(error)}`);
      },
    };
    const path = await SharedCache.resolveInSharedCache({
      cachePath: resolve(
        options.cachePath ?? defaultVsCodeCachePath(process.platform, process.env, homedir()),
      ),
      download: (cachePath) =>
        peers.download({
          ...(options.vscodeVersion ? { version: options.vscodeVersion } : {}),
          cachePath,
          extensionDevelopmentPath: extension.extensionPath,
          reporter,
        }),
      log: (line) => log(`resolve: ${line}`),
    });
    log(`resolve: VS Code ${result.vscodeVersion ?? "?"} at ${path}`);
    if (!(await VsCodeSmoke.#exists(path))) {
      throw new Error(
        `VS Code's executable ${path} does not exist (on macOS, VS Code 1.110 and later need @vscode/test-electron 3.1.0 or later)`,
      );
    }
    return path;
  }

  /** The session in VS Code, in a temporary folder, and the close step after it. */
  async #session(executablePath: string): Promise<void> {
    const options = this.#options;
    const root = await mkdtemp(join(tmpdir(), "modeler-shell-vscode-"));
    // Synchronous, and on exit too: Playwright answers Ctrl+C by closing VS Code and calling
    // process.exit, which skips `finally` or cuts an asynchronous removal short.
    const removeTemporaryFiles = () =>
      rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    if (!options.keepTemporaryFiles) process.once("exit", removeTemporaryFiles);
    const launched: { app?: ElectronApplication } = {};
    try {
      await new SmokeSession(this.#sessionRun(executablePath, root, launched)).run();
    } finally {
      const app = launched.app;
      if (app) await this.#step("close", () => VsCodeSmoke.#closeApplication(app));
      process.off("exit", removeTemporaryFiles);
      if (options.keepTemporaryFiles) this.#log(`kept ${root}`);
      else removeTemporaryFiles();
    }
  }

  #sessionRun(
    executablePath: string,
    root: string,
    launched: { app?: ElectronApplication },
  ): SessionRun {
    const { options, peers, extension, skipped } = this.#setup;
    const { fileName } = options.fixture;
    return {
      options,
      peers,
      step: (name, run) => this.#step(name, run),
      failures: this.#failures,
      result: this.#result,
      log: this.#log,
      launched,
      executablePath,
      extensionPath: extension.extensionPath,
      extensionId: extension.extensionId,
      webviewOwner: extension.webviewOwner,
      viewType: extension.viewType,
      islands: options.chrome ?? DEFAULT_CHROME,
      themes: options.themes ?? ["light"],
      colorThemes: options.colorThemes ?? VSCODE_COLOR_THEMES,
      keys: options.keys ?? !skipped.has("keys"),
      history: options.history ?? !skipped.has("history"),
      workbench: options.workbench ?? !skipped.has("workbench"),
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      name: options.name ?? extension.manifest.name ?? "modeler",
      paths: {
        userDataDir: join(root, "user-data"),
        extensionsDir: join(root, "extensions"),
        workspaceDir: join(root, "workspace"),
        file: join(root, "workspace", fileName),
      },
    };
  }

  // Lazy, so loading the entry needs no peer yet and a missing one gets an actionable message.
  static async #loadPeers(): Promise<Peers> {
    try {
      const [playwright, testElectron] = await Promise.all([
        import("playwright-core"),
        import("@vscode/test-electron"),
      ]);
      return {
        launch: (options) => playwright._electron.launch(options),
        download: (options) => testElectron.downloadAndUnzipVSCode(options),
      };
    } catch (error) {
      throw new Error(
        "@miragon/modeler-shell/testing/vscode-electron needs its optional peer dependencies: " +
          "npm i -D --save-exact playwright-core @vscode/test-electron",
        { cause: error },
      );
    }
  }

  static async #readManifest(extensionPath: string): Promise<ExtensionManifest> {
    const file = join(extensionPath, "package.json");
    try {
      return JSON.parse(await readFile(file, "utf8")) as ExtensionManifest;
    } catch (error) {
      throw new Error(`runVsCodeSmoke: cannot read the extension manifest ${file}`, {
        cause: error,
      });
    }
  }

  static async #exists(path: string): Promise<boolean> {
    return access(path).then(
      () => true,
      () => false,
    );
  }

  static async #closeApplication(app: ElectronApplication): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const closed = await Promise.race([
      app.close().then(
        () => true,
        () => true,
      ),
      new Promise<false>((done) => (timer = setTimeout(() => done(false), CLOSE_TIMEOUT_MS))),
    ]);
    clearTimeout(timer);
    // A modal dialog left by a failed step blocks a graceful quit.
    if (!closed) app.process().kill("SIGKILL");
  }
}

/**
 * The default `edit`: Enter on the first creating palette entry (the shell places the element in
 * the free area and selects it), then Escape for a label editor the creation opened.
 */
export async function createFromPalette(context: VsCodeSmokeContext): Promise<void> {
  return SmokeSession.createFromPalette(context);
}

/**
 * Starts a real VS Code with the modeler's built extension, opens `fixture` in its custom editor,
 * and checks the shell's chrome, an edit through the canvas, save, undo, the theme bridge under
 * every color theme, with a screenshot per theme, the zoom and selection keys, the view and
 * selection across a redo and an undo, and the workbench steps: reduced motion, a hidden tab and
 * Developer: Reload Window. A failed check never throws: it is in `failures`.
 * Throws for unusable options (no manifest, no matching custom editor, an unbuilt extension, a file
 * name with a path, an unknown step in `VSCODE_SMOKE_SKIP`) and when the optional peers are
 * missing.
 */
export async function runVsCodeSmoke(options: VsCodeSmokeOptions): Promise<VsCodeSmokeResult> {
  return VsCodeSmoke.run(options);
}
