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

/** What both pages read from Forge first: the context, Confluence's mode, the frame's client. */
async function openPage(): Promise<{ context: PageContext; forge: ForgeBrowser }> {
  const context = (await view.getContext()) as unknown as PageContext;
  await view.theme.enable();
  return { context, forge: new ForgeBrowser(context.environmentId) };
}

/**
 * The space page "Miragon models": a section per notation with the space's models and a form for
 * a new one. Choosing a model opens it.
 */
export class SpacePage {
  readonly #notations: readonly ConfluenceNotation[];

  constructor(notations: readonly ConfluenceNotation[]) {
    this.#notations = notations;
  }

  async start(): Promise<void> {
    const { context, forge } = await openPage();
    const spaceId = context.extension.space?.id;
    if (!spaceId) throw new Error("The space page's context names no space");
    const sections = document.getElementById("notations");
    if (!sections) throw new Error("The space page has no #notations");
    const choosers = this.#notations.map((notation) => {
      const root = document.createElement("div");
      const section = document.createElement("section");
      section.append(
        Object.assign(document.createElement("h2"), { textContent: notation.name }),
        root,
      );
      sections.append(section);
      return new ModelChooser({
        root,
        models: new CustomContentModels(forge.client, forge.contentTypeOf(notation)),
        spaceId,
        modelName: notation.name,
        exampleText: notation.exampleText,
        onChoose: (model) => SpacePage.#open(model),
      });
    });
    await Promise.all(choosers.map((chooser) => chooser.render()));
  }

  static async #open(model: ModelSummary): Promise<void> {
    await router.navigate({ target: "contentView", contentId: model.id.value });
  }
}

/**
 * A macro's settings: one notation's models in the page's space, with a form for a new one.
 * Choosing a model embeds it.
 */
export class MacroPicker {
  readonly #notation: ConfluenceNotation;

  constructor(notation: ConfluenceNotation) {
    this.#notation = notation;
  }

  async start(): Promise<void> {
    const { context, forge } = await openPage();
    document.title = `Choose a model: ${this.#notation.name}`;
    const root = document.getElementById("chooser");
    if (!root) throw new Error("The macro settings have no #chooser");
    await new ModelChooser({
      root,
      models: new CustomContentModels(forge.client, forge.contentTypeOf(this.#notation)),
      spaceId: await MacroPicker.#spaceId(context, forge),
      modelName: this.#notation.name,
      exampleText: this.#notation.exampleText,
      onChoose: (model) =>
        view.submit({ config: { contentId: model.id.value, title: model.title } }),
    }).render();
  }

  /** The space of the page the macro is on: new models are created there. */
  static async #spaceId(context: PageContext, forge: ForgeBrowser): Promise<string> {
    if (context.extension.space?.id) return context.extension.space.id;
    const pageId = context.extension.content?.id;
    if (!pageId) throw new Error("The macro's context names no space and no page");
    return new ConfluenceSpaces(forge.client).idOfPage(pageId);
  }
}
