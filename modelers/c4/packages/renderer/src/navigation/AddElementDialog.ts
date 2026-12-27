import type {
  ElementId,
  ElementKind,
  ModelElement,
  ViewEntry,
  Workspace,
} from "@miragon/c4-schema-model";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess } from "./access.js";
import { ModelerDialog } from "./dialog.js";
import { Forms } from "./dom.js";
import { CanvasReveal } from "../views/index.js";
import type { C4DialogModeler, DialogTarget, OpenedDialog } from "./types.js";

export const ADD_ELEMENT_TITLE = "Add existing element";

/** The model elements the active view of one modeler can still show. */
class AddableElements {
  readonly #modeler: C4DialogModeler;

  constructor(modeler: C4DialogModeler) {
    this.#modeler = modeler;
  }

  /** The kinds a static view shows (SPEC 4.1); containers and components only of its scope. */
  static #fitsView(workspace: Workspace, view: ViewEntry, element: ModelElement): boolean {
    const base: readonly ElementKind[] = ["person", "softwareSystem", "custom"];
    if (base.includes(element.kind)) return true;
    if (view.scopeId === undefined) return false;
    if (view.type === "container") {
      return element.kind === "container" && element.parentId === view.scopeId;
    }
    if (view.type === "component") {
      const scope = workspace.elements.find((candidate) => candidate.id === view.scopeId);
      if (element.kind === "component") return element.parentId === view.scopeId;
      return element.kind === "container" && element.parentId === scope?.parentId;
    }
    return false;
  }

  /** The scope and its ancestors are the view's frames, never members to add. */
  static #framesOf(workspace: Workspace, view: ViewEntry): Set<ElementId> {
    const frames = new Set<ElementId>();
    for (let id = view.scopeId; id !== undefined;) {
      frames.add(id);
      id = workspace.elements.find((candidate) => candidate.id === id)?.parentId;
    }
    return frames;
  }

  list(): ModelElement[] {
    const modeler = this.#modeler;
    const workspace = new ModelerAccess(modeler).workspace();
    const view = modeler.views.active();
    const members = new Set(new ModelerAccess(modeler).members(view).elements);
    const frames = AddableElements.#framesOf(workspace, view);
    return workspace.elements.filter(
      (element) =>
        !members.has(element.id) &&
        !frames.has(element.id) &&
        AddableElements.#fitsView(workspace, view, element),
    );
  }
}

/** "Add existing element…" on one dialog target. */
export class AddElementDialog {
  readonly #target: DialogTarget;

  constructor(target: DialogTarget) {
    this.#target = target;
  }

  static #matches(element: ModelElement, query: string): boolean {
    const needle = query.trim().toLowerCase();
    return (
      needle === "" ||
      element.name.toLowerCase().includes(needle) ||
      element.id.toLowerCase().includes(needle)
    );
  }

  show(): OpenedDialog {
    const target = this.#target;
    const { modeler } = target;
    const checked = new Set<ElementId>();
    let query = "";
    return new ModelerDialog(target).open({
      title: ADD_ELEMENT_TITLE,
      className: "c4-add-element-dialog",
      render: (body, dialog) => {
        const forms = new Forms(body.ownerDocument);
        const workspace = new ModelerAccess(modeler).workspace();
        const candidates = new AddableElements(modeler).list();
        const locked = new ModelerAccess(modeler).isLocked();
        const form = forms.node("form", "c4-dialog");
        const fields = forms.node("fieldset", "c4-form");
        fields.disabled = locked;
        const search = AddElementDialog.#searchInput(forms, query);
        const searchField = forms.node(
          "label",
          "c4-field",
          forms.node("span", "c4-field-label", "Search"),
          search,
        );
        const list = forms.node("div", "c4-dialog-choices");
        list.setAttribute("role", "group");
        list.setAttribute("aria-label", "Elements");
        const error = forms.node("p", "c4-field-error");
        error.id = Forms.uniqueId("c4-add-element-error");
        error.hidden = true;
        error.setAttribute("role", "alert");
        const add = forms.button("Add to view", "primary", () => undefined);
        add.type = "submit";
        const sync = () => {
          add.disabled = locked || checked.size === 0;
        };
        const fill = () => {
          list.replaceChildren();
          const shown = candidates.filter((element) => AddElementDialog.#matches(element, query));
          if (candidates.length === 0) {
            list.append(
              forms.node(
                "p",
                "c4-dialog-text",
                "Every element this view can show is in it already.",
              ),
            );
          } else if (shown.length === 0) {
            list.append(forms.node("p", "c4-dialog-text", `No element matches “${query.trim()}”.`));
          }
          for (const element of shown) {
            const box = forms.node("input");
            box.type = "checkbox";
            box.value = element.id;
            box.checked = checked.has(element.id);
            box.addEventListener("change", () => {
              if (box.checked) checked.add(element.id);
              else checked.delete(element.id);
              sync();
            });
            const parent = workspace.elements.find(({ id }) => id === element.parentId);
            list.append(AddElementDialog.#choice(forms, box, element, parent));
          }
        };
        search.addEventListener("input", () => {
          query = search.value;
          fill();
        });
        fill();
        sync();
        fields.append(searchField, list, error);
        const cancel = forms.button("Cancel", "secondary", () => dialog.close());
        form.append(fields, forms.node("div", "c4-dialog-footer", cancel, add));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (locked || checked.size === 0) return;
          const ids = candidates.filter(({ id }) => checked.has(id)).map(({ id }) => id);
          const { outcome, refusal } = editAtField(new ModelerAccess(modeler).eventBus(), () =>
            modeler.c4.includeInView(ids),
          );
          if (refusal !== undefined || (outcome && !outcome.ok)) {
            error.textContent =
              refusal ?? "Couldn't write this change into the DSL. Edit the text instead.";
            error.hidden = false;
            return;
          }
          dialog.close();
          new ModelerDialog(target).focusCanvas();
          new CanvasReveal(modeler.diagram).selectAndReveal(ids);
        });
        body.replaceChildren(form);
      },
    });
  }

  static #searchInput(forms: Forms, query: string): HTMLInputElement {
    const search = forms.node("input", "c4-field-control");
    search.type = "search";
    search.value = query;
    search.dataset.field = "search";
    search.setAttribute("aria-label", "Search elements");
    search.placeholder = "Search by name";
    search.autofocus = true;
    return search;
  }

  /** The element's checkbox, its name and what it is, with its parent where it has one. */
  static #choice(
    forms: Forms,
    box: HTMLInputElement,
    element: ModelElement,
    parent: ModelElement | undefined,
  ): HTMLElement {
    const kind = AddElementDialog.#kindLabel(element);
    return forms.node(
      "label",
      "c4-field-check",
      box,
      forms.node(
        "span",
        "",
        element.name,
        " ",
        forms.node("span", "c4-dialog-note", parent ? `${kind} in ${parent.name}` : kind),
      ),
    );
  }

  static #kindLabel(element: ModelElement): string {
    return KIND_LABELS[element.kind];
  }
}

const KIND_LABELS: Readonly<Record<ElementKind, string>> = {
  person: "Person",
  softwareSystem: "Software System",
  container: "Container",
  component: "Component",
  custom: "Element",
};

/** The model elements the view type allows and the view does not show yet, in document order. */
export function addableElements(modeler: C4DialogModeler): ModelElement[] {
  return new AddableElements(modeler).list();
}
