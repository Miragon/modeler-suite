import type { WebFinding, WebNotation } from "@miragon/modeler-shell/web";
import {
  ContextMap,
  isSymmetricPattern,
  parseDocumentText,
  type CmDocument,
  type SemanticFinding,
} from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** What the problems list shows of a map: its rules' findings, and what an import skipped. */
export class MapFindings {
  readonly #document: CmDocument;

  constructor(document: CmDocument) {
    this.#document = document;
  }

  /** "“Ordering” → “Billing”": the ends of a relationship; a symmetric pattern has no direction. */
  #relationshipPlace(relationshipId: string): string | undefined {
    const doc = this.#document;
    const relationship = doc.relationships.find((candidate) => candidate.id === relationshipId);
    if (!relationship) return undefined;
    const map = ContextMap.of(doc);
    const arrow = isSymmetricPattern(relationship.pattern) ? "↔" : "→";
    return `“${map.contextLabel(relationship.from)}” ${arrow} “${map.contextLabel(relationship.to)}”`;
  }

  /** Guide §5.10: errors first, each placed at the relationship a click selects. */
  all(): WebFinding[] {
    const report = ContextMap.of(this.#document).validate();
    const finding =
      (severity: "error" | "warning") =>
      ({ message, relationshipId }: SemanticFinding): WebFinding => ({
        severity,
        message,
        location:
          relationshipId === undefined ? undefined : this.#relationshipPlace(relationshipId),
        elementId: relationshipId,
      });
    return [...report.errors.map(finding("error")), ...report.warnings.map(finding("warning"))];
  }

  /** What a Context Mapper import skipped, placed in the file it came from. */
  static importNotes(fileName: string, messages: readonly string[]): WebFinding[] {
    return messages.map((message) => ({ severity: "warning", message, location: fileName }));
  }
}

/** The notation as the web app knows it: the descriptor, with the problems list's findings. */
export const CONTEXT_MAPS_WEB_NOTATION: WebNotation = {
  ...contextMapsNotation,
  findings: (text) => {
    const parsed = parseDocumentText(text);
    return parsed.ok ? new MapFindings(parsed.document).all() : [];
  },
};
