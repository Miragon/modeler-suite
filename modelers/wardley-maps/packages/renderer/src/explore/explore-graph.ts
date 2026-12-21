export type ExploreDirection = "dependencies" | "dependents";

export type ExploreGraphElementKind = "node" | "pipelineFrame" | "commentary" | "other";

export interface ExploreGraphElement {
  readonly id: string;
  readonly kind: ExploreGraphElementKind;
  readonly pipelineId?: string | undefined;
  /** The pipeline this component anchors: the one of its name that it is no member of. */
  readonly anchorOfPipeline?: string | undefined;
}

export interface ExploreGraphLink {
  readonly id: string;
  readonly kind: "dependency" | "flow";
  /** The more visible end, which needs `to`. */
  readonly from: string;
  readonly to: string;
}

export interface ExploreGraph {
  readonly elements: readonly ExploreGraphElement[];
  readonly links: readonly ExploreGraphLink[];
}

/** Walks an explore graph: the neighbours and chains of a node, and what a set of revealed nodes shows. */
export class ExploreGraphWalk {
  constructor(private readonly graph: ExploreGraph) {}

  nodeIds(): string[] {
    return ExploreGraphWalk.#nodesOf(this.graph).map((node) => node.id);
  }

  neighboursOf(nodeId: string, direction: ExploreDirection): string[] {
    return [...(ExploreGraphWalk.#dependencyAdjacency(this.graph, direction).get(nodeId) ?? [])];
  }

  chainOf(nodeId: string, direction: ExploreDirection): string[] {
    const adjacency = ExploreGraphWalk.#dependencyAdjacency(this.graph, direction);
    const reached = new Set<string>([nodeId]);
    const chain: string[] = [];
    const queue = [nodeId];
    for (let index = 0; index < queue.length; index++) {
      for (const neighbour of adjacency.get(queue[index]!) ?? []) {
        if (reached.has(neighbour)) continue;
        reached.add(neighbour);
        chain.push(neighbour);
        queue.push(neighbour);
      }
    }
    return chain;
  }

  /**
   * Members follow their pipeline's anchor onto the canvas, so a revealed anchor never sits on an
   * empty pipeline. A standalone pipeline is a node itself and anchors its own members.
   */
  visibleNodeIds(visible: ReadonlySet<string>): Set<string> {
    const nodes = ExploreGraphWalk.#nodesOf(this.graph);
    const members = ExploreGraphWalk.#membersByHolder(nodes);
    const queue = nodes.map((node) => node.id).filter((id) => visible.has(id));
    const shown = new Set(queue);
    for (let index = 0; index < queue.length; index++) {
      for (const member of members.get(queue[index]!) ?? []) {
        if (shown.has(member)) continue;
        shown.add(member);
        queue.push(member);
      }
    }
    return shown;
  }

  hiddenNeighbourCount(
    visible: ReadonlySet<string>,
    nodeId: string,
    direction: ExploreDirection,
  ): number {
    const shown = this.visibleNodeIds(visible);
    return this.neighboursOf(nodeId, direction).filter((id) => !shown.has(id)).length;
  }

  hiddenChainCount(
    visible: ReadonlySet<string>,
    nodeId: string,
    direction: ExploreDirection,
  ): number {
    const shown = this.visibleNodeIds(visible);
    return this.chainOf(nodeId, direction).filter((id) => !shown.has(id)).length;
  }

  /** Commentary waits until every node shows, so that showing all gives back the whole map. */
  visibleElementIds(visible: ReadonlySet<string>): Set<string> {
    const shownNodes = this.visibleNodeIds(visible);
    const shownPipelines = new Set(
      ExploreGraphWalk.#nodesOf(this.graph)
        .filter((node) => shownNodes.has(node.id))
        .flatMap((node) => [node.pipelineId, node.anchorOfPipeline])
        .filter((pipelineId): pipelineId is string => pipelineId !== undefined),
    );
    const everyNodeShown = this.nodeIds().every((id) => shownNodes.has(id));
    const isShown = (element: ExploreGraphElement): boolean => {
      switch (element.kind) {
        case "node":
          return shownNodes.has(element.id);
        case "pipelineFrame":
          return shownPipelines.has(element.id);
        case "commentary":
          return everyNodeShown;
        case "other":
          return false;
      }
    };
    const shown = new Set(this.graph.elements.filter(isShown).map((element) => element.id));
    for (const link of this.graph.links) {
      if (shown.has(link.from) && shown.has(link.to)) shown.add(link.id);
    }
    return shown;
  }

  static #nodesOf(graph: ExploreGraph): ExploreGraphElement[] {
    return graph.elements.filter((element) => element.kind === "node");
  }

  static #appendTo(lists: Map<string, string[]>, key: string, value: string): void {
    const list = lists.get(key);
    if (!list) lists.set(key, [value]);
    else if (!list.includes(value)) list.push(value);
  }

  /**
   * The members each node brings onto the canvas: the members of the pipeline it anchors, or its own
   * as a standalone pipeline.
   */
  static #membersByHolder(nodes: readonly ExploreGraphElement[]): Map<string, string[]> {
    const nodeIdSet = new Set(nodes.map((node) => node.id));
    const anchorByPipeline = new Map<string, string>();
    for (const node of nodes) {
      if (node.anchorOfPipeline !== undefined) anchorByPipeline.set(node.anchorOfPipeline, node.id);
    }
    const members = new Map<string, string[]>();
    for (const node of nodes) {
      if (node.pipelineId === undefined) continue;
      const holder =
        anchorByPipeline.get(node.pipelineId) ??
        (nodeIdSet.has(node.pipelineId) ? node.pipelineId : undefined);
      if (holder !== undefined && holder !== node.id)
        ExploreGraphWalk.#appendTo(members, holder, node.id);
    }
    return members;
  }

  /**
   * Dependency links, and a pipeline's membership as one more step: its anchor or the standalone
   * pipeline needs its members, so a chain goes on below a pipeline and up from a member.
   */
  static #dependencyAdjacency(
    graph: ExploreGraph,
    direction: ExploreDirection,
  ): Map<string, string[]> {
    const nodes = new Set(ExploreGraphWalk.#nodesOf(graph).map((node) => node.id));
    const adjacency = new Map<string, string[]>();
    const step = (from: string, to: string) => {
      const [start, end] = direction === "dependencies" ? [from, to] : [to, from];
      if (start !== end && nodes.has(start) && nodes.has(end))
        ExploreGraphWalk.#appendTo(adjacency, start, end);
    };
    for (const link of graph.links) {
      if (link.kind === "dependency") step(link.from, link.to);
    }
    for (const [holder, members] of ExploreGraphWalk.#membersByHolder(
      ExploreGraphWalk.#nodesOf(graph),
    )) {
      for (const member of members) step(holder, member);
    }
    return adjacency;
  }
}
