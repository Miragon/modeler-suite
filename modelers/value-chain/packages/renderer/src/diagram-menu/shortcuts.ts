import {
  ARROW_KEYS,
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { JSON_EXPORT_LABEL } from "./menu.js";

/*
 * The shortcuts dialog's groups (guide §5.4). The chrome's texts and key names come in
 * structurally, so the View rows say what the zoom panel's tooltips say.
 */

export interface DiagramShortcutOptions {
  /** The web app's file keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S exports the JSON document. */
  readonly fileKeys?: boolean | undefined;
}

/** Every shortcut of the diagram by group (guide §5.4), after the web app's File keys. */
export function diagramShortcuts(
  chrome: ShortcutsChrome,
  options: DiagramShortcutOptions = {},
): ShortcutGroup[] {
  const keys = ShortcutKeys.of(chrome);
  const view = keys.viewGroup();
  return [
    ...(options.fileKeys
      ? [
          {
            title: "File",
            rows: [
              { action: chrome.messages.openFile ?? "Open…", keys: [keys.command("O")] },
              { action: JSON_EXPORT_LABEL, keys: [keys.command("S")] },
            ],
          },
        ]
      : []),
    {
      ...view,
      rows: [
        ...view.rows,
        { action: "Move the canvas", keys: ARROW_KEYS.map((arrow) => keys.command(arrow)) },
      ],
    },
    {
      title: "Edit",
      rows: [
        { action: "Undo", keys: keys.undo() },
        { action: "Redo", keys: keys.redo() },
        { action: "Select all", keys: [keys.command("A")] },
        { action: "Copy", keys: [keys.command("C")] },
        { action: "Cut", keys: [keys.command("X")] },
        { action: "Paste", keys: [keys.command("V")] },
        { action: "Duplicate", keys: [keys.command("D")] },
        { action: "Delete", keys: keys.remove() },
        { action: "Edit label", keys: ["E", "Double-click"] },
        { action: "Move selection", keys: ARROW_KEYS },
        { action: "Move selection in large steps", keys: keys.coarseArrows() },
      ],
    },
    {
      title: "Tools",
      rows: [
        { action: "Lasso", keys: ["L"] },
        { action: "Lasso by dragging", keys: [keys.shiftDrag()] },
        { action: "Hand", keys: ["H"] },
        { action: "Hand while held", keys: ["Space"] },
        { action: "Space", keys: ["S"] },
        { action: "Connect", keys: ["C"] },
      ],
    },
  ];
}
