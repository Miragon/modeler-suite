import type { NotesScope } from "@miragon/business-model-canvas-schema-model";

/**
 * The way from the canvas to the host's title dialog and notes panel, which the host registers.
 */
export default class HostLauncher {
  private launchNotes: ((scope: NotesScope, addNote: boolean) => void) | undefined;
  private launchCanvasTitle: (() => void) | undefined;

  registerCanvasTitle(launch: () => void): void {
    this.launchCanvasTitle = launch;
  }

  hasCanvasTitle(): boolean {
    return this.launchCanvasTitle !== undefined;
  }

  openCanvasTitle(): void {
    this.launchCanvasTitle?.();
  }

  registerNotes(launch: (scope: NotesScope, addNote: boolean) => void): void {
    this.launchNotes = launch;
  }

  hasNotes(): boolean {
    return this.launchNotes !== undefined;
  }

  openNotes(scope: NotesScope, addNote: boolean): void {
    this.launchNotes?.(scope, addNote);
  }
}
