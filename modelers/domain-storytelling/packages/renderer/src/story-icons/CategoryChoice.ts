import type { StoryIconCategory } from "@miragon/domain-storytelling-schema-model";
import { ChromeElement, IdSequence } from "@miragon/modeler-diagram-js";
import { ICON_CATEGORIES, type IconDraft } from "./IconDraft.js";

/** What the dialog calls the icons of a category. */
export const CATEGORY_LABELS: Readonly<Record<StoryIconCategory, string>> = {
  actor: "Actors",
  workObject: "Work objects",
};

const groupNames = new IdSequence("story-icon-category");

/** Which of the two lists the dialog edits, with the number of icons in each. */
export class CategoryChoice {
  readonly element = ChromeElement.of("div", "story-icon-categories");
  readonly #draft: IconDraft;
  readonly #counts = new Map<StoryIconCategory, HTMLElement>();
  #chosen: StoryIconCategory = "actor";

  constructor(draft: IconDraft, onChoose: () => void) {
    this.#draft = draft;
    this.element.setAttribute("role", "radiogroup");
    this.element.setAttribute("aria-label", "Icons for");
    const groupName = groupNames.next();
    for (const category of ICON_CATEGORIES) {
      const radio = ChromeElement.of("input", "story-icon-radio");
      radio.type = "radio";
      radio.name = groupName;
      radio.value = category;
      radio.checked = category === this.#chosen;
      radio.autofocus = radio.checked;
      radio.addEventListener("change", () => {
        this.#chosen = category;
        onChoose();
      });
      const count = ChromeElement.of("span", "story-icon-count");
      this.#counts.set(category, count);
      const choice = ChromeElement.of("label", "story-icon-category");
      choice.append(radio, CATEGORY_LABELS[category], " ", count);
      this.element.append(choice);
    }
    this.showCounts();
  }

  chosen(): StoryIconCategory {
    return this.#chosen;
  }

  showCounts(): void {
    for (const [category, count] of this.#counts)
      count.textContent = String(this.#draft.icons(category).length);
  }

  focus(): void {
    this.element.querySelector<HTMLInputElement>("input:checked")?.focus();
  }
}
