export type ShortcutPlatform = "mac" | "other";

export interface ShortcutKeyNames {
  readonly ctrl: string;
  readonly shift: string;
  readonly plus: string;
  readonly minus: string;
}

/**
 * What a modeler's "Keyboard shortcuts…" dialog needs of the chrome around the canvas, structurally:
 * a `@miragon/modeler-shell` handle fits, so the View rows say what the zoom panel's tooltips say.
 */
export interface ShortcutsChrome {
  readonly platform: ShortcutPlatform;
  /** The tool's UI language, for the percentage in "Zoom to 100%". */
  readonly lang: string;
  readonly messages: {
    readonly zoomIn: string;
    readonly zoomOut: string;
    zoomToActual(percent: string): string;
    readonly fit: string;
    /** The File group's "Open…" (the shell's `messages.openFile`); default "Open…". */
    readonly openFile?: string | undefined;
    readonly keyNames: ShortcutKeyNames;
  };
}

export interface ShortcutRow {
  readonly action: string;
  /** Alternative key combinations, each shown as its own chip. */
  readonly keys: readonly string[];
}

export interface ShortcutGroup {
  readonly title: string;
  readonly rows: readonly ShortcutRow[];
}

/** The arrow keys in the order the dialog lists them. */
export const ARROW_KEYS: readonly string[] = ["←", "↑", "→", "↓"];

/**
 * The key chips of one platform (guide §5.4, §5.6): `⌘O` on macOS, `Ctrl+O` elsewhere, in the
 * chrome's own key names. Every modeler's dialog builds its rows from these.
 */
export class ShortcutKeys {
  readonly #chrome: ShortcutsChrome;

  private constructor(chrome: ShortcutsChrome) {
    this.#chrome = chrome;
  }

  static of(chrome: ShortcutsChrome): ShortcutKeys {
    return new ShortcutKeys(chrome);
  }

  get #mac(): boolean {
    return this.#chrome.platform === "mac";
  }

  get #names(): ShortcutKeyNames {
    return this.#chrome.messages.keyNames;
  }

  /** Cmd/Ctrl with `key`: `⌘O` or `Ctrl+O`. */
  command(key: string): string {
    return this.#mac ? `⌘${key}` : `${this.#names.ctrl}+${key}`;
  }

  /** Cmd/Ctrl+Shift with `key`: `⌘⇧Z` or `Ctrl+Shift+Z`. */
  commandShift(key: string): string {
    return this.#mac ? `⌘⇧${key}` : `${this.#names.ctrl}+${this.#names.shift}+${key}`;
  }

  /** Shift with `key`: `⇧1` or `Shift+1`. */
  shift(key: string): string {
    return this.#mac ? `⇧${key}` : `${this.#names.shift}+${key}`;
  }

  /** Shift held while dragging: `⇧ Drag` or `Shift+Drag`. */
  shiftDrag(): string {
    return this.#mac ? "⇧ Drag" : `${this.#names.shift}+Drag`;
  }

  undo(): readonly string[] {
    return [this.command("Z")];
  }

  redo(): readonly string[] {
    return this.#mac ? [this.commandShift("Z")] : [this.commandShift("Z"), this.command("Y")];
  }

  remove(): readonly string[] {
    return this.#mac ? ["⌫"] : ["Del", "Backspace"];
  }

  /** The arrows with Shift, for a move in large steps. */
  coarseArrows(): readonly string[] {
    return ARROW_KEYS.map((arrow) => this.shift(arrow));
  }

  /** The View group: zoom in and out, zoom to 100% and fit, as the chrome's tooltips name them. */
  viewGroup(): ShortcutGroup {
    const { messages } = this.#chrome;
    const zoomIn = this.#mac ? "⌘+" : `${this.#names.ctrl}+${this.#names.plus}`;
    const zoomOut = this.#mac ? "⌘−" : `${this.#names.ctrl}+${this.#names.minus}`;
    return {
      title: "View",
      rows: [
        { action: messages.zoomIn, keys: [zoomIn] },
        { action: messages.zoomOut, keys: [zoomOut] },
        {
          action: messages.zoomToActual(ShortcutKeys.#percentOfActualSize(this.#chrome.lang)),
          keys: [this.command("0")],
        },
        { action: messages.fit, keys: [this.shift("1")] },
      ],
    };
  }

  /** The File group's "Open…" row with Cmd/Ctrl+O. */
  openFileRow(): ShortcutRow {
    return { action: this.#chrome.messages.openFile ?? "Open…", keys: [this.command("O")] };
  }

  static #percentOfActualSize(lang: string): string {
    try {
      return new Intl.NumberFormat(lang, { style: "percent" }).format(1);
    } catch {
      return new Intl.NumberFormat("en", { style: "percent" }).format(1);
    }
  }
}
