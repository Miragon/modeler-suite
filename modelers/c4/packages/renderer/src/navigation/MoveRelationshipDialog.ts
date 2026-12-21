import {
  C4Workspace,
  type ElementId,
  type ModelElement,
  type RelationshipEnd,
  type Workspace,
} from "@miragon/c4-schema-model";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Element } from "diagram-js/lib/model/Types";
import type { EditOutcome } from "@miragon/c4-dsl";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess } from "./access.js";
import { ModelerDialog } from "./dialog.js";
import { Forms } from "./dom.js";
import { CanvasReveal } from "../views/index.js";
import type { C4DialogModeler, DialogTarget, OpenedDialog } from "./types.js";
import { relationshipCanvasId } from "../model/index.js";

const MOVE_TO_CONTAINER_TITLE = "Move to a container";
const MOVE_TO_COMPONENT_TITLE = "Move to a component";
const ASSIGN_LABEL = "Assign";

const GENERIC_REFUSAL = "Couldn't write this change into the DSL. Edit the text instead.";

/** "Move to a container…" on one dialog target. */
export class MoveRelationshipDialog {
  readonly #target: MoveRelationshipTarget;

  constructor(target: MoveRelationshipTarget) {
    this.#target = target;
  }

  /** What the children of an element are called, by the element's kind. */
  static #childWord(element: ModelElement | undefined): "container" | "component" {
    return element?.kind === "container" ? "component" : "container";
  }

  /** "Move to a container…" (the inspector's entry) for a relationship drawn a level up. */
  static entryLabel(workspace: Workspace, ends: readonly RelationshipEnd[]): string {
    const words = new Set(
      ends.map(({ elementId }) =>
        MoveRelationshipDialog.#childWord(C4Workspace.of(workspace).element(elementId)),
      ),
    );
    return words.has("component") && !words.has("container")
      ? `${MOVE_TO_COMPONENT_TITLE}…`
      : `${MOVE_TO_CONTAINER_TITLE}…`;
  }

  static #rowsOf(target: MoveRelationshipTarget): RelationshipEnd[] {
    const { modeler, relationshipKey } = target;
    const workspace = new ModelerAccess(modeler).workspace();
    const view = modeler.views.active();
    if (relationshipKey === undefined) {
      return C4Workspace.of(workspace).hiddenScopeRelationships(
        view,
        new ModelerAccess(modeler).members(view),
      );
    }
    const relationship = workspace.relationships.find(
      (candidate) => candidate.canvasKey === relationshipKey,
    );
    return relationship ? C4Workspace.of(workspace).endsWithChildren(relationship, view) : [];
  }

  static #namesOf(workspace: Workspace, ids: readonly ElementId[]): string {
    const names = ids.map((id) => C4Workspace.of(workspace).element(id)?.name ?? id);
    return names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : names.join("");
  }

  /** Why the relationships don't show a level down and what Assign does, in one or two sentences. */
  static #introText(
    workspace: Workspace,
    rows: readonly RelationshipEnd[],
    scoped: boolean,
  ): string {
    const scopes = [...new Set(rows.map(({ elementId }) => elementId))];
    const word = MoveRelationshipDialog.#childWord(
      C4Workspace.of(workspace).element(scopes[0] ?? ""),
    );
    const names = MoveRelationshipDialog.#namesOf(workspace, scopes);
    if (scoped) {
      return rows.length === 1
        ? `This relationship connects to ${names} itself, so this view can't tell which ${word} makes or takes the call. Assign it to a ${word} to show it here.`
        : `These relationships connect to ${names} itself, so this view can't tell which ${word} makes or takes the call. Assign each one to a ${word} to show it here.`;
    }
    return scopes.length === 1
      ? `This relationship connects to ${names} itself, so ${names}'s ${word} view can't tell which ${word} makes or takes the call and leaves it out. Assign it to a ${word} to show it there.`
      : `This relationship connects to ${names} themselves, so their ${word} views can't tell which ${word} makes or takes the call and leave it out. Assign an end to a ${word} to show it there.`;
  }

  static #rowKey({ relationship, end }: RelationshipEnd): string {
    return `${relationship.canvasKey} ${end}`;
  }

  static #focusIn(body: HTMLElement): FocusedControl | undefined {
    const active = body.ownerDocument.activeElement;
    if (!(active instanceof HTMLElement) || !body.contains(active)) return undefined;
    return {
      row: active.closest<HTMLElement>("fieldset.c4-move-row")?.dataset.row,
      control: active.dataset.control,
    };
  }

  static #sameControl(content: HTMLElement, focused: FocusedControl): HTMLElement | undefined {
    if (focused.control === undefined) return undefined;
    const scope =
      focused.row === undefined
        ? content
        : [...content.querySelectorAll<HTMLElement>("fieldset.c4-move-row")].find(
            (fieldset) => fieldset.dataset.row === focused.row,
          );
    return (
      [...(scope?.querySelectorAll<HTMLElement>("[data-control]") ?? [])].find(
        (control) => control.dataset.control === focused.control,
      ) ?? undefined
    );
  }

  /** The canvas key a relationship has after an edit, following the outcome's renames. */
  static #keyAfter(outcome: Extract<EditOutcome, { ok: true }>, key: string): string {
    let current = key;
    for (const change of outcome.idChanges) {
      if (change.kind === "relationship" && change.from === current) current = change.to;
    }
    return current;
  }

  /**
   * The dialog of the hidden relationships' chip and of "Move to a container…" (SPEC 4.1): why a
   * relationship on a software system (or a container) itself does not show a level down, and per
   * relationship a choice of the child its end moves to. Assign is one command; the dialog then
   * closes and the canvas selects what the view draws of the moved relationship and reveals it with
   * the other end. It follows the document while open and keeps the choices made.
   */
  show(): OpenedDialog {
    const target = this.#target;
    const { modeler } = target;
    const scoped = target.relationshipKey === undefined;
    const firstEnd =
      MoveRelationshipDialog.#rowsOf(target)[0]?.elementId ?? modeler.views.active().scopeId ?? "";
    const title =
      MoveRelationshipDialog.#childWord(
        C4Workspace.of(new ModelerAccess(modeler).workspace()).element(firstEnd),
      ) === "component"
        ? MOVE_TO_COMPONENT_TITLE
        : MOVE_TO_CONTAINER_TITLE;
    const chosen = new Map<string, ElementId>();
    return new ModelerDialog(target).open({
      title,
      className: "c4-move-relationship-dialog",
      follows: true,
      render: (body, dialog) => {
        const forms = new Forms(body.ownerDocument);
        const focused = MoveRelationshipDialog.#focusIn(body);
        const workspace = new ModelerAccess(modeler).workspace();
        const rows = MoveRelationshipDialog.#rowsOf(target);
        const context: RowContext = {
          target,
          dialog,
          workspace,
          locked: new ModelerAccess(modeler).isLocked(),
          chosen,
        };
        const content = forms.node("div", "c4-dialog");
        const intro =
          rows.length === 0
            ? scoped
              ? "This view shows every relationship of its scope now."
              : "This relationship has no end left to move to a container or component."
            : MoveRelationshipDialog.#introText(workspace, rows, scoped);
        content.append(forms.node("p", "c4-dialog-text", intro));
        const drawn = rows.map((row) => MoveRelationshipDialog.#rowView(forms, context, row));
        if (drawn.length > 0) {
          content.append(forms.node("div", "c4-move-rows", ...drawn.map(({ root }) => root)));
        }
        const done = forms.button("Done", "secondary", () => dialog.close());
        done.dataset.control = "done";
        content.append(forms.node("div", "c4-dialog-footer", done));
        body.replaceChildren(content);
        const firstStop = drawn[0]?.focusable ?? done;
        firstStop.autofocus = true;
        // A redraw replaces the focused control: the same one of the same row takes the focus.
        if (focused !== undefined)
          (MoveRelationshipDialog.#sameControl(content, focused) ?? firstStop).focus();
      },
    });
  }

  /** One relationship end: its ends and values, the child to move it to, and Assign. */
  static #rowView(forms: Forms, context: RowContext, row: RelationshipEnd): DrawnRow {
    const { workspace, locked } = context;
    const { relationship, elementId } = row;
    const name = (id: ElementId) => C4Workspace.of(workspace).element(id)?.name ?? id;
    const fieldset = forms.node("fieldset", "c4-move-row");
    fieldset.disabled = locked;
    fieldset.dataset.row = MoveRelationshipDialog.#rowKey(row);
    const details = [
      relationship.description === "" ? "No description" : relationship.description,
      ...(relationship.technology === "" ? [] : [`[${relationship.technology}]`]),
    ].join(" ");
    fieldset.append(
      forms.node(
        "legend",
        "c4-move-title",
        `${name(relationship.sourceId)} → ${name(relationship.destinationId)}`,
      ),
      forms.node("p", "c4-dialog-note c4-move-details", details),
    );
    const children = C4Workspace.of(workspace).children(elementId);
    const word = MoveRelationshipDialog.#childWord(C4Workspace.of(workspace).element(elementId));
    const controls = forms.node("div", "c4-move-controls");
    fieldset.append(controls);
    const assign = forms.button(ASSIGN_LABEL, "secondary", () => undefined);
    assign.dataset.control = "assign";
    if (children.length === 0) {
      const where =
        context.target.modeler.views.active().scopeId === elementId ? "" : ` in its ${word} view`;
      const note = `${name(elementId)} has no ${word}s yet. Add one from the palette${where} first.`;
      assign.disabled = true;
      controls.append(forms.node("p", "c4-field-note", note), assign);
      return { root: fieldset, focusable: assign };
    }
    const select = forms.node("select", "c4-field-control");
    select.dataset.control = "child";
    for (const child of children) {
      const option = forms.node("option", "", child.name);
      option.value = child.id;
      select.append(option);
    }
    const remembered = context.chosen.get(MoveRelationshipDialog.#rowKey(row));
    if (remembered !== undefined && children.some((child) => child.id === remembered)) {
      select.value = remembered;
    }
    const label = `${word === "component" ? "Component" : "Container"} of ${name(elementId)}`;
    controls.append(
      forms.node("label", "c4-field", forms.node("span", "c4-field-label", label), select),
      assign,
    );
    const error = MoveRelationshipDialog.#rowError(forms, fieldset, select);
    select.addEventListener("change", () => {
      context.chosen.set(MoveRelationshipDialog.#rowKey(row), select.value);
      error.clear();
    });
    assign.addEventListener("click", () => {
      if (locked || select.value === "") return;
      error.clear();
      if (!MoveRelationshipDialog.#assignEnd(context, row, select.value, error.show))
        select.focus();
    });
    return { root: fieldset, focusable: select };
  }

  /** The guide's field error (§8) under a row: `aria-invalid` and a message the select names. */
  static #rowError(forms: Forms, fieldset: HTMLElement, select: HTMLSelectElement) {
    let error: HTMLElement | undefined;
    return {
      clear(): void {
        error?.remove();
        error = undefined;
        select.removeAttribute("aria-invalid");
        select.removeAttribute("aria-describedby");
      },
      show(message: string): void {
        if (!error) {
          error = forms.node("p", "c4-field-error");
          error.id = Forms.uniqueId("c4-move-error");
          error.setAttribute("role", "alert");
          fieldset.append(error);
        }
        error.textContent = message;
        select.setAttribute("aria-invalid", "true");
        select.setAttribute("aria-describedby", error.id);
      },
    };
  }

  /**
   * Selects the moved relationship as the view draws it (itself, else the implied one in its place),
   * so the inspector shows it and its fields stay a click away, and reveals it with the other end,
   * which the move may just have brought into the view. The selection first: it opens the inspector,
   * whose panel the area the reveal scrolls into then leaves out.
   */
  static #selectMoved(
    modeler: C4DialogModeler,
    outcome: Extract<EditOutcome, { ok: true }>,
    key: string,
    otherId: ElementId,
  ): void {
    const registry = new ModelerAccess(modeler).service<ElementRegistry>("elementRegistry");
    if (registry === undefined) return;
    const moved = MoveRelationshipDialog.#keyAfter(outcome, key);
    const drawn = [
      moved,
      ...outcome.document.workspace.relationships
        .filter((candidate) => candidate.implied && candidate.impliedBy === moved)
        .map((candidate) => candidate.canvasKey),
    ].find((canvasKey) => registry.get(relationshipCanvasId(canvasKey)) !== undefined);
    const selected = new CanvasReveal(modeler.diagram).select([
      drawn === undefined ? otherId : relationshipCanvasId(drawn),
    ]);
    const other = registry.get(otherId) as Element | undefined;
    new CanvasReveal(modeler.diagram).reveal(
      other === undefined || selected.includes(other) ? selected : [...selected, other],
    );
  }

  /**
   * Moves the row's end to `to` as one command; a refusal stays at the row. Then the dialog closes,
   * as a modal one locks the canvas, and the canvas selects the moved relationship and reveals it
   * with the other end.
   */
  static #assignEnd(
    context: RowContext,
    row: RelationshipEnd,
    to: ElementId,
    showError: (message: string) => void,
  ): boolean {
    const { target, dialog } = context;
    const { modeler } = target;
    const { relationship, end, otherId } = row;
    const { outcome, refusal } = editAtField(new ModelerAccess(modeler).eventBus(), () =>
      modeler.c4.moveRelationshipEnd(relationship.canvasKey, end, to),
    );
    if (refusal !== undefined || !outcome?.ok) {
      showError(refusal ?? GENERIC_REFUSAL);
      return false;
    }
    dialog.close();
    new ModelerDialog(target).focusCanvas();
    MoveRelationshipDialog.#selectMoved(modeler, outcome, relationship.canvasKey, otherId);
    return true;
  }
}

/**
 * Without `relationshipKey`, the relationships of the current view's scope that the view can't
 * draw (the chip's); with it, that relationship's ends a level up (the inspector's entry).
 */
export interface MoveRelationshipTarget extends DialogTarget {
  readonly relationshipKey?: string | undefined;
}

interface FocusedControl {
  readonly row: string | undefined;
  readonly control: string | undefined;
}

interface RowContext {
  readonly target: MoveRelationshipTarget;
  readonly dialog: OpenedDialog;
  readonly workspace: Workspace;
  readonly locked: boolean;
  /** The child chosen per row, kept across redraws. */
  readonly chosen: Map<string, ElementId>;
}

interface DrawnRow {
  readonly root: HTMLElement;
  readonly focusable: HTMLElement;
}
