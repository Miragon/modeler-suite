import { ModelOutline } from "@miragon/modeler-confluence/server";
import {
  DOWNSTREAM_ROLE_SPECS,
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
  UPSTREAM_ROLE_SPECS,
  isSymmetricPattern,
  parseDocumentText,
  validateDocument,
  type BoundedContext,
  type ParseResult,
  type Relationship,
} from "@miragon/context-maps-schema-model";

/**
 * A context map's `.cm` text (JSON), read once: what the schema refuses, and what a reader sees on
 * the map (the bounded contexts, the relationships between them with their patterns and roles).
 */
export class ContextMapReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseDocumentText(text);
  }

  /**
   * What the schema refuses, and a relationship to a context that is not on the map: the canvas
   * cannot show or delete one, and every later merge of the map would refuse it.
   */
  findings(): string[] {
    if (this.#parsed.ok) {
      return validateDocument(this.#parsed.document)
        .errors.filter((finding) => finding.rule === "endpoints-on-map")
        .map((finding) => `relationship ${finding.relationshipId ?? ""}: ${finding.message}`);
    }
    const issues = this.#parsed.issues ?? [{ path: [], message: this.#parsed.error }];
    return issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }

  contexts(): string[] {
    if (!this.#parsed.ok) return [];
    return this.#parsed.document.contexts.map((context) => {
      const details = [
        ...(context.subdomainType ? [SUBDOMAIN_TYPE_SPECS[context.subdomainType].label] : []),
        ...(context.team ? [`team ${context.team}`] : []),
      ];
      return details.length > 0 ? `${context.label} (${details.join(", ")})` : context.label;
    });
  }

  relationships(): string[] {
    if (!this.#parsed.ok) return [];
    const { contexts, relationships } = this.#parsed.document;
    const labelOf = new Map(contexts.map((context: BoundedContext) => [context.id, context.label]));
    return relationships.map((relationship) => {
      const from = labelOf.get(relationship.from) ?? relationship.from;
      const to = labelOf.get(relationship.to) ?? relationship.to;
      const pattern = RELATIONSHIP_PATTERN_SPECS[relationship.pattern].label;
      return isSymmetricPattern(relationship.pattern)
        ? `${from} and ${to}: ${pattern}`
        : `${from}${ContextMapReading.#roles(relationship, "upstream")} → ${to}${ContextMapReading.#roles(relationship, "downstream")}: ${pattern}`;
    });
  }

  static #roles(relationship: Relationship, end: "upstream" | "downstream"): string {
    const names =
      end === "upstream"
        ? (relationship.upstreamRoles ?? []).map((role) => UPSTREAM_ROLE_SPECS[role].label)
        : (relationship.downstreamRoles ?? []).map((role) => DOWNSTREAM_ROLE_SPECS[role].label);
    return names.length > 0 ? ` (${names.join(", ")})` : "";
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Bounded contexts", lines: this.contexts() },
      { title: "Relationships", lines: this.relationships() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }
}
