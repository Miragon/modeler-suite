import type { Appearance, ColorThemeSetting, Theme } from "../core/index.js";
import {
  connectThemeBridge,
  currentAppearance,
  renderWebviewHtml,
  type ColorThemeLike,
  type DisposableLike,
  type VsCodeLike,
  type WebviewPanelLike,
} from "../vscode/extension/index.js";
import { type CspViolation, PageFailures } from "./failures.js";
import { VSCODE_DEFAULT_STYLES, VSCODE_DEFAULT_STYLES_ID } from "./vscode-default-styles.js";
import {
  VsCodeThemeKind,
  WEBVIEW_THEME_BODY_CLASSES,
  type ColorThemeKind,
} from "./vscode-theme-kind.js";

export type { CspViolation } from "./failures.js";

/*
 * Runs in the page, in front of a modeler's webview bundle: a stand-in for the VS Code around it,
 * so a modeler's e2e suite runs the conformance kit for the `ide` host without VS Code.
 */

const REDUCE_MOTION_BODY_CLASS = "vscode-reduce-motion";

/** The default setting key the stub answers when `colorTheme` is given without one. */
export const STUB_SETTING_KEY = "miragon.modeler.colorTheme";

export interface VsCodeWebviewStubOptions {
  /** What VS Code requests: its color theme, as the appearance the kit asks for. */
  requested: Appearance;
  /** The modes the modeler declares (what its extension passes to the theme bridge). */
  themes: readonly Theme[];
  /** `<html lang>`; default `"en"`. */
  lang?: string | undefined;
  /** The value of the modeler's `colorTheme` setting (from its dark-mode release on). */
  colorTheme?: ColorThemeSetting | undefined;
  /** The full setting key the stub answers and the bridge listens to; default `STUB_SETTING_KEY`. */
  settingKey?: string | undefined;
  /** VS Code's `workbench.reduceMotion` (the body class `vscode-reduce-motion`). */
  reduceMotion?: boolean | undefined;
  /** What `getState()` of the stubbed `acquireVsCodeApi()` returns at first. */
  state?: unknown;
  /**
   * The extension's side (0.8): receives every message the webview posts, in a later task as from
   * VS Code, such as `receive` of a panel of `createVsCodeHostStub`.
   */
  onPostMessage?: ((message: unknown) => void) | undefined;
}

/** The stubbed `acquireVsCodeApi()`. */
export interface StubbedVsCodeApi {
  getState(): unknown;
  setState(state: unknown): void;
  postMessage(message: unknown): void;
}

export interface VsCodeWebviewStub {
  readonly kind: ColorThemeKind;
  /** What VS Code does on a color theme change: body classes first, then the extension's bridge posts. */
  setColorThemeKind(kind: ColorThemeKind): void;
  /** Changes the `colorTheme` setting, as the user does in the settings editor. */
  setColorTheme(setting: ColorThemeSetting | undefined): void;
  setReduceMotion(reduceMotion: boolean): void;
  /** Messages the bridge posted that have not reached the window yet. */
  pendingMessages(): number;
  /** What the webview posted with `acquireVsCodeApi().postMessage`. */
  readonly posted: readonly unknown[];
  /** The webview state as the last `setState` left it. */
  state(): unknown;
  /** Every `securitypolicyviolation` since the stub was installed. */
  cspViolations(): readonly CspViolation[];
  /**
   * Uncaught errors (with their stack), unhandled rejections, resources that failed to load and
   * `console.error` calls since the stub was installed, one entry each.
   */
  errors(): readonly string[];
}

/** The page globals the stub sets. */
export type StubWindow = Window & {
  /** The stub of `installVsCodeWebviewStub`, for a Playwright suite to drive. */
  __modelerShellVsCodeStub?: VsCodeWebviewStub;
  acquireVsCodeApi?: () => StubbedVsCodeApi;
};

/**
 * The stub's options from a query string (`theme`, `kontrast=hoch`, `colorTheme`, `reduceMotion`),
 * the counterpart of `vsCodeStubSearch` of `@miragon/modeler-shell/testing`.
 */
