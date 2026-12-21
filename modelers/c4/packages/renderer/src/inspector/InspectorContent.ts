import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { C4Document } from "@miragon/c4-dsl";
import {
  C4Workspace,
  type ElementId,
  type FieldName,
  type ModelElement,
  type Relationship,
  type ViewEntry,
  type Workspace,
} from "@miragon/c4-schema-model";
import { ReadOnlyReason } from "../label-editing/index.js";
import { ModelerAccess, MoveRelationshipDialog, Forms } from "../navigation/index.js";
import {
  isBoundaryShape,
  relationshipCanvasId,
  type C4BoundaryShape,
  type C4Connection,
  type C4ElementShape,
} from "../model/index.js";
import type { InspectorContext } from "./context.js";
import { TagChoices, TagsField, type FieldControl, type FieldSpec } from "./fields.js";
import { InspectorActions } from "./InspectorActions.js";

/** What the inspector shows: one element or boundary, one relationship, or several of them. */
export type Target =
  | { readonly kind: "element"; readonly shape: C4ElementShape | C4BoundaryShape }
  | { readonly kind: "relationship"; readonly connection: C4Connection }
  | {
      readonly kind: "several";
      readonly ids: readonly ElementId[];
      readonly relationships: readonly string[];
      readonly count: number;
    };

const OWN_SYSTEM_KEPT = "A system context view always shows its system.";

/** The inspector's content for a target: its title, fields and actions, and their signature. */
export class InspectorContent {
  readonly #context: InspectorContext;
  readonly #actions: InspectorActions;
  readonly #tags: TagChoices;
  /** The implied relationship's reason, which its read-only fields name as their description. */
  readonly #impliedReasonId = Forms.uniqueId("c4-inspector-implied");

  constructor(context: InspectorContext, commit: (control: FieldControl) => boolean) {
    this.#context = context;
    this.#actions = new InspectorActions(context);
    this.#tags = new TagChoices(commit);
  }

