import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { readBackIds } from "@miragon/wardley-dsl";
import type { WardleyExporter } from "../io/index.js";
import { PipelineMembership } from "../pipeline/index.js";
import {
  isWardleyConnection,
  isWardleyShape,
  type WardleyConnection,
  type WardleyShape,
  type WardleyShapeType,
} from "../model/index.js";
import {
  ExploreGraphWalk,
  type ExploreGraph,
  type ExploreGraphElement,
  type ExploreGraphElementKind,
  type ExploreGraphLink,
} from "./explore-graph.js";

const LINK_ID_PREFIX = "link:";

const COMMENTARY_TYPES: ReadonlySet<WardleyShapeType> = new Set([
  "note",
  "annotation",
  "accelerator",
  "attitude",
  "drawing",
]);

export type GraphKind = ExploreGraphElementKind | "link";
export type ExploredElement = WardleyShape | WardleyConnection;

/**
 * The graph of the canvas, keyed by document ids: the ids an element keeps across a re-import,
 * also when it was created on the canvas (`shape_3`) since the text was last read.
 */
export interface CanvasGraph {
  readonly graph: ExploreGraph;
  readonly nodes: ReadonlySet<string>;
  readonly kindById: ReadonlyMap<string, GraphKind>;
  readonly idByElement: ReadonlyMap<unknown, string>;
  readonly elementById: ReadonlyMap<string, ExploredElement>;
  /** Commentary and the links to it, which the pick phase leaves out. */
  readonly commentary: ReadonlySet<string>;
}

export const EMPTY_GRAPH: CanvasGraph = {
  graph: { elements: [], links: [] },
  nodes: new Set(),
  kindById: new Map(),
  idByElement: new Map(),
  elementById: new Map(),
  commentary: new Set(),
};

/** Reads the graph explore mode walks from the elements on the canvas. */
export class CanvasGraphReader {
  readonly #elementRegistry: ElementRegistry;
  readonly #exporter: WardleyExporter;

  constructor(elementRegistry: ElementRegistry, exporter: WardleyExporter) {
    this.#elementRegistry = elementRegistry;
    this.#exporter = exporter;
  }

  /** The pipelines and their members, as the element registry holds them now. */
  get #pipelines(): PipelineMembership {
    return new PipelineMembership(this.#elementRegistry);
  }

  read(): CanvasGraph {
    const documentIds = this.#documentIds();
    const documentIdOf = (canvasId: string) => documentIds.get(canvasId) ?? canvasId;
    const elements: ExploreGraphElement[] = [];
    const links: ExploreGraphLink[] = [];
    const kindById = new Map<string, GraphKind>();
    const idByElement = new Map<unknown, string>();
    const elementById = new Map<string, ExploredElement>();
    const remember = (element: ExploredElement, id: string, kind: GraphKind) => {
      kindById.set(id, kind);
      idByElement.set(element, id);
      elementById.set(id, element);
    };
    for (const element of this.#elementRegistry.getAll() as unknown[]) {
      if (isWardleyShape(element)) {
        const graphElement = this.#graphElementOf(element, documentIdOf);
        elements.push(graphElement);
        remember(element, graphElement.id, graphElement.kind);
      } else if (isWardleyConnection(element) && element.source && element.target) {
        const link: ExploreGraphLink = {
          id: `${LINK_ID_PREFIX}${element.id}`,
          kind: element.wardleyType,
          from: documentIdOf(element.source.id),
          to: documentIdOf(element.target.id),
        };
        links.push(link);
        remember(element, link.id, "link");
      }
    }
    const graph = { elements, links };
    const isCommentary = (id: string) => kindById.get(id) === "commentary";
    const commentary = new Set([
      ...elements.filter((element) => element.kind === "commentary").map(({ id }) => id),
      ...links
        .filter((link) => isCommentary(link.from) || isCommentary(link.to))
        .map(({ id }) => id),
    ]);
    return {
      graph,
      nodes: new Set(new ExploreGraphWalk(graph).nodeIds()),
      kindById,
      idByElement,
      elementById,
      commentary,
    };
  }

  #graphElementOf(
    shape: WardleyShape,
    documentIdOf: (canvasId: string) => string,
  ): ExploreGraphElement {
    const id = documentIdOf(shape.id);
    switch (shape.wardleyType) {
      case "anchor":
      case "submap":
        return { id, kind: "node" };
      case "component": {
        const anchored = this.#pipelines.pipelineAnchoredBy(shape);
        return {
          id,
          kind: "node",
          pipelineId: shape.pipelineId === undefined ? undefined : documentIdOf(shape.pipelineId),
          anchorOfPipeline: anchored === undefined ? undefined : documentIdOf(anchored.id),
        };
      }
      case "pipeline":
        return {
          id,
          kind: this.#pipelines.anchorComponentOf(shape) ? "pipelineFrame" : "node",
        };
      default:
        return { id, kind: COMMENTARY_TYPES.has(shape.wardleyType) ? "commentary" : "other" };
    }
  }

  /** Document id by canvas id (identity where the map cannot be read). */
  #documentIds(): ReadonlyMap<string, string> {
    try {
      return readBackIds(this.#exporter.export());
    } catch {
      return new Map();
    }
  }
}
