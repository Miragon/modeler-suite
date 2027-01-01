import type { StoryIconCategory } from "@miragon/domain-storytelling-schema-model";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import type { DialogForm } from "../dialogs/index.js";
import { IconArtwork } from "./IconArtwork.js";
import type { IconDraft, OfferedIcon } from "./IconDraft.js";

/** Every icon there is to offer, narrowed by a search; each one is in the palette or not. */
export class IconSearch {
  readonly element = ChromeElement.of("div", "story-icon-section");
  readonly #field: HTMLInputElement;
  readonly #count = ChromeElement.of("p", "story-icon-note");
  readonly #results = ChromeElement.of("div", "story-icon-results");
  readonly #draft: IconDraft;
  readonly #onToggle: (name: string) => void;
  #category: StoryIconCategory = "actor";

  constructor(form: DialogForm, draft: IconDraft, onToggle: (name: string) => void) {
    this.#draft = draft;
    this.#onToggle = onToggle;
    this.#field = form.textField("");
    this.#field.type = "search";
    this.#field.placeholder = "Truck, invoice, bank…";
    this.#field.addEventListener("input", () => this.show(this.#category));
    this.#count.setAttribute("role", "status");
    this.#results.setAttribute("role", "group");
    this.#results.setAttribute("aria-label", "Icons to add");
    this.element.append(
      form.labelled("Add icons", form.withoutSubmit(this.#field)),
      this.#count,
      this.#results,
    );
  }

  show(category: StoryIconCategory): void {
    this.#category = category;
    const found = this.#draft.search(category, this.#field.value);
    this.#results.replaceChildren(...found.map((icon) => this.#toggle(icon)));
    this.#results.scrollTop = 0;
    const count = this.#countText(found.length);
    if (this.#count.textContent !== count) this.#count.textContent = count;
  }

  /** Shows which icons are in the palette, on the buttons that are there, so the focus stays. */
  showPressed(): void {
    for (const button of this.#results.querySelectorAll<HTMLButtonElement>("button"))
      this.#press(button, button.value);
  }

  #countText(count: number): string {
    const query = this.#field.value.trim();
    if (query === "") return `${count} icons`;
    if (count === 0) return `No icon matches “${query}”. Add your own below.`;
    return count === 1 ? "1 icon matches" : `${count} icons match`;
  }

  #toggle({ name, artwork }: OfferedIcon): HTMLButtonElement {
    const button = ChromeElement.of("button", "story-icon-offer");
    button.type = "button";
    button.value = name;
    button.append(
      new IconArtwork(artwork).glyph(),
      ChromeElement.of("span", "story-icon-name", name),
    );
    button.addEventListener("click", () => this.#onToggle(name));
    this.#press(button, name);
    return button;
  }

  #press(button: HTMLButtonElement, name: string): void {
    button.setAttribute("aria-pressed", String(this.#draft.has(this.#category, name)));
  }
}
