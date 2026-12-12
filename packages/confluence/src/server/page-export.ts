import { ContentType } from "../core/content-type.js";
import { ModelId } from "../core/model-id.js";
import type { ConfluenceNotation } from "../core/notation.js";
import type { ConfluenceClient } from "../confluence/confluence-client.js";
import { CustomContentModel } from "../confluence/custom-content-models.js";
import { PictureAttachment } from "../confluence/picture-attachment.js";
import { AdfDocument } from "./adf-document.js";

/**
 * An embedded model in a page's PDF and Word export and in the page history. The export cannot
 * run the canvas: it shows the picture the model keeps of itself, then the notation's outline. It
 * reads as the app, since an export may run without a user.
 */
export class PageExport {
  readonly #client: ConfluenceClient;
  readonly #notations: readonly ConfluenceNotation[];

  constructor(client: ConfluenceClient, notations: readonly ConfluenceNotation[]) {
    this.#client = client;
    this.#notations = notations;
  }

  async adf(modelId: string | undefined): Promise<AdfDocument> {
    if (!modelId) return new AdfDocument().paragraph("No model chosen yet.");
    const id = ModelId.of(modelId);
    try {
      const [details, picture] = await Promise.all([
        new CustomContentModel(this.#client, id).details(),
        new PictureAttachment(this.#client, id).download().catch((error: unknown) => {
          console.warn("modeler-confluence: no picture for the export", error);
          return undefined;
        }),
      ]);
      const notation = this.#notationOf(details.type);
      const document = new AdfDocument().heading(
        3,
        `${notation?.name ?? "Model"}: ${details.title}`,
        details.url,
      );
      if (picture) document.picture(picture);
      for (const section of notation?.outline(details.stored.text).sections ?? []) {
        document.section(section);
      }
      return document;
    } catch (error) {
      console.error("modeler-confluence: export failed", error);
      return new AdfDocument().paragraph("The model could not be read for the export.");
    }
  }

  #notationOf(type: string): ConfluenceNotation | undefined {
    const moduleKey = ContentType.moduleKeyOf(type);
    return this.#notations.find((notation) => notation.moduleKey === moduleKey);
  }
}
