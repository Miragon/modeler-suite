import { DOCUMENT_VERSION } from "./types.js";
import type { BoundedContext, Position, Relationship, Size, CmDocument } from "./types.js";
import { CONTEXT_KEYS, DOCUMENT_KEYS, RELATIONSHIP_KEYS, withForeignFields } from "./foreign.js";

/**
 * `JSON.stringify` writes a shared value at each place, so a foreign value that holds the level below
 * twice doubles with every level. No real document repeats this many entries.
 */
const MAX_REPEATED_ENTRIES = 1_000_000;

/**
 * Serialises a document to deterministic, pretty-printed JSON. A value of an unknown key that sits
 * in several places is written at each of them, and its entries count at every place after the
 * first: past 1,000,000 such repeated entries it throws. A document that shares nothing has no
 * such limit.
 */
export function serializeDocument(doc: CmDocument, pretty = true): string {
  return new DocumentSerializer(doc).serialize(pretty);
}

/**
 * The canonical text of a `.cm`/`.cm.json` file: the pretty-printed canonical JSON ending in one
 * line break, as editors (and `insertFinalNewline`) write text files. The text lane of the
 * collaborative-modeler contract.
 */
export function serializeDocumentText(doc: CmDocument): string {
  return `${serializeDocument(doc, true)}\n`;
}

/** Writes a document as deterministic JSON. */
class DocumentSerializer {
  readonly #document: CmDocument;

  constructor(document: CmDocument) {
    this.#document = document;
  }

  /** Strips the floating-point drift of drags. */
  static #round(n: number): number {
    return Math.round(n * 100) / 100;
  }

  static #normPosition(p: Position): Position {
    return { x: DocumentSerializer.#round(p.x), y: DocumentSerializer.#round(p.y) };
  }

  static #normSize(s: Size): Size {
    return {
      width: DocumentSerializer.#round(s.width),
      height: DocumentSerializer.#round(s.height),
    };
  }

  static #normContext(c: BoundedContext): BoundedContext {
    const out: BoundedContext = {
      id: c.id,
      label: c.label,
      position: DocumentSerializer.#normPosition(c.position),
      size: DocumentSerializer.#normSize(c.size),
      ...(c.subdomainType ? { subdomainType: c.subdomainType } : {}),
      ...(c.team ? { team: c.team } : {}),
      ...(c.description ? { description: c.description } : {}),
      ...(c.fill ? { fill: c.fill } : {}),
      ...(c.stroke ? { stroke: c.stroke } : {}),
    };
    return withForeignFields(out, c, CONTEXT_KEYS);
  }

  static #normRelationship(r: Relationship): Relationship {
    const out: Relationship = {
      id: r.id,
      from: r.from,
      to: r.to,
      pattern: r.pattern,
      ...(r.upstreamRoles?.length ? { upstreamRoles: [...r.upstreamRoles].sort() } : {}),
      ...(r.downstreamRoles?.length ? { downstreamRoles: [...r.downstreamRoles].sort() } : {}),
      ...(r.label ? { label: r.label } : {}),
      ...(r.description ? { description: r.description } : {}),
      ...(r.implementationTechnology
        ? { implementationTechnology: r.implementationTechnology }
        : {}),
    };
    return withForeignFields(out, r, RELATIONSHIP_KEYS);
  }

  static #byId(a: { id: string }, b: { id: string }): number {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  /** Foreign keys follow the known ones, sorted by name, their values as they are. */
  #canonical(): CmDocument {
    const doc = this.#document;
    return withForeignFields(
      {
        version: DOCUMENT_VERSION,
        title: doc.title,
        contexts: [...doc.contexts]
          .map(DocumentSerializer.#normContext)
          .sort(DocumentSerializer.#byId),
        relationships: [...doc.relationships]
          .map(DocumentSerializer.#normRelationship)
          .sort(DocumentSerializer.#byId),
      },
      doc,
      DOCUMENT_KEYS,
    );
  }

  /** A cycle is left to `JSON.stringify`, which names it. */
  static #refuseTooManyRepeatedEntries(canonical: CmDocument): void {
    // Only the containers on the current path: one object in several places is no cycle.
    const ancestors = new Set<object>();
    const writtenContainers = new WeakSet<object>();
    let repeatedEntries = 0;
    const visit = (value: unknown): void => {
      if (typeof value !== "object" || value === null || ancestors.has(value)) return;
      if (writtenContainers.has(value)) {
        repeatedEntries += Array.isArray(value) ? value.length : Object.keys(value).length;
        if (repeatedEntries > MAX_REPEATED_ENTRIES) {
          throw new Error(
            `Cannot serialize a document whose shared objects and arrays would repeat more than ${MAX_REPEATED_ENTRIES} entries.`,
          );
        }
      } else {
        writtenContainers.add(value);
      }
      ancestors.add(value);
      for (const entry of Array.isArray(value) ? value : Object.values(value)) visit(entry);
      ancestors.delete(value);
    };
    visit(canonical);
  }

  serialize(pretty: boolean): string {
    const canonical = this.#canonical();
    DocumentSerializer.#refuseTooManyRepeatedEntries(canonical);
    return JSON.stringify(canonical, null, pretty ? 2 : 0);
  }
}