export function stubOptionsFromSearch(
  search: string,
): Pick<VsCodeWebviewStubOptions, "requested" | "colorTheme" | "reduceMotion"> {
  const params = new URLSearchParams(search);
  const theme: Theme = params.get("theme") === "dark" ? "dark" : "light";
  const setting = params.get("colorTheme");
  return {
    requested: params.get("kontrast") === "hoch" ? { theme, kontrast: "hoch" } : { theme },
    colorTheme:
      setting === "automatic" || setting === "light" || setting === "dark" ? setting : undefined,
    reduceMotion: params.has("reduceMotion"),
  };
}

/**
 * Stands in for VS Code around the page: its default stylesheet in `@layer vscode-default` (unless
 * the page already has `<style id="_defaultStyles">`), `<html>` with the attributes
 * `renderWebviewHtml` writes before the first paint, `<body>` with the host page's theme (and
 * reduce-motion) classes, `acquireVsCodeApi()`, and the real `connectThemeBridge` running against a
 * fake `vscode` namespace whose panel posts to this window. From then on it records CSP violations
 * and errors. Call it before the modeler's webview code runs, from `<head>` too, where it sets the
 * body classes once the parser inserted `<body>`; also exposed as `window.__modelerShellVsCodeStub`.
 */
export function installVsCodeWebviewStub(options: VsCodeWebviewStubOptions): VsCodeWebviewStub {
  const stub = new InstalledVsCodeStub(options);
  (window as StubWindow).__modelerShellVsCodeStub = stub;
  return stub;
}

/**
 * The VS Code around one page: the fake namespace the theme bridge runs on, its panel, the
 * webview API and what the page posted and failed with.
 */
class InstalledVsCodeStub implements VsCodeWebviewStub {
  readonly #sent: unknown[] = [];
  readonly #options: VsCodeWebviewStubOptions;
  readonly #settingKey: string;
  readonly #themeListeners = new Set<(theme: ColorThemeLike) => unknown>();
  readonly #configurationListeners = new Set<
    (event: { affectsConfiguration(section: string): boolean }) => unknown
  >();
  readonly #failures: PageFailures;
  #kind: ColorThemeKind;
  #setting: ColorThemeSetting | undefined;
  #state: unknown;
  #postedToWindow = 0;
  #delivered = 0;
  #acquired = false;

