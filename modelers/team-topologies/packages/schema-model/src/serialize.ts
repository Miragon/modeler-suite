/** Byte-stable JSON (sorted, fixed key order, rounded), for diffs and stable share links. */

import {
  ANNOTATION_FIELDS,
  DOCUMENT_FIELDS,
  FLOW_FIELDS,
  INTERACTION_FIELDS,
  TEAM_NODE_FIELDS,
} from "./foreign.js";
import { CanonicalCopier } from "./canonical-copy.js";
import { DOCUMENT_VERSION } from "./types.js";
import type {
  FlowShape,
  InteractionShape,
  Position,
  Size,
  TeamNode,
  TextAnnotation,
  TtDocument,
} from "./types.js";

/** One document brought into canonical form: sorted, rounded, version-stamped. */
class DocumentCanonicalizer {
  readonly #copier = new CanonicalCopier();

  /** Round to 2 decimals to strip floating-point drift from drag operations. */
  static #round(n: number): number {
    return Math.round(n * 100) / 100;
  }

  static #position(p: Position): Position {
    return { x: DocumentCanonicalizer.#round(p.x), y: DocumentCanonicalizer.#round(p.y) };
  }

  static #size(s: Size): Size {
    return {
      width: DocumentCanonicalizer.#round(s.width),
      height: DocumentCanonicalizer.#round(s.height),
    };
  }

  static #byId(a: { id: string }, b: { id: string }): number {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  /** Drops undefined fields and applies a fixed key order to a node. */
  #node(n: TeamNode): TeamNode {
    const out: TeamNode = {
      id: n.id,
      type: n.type,
      label: n.label,
      position: DocumentCanonicalizer.#position(n.position),
      size: DocumentCanonicalizer.#size(n.size),
      ...(n.description ? { description: n.description } : {}),
      ...(n.fill ? { fill: n.fill } : {}),
      ...(n.stroke ? { stroke: n.stroke } : {}),
    };
    return this.#copier.withForeignFields(out, n, TEAM_NODE_FIELDS);
  }

  #interaction(e: InteractionShape): InteractionShape {
    const out: InteractionShape = {
      id: e.id,
      mode: e.mode,
      position: DocumentCanonicalizer.#position(e.position),
      size: DocumentCanonicalizer.#size(e.size),
      ...(e.label ? { label: e.label } : {}),
      ...(e.fill ? { fill: e.fill } : {}),
      ...(e.stroke ? { stroke: e.stroke } : {}),
    };
    return this.#copier.withForeignFields(out, e, INTERACTION_FIELDS);
  }

  #flow(f: FlowShape): FlowShape {
    const out: FlowShape = {
      id: f.id,
      position: DocumentCanonicalizer.#position(f.position),
      size: DocumentCanonicalizer.#size(f.size),
      ...(f.label ? { label: f.label } : {}),
    };
    return this.#copier.withForeignFields(out, f, FLOW_FIELDS);
  }

  #annotation(a: TextAnnotation): TextAnnotation {
    const out: TextAnnotation = {
      id: a.id,
      text: a.text,
      position: DocumentCanonicalizer.#position(a.position),
      size: DocumentCanonicalizer.#size(a.size),
      ...(a.attachedTo ? { attachedTo: a.attachedTo } : {}),
    };
    return this.#copier.withForeignFields(out, a, ANNOTATION_FIELDS);
  }

  document(doc: TtDocument): TtDocument {
    const byId = DocumentCanonicalizer.#byId;
    return this.#copier.withForeignFields(
      {
        version: DOCUMENT_VERSION,
        title: doc.title,
        nodes: [...doc.nodes].map((node) => this.#node(node)).sort(byId),
        interactions: [...doc.interactions]
          .map((interaction) => this.#interaction(interaction))
          .sort(byId),
        flows: [...doc.flows].map((flow) => this.#flow(flow)).sort(byId),
        annotations: [...doc.annotations]
          .map((annotation) => this.#annotation(annotation))
          .sort(byId),
      },
      doc,
      DOCUMENT_FIELDS,
    );
  }
}

/**
 * Returns a canonicalised copy of a document (sorted, rounded, version-stamped). Fields the
 * modeler does not know follow the known ones, sorted by name. A value of such a field that sits
 * in several places of the document is copied at each of them, and its entries count at every
 * place after the first: past 1,000,000 such repeated entries it throws, and so does a value that
 * contains itself. A document that shares nothing has no such limit.
 */
export function canonicalize(doc: TtDocument): TtDocument {
  return new DocumentCanonicalizer().document(doc);
}
