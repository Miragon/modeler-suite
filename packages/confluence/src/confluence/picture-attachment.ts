import { type ModelId, ModelPicture, type ModelPictures, ModelVersion } from "../core/index.js";
import type { ConfluenceClient } from "./confluence-client.js";

/** The picture of a model that page exports show, kept as an attachment of the model. */
const FILE_NAME = "model-picture.png";

/**
 * The attachment's comment names the model version the picture shows. No comma: Confluence's v1
 * upload splits the comment at commas, one per file, and refuses the upload otherwise.
 */
const COMMENT_PREFIX = "The model's picture for page exports at version ";

interface Attachment {
  id: string;
  comment?: string | undefined;
}

/**
 * A model's picture as an attachment of its custom content. Confluence's v2 API lists attachments
 * but has no upload; v1's `PUT …/child/attachment` adds the file or a new version of it by name.
 */
export class PictureAttachment implements ModelPictures {
  readonly #client: ConfluenceClient;
  readonly #id: string;

  constructor(client: ConfluenceClient, model: ModelId) {
    this.#client = client;
    this.#id = encodeURIComponent(model.value);
  }

  async upload(png: Blob, version: ModelVersion): Promise<void> {
    const form = new FormData();
    form.append("file", png, FILE_NAME);
    form.append("minorEdit", "true");
    form.append("comment", `${COMMENT_PREFIX}${version.number}`);
    const reply = await this.#client.call(`/wiki/rest/api/content/${this.#id}/child/attachment`, {
      method: "PUT",
      headers: { "X-Atlassian-Token": "nocheck" },
      body: form,
    });
    reply.json("save the model's picture");
  }

  async shownVersion(): Promise<ModelVersion | undefined> {
    const comment = (await this.#attachment())?.comment ?? "";
    const number = comment.startsWith(COMMENT_PREFIX)
      ? Number(comment.slice(COMMENT_PREFIX.length))
      : NaN;
    return Number.isInteger(number) && number > 0 ? ModelVersion.of(number) : undefined;
  }

  async download(): Promise<ModelPicture | undefined> {
    const attachment = await this.#attachment();
    if (!attachment) return undefined;
    const png = await this.#client.getBytes(
      `/wiki/rest/api/content/${this.#id}/child/attachment/${encodeURIComponent(attachment.id)}/download`,
      "download the model's picture",
    );
    return ModelPicture.fromPng(png);
  }

  async #attachment(): Promise<Attachment | undefined> {
    const { results } = await this.#client.getJson<{ results: Attachment[] }>(
      `/wiki/api/v2/custom-content/${this.#id}/attachments?filename=${FILE_NAME}`,
      "find the model's picture",
    );
    return results[0];
  }
}
