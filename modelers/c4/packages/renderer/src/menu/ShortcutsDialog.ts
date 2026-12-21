import { ShortcutsDialogKey } from "@miragon/modeler-diagram-js";
import {
  diagramShortcuts,
  type ShortcutGroup,
  type ShortcutHost,
  type ShortcutsChrome,
} from "./shortcuts.js";

/** What the shell's `showShortcutsDialog` hands back: the dialog it opened. */
export interface ShownShortcutsDialog {
  isOpen(): boolean;
  close(): void;
}

/** What the controller needs of the chrome; a `@miragon/modeler-shell` handle fits. */
export interface ShortcutsDialogChrome extends ShortcutsChrome {
  /** The shell root, for the document whose keys and dialogs the controller looks at. */
  readonly root: HTMLElement;
  /** The shell's dialog (guide §8); it puts the chrome's zoom keys at the top of the View group. */
  showShortcutsDialog(groups: readonly ShortcutGroup[]): ShownShortcutsDialog;
  /** The web app's start screen shows: no diagram, so its key opens nothing. */
  isEmptyStateShown?(): boolean;
}

export interface ShortcutsDialogOptions {
  /**
   * The key that opens the dialog (`SHORTCUTS_KEY`), also listed in it. Left out, nothing listens:
   * the VS Code webview passes every key it does not need on to VS Code (guide §13.5), and a page
   * the modeler is embedded in keeps its keys.
   */
  readonly shortcutsKey?: string | undefined;
  /** "ide": VS Code owns undo and redo, so the dialog lists no rows for them. Default "web". */
  readonly host?: ShortcutHost | undefined;
  /** The web app binds Cmd/Ctrl+O and Cmd/Ctrl+S itself: the dialog lists them in a File group. */
  readonly fileKeys?: boolean | undefined;
}

export interface ShortcutsDialog {
  open(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

class ShortcutsDialogMount implements ShortcutsDialog {
  readonly #chrome: ShortcutsDialogChrome;
  readonly #options: ShortcutsDialogOptions;
  readonly #page: Document;
  readonly #dialogKey: ShortcutsDialogKey | undefined;
  #shown: ShownShortcutsDialog | undefined;

  constructor(chrome: ShortcutsDialogChrome, options: ShortcutsDialogOptions) {
    this.#chrome = chrome;
    this.#options = options;
    this.#page = chrome.root.ownerDocument;
    this.#dialogKey = options.shortcutsKey
      ? new ShortcutsDialogKey(options.shortcutsKey, this.#page)
      : undefined;
    // Capture: an open menu consumes printable keys for its type-ahead before they bubble.
    if (options.shortcutsKey) this.#page.addEventListener("keydown", this.#onKey, true);
  }

  open(): void {
    const { shortcutsKey, host, fileKeys } = this.#options;
    this.#shown = this.#chrome.showShortcutsDialog(
      diagramShortcuts(this.#chrome, { shortcutsKey, host, fileKeys }),
    );
  }

  isOpen(): boolean {
    return this.#shown?.isOpen() ?? false;
  }

  close(): void {
    this.#shown?.close();
  }

  destroy(): void {
    this.#page.removeEventListener("keydown", this.#onKey, true);
  }

  readonly #onKey = (event: KeyboardEvent): void => {
    const dialogKey = this.#dialogKey;
    if (!dialogKey?.opens(event)) return;
    if (this.#chrome.isEmptyStateShown?.() || dialogKey.dialogShown()) return;
    event.preventDefault();
    this.open();
  };
}

/**
 * The Help group's "Keyboard shortcuts…" dialog (guide §5.4, §8): the shell draws it, from the
 * groups of `diagramShortcuts`. Usable on a read-only canvas. With `shortcutsKey` the key opens it
 * from anywhere but a text field, another dialog and the start screen. The modeler removes the key
 * listener in its own teardown (`diagram.destroy`); the shell removes the dialog with itself.
 */
export function createShortcutsDialog(
  chrome: ShortcutsDialogChrome,
  options: ShortcutsDialogOptions = {},
): ShortcutsDialog {
  const dialog = new ShortcutsDialogMount(chrome, options);
  // A plain handle, as before the dialog was a class: its functions work taken off the object.
  return {
    open: () => dialog.open(),
    isOpen: () => dialog.isOpen(),
    close: () => dialog.close(),
    destroy: () => dialog.destroy(),
  };
}
