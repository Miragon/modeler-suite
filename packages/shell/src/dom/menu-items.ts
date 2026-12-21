import { ariaKeyShortcutsFromLabel } from "../core/index.js";
import { Activation } from "./activation.js";
import { ElementFactory } from "./element.js";
import { iconElement, type ShellIconName } from "./icons.js";
import type { MenuEntry, MenuRadioGroup } from "./types.js";

/** A group of the menu, as `data-menu-group` names it (see `MenuGroupName`). */
type GroupName = "file" | "model" | "export" | "appearance" | "help";

export interface MenuItem {
  /** Stable across renders, so a re-render keeps the focus on the same entry. */
  key: string;
  element: HTMLButtonElement;
  label: string;
  disabled: boolean;
  activate(event: Event): void;
}

/** What an entry's activation does to its menu. */
export interface MenuItemsContext {
  readonly ownerDocument: Document;
  isReadOnly(): boolean;
  /** Hands the focus to the canvas (guide §5.8); true when it got there. */
  focusCanvas(): boolean;
  close(): void;
  focusTrigger(): void;
  refresh(): void;
}

/**
 * The groups whose actions change what the canvas shows (another document, the model). Export and
 * Help actions hand over to the host (a save dialog, a download, a page), and the focus waits on
 * the trigger for their return (guide §5.4).
 */
const CANVAS_GROUPS: ReadonlySet<GroupName> = new Set(["file", "model"]);

/**
 * The menu's items of its entries: an action, dialog or checkbox entry is one item, a radio group
 * one item per option.
 */
export class MenuItems {
  readonly #elements: ElementFactory;

  constructor(private readonly context: MenuItemsContext) {
    this.#elements = new ElementFactory(context.ownerDocument);
  }

  // Guide §13.5: on a read-only canvas the Model entries that change the document are aria-disabled.
  // View-only toggles (the shell's Legend, a modeler's Type captions) opt out and stay usable.
  #isDisabled(entry: MenuEntry, group: GroupName): boolean {
    if (group === "model" && this.context.isReadOnly() && entry.keepEnabledWhenReadOnly !== true)
      return true;
    return entry.disabled?.() ?? false;
  }

  separator(): HTMLElement {
    return this.#elements.create("div", {
      class: "cd-shell-menu-separator",
      role: "separator",
    });
  }

  entry(entry: Exclude<MenuEntry, MenuRadioGroup>, group: GroupName, chipId: string): MenuItem {
    const disabled = this.#isDisabled(entry, group);
    if (entry.kind === "checkbox") {
      const checked = entry.checked();
      const element = this.#itemElement("menuitemcheckbox", entry.label, {
        icon: entry.icon,
        end: MenuItems.#checkMark(),
        disabled,
        checked,
      });
      element.dataset.menuId = entry.id;
      element.dataset.menuGroup = group;
      return {
        key: entry.id,
        element,
        label: entry.label,
        disabled,
        activate: () => {
          entry.onToggle(!entry.checked());
          this.context.refresh();
        },
      };
    }
    const keyShortcuts =
      entry.ariaKeyShortcuts ??
      (entry.shortcut ? ariaKeyShortcutsFromLabel(entry.shortcut) : undefined);
    // Read as part of the name the chip would be heard twice next to aria-keyshortcuts, and a dialog
    // entry's name would no longer end with "…". A chip aria-keyshortcuts cannot name ("G then D",
    // ariaKeyShortcuts "") describes the entry instead, or assistive technology would lose the key.
    const chipDescribes = Boolean(entry.shortcut) && !keyShortcuts;
    const shortcut = entry.shortcut
      ? this.#elements.create(
          "span",
          {
            class: "cd-shell-menu-shortcut",
            "aria-hidden": "true",
            id: chipDescribes ? chipId : undefined,
          },
          entry.shortcut,
        )
      : undefined;
    const element = this.#itemElement("menuitem", entry.label, {
      icon: entry.icon,
      end: shortcut,
      disabled,
    });
    element.dataset.menuId = entry.id;
    element.dataset.menuGroup = group;
    ElementFactory.toggleAttribute(element, "aria-keyshortcuts", keyShortcuts || null);
    ElementFactory.toggleAttribute(element, "aria-describedby", chipDescribes && chipId);
    if (entry.kind === "dialog") element.setAttribute("aria-haspopup", "dialog");
    if (entry.kind === "action" && entry.danger) element.dataset.danger = "";
    const actsOnCanvas = entry.kind === "action" && CANVAS_GROUPS.has(group);
    return {
      key: entry.id,
      element,
      label: entry.label,
      disabled,
      activate: (event) => {
        this.context.close();
        // Guide §5.8: after a pointer click the canvas keys act at once; Enter and Space keep the
        // keyboard user on the trigger.
        if (!(actsOnCanvas && new Activation(event).byPointer() && this.context.focusCanvas()))
          this.context.focusTrigger();
        entry.onSelect();
      },
    };
  }

  radioGroup(entry: MenuRadioGroup, group: GroupName): { element: HTMLElement; items: MenuItem[] } {
    const elements = this.#elements;
    const disabled = this.#isDisabled(entry, group);
    const value = entry.value();
    const container = elements.create(
      "div",
      {
        class: "cd-shell-menu-group",
        role: "group",
        "aria-label": entry.label,
        "data-menu-id": entry.id,
        "data-menu-group": group,
      },
      // The group's aria-label carries the heading; a menu holds no loose text.
      elements.create(
        "div",
        { class: "cd-shell-menu-heading", "aria-hidden": "true" },
        entry.label,
      ),
    );
    const radioItems = entry.options.map((option): MenuItem => {
      const element = this.#itemElement("menuitemradio", option.label, {
        end: MenuItems.#checkMark(),
        disabled,
        checked: option.value === value,
      });
      element.dataset.menuValue = option.value;
      container.append(element);
      return {
        key: `${entry.id}\u0000${option.value}`,
        element,
        label: option.label,
        disabled,
        activate: () => {
          if (entry.value() !== option.value) entry.onSelect(option.value);
          this.context.refresh();
        },
      };
    });
    return { element: container, items: radioItems };
  }

  #itemElement(
    role: "menuitem" | "menuitemcheckbox" | "menuitemradio",
    label: string,
    options: {
      icon?: ShellIconName | undefined;
      end?: Node | undefined;
      disabled: boolean;
      checked?: boolean;
    },
  ): HTMLButtonElement {
    const elements = this.#elements;
    const iconSlot = elements.create("span", {
      class: "cd-shell-menu-item-icon",
    });
    if (options.icon) iconSlot.append(iconElement(options.icon));
    const element = elements.create(
      "button",
      { type: "button", class: "cd-shell-menu-item", role, tabindex: "-1" },
      iconSlot,
      elements.create("span", { class: "cd-shell-menu-item-label" }, label),
      options.end && elements.create("span", { class: "cd-shell-menu-item-end" }, options.end),
    );
    ElementFactory.toggleAttribute(element, "aria-disabled", options.disabled && "true");
    if (options.checked !== undefined)
      element.setAttribute("aria-checked", String(options.checked));
    return element;
  }

  static #checkMark(): SVGSVGElement {
    return iconElement("check", { className: "cd-shell-menu-check" });
  }
}
