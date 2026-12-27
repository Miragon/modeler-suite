import {
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { JSON_EXPORT_LABEL } from "./menu.js";

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";

export interface ContextMapShortcutOptions {
  /** The web app's file keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S exports the map as JSON. */
  readonly fileKeys?: boolean | undefined;
}

/**
 * Every shortcut of the map, grouped as guide §5.4 asks (View, Edit, Tools), after the web app's
 * File keys where it binds them.
 */
export function contextMapShortcuts(
  chrome: ShortcutsChrome,
  options: ContextMapShortcutOptions = {},
): ShortcutGroup[] {
  return new ContextMapShortcuts(chrome).groups(options);
}

class ContextMapShortcuts {
  readonly #chrome: ShortcutsChrome;
  readonly #keys: ShortcutKeys;

  constructor(chrome: ShortcutsChrome) {
    this.#chrome = chrome;
    this.#keys = ShortcutKeys.of(chrome);
  }

  #fileGroup(): ShortcutGroup {
    const keys = this.#keys;
    return {
      title: "File",
      rows: [
        { action: this.#chrome.messages.openFile ?? "Open…", keys: [keys.command("O")] },
        { action: JSON_EXPORT_LABEL, keys: [keys.command("S")] },
      ],
    };
  }

  groups(options: ContextMapShortcutOptions): ShortcutGroup[] {
    const keys = this.#keys;
    return [
      ...(options.fileKeys ? [this.#fileGroup()] : []),
      keys.viewGroup(),
      {
        title: "Edit",
        rows: [
          { action: "Undo", keys: keys.undo() },
          { action: "Redo", keys: keys.redo() },
          { action: "Select all", keys: [keys.command("A")] },
          { action: "Delete", keys: keys.remove() },
          { action: "Rename", keys: ["Double-click"] },
          { action: "Save a name", keys: ["Enter"] },
          { action: "Line break in a name", keys: [keys.shift("Enter")] },
          { action: "Discard a name", keys: ["Esc"] },
        ],
      },
      {
        title: "Tools",
        rows: [
          { action: "Create a context from the palette", keys: ["Enter", "Space"] },
          { action: "Lasso by dragging", keys: [keys.shiftDrag()] },
        ],
      },
    ];
  }
}
