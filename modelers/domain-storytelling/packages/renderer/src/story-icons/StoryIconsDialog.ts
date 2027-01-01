import { ChromeElement } from "@miragon/modeler-diagram-js";
import {
  DialogForm,
  type ChromeDialog,
  type ChromeDialogOptions,
  type DialogChrome,
} from "../dialogs/index.js";
import { CATEGORY_LABELS, CategoryChoice } from "./CategoryChoice.js";
import type { IconSanitizer } from "./IconArtwork.js";
import type { IconDraft } from "./IconDraft.js";
import { IconSearch } from "./IconSearch.js";
import { OwnIcon } from "./OwnIcon.js";
import { PaletteIcons } from "./PaletteIcons.js";
import type { StoryIconSet } from "./StoryIconSet.js";

/** The parts of the dialog over one draft: every change of it goes through here. */
class IconEditor {
  readonly rows: readonly HTMLElement[];
  readonly #draft: IconDraft;
  readonly #category: CategoryChoice;
  readonly #palette: PaletteIcons;
  readonly #search: IconSearch;
  readonly #own: OwnIcon;
  /** Stays in the dialog, empty at first: a region that comes with its text is not read. */
  readonly #announcer = ChromeElement.of("p", "story-icon-announcer");

  constructor(form: DialogForm, draft: IconDraft, sanitizer: IconSanitizer) {
    this.#draft = draft;
    this.#category = new CategoryChoice(draft, () => this.#show());
    this.#palette = new PaletteIcons(draft, {
      removed: (name) => this.#removeRow(name),
      announce: (text) => this.#announce(text),
    });
    this.#search = new IconSearch(form, draft, (name) => this.#toggle(name));
    this.#own = new OwnIcon(form, {
      sanitizer,
      takenBy: (name) => draft.takenBy(name),
      add: (name, artwork) => this.#addOwn(name, artwork),
    });
    this.#announcer.setAttribute("role", "status");
    this.rows = [
      this.#category.element,
      this.#palette.element,
      this.#search.element,
      this.#own.element,
      this.#announcer,
    ];
    this.#show();
  }

  /** False where the user's own icon still lacks a name the story takes. */
  isComplete(): boolean {
    return this.#own.addPending();
  }

  #show(): void {
    const category = this.#category.chosen();
    this.#palette.show(category);
    this.#search.show(category);
  }

  #toggle(name: string): void {
    const category = this.#category.chosen();
    if (this.#draft.has(category, name)) this.#remove(name);
    else {
      this.#draft.add(category, name);
      this.#followAdded(name);
    }
  }

  #addOwn(name: string, artwork: string): void {
    const category = this.#category.chosen();
    this.#draft.addOwn(category, name, artwork);
    this.#search.show(category);
    this.#followAdded(name);
  }

  #followAdded(name: string): void {
    this.#follow(`${name} added to ${CATEGORY_LABELS[this.#category.chosen()].toLowerCase()}.`);
    this.#palette.showLast();
  }

  #removeRow(name: string): void {
    const place = this.#palette.indexOf(name);
    this.#remove(name);
    if (!this.#palette.focusRemoveAt(place)) this.#category.focus();
  }

  #remove(name: string): void {
    this.#draft.remove(this.#category.chosen(), name);
    this.#follow(`${name} removed.`);
  }

  #follow(announcement: string): void {
    this.#category.showCounts();
    this.#palette.show(this.#category.chosen());
    this.#search.showPressed();
    this.#announce(announcement);
  }

  #announce(text: string): void {
    this.#announcer.textContent = text;
  }
}

/** "Icons…": the palette's actors and work objects, edited in a draft that Apply writes at once. */
export class StoryIconsDialog {
  constructor(
    private readonly chrome: DialogChrome & Pick<ChromeDialogOptions, "focusFallback">,
    private readonly icons: StoryIconSet,
  ) {}

  open(): ChromeDialog {
    const { chrome, icons } = this;
    const dialog: ChromeDialog = chrome.openDialog({
      container: chrome.container,
      title: "Icons",
      className: "story-dialog",
      focusFallback: () => chrome.focusFallback(),
      render(body) {
        const form = new DialogForm(() => dialog.close());
        const draft = icons.draft();
        const editor = new IconEditor(form, draft, icons.sanitizer());
        body.append(
          form.element(
            editor.rows,
            () => icons.apply(draft),
            () => editor.isComplete(),
          ),
        );
      },
    });
    return dialog;
  }
}
