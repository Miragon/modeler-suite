import { describe, expect, it } from 'vitest';
import { SHORTCUTS_KEY, diagramMenu } from '../src/menu/index.js';

describe('the diagram menu', () => {
  it('lists PNG before SVG and the shortcuts dialog under Help', () => {
    const menu = diagramMenu({
      exports: { png: { onSelect() {} }, svg: { onSelect() {} } },
      showKeyboardShortcuts() {},
    });
    expect(menu.export.map((entry) => entry.label)).toEqual(['Export as PNG', 'Export as SVG']);
    expect(menu.help.map((entry) => entry.label)).toEqual(['Keyboard shortcuts…']);
  });

  it("shows the key that opens the shortcuts dialog as its Help entry's chip", () => {
    const help = (shortcutsKey?: string) =>
      diagramMenu({
        exports: { png: { onSelect() {} }, svg: { onSelect() {} } },
        showKeyboardShortcuts() {},
        shortcutsKey,
      }).help[0];
    expect(help(SHORTCUTS_KEY)?.shortcut).toBe('?');
    expect(help()).not.toHaveProperty('shortcut');
  });
});
