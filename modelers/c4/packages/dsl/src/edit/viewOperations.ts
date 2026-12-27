/*
 * The operations on the current view and on views as a whole (SPEC 3.4, 4.4, 4.6, 5.4): layout,
 * include and exclude, smart delete, creating, renaming and deleting views, "Lay out
 * automatically", and the workspace name and description (3.5 rule 9).
 */
import {
  decodeElementLayout,
  decodeVertices,
  draftKey,
  elementLayoutKey,
  encodeVertices,
  relationshipLayoutKey,
  type Box,
  type ElementId,
  type ElementKind,
  type StaticViewType,
  type ViewKey,
} from "@miragon/c4-schema-model";
import type { C4Edit } from "../types.js";
import { Cascade } from "./cascade.js";
import type { Draft } from "./draft.js";
import { KIND_WORDS } from "./elements.js";
import { Identifiers } from "./identifiers.js";
import { Placement } from "./place.js";
import { EditRefused } from "./refusal.js";
import { SmartDelete } from "./smartDelete.js";
import { ViewMembershipEdits } from "./viewMembers.js";
import { ViewEdits } from "./views.js";
import { DslValue } from "./write.js";

/** The element kinds each static view type shows (SPEC 4.1). */
const SHOWN: Readonly<Record<string, readonly ElementKind[]>> = {
  systemLandscape: ["person", "softwareSystem", "custom"],
  systemContext: ["person", "softwareSystem", "custom"],
  container: ["person", "softwareSystem", "custom", "container"],
  component: ["person", "softwareSystem", "custom", "container", "component"],
};

const SCOPE_KINDS: Readonly<Record<StaticViewType, ElementKind | undefined>> = {
  systemLandscape: undefined,
  systemContext: "softwareSystem",
  container: "softwareSystem",
  component: "container",
};

export class ViewOperations {
  constructor(private readonly draft: Draft) {}

  /** Moves, resizes and bendpoints: one property line each (SPEC 3.6). */
  setLayout(edit: Extract<C4Edit, { type: "setLayout" }>): void {
    const key = this.draft.context.view;
    ViewOperations.#editableView(this.draft, key);
    new ViewEdits(this.draft).prepareView(key);
    new ViewEdits(this.draft).pin(key);
    const members = this.draft.members(key);
    new Identifiers(this.draft).ensureIdentifiers(edit.boxes.keys());
    const changes = new Map<string, string | null>();
    const expected = new Map<string, { x: number; y: number }>();
    for (const [id, box] of edit.boxes) {
      if (this.draft.element(id) === undefined)
        EditRefused.refuse("not-allowed", `There is no element ${id} in the model.`);
      if (!(members?.elements ?? []).includes(id))
        EditRefused.refuse("not-allowed", `${id} isn't shown in this view.`);
      changes.set(elementLayoutKey(id), new ViewEdits(this.draft).encodeBox(id, box));
      expected.set(id, { x: box.x, y: box.y });
    }
    for (const [canvasKey, points] of edit.vertices) {
      const relationship = this.draft.relationship(canvasKey);
      if (relationship === undefined)
        EditRefused.refuse("not-allowed", "There is no such relationship in the model.");
      const relationshipKey =
        relationship.key ?? new ViewEdits(this.draft).nameRelationship(canvasKey);
      changes.set(
        relationshipLayoutKey(relationshipKey),
        points === null || points.length === 0 ? null : encodeVertices(points),
      );
    }
    new ViewEdits(this.draft).setViewProperties(key, changes);
    this.draft.intent.check((after) => {
      const view = after.workspace.views.find((candidate) => candidate.key === key);
      for (const [name, value] of changes) {
        const stored = view?.properties[name];
        if (value === null ? stored !== undefined : stored !== value)
          return `the layout key ${name} doesn't read back`;
        if (
          value !== null &&
          name.startsWith("c4modeler.element.") &&
          decodeElementLayout(value) === undefined
        ) {
          return `the layout value ${value} is malformed`;
        }
        if (
          value !== null &&
          name.startsWith("c4modeler.relationship.") &&
          decodeVertices(value) === undefined
        ) {
          return `the vertices ${value} are malformed`;
        }
      }
      return undefined;
    });
  }

