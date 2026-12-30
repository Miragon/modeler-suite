import type { CollaborativeDomainStoryModeler } from "../../../src/index.js";
import type { TestDialogChrome } from "./dialog-chrome.js";

const TRIANGLE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 3 2 21h20z"/></svg>';

/** The "Icons…" dialog of a modeler, as a user reads and works it. */
export class IconsDialog {
  constructor(private readonly chrome: TestDialogChrome) {}

  get body(): HTMLElement {
    const [body] = this.chrome.open();
    if (!body) throw new Error("no dialog is open");
    return body;
  }

  choose(category: "actor" | "workObject"): void {
    this.body.querySelector<HTMLInputElement>(`input[type="radio"][value="${category}"]`)!.click();
  }

  /** The names in the palette's list, in their order. */
  rows(): string[] {
    return [...this.body.querySelectorAll(".story-icon-row .story-icon-name")].map(
      ({ textContent }) => textContent,
    );
  }

  button(label: string): HTMLButtonElement {
    const found = [...this.body.querySelectorAll("button")].find(
      (button) => (button.getAttribute("aria-label") ?? button.textContent) === label,
    );
    if (!found) throw new Error(`the dialog has no button ${label}`);
    return found;
  }

  search(query: string): void {
    const field = this.chrome.control<HTMLInputElement>("Add icons");
    field.value = query;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** The icons a search found, and whether each is in the palette. */
  offers(): Record<string, boolean> {
    return Object.fromEntries(
      [...this.body.querySelectorAll<HTMLButtonElement>(".story-icon-offer")].map((offer) => [
        offer.textContent,
        offer.getAttribute("aria-pressed") === "true",
      ]),
    );
  }

  /** What the live regions say. */
  said(): string[] {
    return [...this.body.querySelectorAll('[role="status"]')].map(({ textContent }) => textContent);
  }

  problem(): string {
    return this.body.querySelector('[role="alert"]')!.textContent;
  }

  static svgFile(name: string, source = TRIANGLE, type = "image/svg+xml"): File {
    return new File([source], name, { type });
  }

  /** Chooses a file as the browser's file dialog hands it over, and waits until it was read. */
  async chooseFile(file: File): Promise<void> {
    const input = this.body.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    const before = this.problem();
    for (let turn = 0; turn < 50 && !this.preview() && this.problem() === before; turn += 1)
      await new Promise((resolve) => setTimeout(resolve, 10));
  }

  preview(): HTMLImageElement | null {
    return this.body.querySelector("img");
  }

  /** The palette's entries that create an element, by their accessible names. */
  static paletteOf(modeler: CollaborativeDomainStoryModeler): (string | null)[] {
    return [
      ...modeler.diagram.container.querySelectorAll(
        ".djs-palette :is([data-group='actor'], [data-group='workObject']) .entry",
      ),
    ].map((entry) => entry.getAttribute("aria-label"));
  }
}
