import { ShortcutsDialog } from "@miragon/modeler-shell/testing";
import {
  diagramShortcuts,
  type DiagramShortcutOptions,
} from "@miragon/team-topologies-renderer/shortcuts";

/** Where the page keeps its shell: the web app's handle, or the test page's `window.shell`. */
const SHELL_AT = { webapp: "__ttApp.shell", webview: "shell" } as const;

/**
 * The kit's `shortcutsDialog` hook with the diagram's own groups, as the Help entry lists them
 * (the renderer's shortcut table imports nothing at runtime, so the suite stays free of the
 * renderer's dependencies).
 */
export function diagramShortcutsDialog(
  shellPage: keyof typeof SHELL_AT,
  options: DiagramShortcutOptions = {},
): ShortcutsDialog {
  return new ShortcutsDialog({
    shellAt: SHELL_AT[shellPage],
    groups: (chrome) => diagramShortcuts(chrome, options),
  });
}
