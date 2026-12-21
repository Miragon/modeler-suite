/**
 * Screen px from an inline editor's field to the first caption under it. The field's focus ring
 * reaches 4px below it (5px in high contrast), and a caption at the same layer would cover it; the
 * guide keeps the label editor's suggestions 8px from the field too.
 */
export const FIELD_TO_CAPTION_GAP = 8;

/**
 * The error line under an inline editor field: for a refused value the field turns red and a
 * caption under it says why. One look and one accessible pattern (role=alert, aria-describedby)
 * for every editor, also for keyboard and touch users who never see a tooltip.
 */
export class FieldErrorCaption {
  readonly #container: HTMLElement;
  readonly #field: HTMLInputElement | HTMLTextAreaElement;
  readonly #id: string;
  readonly #place: (caption: HTMLElement) => void;
  #caption: HTMLElement | undefined;

  constructor(
    container: HTMLElement,
    field: HTMLInputElement | HTMLTextAreaElement,
    id: string,
    place: (caption: HTMLElement) => void,
  ) {
    this.#container = container;
    this.#field = field;
    this.#id = id;
    this.#place = place;
  }

  /** The caption while shown, for hosts that lay out further captions below it. */
  get caption(): HTMLElement | undefined {
    return this.#caption;
  }

  show(message: string): void {
    if (!this.#caption) {
      this.#caption = document.createElement("div");
      this.#caption.className = "wardley-label-caption wardley-label-error";
      this.#caption.setAttribute("role", "alert");
      this.#caption.id = this.#id;
      this.#container.appendChild(this.#caption);
      this.#field.setAttribute("aria-describedby", this.#id);
    }
    this.#caption.textContent = message;
    this.#field.classList.add("wardley-label-input--error");
    this.#field.setAttribute("aria-invalid", "true");
    this.#place(this.#caption);
  }

  clear(): void {
    if (!this.#caption) return;
    this.#caption.remove();
    this.#caption = undefined;
    this.#field.classList.remove("wardley-label-input--error");
    this.#field.removeAttribute("aria-invalid");
    this.#field.removeAttribute("aria-describedby");
  }
}
