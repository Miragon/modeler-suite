import { ChromeElement, IdSequence } from "@miragon/modeler-diagram-js";

/** What a dialog of guide §8 takes to open: the shell's `ShellDialogOptions`, structurally. */
export interface ChromeDialogOptions {
  readonly container: HTMLElement;
  readonly title: string;
  readonly className: string;
  render(body: HTMLElement): void;
  onClose?(): void;
  focusFallback?(): void;
}

/** An open dialog: the shell's `ShellDialog`, structurally. */
export interface ChromeDialog {
  isOpen(): boolean;
  close(): void;
}

/** Where the dialogs open: the shell's root, or the modeler's element in a host without one. */
export interface DialogChrome {
  readonly container: HTMLElement;
  openDialog(options: ChromeDialogOptions): ChromeDialog;
  /** Where the focus goes when the dialog closes and its opener is gone: the canvas. */
  focusFallback?(): void;
}

const fieldIds = new IdSequence("bmc-dialog-field");

/**
 * The form of a dialog (guide §8): its labelled fields, and Cancel and Apply, which close it.
 */
export class DialogForm {
  constructor(private readonly close: () => void) {}

  labelled(label: string, control: HTMLInputElement): HTMLElement {
    control.id = fieldIds.next();
    const row = ChromeElement.of("div", "bmc-dialog-row");
    const caption = ChromeElement.of("label", "bmc-dialog-label", label);
    caption.htmlFor = control.id;
    row.append(caption, control);
    return row;
  }

  textField(value: string | undefined): HTMLInputElement {
    const field = ChromeElement.of("input", "bmc-dialog-input");
    field.type = "text";
    field.autocomplete = "off";
    field.value = value ?? "";
    return field;
  }

  /** Enter applies, Escape and Cancel close. */
  element(fields: HTMLElement[], apply: () => void): HTMLFormElement {
    const form = ChromeElement.of("form", "bmc-dialog-form");
    form.noValidate = true;
    const footer = ChromeElement.of("div", "bmc-dialog-footer");
    const cancel = ChromeElement.of("button", "bmc-dialog-button", "Cancel");
    cancel.type = "button";
    cancel.dataset.variant = "secondary";
    cancel.addEventListener("click", this.close);
    const submit = ChromeElement.of("button", "bmc-dialog-button", "Apply");
    submit.type = "submit";
    submit.dataset.variant = "primary";
    footer.append(cancel, submit);
    form.append(...fields, footer);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.close();
      apply();
    });
    return form;
  }
}
