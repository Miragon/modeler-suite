import {
  ARROW_KEYS,
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { JSON_EXPORT_LABEL, SHORTCUTS_DIALOG_KEY } from "./menu.js";

// The chrome's texts and key names come in structurally, so the View rows say what its tooltips say.

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";

export interface DiagramShortcutOptions {
  /** The web app's own keys: Open…, Export as JSON and "?" for this dialog. */
  readonly fileKeys?: boolean | undefined;
}

/**
 * Every shortcut of the diagram, grouped as guide §5.4 asks (View, Edit, Tools), after the web
 * app's File keys where it binds them.
 */
export function diagramShortcuts(
  chrome: ShortcutsChrome,
  options: DiagramShortcutOptions = {},
): ShortcutGroup[] {
  const keys = ShortcutKeys.of(chrome);
  const shiftClick =
    chrome.platform === "mac" ? "⇧ Click" : `${chrome.messages.keyNames.shift}+Click`;
  const view = keys.viewGroup();
  const file: ShortcutGroup = {
    title: "File",
    rows: [keys.openFileRow(), { action: JSON_EXPORT_LABEL, keys: [keys.command("S")] }],
  };
  return [
    ...(options.fileKeys ? [file] : []),
    {
      ...view,
      rows: [
        ...view.rows,
        ...(options.fileKeys
          ? [{ action: "Keyboard shortcuts", keys: [SHORTCUTS_DIALOG_KEY] }]
          : []),
      ],
    },
    {
      title: "Edit",
      rows: [
        { action: "Undo", keys: keys.undo() },
        { action: "Redo", keys: keys.redo() },
        { action: "Select all", keys: [keys.command("A")] },
        { action: "Copy", keys: [keys.command("C")] },
        { action: "Paste", keys: [keys.command("V")] },
        { action: "Delete", keys: keys.remove() },
        { action: "Move selection", keys: ARROW_KEYS },
        { action: "Move selection in large steps", keys: keys.coarseArrows() },
        { action: "Clear the selection", keys: ["Esc"] },
      ],
    },
    {
      title: "Tools",
      rows: [
        { action: "Lasso by dragging", keys: [keys.shiftDrag()] },
        { action: "Add to or remove from the selection", keys: [shiftClick] },
        { action: "Add the palette element in the middle", keys: ["Enter", "Space"] },
        { action: "Edit a name or text", keys: ["Double-click"] },
        { action: "Save the text", keys: ["Enter"] },
        { action: "Start a new line", keys: [keys.shift("Enter")] },
        { action: "Discard the change", keys: ["Esc"] },
      ],
    },
  ];
}
