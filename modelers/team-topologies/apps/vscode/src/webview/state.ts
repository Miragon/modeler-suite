import type { WebviewStateApi } from "@miragon/modeler-shell/vscode/webview";

/** Where the webview kept the legend's open state before the modeler shell kept it. */
const LEGACY_LEGEND_KEY = "legendOpen";

/** The webview state as earlier versions of the webview left it. */
export class LegacyWebviewState {
  readonly #api: WebviewStateApi;

  constructor(api: WebviewStateApi) {
    this.#api = api;
  }

  #stateRecord(): Record<string, unknown> {
    const state = this.#api.getState();
    return state !== null && typeof state === "object" && !Array.isArray(state)
      ? (state as Record<string, unknown>)
      : {};
  }

  /** Taken out of the webview state, so the choice carries over once and no stale key stays. */
  takeLegendOpen(): boolean | undefined {
    const state = this.#stateRecord();
    if (!(LEGACY_LEGEND_KEY in state)) return undefined;
    const { [LEGACY_LEGEND_KEY]: value, ...rest } = state;
    this.#api.setState(rest);
    return typeof value === "boolean" ? value : undefined;
  }
}
