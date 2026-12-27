import { KeyPress, type ShellMessages } from "../core/index.js";
import { ElementFactory } from "./element.js";
import { iconElement } from "./icons.js";
import { type MenuItem, MenuItems } from "./menu-items.js";
import type { TooltipController } from "./tooltip.js";
import type { MenuEntry, MenuGroups, MenuHandle } from "./types.js";

/**
 * The fixed groups of guide §5.4 in their order, written as `data-menu-group`. File and Appearance
 * exist in the web host only and come from the shell (`ShellOptions.file`, the Appearance group of
 * a dark-capable modeler); Model, Export and Help from `MenuGroups`.
 */
export type MenuGroupName = "file" | "model" | "export" | "appearance" | "help";
const GROUP_ORDER: readonly MenuGroupName[] = ["file", "model", "export", "appearance", "help"];

/**
 * The chrome's menu: its trigger, dropdown and keyboard.
 */
export class ShellMenu implements MenuController {
  readonly trigger: HTMLButtonElement;
  readonly dropdown: HTMLElement;
  readonly #context: MenuContext;
  readonly #ownerDocument: Document;
  readonly #menuItems: MenuItems;
  #groups: MenuGroups;
  #items: MenuItem[] = [];
  #destroyed = false;

  constructor(context: MenuContext) {
    const { root, layer, id, messages } = context;
    this.#context = context;
    this.#groups = context.groups;
    const ownerDocument = (this.#ownerDocument = root.ownerDocument);
    const elements = new ElementFactory(ownerDocument);
    this.#menuItems = new MenuItems({
      ownerDocument,
      isReadOnly: () => context.isReadOnly(),
      focusCanvas: () => context.focusCanvas(),
      close: () => this.close(),
      focusTrigger: () => this.#focusTrigger(),
      refresh: () => this.refresh(),
    });

    this.trigger = elements.create("button", {
      type: "button",
      class: "cd-shell-menu-trigger cd-shell-island",
      "data-chrome": "menu",
      "aria-label": messages.menu,
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": id,
    });
    this.trigger.append(iconElement("menu"));

    this.dropdown = elements.create("div", {
      class: "cd-shell-menu",
      id,
      role: "menu",
      "aria-label": messages.menu,
    });
    this.dropdown.hidden = true;
    layer.prepend(this.dropdown);

    this.trigger.addEventListener("click", () => {
      if (this.isOpen()) this.close();
      else this.open("first");
    });
    this.trigger.addEventListener("keydown", (event) => this.#onTriggerKeydown(event));
    this.dropdown.addEventListener("keydown", (event) => this.#onDropdownKeydown(event));
    this.#updateTriggerVisibility();
  }

  isOpen(): boolean {
    return !this.dropdown.hidden;
  }

  open(focus: "first" | "last" = "first"): void {
    if (this.#destroyed || !this.#hasEntries()) return;
    this.#context.tooltip.hide();
    const wasOpen = this.isOpen();
    this.#render();
    if (!wasOpen) {
      this.dropdown.hidden = false;
      this.trigger.setAttribute("aria-expanded", "true");
      // Capture phase: diagram-js stops pointer events on palette, context pad and canvas.
      this.#ownerDocument.addEventListener("pointerdown", this.#onOutsidePointerDown, true);
      this.#ownerDocument.defaultView?.addEventListener("blur", this.#onWindowBlur);
    }
    this.#focusAt(focus === "last" ? this.#items.length - 1 : 0);
  }

  close(options: { restoreFocus?: boolean | undefined } = {}): void {
    if (!this.isOpen()) return;
    this.dropdown.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
    this.#ownerDocument.removeEventListener("pointerdown", this.#onOutsidePointerDown, true);
    this.#ownerDocument.defaultView?.removeEventListener("blur", this.#onWindowBlur);
    if (options.restoreFocus) this.#focusTrigger();
  }

  refresh(): void {
    if (this.isOpen()) this.#render();
  }

  setGroups(next: MenuGroups): void {
    this.#groups = next;
    this.#updateTriggerVisibility();
    this.refresh();
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.close();
    this.#destroyed = true;
    this.trigger.remove();
    this.dropdown.remove();
  }

  static #isModelerGroup(name: MenuGroupName): name is keyof MenuGroups {
    return name === "model" || name === "export" || name === "help";
  }

  static #isPrintable(event: KeyboardEvent): boolean {
    return (
      event.key.length === 1 &&
      /\S/.test(event.key) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    );
  }

