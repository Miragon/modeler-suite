import {
  canvasModelActions,
  connectNotes,
  type CanvasModelActions,
  type InspectorSlot,
  type NotesConnection,
} from "@miragon/business-model-canvas-renderer";
import { openShellDialog } from "@miragon/modeler-shell";
import type { IdeModelerOptions } from "@miragon/modeler-shell/ide";

interface ServiceSource {
  get<T>(name: string, strict?: boolean): T;
}

/**
 * What the canvas adds to the chrome of one mounted editor: the Model group's dialog and the
 * notes. A service of the modeler's own diagram, so every editor on a page keeps its own.
 */
export class CanvasChrome {
  static readonly $inject = ["injector"];

  #modelActions: CanvasModelActions | undefined;
  #notes: NotesConnection | undefined;

  constructor(private readonly diagram: ServiceSource) {}

  /** The Model group's actions, made once; `dialogRoot` is read when the dialog opens. */
  modelActions(dialogRoot: () => HTMLElement): CanvasModelActions {
    this.#modelActions ??= canvasModelActions(this.diagram, () => ({
      container: dialogRoot(),
      openDialog: openShellDialog,
    }));
    return this.#modelActions;
  }

  connectNotes(inspector: InspectorSlot): void {
    this.#notes = connectNotes(inspector, this.diagram);
  }

  notesOpen(): boolean {
    return this.#notes?.panel.isOpen() ?? false;
  }

  toggleNotes(): void {
    this.#notes?.panel.toggle();
  }

  /** The editor's teardown: the notes go, an open title dialog closes. */
  disconnect(): void {
    this.#notes?.destroy();
    this.#notes = undefined;
    this.#modelActions?.close();
  }
}

export const canvasChromeModule: IdeModelerOptions["additionalModules"][number] = {
  canvasChrome: ["type", CanvasChrome],
};
