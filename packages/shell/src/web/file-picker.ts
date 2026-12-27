/** The browser's file dialog behind "Open…", "Import…", Cmd/Ctrl+O and the start screen's link. */
export class FilePicker {
  readonly #input: HTMLInputElement;
  readonly #accept: string;

  constructor(document: Document, accept: readonly string[], onPick: (file: File) => void) {
    this.#accept = accept.join(",");
    const input = document.createElement("input");
    input.type = "file";
    input.accept = this.#accept;
    input.hidden = true;
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      // The same file picked twice must fire change again.
      input.value = "";
      if (file) onPick(file);
    });
    document.body.append(input);
    this.#input = input;
  }

  /** Opens the dialog for `accept`, by default the types the picker was made for. */
  open(accept?: readonly string[]): void {
    this.#input.accept = accept === undefined ? this.#accept : accept.join(",");
    this.#input.click();
  }

  remove(): void {
    this.#input.remove();
  }
}
