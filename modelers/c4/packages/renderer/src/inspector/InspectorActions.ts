import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { C4Document } from "@miragon/c4-dsl";
import type { ElementId, ModelElement, ViewEntry, Workspace } from "@miragon/c4-schema-model";
import { LUCIDE_STROKE_WIDTH, LucideIcon } from "../draw/index.js";
import { ModelerAccess, Forms, type C4Dialogs } from "../navigation/index.js";
import { boundaryCanvasId } from "../model/index.js";
import type { InspectorContext } from "./context.js";

export interface ActionOptions {
  readonly removeIds?: readonly ElementId[];
  readonly removeRelationships?: readonly string[];
  /** Why Remove from view can't take the element out of this view, which disables it. */
  readonly keptInView?: string;
  readonly deletable: boolean;
  readonly deleteIds?: readonly ElementId[];
  readonly deleteRelationships?: readonly string[];
  /** "Add relationship…" from this element. */
  readonly connectFrom?: ElementId;
  /** "Move to a container…" for this relationship, drawn a level above where it could be. */
  readonly moveRelationship?: { readonly key: string; readonly label: string };
}

const KIND_WORDS_FOR_CHILD = { softwareSystem: "container", container: "component" } as const;

/** The inspector's buttons: the actions on the selection, the views it opens, its source line. */
export class InspectorActions {
  readonly #context: InspectorContext;

  constructor(context: InspectorContext) {
    this.#context = context;
  }

  /** "Add relationship…", "Remove from view" and "Delete from model…", locked like the fields. */
  actions(forms: Forms, options: ActionOptions): HTMLElement {
    const locked =
      this.#context.isReadOnly() ||
      new ModelerAccess(this.#context.modeler).isLocked() ||
      !this.#context.modeler.views.active().editable;
    const removeIds = options.removeIds ?? [];
    const removeRelationships = options.removeRelationships ?? [];
    const actions = forms.node("div", "c4-inspector-actions");
    const dialogs = () => new ModelerAccess(this.#context.modeler).service<C4Dialogs>("c4Dialogs");
    const sourceId = options.connectFrom;
    // The dialog opens on the app's chrome; a host that gave none gets no entry that can't open.
    if (sourceId !== undefined && dialogs()?.isConnected()) {
      const add = forms.button("Add relationship…", "secondary", () =>
        dialogs()?.showAddRelationship(sourceId),
      );
      add.dataset.focusKey = "add-relationship";
      add.disabled = locked;
      actions.append(add);
    }
    const move = options.moveRelationship;
    if (move !== undefined && dialogs()?.isConnected()) {
      const entry = forms.button(move.label, "secondary", () =>
        dialogs()?.showMoveRelationship(move.key),
      );
      entry.dataset.focusKey = "move-relationship";
      entry.setAttribute("aria-haspopup", "dialog");
      entry.disabled = locked;
      actions.append(entry);
    }
    if (removeIds.length > 0 || removeRelationships.length > 0) {
      const remove = forms.button("Remove from view", "secondary", () => {
        this.#context.modeler.c4.removeFromView(removeIds, removeRelationships);
        this.#context.modeler.diagram.get<Canvas>("canvas").focus();
      });
      remove.dataset.focusKey = "remove-from-view";
      remove.disabled = locked || options.keptInView !== undefined;
      actions.append(remove);
      if (options.keptInView !== undefined) {
        const why = forms.node("span", "c4-field-note", options.keptInView);
        why.id = Forms.uniqueId("c4-inspector-kept");
        remove.setAttribute("aria-describedby", why.id);
        actions.append(why);
      }
    }
    if (options.deletable) {
      const remove = forms.destructiveGhostButton("Delete from model…", () =>
        dialogs()?.deleteFromModel({
          ids: options.deleteIds ?? [],
          relationships: options.deleteRelationships ?? removeRelationships,
        }),
      );
      remove.dataset.focusKey = "delete-from-model";
      remove.disabled = locked;
      actions.append(remove);
    }
    return actions;
  }

  /** The written views that show the element (SPEC 5.6). */
  inViews(forms: Forms, workspace: Workspace, element: ModelElement): HTMLElement {
    const { views } = this.#context.modeler;
    const active = views.active();
    const section = forms.node("div", "c4-field c4-inspector-views");
    section.append(forms.node("span", "c4-field-label", "In views"));
    const list = forms.node("div", "c4-inspector-view-list");
    const catalog = views.catalog();
    for (const entry of catalog.list()) {
      if (entry.state !== "written" || !entry.editable) continue;
      const members = new ModelerAccess(this.#context.modeler).members(entry);
      const shows =
        members.elements.includes(element.id) ||
        members.boundaries.some((boundary) => boundary.elementId === element.id);
      if (!shows) continue;
      list.append(this.viewButton(forms, entry, element.id, entry.key === active.key));
    }
    if (list.childElementCount === 0) {
      list.append(forms.node("span", "c4-field-note", "No view in the file shows it yet."));
    }
    section.append(list);
    return section;
  }

  /** The view one level deeper, the drill badge's and Enter's target: an action, not a view it is in. */
  drillButton(forms: Forms, element: ModelElement): HTMLButtonElement | undefined {
    const child = this.#context.modeler.views.catalog().childOf(element.id);
    const childWord =
      element.kind === "softwareSystem" || element.kind === "container"
        ? KIND_WORDS_FOR_CHILD[element.kind]
        : undefined;
    if (!child || !childWord) return undefined;
    const drill = forms.button(`Open ${childWord} view`, "secondary", () => {
      this.#context.modeler.views.open(child.key, { cause: "user" });
      this.reselect(element.id);
    });
    drill.insertAdjacentHTML(
      "afterbegin",
      new LucideIcon("zoom-in").svg({ size: 16, strokeWidth: LUCIDE_STROKE_WIDTH }),
    );
    drill.classList.add("c4-inspector-drill");
    drill.dataset.focusKey = "drill";
    return drill;
  }

  private viewButton(
    forms: Forms,
    { key, title: label }: Pick<ViewEntry, "key" | "title">,
    elementId: ElementId,
    current: boolean,
  ): HTMLButtonElement {
    const open = forms.button(label, "ghost", () => {
      if (!current) this.#context.modeler.views.open(key, { cause: "user" });
      this.reselect(elementId);
    });
    open.classList.add("c4-inspector-view");
    open.dataset.view = key;
    open.dataset.focusKey = `view:${key}:${label}`;
    if (current) open.setAttribute("aria-current", "true");
    return open;
  }

  /** The element stays selected in the view it opened, as its frame where it scopes it. */
  private reselect(id: ElementId): void {
    const registry = this.#context.modeler.diagram.get<ElementRegistry>("elementRegistry");
    const shape = registry.get(id) ?? registry.get(boundaryCanvasId(id));
    if (shape)
      new ModelerAccess(this.#context.modeler).service<Selection>("selection")?.select(shape);
  }

  sourceLine(forms: Forms, id: ElementId): HTMLElement[] {
    const reveal = this.#context.onRevealSource;
    if (!reveal) return [];
    const line = C4Document.of(new ModelerAccess(this.#context.modeler).parse()).definitionLine(id);
    if (line === undefined) return [];
    const link = forms.button(`Defined on line ${line}`, "ghost", () => reveal(line));
    link.classList.add("c4-inspector-source");
    link.dataset.focusKey = "source-line";
    return [link];
  }
}
