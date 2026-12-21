/**
 * The id rules of a document: the diagram and every annotation's connector take ids of their own,
 * and the canvas keeps its elements in a plain object, so no element may take one of those ids or a
 * built-in property's name, or opening the file would fail halfway.
 */

/** The id of the diagram itself (the canvas root of the renderer). */
export const DIAGRAM_ROOT_ID = "tt-root";

/** diagram-js names the roots it creates on its own `__implicitroot_<n>`. */
const ENGINE_ROOT_ID_PREFIX = "__implicitroot";

/** Connectors are not stored: an annotation's connector derives its id from the annotation. */
export function associationId(annotationId: string): string {
  return `assoc_${annotationId}`;
}

export interface DocumentIdProblem {
  /** `id-duplicate` for an id used twice, `id-reserved` for one the diagram keeps for itself. */
  readonly code: "id-duplicate" | "id-reserved";
  /** Where the offending id sits, e.g. `["nodes", 2, "id"]`. */
  readonly path: readonly (string | number)[];
  readonly message: string;
}

const COLLECTIONS = ["nodes", "interactions", "flows", "annotations"] as const;

type DocumentElements = Record<(typeof COLLECTIONS)[number], readonly { readonly id: string }[]>;

/** The id rules a document's elements must meet. */
export class DocumentIdRules {
  readonly #doc: DocumentElements;

  constructor(doc: DocumentElements) {
    this.#doc = doc;
  }

  /** Ids such as `constructor`, `toString` or `__proto__`, which every plain object already has. */
  static #isBuiltInPropertyId(id: string): boolean {
    return Object.hasOwn(Object.prototype, id);
  }

  /**
   * Every id of the document that would collide on the canvas: a duplicate, the diagram's own id, a
   * diagram-js root id, the name of a built-in object property, or the id of an annotation's
   * connector.
   */
  problems(): DocumentIdProblem[] {
    const doc = this.#doc;
    const problems: DocumentIdProblem[] = [];
    const connectorIds = new Map(
      doc.annotations.map((annotation) => [associationId(annotation.id), annotation.id]),
    );
    const seen = new Set<string>();
    for (const collection of COLLECTIONS) {
      doc[collection].forEach((element, index) => {
        const path = [collection, index, "id"];
        const { id } = element;
        if (seen.has(id)) {
          problems.push({
            code: "id-duplicate",
            path,
            message: `duplicate id "${id}"; ids must be unique across nodes, interactions, flows and annotations`,
          });
        }
        seen.add(id);
        if (id === DIAGRAM_ROOT_ID) {
          problems.push({
            code: "id-reserved",
            path,
            message: `"${id}" is reserved for the diagram itself`,
          });
        } else if (id.startsWith(ENGINE_ROOT_ID_PREFIX)) {
          problems.push({
            code: "id-reserved",
            path,
            message: `ids starting with "${ENGINE_ROOT_ID_PREFIX}" are reserved`,
          });
        } else if (DocumentIdRules.#isBuiltInPropertyId(id)) {
          problems.push({
            code: "id-reserved",
            path,
            message: `"${id}" is reserved: it names a built-in property of JavaScript objects`,
          });
        }
        const annotationId = connectorIds.get(id);
        if (annotationId !== undefined) {
          problems.push({
            code: "id-reserved",
            path,
            message: `"${id}" is reserved for the connector of annotation "${annotationId}"`,
          });
        }
      });
    }
    return problems;
  }
}