  /** "Add existing element…": rule 6 of SPEC 3.5. */
  includeInView(edit: Extract<C4Edit, { type: "includeInView" }>): void {
    const key = this.draft.context.view;
    ViewOperations.#editableView(this.draft, key);
    for (const id of edit.ids) ViewOperations.#checkShown(this.draft, key, id);
    new ViewEdits(this.draft).prepareView(key);
    new ViewEdits(this.draft).pin(key);
    for (const id of edit.ids) new ViewMembershipEdits(this.draft).includeElement(key, id);
    const shown = new Set(this.draft.members(key)?.elements ?? []);
    const placed = edit.ids.filter((id) => shown.has(id) && edit.boxes?.get(id) !== undefined);
    new Identifiers(this.draft).ensureIdentifiers(placed);
    const changes = new Map<string, string | null>(
      placed.map((id) => [
        elementLayoutKey(id),
        new ViewEdits(this.draft).encodeBox(id, edit.boxes?.get(id) as Box),
      ]),
    );
    new ViewEdits(this.draft).setViewProperties(key, changes);
    this.draft.intent.check((after) => {
      const entry = after.workspace.views.find((view) => view.key === key);
      if (entry === undefined) return `the view ${key} is missing`;
      for (const [name, value] of changes) {
        if (entry.properties[name] !== value) return `the layout key ${name} doesn't read back`;
      }
      return undefined;
    });
  }

  /** Rule 6 of SPEC 3.5 for elements and relationships the view should no longer show. */
  removeFromView(key: ViewKey, ids: readonly ElementId[], relationships: readonly string[]): void {
    if (ids.length === 0 && relationships.length === 0) return;
    ViewOperations.#editableView(this.draft, key);
    new ViewEdits(this.draft).prepareView(key);
    new ViewEdits(this.draft).pin(key, new Set(ids));
    for (const id of ids) {
      this.draft.requireElement(id);
      new ViewMembershipEdits(this.draft).excludeElement(key, id);
    }
    const layoutKeys: string[] = [];
    for (const original of relationships) {
      const canvasKey = this.draft.relationshipKeyNow(original);
      const relationship = this.draft.relationship(canvasKey);
      if (relationship === undefined)
        EditRefused.refuse("not-allowed", "There is no such relationship in the model.");
      new ViewMembershipEdits(this.draft).excludeRelationship(key, canvasKey);
      const current = this.draft.relationship(this.draft.relationshipKeyNow(original));
      if (current?.key !== undefined) layoutKeys.push(current.key);
    }
    new ViewEdits(this.draft).removeLayoutKeys(key, ids, layoutKeys);
    this.draft.intent.check((after) => {
      const view = after.workspace.views.find((candidate) => candidate.key === key);
      if (view === undefined) return `the view ${key} is missing`;
      return undefined;
    });
  }

  /** Delete and Backspace (SPEC 5.4): from the model, or from this view. */
  smartDelete(edit: Extract<C4Edit, { type: "smartDelete" }>): void {
    const key = this.draft.context.view;
    const plan = new SmartDelete(this.draft.parse).plan(key, edit.ids, edit.relationships);
    const fromView = plan.fromView.ids.length > 0 || plan.fromView.relationships.length > 0;
    const fromModel = plan.fromModel.ids.length > 0 || plan.fromModel.relationships.length > 0;
    if (!fromView && !fromModel) return;
    if (fromView) {
      ViewOperations.#editableView(this.draft, key);
      new ViewEdits(this.draft).prepareView(key);
    }
    if (fromModel) {
      this.deleteFromModelInView(plan.fromModel.ids, plan.fromModel.relationships);
    }
    if (fromView) {
      this.removeFromView(
        key,
        plan.fromView.ids.filter((id) => this.draft.element(id) !== undefined),
        plan.fromView.relationships.filter(
          (canvasKey) =>
            this.draft.relationship(this.draft.relationshipKeyNow(canvasKey)) !== undefined,
        ),
      );
    }
  }

