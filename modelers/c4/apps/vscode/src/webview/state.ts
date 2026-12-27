import type { ViewKey } from "@miragon/c4-schema-model";
import type { ViewChangeCause } from "@miragon/c4-renderer";
import type { Bounds, ViewportState } from "@miragon/modeler-shell/core";
import type { PersistableView, WebviewStateApi } from "@miragon/modeler-shell/vscode/webview";

/**
 * The modeler's part of the webview state (SPEC 7.3), next to the shell's `modelerShell` part,
 * which it leaves alone: the view the canvas showed last and the place the user left each view at,
 * so a reload or a restored tab comes back to the same view and place.
 */
export const C4_STATE_KEY = "c4";

export interface C4WebviewState {
  readonly activeView?: ViewKey | undefined;
  /** By view key; a `Map`, since a key is the user's text and may be `__proto__`. */
  readonly viewportByView: ReadonlyMap<ViewKey, ViewportState>;
}

/** A workspace has dozens of views at most; the oldest places go first beyond this. */
export const REMEMBERED_VIEWS = 64;

/** A pan, a wheel zoom or a fit animation changes the view on every frame. */
const PERSIST_DELAY_MS = 250;

type StateRecord = Record<string, unknown>;

export interface ViewportMemoryOptions {
  readonly viewport: PersistableView;
  activeView(): ViewKey;
  readonly delayMs?: number | undefined;
}

/**
 * Keeps `viewportByView` and `activeView` of the webview state up to date, written once the view
 * has rested for `delayMs`, so a pan sends one `setState` instead of one per frame.
 */
export class ViewportMemory {
  /** What the webview state held when the memory connected. */
  readonly stored: C4WebviewState;
  readonly #api: WebviewStateApi;
  readonly #options: ViewportMemoryOptions;
  readonly #places: Map<ViewKey, ViewportState>;
  readonly #unsubscribe: () => void;
  #activeView: ViewKey | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #stopped = false;

  private constructor(api: WebviewStateApi, options: ViewportMemoryOptions) {
    this.#api = api;
    this.#options = options;
    this.stored = ViewportMemory.readC4State(api);
    this.#places = new Map(this.stored.viewportByView);
    this.#activeView = this.stored.activeView;
    this.#unsubscribe = options.viewport.onChange(() => {
      if (this.#stopped) return;
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.#rememberShown(), options.delayMs ?? PERSIST_DELAY_MS);
    });
  }

  static connect(api: WebviewStateApi, options: ViewportMemoryOptions): ViewportMemory {
    return new ViewportMemory(api, options);
  }

  /**
   * The place `view` was left at, also in the webview's life before a reload, which the
   * renderer's own memory of this session doesn't reach.
   */
  placeOf(view: ViewKey): ViewportState | undefined {
    return this.#places.get(view);
  }

  /**
   * The place the first import comes back to on `view`: the modeler's own stored entry, else the
   * shell's stored view when it was written for that same view (or by a webview from before the
   * modeler kept its own).
   */
  placeAtStart(view: ViewKey, shellView: ViewportState | undefined): ViewportState | undefined {
    const own = this.stored.viewportByView.get(view);
    if (own) return own;
    const { activeView } = this.stored;
    return activeView === undefined || activeView === view ? shellView : undefined;
  }

  /**
   * The canvas switched views (`c4.view.changed`), before the host restores or fits the new one:
   * the outgoing view keeps the place it was left at, a re-keyed one keeps its place under the new
   * key, and a removed one forgets it.
   */
  switched(previous: ViewKey, view: ViewKey, cause: ViewChangeCause): void {
    if (this.#stopped) return;
    if (cause === "rekey") {
      const place = this.#places.get(previous);
      this.#places.delete(previous);
      if (place) this.#remember(view, place);
    } else if (cause === "removed") {
      this.#places.delete(previous);
    } else {
      const state = this.#options.viewport.getState();
      if (state) this.#remember(previous, state);
    }
    this.#activeView = view;
    this.#write();
  }

  /** Stops listening and writes a pending change at once. */
  stop(): void {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#unsubscribe();
    if (this.#timer === undefined) return;
    clearTimeout(this.#timer);
    this.#rememberShown();
  }

  #remember(view: ViewKey, state: ViewportState): void {
    this.#places.delete(view);
    this.#places.set(view, state);
    for (const oldest of this.#places.keys()) {
      if (this.#places.size <= REMEMBERED_VIEWS) break;
      this.#places.delete(oldest);
    }
  }

  #rememberShown(): void {
    this.#timer = undefined;
    const view = this.#options.activeView();
    const state = this.#options.viewport.getState();
    if (!state) return;
    this.#activeView = view;
    this.#remember(view, state);
    this.#write();
  }

  #write(): void {
    ViewportMemory.writeC4State(this.#api, {
      activeView: this.#activeView,
      viewportByView: this.#places,
    });
  }

  private static isRecord(value: unknown): value is StateRecord {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static storedState(api: WebviewStateApi): StateRecord {
    const state = api.getState();
    return ViewportMemory.isRecord(state) ? state : {};
  }

  private static viewboxFrom(value: unknown): Bounds | undefined {
    if (!ViewportMemory.isRecord(value)) return undefined;
    const { x, y, width, height } = value;
    if (![x, y, width, height].every((number) => typeof number === "number")) return undefined;
    const box = { x, y, width, height } as Bounds;
    if (![box.x, box.y, box.width, box.height].every(Number.isFinite)) return undefined;
    return box.width > 0 && box.height > 0 ? box : undefined;
  }

  private static viewportFrom(value: unknown): ViewportState | undefined {
    if (!ViewportMemory.isRecord(value) || typeof value.userMoved !== "boolean") return undefined;
    const viewbox = ViewportMemory.viewboxFrom(value.viewbox);
    return viewbox ? { viewbox, userMoved: value.userMoved } : undefined;
  }

  /** The modeler's part of `api.getState()`, valid entries only; empty when there is none. */
  private static readC4State(api: WebviewStateApi): C4WebviewState {
    const part = ViewportMemory.storedState(api)[C4_STATE_KEY];
    const viewportByView = new Map<ViewKey, ViewportState>();
    if (!ViewportMemory.isRecord(part)) return { viewportByView };
    if (ViewportMemory.isRecord(part.viewportByView)) {
      for (const [key, value] of Object.entries(part.viewportByView)) {
        const viewport = ViewportMemory.viewportFrom(value);
        if (viewport) viewportByView.set(key, viewport);
      }
    }
    const activeView = typeof part.activeView === "string" ? part.activeView : undefined;
    return { activeView, viewportByView };
  }

  /** Writes the modeler's part, keeping every other key; nothing when nothing changed. */
  private static writeC4State(api: WebviewStateApi, state: C4WebviewState): void {
    const stored = ViewportMemory.storedState(api);
    const next: StateRecord = {
      ...(state.activeView === undefined ? {} : { activeView: state.activeView }),
      // fromEntries defines own properties, so a key `__proto__` stays a key.
      viewportByView: Object.fromEntries(state.viewportByView),
    };
    if (JSON.stringify(next) === JSON.stringify(stored[C4_STATE_KEY])) return;
    api.setState({ ...stored, [C4_STATE_KEY]: next });
  }
}
