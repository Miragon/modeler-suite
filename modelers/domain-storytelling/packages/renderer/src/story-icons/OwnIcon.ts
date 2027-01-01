import { ChromeElement, IdSequence } from "@miragon/modeler-diagram-js";
import type { DialogForm } from "../dialogs/index.js";
import { IconArtwork, type IconSanitizer } from "./IconArtwork.js";
import { IconName } from "./IconName.js";
import { IconFileRefusal, OwnIconFile } from "./OwnIconFile.js";

const messageIds = new IdSequence("story-icon-message");

/** What the user's own icon needs of the dialog. */
interface OwnIconHost {
  readonly sanitizer: IconSanitizer;
  takenBy(name: string): string | undefined;
  add(name: string, artwork: string): void;
}

/** "Your own icon": an SVG file, how the canvas will draw it, and its name. */
export class OwnIcon {
  readonly element: HTMLElement;
  readonly #host: OwnIconHost;
  readonly #file = ChromeElement.of("input", "story-icon-file");
  readonly #choose: HTMLButtonElement;
  readonly #preview = ChromeElement.of("span", "story-icon-preview");
  readonly #name: HTMLInputElement;
  readonly #message = ChromeElement.of("p", "story-icon-problem");
  #artwork: string | undefined;

  constructor(form: DialogForm, host: OwnIconHost) {
    this.#host = host;
    this.#file.type = "file";
    this.#file.accept = ".svg,image/svg+xml";
    this.#file.hidden = true;
    this.#file.addEventListener("change", () => void this.#read());
    this.#choose = form.button("Choose SVG file…", () => this.#file.click());
    this.#name = form.textField("");
    this.#name.addEventListener("input", () => this.#complain(undefined));
    this.#message.id = messageIds.next();
    this.#message.setAttribute("role", "alert");
    this.element = this.#section(form);
    this.#show(undefined);
  }

  /** Adds an icon the user chose; false where its name is refused, which the dialog then shows. */
  add(): boolean {
    if (this.#artwork === undefined) {
      this.#complain("Choose an SVG file first.");
      return false;
    }
    const name = new IconName(this.#name.value);
    const problem = name.problem((wanted) => this.#host.takenBy(wanted));
    if (problem !== undefined) {
      this.#name.focus();
      this.#complain(problem, this.#name);
      return false;
    }
    this.#host.add(name.text, this.#artwork);
    this.#clear();
    return true;
  }

  /** What the user chose and did not add yet is part of what Apply takes. */
  addPending(): boolean {
    return this.#artwork === undefined || this.add();
  }

  async #read(): Promise<void> {
    const [file] = this.#file.files ?? [];
    // The same file, changed on disk meanwhile, is a new choice.
    this.#file.value = "";
    if (!file) return;
    this.#clear();
    try {
      this.#show(await new OwnIconFile(file, this.#host.sanitizer).artwork());
    } catch (error) {
      if (!(error instanceof IconFileRefusal)) throw error;
      this.#complain(error.message);
      return;
    }
    this.#name.value = IconName.ofFile(file.name).text;
    this.#name.focus();
    this.#name.select();
  }

  #show(artwork: string | undefined): void {
    this.#artwork = artwork;
    if (artwork === undefined) {
      this.#preview.replaceChildren();
      return;
    }
    const { color } = getComputedStyle(this.#preview);
    const picture = new IconArtwork(artwork).picture(this.#host.sanitizer, color);
    picture.alt = "The icon as the canvas draws it";
    this.#preview.replaceChildren(picture);
  }

  #clear(): void {
    this.#show(undefined);
    this.#name.value = "";
    this.#complain(undefined);
  }

  #complain(problem: string | undefined, field?: HTMLInputElement): void {
    this.#message.textContent = problem ?? "";
    this.#message.hidden = problem === undefined;
    this.#name.toggleAttribute("aria-invalid", false);
    this.#name.removeAttribute("aria-describedby");
    field?.setAttribute("aria-invalid", "true");
    field?.setAttribute("aria-describedby", this.#message.id);
    // The form scrolls under its footer, which would hide the reason from everyone who sees it.
    if (problem !== undefined) this.#message.scrollIntoView({ block: "nearest" });
  }

  #section(form: DialogForm): HTMLElement {
    const file = ChromeElement.of("div", "story-icon-own-file");
    file.append(this.#choose, this.#file, this.#preview);
    const fields = ChromeElement.of("div", "story-icon-own-fields");
    fields.append(
      form.labelled(
        "Name",
        form.withoutSubmit(this.#name, () => this.add()),
      ),
      form.button("Add icon", () => this.add()),
    );
    const section = form.group("Your own icon", []);
    section.replaceChildren(
      section.firstElementChild!,
      file,
      fields,
      this.#message,
      ChromeElement.of(
        "p",
        "story-icon-note",
        "The canvas fills an icon with one colour, so choose one made of filled shapes, not of lines.",
      ),
    );
    return section;
  }
}
