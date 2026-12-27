import {
  defaultMessages,
  type Platform,
  type ShellMessages,
  type ShortcutGroup,
} from "../../core/index.js";
import type { ShortcutsDialogHooks } from "../harness.js";
import type { PageLike } from "../page.js";

/** What a modeler's shortcut table needs of the chrome, as the page's shell reports it. */
export interface ShortcutsChrome {
  readonly platform: Platform;
  readonly lang: string;
  readonly messages: ShellMessages;
}

export interface ShortcutsDialogOptions {
  /**
   * Where the page keeps the shell's handle, a property path from `window`: `"shell"` on a test
   * page of an IDE host, `"__eventStormingApp.shell"` in a web app.
   */
  readonly shellAt: string;
  /** The modeler's own groups for the chrome, as its Help entry builds them. */
  groups(chrome: ShortcutsChrome): readonly ShortcutGroup[];
}

interface ShortcutsShellLike {
  readonly platform: Platform;
  readonly lang: string;
  showShortcutsDialog(groups: readonly ShortcutGroup[]): void;
}

/**
 * The kit's `shortcutsDialog` hook: `shell.showShortcutsDialog` with the modeler's own groups,
 * built for the page's platform and language, as the Help entry lists them. The modeler's View rows
 * repeat the chrome's keys; the shell shows its own rows for them.
 */
export class ShortcutsDialog implements ShortcutsDialogHooks {
  readonly #shellPath: readonly string[];
  readonly #groups: (chrome: ShortcutsChrome) => readonly ShortcutGroup[];

  constructor({ shellAt, groups }: ShortcutsDialogOptions) {
    this.#shellPath = shellAt.split(".");
    this.#groups = groups;
  }

  async show(page: PageLike): Promise<void> {
    const chrome = await page.evaluate((path) => {
      const shell = path.reduce<unknown>(
        (owner, key) => (owner as Record<string, unknown> | undefined)?.[key],
        window,
      ) as ShortcutsShellLike | undefined;
      if (!shell) throw new Error(`the page keeps no shell at window.${path.join(".")}`);
      return { platform: shell.platform, lang: shell.lang };
    }, this.#shellPath);
    const groups = this.#groups({ ...chrome, messages: defaultMessages });
    await page.evaluate(
      ({ path, groups }) => {
        const shell = path.reduce<unknown>(
          (owner, key) => (owner as Record<string, unknown> | undefined)?.[key],
          window,
        ) as ShortcutsShellLike | undefined;
        shell?.showShortcutsDialog(groups);
      },
      { path: this.#shellPath, groups },
    );
  }
}
