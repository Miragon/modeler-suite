import {
  DELETE_DONE_EVENT,
  EDIT_NOTICE_EVENT,
  EDIT_NOTICE_TEXTS,
  EDIT_REFUSED_EVENT,
  LAYOUT_APPLIED_EVENT,
  deleteDoneText,
  type CollaborativeDiagram,
  type DeleteDoneEvent,
  type EditNoticeEvent,
  type EditRefusedEvent,
} from "@miragon/c4-renderer";
import type { ShellHandle, ToastHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { RefusalToast } from "./notices.js";

type DiagramViewport = DiagramJsConnection["viewport"];

interface CommandStackLike {
  undo(): void;
}

/**
 * What the canvas tells the user besides the document: a refused edit, what an edit did besides
 * what was asked, what Delete chose with an Undo, and the fit after a new layout.
 */
export class CanvasFeedback {
  readonly #modeler: CollaborativeDiagram;
  readonly #shell: ShellHandle;
  readonly #viewport: DiagramViewport;
  /** The one Undo of a delete a toast offers; a newer delete, an edit or an import ends it. */
  #deleteUndo: ToastHandle | undefined;

  constructor(modeler: CollaborativeDiagram, shell: ShellHandle, viewport: DiagramViewport) {
    this.#modeler = modeler;
    this.#shell = shell;
    this.#viewport = viewport;
  }

  connect(): void {
    const diagram = this.#modeler.diagram;
    diagram.on<EditRefusedEvent>(EDIT_REFUSED_EVENT, (event) => {
      this.#shell.toast(new RefusalToast(event));
    });
    diagram.on<EditNoticeEvent>(EDIT_NOTICE_EVENT, (event) => {
      const text = event.message ?? EDIT_NOTICE_TEXTS[event.notice];
      this.#shell.toast({ status: "info", text });
    });
    // The new layout may lie where the viewport doesn't look.
    diagram.on(LAYOUT_APPLIED_EVENT, () => this.#viewport.fit());
    // Delete chose between the view and the model without asking, so the toast says which it was.
    diagram.on<DeleteDoneEvent>(DELETE_DONE_EVENT, (event) => this.#offerDeleteUndo(event));
    // An edit would make the offer undo something else; an import cleared the history.
    this.#modeler.onContentChanged(() => this.#withdrawDeleteUndo());
    diagram.on("import.done", () => this.#withdrawDeleteUndo());
    diagram.on("diagram.destroy", () => this.#withdrawDeleteUndo());
  }

  #offerDeleteUndo(event: DeleteDoneEvent): void {
    const text = deleteDoneText(event);
    if (text === undefined) return;
    this.#withdrawDeleteUndo();
    const offer = this.#shell.toast({
      status: "info",
      text,
      action: {
        label: "Undo",
        onSelect: () => {
          if (this.#deleteUndo !== offer) return;
          this.#deleteUndo = undefined;
          this.#modeler.diagram.get<CommandStackLike>("commandStack").undo();
        },
      },
    });
    this.#deleteUndo = offer;
  }

  #withdrawDeleteUndo(): void {
    this.#deleteUndo?.dismiss();
    this.#deleteUndo = undefined;
  }
}
