import { AgentModelSave, type AgentSaveResult } from "../core/agent-model-save.js";
import { ContentType } from "../core/content-type.js";
import { ModelId } from "../core/model-id.js";
import { ModelVersion } from "../core/model-version.js";
import type { ConfluenceNotation, ModelOutline } from "../core/notation.js";
import type { ConfluenceClient } from "../confluence/confluence-client.js";
import { ConfluenceSpaces } from "../confluence/confluence-spaces.js";
import {
  CustomContentModel,
  CustomContentModels,
  type ModelDetails,
} from "../confluence/custom-content-models.js";

export interface ModelToolsOptions {
  /** Confluence as the user the agent acts for, so Confluence's permissions apply. */
  client: ConfluenceClient;
  notations: readonly ConfluenceNotation[];
  /** The content type of a notation's models in this installation. */
  contentType(notation: ConfluenceNotation): ContentType;
  /** Tells the model's open copies about a version an agent saved. */
  announce(id: ModelId, version: ModelVersion): Promise<void>;
}

const outlineLines = (outline: ModelOutline): string[] =>
  outline.sections.flatMap((section) => [
    "",
    `## ${section.title}`,
    ...section.lines.map((line) => `- ${line}`),
  ]);

/**
 * The app's MCP tools for every notation: list the models a user may read, get one as text, save
 * an edited text. Each answer is text for an agent: what happened and what to do next.
 */
export class ModelTools {
  readonly #options: ModelToolsOptions;

  constructor(options: ModelToolsOptions) {
    this.#options = options;
  }

  async list(spaceKey?: string): Promise<string> {
    const spaceId = spaceKey
      ? await new ConfluenceSpaces(this.#options.client).idOfKey(spaceKey)
      : undefined;
    if (spaceKey && !spaceId) return `No space with the key ${spaceKey}.`;
    const lines: string[] = [];
    for (const notation of this.#options.notations) {
      for (const model of await this.#models(notation).list(spaceId)) {
        lines.push(`${model.id.value}\t${notation.name}\t${model.title}\t(space ${model.spaceId})`);
      }
    }
    return lines.length > 0 ? lines.join("\n") : "No models found.";
  }

  async get(id: string): Promise<string> {
    const { details, notation } = await this.#find(ModelId.of(id));
    const version = details.stored.version.number;
    return [
      `# ${details.title} (${notation.name} ${details.id.value}, version ${version})`,
      `To change it, save the edited text with baseVersion ${version}.`,
      ...(details.url ? [`Open in Confluence: ${details.url}`] : []),
      "",
      `## The model as text (save it as <name>${notation.fileSuffix})`,
      "```",
      details.stored.text.trimEnd(),
      "```",
      ...outlineLines(notation.outline(details.stored.text)),
    ].join("\n");
  }

  async save(id: string, text: string, baseVersion: number): Promise<string> {
    const modelId = ModelId.of(id);
    const { notation } = await this.#find(modelId);
    const result = await new AgentModelSave({
      repository: this.#models(notation).model(modelId),
      merge: notation.merge,
      findings: (candidate) => notation.findings(candidate),
    }).save(text, ModelVersion.of(baseVersion));
    if (result.kind === "saved") await this.#options.announce(modelId, result.version);
    return this.#describe(modelId, result, notation);
  }

  #models(notation: ConfluenceNotation): CustomContentModels {
    return new CustomContentModels(this.#options.client, this.#options.contentType(notation));
  }

  /** The model with its notation, told by the module key in its content type. */
  async #find(id: ModelId): Promise<{ details: ModelDetails; notation: ConfluenceNotation }> {
    const details = await new CustomContentModel(this.#options.client, id).details();
    const moduleKey = ContentType.moduleKeyOf(details.type);
    const notation = this.#options.notations.find((each) => each.moduleKey === moduleKey);
    if (!notation) throw new Error(`${id.value} is no model of this app (${details.type})`);
    return { details, notation };
  }

  #describe(id: ModelId, result: AgentSaveResult, notation: ConfluenceNotation): string {
    switch (result.kind) {
      case "saved":
        return result.merged
          ? `Saved ${id.value} as version ${result.version.number}, merged with the changes made since your base version.`
          : `Saved ${id.value} as version ${result.version.number}.`;
      case "invalid":
        return [
          `Nothing was saved: the ${notation.name} text has findings. Fix them and save again.`,
          ...result.findings,
        ].join("\n");
      case "conflict": {
        const current = result.current.version.number;
        return [
          `Nothing was saved. ${result.reason}`,
          `Apply your change again to version ${current} below and save with baseVersion ${current}.`,
          "```",
          result.current.text.trimEnd(),
          "```",
        ].join("\n");
      }
    }
  }
}
