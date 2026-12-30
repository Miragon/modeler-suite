import type { StoryIconCategory } from "@miragon/domain-storytelling-schema-model";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import { ROW_ICONS } from "./icon-dialog-icons.js";
import { IconArtwork } from "./IconArtwork.js";
import type { IconDraft, OfferedIcon } from "./IconDraft.js";

type RowAction = keyof typeof ROW_ICONS;

/** What the list tells the dialog. */
interface PaletteIconsListener {
  /** An icon left the list; the focus has to go on. */
  removed(name: string): void;
  announce(text: string): void;
}

/** The icons of one category in the palette's order: move one up or down, take one out. */
export class PaletteIcons {
  readonly element = ChromeElement.of("div", "story-icon-section");
  readonly #list = ChromeElement.of("ul", "story-icon-list");
  readonly #draft: IconDraft;
  readonly #listener: PaletteIconsListener;
  #category: StoryIconCategory = "actor";

  constructor(draft: IconDraft, listener: PaletteIconsListener) {
    this.#draft = draft;
    this.#listener = listener;
    this.#list.setAttribute("aria-label", "In the palette");
    this.element.append(
      ChromeElement.of("h3", "story-dialog-heading", "In the palette"),
      this.#list,
      ChromeElement.of(
        "p",
        "story-icon-note",
        "Icons in use stay on the canvas when you remove them here.",
      ),
    );
  }

  show(category: StoryIconCategory): void {
    const scrolled = category === this.#category ? this.#list.scrollTop : 0;
    this.#category = category;
    const icons = this.#draft.icons(category);
    this.#list.replaceChildren(
      ...(icons.length === 0
        ? [ChromeElement.of("li", "story-icon-note", "No icons yet. Add some below.")]
        : icons.map((icon, index) => this.#row(icon, index, icons.length))),
    );
    this.#list.scrollTop = scrolled;
  }

  /** Scrolls the list, and nothing around it, to an icon that was added at its end. */
  showLast(): void {
    this.#list.scrollTop = this.#list.scrollHeight;
  }

  /** The button to remove the icon at this place, or the last one's; false where the list is empty. */
  focusRemoveAt(index: number): boolean {
    const buttons = this.#list.querySelectorAll<HTMLButtonElement>('[data-row-action="remove"]');
    const button = buttons[Math.min(index, buttons.length - 1)];
    button?.focus();
    return button !== undefined;
  }

  indexOf(name: string): number {
    return this.#draft.icons(this.#category).findIndex((icon) => icon.name === name);
  }

  #row({ name, artwork }: OfferedIcon, index: number, count: number): HTMLElement {
    const row = ChromeElement.of("li", "story-icon-row");
    const buttons = ChromeElement.of("span", "story-icon-row-buttons");
    buttons.append(
      this.#button(name, "up", `Move ${name} up`, index === 0),
      this.#button(name, "down", `Move ${name} down`, index === count - 1),
      this.#button(name, "remove", `Remove ${name}`, false),
    );
    row.append(
      new IconArtwork(artwork).glyph(),
      ChromeElement.of("span", "story-icon-name", name),
      ...(this.#draft.isUsed(this.#category, name)
        ? [ChromeElement.of("span", "story-icon-used", "In use")]
        : []),
      buttons,
    );
    return row;
  }

  /** A button at the end of its way stays focusable, so the keyboard keeps its place. */
  #button(name: string, action: RowAction, label: string, isDisabled: boolean): HTMLButtonElement {
    const button = ChromeElement.of("button", "story-icon-button");
    button.type = "button";
    button.dataset["rowAction"] = action;
    button.setAttribute("aria-label", label);
    button.title = label;
    if (isDisabled) button.setAttribute("aria-disabled", "true");
    button.innerHTML = ROW_ICONS[action];
    button.addEventListener("click", () => {
      if (isDisabled) return;
      if (action === "remove") this.#listener.removed(name);
      else this.#move(name, action);
    });
    return button;
  }

  #move(name: string, action: "up" | "down"): void {
    this.#draft.move(this.#category, name, action === "up" ? -1 : 1);
    this.show(this.#category);
    const place = this.indexOf(name);
    const rows = [...this.#list.children];
    rows[place]?.querySelector<HTMLElement>(`[data-row-action="${action}"]`)?.focus();
    this.#listener.announce(`${name} is now ${place + 1} of ${rows.length}.`);
  }
}
