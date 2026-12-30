import { DocumentIdRules, type DocumentIdProblem } from "./ids.js";
import { interactionEnds, lanesStackedAbove } from "./interactions.js";
import { DocumentParser } from "./schema.js";
import { canonicalize } from "./serialize.js";
import { DOCUMENT_VERSION } from "./types.js";
import type { InteractionShape, TeamNode, TeamType, TextAnnotation, TtDocument } from "./types.js";

/** A diagram and what it can do; the data stays the read-only `document`, a change returns a new one. */
export class Topology {
  #parties: ReadonlyMap<InteractionShape, readonly TeamNode[]> | undefined;
  #lanesAbove: ReadonlyMap<InteractionShape, readonly TeamNode[]> | undefined;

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

  /**
   * The teams an interaction relates, read from where it lies (`interactionEnds`): the two it
   * connects, the upper or the left one first. Where that names no two, the teams it overlaps, in the
   * file's order and without one drawn around another of them.
   */
  partiesOf(interaction: InteractionShape): readonly TeamNode[] {
    // read for every interaction at once: sorting the teams anew for each would cost far more
    this.#parties ??= this.#partiesOfEach(this.document.interactions);
    return (
      this.#parties.get(interaction) ?? this.#partiesOfEach([interaction]).get(interaction) ?? []
    );
  }

  /**
   * The lanes a platform serves through one of the diagram's interactions besides the one that it is
   * seated on: those stacked above it, the nearest first (`lanesStackedAbove`). `partiesOf` leaves them
   * out, since the interaction lies on none of them.
   */
  lanesServedAbove(interaction: InteractionShape): readonly TeamNode[] {
    this.#lanesAbove ??= this.#lanesAboveEach();
    return this.#lanesAbove.get(interaction) ?? [];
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

  #lanesAboveEach(): ReadonlyMap<InteractionShape, readonly TeamNode[]> {
    const { nodes, interactions } = this.document;
    const teamById = new Map(nodes.map((team) => [team.id, team]));
    return new Map(
      lanesStackedAbove(this.document).map(({ index, lanes }) => [
        interactions[index]!,
        lanes.flatMap((id) => teamById.get(id) ?? []),
      ]),
    );
  }

  #partiesOfEach(
    interactions: readonly InteractionShape[],
  ): ReadonlyMap<InteractionShape, readonly TeamNode[]> {
    const { nodes } = this.document;
    const teamById = new Map(nodes.map((team) => [team.id, team]));
    return new Map(
      interactionEnds({ nodes, interactions }).map(({ index, between, overlaps }) => [
        interactions[index]!,
        (between ?? overlaps).flatMap((id) => teamById.get(id) ?? []),
      ]),
    );
  }
}
