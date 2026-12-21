import {
  isChromeShortcutRow,
  resolveMessages,
  type ShellMessageOverrides,
  type ShellMessages,
  type ShortcutGroup,
  type ShownShortcutGroup,
} from "../core/index.js";
import { OwnedDialog, type OwnedShellDialog, type ShellDialog } from "./dialog.js";
import { ElementFactory } from "./element.js";

export interface ShortcutsDialogOptions {
  /** Where the dialog lives (see `ShellDialogOptions.container`). */
  container: HTMLElement;
  /** Title and Close come from `shortcutsTitle` and `close`; default English. */
  messages?: ShellMessageOverrides | undefined;
  /** `lang` on the `<dialog>`, for a container whose language is not the tool's. */
  lang?: string | undefined;
  /** See `ShellDialogOptions.focusFallback`. */
  focusFallback?: (() => void) | undefined;
}

/**
 * The dialog that lists the keyboard shortcuts.
 */
export class ShellShortcutsDialog {
  constructor(
    private readonly groups: readonly ShownShortcutGroup[],
    private readonly messages: Pick<ShellMessages, "shortcutsTitle" | "close">,
  ) {}

  static #shortcutTable(
    elements: ElementFactory,
    group: ShownShortcutGroup,
    headingId: string,
  ): HTMLElement {
    const table = elements.create("table", {
      class: "cd-shell-shortcuts-table",
      "aria-labelledby": headingId,
    });
    const rows = table.createTBody();
    for (const row of group.rows) {
      const line = rows.insertRow();
      if (isChromeShortcutRow(row)) line.setAttribute("data-chrome-key", row.chromeKey);
      const keys = elements.create("td", {
        class: "cd-shell-shortcuts-keys",
      });
      for (const key of row.keys) {
        keys.append(elements.create("kbd", { class: "cd-shell-kbd" }, key));
      }
      line.append(
        elements.create("th", { class: "cd-shell-shortcuts-action", scope: "row" }, row.action),
        keys,
      );
    }
    return elements.create(
      "section",
      { class: "cd-shell-shortcuts-group" },
      elements.create("h3", { class: "cd-shell-shortcuts-title", id: headingId }, group.title),
      table,
    );
  }

  /** The shortcuts dialog with the groups as they are; the shell's handle adds the chrome's keys first. */
  open(options: Omit<ShortcutsDialogOptions, "messages">): OwnedShellDialog {
    const groups = this.groups;
    return OwnedDialog.open({
      container: options.container,
      title: this.messages.shortcutsTitle,
      closeLabel: this.messages.close,
      className: "cd-shell-shortcuts",
      lang: options.lang,
      focusFallback: options.focusFallback,
      render(body) {
        const elements = new ElementFactory(body.ownerDocument);
        body.append(
          ...groups
            .filter((group) => group.rows.length > 0)
            .map((group) =>
              ShellShortcutsDialog.#shortcutTable(
                elements,
                group,
                OwnedDialog.uniqueId("shortcuts-group"),
              ),
            ),
        );
      },
    });
  }
}

/**
 * The "Keyboard shortcuts…" dialog of the Help group (guide §5.4, §8) without a mounted shell, for
 * an embedding host such as designIQ: one table per group in the given order (empty ones left
 * out), the action on the left and its keys as the chips of the chrome tooltip on the right. The
 * groups show as they are; a mounted shell's `showShortcutsDialog` puts the chrome's zoom and fit
 * keys at the top of the View group, and `withChromeShortcuts` of `./core` does the same for a host
 * that binds those keys itself.
 */
export function showShortcutsDialog(
  groups: readonly ShortcutGroup[],
  options: ShortcutsDialogOptions,
): ShellDialog {
  const { isOpen, close } = new ShellShortcutsDialog(
    groups,
    resolveMessages(options.messages),
  ).open(options);
  return { isOpen, close };
}