  build(target: Target) {
    const parse = new ModelerAccess(this.#context.modeler).parse();
    const { workspace } = parse;
    if (target.kind === "several") return this.buildSeveral(target);
    if (target.kind === "relationship") {
      const relationship = workspace.relationships.find(
        (candidate) => candidate.canvasKey === target.connection.c4.key,
      );
      return relationship && this.buildRelationship(workspace, relationship);
    }
    const element = workspace.elements.find((candidate) => candidate.id === target.shape.c4.id);
    return element && this.buildElement(workspace, element, isBoundaryShape(target.shape));
  }

  private signatureOf(kind: string, specs: readonly FieldSpec[], extra: unknown = null): string {
    return JSON.stringify([
      kind,
      this.#context.isReadOnly(),
      new ModelerAccess(this.#context.modeler).isLocked(),
      specs.map((spec) => [
        spec.name,
        spec.reason ?? null,
        spec.describedBy ?? null,
        spec.extras !== undefined,
      ]),
      extra,
    ]);
  }

  private buildElement(workspace: Workspace, element: ModelElement, boundary: boolean) {
    const forms = new Forms(this.#context.panel.ownerDocument);
    const c4Document = C4Document.of(new ModelerAccess(this.#context.modeler).parse());
    const { c4 } = this.#context.modeler;
    const id = element.id;
    const reason = (field: FieldName) =>
      new ReadOnlyReason(c4Document).of(id, field, element.fields[field], undefined);
    const specs: FieldSpec[] = [
      {
        name: "name",
        label: "Name",
        value: element.name,
        reason: reason("name"),
        commit: (value) => c4.editElement(id, { name: value.trim() }),
      },
    ];
    if (element.kind === "container" || element.kind === "component") {
      specs.push({
        name: "technology",
        label: "Technology",
        value: element.technology,
        reason: reason("technology"),
        commit: (value) => c4.editElement(id, { technology: value.trim() }),
      });
    }
    if (element.kind === "custom") {
      specs.push({
        name: "metadata",
        label: "Metadata",
        value: element.metadata,
        reason: reason("metadata"),
        commit: (value) => c4.editElement(id, { metadata: value.trim() }),
      });
    }
    specs.push(
      {
        name: "description",
        label: "Description",
        value: element.description,
        multiline: true,
        reason: reason("description"),
        commit: (value) => c4.editElement(id, { description: value.trim() }),
      },
      {
        name: "tags",
        label: "Tags",
        value: new TagsField(element.ownTags).text(),
        reason: reason("tags"),
        extras: this.#tags.of(workspace, element, reason("tags")),
        commit: (value) => c4.editElement(id, { tags: TagsField.tagsOf(value) }),
      },
      {
        name: "url",
        label: "URL",
        value: element.url ?? "",
        reason: reason("url"),
        commit: (value) => c4.editElement(id, { url: value.trim() === "" ? null : value.trim() }),
      },
      {
        name: "identifier",
        label: "Identifier",
        value: element.identifier ?? element.id,
        commit: (value) => c4.renameIdentifier(id, value.trim()),
      },
    );
    const active = this.#context.modeler.views.active();
    const drill = this.#actions.drillButton(forms, element);
    const dynamic = [
      this.#actions.inViews(forms, workspace, element),
      ...(drill ? [drill] : []),
      ...this.#actions.sourceLine(forms, id),
    ];
    dynamic.push(
      this.#actions.actions(forms, {
        removeIds: boundary ? [] : [id],
        ...(active.type === "systemContext" && active.scopeId === id
          ? { keptInView: OWN_SYSTEM_KEPT }
          : {}),
        deletable: true,
        deleteIds: [id],
        ...(boundary ? {} : { connectFrom: id }),
      }),
    );
    // A component view frames its scope container and, around it, the container's system.
    const frame =
      active.scopeId === id
        ? "The frame of this view."
        : "A frame in this view, around the frame of its scope.";
    const before = boundary ? [forms.node("p", "c4-field-note", frame)] : [];
    return {
      title: C4Workspace.of(workspace).kindWord(element),
      before,
      specs,
      dynamic,
      signature: this.signatureOf(`element:${element.kind}:${String(boundary)}`, specs),
    };
  }

  private buildRelationship(workspace: Workspace, relationship: Relationship) {
    const forms = new Forms(this.#context.panel.ownerDocument);
    const name = (id: ElementId) =>
      workspace.elements.find((element) => element.id === id)?.name ?? id;
    const ends = forms.valueRow(
      "From → To",
      `${name(relationship.sourceId)} → ${name(relationship.destinationId)}`,
    );
    if (relationship.implied) {
      return this.buildImplied(forms, workspace, relationship, ends);
    }
    const c4Document = C4Document.of(new ModelerAccess(this.#context.modeler).parse());
    const { c4 } = this.#context.modeler;
    const key = relationship.canvasKey;
    const bulk = relationship.bulk ? ("relationship" as const) : undefined;
    const reason = (field: "description" | "technology" | "tags" | "url") =>
      new ReadOnlyReason(c4Document).of(undefined, field, relationship.fields[field], bulk);
    const specs: FieldSpec[] = [
      {
        name: "description",
        label: "Description",
        value: relationship.description,
        reason: reason("description"),
        commit: (value) => c4.editRelationship(key, { description: value.trim() }),
      },
      {
        name: "technology",
        label: "Technology",
        value: relationship.technology,
        reason: reason("technology"),
        commit: (value) => c4.editRelationship(key, { technology: value.trim() }),
      },
      {
        name: "tags",
        label: "Tags",
        value: new TagsField(relationship.tags.filter((tag) => tag !== "Relationship")).text(),
        reason: reason("tags"),
        commit: (value) => c4.editRelationship(key, { tags: TagsField.tagsOf(value) }),
      },
      {
        name: "url",
        label: "URL",
        value: relationship.url ?? "",
        reason: reason("url"),
        commit: (value) =>
          c4.editRelationship(key, { url: value.trim() === "" ? null : value.trim() }),
      },
    ];
    const movable = C4Workspace.of(workspace).endsWithChildren(
      relationship,
      this.#context.modeler.views.active(),
    );
    const moveRelationship =
      movable.length > 0
        ? { key, label: MoveRelationshipDialog.entryLabel(workspace, movable) }
        : undefined;
    return {
      title: "Relationship",
      before: [ends],
      specs,
      dynamic: [
        this.#actions.actions(forms, {
          removeRelationships: [key],
          deletable: true,
          ...(moveRelationship ? { moveRelationship } : {}),
        }),
      ],
      signature: this.signatureOf("relationship", specs),
    };
  }

  /**
   * An implied relationship is never written: its values are its origin's, shown read-only, and it
   * leads to where that origin can be edited, on this canvas or in a view that shows it (SPEC 5.6).
   */
  private buildImplied(
    forms: Forms,
    workspace: Workspace,
    relationship: Relationship,
    ends: HTMLElement,
  ) {
    const origin = workspace.relationships.find(
      (candidate) => candidate.key !== undefined && candidate.key === relationship.impliedBy,
    );
    const name = (id: ElementId) =>
      workspace.elements.find((element) => element.id === id)?.name ?? id;
    const reason = forms.node(
      "p",
      "c4-field-note",
      origin
        ? `Implied by ${name(origin.sourceId)} → ${name(origin.destinationId)}. Edit that relationship to change it.`
        : "Implied by a relationship of the elements nested in these. Edit that relationship to change it.",
    );
    reason.id = this.#impliedReasonId;
    const specs: FieldSpec[] = [
      {
        name: "description",
        label: "Description",
        value: relationship.description,
        describedBy: reason.id,
        commit: () => undefined,
      },
      {
        name: "technology",
        label: "Technology",
        value: relationship.technology,
        describedBy: reason.id,
        commit: () => undefined,
      },
    ];
    const parts: HTMLElement[] = [];
    const lead = origin && this.originButton(forms, origin.canvasKey);
    if (lead) parts.push(lead);
    parts.push(
      this.#actions.actions(forms, {
        removeRelationships: [relationship.canvasKey],
        deletable: false,
      }),
    );
    return {
      title: "Implied relationship",
      before: [ends, reason],
      specs,
      dynamic: parts,
      signature: this.signatureOf("implied", specs, relationship.canvasKey),
    };
  }

  /** "Select it" where the canvas shows the origin, else "Open <view>" of the first view that does. */
  private originButton(forms: Forms, originKey: string): HTMLButtonElement | undefined {
    const registry = this.#context.modeler.diagram.get<ElementRegistry>("elementRegistry");
    const canvasId = relationshipCanvasId(originKey);
    const selectOrigin = () => {
      const shape = registry.get(canvasId);
      if (!shape) return;
      new ModelerAccess(this.#context.modeler).service<Selection>("selection")?.select(shape);
      this.#context.panel.querySelector<HTMLElement>("[data-field]")?.focus();
    };
    if (registry.get(canvasId)) {
      const select = forms.button("Select it", "secondary", selectOrigin);
      select.dataset.focusKey = "select-origin";
      return select;
    }
    const view = this.viewShowing(originKey);
    if (!view) return undefined;
    const open = forms.button(`Open ${view.title}`, "secondary", () => {
      this.#context.modeler.views.open(view.key, { cause: "user" });
      selectOrigin();
    });
    open.classList.add("c4-inspector-lead");
    open.dataset.view = view.key;
    open.dataset.focusKey = "open-origin";
    return open;
  }

  /** The first editable view, written ones before drafts, whose canvas shows the relationship. */
  private viewShowing(canvasKey: string): ViewEntry | undefined {
    const { views } = this.#context.modeler;
    const active = views.active().key;
    return views
      .catalog()
      .list()
      .find(
        (entry) =>
          entry.editable &&
          entry.key !== active &&
          new ModelerAccess(this.#context.modeler).members(entry).relationships.includes(canvasKey),
      );
  }

  private buildSeveral(target: Extract<Target, { kind: "several" }>) {
    const forms = new Forms(this.#context.panel.ownerDocument);
    const { workspace } = new ModelerAccess(this.#context.modeler).parse();
    const explicit = target.relationships.filter(
      (key) =>
        !workspace.relationships.find((relationship) => relationship.canvasKey === key)?.implied,
    );
    return {
      title: `${target.count} items selected`,
      before: [],
      specs: [],
      dynamic: [
        this.#actions.actions(forms, {
          removeIds: target.ids,
          removeRelationships: target.relationships,
          deletable: target.ids.length > 0 || explicit.length > 0,
          deleteIds: target.ids,
          deleteRelationships: explicit,
        }),
      ],
      signature: this.signatureOf("several", []),
    };
  }
}
