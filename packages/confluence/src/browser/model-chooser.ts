import type { CustomContentModels, ModelSummary } from "../confluence/custom-content-models.js";

export interface ModelChooserOptions {
  models: CustomContentModels;
  spaceId: string;
  /** The text a new model starts with: the notation's example. */
  exampleText: string;
  /** What choosing a model does: open it (space page) or embed it (macro settings). */
  onChoose(model: ModelSummary): void | Promise<void>;
}

/**
 * The list of a space's models and the "New" form, for the space page and the macro's settings.
 * The page brings the elements: `#models` (a list), `#new-model` (a form with `#title`), `#status`.
 */
export class ModelChooser {
  readonly #options: ModelChooserOptions;
  readonly #list = document.getElementById("models") as HTMLUListElement;
  readonly #form = document.getElementById("new-model") as HTMLFormElement;
  readonly #title = document.getElementById("title") as HTMLInputElement;
  readonly #status = document.getElementById("status") as HTMLParagraphElement;

  constructor(options: ModelChooserOptions) {
    this.#options = options;
    this.#form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#create();
    });
  }

  /** Lists the space's models as buttons that choose them. */
  async render(): Promise<void> {
    const models = await this.#options.models.list(this.#options.spaceId);
    this.#list.replaceChildren(...models.map((model) => this.#item(model)));
    this.#status.textContent = models.length === 0 ? "Nothing in this space yet." : "";
  }

  #item(model: ModelSummary): HTMLLIElement {
    const item = document.createElement("li");
    const choose = Object.assign(document.createElement("button"), {
      type: "button",
      textContent: model.title,
    });
    choose.addEventListener("click", () => void this.#options.onChoose(model));
    item.append(choose);
    return item;
  }

  async #create(): Promise<void> {
    const title = this.#title.value.trim();
    if (!title) return;
    this.#status.textContent = "Creating…";
    try {
      const { models, spaceId, exampleText, onChoose } = this.#options;
      await onChoose(await models.create(spaceId, title, exampleText));
    } catch (error) {
      this.#status.textContent = `Couldn't create it. ${String(error)}`;
    }
  }
}
