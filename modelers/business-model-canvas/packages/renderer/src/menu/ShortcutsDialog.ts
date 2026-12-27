import { ShortcutsDialogKey } from "@miragon/modeler-diagram-js";
import { diagramShortcuts, type ShortcutGroup, type ShortcutsChrome } from "./shortcuts.js";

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
  /** Left out, nothing listens: the VS Code webview and an embedding page keep their keys. */
  readonly shortcutsKey?: string | undefined;
  /** The web app lists its file keys too (`DiagramShortcutsOptions.fileKeys`). */
  readonly fileKeys?: boolean | undefined;
}

export interface ShortcutsDialog {
  open(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

/**
 * The Help group's "Keyboard shortcuts…" dialog (guide §5.4, §8), drawn by the shell. Its key
 * opens it from anywhere but a text field, another dialog and the start screen.
 */
export function createShortcutsDialog(
  chrome: ShortcutsDialogChrome,
  options: ShortcutsDialogOptions = {},
): ShortcutsDialog {
  const { shortcutsKey, fileKeys } = options;
  const page = chrome.root.ownerDocument;
  let shown: ShownShortcutsDialog | undefined;

  const open = () => {
    shown = chrome.showShortcutsDialog(diagramShortcuts(chrome, { shortcutsKey, fileKeys }));
  };

  const dialogKey = shortcutsKey ? new ShortcutsDialogKey(shortcutsKey, page) : undefined;
  const onKey = (event: KeyboardEvent) => {
    if (!dialogKey?.opens(event)) return;
    if (chrome.isEmptyStateShown?.() || dialogKey.dialogShown()) return;
    event.preventDefault();
    open();
  };
  // Capture: an open menu consumes printable keys for its type-ahead before they bubble.
  if (shortcutsKey) page.addEventListener("keydown", onKey, true);

  return {
    open,
    isOpen: () => shown?.isOpen() ?? false,
    close: () => shown?.close(),
    destroy: () => page.removeEventListener("keydown", onKey, true),
  };
}
