import "@fontsource-variable/geist/wght.css";
import { router, view } from "@forge/bridge";
import {
  ConfluenceSpaces,
  CustomContentModels,
  ModelChooser,
  type ConfluenceNotation,
  type ModelSummary,
} from "@miragon/modeler-confluence";
import { ForgeBrowser } from "./forge-browser.js";

interface PageContext {
  environmentId: string;
  extension: { space?: { id?: string }; content?: { id?: string } };
}

/**
 * A notation's models in a space, with a form for a new one: the space page opens the chosen
 * model, the macro's settings embed it.
 */
export class ModelsPage {
  readonly #notation: ConfluenceNotation;
  readonly #place: "space page" | "macro settings";

  constructor(notation: ConfluenceNotation, place: "space page" | "macro settings") {
    this.#notation = notation;
    this.#place = place;
  }

  async start(): Promise<void> {
    const context = (await view.getContext()) as unknown as PageContext;
    await view.theme.enable();
    document.title = this.#notation.name;
    const label = document.getElementById("new-label");
    if (label) label.textContent = `New ${this.#notation.name}`;
    const forge = new ForgeBrowser(context.environmentId);
    await new ModelChooser({
      models: new CustomContentModels(forge.client, forge.contentTypeOf(this.#notation)),
      spaceId: await this.#spaceId(context, forge),
      exampleText: this.#notation.exampleText,
      onChoose: (model) => this.#choose(model),
    }).render();
  }

  /** The space where a model is created: the space page's own, or the macro's page's space. */
  async #spaceId(context: PageContext, forge: ForgeBrowser): Promise<string> {
    if (context.extension.space?.id) return context.extension.space.id;
    const pageId = context.extension.content?.id;
    if (!pageId) throw new Error("The page context names no space and no page");
    return new ConfluenceSpaces(forge.client).idOfPage(pageId);
  }

  async #choose(model: ModelSummary): Promise<void> {
    if (this.#place === "space page") {
      await router.navigate({ target: "contentView", contentId: model.id.value });
    } else {
      await view.submit({ config: { contentId: model.id.value, title: model.title } });
    }
  }
}
