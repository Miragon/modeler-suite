import type { ProgressReporter } from "@vscode/test-electron";
import type { ElectronApplication, FrameLocator, Page } from "playwright-core";
import type { ChromeIsland, Size, Theme } from "../../core/index.js";
import type { ReduceMotionSetting } from "./motion.js";
import type { PlatformKeys, VsCodeSmokePaths } from "./launch.js";
import type { SmokeFailures, VsCodeSmokeResult, VsCodeSmokeStep } from "./result.js";
import type { VsCodeColorTheme } from "./themes.js";
import type { WebviewOwner } from "./webview-errors.js";

/** The file the smoke test opens, written into a fresh workspace. */
export interface VsCodeSmokeFixture {
  /** A plain file name (`board.storm`); it also keys `workbench.editorAssociations`. */
  fileName: string;
  /** The document; it shows at least one element. */
  text: string;
  /**
   * More files of the workspace by their path inside it (`details/payment.wmap`), such as the
   * documents a `custom` step opens (0.10). The driver only writes them.
   */
  files?: Readonly<Record<string, string>> | undefined;
}

/** What `edit` and `ready` get to drive VS Code. */
export interface VsCodeSmokeContext {
  /** The VS Code window. */
  page: Page;
  /** The modeler's webview document, inside VS Code's two webview frames. */
  webview: FrameLocator;
  /** The platform's save, undo and redo chords. */
  keys: PlatformKeys;
  /** The timeout of every wait. */
  timeoutMs: number;
  /** The folder VS Code opened, with the fixture and its `files` (0.10). */
  workspaceDir: string;
}

export interface VsCodeSmokeOptions {
  /** The modeler's built extension folder (with its `package.json`), passed as `--extensionDevelopmentPath`. */
  extensionPath: string;
  fixture: VsCodeSmokeFixture;
  /** The modeler's parser: throws (or rejects) when the saved text is not a valid document. */
  parse: (text: string) => unknown;
  /**
   * Changes the document through the canvas, the way a user does, and leaves no label editor
   * open. Default `createFromPalette`: Enter on the first creating palette entry, then Escape.
   */
  edit?: ((context: VsCodeSmokeContext) => Promise<void>) | undefined;
  /**
   * The modeler's own checks in the real VS Code (0.10), run as the step `custom` after every other
   * step but `close`, once the open step showed the fixture: a throw is its failure. Nothing of the
   * driver runs after it, so it may open more editors, such as the fixture's `files`.
   */
  custom?: ((context: VsCodeSmokeContext) => Promise<void>) | undefined;
  /** Resolves once the opened fixture is ready for the edit; default: the canvas shows a shape. */
  ready?: ((context: VsCodeSmokeContext) => Promise<void>) | undefined;
  /**
   * How many undo steps take the edit back; default 1 (one canvas change is one document edit). The
   * history step presses the redo key as often, and then the undo key again.
   */
  undoSteps?: number | undefined;
  /** The modes the modeler declares, as its extension passes them to the theme bridge; default `["light"]`. */
  themes?: readonly Theme[] | undefined;
  /** The VS Code themes to switch through, the first one also at start; default `VSCODE_COLOR_THEMES`. */
  colorThemes?: readonly VsCodeColorTheme[] | undefined;
  /** Islands that must be visible after opening and under every theme; default menu, palette and zoom. */
  chrome?: readonly ChromeIsland[] | undefined;
  /** Where to write `<name>-<theme id>.png`; no screenshots without it. */
  screenshotDir?: string | undefined;
  /** The screenshots' prefix; default the extension's `name`. */
  name?: string | undefined;
  /** The custom editor; default the first one whose selector matches the fixture's file name. */
  viewType?: string | undefined;
  /** `stable`, `insiders` or `1.96.0`; default the newest stable release that satisfies `engines.vscode`. */
  vscodeVersion?: string | undefined;
  /**
   * Where `@vscode/test-electron` keeps its downloads, which runs may share at the same time; default
   * `defaultVsCodeCachePath`, in the OS's cache directory.
   */
  cachePath?: string | undefined;
  /** The window's content size; default 1280 × 800. */
  windowSize?: Size | undefined;
  /** The timeout of every single wait; default 30 s. */
  timeoutMs?: number | undefined;
  /** More user settings, merged over the driver's. */
  settings?: Readonly<Record<string, unknown>> | undefined;
  /** Progress lines (download, steps); default silent. */
  log?: ((line: string) => void) | undefined;
  /** Keeps the throwaway profile, workspace and VS Code logs, and logs where they are. */
  keepTemporaryFiles?: boolean | undefined;
  /**
   * Runs the keys step (0.7, by default since 0.8): the zoom keys, Shift+1, Cmd/Ctrl+A and C on the
   * canvas, with VS Code's window zoom, focus and clipboard checked. `false` skips it; without the
   * option, `VSCODE_SMOKE_SKIP=keys` in the environment does.
   */
  keys?: boolean | undefined;
  /**
   * Runs the history step (0.8, by default): after the keys, the redo of the edit and the undo that
   * takes it back again leave the zoomed view and the selection of every element alone. `false`
   * skips it; without the option, `VSCODE_SMOKE_SKIP=history` in the environment does.
   */
  history?: boolean | undefined;
  /**
   * Runs the workbench steps (0.8, by default), last: `motion` (the modeler follows
   * `workbench.reduceMotion`), `hidden` (an editor in a background tab keeps its state, takes no
   * key and comes back as it was) and `reload` (Developer: Reload Window brings back the saved
   * document, the view and the legend). `false` skips them; without the option,
   * `VSCODE_SMOKE_SKIP=workbench` in the environment does.
   */
  workbench?: boolean | undefined;
}

