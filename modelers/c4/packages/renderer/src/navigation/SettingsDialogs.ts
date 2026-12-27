import type { EditOutcome } from "@miragon/c4-dsl";
import { C4Workspace, type StaticViewType, type ViewKey } from "@miragon/c4-schema-model";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess } from "./access.js";
import { confirmDestructive, ModelerDialog } from "./dialog.js";
import { Forms, type TextField } from "./dom.js";
import type { DialogTarget, OpenedDialog } from "./types.js";
import { VIEW_TYPE_LABELS } from "./ViewsDialog.js";

export const VIEW_SETTINGS_TITLE = "View settings";
export const WORKSPACE_SETTINGS_TITLE = "Workspace settings";

const GENERIC_REFUSAL = "Couldn't write this change into the DSL. Edit the text instead.";

interface FormParts {
  readonly form: HTMLFormElement;
  readonly fields: HTMLFieldSetElement;
  readonly footer: HTMLElement;
}

/** The settings dialogs of a view and of the workspace (SPEC 7.1), on one target. */
export class SettingsDialogs {
  constructor(private readonly target: DialogTarget) {}

  /**
   * "View settings…" (SPEC 7.1): the view's title and description, its key, type and scope
   * read-only, and "Delete view…" for a view that is written in the file.
   */
  view(key?: ViewKey): OpenedDialog {
    const { target } = this;
    const { modeler } = target;
    const entry =
      (key === undefined ? undefined : modeler.views.catalog().resolve(key)) ??
      modeler.views.active();
    return new ModelerDialog(target).open({
      title: VIEW_SETTINGS_TITLE,
      className: "c4-view-settings-dialog",
      render: (body, dialog) => {
        const forms = new Forms(body.ownerDocument);
        const workspace = new ModelerAccess(modeler).workspace();
        const locked = new ModelerAccess(modeler).isLocked();
        const definition = entry.definition;
        const title = forms.textField({
          label: "Title",
          value: definition?.title ?? "",
          placeholder: entry.title,
          name: "title",
        });
        title.control.autofocus = true;
        const description = forms.textField({
          label: "Description",
          value: definition?.description ?? "",
          multiline: true,
          name: "description",
        });
        const parts = SettingsDialogs.#formParts(forms, dialog, locked, () => {
          const fields: { title?: string | null; description?: string | null } = {};
          const nextTitle = SettingsDialogs.#cleared(title.control.value);
          const nextDescription = SettingsDialogs.#cleared(description.control.value);
          if (nextTitle !== (definition?.title ?? null)) fields.title = nextTitle;
          if (nextDescription !== (definition?.description ?? null)) {
            fields.description = nextDescription;
          }
          if (Object.keys(fields).length === 0) {
            dialog.close();
            return;
          }
          SettingsDialogs.#commit(target, dialog, title, () =>
            modeler.c4.editView(entry.key, fields),
          );
        });
        const scope =
          entry.scopeId === undefined
            ? undefined
            : C4Workspace.of(workspace).element(entry.scopeId);
        parts.fields.append(
          title.root,
          description.root,
          forms.valueRow("Type", VIEW_TYPE_LABELS[entry.type as StaticViewType] ?? entry.type),
          ...(scope ? [forms.valueRow("Scope", scope.name)] : []),
          SettingsDialogs.#keyRow(forms, entry.key),
        );
        if (entry.state !== "written") {
          parts.fields.append(
            forms.node("p", "c4-field-note", "Not in the file yet: saving writes the view."),
          );
        } else {
          const remove = forms.destructiveGhostButton("Delete view…", () => {
            dialog.close();
            void confirmDestructive(
              target,
              {
                title: `Delete the view ${entry.title}?`,
                message:
                  "Its layout goes with it. The elements stay in the model and in the other views.",
                confirmLabel: "Delete view",
              },
              () => new ModelerDialog(target).focusCanvas(),
            ).then((confirmed) => {
              if (confirmed) modeler.c4.deleteView(entry.key);
            });
          });
          remove.classList.add("c4-dialog-footer-start");
          remove.disabled = locked;
          parts.footer.prepend(remove);
        }
        body.replaceChildren(parts.form);
      },
    });
  }

  /** "Workspace settings…" (SPEC 7.1): the workspace's name and description. */
  workspace(): OpenedDialog {
    const { target } = this;
    const { modeler } = target;
    return new ModelerDialog(target).open({
      title: WORKSPACE_SETTINGS_TITLE,
      className: "c4-workspace-settings-dialog",
      render: (body, dialog) => {
        const forms = new Forms(body.ownerDocument);
        const workspace = new ModelerAccess(modeler).workspace();
        const name = forms.textField({ label: "Name", value: workspace.name, name: "name" });
        name.control.autofocus = true;
        const description = forms.textField({
          label: "Description",
          value: workspace.description,
          multiline: true,
          name: "description",
        });
        const parts = SettingsDialogs.#formParts(
          forms,
          dialog,
          new ModelerAccess(modeler).isLocked(),
          () => {
            const fields: { name?: string; description?: string } = {};
            const nextName = name.control.value.trim();
            const nextDescription = description.control.value.trim();
            if (nextName !== workspace.name) fields.name = nextName;
            if (nextDescription !== workspace.description) fields.description = nextDescription;
            if (Object.keys(fields).length === 0) {
              dialog.close();
              return;
            }
            SettingsDialogs.#commit(target, dialog, name, () => modeler.c4.editWorkspace(fields));
          },
        );
        parts.fields.append(name.root, description.root);
        body.replaceChildren(parts.form);
      },
    });
  }

  /**
   * A dialog form: the fields, then Cancel and Save; Enter in a single-line field
   * saves. Under the read-only lock the fields are disabled and only Cancel acts.
   */
  static #formParts(
    forms: Forms,
    dialog: OpenedDialog,
    locked: boolean,
    onSubmit: () => void,
  ): FormParts {
    const form = forms.node("form", "c4-dialog");
    const fields = forms.node("fieldset", "c4-form");
    fields.disabled = locked;
    const cancel = forms.button("Cancel", "secondary", () => dialog.close());
    const save = forms.button("Save", "primary", () => undefined);
    save.type = "submit";
    save.disabled = locked;
    const footer = forms.node("div", "c4-dialog-footer", cancel, save);
    form.append(fields, footer);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!locked) onSubmit();
    });
    return { form, fields, footer };
  }

  /** Runs the edit; a refusal shows at `field` and keeps the dialog open. */
  static #commit(
    target: DialogTarget,
    dialog: OpenedDialog,
    field: TextField,
    edit: () => EditOutcome | undefined,
  ): void {
    field.clearError();
    const { outcome, refusal } = editAtField(new ModelerAccess(target.modeler).eventBus(), edit);
    if (refusal !== undefined || (outcome && !outcome.ok)) {
      field.showError(refusal ?? GENERIC_REFUSAL);
      field.control.focus();
      return;
    }
    dialog.close();
  }

  /** The view's key as the DSL writes it, in the code face the views dialog shows keys in. */
  static #keyRow(forms: Forms, key: string): HTMLElement {
    const row = forms.valueRow("Key", "");
    row.querySelector(".c4-field-value")?.append(forms.node("code", "c4-dialog-code", key));
    return row;
  }

  /** `""` clears a value: the statement or positional token goes (SPEC 3.4 `updateView`). */
  static #cleared(value: string): string | null {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
}
