import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { EditOutcome } from "@miragon/c4-dsl";
import {
  C4Workspace,
  type ElementId,
  type ModelElement,
  type Workspace,
} from "@miragon/c4-schema-model";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess } from "./access.js";
import { ModelerDialog } from "./dialog.js";
import { Forms, type TextField } from "./dom.js";
import type { C4DialogModeler, DialogTarget, OpenedDialog } from "./types.js";
import { relationshipCanvasId } from "../model/index.js";

export const ADD_RELATIONSHIP_TITLE = "Add relationship";

const GENERIC_REFUSAL = "Couldn't write this relationship into the DSL. Edit the text instead.";

/** "Add relationship…" on one dialog target. */
export class AddRelationshipDialog {
  readonly #target: AddRelationshipTarget;

  constructor(target: AddRelationshipTarget) {
    this.#target = target;
  }

  static #isAncestor(workspace: Workspace, ancestorId: ElementId, id: ElementId): boolean {
    for (
      let current = C4Workspace.of(workspace).element(id)?.parentId;
      current !== undefined;
      current = C4Workspace.of(workspace).element(current)?.parentId
    ) {
      if (current === ancestorId) return true;
    }
    return false;
  }

  /**
   * The elements of the current view a relationship from `sourceId` may go to, in document order:
   * never the source itself, and never its parent or child, which Structurizr refuses.
   */
  static #relationshipDestinations(
    target: Pick<DialogTarget, "modeler">,
    sourceId: ElementId,
  ): ModelElement[] {
    const { modeler } = target;
    const workspace = new ModelerAccess(modeler).workspace();
    const members = new Set(new ModelerAccess(modeler).members(modeler.views.active()).elements);
    return workspace.elements.filter(
      (element) =>
        members.has(element.id) &&
        element.id !== sourceId &&
        !AddRelationshipDialog.#isAncestor(workspace, element.id, sourceId) &&
        !AddRelationshipDialog.#isAncestor(workspace, sourceId, element.id),
    );
  }

  static #optionLabel(workspace: Workspace, element: ModelElement): string {
    const parent =
      element.parentId === undefined
        ? undefined
        : C4Workspace.of(workspace).element(element.parentId);
    return parent ? `${element.name} (${parent.name})` : element.name;
  }

  /** A backslash or `${…}` is what the DSL can't store (`unrepresentable`), so the refusal is there. */
  static #looksUnrepresentable(value: string): boolean {
    return value.includes("\\") || value.includes("${");
  }

  static #elementOptions(
    forms: Forms,
    workspace: Workspace,
    elements: readonly ModelElement[],
  ): HTMLOptionElement[] {
    return elements.map((element) => {
      const option = forms.node(
        "option",
        "",
        AddRelationshipDialog.#optionLabel(workspace, element),
      );
      option.value = element.id;
      return option;
    });
  }

  /** The source as a value (`sourceId`), or a choice among the view's elements starting on `from`. */
  static #sourceField(forms: Forms, target: AddRelationshipTarget): SourceField {
    const { modeler, sourceId, from } = target;
    const workspace = new ModelerAccess(modeler).workspace();
    if (sourceId !== undefined) {
      const name = C4Workspace.of(workspace).element(sourceId)?.name ?? sourceId;
      return { root: forms.valueRow("From", name), select: undefined, initial: sourceId };
    }
    const members = new Set(new ModelerAccess(modeler).members(modeler.views.active()).elements);
    const sources = workspace.elements.filter((element) => members.has(element.id));
    const initial = sources.some((element) => element.id === from) ? from : sources[0]?.id;
    const select = forms.node("select", "c4-field-control");
    select.dataset.field = "source";
    select.autofocus = true;
    select.append(...AddRelationshipDialog.#elementOptions(forms, workspace, sources));
    if (initial !== undefined) select.value = initial;
    select.disabled = sources.length === 0;
    const root = forms.node("label", "c4-field", forms.node("span", "c4-field-label", "From"));
    root.append(select);
    return { root, select, initial };
  }

  /**
   * "Add relationship…" from the inspector or the Model menu: the keyboard's way to draw a
   * relationship. The destination is one of the view's other elements; the description and the
   * technology are written with it, as one command. The new relationship ends up selected.
   */
  show(): OpenedDialog {
    const target = this.#target;
    const { modeler } = target;
    return new ModelerDialog(target).open({
      title: ADD_RELATIONSHIP_TITLE,
      className: "c4-add-relationship-dialog",
      render: (body, dialog) => {
        const forms = new Forms(body.ownerDocument);
        const workspace = new ModelerAccess(modeler).workspace();
        const source = AddRelationshipDialog.#sourceField(forms, target);
        let sourceId = source.initial;
        const locked = new ModelerAccess(modeler).isLocked();
        const form = forms.node("form", "c4-dialog");
        const fields = forms.node("fieldset", "c4-form");
        fields.disabled = locked;

        const to = AddRelationshipDialog.#destinationField(forms, source.select === undefined);
        const {
          root: destinationField,
          select: destination,
          clearError: clearDestinationError,
        } = to;
        const noDestination = forms.node(
          "span",
          "c4-field-note",
          "No other element in this view to connect to.",
        );

        const description = forms.textField({
          label: "Description",
          value: "",
          name: "description",
        });
        const technology = forms.textField({
          label: "Technology",
          value: "",
          name: "technology",
        });
        for (const field of [description, technology]) {
          field.control.addEventListener("input", () => field.clearError());
        }
        fields.append(source.root, destinationField, description.root, technology.root);

        const cancel = forms.button("Cancel", "secondary", () => dialog.close());
        const add = forms.button(ADD_RELATIONSHIP_TITLE, "primary", () => undefined);
        add.type = "submit";

        /** The destinations follow the source; a destination chosen before stays while it can. */
        const fillDestinations = (preferred: string | undefined) => {
          const destinations =
            sourceId === undefined
              ? []
              : AddRelationshipDialog.#relationshipDestinations(target, sourceId);
          destination.replaceChildren(
            ...AddRelationshipDialog.#elementOptions(forms, workspace, destinations),
          );
          if (destinations.some((element) => element.id === preferred)) {
            destination.value = preferred ?? "";
          }
          destination.disabled = destinations.length === 0;
          if (destinations.length === 0) destinationField.append(noDestination);
          else noDestination.remove();
          add.disabled = locked || destinations.length === 0;
        };
        fillDestinations(target.to);
        source.select?.addEventListener("change", (event) => {
          sourceId = (event.currentTarget as HTMLSelectElement).value || undefined;
          clearDestinationError();
          fillDestinations(destination.value);
        });

        form.append(fields, forms.node("div", "c4-dialog-footer", cancel, add));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          const from = sourceId;
          if (add.disabled || from === undefined || destination.value === "") return;
          clearDestinationError();
          description.clearError();
          technology.clearError();
          const values = {
            description: description.control.value.trim(),
            technology: technology.control.value.trim(),
          };
          const { outcome, refusal } = editAtField(new ModelerAccess(modeler).eventBus(), () =>
            modeler.c4.createRelationship(from, destination.value, values),
          );
          if (refusal !== undefined || !outcome?.ok) {
            AddRelationshipDialog.#showRefusal(refusal ?? GENERIC_REFUSAL, outcome, {
              description,
              technology,
              to,
            });
            return;
          }
          dialog.close();
          AddRelationshipDialog.#selectCreated(modeler, outcome.created.relationships[0]);
          new ModelerDialog(target).focusCanvas();
        });

        body.replaceChildren(form);
      },
    });
  }

  /** A refusal shows at the field it is about: the description, the field it can't hold, or To. */
  static #showRefusal(
    message: string,
    outcome: EditOutcome | undefined,
    { description, technology, to }: RelationshipFields,
  ): void {
    const reason = outcome && !outcome.ok ? outcome.reason : undefined;
    if (reason === "relationship-exists") {
      description.showError(message);
      description.control.focus();
    } else if (reason === "unrepresentable-value") {
      const at =
        AddRelationshipDialog.#looksUnrepresentable(technology.control.value) &&
        !AddRelationshipDialog.#looksUnrepresentable(description.control.value)
          ? technology
          : description;
      at.showError(message);
      at.control.focus();
    } else {
      to.showError(message);
      to.select.focus();
    }
  }

  static #selectCreated(modeler: C4DialogModeler, key: string | undefined): void {
    if (key === undefined) return;
    const shape = modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .get(relationshipCanvasId(key));
    if (shape) new ModelerAccess(modeler).service<Selection>("selection")?.select(shape);
  }

  /** The "To" select, with the guide's error pattern as a text field has it. */
  static #destinationField(forms: Forms, autofocus: boolean): DestinationField {
    const root = forms.node("label", "c4-field", forms.node("span", "c4-field-label", "To"));
    const select = forms.node("select", "c4-field-control");
    select.dataset.field = "destination";
    select.autofocus = autofocus;
    root.append(select);
    let error: HTMLElement | undefined;
    const clearError = () => {
      error?.remove();
      error = undefined;
      select.removeAttribute("aria-invalid");
      select.removeAttribute("aria-describedby");
    };
    const showError = (message: string) => {
      if (!error) {
        error = forms.node("span", "c4-field-error");
        error.id = Forms.uniqueId("c4-field-error");
        error.setAttribute("role", "alert");
        root.append(error);
      }
      error.textContent = message;
      select.setAttribute("aria-invalid", "true");
      select.setAttribute("aria-describedby", error.id);
    };
    select.addEventListener("change", clearError);
    return { root, select, showError, clearError };
  }
}

/**
 * Where the relationship starts: `sourceId` fixes it (the inspector's element); without it the
 * dialog offers the view's elements, starting on `from`, and the destination starts on `to`
 * (the Model menu's entry, from the selection).
 */
export interface AddRelationshipTarget extends DialogTarget {
  readonly sourceId?: ElementId | undefined;
  readonly from?: ElementId | undefined;
  readonly to?: ElementId | undefined;
}

interface SourceField {
  readonly root: HTMLElement;
  /** Absent where the source is fixed. */
  readonly select: HTMLSelectElement | undefined;
  readonly initial: ElementId | undefined;
}

interface DestinationField {
  readonly root: HTMLElement;
  readonly select: HTMLSelectElement;
  showError(message: string): void;
  clearError(): void;
}

interface RelationshipFields {
  readonly description: TextField;
  readonly technology: TextField;
  readonly to: DestinationField;
}
