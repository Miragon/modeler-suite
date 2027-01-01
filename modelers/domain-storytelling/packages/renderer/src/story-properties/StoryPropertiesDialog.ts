import {
  NewDomainStory,
  STORY_SCOPE_FIELDS,
  type StoryScopeField,
} from "@miragon/domain-storytelling-schema-model";
import {
  DialogForm,
  type ChromeDialog,
  type ChromeDialogOptions,
  type DialogChoiceGroup,
  type DialogControl,
  type DialogChrome,
} from "../dialogs/index.js";
import type { StoryProperties } from "./story-properties.js";
import type StoryPropertiesModeling from "./StoryPropertiesModeling.js";

/**
 * A control over a stored value. A control may not show the value as the file holds it (a field of
 * one line drops line breaks, a text area turns CR LF into LF), so a control nobody changed gives
 * back the stored value, not what it shows.
 */
class StoredValue<Stored extends string | undefined> {
  readonly #control: DialogControl;
  readonly #stored: Stored;
  readonly #shown: string;

  constructor(control: DialogControl, stored: Stored) {
    this.#control = control;
    this.#stored = stored;
    this.#shown = control.value;
  }

  entered(read: (value: string) => Stored): Stored {
    const { value } = this.#control;
    return value === this.#shown ? this.#stored : read(value);
  }
}

/** The fields of the dialog: the title, the description and one select per scope field. */
class StoryPropertiesFields {
  readonly rows: readonly HTMLElement[];
  readonly #title: StoredValue<string>;
  readonly #description: StoredValue<string>;
  readonly #scope: readonly (readonly [StoryScopeField, StoredValue<string | undefined>])[];

  constructor(form: DialogForm, stored: StoryProperties) {
    const title = form.textField(NewDomainStory.oneLineTitle(stored.title));
    title.autofocus = true;
    const description = form.textArea(stored.description);
    const selects = STORY_SCOPE_FIELDS.map((field) => {
      const value = stored.scope[field.name];
      const select = form.select(StoryPropertiesFields.#choices(field, value), value ?? "");
      return { field, select, value };
    });
    this.#title = new StoredValue(title, stored.title);
    this.#description = new StoredValue(description, stored.description);
    this.#scope = selects.map(({ field, select, value }) => [
      field,
      new StoredValue<string | undefined>(select, value),
    ]);
    this.rows = [
      form.labelled("Title", title),
      form.labelled("Description", description),
      form.group(
        "Scope",
        selects.map(({ field, select }) => form.labelled(field.label, select)),
      ),
    ];
  }

  entered(): StoryProperties {
    return {
      title: this.#title.entered((title) => NewDomainStory.oneLineTitle(title)),
      description: this.#description.entered((description) => description.trim()),
      scope: Object.fromEntries(
        this.#scope.map(([field, value]) => [
          field.name,
          value.entered((choice) => choice || undefined),
        ]),
      ),
    };
  }

  /** A value of the file that the editor does not know stays a choice, by the file's own word. */
  static #choices(field: StoryScopeField, stored: string | undefined): DialogChoiceGroup[] {
    const groups: DialogChoiceGroup[] = [
      { choices: [{ value: "", label: "None" }] },
      ...field.groups,
    ];
    const isKnown = groups.some(({ choices }) => choices.some(({ value }) => value === stored));
    if (stored === undefined || isKnown) return groups;
    return [...groups, { choices: [{ value: stored, label: stored }] }];
  }
}

/** "Story properties…": the story's title, description and scope, applied as one undo step. */
export class StoryPropertiesDialog {
  constructor(
    private readonly chrome: DialogChrome & Pick<ChromeDialogOptions, "focusFallback">,
    private readonly modeling: StoryPropertiesModeling,
  ) {}

  open(): ChromeDialog {
    const { chrome, modeling } = this;
    const dialog: ChromeDialog = chrome.openDialog({
      container: chrome.container,
      title: "Story properties",
      className: "story-dialog",
      focusFallback: () => chrome.focusFallback(),
      render(body) {
        const form = new DialogForm(() => dialog.close());
        const fields = new StoryPropertiesFields(form, modeling.read());
        body.append(form.element(fields.rows, () => modeling.update(fields.entered())));
      },
    });
    return dialog;
  }
}
