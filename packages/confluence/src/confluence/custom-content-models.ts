import {
  type ContentType,
  ModelId,
  ModelVersion,
  VersionConflictError,
  type ModelRepository,
  StoredModel,
} from "../core/index.js";
import type { ConfluenceClient } from "./confluence-client.js";

export interface ModelSummary {
  readonly id: ModelId;
  readonly title: string;
  readonly spaceId: string;
  readonly version: ModelVersion;
  /** When the current version was saved, when Confluence names it. */
  readonly updatedAt: Date | undefined;
}

/** A model with what Confluence knows about it besides its text. */
export interface ModelDetails extends ModelSummary {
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
  version: { number: number; createdAt?: string };
  body?: { raw?: { value?: string } };
  _links?: { webui?: string; base?: string };
}

/** One page of a listing; `next` is the path of the following page, while there is one. */
interface CustomContentPage {
  results: CustomContent[];
  _links?: { next?: string };
}

/** What a listing tells of one model, read from its custom content. */
class ContentSummary {
  constructor(private readonly content: CustomContent) {}

  toSummary(): ModelSummary {
    const { id, title, spaceId, version } = this.content;
    return {
      id: ModelId.of(id),
      title,
      spaceId,
      version: ModelVersion.of(version.number),
      updatedAt: version.createdAt ? new Date(version.createdAt) : undefined,
    };
  }
}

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

  /** The custom content's type, read without its text. */
  async type(): Promise<string> {
    return (await this.#client.getJson<CustomContent>(this.#path, "read the model")).type;
  }

  async details(): Promise<ModelDetails> {
    const content = await this.#get("body-format=raw");
    const { webui, base } = content._links ?? {};
    return {
      ...new ContentSummary(content).toSummary(),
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
    if (reply.refusesStaleVersion()) throw new VersionConflictError(base);
    return ModelVersion.of(reply.json<CustomContent>("save the model").version.number);
  }

  #get(query: string): Promise<CustomContent> {
    return this.#client.getJson<CustomContent>(`${this.#path}?${query}`, "read the model");
  }

  #stored(content: CustomContent): StoredModel {
    return new StoredModel(content.body?.raw?.value ?? "", ModelVersion.of(content.version.number));
  }
}

/**
 * One notation's models: the custom content of one type, in one space or in all.
 */
export class CustomContentModels {
  readonly #client: ConfluenceClient;

  constructor(
    client: ConfluenceClient,
    readonly type: ContentType,
  ) {
    this.#client = client;
  }

  /** Every model, page by page: Confluence answers at most 100 at a time. */
  async list(spaceId?: string): Promise<ModelSummary[]> {
    const query = new URLSearchParams({ type: String(this.type), limit: "100" });
    if (spaceId) query.set("space-id", spaceId);
    const models: ModelSummary[] = [];
    let path: string | undefined = `/wiki/api/v2/custom-content?${query}`;
    while (path) {
      const page: CustomContentPage = await this.#client.getJson(path, "list the models");
      models.push(...page.results.map((content) => new ContentSummary(content).toSummary()));
      path = page._links?.next;
    }
    return models;
  }

  /** The model of the space whose title is `title`, case ignored. */
  async titled(spaceId: string, title: string): Promise<ModelSummary | undefined> {
    const wanted = title.trim().toLowerCase();
    return (await this.list(spaceId)).find((model) => model.title.trim().toLowerCase() === wanted);
  }

  async create(spaceId: string, title: string, text: string): Promise<ModelSummary> {
    const created = await this.#client.sendJson<CustomContent>(
      "/wiki/api/v2/custom-content",
      "POST",
      { type: String(this.type), spaceId, title, body: { representation: "raw", value: text } },
      "create the model",
    );
    return new ContentSummary(created).toSummary();
  }

  model(id: ModelId): CustomContentModel {
    return new CustomContentModel(this.#client, id);
  }
}
