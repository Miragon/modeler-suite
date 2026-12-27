/*
 * Identifiers the edit layer writes (SPEC 3.3): the implicit identifier of an anonymous element
 * the first time a statement needs it (in hierarchical mode its anonymous ancestors' too, which
 * Structurizr would otherwise key under a UUID), and the register new identifiers are derived
 * against.
 */
import {
  deriveIdentifier,
  type ElementId,
  type ElementKind,
  type IdentifierRegister,
} from "@miragon/c4-schema-model";
import { CstWalk } from "../syntax/index.js";
import type { TextEdit } from "../types.js";
import type { Draft } from "./draft.js";

export class Identifiers {
  constructor(private readonly draft: Draft) {}

  /** Every identifier the text holds, lower case: elements (implicit ones too), groups, relationships, deployment items, archetypes. */
  identifierRegister(): IdentifierRegister {
    const taken = new Set<string>();
    const archetypes = new Set<string>();
    const { workspace, sources } = this.draft;
    for (const element of workspace.elements) taken.add(element.id.toLowerCase());
    for (const relationship of workspace.relationships) {
      if (relationship.identifier !== undefined) taken.add(relationship.identifier.toLowerCase());
    }
    for (const group of workspace.groups) {
      if (group.identifier !== undefined) taken.add(group.identifier.toLowerCase());
    }
    for (const instances of workspace.instances.values()) {
      for (const instance of instances) taken.add(instance.toLowerCase());
    }
    new CstWalk(this.draft.parse.cst.nodes).walk((node) => {
      if (node.kind !== "statement" || node.assignee === undefined) return;
      const value = node.assignee.value.toLowerCase();
      taken.add(value);
      if (sources.roleOf(node) === "archetype") archetypes.add(value);
    });
    return { taken, archetypes };
  }

  /** A new identifier for `name` and the element id it gives, in the identifier mode at `offset`. */
  newIdentifier(
    name: string,
    kind: ElementKind,
    offset: number,
    parentId: ElementId | undefined,
  ): { readonly local: string; readonly id: ElementId } {
    const mode = this.draft.sources.identifierModeAt(offset);
    const local = deriveIdentifier(name, kind, this.identifierRegister(), mode, parentId);
    if (this.draft.workspace.openWorld) this.draft.notice("identifier-may-collide");
    return { local, id: Identifiers.elementIdOf(local, mode, parentId) };
  }

  /** Whether a lower-case identifier is free in the register. */
  isFree(identifier: string): boolean {
    return !this.identifierRegister().taken.has(identifier.toLowerCase());
  }

  /** The text edits that write the implicit identifiers of the anonymous elements among `ids`. */
  identifierEdits(ids: Iterable<ElementId>): TextEdit[] {
    const edits: TextEdit[] = [];
    for (const id of Identifiers.#anonymousOf(this.draft, ids)) {
      const site = this.draft.sources.elementSite(id);
      const element = this.draft.element(id);
      const keyword = site?.definition.tokens[0];
      if (site === undefined || element === undefined || keyword === undefined) continue;
      const parentId = element.parentId;
      const local =
        site.mode === "hierarchical" && parentId !== undefined && id.startsWith(`${parentId}.`)
          ? id.slice(parentId.length + 1)
          : id;
      edits.push({ start: keyword.range.start, end: keyword.range.start, insert: `${local} = ` });
    }
    return edits;
  }

  /** Writes the implicit identifiers of the anonymous elements among `ids` (SPEC 3.3). */
  ensureIdentifiers(ids: Iterable<ElementId>): void {
    this.draft.apply(this.identifierEdits(ids));
  }

  static elementIdOf(
    local: string,
    mode: "flat" | "hierarchical",
    parentId: ElementId | undefined,
  ): ElementId {
    return mode === "hierarchical" && parentId !== undefined ? `${parentId}.${local}` : local;
  }

  /** The anonymous elements among `ids`, with their anonymous ancestors in hierarchical mode. */
  static #anonymousOf(draft: Draft, ids: Iterable<ElementId>): Set<ElementId> {
    const result = new Set<ElementId>();
    const visit = (id: ElementId | undefined) => {
      if (id === undefined || result.has(id)) return;
      const site = draft.sources.elementSite(id);
      if (site === undefined) return;
      if (site.anonymous) result.add(id);
      if (site.mode === "hierarchical") visit(draft.element(id)?.parentId);
    };
    for (const id of ids) visit(id);
    return result;
  }
}
