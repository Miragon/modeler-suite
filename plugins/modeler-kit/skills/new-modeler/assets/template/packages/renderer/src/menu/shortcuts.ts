import {
  ShortcutKeys,
  type ShortcutGroup,
  type ShortcutsChrome,
} from '@miragon/modeler-diagram-js/shortcuts';
import { TEXT_EXPORT_LABEL } from './menu.js';

/*
 * The rows of the "Keyboard shortcuts…" dialog, its key chips from the kit's `ShortcutKeys`. The
 * View rows say what the shell's zoom panel tooltips say: the chrome comes in structurally (the
 * renderer never imports the shell) and apps/vscode/test/menu.sync.test.ts pins them against it.
 */

export type {
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from '@miragon/modeler-diagram-js/shortcuts';

export interface DiagramShortcutsOptions {
  /** The key that opens the dialog itself, listed in a Help group. */
  readonly shortcutsKey?: string | undefined;
  /** The web app's file keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S exports the text. */
  readonly fileKeys?: boolean | undefined;
}

export function diagramShortcuts(
  chrome: ShortcutsChrome,
  options: DiagramShortcutsOptions = {},
): ShortcutGroup[] {
  const keys = ShortcutKeys.of(chrome);
  const file: ShortcutGroup = {
    title: 'File',
    rows: [keys.openFileRow(), { action: TEXT_EXPORT_LABEL, keys: [keys.command('S')] }],
  };
  return [
    ...(options.fileKeys ? [file] : []),
    {
      title: 'Edit',
      rows: [
        { action: 'Undo', keys: keys.undo() },
        { action: 'Redo', keys: keys.redo() },
        { action: 'Edit label', keys: ['E'] },
        { action: 'Delete', keys: keys.remove() },
        { action: 'Select all', keys: [keys.command('A')] },
      ],
    },
    {
      title: 'Tools',
      rows: [
        { action: 'Lasso', keys: ['L'] },
        { action: 'Hand', keys: ['H'] },
      ],
    },
    keys.viewGroup(),
    ...(options.shortcutsKey
      ? [{ title: 'Help', rows: [{ action: 'Keyboard shortcuts', keys: [options.shortcutsKey] }] }]
      : []),
  ];
}
