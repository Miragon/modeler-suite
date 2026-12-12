import type { ModelId } from "../core/model-id.js";
import { ModelPicture } from "../core/model-picture.js";
import type { ModelPictures } from "../core/ports.js";
import type { ConfluenceClient } from "./confluence-client.js";

/** The picture of a model that page exports show, kept as an attachment of the model. */
const FILE_NAME = "model-picture.png";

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

  async upload(png: Blob): Promise<void> {
    const form = new FormData();
    form.append("file", png, FILE_NAME);
    form.append("minorEdit", "true");
    form.append("comment", "The model's picture for page exports");
    const reply = await this.#client.call(`/wiki/rest/api/content/${this.#id}/child/attachment`, {
      method: "PUT",
      headers: { "X-Atlassian-Token": "nocheck" },
      body: form,
    });
    reply.json("save the model's picture");
  }

  async download(): Promise<ModelPicture | undefined> {
    const { results } = await this.#client.getJson<{ results: { id: string }[] }>(
      `/wiki/api/v2/custom-content/${this.#id}/attachments?filename=${FILE_NAME}`,
      "find the model's picture",
    );
    const attachment = results[0];
    if (!attachment) return undefined;
    const png = await this.#client.getBytes(
      `/wiki/rest/api/content/${this.#id}/child/attachment/${encodeURIComponent(attachment.id)}/download`,
      "download the model's picture",
    );
    return ModelPicture.fromPng(png);
  }
}
