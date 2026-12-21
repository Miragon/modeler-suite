/*
 * A view's boundaries and groups as the one strict tree dagre takes (SPEC 4.1, 4.3); an element
 * belongs to the innermost frame that lists it.
 */
import { groupKey, type ElementId, type ViewMembers } from "@miragon/c4-schema-model";

export type ClusterKey = string;

interface Cluster {
  readonly key: ClusterKey;
  readonly kind: "boundary" | "group";
  /** What `ViewGeometry` stores the frame under: the boundary's element id, the group's `groupKey`. */
  readonly frameKey: string;
  readonly members: readonly ElementId[];
  readonly parent: ClusterKey | undefined;
  readonly children: readonly ClusterKey[];
  readonly elements: readonly ElementId[];
  readonly depth: number;
  /** Drawn: it holds an element at some depth, or it is a boundary (drawn also when empty). */
  readonly present: boolean;
  /** A boundary that holds nothing drawn: a fixed box of its own instead of a frame around members. */
  readonly leaf: boolean;
}

export interface ClusterTree {
  readonly clusters: ReadonlyMap<ClusterKey, Cluster>;
  readonly bottomUp: readonly ClusterKey[];
  readonly clusterOf: ReadonlyMap<ElementId, ClusterKey>;
  /** The frames around an element, a leaf boundary or a frame: innermost first, the key itself excluded. */
  ancestors(key: string): readonly ClusterKey[];
}

/** The frames of one view's members as a tree of clusters. */
export class Clusters {
  readonly #members: ViewMembers;

  constructor(members: ViewMembers) {
    this.#members = members;
  }

