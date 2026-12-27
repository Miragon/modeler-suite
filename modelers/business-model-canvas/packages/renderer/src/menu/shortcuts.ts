import {
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "@miragon/modeler-diagram-js/shortcuts";
import { TEXT_EXPORT_LABEL } from "./menu.js";

// The "Keyboard shortcuts…" rows; menu.sync.test.ts pins the View rows against the shell's.

export interface DiagramShortcutsOptions {
  /** The key that opens the dialog itself, listed in a Help group. */
  readonly shortcutsKey?: string | undefined;
  /** The web app's own file keys, Cmd/Ctrl+O and Cmd/Ctrl+S, in a File group first. */
  readonly fileKeys?: boolean | undefined;
}

export function diagramShortcuts(
  chrome: ShortcutsChrome,
  options: DiagramShortcutsOptions = {},
): ShortcutGroup[] {
  const mac = chrome.platform === "mac";
  const keys = ShortcutKeys.of(chrome);
  const option = (key: string) => (mac ? `⌥${key}` : `Alt+${key}`);
  return [
    ...(options.fileKeys
      ? [
          {
            title: "File",
            rows: [
              { action: "Open…", keys: [keys.command("O")] },
              { action: TEXT_EXPORT_LABEL, keys: [keys.command("S")] },
            ],
          },
        ]
      : []),
    {
      title: "Edit",
      rows: [
        { action: "Undo", keys: [keys.command("Z")] },
        { action: "Redo", keys: [mac ? keys.commandShift("Z") : keys.command("Y")] },
        { action: "Edit label", keys: ["E"] },
        { action: "Show or hide notes", keys: ["N"] },
        { action: "Delete", keys: [mac ? "⌫" : "Del"] },
        { action: "Move sticky up or down", keys: [option("↑"), option("↓")] },
        { action: "Move sticky to the block before or after", keys: [option("←"), option("→")] },
        { action: "Select all", keys: [keys.command("A")] },
      ],
    },
    {
      title: "Tools",
      rows: [
        { action: "Lasso", keys: ["L"] },
        { action: "Hand", keys: ["H"] },
      ],
    },
    keys.viewGroup(),
    ...(options.shortcutsKey
      ? [{ title: "Help", rows: [{ action: "Keyboard shortcuts", keys: [options.shortcutsKey] }] }]
      : []),
  ];
}
