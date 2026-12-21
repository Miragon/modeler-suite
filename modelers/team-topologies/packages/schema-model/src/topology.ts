import { DocumentIdRules, type DocumentIdProblem } from "./ids.js";
import { DocumentParser } from "./schema.js";
import { canonicalize } from "./serialize.js";
import { DOCUMENT_VERSION } from "./types.js";
import type {
  InteractionShape,
  Position,
  Size,
  TeamNode,
  TeamType,
  TextAnnotation,
  TtDocument,
} from "./types.js";

interface Placed {
  readonly position: Position;
  readonly size: Size;
}

/** A diagram and what it can do; the data stays the read-only `document`, a change returns a new one. */
export class Topology {
  private constructor(readonly document: TtDocument) {}

  static of(document: TtDocument): Topology {
    return new Topology(document);
  }

  /** Blank text is a new, empty diagram; text that is no JSON or that the schema refuses throws. */
  static parse(text: string): Topology {
    const result = new DocumentParser(text.trim() === "" ? {} : JSON.parse(text)).result();
    if (!result.ok) throw new Error(result.error);
    return new Topology(result.document);
  }

  /** A diagram with this title and no elements. */
  static empty(title = "Untitled team topology"): Topology {
    return new Topology({
      version: DOCUMENT_VERSION,
      title,
      nodes: [],
      interactions: [],
      flows: [],
      annotations: [],
    });
  }

  /** No team, interaction, flow or annotation; the title alone does not count. */
  isEmpty(): boolean {
    const { nodes, interactions, flows, annotations } = this.document;
    return (
      nodes.length === 0 &&
      interactions.length === 0 &&
      flows.length === 0 &&
      annotations.length === 0
    );
  }

  /** The same diagram as the file writes it, whatever order or rounding the data has. */
  equals(other: Topology): boolean {
    return this.text(false) === other.text(false);
  }

  /**
   * The diagram as deterministic JSON. An empty `annotations` list is left out, so re-saving a
   * model that has no annotations changes nothing but its version stamp. The pretty form is the
   * file on disk and ends with a line break, like the files editors and Git expect; the compact
   * form (share links, local storage) has none.
   */
  text(pretty = true): string {
    const canonical = canonicalize(this.document);
    const output =
      canonical.annotations.length > 0
        ? canonical
        : Object.fromEntries(Object.entries(canonical).filter(([key]) => key !== "annotations"));
    return pretty ? `${JSON.stringify(output, null, 2)}\n` : JSON.stringify(output);
  }

  teamsOfType(type: TeamType): readonly TeamNode[] {
    return this.document.nodes.filter((node) => node.type === type);
  }

  /** An interaction is a shape on the teams' boundary: the teams it overlaps are its parties. */
  partiesOf(interaction: InteractionShape): readonly TeamNode[] {
    return this.document.nodes.filter((node) => Topology.#overlaps(node, interaction));
  }

  /**
   * The annotations whose connector the canvas drops: attached to an element the diagram does not
   * hold, or to another annotation, which takes no connector.
   */
  annotationsWithoutTarget(): readonly {
    readonly annotation: TextAnnotation;
    readonly index: number;
    readonly targetIsAnnotation: boolean;
  }[] {
    const { nodes, interactions, flows, annotations } = this.document;
    const elementIds = new Set([...nodes, ...interactions, ...flows].map((element) => element.id));
    const annotationIds = new Set(annotations.map((annotation) => annotation.id));
    return annotations.flatMap((annotation, index) => {
      const target = annotation.attachedTo;
      if (target === undefined || elementIds.has(target)) return [];
      return [{ annotation, index, targetIsAnnotation: annotationIds.has(target) }];
    });
  }

  /**
   * Every id that would collide on the canvas: a duplicate, the diagram's own id, a diagram-js root
   * id, the name of a built-in object property, or the id of an annotation's connector.
   */
  idProblems(): DocumentIdProblem[] {
    return new DocumentIdRules(this.document).problems();
  }

  /** `other`'s elements added after its own; the title and other tools' fields stay this diagram's. */
  withElementsOf(other: Topology): Topology {
    const { document } = this;
    return new Topology({
      ...document,
      nodes: [...document.nodes, ...other.document.nodes],
      interactions: [...document.interactions, ...other.document.interactions],
      flows: [...document.flows, ...other.document.flows],
      annotations: [...document.annotations, ...other.document.annotations],
    });
  }

  withTitle(title: string): Topology {
    return new Topology({ ...this.document, title });
  }

  static #overlaps(first: Placed, second: Placed): boolean {
    return (
      first.position.x < second.position.x + second.size.width &&
      second.position.x < first.position.x + first.size.width &&
      first.position.y < second.position.y + second.size.height &&
      second.position.y < first.position.y + first.size.height
    );
  }
}
