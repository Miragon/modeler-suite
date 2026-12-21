/*
 * The form parts of the modeler's dialogs and its inspector (guide §8: fields, buttons, errors),
 * plain DOM. The look is in `forms.css`, on the renderer's own classes: the dialogs live in the
 * shell's dialog and the inspector in the shell's panel, outside the canvas container.
 */
import { PadIcon } from "../draw/index.js";
import "./forms.css";

/** Ids unique in the page, for `aria-labelledby` and `aria-describedby`. */
class PageIds {
  #last = 0;

  next(prefix: string): string {
    this.#last += 1;
    return `${prefix}-${this.#last}`;
  }
}

const pageIds = new PageIds();

/** The form parts of one document. */
export class Forms {
  readonly #owner: Document;

  constructor(owner: Document) {
    this.#owner = owner;
  }

  /** An id unique in the page, for `aria-labelledby` and `aria-describedby`. */
  static uniqueId(prefix: string): string {
    return pageIds.next(prefix);
  }

  node<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    ...children: readonly (Node | string)[]
  ): HTMLElementTagNameMap[K] {
    const created = this.#owner.createElement(tag);
    if (className) created.className = className;
    created.append(...children);
    return created;
  }

  button(
    label: string,
    variant: ButtonVariant,
    onClick: (event: MouseEvent) => void,
  ): HTMLButtonElement {
    const created = this.node("button", "c4-button", label);
    created.type = "button";
    created.dataset.variant = variant;
    created.addEventListener("click", onClick);
    return created;
  }

  /** A destructive action as a ghost (guide §8): Lucide `trash-2` in the danger role, then the label. */
  destructiveGhostButton(label: string, onClick: (event: MouseEvent) => void): HTMLButtonElement {
    const created = this.button(label, "ghost", onClick);
    created.dataset.danger = "";
    created.insertAdjacentHTML("afterbegin", new PadIcon("trash-2").svg());
    return created;
  }

  /** A labelled input or text area with the guide's error pattern (`aria-invalid`, a message). */
  textField(options: TextFieldOptions): TextField {
    const root = this.node("label", "c4-field");
    const label = this.node("span", "c4-field-label", options.label);
    const control = options.multiline
      ? this.node("textarea", "c4-field-control")
      : this.node("input", "c4-field-control");
    if (control instanceof HTMLInputElement) control.type = "text";
    else control.rows = 3;
    control.value = options.value;
    control.dataset.field = options.name;
    control.spellcheck = false;
    if (options.placeholder) control.placeholder = options.placeholder;
    root.append(label, control);
    if (options.readOnlyReason) {
      control.readOnly = true;
      const note = this.node("span", "c4-field-note", options.readOnlyReason);
      note.id = Forms.uniqueId("c4-field-note");
      control.setAttribute("aria-describedby", note.id);
      root.append(note);
    }
    let error: HTMLElement | undefined;
    const errorNode = () => this.node("span", "c4-field-error");
    return {
      root,
      control,
      showError(message) {
        if (!error) {
          error = errorNode();
          error.id = Forms.uniqueId("c4-field-error");
          error.setAttribute("role", "alert");
          root.append(error);
        }
        error.textContent = message;
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-describedby", error.id);
      },
      clearError() {
        if (!error) return;
        error.remove();
        error = undefined;
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-describedby");
      },
    };
  }

  /** A read-only value with its label, as the inspector's Type and the view's key. */
  valueRow(label: string, value: string): HTMLElement {
    const root = this.node("div", "c4-field");
    root.append(
      this.node("span", "c4-field-label", label),
      this.node("span", "c4-field-value", value),
    );
    return root;
  }
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface TextField {
  readonly root: HTMLElement;
  readonly control: HTMLInputElement | HTMLTextAreaElement;
  showError(message: string): void;
  clearError(): void;
}

export interface TextFieldOptions {
  readonly label: string;
  readonly value: string;
  readonly multiline?: boolean;
  readonly placeholder?: string;
  /** Why the value cannot be edited here; the field shows it and stays read-only. */
  readonly readOnlyReason?: string | undefined;
  /** `data-field` on the control, for focus restore and tests. */
  readonly name: string;
}
