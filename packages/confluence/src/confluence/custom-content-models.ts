import type { ContentType } from "../core/content-type.js";
import { ModelId } from "../core/model-id.js";
import { ModelVersion } from "../core/model-version.js";
import { VersionConflictError, type ModelRepository } from "../core/ports.js";
import { StoredModel } from "../core/stored-model.js";
import type { ConfluenceClient, ConfluenceReply } from "./confluence-client.js";

export interface ModelSummary {
  readonly id: ModelId;
  readonly title: string;
  readonly spaceId: string;
}

/** A model with what Confluence knows about it besides its text. */
export interface ModelDetails extends ModelSummary {
  readonly type: string;
  readonly stored: StoredModel;
  /** The model's address in Confluence, when Confluence names it. */
  readonly url: string | undefined;
}

interface CustomContent {
  id: string;
  type: string;
  status: string;
  title: string;
  spaceId: string;
  version: { number: number };
  body?: { raw?: { value?: string } };
  _links?: { webui?: string; base?: string };
}

const summary = (content: CustomContent): ModelSummary => ({
  id: ModelId.of(content.id),
  title: content.title,
  spaceId: content.spaceId,
});

/**
 * Confluence refuses an update on a stale version with HTTP 400, "Version must be incremented …
 * Current Version: [n]" (seen on Confluence Cloud, December 2026), not with the 409 of its docs.
 */
const isStaleVersion = (reply: ConfluenceReply): boolean =>
  reply.status === 409 || (reply.status === 400 && /Current Version/i.test(reply.text));

/**
 * One model as custom content of its own, its text in the `raw` body. Confluence takes an update
 * only for the next version of the one it knows, so a write on a stale base is refused instead of
 * overwriting a version written in between.
 */
export class CustomContentModel implements ModelRepository {
  readonly #client: ConfluenceClient;
  readonly #path: string;

  constructor(
    client: ConfluenceClient,
    readonly id: ModelId,
  ) {
    this.#client = client;
    this.#path = `/wiki/api/v2/custom-content/${encodeURIComponent(id.value)}`;
  }

  async canEdit(): Promise<boolean> {
    const { operations = [] } = await this.#client.getJson<{
      operations?: { operation: string }[];
    }>(`${this.#path}/operations`, "read the model's permissions");
    return operations.some(({ operation }) => operation === "update");
  }

  async currentVersion(): Promise<ModelVersion> {
    return ModelVersion.of((await this.#get("include-version=true")).version.number);
  }

  async read(): Promise<StoredModel> {
    return this.#stored(await this.#get("body-format=raw"));
  }

  async readVersion(version: ModelVersion): Promise<StoredModel> {
    return this.#stored(await this.#get(`body-format=raw&version=${version.number}`));
  }

  async details(): Promise<ModelDetails> {
    const content = await this.#get("body-format=raw");
    const { webui, base } = content._links ?? {};
    return {
      ...summary(content),
      type: content.type,
      stored: this.#stored(content),
      url: webui ? `${base ?? ""}${webui}` : undefined,
    };
  }

  async write(text: string, base: ModelVersion): Promise<ModelVersion> {
    const current = await this.#get("include-version=true");
    const reply = await this.#client.call(this.#path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: current.id,
        type: current.type,
        status: current.status,
        title: current.title,
        spaceId: current.spaceId,
        body: { representation: "raw", value: text },
        version: { number: base.next().number, message: "Saved by the Miragon modeler" },
      }),
    });
    if (isStaleVersion(reply)) throw new VersionConflictError(base);
    return ModelVersion.of(reply.json<CustomContent>("save the model").version.number);
  }

  #get(query: string): Promise<CustomContent> {
    return this.#client.getJson<CustomContent>(`${this.#path}?${query}`, "read the model");
  }

  #stored(content: CustomContent): StoredModel {
    return new StoredModel(content.body?.raw?.value ?? "", ModelVersion.of(content.version.number));
  }
}

/** One notation's models: the custom content of one type, in one space or in all. */
export class CustomContentModels {
  readonly #client: ConfluenceClient;

  constructor(
    client: ConfluenceClient,
    readonly type: ContentType,
  ) {
    this.#client = client;
  }

  async list(spaceId?: string): Promise<ModelSummary[]> {
    const query = new URLSearchParams({ type: String(this.type), limit: "100" });
    if (spaceId) query.set("space-id", spaceId);
    const { results } = await this.#client.getJson<{ results: CustomContent[] }>(
      `/wiki/api/v2/custom-content?${query}`,
      "list the models",
    );
    return results.map(summary);
  }

  async create(spaceId: string, title: string, text: string): Promise<ModelSummary> {
    const created = await this.#client.sendJson<CustomContent>(
      "/wiki/api/v2/custom-content",
      "POST",
      { type: String(this.type), spaceId, title, body: { representation: "raw", value: text } },
      "create the model",
    );
    return summary(created);
  }

  model(id: ModelId): CustomContentModel {
    return new CustomContentModel(this.#client, id);
  }
}
