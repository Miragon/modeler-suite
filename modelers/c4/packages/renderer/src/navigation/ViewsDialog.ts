import {
  C4Workspace,
  type ElementId,
  type StaticViewType,
  type ViewEntry,
  type ViewType,
  type Workspace,
} from "@miragon/c4-schema-model";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess } from "./access.js";
import { ModelerDialog } from "./dialog.js";
import { Forms, type TextField } from "./dom.js";
import type { DialogTarget, OpenedDialog } from "./types.js";

export const VIEWS_DIALOG_TITLE = "Views";
const NEW_VIEW_TITLE = "New view";

export const VIEW_TYPE_LABELS: Readonly<Record<StaticViewType, string>> = {
  systemLandscape: "System landscape",
  systemContext: "System context",
  container: "Container",
  component: "Component",
};

const EDITABLE_TYPES: readonly StaticViewType[] = [
  "systemLandscape",
  "systemContext",
  "container",
  "component",
];

const OTHER_TYPE_LABELS: Readonly<Record<Exclude<ViewType, StaticViewType>, string>> = {
  dynamic: "Dynamic",
  deployment: "Deployment",
  filtered: "Filtered",
  custom: "Custom",
  image: "Image",
};

/** The dialogs of the views (SPEC 7.1), on one target. */
export class ViewDialogs {
  constructor(private readonly target: DialogTarget) {}

