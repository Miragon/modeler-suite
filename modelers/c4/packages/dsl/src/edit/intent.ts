import type {
  ElementDigest,
  ElementId,
  RelationshipDigest,
  ViewKey,
} from "@miragon/c4-schema-model";
import type { ParseResult } from "../types.js";

/** What an operation intends to change; everything else must stay as it was. */
export class Intent {
  readonly #removedElements = new Set<ElementId>();
  readonly #elementFields = new Map<ElementId, Partial<ElementDigest>>();
  readonly #removedRelationships = new Set<string>();
  readonly #relationshipFields = new Map<string, Partial<RelationshipDigest>>();
  readonly #impliedFrom = new Set<string>();
  readonly #touchedViews = new Set<ViewKey>();
  readonly #removedViews = new Set<ViewKey>();
  readonly #droppedAnimationTerms = new Map<ViewKey, Set<ElementId>>();
  #workspaceName: string | undefined;
  #workspaceDescription: string | undefined;
  #stylesMayChange = false;
  #opaqueMayChange = false;
  #replacesEverything = false;
  readonly #checks: ((after: ParseResult) => string | undefined)[] = [];

  get removedElements(): ReadonlySet<ElementId> {
    return this.#removedElements;
  }

  /** Keyed by the id before the edit. */
  get elementFields(): ReadonlyMap<ElementId, Partial<ElementDigest>> {
    return this.#elementFields;
  }

  /** Canvas keys before the edit. */
  get removedRelationships(): ReadonlySet<string> {
    return this.#removedRelationships;
  }

  get relationshipFields(): ReadonlyMap<string, Partial<RelationshipDigest>> {
    return this.#relationshipFields;
  }

  /** Keys of relationships the edit kept whose implied relationships may appear without a notice. */
  get impliedFrom(): ReadonlySet<string> {
    return this.#impliedFrom;
  }

  /** Written views the edit wrote into: they may differ, but must still exist. */
  get touchedViews(): ReadonlySet<ViewKey> {
    return this.#touchedViews;
  }

  get removedViews(): ReadonlySet<ViewKey> {
    return this.#removedViews;
  }

  /** Per view, elements whose animation terms the edit dropped because the view no longer shows them. */
  get droppedAnimationTerms(): ReadonlyMap<ViewKey, ReadonlySet<ElementId>> {
    return this.#droppedAnimationTerms;
  }

  get workspaceName(): string | undefined {
    return this.#workspaceName;
  }

  get workspaceDescription(): string | undefined {
    return this.#workspaceDescription;
  }

  get stylesMayChange(): boolean {
    return this.#stylesMayChange;
  }

  get opaqueMayChange(): boolean {
    return this.#opaqueMayChange;
  }

  /** Insert example: the text is replaced as a whole. */
  get replacesEverything(): boolean {
    return this.#replacesEverything;
  }

  get checks(): readonly ((after: ParseResult) => string | undefined)[] {
    return this.#checks;
  }

  removeElement(id: ElementId): void {
    this.#removedElements.add(id);
  }

  changeElement(id: ElementId, fields: Partial<ElementDigest>): void {
    this.#elementFields.set(id, fields);
  }

  removeRelationship(key: string): void {
    this.#removedRelationships.add(key);
  }

  changeRelationship(key: string, fields: Partial<RelationshipDigest>): void {
    this.#relationshipFields.set(key, fields);
  }

  allowImpliedFrom(key: string): void {
    this.#impliedFrom.add(key);
  }

  touchView(key: ViewKey): void {
    this.#touchedViews.add(key);
  }

  removeView(key: ViewKey): void {
    this.#removedViews.add(key);
  }

  dropAnimationTerm(view: ViewKey, element: ElementId): void {
    const dropped = this.#droppedAnimationTerms.get(view) ?? new Set<ElementId>();
    dropped.add(element);
    this.#droppedAnimationTerms.set(view, dropped);
  }

  nameWorkspace(name: string): void {
    this.#workspaceName = name;
  }

  describeWorkspace(description: string): void {
    this.#workspaceDescription = description;
  }

  allowStyleChanges(): void {
    this.#stylesMayChange = true;
  }

  allowOpaqueChanges(allowed = true): void {
    this.#opaqueMayChange = allowed;
  }

  replaceEverything(): void {
    this.#replacesEverything = true;
  }

  check(after: (after: ParseResult) => string | undefined): void {
    this.#checks.push(after);
  }
}