export interface Peers {
  launch(options: {
    executablePath: string;
    args: string[];
    env: Record<string, string>;
    timeout: number;
  }): Promise<ElectronApplication>;
  download(options: {
    version?: string;
    cachePath?: string;
    extensionDevelopmentPath: string;
    reporter: ProgressReporter;
  }): Promise<string>;
}

/** One run's settled inputs, and where the launch step leaves the application for the cleanup. */
export interface SessionRun {
  options: VsCodeSmokeOptions;
  peers: Peers;
  step: <T>(name: VsCodeSmokeStep, run: () => Promise<T>) => Promise<T | undefined>;
  failures: SmokeFailures;
  result: VsCodeSmokeResult;
  log: (line: string) => void;
  launched: { app?: ElectronApplication };
  executablePath: string;
  extensionPath: string;
  extensionId: string | undefined;
  webviewOwner: WebviewOwner;
  viewType: string;
  islands: readonly ChromeIsland[];
  themes: readonly Theme[];
  colorThemes: readonly VsCodeColorTheme[];
  keys: boolean;
  history: boolean;
  workbench: boolean;
  timeoutMs: number;
  name: string;
  paths: VsCodeSmokePaths;
}

/** What the workbench shows and the driver last wrote into the profile's `settings.json`. */
export interface WorkbenchState {
  /** The `workbench.colorTheme` written last. */
  colorTheme: string;
  /** `workbench.reduceMotion` once a step wrote it; VS Code's default `auto` before. */
  reduceMotion?: ReduceMotionSetting | undefined;
  /** The color theme the workbench switched to last; undefined after a switch it missed. */
  shownTheme?: VsCodeColorTheme | undefined;
  /** The themes the workbench showed so far, by `workbenchThemeKey`, to name the one it shows when a switch fails. */
  shownThemes: Map<string, string>;
}

/** How the workbench steps change the profile's `settings.json`, as a user's settings change would. */
export interface SettingsWriter {
  writeSettings(colorTheme: string): Promise<void>;
  writeReduceMotion(setting: ReduceMotionSetting): Promise<void>;
}

/** What the keys step reads of Electron's main-process module; Electron's own types are no peer. */
export interface ElectronMain {
  BrowserWindow: {
    getAllWindows(): { id: number; webContents: { getZoomLevel(): number } }[];
  };
  clipboard: { availableFormats(): string[]; readText(): string };
}

/** `missing`: after `timeoutMs` or a failed activation; `threw`: the extension's webview threw. */
export type MenuOutcome = "shown" | "missing" | "threw";

export interface ThemeCheckOptions {
  themes: readonly Theme[];
  islands: readonly ChromeIsland[];
  timeoutMs: number;
  writeSettings: (colorTheme: string) => Promise<void>;
  /** The themes the workbench showed so far in the run, to name the one it shows when a switch fails. */
  shownThemes: Map<string, string>;
  log: (line: string) => void;
  screenshotDir: string | undefined;
  name: string;
}