  /**
   * The "Views…" dialog (SPEC 7.1): one table per editable view type with title, scope and key on
   * one set of columns, the view on the canvas marked; a row shows its view and closes the dialog.
   * Then the views only Structurizr shows, and "New view…" in the footer. Navigating writes
   * nothing, so it works on a read-only canvas too; creating a view is locked there.
   */
  views(options: ViewsDialogOptions = {}): OpenedDialog {
    const { target } = this;
    const newView = options.onNewView ?? (() => this.newView());
    return new ModelerDialog(target).open({
      title: VIEWS_DIALOG_TITLE,
      className: "c4-views-dialog",
      follows: true,
      render: (body, dialog) =>
        ViewDialogs.#redrawKeepingFocus(body, () =>
          ViewDialogs.#renderViews(dialog, target, body, newView),
        ),
    });
  }

  /**
   * "New view…" (SPEC 7.1): the type, the scope it needs and an optional title; "Create view"
   * writes the view as one command and shows it. It starts on the type.
   */
  newView(): OpenedDialog {
    const { target } = this;
    const form: NewViewForm = { type: "systemContext", scopeId: undefined, title: "" };
    return new ModelerDialog(target).open({
      title: NEW_VIEW_TITLE,
      className: "c4-new-view-dialog",
      follows: true,
      render: (body, dialog) => {
        const redraw = () =>
          ViewDialogs.#redrawKeepingFocus(body, () =>
            new NewViewBody({ target, dialog, form, redraw }).render(body),
          );
        redraw();
      },
    });
  }

  static #isStatic(type: ViewType): type is StaticViewType {
    return (EDITABLE_TYPES as readonly ViewType[]).includes(type);
  }

  /** Restores the focus a redraw took, by the `data-focus-key` the focused control had. */
  static #redrawKeepingFocus(body: HTMLElement, draw: () => HTMLElement): void {
    const owner = body.ownerDocument;
    const focused = owner.activeElement instanceof HTMLElement ? owner.activeElement : undefined;
    const focusKey = focused && body.contains(focused) ? focused.dataset.focusKey : undefined;
    const content = draw();
    body.replaceChildren(content);
    if (focusKey !== undefined) {
      content.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
    }
  }

  static #renderViews(
    dialog: OpenedDialog,
    target: DialogTarget,
    body: HTMLElement,
    newView: () => void,
  ): HTMLElement {
    const forms = new Forms(body.ownerDocument);
    const { modeler } = target;
    const workspace = new ModelerAccess(modeler).workspace();
    const active = modeler.views.active();
    const entries = modeler.views.catalog().list();
    const content = forms.node("div", "c4-dialog c4-views");

    // The dialog is modal: it closes first, so the canvas shows the view and takes the keys, also
    // after Enter or Space on the row.
    const show = (entry: ViewEntry) => {
      dialog.close();
      modeler.views.open(entry.key, { cause: "user" });
      new ModelerDialog(target).focusCanvas();
    };

    for (const type of EDITABLE_TYPES) {
      const ofType = entries.filter((entry) => entry.type === type);
      if (ofType.length === 0) continue;
      content.append(
        ViewDialogs.#viewTable(forms, VIEW_TYPE_LABELS[type], ofType, { active, workspace, show }),
      );
    }
    const others = entries.filter((entry) => !ViewDialogs.#isStatic(entry.type));
    if (others.length > 0) content.append(ViewDialogs.#otherViewsTable(forms, others, workspace));
    content.append(ViewDialogs.#footer(forms, target, dialog, newView));
    return content;
  }

  static #section(forms: Forms, title: string): { root: HTMLElement; headingId: string } {
    const root = forms.node("section", "c4-dialog-section");
    const heading = forms.node("h3", "c4-dialog-heading", title);
    heading.id = Forms.uniqueId("c4-views-heading");
    root.append(heading);
    return { root, headingId: heading.id };
  }

  /** The same three columns in every table, so titles, scopes and keys line up from one to the next. */
  static #viewsTable(forms: Forms, headingId: string): HTMLTableElement {
    const table = forms.node("table", "c4-dialog-table c4-views-table");
    table.setAttribute("aria-labelledby", headingId);
    const columns = forms.node("colgroup");
    for (const name of ["title", "scope", "key"]) {
      columns.append(forms.node("col", `c4-views-column-${name}`));
    }
    table.append(columns);
    return table;
  }

  static #headerRow(
    forms: Forms,
    cells: readonly { readonly title: string; readonly span?: number }[],
  ): HTMLTableSectionElement {
    const head = forms.node("thead");
    const row = head.insertRow();
    for (const { title, span } of cells) {
      const cell = forms.node("th", "", title);
      cell.scope = "col";
      if (span !== undefined) cell.colSpan = span;
      row.append(cell);
    }
    return head;
  }

  /** A key on one line, cut with an ellipsis where the column ends; the whole key is its tooltip. */
  static #keyCell(forms: Forms, key: string): HTMLTableCellElement {
    const code = forms.node("code", "c4-dialog-code", key);
    code.title = key;
    return forms.node("td", "c4-views-key", code);
  }

  static #viewTable(
    forms: Forms,
    label: string,
    entries: readonly ViewEntry[],
    { active, workspace, show }: ViewListing,
  ): HTMLElement {
    const { root, headingId } = ViewDialogs.#section(forms, label);
    const scoped = entries.some((entry) => entry.scopeId !== undefined);
    const table = ViewDialogs.#viewsTable(forms, headingId);
    table.append(
      ViewDialogs.#headerRow(
        forms,
        scoped
          ? [{ title: "Title" }, { title: "Scope" }, { title: "Key" }]
          : [{ title: "Title", span: 2 }, { title: "Key" }],
      ),
    );
    const rows = table.createTBody();
    for (const entry of entries) {
      const row = rows.insertRow();
      const open = forms.node("button", "c4-dialog-row", entry.title);
      open.type = "button";
      open.dataset.view = entry.key;
      open.dataset.focusKey = `view:${entry.key}`;
      if (entry.key === active.key) open.setAttribute("aria-current", "true");
      const note = ViewDialogs.#noteOf(entry);
      if (note) open.append(forms.node("span", "c4-dialog-note", note));
      open.addEventListener("click", () => show(entry));
      const titleCell = forms.node("td", "", open);
      if (!scoped) titleCell.colSpan = 2;
      row.append(titleCell);
      if (scoped) {
        const scope =
          entry.scopeId === undefined
            ? undefined
            : C4Workspace.of(workspace).element(entry.scopeId);
        row.append(forms.node("td", "c4-views-value", scope?.name ?? ""));
      }
      row.append(ViewDialogs.#keyCell(forms, entry.key));
    }
    root.append(table);
    return root;
  }

  static #noteOf(entry: ViewEntry): string | undefined {
    if (entry.state !== "written") return "Not in the file yet";
    if (!entry.editable) return "Read-only: it uses an expression the modeler can't show";
    return undefined;
  }

  static #otherViewsTable(
    forms: Forms,
    entries: readonly ViewEntry[],
    workspace: Workspace,
  ): HTMLElement {
    const { root, headingId } = ViewDialogs.#section(forms, "Other views");
    const table = ViewDialogs.#viewsTable(forms, headingId);
    table.append(
      ViewDialogs.#headerRow(forms, [{ title: "Title" }, { title: "Type" }, { title: "Key" }]),
    );
    const rows = table.createTBody();
    for (const entry of entries) {
      const row = rows.insertRow();
      row.dataset.view = entry.key;
      const scope =
        entry.scopeId === undefined ? undefined : C4Workspace.of(workspace).element(entry.scopeId);
      const type = ViewDialogs.#isStatic(entry.type)
        ? VIEW_TYPE_LABELS[entry.type]
        : OTHER_TYPE_LABELS[entry.type];
      row.append(
        forms.node(
          "td",
          "c4-views-value",
          forms.node("span", "c4-views-title", entry.title || scope?.name || entry.key),
          forms.node("span", "c4-dialog-note", "Shown in Structurizr only"),
        ),
        forms.node("td", "c4-views-value", type),
        ViewDialogs.#keyCell(forms, entry.key),
      );
    }
    root.append(table);
    return root;
  }

  static #footer(
    forms: Forms,
    target: DialogTarget,
    dialog: OpenedDialog,
    newView: () => void,
  ): HTMLElement {
    const locked = new ModelerAccess(target.modeler).isLocked();
    const start = forms.button(`${NEW_VIEW_TITLE}…`, "secondary", () => {
      dialog.close();
      newView();
    });
    start.dataset.focusKey = "new-view";
    start.disabled = locked;
    const parts: HTMLElement[] = [];
    if (locked) {
      const note = forms.node(
        "span",
        "c4-field-note c4-dialog-footer-start",
        "The file is read-only.",
      );
      note.id = Forms.uniqueId("c4-views-locked");
      start.setAttribute("aria-describedby", note.id);
      parts.push(note);
    }
    return forms.node("div", "c4-dialog-footer", ...parts, start);
  }
}

