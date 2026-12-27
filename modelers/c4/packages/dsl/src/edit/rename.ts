import { elementLayoutKey, relationshipLayoutKey, type ElementId } from "@miragon/c4-schema-model";
import type { ResolvedReference } from "../semantic/index.js";
import type { Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Placement } from "./place.js";
import { OperandEdits } from "./operands.js";
import { ViewEdits } from "./views.js";

/** The identifier refactor of SPEC 3.3: one element's ids, and its descendants' in hierarchical mode. */
export class IdentifierRename {
  constructor(
    private readonly draft: Draft,
    private readonly renamed: ReadonlyMap<ElementId, ElementId>,
  ) {}

  /** The defining token, every reference, every layout key and relationship key in every view. */
  rename(id: ElementId, definition: Statement, identifier: string): void {
    const { renamed } = this;
    const relationshipsBefore = this.draft.workspace.relationships;
    const edits: TextEdit[] = [];
    const assignee = definition.assignee;
    if (assignee !== undefined) edits.push(Placement.replaceToken(assignee, identifier));
    else {
      const keyword = definition.tokens[0];
      if (keyword)
        edits.push({
          start: keyword.range.start,
          end: keyword.range.start,
          insert: `${identifier} = `,
        });
    }
    const seen = new Set<string>();
    const rewrite = (reference: ResolvedReference, replacement: string | undefined) => {
      const token = reference.statement.tokens[reference.token];
      if (replacement === undefined || token === undefined || replacement === reference.written)
        return;
      const view = new ViewEdits(this.draft).viewKeyOf(reference.statement);
      if (view !== undefined) this.draft.touch(view);
      for (const edit of new OperandEdits(token.raw, token.range.start).replacing(
        reference.written,
        replacement,
      )) {
        const position = `${edit.start}:${edit.end}`;
        if (seen.has(position)) continue;
        seen.add(position);
        edits.push(edit);
      }
    };
    for (const oldId of renamed.keys()) {
      for (const reference of this.draft.sources.references(oldId)) {
        rewrite(reference, IdentifierRename.#rewritten(reference, renamed));
      }
    }
    // Hierarchical mode keys a group in an element's block under the element, like a child.
    for (const group of this.draft.sources.groups()) {
      const { identifier, parentId, path } = group;
      const parent = parentId === undefined ? undefined : renamed.get(parentId);
      if (
        parent === undefined ||
        identifier === undefined ||
        !identifier.startsWith(`${parentId}.`)
      )
        continue;
      const renamedGroup = `${parent}${identifier.slice((parentId as string).length)}`;
      for (const reference of this.draft.sources.referencesTo({
        kind: "group",
        path,
        identifier,
      })) {
        const base =
          reference.relativeTo === undefined
            ? undefined
            : (renamed.get(reference.relativeTo) ?? reference.relativeTo);
        rewrite(
          reference,
          base !== undefined && renamedGroup.startsWith(`${base}.`)
            ? renamedGroup.slice(base.length + 1)
            : renamedGroup,
        );
      }
    }
    this.draft.apply(edits);
    for (const [from, to] of renamed) this.draft.rename({ kind: "element", from, to });
    this.draft.named(id);
    const keyChanges = IdentifierRename.#relationshipKeyChanges(relationshipsBefore, renamed);
    for (const [from, to] of keyChanges) this.draft.rename({ kind: "relationship", from, to });
    for (const view of this.draft.workspace.views) {
      const renames = new Map<string, string>();
      for (const name of Object.keys(view.properties)) {
        const next = IdentifierRename.#renamedLayoutKey(name, renamed, keyChanges);
        if (next !== name) renames.set(name, next);
      }
      if (renames.size > 0) new ViewEdits(this.draft).renameViewProperties(view.key, renames);
    }
  }

  /** The identifier a reference writes for an element after the ids in `renamed` changed. */
  static #rewritten(
    reference: ResolvedReference,
    renamed: ReadonlyMap<ElementId, ElementId>,
  ): string | undefined {
    if (reference.target.kind !== "element") return undefined;
    const target = renamed.get(reference.target.id);
    if (target === undefined) return undefined;
    if (reference.relativeTo === undefined) return target;
    const base = renamed.get(reference.relativeTo) ?? reference.relativeTo;
    return target.startsWith(`${base}.`) ? target.slice(base.length + 1) : target;
  }
  static #renamedLayoutKey(
    name: string,
    renamed: ReadonlyMap<ElementId, ElementId>,
    keys: ReadonlyMap<string, string>,
  ): string {
    for (const [from, to] of renamed) {
      if (name === elementLayoutKey(from)) return elementLayoutKey(to);
    }
    for (const [from, to] of keys) {
      if (name === relationshipLayoutKey(from)) return relationshipLayoutKey(to);
    }
    return name;
  }
  /** Canvas keys of relationships that change with the element ids (unnamed and implied ones). */
  static #relationshipKeyChanges(
    relationships: readonly {
      readonly canvasKey: string;
      readonly identifier: string | undefined;
      readonly sourceId: ElementId;
      readonly destinationId: ElementId;
    }[],
    renamed: ReadonlyMap<ElementId, ElementId>,
  ): Map<string, string> {
    const changes = new Map<string, string>();
    for (const relationship of relationships) {
      if (relationship.identifier !== undefined) continue;
      const source = relationship.sourceId;
      const destination = relationship.destinationId;
      if (!renamed.has(source) && !renamed.has(destination)) continue;
      const from = relationship.canvasKey;
      const pair = `${source}->${destination}`;
      const renamedPair = `${renamed.get(source) ?? source}->${renamed.get(destination) ?? destination}`;
      const to = from.includes(pair) ? from.replace(pair, renamedPair) : from;
      if (to !== from) changes.set(from, to);
    }
    return changes;
  }
}