  #entriesOf(name: MenuGroupName): readonly MenuEntry[] {
    const own = ShellMenu.#isModelerGroup(name) ? (this.#groups[name] ?? []) : [];
    const added = this.#context.shellEntries(name);
    return added.length > 0 ? [...own, ...added] : own;
  }

  #hasEntries(): boolean {
    return GROUP_ORDER.some((name) => this.#entriesOf(name).length > 0);
  }

  #updateTriggerVisibility(): void {
    this.trigger.hidden = !this.#hasEntries();
    if (this.trigger.hidden) this.close();
  }

  #render(): void {
    const active = this.#ownerDocument.activeElement;
    const focusedKey = this.#items.find((item) => item.element === active)?.key;
    const nodes: HTMLElement[] = [];
    const rendered: MenuItem[] = [];
    for (const name of GROUP_ORDER) {
      const entries = this.#entriesOf(name);
      if (entries.length === 0) continue;
      if (nodes.length > 0) nodes.push(this.#menuItems.separator());
      for (const entry of entries) {
        if (entry.kind === "radio") {
          const radio = this.#menuItems.radioGroup(entry, name);
          nodes.push(radio.element);
          rendered.push(...radio.items);
        } else {
          const chipId = `${this.#context.id}-shortcut-${rendered.length}`;
          const item = this.#menuItems.entry(entry, name, chipId);
          nodes.push(item.element);
          rendered.push(item);
        }
      }
    }
    for (const item of rendered) {
      item.element.addEventListener("click", (event) => {
        if (!item.disabled) item.activate(event);
      });
    }
    this.dropdown.replaceChildren(...nodes);
    this.#items = rendered;
    if (focusedKey !== undefined && this.isOpen()) {
      (this.#items.find((item) => item.key === focusedKey) ?? this.#items[0])?.element.focus();
    }
  }

  #focusAt(index: number): void {
    const items = this.#items;
    if (items.length === 0) return;
    items[(index + items.length) % items.length]?.element.focus();
  }

  #currentIndex(): number {
    const active = this.#ownerDocument.activeElement;
    return this.#items.findIndex((item) => item.element === active);
  }

  #typeAhead(character: string): void {
    const items = this.#items;
    const start = this.#currentIndex();
    const lower = character.toLowerCase();
    for (let step = 1; step <= items.length; step++) {
      const index = (Math.max(start, -1) + step) % items.length;
      if (items[index]?.label.toLowerCase().startsWith(lower)) {
        this.#focusAt(index);
        return;
      }
    }
  }

  readonly #onOutsidePointerDown = (event: PointerEvent): void => {
    const target = event.target as Node | null;
    if (target && (this.dropdown.contains(target) || this.trigger.contains(target))) return;
    this.close();
  };

  // The focus left the document (a click into the VS Code workbench, another iframe): from the
  // user's view a click outside, so the menu closes without moving the focus (guide §5.4).
  readonly #onWindowBlur = (): void => this.close();

  #focusTrigger(): void {
    if (!this.trigger.hidden) this.trigger.focus();
  }

  #onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
      ShellMenu.#consume(event);
      this.open("first");
    } else if (event.key === "ArrowUp") {
      ShellMenu.#consume(event);
      this.open("last");
    }
  }

  #onDropdownKeydown(event: KeyboardEvent): void {
    // Zoom and fit keys still act with the menu open; the shell's key listener runs them.
    if (KeyPress.of(event).chromeKey()) return;
    switch (event.key) {
      case "ArrowDown":
        this.#focusAt(this.#currentIndex() + 1);
        break;
      case "ArrowUp": {
        const index = this.#currentIndex();
        this.#focusAt(index < 0 ? this.#items.length - 1 : index - 1);
        break;
      }
      case "Home":
        this.#focusAt(0);
        break;
      case "End":
        this.#focusAt(this.#items.length - 1);
        break;
      case "Tab":
        // The browser's Tab runs after this handler from wherever the focus is then: from the
        // trigger it moves on to the palette instead of leaving the shell from the layer.
        this.close({ restoreFocus: true });
        return;
      case "Escape":
        // The shell's key listener closes the menu (and keeps Escape from VS Code in the IDE host).
        return;
      case "Enter":
      case " ":
      case "Delete":
      case "Backspace":
        // The entry's native click handles Enter and Space; nothing else may act on these keys.
        event.stopPropagation();
        return;
      default:
        if (!ShellMenu.#isPrintable(event)) return;
        this.#typeAhead(event.key);
    }
    ShellMenu.#consume(event);
  }

  // Keys the menu consumes stop here, in every host like the palette's: a modeler's keyboard on
  // document (Event Storming moves the selection on ↑/↓, deletes it on Delete, creates a sticky on
  // E) must never act on them, and VS Code never sees them.
  static #consume(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }
}

export interface MenuContext {
  root: HTMLElement;
  layer: HTMLElement;
  id: string;
  messages: ShellMessages;
  tooltip: TooltipController;
  groups: MenuGroups;
  /**
   * Entries the shell adds to a group, after the modeler's: the File group and the Appearance group
   * (web host), the Legend checkbox at the end of Model.
   */
  shellEntries(group: MenuGroupName): readonly MenuEntry[];
  isReadOnly(): boolean;
  /** Hands the focus to the canvas (guide §5.8); true when it got there. */
  focusCanvas(): boolean;
}

interface MenuController extends MenuHandle {
  destroy(): void;
}
