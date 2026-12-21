import { DEFAULT_MAP_TITLE } from "@miragon/wardley-schema-model";
import { ChromeElement, randomIdSuffix } from "@miragon/modeler-diagram-js";
import type { Modeler } from "../viewer/index.js";
import { isImeCompositionKey } from "../label-editing/index.js";
import { READ_ONLY_CHANGED } from "../read-only/index.js";
import { createMapDialog, dialogButton, type DialogChrome, type MapDialog } from "./dialog.js";

export type TitleDialogChrome = DialogChrome;
export type TitleDialog = MapDialog;

/**
 * The "Map title…" dialog of the Model group: guide §5.4 keeps form fields out of the menu, so the
 * entry opens a dialog (§8) with the title field, Cancel and Apply. Enter applies, Escape and
 * Cancel keep the title; an unchanged title writes nothing, so the map's history gets no empty
 * step. A canvas that turns read-only closes it without writing, as it locks the entry.
 */
export function createTitleDialog(chrome: TitleDialogChrome, modeler: Modeler): TitleDialog {
  const dialog = new MapTitleDialog(chrome, modeler);
  // A plain handle, as before the dialog was a class: its functions work taken off the object.
  return {
    open: () => dialog.open(),
    isOpen: () => dialog.isOpen(),
    close: () => dialog.close(),
    destroy: () => dialog.destroy(),
  };
}

class MapTitleDialog implements TitleDialog {
  readonly #modeler: Modeler;
  readonly #field = MapTitleDialog.#titleField();
  readonly #dialog: MapDialog;

  constructor(chrome: TitleDialogChrome, modeler: Modeler) {
    this.#modeler = modeler;
    this.#dialog = createMapDialog(chrome, {
      className: "wardley-title-dialog",
      title: "Map title",
      beforeOpen: () => {
        this.#field.value = this.#currentTitle();
      },
      afterOpen: () => {
        this.#field.select();
      },
      content: (close) => [this.#form(close)],
    });
    modeler.on(READ_ONLY_CHANGED, this.#onReadOnly);
  }

  open(): void {
    this.#dialog.open();
  }

  isOpen(): boolean {
    return this.#dialog.isOpen();
  }

  close(): void {
    this.#dialog.close();
  }

  destroy(): void {
    this.#modeler.off(READ_ONLY_CHANGED, this.#onReadOnly);
    this.#dialog.destroy();
  }

  readonly #onReadOnly = (event: unknown): void => {
    if ((event as { readOnly?: boolean }).readOnly) this.#dialog.close();
  };

  #currentTitle(): string {
    return this.#modeler.exportMap().config.title ?? DEFAULT_MAP_TITLE;
  }

  #form(close: () => void): HTMLFormElement {
    const field = this.#field;
    const form = ChromeElement.of("form", "wardley-dialog-form");
    form.noValidate = true;
    const body = ChromeElement.of("div", "wardley-dialog-body");
    const wrapper = ChromeElement.of("div", "wardley-field");
    const label = ChromeElement.of("label", "wardley-field-label", "Title");
    label.htmlFor = field.id;
    wrapper.append(label, field);
    body.append(wrapper);
    const footer = ChromeElement.of("div", "wardley-dialog-footer");
    const cancel = dialogButton("Cancel", "secondary");
    cancel.addEventListener("click", close);
    const apply = dialogButton("Apply", "primary");
    apply.type = "submit";
    footer.append(cancel, apply);
    form.append(body, footer);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = field.value.replace(/\s+/g, " ").trim() || DEFAULT_MAP_TITLE;
      close();
      if (title !== this.#currentTitle()) this.#modeler.setTitle(title);
    });
    return form;
  }

  static #titleField(): HTMLInputElement {
    const field = ChromeElement.of("input", "wardley-field-input");
    field.id = `wardley-title-field-${randomIdSuffix()}`;
    field.type = "text";
    field.autocomplete = "off";
    field.spellcheck = false;
    field.maxLength = 120;
    // showModal() focuses the first focusable element, which would be the header's Close button.
    field.autofocus = true;
    // The form submits on the browser's Enter and the dialog closes on its Escape; while an input
    // method composes, these keys confirm or cancel its candidate instead.
    field.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === "Escape") && isImeCompositionKey(event)) {
        event.preventDefault();
      }
    });
    return field;
  }
}
