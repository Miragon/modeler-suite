import {
  COLORS,
  SHORTCUTS_KEY,
  canvasModelActions,
  connectNotes,
  createCollaborativeModeler,
  createShortcutsDialog,
  diagramMenu,
  renderLegend,
  type CanvasModelActions,
  type CollaborativeDiagram,
  type ContentBounds,
  type NotesConnection,
  type ShortcutsDialog,
} from "@miragon/business-model-canvas-renderer";
import { NEW_CANVAS_TITLE } from "@miragon/business-model-canvas-dsl/notation";
import { BusinessModelCanvas } from "@miragon/business-model-canvas-schema-model";
import { isTextField, openShellDialog, type ShellHandle } from "@miragon/modeler-shell";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebFinding,
  WebModelerApp,
} from "@miragon/modeler-shell/web";
import { CanonicalText } from "./documents.js";

/** Guide §10.7: the ground of "Export as PNG" is the canvas's surround. */
export const PICTURE_BACKGROUND = COLORS.surround;

/**
 * A Business Model Canvas as the shell's web app drives it, with what it adds to the chrome.
 */
export class BusinessModelWebCanvas implements WebCanvas {
  readonly modeler: CollaborativeDiagram;
  readonly #modelActions: CanvasModelActions;
  #shell: ShellHandle | undefined;
  #notes: NotesConnection | undefined;
  #shortcutsDialog: ShortcutsDialog | undefined;

  constructor(chrome: WebCanvasChrome) {
    // The shell's viewport fits every new document itself.
    this.modeler = createCollaborativeModeler({
      additionalModules: [shellModule],
      // Enter or Space on Sticky places one in the block in the centre of the free canvas.
      freeArea: { insets: () => chrome.fitInsets() },
      fitOnImport: false,
    });
    this.#modelActions = canvasModelActions(this.modeler.diagram, () => ({
      container: this.#chromeRoot(),
      openDialog: openShellDialog,
    }));
  }

  get container(): HTMLElement {
    return this.modeler.diagram.container;
  }

  get diagram(): CollaborativeDiagram["diagram"] {
    return this.modeler.diagram;
  }

  /** The chrome's parts the canvas fills: the legend's row, the notes and the shortcuts dialog. */
  connectChrome(shell: ShellHandle): void {
    this.#shell = shell;
    if (shell.legend) renderLegend(shell.legend.body);
    this.#notes = shell.inspector ? connectNotes(shell.inspector, this.diagram) : undefined;
    this.#shortcutsDialog = createShortcutsDialog(shell, {
      shortcutsKey: SHORTCUTS_KEY,
      fileKeys: true,
    });
  }

  /** Model, Export and Help: the entries the VS Code webview shows, plus the .bmc file itself. */
  menu(app: WebModelerApp<BusinessModelWebCanvas>): ReturnType<typeof diagramMenu> {
    return diagramMenu({
      model: this.#modelActions,
      exports: {
        png: { onSelect: () => void app.exportPicture("png") },
        svg: { onSelect: () => void app.exportPicture("svg") },
        text: { onSelect: () => app.exportText(), shortcut: app.saveShortcut },
      },
      showKeyboardShortcuts: () => this.#shortcutsDialog?.open(),
      shortcutsKey: SHORTCUTS_KEY,
      notes: {
        isOpen: () => this.#notes?.panel.isOpen() ?? false,
        toggle: () => this.#notes?.panel.toggle(),
      },
    });
  }

  contentBounds(): Bounds | undefined {
    return this.modeler.contentBounds();
  }

  /** A cheap test only: the chrome asks on every content change. */
  isEmpty(): boolean {
    return this.diagram.get<ContentBounds>("contentBounds").isEmpty();
  }

  isBlank(): boolean {
    return BusinessModelCanvas.of(this.diagram.exportDocument()).isBlank(NEW_CANVAS_TITLE);
  }

  title(): string | undefined {
    return BusinessModelCanvas.of(this.diagram.exportDocument()).title();
  }

  /** The canvas the text holds, as the canvas writes it; throws for a text that is none. */
  async importText(text: string): Promise<readonly WebFinding[]> {
    await this.modeler.importText(new CanonicalText(text).value());
    return [];
  }

  exportText(): string {
    return this.modeler.exportText();
  }

  exportSvg(): Promise<string> {
    return Promise.resolve(this.diagram.saveSVG().svg);
  }

  /** A label being typed belongs in the file: leaving the field commits it. */
  commitPendingEdits(): void {
    const active = this.container.ownerDocument.activeElement;
    if (active instanceof HTMLElement && isTextField(active)) active.blur();
  }

  /** The start card stands on the plain dot grid; the frame shows once a canvas is started. */
  showStartScreen(shown: boolean): void {
    this.diagram
      .get<{ getContainer(): HTMLElement }>("canvas")
      .getContainer()
      .classList.toggle("bmc-start", shown);
  }

  destroy(): void {
    this.#notes?.destroy();
    this.#modelActions.close();
    this.#shortcutsDialog?.destroy();
    this.modeler.destroy();
  }

  /** Where the dialogs open: the shell's root once the chrome is connected. */
  #chromeRoot(): HTMLElement {
    return this.#shell?.root ?? this.container;
  }
}
