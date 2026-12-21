import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { ContextMap } from "../context-map.js";
import {
  DOWNSTREAM_ROLE_SPECS,
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
  UPSTREAM_ROLE_SPECS,
} from "../notation-spec.js";
import { parseDocumentText, type ParseResult } from "../schema.js";
import { isSymmetricPattern, type Relationship } from "../types.js";
import { MapProblems, type MapProblem } from "./problems.js";

/**
 * A context map's `.cm` text (JSON), read once: what it does not say as the notation says it (the
 * JSON's syntax, the schema, the thirteen rules), and what a reader sees on the map (the bounded
 * contexts, the relationships between them with their patterns and roles).
 */
export class ContextMapReading {
  readonly #parsed: ParseResult;

  constructor(private readonly text: string) {
    this.#parsed = parseDocumentText(text);
  }

  /** Every problem of the text, each at the range of the value it is about. */
  findings(): Finding[] {
    return new MapProblems(this.text)
      .all()
      .map((problem) => ContextMapReading.#findingOf(this.text, problem));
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
    const map = ContextMap.of(this.#parsed.document);
    return map.document.relationships.map((relationship) => {
      const from = map.contextLabel(relationship.from);
      const to = map.contextLabel(relationship.to);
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

  /** Line and column of `offset` in `text`, both from 1, counting "\r\n" and "\n" as one break. */
  static #positionAt(text: string, offset: number): { line: number; column: number } {
    let line = 1;
    let lineStart = 0;
    for (let index = 0; index < offset && index < text.length; index += 1) {
      if (text[index] === "\n") {
        line += 1;
        lineStart = index + 1;
      }
    }
    const column = Math.max(0, offset - lineStart - (text[offset - 1] === "\r" ? 1 : 0)) + 1;
    return { line, column };
  }

  static #findingOf(text: string, problem: MapProblem): Finding {
    const start = ContextMapReading.#positionAt(text, problem.start);
    const end = ContextMapReading.#positionAt(text, problem.end);
    return {
      code: problem.code,
      severity: problem.severity,
      line: start.line,
      column: start.column,
      endLine: end.line,
      endColumn: end.column,
      message: problem.message,
    };
  }
}