  constructor(options: VsCodeWebviewStubOptions) {
    this.#options = options;
    this.#settingKey = options.settingKey ?? STUB_SETTING_KEY;
    this.#kind = VsCodeThemeKind.requesting(options.requested).kind;
    this.#setting = options.colorTheme;
    this.#state = options.state;
    // Registered before the modeler's listeners, so it counts a message before the shell applies it.
    window.addEventListener("message", () => this.#delivered++);
    this.#failures = new PageFailures();
    const vscode = this.#vscode();
    const bridgeOptions = { themes: options.themes, settingKey: this.#settingKey };
    InstalledVsCodeStub.#addDefaultStyles();
    this.#writeHtmlAttributes(vscode, bridgeOptions);
    InstalledVsCodeStub.#whenBody(() => {
      this.#setBodyClasses(this.#kind);
      document.body.classList.toggle(REDUCE_MOTION_BODY_CLASS, options.reduceMotion === true);
    });
    connectThemeBridge(vscode, this.#panel(), bridgeOptions);
    (window as StubWindow).acquireVsCodeApi = () => this.#acquireVsCodeApi();
  }

  get kind(): ColorThemeKind {
    return this.#kind;
  }

  get posted(): readonly unknown[] {
    return this.#sent;
  }

  setColorThemeKind(next: ColorThemeKind): void {
    this.#kind = next;
    this.#setBodyClasses(next);
    for (const listener of [...this.#themeListeners]) listener({ kind: next });
  }

  setColorTheme(next: ColorThemeSetting | undefined): void {
    this.#setting = next;
    for (const listener of [...this.#configurationListeners]) {
      listener({ affectsConfiguration: (section) => this.#settingKey.startsWith(section) });
    }
  }

  setReduceMotion(reduceMotion: boolean): void {
    document.body.classList.toggle(REDUCE_MOTION_BODY_CLASS, reduceMotion);
  }

  pendingMessages(): number {
    return this.#postedToWindow - this.#delivered;
  }

  state(): unknown {
    return this.#state;
  }

  cspViolations(): readonly CspViolation[] {
    return this.#failures.violations;
  }

  errors(): readonly string[] {
    return this.#failures.errors;
  }

  #vscode(): VsCodeLike {
    const themeListeners = this.#themeListeners;
    const configurationListeners = this.#configurationListeners;
    const currentKind = (): ColorThemeKind => this.#kind;
    return {
      window: {
        get activeColorTheme() {
          return { kind: currentKind() };
        },
        onDidChangeActiveColorTheme(listener) {
          themeListeners.add(listener);
          return { dispose: () => themeListeners.delete(listener) };
        },
      },
      workspace: {
        getConfiguration: (section?: string) => ({
          get: <T>(key: string): T | undefined =>
            (section ? `${section}.${key}` : key) === this.#settingKey
              ? (this.#setting as T | undefined)
              : undefined,
        }),
        onDidChangeConfiguration(listener) {
          configurationListeners.add(listener);
          return { dispose: () => configurationListeners.delete(listener) };
        },
      },
    };
  }

  #panel(): WebviewPanelLike {
    const none: DisposableLike = { dispose: () => undefined };
    return {
      webview: {
        postMessage: (message) => {
          this.#postedToWindow++;
          window.postMessage(message, "*");
        },
      },
      visible: true,
      onDidChangeViewState: () => none,
      onDidDispose: () => none,
    };
  }

  #writeHtmlAttributes(
    vscode: VsCodeLike,
    bridgeOptions: { themes: readonly Theme[]; settingKey: string },
  ): void {
    const html = new DOMParser().parseFromString(
      renderWebviewHtml({
        cspSource: window.location.origin,
        scriptUri: "webview.js",
        title: document.title,
        lang: this.#options.lang ?? "en",
        appearance: currentAppearance(vscode, bridgeOptions),
      }),
      "text/html",
    ).documentElement;
    for (const name of html.getAttributeNames()) {
      if (name === "class") document.documentElement.classList.add(...html.classList);
      else document.documentElement.setAttribute(name, html.getAttribute(name) ?? "");
    }
  }

  #setBodyClasses(next: ColorThemeKind): void {
    document.body.classList.remove(...WEBVIEW_THEME_BODY_CLASSES);
    document.body.classList.add(...VsCodeThemeKind.of(next).hostPageBodyClasses());
  }

  #acquireVsCodeApi(): StubbedVsCodeApi {
    if (this.#acquired) throw new Error("An instance of the VS Code API has already been acquired");
    this.#acquired = true;
    return {
      getState: () => this.#state,
      setState: (next) => {
        this.#state = next;
      },
      postMessage: (message) => {
        this.#sent.push(message);
        const { onPostMessage } = this.#options;
        if (onPostMessage) setTimeout(() => onPostMessage(message), 0);
      },
    };
  }

  // A page under the webview CSP carries them already, written ahead of its policy as VS Code does.
  static #addDefaultStyles(): void {
    if (document.getElementById(VSCODE_DEFAULT_STYLES_ID)) return;
    const defaults = document.createElement("style");
    defaults.id = VSCODE_DEFAULT_STYLES_ID;
    defaults.textContent = VSCODE_DEFAULT_STYLES;
    document.head.prepend(defaults);
  }

  /**
   * Runs `apply` once `<body>` exists. A stub installed from `<head>`, as `openWebviewBundle` serves
   * it, runs before the parser inserts `<body>`; the observer's callback then runs at the microtask
   * checkpoint the parser performs before the first script of `<body>`, so the bundle sees the classes.
   */
  static #whenBody(apply: () => void): void {
    if (document.body) {
      apply();
      return;
    }
    const observer = new MutationObserver(() => {
      if (!document.body) return;
      observer.disconnect();
      apply();
    });
    observer.observe(document.documentElement, { childList: true });
  }
}
