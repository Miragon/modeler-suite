import type { Bounds, ViewportState } from "../../core/index.js";

/** `acquireVsCodeApi()` as far as the state helpers need it. */
export interface WebviewStateApi {
  getState(): unknown;
  setState(state: unknown): void;
}

/** What the shell keeps across a webview rebuild (guide §13.5: legend state and view). */
export interface ShellWebviewState {
  legendOpen?: boolean | undefined;
  view?: ViewportState | undefined;
}

/** The key under which the shell's part lives in the webview state; other keys stay untouched. */
export const SHELL_STATE_KEY = "modelerShell";

type StateRecord = Record<string, unknown>;

/** What `ShellStateStore.persistView` reads of a viewport (`connectDiagramJs(…).viewport`). */
export interface PersistableView {
  onChange(listener: () => void): () => void;
  getState(): ViewportState | undefined;
}

export interface PersistViewOptions {
  /** Quiet time before the write, default 250ms. */
  delayMs?: number | undefined;
}

/** A pan, a wheel zoom or a fit animation changes the view on every frame. */
const PERSIST_VIEW_DELAY_MS = 250;

/**
 * The shell's part of a webview's state (`acquireVsCodeApi()`), under `SHELL_STATE_KEY`: read,
 * merged in and kept up to date with the view, every other key of the state untouched.
 */
export class ShellStateStore {
  private constructor(private readonly api: WebviewStateApi) {}

  static of(api: WebviewStateApi): ShellStateStore {
    return new ShellStateStore(api);
  }

  /** The shell's part of `api.getState()`; `{}` when there is none or it is malformed. */
  read(): ShellWebviewState {
    const part = this.stored()[SHELL_STATE_KEY];
    if (!ShellStateStore.isRecord(part)) return {};
    const state: ShellWebviewState = {};
    if (typeof part.legendOpen === "boolean") state.legendOpen = part.legendOpen;
    const view = ShellStateStore.viewFrom(part.view);
    if (view) state.view = view;
    return state;
  }

  /**
   * Merges `patch` into the shell's part and writes the whole state back, keeping every other key.
   * A value that is `undefined` (for example `viewport.getState()` before the first import) or
   * malformed leaves the stored value alone; nothing is written when nothing changed.
   */
  write(patch: ShellWebviewState): void {
    const state = this.stored();
    const part = ShellStateStore.isRecord(state[SHELL_STATE_KEY])
      ? (state[SHELL_STATE_KEY] as StateRecord)
      : {};
    const next: StateRecord = { ...part };
    if (typeof patch.legendOpen === "boolean") next.legendOpen = patch.legendOpen;
    const view = ShellStateStore.viewFrom(patch.view);
    if (view) next.view = view;
    if (JSON.stringify(next) === JSON.stringify(state[SHELL_STATE_KEY])) return;
    this.api.setState({ ...state, [SHELL_STATE_KEY]: next });
  }

  /**
   * Keeps the stored view (`write({ view })`) up to date once the view has rested for `delayMs`,
   * instead of one `vscode.setState` IPC message per animation frame. Returns the stop function;
   * it writes a pending change at once.
   */
  persistView(viewport: PersistableView, options: PersistViewOptions = {}): () => void {
    const delayMs = options.delayMs ?? PERSIST_VIEW_DELAY_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const write = (): void => {
      timer = undefined;
      this.write({ view: viewport.getState() });
    };
    const unsubscribe = viewport.onChange(() => {
      clearTimeout(timer);
      timer = setTimeout(write, delayMs);
    });
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      unsubscribe();
      if (timer === undefined) return;
      clearTimeout(timer);
      write();
    };
  }

  private stored(): StateRecord {
    const state = this.api.getState();
    return ShellStateStore.isRecord(state) ? state : {};
  }

  private static isRecord(value: unknown): value is StateRecord {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static viewboxFrom(value: unknown): Bounds | undefined {
    if (!ShellStateStore.isRecord(value)) return undefined;
    const { x, y, width, height } = value;
    if (typeof x !== "number" || typeof y !== "number") return undefined;
    if (typeof width !== "number" || typeof height !== "number") return undefined;
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      return undefined;
    }
    return width > 0 && height > 0 ? { x, y, width, height } : undefined;
  }

  private static viewFrom(value: unknown): ViewportState | undefined {
    if (!ShellStateStore.isRecord(value) || typeof value.userMoved !== "boolean") return undefined;
    const viewbox = ShellStateStore.viewboxFrom(value.viewbox);
    return viewbox ? { viewbox, userMoved: value.userMoved } : undefined;
  }
}
