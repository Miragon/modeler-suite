import { ModelId, type ConfluenceNotation } from "../core/index.js";
import {
  type ConfluenceClient,
  CustomContentModel,
  PictureAttachment,
} from "../confluence/index.js";
import { AdfDocument } from "./adf-document.js";
import type { ModelToolsPlatform } from "./model-tools.js";

/** Which model a macro embeds, and the page or blog post it sits on. */
export interface EmbeddedModel {
  readonly modelId: string | undefined;
  readonly pageId: string | undefined;
}

/**
 * An embedded model in a page's PDF and Word export and in the page history. The export cannot
 * run the canvas: it shows the picture the model keeps of itself, then the notation's outline. It
 * reads as the app, since an export may run without a user. The app can read every space, so it
 * exports only a model of the page's own space: whoever exports the page can read that space,
 * while a macro pointed at another space's model would hand that model to them. It exports only
 * custom content of this app, so a macro pointed at another app's content shows none of it.
 */
export class PageExport {
  readonly #client: ConfluenceClient;
  readonly #notations: readonly ConfluenceNotation[];
  readonly #platform: Pick<ModelToolsPlatform, "contentTypeOf">;

  constructor(
    client: ConfluenceClient,
    notations: readonly ConfluenceNotation[],
    platform: Pick<ModelToolsPlatform, "contentTypeOf">,
  ) {
    this.#client = client;
    this.#notations = notations;
    this.#platform = platform;
  }

  async adf({ modelId, pageId }: EmbeddedModel): Promise<AdfDocument> {
    if (!modelId) return new AdfDocument().paragraph("No model chosen yet.");
    const id = ModelId.of(modelId);
    try {
      if (!pageId) {
        return new AdfDocument().paragraph("The export could not tell which page the model is on.");
      }
      const model = new CustomContentModel(this.#client, id);
      const notation = this.#notationOf(await model.type());
      if (!notation) {
        return new AdfDocument().paragraph("This content is not one of this app's models.");
      }
      const [details, pageSpaceId] = await Promise.all([model.details(), this.#spaceOf(pageId)]);
      if (details.spaceId !== pageSpaceId) {
        return new AdfDocument().paragraph("This model belongs to another space.");
      }
      const picture = await new PictureAttachment(this.#client, id)
        .download()
        .catch((error: unknown) => {
          console.warn("modeler-confluence: no picture for the export", error);
          return undefined;
        });
      const document = new AdfDocument().heading(
        3,
        `${notation.name}: ${details.title}`,
        details.url,
      );
      if (picture) document.picture(picture);
      for (const section of notation.outline(details.stored.text).sections) {
        document.section(section);
      }
      return document;
    } catch (error) {
      console.error("modeler-confluence: export failed", error);
      return new AdfDocument().paragraph("The model could not be read for the export.");
    }
  }

  /** The space of a page, or of a blog post: a macro sits on either. */
  async #spaceOf(pageId: string): Promise<string> {
    const id = encodeURIComponent(pageId);
    const page = await this.#client.call(`/wiki/api/v2/pages/${id}`);
    const reply =
      page.status === 404 ? await this.#client.call(`/wiki/api/v2/blogposts/${id}`) : page;
    return reply.json<{ spaceId: string }>("read the exported page").spaceId;
  }

  #notationOf(type: string): ConfluenceNotation | undefined {
    return this.#notations.find((notation) => this.#platform.contentTypeOf(notation).matches(type));
  }
}
