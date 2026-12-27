import { WorkspaceDigest } from "./digest.js";
import type {
  ElementId,
  ModelElement,
  Relationship,
  SemanticDigest,
  ViewCatalog,
  ViewEntry,
  ViewMembers,
  Workspace,
} from "./types.js";
import { ViewCatalogBuilder } from "./views/catalog.js";
import { ViewMembership } from "./views/membership.js";
import { type ModelIndex, ModelIndexing } from "./views/modelIndex.js";

/** One end of an explicit relationship that could move to a child of its element. */
export interface RelationshipEnd {
  readonly relationship: Relationship;
  readonly end: "source" | "destination";
  /** The element at that end, whose children it could move to. */
  readonly elementId: ElementId;
  /** The element at the other end. */
  readonly otherId: ElementId;
}

/**
 * What the C4 model of a workspace answers: its views, what each view shows, its digest and the
 * relationships a level down cannot draw. The workspace stays read-only data (`document`); one
 * instance per workspace builds its lookups once.
 */
export class C4Workspace {
  private static readonly instances = new WeakMap<Workspace, C4Workspace>();
  #index: ModelIndex | undefined;
  #catalog: ViewCatalog | undefined;

  private constructor(readonly document: Workspace) {}

  static of(document: Workspace): C4Workspace {
    const known = C4Workspace.instances.get(document);
    if (known) return known;
    const created = new C4Workspace(document);
    C4Workspace.instances.set(document, created);
    return created;
  }

  private get index(): ModelIndex {
    this.#index ??= new ModelIndexing(this.document).index();
    return this.#index;
  }

  /** Written, implicit and draft views (SPEC 4.2). */
  catalog(): ViewCatalog {
    this.#catalog ??= new ViewCatalogBuilder(this.index).catalog();
    return this.#catalog;
  }

  /**
   * The projection of a static view: include and exclude in order (SPEC 4.1), as Structurizr's
   * `StaticViewContentParser` applies them to its views. A draft or an implicit view is `include *`.
   */
  members(view: ViewEntry): ViewMembers {
    return new ViewMembership(this.index, view).members();
  }

  /**
   * The primary digest of SPEC 3.4 step 4: what the text says, without source positions, implied
   * relationships, cascaded tags or terminology. Membership is a pure function of it.
   */
  digest(): SemanticDigest {
    return new WorkspaceDigest(this.document).semantic();
  }

  /** The element with the identifier `id`, the first one when the text writes it twice. */
  element(id: ElementId): ModelElement | undefined {
    return this.document.elements.find((element) => element.id === id);
  }

  /** The kind's words as the type line names them ("Software System"), in the workspace's terms. */
  kindWord(element: ModelElement): string {
    const { terminology } = this.document;
    switch (element.kind) {
      case "person":
        return terminology.person;
      case "softwareSystem":
        return terminology.softwareSystem;
      case "container":
        return terminology.container;
      case "component":
        return terminology.component;
      case "custom":
        return "Element";
    }
  }

  /** The elements whose parent `id` is, in document order. */
  children(id: ElementId): readonly ModelElement[] {
    return this.index.children.get(id) ?? [];
  }

  /**
   * In a container or component view, the explicit relationships written on the view's scope
   * itself whose other end lies outside it, unless the view already draws that direction from
   * inside the scope. Structurizr implies upward only, so the view leaves these out (SPEC 4.1).
   * Empty for every other view.
   */
  hiddenScopeRelationships(
    view: ViewEntry,
    members: ViewMembers = this.members(view),
  ): RelationshipEnd[] {
    const scopeId = view.scopeId;
    if ((view.type !== "container" && view.type !== "component") || scopeId === undefined) {
      return [];
    }
    const byKey = new Map(
      this.document.relationships.map((relationship) => [relationship.canvasKey, relationship]),
    );
    const drawn = members.relationships.flatMap((key) => byKey.get(key) ?? []);
    const inside = (id: ElementId) => id !== scopeId && this.within(id, scopeId);
    const shownInDetail = ({ end, otherId }: RelationshipEnd) =>
      drawn.some((relationship) => {
        const [scopeSide, otherSide] =
          end === "source"
            ? [relationship.sourceId, relationship.destinationId]
            : [relationship.destinationId, relationship.sourceId];
        return inside(scopeSide) && this.within(otherSide, otherId);
      });
    return this.document.relationships
      .filter((relationship) => !relationship.implied)
      .flatMap((relationship) => C4Workspace.#endsOf(relationship, scopeId))
      .filter((candidate) => !this.within(candidate.otherId, scopeId))
      .filter((candidate) => !shownInDetail(candidate));
  }

  /**
   * The ends of an explicit relationship that could move one level down from where `view` draws
   * it: a software system with containers in a landscape or context view, a container with
   * components in a container or component view.
   */
  endsWithChildren(relationship: Relationship, view: ViewEntry): RelationshipEnd[] {
    if (relationship.implied || relationship.bulk) return [];
    const kind =
      view.type === "systemLandscape" || view.type === "systemContext"
        ? "softwareSystem"
        : view.type === "container" || view.type === "component"
          ? "container"
          : undefined;
    if (kind === undefined) return [];
    const ids = [...new Set([relationship.sourceId, relationship.destinationId])];
    return ids
      .filter((id) => this.index.byId.get(id)?.kind === kind && this.children(id).length > 0)
      .flatMap((id) => C4Workspace.#endsOf(relationship, id));
  }

  private within(id: ElementId, ancestorId: ElementId): boolean {
    return id === ancestorId || this.index.ancestors(id).includes(ancestorId);
  }

  static #endsOf(relationship: Relationship, elementId: ElementId): RelationshipEnd[] {
    const ends: RelationshipEnd[] = [];
    if (relationship.sourceId === elementId) {
      ends.push({ relationship, end: "source", elementId, otherId: relationship.destinationId });
    }
    if (relationship.destinationId === elementId) {
      ends.push({ relationship, end: "destination", elementId, otherId: relationship.sourceId });
    }
    return ends;
  }
}
