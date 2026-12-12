import type { CustomContentModels, ModelSummary } from "../confluence/index.js";

export interface ModelChooserOptions {
  /** Where the chooser renders its "New" form, its status line and its list. */
  root: HTMLElement;
  models: CustomContentModels;
  spaceId: string;
  /** What a model of the notation is called, such as "Event Storming board". */
  modelName: string;
  /** The text a new model starts with: the notation's example. */
  exampleText: string;
  /** What choosing a model does: open it (space page) or embed it (macro settings). */
  onChoose(model: ModelSummary): void | Promise<void>;
}

/**
 * One notation's models in a space and the "New" form, for the space page and the macro's settings.
 */
export class ModelChooser {
  readonly #options: ModelChooserOptions;
  readonly #list = document.createElement("ul");
  readonly #title = Object.assign(document.createElement("input"), {
    name: "title",
    placeholder: "Title",
    required: true,
  });
  readonly #status = Object.assign(document.createElement("p"), { className: "status" });

  constructor(options: ModelChooserOptions) {
    this.#options = options;
    this.#list.className = "models";
    this.#status.setAttribute("role", "status");
    options.root.replaceChildren(this.#form(), this.#status, this.#list);
  }

  /** Lists the space's models as buttons that choose them. */
  async render(): Promise<void> {
    const models = await this.#options.models.list(this.#options.spaceId);
    this.#list.replaceChildren(...models.map((model) => this.#item(model)));
    this.#status.textContent = models.length === 0 ? "Nothing in this space yet." : "";
  }

  #form(): HTMLFormElement {
    const form = Object.assign(document.createElement("form"), { className: "new-model" });
    this.#title.id = `title-${this.#options.models.type.moduleKey}`;
    const label = Object.assign(document.createElement("label"), {
      htmlFor: this.#title.id,
      textContent: `New ${this.#options.modelName}`,
    });
    const create = Object.assign(document.createElement("button"), {
      type: "submit",
      textContent: "Create",
    });
    form.append(label, this.#title, create);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#create();
    });
    return form;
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
