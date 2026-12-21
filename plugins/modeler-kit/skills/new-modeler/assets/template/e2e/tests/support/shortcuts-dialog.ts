import { ShortcutsDialog } from '@miragon/modeler-shell/testing';
import { SHORTCUTS_KEY, diagramShortcuts } from '@miragon/__NOTATION__-renderer/menu';

/** Where the page keeps its shell: the web app's handle, or the test page's `window.shell`. */
const SHELL_AT = { webapp: 'app.shell', webview: 'shell' } as const;

/**
 * The kit's `shortcutsDialog` hook with the diagram's own groups, as the Help entry lists them:
 * only the web app binds the "?" key and the File keys; in an IDE the webview passes them on.
 */
export function diagramShortcutsDialog(shellPage: keyof typeof SHELL_AT): ShortcutsDialog {
  const options =
    shellPage === 'webapp' ? { shortcutsKey: SHORTCUTS_KEY, fileKeys: true } : undefined;
  return new ShortcutsDialog({
    shellAt: SHELL_AT[shellPage],
    groups: (chrome) => diagramShortcuts(chrome, options),
  });
}
