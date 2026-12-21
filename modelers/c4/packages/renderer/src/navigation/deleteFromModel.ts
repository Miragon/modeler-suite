import type { ElementId } from "@miragon/c4-schema-model";
import type { C4Engine } from "../engine/index.js";
import { ModelerAccess } from "./access.js";
import { confirmDestructive, ModelerDialog } from "./dialog.js";
import { ModelDeletion } from "./impact.js";
import type { C4DialogModeler, DialogChrome } from "./types.js";

export interface DeleteSelection {
  readonly ids: readonly ElementId[];
  /** Canvas keys of explicit relationships; implied ones have no statement to delete. */
  readonly relationships: readonly string[];
}

/** The "Delete from model…" of a selection in the diagram the dialogs edit. */
export class DeleteFromModel {
  readonly #modeler: C4DialogModeler;
  readonly #selection: DeleteSelection;

  constructor(modeler: C4DialogModeler, selection: DeleteSelection) {
    this.#modeler = modeler;
    this.#selection = selection;
  }

  deletion(): ModelDeletion {
    const modeler = this.#modeler;
    const workspace = new ModelerAccess(modeler).workspace();
    const engine = modeler.diagram.get<C4Engine>("c4Engine");
    return new ModelDeletion({
      workspace,
      catalog: engine.catalog(workspace),
      members: (view) => new ModelerAccess(modeler).members(view),
      ids: this.#selection.ids,
      relationships: this.#selection.relationships,
      currentView: modeler.views.active().key,
    });
  }

  /**
   * Asks on the chrome before the delete when it reaches beyond the selection (descendants, other
   * views, dynamic steps, instances; SPEC 5.4), and resolves true at once when it does not. The
   * caller runs `deleteFromModel` on true.
   */
  confirmed(chrome: DialogChrome): Promise<boolean> {
    const deletion = this.deletion();
    if (!deletion.reachesBeyondSelection()) return Promise.resolve(true);
    const question = deletion.question();
    const target = { ...chrome, modeler: this.#modeler, ...this.#selection };
    return confirmDestructive(target, { ...question, confirmLabel: "Delete from model" }, () =>
      new ModelerDialog(target).focusCanvas(),
    );
  }
}