  static #boundaryKey(elementId: ElementId): ClusterKey {
    return `boundary:${elementId}`;
  }

  /** `group:<scopeId>/<path>`: a model-level group and a system's group may share a path. */
  static #groupClusterKey(group: ViewMembers["groups"][number]): ClusterKey {
    return `group:${groupKey(group.scopeId, group.path)}`;
  }

  tree(): ClusterTree {
    const members = this.#members;
    const inView = new Set(members.elements);
    const drafts = new Map<ClusterKey, Draft>();
    this.#draftBoundaries(inView, drafts);
    this.#draftGroups(inView, drafts);
    for (const draft of drafts.values()) {
      if (draft.explicitParent) Clusters.#setParent(drafts, draft.key, draft.explicitParent);
    }
    Clusters.#attachRootGroupsToBoundaries(drafts);
    Clusters.#moveListedBoundariesIntoGroups(drafts);
    return Clusters.#finish(drafts, members.elements);
  }

  #draftBoundaries(inView: ReadonlySet<ElementId>, drafts: Map<ClusterKey, Draft>): void {
    const members = this.#members;
    const boundaryIds = new Set(members.boundaries.map((boundary) => boundary.elementId));
    for (const boundary of members.boundaries) {
      const key = Clusters.#boundaryKey(boundary.elementId);
      if (drafts.has(key)) continue;
      const parentId = boundary.parentId;
      drafts.set(key, {
        key,
        kind: "boundary",
        frameKey: boundary.elementId,
        members: Clusters.#unique(boundary.members.filter((id) => inView.has(id))),
        listedBoundaries: [],
        parent: undefined,
        explicitParent:
          parentId !== undefined && parentId !== boundary.elementId && boundaryIds.has(parentId)
            ? Clusters.#boundaryKey(parentId)
            : undefined,
      });
    }
  }

  #draftGroups(inView: ReadonlySet<ElementId>, drafts: Map<ClusterKey, Draft>): void {
    const members = this.#members;
    const firstByKey = new Map<ClusterKey, ViewMembers["groups"][number]>();
    for (const group of members.groups) {
      if (!firstByKey.has(Clusters.#groupClusterKey(group)))
        firstByKey.set(Clusters.#groupClusterKey(group), group);
    }
    for (const group of members.groups) {
      const key = Clusters.#groupClusterKey(group);
      if (drafts.has(key)) continue;
      const outer = [...firstByKey.values()]
        .filter(
          (other) =>
            other.scopeId === group.scopeId &&
            other.depth < group.depth &&
            Clusters.#isOuterGroupPath(other.path, group.path),
        )
        .sort((first, second) => second.path.length - first.path.length)[0];
      drafts.set(key, {
        key,
        kind: "group",
        frameKey: groupKey(group.scopeId, group.path),
        members: Clusters.#unique(group.members.filter((id) => inView.has(id))),
        listedBoundaries: Clusters.#unique(
          group.members
            .filter((id) => !inView.has(id) && drafts.has(Clusters.#boundaryKey(id)))
            .map(Clusters.#boundaryKey),
        ),
        parent: undefined,
        explicitParent: outer === undefined ? undefined : Clusters.#groupClusterKey(outer),
      });
    }
  }

  /**
   * `Outer` holds `Outer/Inner` for any one-character `structurizr.groupSeparator`, but not
   * `Outerwear`; the depth check above keeps a sibling such as `Outer Services` (depth 0) out of it.
   */
  static #isOuterGroupPath(outer: string, inner: string): boolean {
    if (outer.length === 0 || inner.length <= outer.length || !inner.startsWith(outer))
      return false;
    return !/[\p{L}\p{N}]/u.test(inner.charAt(outer.length));
  }

  /** A group of the model's elements sits inside the innermost boundary that holds all of them. */
  static #attachRootGroupsToBoundaries(drafts: Map<ClusterKey, Draft>): void {
    const boundaries = [...drafts.values()].filter((draft) => draft.kind === "boundary");
    for (const group of drafts.values()) {
      if (group.kind !== "group" || group.parent !== undefined) continue;
      const elements = Clusters.#groupElements(drafts, group);
      const listed = Clusters.#groupListedBoundaries(drafts, group);
      if (elements.size === 0 && listed.size === 0) continue;
      let innermost: Draft | undefined;
      let innermostDepth = -1;
      for (const boundary of boundaries) {
        const holdsAll =
          [...elements].every((id) => Clusters.#boundaryHolds(drafts, boundary.key, id)) &&
          [...listed].every((key) => Clusters.#isStrictlyUnder(drafts, key, boundary.key));
        const depth = Clusters.#ancestorsOf(drafts, boundary.key).length;
        if (holdsAll && depth > innermostDepth) {
          innermost = boundary;
          innermostDepth = depth;
        }
      }
      if (innermost) Clusters.#setParent(drafts, group.key, innermost.key);
    }
  }

  /** A group that names a boundary (a group of systems in a container view) draws around its frame. */
  static #moveListedBoundariesIntoGroups(drafts: Map<ClusterKey, Draft>): void {
    for (const group of drafts.values()) {
      for (const listed of group.listedBoundaries) {
        const boundary = drafts.get(listed);
        if (boundary && boundary.parent === group.parent)
          Clusters.#setParent(drafts, listed, group.key);
      }
    }
  }

  static #groupElements(drafts: ReadonlyMap<ClusterKey, Draft>, group: Draft): Set<ElementId> {
    const elements = new Set(group.members);
    for (const draft of drafts.values()) {
      if (draft.kind === "group" && Clusters.#isStrictlyUnder(drafts, draft.key, group.key)) {
        for (const id of draft.members) elements.add(id);
      }
    }
    return elements;
  }

  static #groupListedBoundaries(
    drafts: ReadonlyMap<ClusterKey, Draft>,
    group: Draft,
  ): Set<ClusterKey> {
    const listed = new Set(group.listedBoundaries);
    for (const draft of drafts.values()) {
      if (draft.kind === "group" && Clusters.#isStrictlyUnder(drafts, draft.key, group.key)) {
        for (const key of draft.listedBoundaries) listed.add(key);
      }
    }
    return listed;
  }

  static #boundaryHolds(
    drafts: ReadonlyMap<ClusterKey, Draft>,
    boundary: ClusterKey,
    id: ElementId,
  ): boolean {
    for (const draft of drafts.values()) {
      if (draft.kind !== "boundary" || !draft.members.includes(id)) continue;
      if (draft.key === boundary || Clusters.#isStrictlyUnder(drafts, draft.key, boundary))
        return true;
    }
    return false;
  }

  static #isStrictlyUnder(
    drafts: ReadonlyMap<ClusterKey, Draft>,
    key: ClusterKey,
    outer: ClusterKey,
  ): boolean {
    return Clusters.#ancestorsOf(drafts, key).includes(outer);
  }

  static #ancestorsOf(drafts: ReadonlyMap<ClusterKey, Draft>, key: ClusterKey): ClusterKey[] {
    const chain: ClusterKey[] = [];
    let parent = drafts.get(key)?.parent;
    while (parent !== undefined && !chain.includes(parent) && parent !== key) {
      chain.push(parent);
      parent = drafts.get(parent)?.parent;
    }
    return chain;
  }

  /** Refuses a parent that would close a cycle, so a malformed projection still yields a tree. */
  static #setParent(drafts: Map<ClusterKey, Draft>, key: ClusterKey, parent: ClusterKey): void {
    const draft = drafts.get(key);
    if (!draft || !drafts.has(parent) || parent === key) return;
    if (Clusters.#ancestorsOf(drafts, parent).includes(key)) return;
    draft.parent = parent;
  }

  static #finish(
    drafts: ReadonlyMap<ClusterKey, Draft>,
    elements: readonly ElementId[],
  ): ClusterTree {
    const order = [...drafts.keys()];
    const children = new Map<ClusterKey, ClusterKey[]>(order.map((key) => [key, []]));
    for (const draft of drafts.values()) {
      if (draft.parent !== undefined) children.get(draft.parent)?.push(draft.key);
    }
    const depth = new Map<ClusterKey, number>(
      order.map((key) => [key, Clusters.#ancestorsOf(drafts, key).length]),
    );
    const clusterOf = Clusters.#innermostClusters(drafts, elements, depth);
    const assigned = new Map<ClusterKey, ElementId[]>(order.map((key) => [key, []]));
    for (const id of Clusters.#unique(elements)) {
      const key = clusterOf.get(id);
      if (key !== undefined) assigned.get(key)?.push(id);
    }
    const bottomUp = [...order].sort(
      (first, second) =>
        (depth.get(second) ?? 0) - (depth.get(first) ?? 0) ||
        order.indexOf(first) - order.indexOf(second),
    );
    const present = new Map<ClusterKey, boolean>();
    const clusters = new Map<ClusterKey, Cluster>();
    for (const key of bottomUp) {
      const draft = drafts.get(key);
      if (!draft) continue;
      const ownElements = assigned.get(key) ?? [];
      const kids = children.get(key) ?? [];
      const holdsDrawn = ownElements.length > 0 || kids.some((kid) => present.get(kid) === true);
      present.set(key, holdsDrawn || draft.kind === "boundary");
      clusters.set(key, {
        key,
        kind: draft.kind,
        frameKey: draft.frameKey,
        members: draft.members,
        parent: draft.parent,
        children: kids,
        elements: ownElements,
        depth: depth.get(key) ?? 0,
        present: present.get(key) === true,
        leaf: draft.kind === "boundary" && !holdsDrawn,
      });
    }
    const ordered = new Map(
      order.flatMap((key) => {
        const cluster = clusters.get(key);
        return cluster ? [[key, cluster] as const] : [];
      }),
    );
    const known = new Map<string, readonly ClusterKey[]>();
    return {
      clusters: ordered,
      bottomUp,
      clusterOf,
      ancestors: (key) => {
        const cached = known.get(key);
        if (cached) return cached;
        const own = clusterOf.get(key);
        const chain =
          own === undefined
            ? Clusters.#ancestorsOf(drafts, key)
            : [own, ...Clusters.#ancestorsOf(drafts, own)];
        known.set(key, chain);
        return chain;
      },
    };
  }

  static #innermostClusters(
    drafts: ReadonlyMap<ClusterKey, Draft>,
    elements: readonly ElementId[],
    depth: ReadonlyMap<ClusterKey, number>,
  ): Map<ElementId, ClusterKey> {
    const clusterOf = new Map<ElementId, ClusterKey>();
    const deepest = new Map<ElementId, number>();
    const inView = new Set(elements);
    for (const draft of drafts.values()) {
      const ownDepth = depth.get(draft.key) ?? 0;
      for (const id of draft.members) {
        if (!inView.has(id)) continue;
        if (ownDepth > (deepest.get(id) ?? -1)) {
          deepest.set(id, ownDepth);
          clusterOf.set(id, draft.key);
        }
      }
    }
    return clusterOf;
  }

  static #unique<T>(values: readonly T[]): T[] {
    return [...new Set(values)];
  }
}

interface Draft {
  readonly key: ClusterKey;
  readonly kind: "boundary" | "group";
  readonly frameKey: string;
  readonly members: ElementId[];
  readonly listedBoundaries: ClusterKey[];
  parent: ClusterKey | undefined;
  readonly explicitParent: ClusterKey | undefined;
}
