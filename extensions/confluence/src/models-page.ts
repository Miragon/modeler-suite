import "@fontsource-variable/geist/wght.css";
import { router, view } from "@forge/bridge";
import {
  ConfluenceSpaces,
  CustomContentModels,
  ModelChooser,
  ModelLibrary,
  PictureAttachment,
  PictureLoader,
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
 * The space page "Miragon models": every notation's models in the space, as Confluence lists its
 * own content (a tab per notation, a "Create" menu, a table). Choosing a model opens it.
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
    const root = document.getElementById("library");
    if (!root) throw new Error("The space page has no #library");
    await new ModelLibrary({
      root,
      spaceId,
      notations: this.#notations.map((notation) => ({
        notation,
        models: new CustomContentModels(forge.client, forge.contentTypeOf(notation)),
        iconUrl: `icons/${notation.moduleKey}.svg`,
      })),
      onOpen: (model) => SpacePage.#open(model),
    }).render();
  }

  static async #open(model: ModelSummary): Promise<void> {
    await router.navigate({ target: "contentView", contentId: model.id.value });
  }
}

/**
 * A macro's settings: one notation's models in the page's space, with their pictures, and a form
 * for a new one. Choosing a model embeds it.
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
      notation: this.#notation,
      models: new CustomContentModels(forge.client, forge.contentTypeOf(this.#notation)),
      spaceId: await MacroPicker.#spaceId(context, forge),
      iconUrl: "icon.svg",
      pictures: new PictureLoader({
        picturesOf: (model) => new PictureAttachment(forge.client, model),
      }),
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
