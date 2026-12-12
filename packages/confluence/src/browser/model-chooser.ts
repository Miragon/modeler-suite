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
export async function renderModelChooser(options: ModelChooserOptions): Promise<void> {
  const { models, spaceId, onChoose } = options;
  const list = document.getElementById("models") as HTMLUListElement;
  const form = document.getElementById("new-model") as HTMLFormElement;
  const titleInput = document.getElementById("title") as HTMLInputElement;
  const status = document.getElementById("status") as HTMLParagraphElement;

  const results = await models.list(spaceId);
  list.replaceChildren(
    ...results.map((model) => {
      const item = document.createElement("li");
      const choose = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: model.title,
      });
      choose.addEventListener("click", () => void onChoose(model));
      item.append(choose);
      return item;
    }),
  );
  status.textContent = results.length === 0 ? "Nothing in this space yet." : "";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;
    status.textContent = "Creating…";
    try {
      await onChoose(await models.create(spaceId, title, options.exampleText));
    } catch (error) {
      status.textContent = `Couldn't create it. ${String(error)}`;
    }
  });
}