export interface ViewsDialogOptions {
  /** Opens "New view…" once the views dialog has closed; `c4Dialogs` keeps it the one dialog open. */
  readonly onNewView?: () => void;
}

/** The view shown, the workspace the rows name scopes from, and what a row's click does. */
interface ViewListing {
  readonly active: ViewEntry;
  readonly workspace: Workspace;
  readonly show: (entry: ViewEntry) => void;
}

interface NewViewForm {
  type: StaticViewType;
  scopeId: ElementId | undefined;
  title: string;
}

/** What the body of "New view…" draws in and edits. */
interface NewViewContext {
  readonly target: DialogTarget;
  readonly dialog: OpenedDialog;
  readonly form: NewViewForm;
  /** Draws the body again, as a change of the type asks. */
  readonly redraw: () => void;
}

/** The body of "New view…": the type, the scope it needs, an optional title and Create view. */
class NewViewBody {
  readonly #context: NewViewContext;

  constructor(context: NewViewContext) {
    this.#context = context;
  }

  render(body: HTMLElement): HTMLElement {
    const { target, dialog, form } = this.#context;
    const forms = new Forms(body.ownerDocument);
    const { modeler } = target;
    const locked = new ModelerAccess(modeler).isLocked();
    const workspace = new ModelerAccess(modeler).workspace();
    const scopes = NewViewBody.#scopesFor(workspace, form.type);
    if (form.scopeId === undefined || !scopes.some((scope) => scope.id === form.scopeId)) {
      form.scopeId = scopes[0]?.id;
    }
    const root = forms.node("form", "c4-dialog");
    const fields = forms.node("fieldset", "c4-form");
    fields.disabled = locked;
    fields.append(this.#typeField(forms));
    if (form.type !== "systemLandscape") fields.append(this.#scopeField(forms, scopes));
    const title = this.#titleField(forms);
    fields.append(title.root);

    const cancel = forms.button("Cancel", "secondary", () => dialog.close());
    const create = forms.button("Create view", "primary", () => undefined);
    create.type = "submit";
    create.disabled = locked || (form.type !== "systemLandscape" && scopes.length === 0);
    create.dataset.focusKey = "new-view:create";
    root.append(fields, forms.node("div", "c4-dialog-footer", cancel, create));
    root.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!create.disabled) this.#create(title);
    });
    return root;
  }

  #typeField(forms: Forms): HTMLElement {
    const { form, redraw } = this.#context;
    const typeField = forms.node("label", "c4-field", forms.node("span", "c4-field-label", "Type"));
    const typeSelect = forms.node("select", "c4-field-control");
    typeSelect.dataset.focusKey = "new-view:type";
    typeSelect.dataset.field = "type";
    typeSelect.autofocus = true;
    for (const type of EDITABLE_TYPES) {
      const option = forms.node("option", "", VIEW_TYPE_LABELS[type]);
      option.value = type;
      option.selected = type === form.type;
      typeSelect.append(option);
    }
    typeSelect.addEventListener("change", () => {
      form.type = typeSelect.value as StaticViewType;
      redraw();
    });
    typeField.append(typeSelect);
    return typeField;
  }

  #scopeField(forms: Forms, scopes: readonly ScopeChoice[]): HTMLElement {
    const { form } = this.#context;
    const scopeField = forms.node(
      "label",
      "c4-field",
      forms.node("span", "c4-field-label", "Scope"),
    );
    const scopeSelect = forms.node("select", "c4-field-control");
    scopeSelect.dataset.focusKey = "new-view:scope";
    scopeSelect.dataset.field = "scope";
    for (const scope of scopes) {
      const option = forms.node("option", "", scope.label);
      option.value = scope.id;
      option.selected = scope.id === form.scopeId;
      scopeSelect.append(option);
    }
    scopeSelect.addEventListener("change", () => {
      form.scopeId = scopeSelect.value;
    });
    scopeField.append(scopeSelect);
    if (scopes.length === 0) {
      scopeSelect.disabled = true;
      scopeField.append(
        forms.node(
          "span",
          "c4-field-note",
          form.type === "component" ? "Add a container first." : "Add a software system first.",
        ),
      );
    }
    return scopeField;
  }

  #titleField(forms: Forms): TextField {
    const { form } = this.#context;
    const title = forms.textField({
      label: "Title (optional)",
      value: form.title,
      name: "title",
    });
    title.control.dataset.focusKey = "new-view:title";
    title.control.addEventListener("input", () => {
      form.title = title.control.value;
      title.clearError();
    });
    return title;
  }

  #create(title: TextField): void {
    const { target, dialog, form } = this.#context;
    const { modeler } = target;
    const scopeId = form.type === "systemLandscape" ? undefined : form.scopeId;
    const trimmed = form.title.trim();
    const { outcome, refusal } = editAtField(new ModelerAccess(modeler).eventBus(), () =>
      modeler.c4.createView(form.type, scopeId, trimmed === "" ? undefined : trimmed),
    );
    if (refusal !== undefined || !outcome?.ok) {
      title.showError(refusal ?? "Couldn't write this view into the DSL. Edit the text instead.");
      title.control.focus();
      return;
    }
    dialog.close();
    new ModelerDialog(target).focusCanvas();
  }

  /** The elements a view of `type` can be scoped on (SPEC 4.6): systems, or containers. */
  static #scopesFor(workspace: Workspace, type: StaticViewType): ScopeChoice[] {
    if (type === "systemLandscape") return [];
    const kind = type === "component" ? "container" : "softwareSystem";
    return workspace.elements
      .filter((element) => element.kind === kind)
      .map((element) => {
        const parent =
          element.parentId === undefined
            ? undefined
            : C4Workspace.of(workspace).element(element.parentId);
        return {
          id: element.id,
          label: parent ? `${element.name} (${parent.name})` : element.name,
        };
      });
  }
}

/** A system or container a new view can be scoped on, with the name the list shows. */
interface ScopeChoice {
  readonly id: string;
  readonly label: string;
}
