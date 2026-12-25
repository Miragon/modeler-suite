import { ShortcutsDialog } from "@miragon/modeler-shell/testing";
import {
  diagramShortcuts,
  type DiagramShortcutOptions,
} from "@miragon/domain-storytelling-renderer/diagram-menu";

/** Where the page keeps its shell: the web app's handle, or the test page's `window.shell`. */
const SHELL_AT = { webapp: "__domainStorytellingApp.shell", webview: "shell" } as const;

/**
 * The kit's `shortcutsDialog` hook with the story canvas's own groups, as the Help entry lists
 * them, built for the page's platform and language.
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
