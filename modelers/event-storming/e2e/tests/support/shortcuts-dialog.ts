import { ShortcutsDialog } from "@miragon/modeler-shell/testing";
import {
  boardShortcuts,
  type BoardShortcutOptions,
} from "@miragon/event-storming-renderer/board-menu";

/** Where the page keeps its shell: the web app's handle, or the test page's `window.shell`. */
const SHELL_AT = { webapp: "__eventStormingApp.shell", webview: "shell" } as const;

/** The kit's `shortcutsDialog` hook with the board's own groups, as the Help entry lists them. */
export function boardShortcutsDialog(
  shellPage: keyof typeof SHELL_AT,
  options: BoardShortcutOptions = {},
): ShortcutsDialog {
  return new ShortcutsDialog({
    shellAt: SHELL_AT[shellPage],
    groups: (chrome) => boardShortcuts(chrome, options),
  });
}
