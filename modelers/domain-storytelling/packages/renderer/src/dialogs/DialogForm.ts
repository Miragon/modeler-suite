import { ChromeElement, IdSequence } from "@miragon/modeler-diagram-js";

export type DialogControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface DialogChoice {
  readonly value: string;
  readonly label: string;
}

/** Choices of a select, under a heading where they have a `label`. */
export interface DialogChoiceGroup {
  readonly label?: string;
  readonly choices: readonly DialogChoice[];
}

const fieldIds = new IdSequence("story-dialog-field");

/** The form of a dialog (guide §8): its labelled fields, and Cancel and Apply, which close it. */
export class DialogForm {
  /** Enough lines to show that a text takes more than one. */
  static readonly #TEXT_AREA_ROWS = 4;

  constructor(private readonly close: () => void) {}

  textField(value: string): HTMLInputElement {
    const field = ChromeElement.of("input", "story-dialog-control");
    field.type = "text";
    field.autocomplete = "off";
    field.value = value;
    return field;
  }

  textArea(value: string): HTMLTextAreaElement {
    const field = ChromeElement.of("textarea", "story-dialog-control");
    field.rows = DialogForm.#TEXT_AREA_ROWS;
    field.value = value;
    return field;
  }

  select(groups: readonly DialogChoiceGroup[], value: string): HTMLSelectElement {
    const field = ChromeElement.of("select", "story-dialog-control");
    for (const { label, choices } of groups) {
      const options = choices.map((choice) => new Option(choice.label, choice.value));
      if (label === undefined) {
        field.append(...options);
      } else {
        const group = ChromeElement.of("optgroup", "");
        group.label = label;
        group.append(...options);
        field.append(group);
      }
    }
    field.value = value;
    return field;
  }

  labelled(label: string, control: DialogControl): HTMLElement {
    control.id = fieldIds.next();
    const row = ChromeElement.of("div", "story-dialog-row");
    const caption = ChromeElement.of("label", "story-dialog-label", label);
    caption.htmlFor = control.id;
    row.append(caption, control);
    return row;
  }

  /** Fields that belong together, side by side where there is room, under a heading. */
  group(title: string, rows: readonly HTMLElement[]): HTMLElement {
    const group = ChromeElement.of("fieldset", "story-dialog-group");
    const columns = ChromeElement.of("div", "story-dialog-columns");
    columns.append(...rows);
    group.append(ChromeElement.of("legend", "story-dialog-heading", title), columns);
    return group;
  }

  /** A field whose Enter does something of its own, or nothing, instead of applying the form. */
  withoutSubmit(field: HTMLInputElement, onEnter: () => void = () => undefined): HTMLInputElement {
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      onEnter();
    });
    return field;
  }

  /** A secondary button among the fields. */
  button(label: string, onPress: () => void): HTMLButtonElement {
    const button = DialogForm.#button(label, "button", "secondary");
    button.addEventListener("click", onPress);
    return button;
  }

  /**
   * Enter in a field of one line applies, Escape and Cancel close. The form stays open while it is
   * not complete.
   */
  element(
    rows: readonly HTMLElement[],
    apply: () => void,
    isComplete: () => boolean = () => true,
  ): HTMLFormElement {
    const form = ChromeElement.of("form", "story-dialog-form");
    form.noValidate = true;
    const cancel = this.button("Cancel", this.close);
    const footer = ChromeElement.of("div", "story-dialog-footer");
    footer.append(cancel, DialogForm.#button("Apply", "submit", "primary"));
    form.append(...rows, footer);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isComplete()) return;
      this.close();
      apply();
    });
    return form;
  }

  static #button(
    label: string,
    type: "button" | "submit",
    variant: "primary" | "secondary",
  ): HTMLButtonElement {
    const button = ChromeElement.of("button", "story-dialog-button", label);
    button.type = type;
    button.dataset["variant"] = variant;
    return button;
  }
}