  /** "Delete from model…": the cascade, after pinning the current view when it is written. */
  deleteFromModelInView(ids: readonly ElementId[], relationships: readonly string[]): void {
    const key = this.draft.context.view;
    if (this.draft.view(key)?.state === "written" && this.draft.view(key)?.editable === true) {
      new ViewEdits(this.draft).pin(key, new Cascade(this.draft).closureOf(ids));
    }
    new Cascade(this.draft).deleteFromModel(ids, relationships);
  }

  /** "New view…" (SPEC 4.6): written at once, with the draft key; implicit views come along. */
  createView(edit: Extract<C4Edit, { type: "createView" }>): void {
    const scopeKind = SCOPE_KINDS[edit.viewType];
    if (scopeKind === undefined && edit.scopeId !== undefined)
      EditRefused.refuse("not-allowed", "A landscape view has no scope.");
    if (scopeKind !== undefined) {
      const scope = edit.scopeId === undefined ? undefined : this.draft.element(edit.scopeId);
      if (scope?.kind !== scopeKind)
        EditRefused.refuse(
          "not-allowed",
          `This view needs a ${KIND_WORDS[scopeKind]} as its scope.`,
        );
    }
    new ViewEdits(this.draft).ensureWorkspace();
    const implicit = this.draft
      .catalog()
      .list()
      .filter((view) => view.state === "implicit");
    new ViewEdits(this.draft).writeViews(
      implicit.map((view) => ({
        type: view.type as StaticViewType,
        scopeId: view.scopeId,
        key: view.key,
      })),
    );
    const key = draftKey(edit.viewType, edit.scopeId, this.draft.workspace);
    new ViewEdits(this.draft).writeViews([
      {
        type: edit.viewType,
        scopeId: edit.scopeId,
        key,
        ...(edit.title === undefined ? {} : { title: edit.title }),
      },
    ]);
    this.draft.chooseView(key);
    this.draft.intent.check((after) => {
      const view = after.workspace.views.find((candidate) => candidate.key === key);
      if (view === undefined || view.type !== edit.viewType || view.scopeId !== edit.scopeId)
        return `the view ${key} wasn't written`;
      return undefined;
    });
  }

  /** "View settings…": title and description (SPEC 3.5 rule 7); a draft is written first. */
  updateView(edit: Extract<C4Edit, { type: "updateView" }>): void {
    const entry = this.draft.view(edit.key);
    if (entry === undefined) EditRefused.refuse("not-allowed", "There is no such view.");
    const { title, description } = edit.fields;
    const current = entry.definition;
    const sameTitle =
      title === undefined ||
      (title === null ? current?.title === undefined : current?.title === title);
    const sameDescription =
      description === undefined ||
      (description === null
        ? (current?.description ?? "") === ""
        : current?.description === description);
    if (sameTitle && sameDescription) return;
    if (entry.state !== "written") new ViewEdits(this.draft).prepareView(edit.key);
    if (title !== undefined) new ViewEdits(this.draft).setTitle(edit.key, title);
    if (description !== undefined) new ViewEdits(this.draft).setDescription(edit.key, description);
    this.draft.intent.check((after) => {
      const view = after.workspace.views.find((candidate) => candidate.key === edit.key);
      if (view === undefined) return `the view ${edit.key} is missing`;
      if (title !== undefined && (view.title ?? null) !== (title === null ? null : title))
        return "the title doesn't read back";
      if (description !== undefined && (view.description ?? "") !== (description ?? ""))
        return "the description doesn't read back";
      return undefined;
    });
  }

