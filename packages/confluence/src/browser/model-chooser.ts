import type { ConfluenceNotation, ModelPictures } from "../core/index.js";
import type { CustomContentModels, ModelSummary } from "../confluence/index.js";
import { updatedLabel } from "./updated-label.js";

export interface ModelChooserOptions {
  /** Where the chooser renders its search, its list and its "New" form. */
  root: HTMLElement;
  notation: ConfluenceNotation;
  models: CustomContentModels;
  spaceId: string;
  /** The icon the app shows for the notation, beside a model without a picture. */
  iconUrl: string;
  /** Where a model keeps its picture: the list shows it small, once it has loaded. */
  picturesOf?: ((model: ModelSummary) => ModelPictures) | undefined;
  /** What choosing a model does: embed it (macro settings). */
  onChoose(model: ModelSummary): void | Promise<void>;
}

/**
 * One notation's models in a space to choose from, for the macro's settings: a search, the models
 * with their pictures, newest first, and a form for a new one.
 */
export class ModelChooser {
  readonly #options: ModelChooserOptions;
  readonly #list = Object.assign(document.createElement("ul"), { className: "choices" });
  readonly #status = Object.assign(document.createElement("p"), { className: "status" });
  #models: ModelSummary[] = [];
  #query = "";

  constructor(options: ModelChooserOptions) {
    this.#options = options;
    this.#status.setAttribute("role", "status");
    options.root.replaceChildren(this.#search(), this.#status, this.#list, this.#newForm());
  }

  /** Lists the space's models, newest first, and loads their pictures one by one. */
  async render(): Promise<void> {
    const { models, spaceId } = this.#options;
    this.#models = (await models.list(spaceId)).sort(
      (left, right) => (right.updatedAt?.getTime() ?? 0) - (left.updatedAt?.getTime() ?? 0),
    );
    this.#show();
  }

  #search(): HTMLInputElement {
    const search = Object.assign(document.createElement("input"), {
      type: "search",
      placeholder: `Search ${this.#options.notation.collectionName}`,
    });
    search.setAttribute("aria-label", search.placeholder);
    search.addEventListener("input", () => {
      this.#query = search.value.trim().toLowerCase();
      this.#show();
    });
    return search;
  }

  #show(): void {
    const shown = this.#models.filter((model) => model.title.toLowerCase().includes(this.#query));
    this.#list.replaceChildren(...shown.map((model) => this.#item(model)));
    this.#status.textContent =
      this.#models.length === 0
        ? "Nothing in this space yet."
        : shown.length === 0
          ? "No model matches."
          : "";
  }

  #item(model: ModelSummary): HTMLLIElement {
    const item = document.createElement("li");
    const choose = Object.assign(document.createElement("button"), {
      type: "button",
      className: "choice",
    });
    const thumb = Object.assign(document.createElement("span"), { className: "thumb" });
    thumb.append(
      Object.assign(document.createElement("img"), {
        src: this.#options.iconUrl,
        alt: "",
        className: "icon",
      }),
    );
    const text = Object.assign(document.createElement("span"), { className: "text" });
    text.append(
      Object.assign(document.createElement("b"), { textContent: model.title }),
      Object.assign(document.createElement("small"), {
        textContent: [updatedLabel(model.updatedAt), `version ${model.version.number}`]
          .filter(Boolean)
          .join(" · "),
      }),
    );
    choose.append(thumb, text);
    choose.addEventListener("click", () => void this.#options.onChoose(model));
    item.append(choose);
    void this.#loadPicture(model, thumb);
    return item;
  }

  /** A picture that does not load leaves the notation's icon in place. */
  async #loadPicture(model: ModelSummary, thumb: HTMLElement): Promise<void> {
    const picture = await this.#options
      .picturesOf?.(model)
      .download()
      .catch(() => undefined);
    if (!picture) return;
    thumb.replaceChildren(
      Object.assign(document.createElement("img"), { src: picture.dataUrl(), alt: "" }),
    );
  }

  #newForm(): HTMLDetailsElement {
    const { notation } = this.#options;
    const details = Object.assign(document.createElement("details"), { className: "new" });
    details.append(
      Object.assign(document.createElement("summary"), { textContent: `+ New ${notation.name}` }),
    );
    const form = Object.assign(document.createElement("form"), { className: "new-model" });
    const title = Object.assign(document.createElement("input"), {
      placeholder: "Title",
      required: true,
    });
    title.setAttribute("aria-label", `Title of the new ${notation.name}`);
    const create = Object.assign(document.createElement("button"), {
      type: "submit",
      className: "primary",
      textContent: "Create",
    });
    form.append(title, create);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#create(title.value.trim());
    });
    details.append(form);
    return details;
  }

  async #create(title: string): Promise<void> {
    if (!title) return;
    this.#status.textContent = "Creating…";
    try {
      const { models, spaceId, notation, onChoose } = this.#options;
      await onChoose(await models.create(spaceId, title, notation.exampleText));
    } catch (error) {
      this.#status.textContent = `Couldn't create it. ${String(error)}`;
    }
  }
}
