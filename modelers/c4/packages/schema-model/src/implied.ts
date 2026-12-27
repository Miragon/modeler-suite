import type { Ancestry, ElementId, FieldSource, Relationship, RelationshipEvent } from "./types.js";

const NO_SOURCE: FieldSource = {
  form: "absent",
  statement: -1,
  token: undefined,
  editable: false,
  reason: undefined,
};

const IMPLIED_FIELDS: Relationship["fields"] = {
  description: NO_SOURCE,
  technology: NO_SOURCE,
  tags: NO_SOURCE,
  url: NO_SOURCE,
};

/**
 * The implied relationships of the explicit ones, in creation order (R-DSL §10.1, SPEC 4.1): for
 * every pair of ancestors-or-self not related by ancestry, unless a relationship (unless-any) or
 * one with the same description (unless-same) exists. A duplicate explicit one (`Element.has`)
 * implies nothing. An implied relationship carries its origin's tags, as Structurizr's styles and
 * `relationship.tag` read them.
 */
export function impliedRelationships(
  events: readonly RelationshipEvent[],
  ancestry: Ancestry,
): Relationship[] {
  const state = new RelationshipState();
  const chains = new AncestryChains(ancestry);
  const implied: Relationship[] = [];
  for (const { relationship, strategy } of events) {
    if (
      state.hasSame(relationship.sourceId, relationship.destinationId, relationship.description)
    ) {
      continue;
    }
    state.add(relationship);
    if (strategy === "none") continue;
    for (const source of chains.selfAndAncestors(relationship.sourceId)) {
      for (const destination of chains.selfAndAncestors(relationship.destinationId)) {
        if (!chains.impliedIsAllowed(source, destination)) continue;
        const exists =
          strategy === "unless-any"
            ? state.hasAny(source, destination)
            : state.hasSame(source, destination, relationship.description);
        if (exists) continue;
        const created = state.createImplied(relationship, source, destination);
        state.add(created);
        implied.push(created);
      }
    }
  }
  return implied;
}

class RelationshipState {
  private readonly outgoing = new Map<ElementId, Relationship[]>();
  private readonly impliedPerPair = new Map<string, number>();

  add(relationship: Relationship): void {
    const list = this.outgoing.get(relationship.sourceId);
    if (list) list.push(relationship);
    else this.outgoing.set(relationship.sourceId, [relationship]);
  }

  hasAny(source: ElementId, destination: ElementId): boolean {
    return (this.outgoing.get(source) ?? []).some(
      (relationship) => relationship.destinationId === destination,
    );
  }

  hasSame(source: ElementId, destination: ElementId, description: string): boolean {
    return (this.outgoing.get(source) ?? []).some(
      (relationship) =>
        relationship.destinationId === destination && relationship.description === description,
    );
  }

  createImplied(origin: Relationship, source: ElementId, destination: ElementId): Relationship {
    const pair = `${source}->${destination}`;
    const count = (this.impliedPerPair.get(pair) ?? 0) + 1;
    this.impliedPerPair.set(pair, count);
    const key = count === 1 ? `implied:${pair}` : undefined;
    return {
      key,
      canvasKey: key ?? `implied:${pair}#${count}`,
      identifier: undefined,
      sourceId: source,
      destinationId: destination,
      description: origin.description,
      technology: origin.technology,
      tags: origin.tags,
      url: undefined,
      implied: true,
      impliedBy: origin.key,
      bulk: false,
      fields: IMPLIED_FIELDS,
    };
  }
}

/** The ancestry of one model, walked from an element up to its root. */
class AncestryChains {
  readonly #ancestry: Ancestry;

  constructor(ancestry: Ancestry) {
    this.#ancestry = ancestry;
  }

  selfAndAncestors(id: ElementId): ElementId[] {
    const chain: ElementId[] = [];
    const seen = new Set<ElementId>();
    for (let current: ElementId | undefined = id; current !== undefined;) {
      if (seen.has(current)) break;
      seen.add(current);
      chain.push(current);
      current = this.#ancestry.parents.get(current);
    }
    return chain;
  }

  impliedIsAllowed(source: ElementId, destination: ElementId): boolean {
    if (source === destination) return false;
    return !this.#isAncestor(source, destination) && !this.#isAncestor(destination, source);
  }

  #isAncestor(candidate: ElementId, of: ElementId): boolean {
    return this.selfAndAncestors(of).slice(1).includes(candidate);
  }
}