  /** "Delete view…" (SPEC 4.6): refused while a filtered or image view uses the key. */
  deleteView(edit: Extract<C4Edit, { type: "deleteView" }>): void {
    const definition = this.draft.workspace.views.find((view) => view.key === edit.key);
    if (definition === undefined)
      EditRefused.refuse("not-allowed", "This view isn't in the file yet.");
    const filtered = this.draft.workspace.views.filter(
      (view) => view.type === "filtered" && view.baseKey === edit.key,
    );
    if (filtered.length > 0) {
      const names = filtered.map((view) => view.title ?? view.key).join(", ");
      EditRefused.refuse("view-in-use", `The filtered view ${names} is based on this view.`);
    }
    new Cascade(this.draft).addDependentViews(new Set([edit.key]));
    new Cascade(this.draft).writeLaterKeys(edit.key, new Set([edit.key]));
    const statement = this.draft.sources.viewSite(edit.key)?.statement;
    if (statement === undefined)
      EditRefused.refuse("verification-failed", "The view's statement is missing.");
    this.draft.apply(Placement.removals(this.draft.text, [statement]));
    this.draft.intent.removeView(edit.key);
    this.draft.intent.allowOpaqueChanges(definition.type === "dynamic");
  }

  /** "Lay out automatically" (SPEC 4.4): the view's `c4modeler.*` keys go; a second run changes nothing. */
  layOutAutomatically(): void {
    const key = this.draft.context.view;
    if (this.draft.view(key)?.state !== "written") return;
    new ViewEdits(this.draft).clearLayout(key);
  }

  /** SPEC 3.5 rule 9: the `workspace` statement's positional tokens, or `name` / `description` statements. */
  updateWorkspace(edit: Extract<C4Edit, { type: "updateWorkspace" }>): void {
    const { name, description } = edit.fields;
    const changes: ["name" | "description", string][] = [];
    if (name !== undefined && name !== this.draft.workspace.name) changes.push(["name", name]);
    if (description !== undefined && description !== this.draft.workspace.description)
      changes.push(["description", description]);
    if (changes.length === 0) return;
    for (const [field, value] of changes) {
      const workspace = new ViewEdits(this.draft).ensureWorkspace();
      const site = this.draft.sources.workspace();
      const statements = field === "name" ? site.nameStatements : site.descriptionStatements;
      const last = statements.at(-1);
      if (last !== undefined) {
        new ViewEdits(this.draft).writeValueToken(last, 1, value);
        continue;
      }
      if (site.extendsSource !== undefined) {
        this.draft.apply([
          new Placement(this.draft).insertFirstChild(workspace, [
            Placement.oneLine(`${field} ${new DslValue(value).quoted()}`),
          ]),
        ]);
        continue;
      }
      const index = field === "name" ? site.nameToken : site.descriptionToken;
      if (index !== undefined) {
        new ViewEdits(this.draft).writeValueToken(workspace, index, value);
        continue;
      }
      const keyword = workspace.tokens[0];
      const nameToken = site.nameToken === undefined ? undefined : workspace.tokens[site.nameToken];
      if (keyword === undefined)
        EditRefused.refuse("verification-failed", "The workspace statement is empty.");
      const insert =
        field === "name"
          ? ` ${new DslValue(value).quoted()}`
          : nameToken === undefined
            ? ` ${new DslValue(this.draft.workspace.name).quoted()} ${new DslValue(value).quoted()}`
            : ` ${new DslValue(value).quoted()}`;
      const after = nameToken ?? keyword;
      this.draft.apply([{ start: after.range.end, end: after.range.end, insert }]);
    }
    if (name !== undefined) this.draft.intent.nameWorkspace(name);
    if (description !== undefined) this.draft.intent.describeWorkspace(description);
  }

  static #editableView(draft: Draft, key: ViewKey) {
    const entry = draft.view(key);
    if (entry === undefined || !entry.editable) {
      EditRefused.refuse(
        "view-not-editable",
        "This view can't be edited on the canvas. Edit it in the text.",
      );
    }
    return entry;
  }

  static #checkShown(draft: Draft, key: ViewKey, id: ElementId): void {
    const entry = draft.view(key);
    const element = draft.requireElement(id);
    if (!(SHOWN[entry?.type ?? ""] ?? []).includes(element.kind)) {
      EditRefused.refuse("not-allowed", `This view can't show a ${KIND_WORDS[element.kind]}.`);
    }
  }
}
