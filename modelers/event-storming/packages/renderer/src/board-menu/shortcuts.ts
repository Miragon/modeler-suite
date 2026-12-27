import {
  ARROW_KEYS,
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { STORM_EXPORT_LABEL } from "./menu.js";

/*
 * Every shortcut of the board for the "Keyboard shortcuts…" dialog (guide §5.4): one table per
 * group, the keys as chips like the chrome tooltip's (guide §5.6). The chrome's texts and key
 * names come in structurally (a `@miragon/modeler-shell` handle fits), so the View rows say what
 * the zoom panel's tooltips say.
 */

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";

export interface BoardShortcutOptions {
  /** The web app's file keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S exports the .storm file. */
  readonly fileKeys?: boolean | undefined;
}

/**
 * Every shortcut of the board, grouped as guide §5.4 asks (View, Edit, the notation's tools),
 * after the web app's File keys where it binds them.
 */
export function boardShortcuts(
  chrome: ShortcutsChrome,
  options: BoardShortcutOptions = {},
): ShortcutGroup[] {
  const keys = ShortcutKeys.of(chrome);
  const file: ShortcutGroup = {
    title: "File",
    rows: [keys.openFileRow(), { action: STORM_EXPORT_LABEL, keys: [keys.command("S")] }],
  };
  return [
    ...(options.fileKeys ? [file] : []),
    keys.viewGroup(),
    {
      title: "Edit",
      rows: [
        { action: "Undo", keys: keys.undo() },
        { action: "Redo", keys: keys.redo() },
        { action: "Select all", keys: [keys.command("A")] },
        { action: "Copy", keys: [keys.command("C")] },
        { action: "Paste", keys: [keys.command("V")] },
        { action: "Duplicate", keys: [keys.command("D")] },
        { action: "Delete", keys: keys.remove() },
        { action: "Move selection", keys: ARROW_KEYS },
        { action: "Move selection in large steps", keys: keys.coarseArrows() },
      ],
    },
    {
      title: "Tools",
      rows: [
        { action: "Lasso", keys: ["L"] },
        { action: "Lasso by dragging", keys: [keys.shiftDrag()] },
        { action: "Domain event at the pointer", keys: ["E"] },
        { action: "Command at the pointer", keys: ["C"] },
        { action: "Finish a drawing", keys: ["Enter", "Esc", "Double-click"] },
      ],
    },
  ];
}
