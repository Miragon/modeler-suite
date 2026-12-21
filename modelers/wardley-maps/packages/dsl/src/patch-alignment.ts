import type { MapEdge, MapElement, WardleyMap } from "@miragon/wardley-schema-model";

/** Matches an edited map to the statements of the map its text was read from. */
export class SourceAlignment {
  readonly #source: WardleyMap;

  constructor(source: WardleyMap) {
    this.#source = source;
  }

  static #identityOf(el: MapElement): string {
    switch (el.elementType) {
      case "annotation":
        return `annotation\0${el.number}`;
      case "attitude":
        return `attitude\0${el.kind}`;
      default:
        return `${el.elementType}\0${el.label}`;
    }
  }

  static #edgeIdentityOf(edge: MapEdge): string {
    return `${edge.edgeType}\0${edge.from}\0${edge.to}`;
  }

  /**
   * Pairs the elements of `edited` with the source statements they continue: same id and name, then
   * the pairing `hint` (same kind), then same name, then same id. Returns edited id -> source id.
   */
  #matchElements(
    edited: WardleyMap,
    hint: ReadonlyMap<string, string> = new Map(),
  ): Map<string, string> {
    const unmatchedSource = new Map(this.#source.elements.map((el) => [el.id, el]));
    const idByEditedId = new Map<string, string>();
    const claim = (editedId: string, sourceId: string) => {
      idByEditedId.set(editedId, sourceId);
      unmatchedSource.delete(sourceId);
    };
    const unclaimed = () => edited.elements.filter((el) => !idByEditedId.has(el.id));
    for (const el of edited.elements) {
      const same = unmatchedSource.get(el.id);
      if (same && SourceAlignment.#identityOf(same) === SourceAlignment.#identityOf(el))
        claim(el.id, el.id);
    }
    for (const el of unclaimed()) {
      const hinted = hint.get(el.id);
      const candidate = hinted === undefined ? undefined : unmatchedSource.get(hinted);
      if (candidate?.elementType === el.elementType) claim(el.id, candidate.id);
    }
    // The name outranks a bare id: a modeler that keeps the ids of its first read holds ids that
    // the re-read text has since given to other statements (rename "Tea", then add a new "Tea").
    const sourceIdsByIdentity = new Map<string, string[]>();
    for (const el of unmatchedSource.values()) {
      const ids = sourceIdsByIdentity.get(SourceAlignment.#identityOf(el)) ?? [];
      ids.push(el.id);
      sourceIdsByIdentity.set(SourceAlignment.#identityOf(el), ids);
    }
    for (const el of unclaimed()) {
      const match = sourceIdsByIdentity.get(SourceAlignment.#identityOf(el))?.shift();
      if (match !== undefined) claim(el.id, match);
    }
    for (const el of unclaimed()) {
      if (unmatchedSource.get(el.id)?.elementType === el.elementType) claim(el.id, el.id);
    }
    return idByEditedId;
  }

  /**
   * Gives every element and edge of the edited map the id of the source statement it continues (see
   * `#matchElements`; `previous` supplies the hint), so keys line up with the source lines, and puts
   * them in source order. New ones keep their id, made unique against the source ids.
   */
  align(edited: WardleyMap, previous: WardleyMap | undefined): WardleyMap {
    const source = this.#source;
    const hint = previous ? this.#matchElements(previous) : undefined;
    const idByEditedId = this.#matchElements(edited, hint);
    const usedIds = new Set([...source.elements.map((el) => el.id), ...idByEditedId.values()]);
    const freshId = (id: string): string => {
      let candidate = id;
      for (let suffix = 2; usedIds.has(candidate); suffix++) candidate = `${id}~${suffix}`;
      usedIds.add(candidate);
      return candidate;
    };
    for (const el of edited.elements) {
      if (!idByEditedId.has(el.id)) idByEditedId.set(el.id, freshId(el.id));
    }
    const rename = (id: string): string => idByEditedId.get(id) ?? id;
    const elements = edited.elements.map((el): MapElement => {
      const renamed = { ...el, id: rename(el.id) } as MapElement;
      if (renamed.elementType === "component" && renamed.pipelineId !== undefined) {
        return { ...renamed, pipelineId: rename(renamed.pipelineId) };
      }
      if (renamed.elementType === "pipeline") {
        return { ...renamed, childIds: renamed.childIds.map(rename) };
      }
      return renamed;
    });
    const edges = SourceAlignment.#alignEdges(
      source.edges,
      edited.edges.map((edge) => ({ ...edge, from: rename(edge.from), to: rename(edge.to) })),
    );
    return {
      ...edited,
      elements: SourceAlignment.#inSourceOrder(elements, source.elements),
      edges: SourceAlignment.#inSourceOrder(edges, source.edges),
    };
  }

  static #alignEdges(sourceEdges: readonly MapEdge[], editedEdges: readonly MapEdge[]): MapEdge[] {
    const unmatchedSource = new Map(sourceEdges.map((edge) => [edge.id, edge]));
    const idByIndex = new Map<number, string>();
    const claim = (index: number, id: string) => {
      idByIndex.set(index, id);
      unmatchedSource.delete(id);
    };
    editedEdges.forEach((edge, index) => {
      const same = unmatchedSource.get(edge.id);
      if (same && SourceAlignment.#edgeIdentityOf(same) === SourceAlignment.#edgeIdentityOf(edge))
        claim(index, edge.id);
    });
    editedEdges.forEach((edge, index) => {
      if (idByIndex.has(index)) return;
      const match = [...unmatchedSource.values()].find(
        (candidate) =>
          SourceAlignment.#edgeIdentityOf(candidate) === SourceAlignment.#edgeIdentityOf(edge),
      );
      if (match) claim(index, match.id);
    });
    editedEdges.forEach((edge, index) => {
      if (idByIndex.has(index)) return;
      if (unmatchedSource.get(edge.id)?.edgeType === edge.edgeType) claim(index, edge.id);
    });
    const usedIds = new Set([...sourceEdges.map((edge) => edge.id), ...idByIndex.values()]);
    return editedEdges.map((edge, index) => {
      let id = idByIndex.get(index);
      if (id === undefined) {
        id = edge.id;
        for (let suffix = 2; usedIds.has(id); suffix++) id = `${edge.id}~${suffix}`;
        usedIds.add(id);
      }
      return { ...edge, id };
    });
  }

  static #inSourceOrder<T extends { readonly id: string }>(
    items: readonly T[],
    sourceItems: readonly { readonly id: string }[],
  ): T[] {
    const sourceIndex = new Map(sourceItems.map((item, index) => [item.id, index]));
    const position = (item: T) => sourceIndex.get(item.id) ?? Number.POSITIVE_INFINITY;
    return items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => position(a.item) - position(b.item) || a.index - b.index)
      .map(({ item }) => item);
  }
}
