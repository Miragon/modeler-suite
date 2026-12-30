import {
  ARROW_KEYS,
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { EGN_EXPORT_LABEL } from "./menu.js";

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";

/*
 * Every shortcut of the story canvas for the "Keyboard shortcuts…" dialog (guide §5.4): one table
 * per group, the keys as chips like the chrome tooltip's (guide §5.6). The chrome's texts and key
 * names come in structurally (a `@miragon/modeler-shell` handle fits), so the View rows say what the
 * zoom panel's tooltips say. The rows are the keys egon-core and diagram-js bind on the canvas.
 */

export interface DiagramShortcutOptions {
  /** The web app's file keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S exports the story file. */
  readonly fileKeys?: boolean | undefined;
}

/**
 * Every shortcut of the story canvas, grouped as guide §5.4 asks (View, Edit, the notation's
 * tools and its replay), after the web app's File keys where it binds them.
 */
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
            rows: [keys.openFileRow(), { action: EGN_EXPORT_LABEL, keys: [keys.command("S")] }],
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
      ],
    },
    {
      title: "Replay",
      rows: [
        { action: "Next sentence", keys: ["→", "Page Down"] },
        { action: "Previous sentence", keys: ["←", "Page Up"] },
        { action: "First sentence", keys: ["Home"] },
        { action: "Last sentence", keys: ["End"] },
        { action: "Exit replay", keys: ["Esc"] },
      ],
    },
  ];
}
