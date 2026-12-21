import type {
  ElementDigest,
  ModelElement,
  Relationship,
  RelationshipDigest,
  SemanticDigest,
  ViewDefinition,
  ViewDigest,
  Workspace,
} from "./types.js";

/** The digest of one workspace (SPEC 3.4 step 4). */
export class WorkspaceDigest {
  readonly #workspace: Workspace;

  constructor(workspace: Workspace) {
    this.#workspace = workspace;
  }

  semantic(): SemanticDigest {
    const workspace = this.#workspace;
    return {
      name: workspace.name,
      description: workspace.description,
      elements: new Map(
        workspace.elements.map((element) => [element.id, WorkspaceDigest.#elementDigest(element)]),
      ),
      relationships: workspace.relationships
        .filter((relationship) => !relationship.implied)
        .map(WorkspaceDigest.#relationshipDigest),
      views: new Map(workspace.views.map((view) => [view.key, WorkspaceDigest.#viewDigest(view)])),
      styles: WorkspaceDigest.canonical(workspace.styles),
      opaque: this.#opaqueDigest(),
    };
  }

  static #elementDigest(element: ModelElement): ElementDigest {
    return {
      kind: element.kind,
      parentId: element.parentId,
      name: element.name,
      description: element.description,
      technology: element.technology,
      metadata: element.metadata,
      ownTags: element.ownTags,
      url: element.url,
      properties: element.properties,
      group: element.group,
    };
  }

  static #relationshipDigest(relationship: Relationship): RelationshipDigest {
    return {
      identifier: relationship.identifier,
      sourceId: relationship.sourceId,
      destinationId: relationship.destinationId,
      description: relationship.description,
      technology: relationship.technology,
      tags: relationship.tags,
      url: relationship.url,
    };
  }

  static #viewDigest(view: ViewDefinition): ViewDigest {
    return {
      key: view.key,
      type: view.type,
      scopeId: view.scopeId,
      baseKey: view.baseKey,
      title: view.title,
      description: view.description,
      isDefault: view.isDefault,
      autoLayout: view.autoLayout,
      statements: view.statements.map((statement) => ({
        kind: statement.kind,
        terms: statement.terms.map((term) => term.text),
      })),
      properties: view.properties,
    };
  }

  #opaqueDigest(): string[] {
    const workspace = this.#workspace;
    const texts = workspace.opaqueTexts.map((text) => text.trim().replace(/\s+/g, " "));
    for (const [key, references] of workspace.dynamicReferences) {
      texts.push(
        `dynamic ${key}: ${references.elements.join(",")} | ${references.relationships.join(",")}`,
      );
    }
    for (const [elementId, instances] of workspace.instances) {
      texts.push(`instances ${elementId}: ${instances.join(",")}`);
    }
    return texts;
  }

  /** JSON with sorted object keys and maps as sorted entries; undefined members are left out. */
  static canonical(value: unknown): string {
    if (value === undefined) return "null";
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(WorkspaceDigest.canonical).join(",")}]`;
    if (value instanceof Map) {
      const entries = [...(value as Map<unknown, unknown>)].map(
        ([key, entry]) => `${JSON.stringify(String(key))}:${WorkspaceDigest.canonical(entry)}`,
      );
      return `{${entries.sort().join(",")}}`;
    }
    const record = value as Record<string, unknown>;
    const members = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${WorkspaceDigest.canonical(record[key])}`);
    return `{${members.join(",")}}`;
  }
}

/**
 * Equal digests. Elements and views compare by key and relationships as a multiset, so an edit
 * states its expected digest without predicting where the text places a new statement; the order
 * of the opaque texts counts.
 */
export function sameDigest(left: SemanticDigest, right: SemanticDigest): boolean {
  return new DigestComparison(left, right).same();
}

class DigestComparison {
  readonly #left: SemanticDigest;
  readonly #right: SemanticDigest;

  constructor(left: SemanticDigest, right: SemanticDigest) {
    this.#left = left;
    this.#right = right;
  }

  same(): boolean {
    const left = this.#left;
    const right = this.#right;
    return (
      left.name === right.name &&
      left.description === right.description &&
      left.styles === right.styles &&
      DigestComparison.#sameKeyedEntries(left.elements, right.elements) &&
      DigestComparison.#sameKeyedEntries(left.views, right.views) &&
      DigestComparison.#sameMultiset(
        left.relationships.map(WorkspaceDigest.canonical),
        right.relationships.map(WorkspaceDigest.canonical),
      ) &&
      left.opaque.length === right.opaque.length &&
      left.opaque.every((text, index) => text === right.opaque[index])
    );
  }

  static #sameKeyedEntries<Value>(
    left: ReadonlyMap<string, Value>,
    right: ReadonlyMap<string, Value>,
  ): boolean {
    if (left.size !== right.size) return false;
    for (const [key, value] of left) {
      if (
        !right.has(key) ||
        WorkspaceDigest.canonical(value) !== WorkspaceDigest.canonical(right.get(key))
      )
        return false;
    }
    return true;
  }

  static #sameMultiset(left: readonly string[], right: readonly string[]): boolean {
    if (left.length !== right.length) return false;
    const sortedRight = [...right].sort();
    return [...left].sort().every((value, index) => value === sortedRight[index]);
  }
}
