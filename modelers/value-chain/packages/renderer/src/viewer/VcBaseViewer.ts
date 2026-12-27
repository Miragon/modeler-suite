import Diagram from "diagram-js/lib/Diagram";
import type { ModuleDeclaration } from "didi";
import type { CollaborativeModelerOptions } from "@miragon/modeler-api";
import { CssLength } from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { EventBusEventCallback } from "diagram-js/lib/core/EventBus";
import { validateDocument, type ValueChainDocument } from "@miragon/value-chain-schema-model";
import type { VcBounds } from "../bounds/index.js";
import type { VcImporter } from "../io/index.js";
import type { VcExporter } from "../io/index.js";
import { saveSVG } from "../io/index.js";
import type { ImportWarning } from "../io/index.js";
import type { VcLabelEditingProvider } from "../label-editing/index.js";
import { isVcElement } from "../model/index.js";

/**
 * The options of `@miragon/modeler-api` 1.2: `freeArea` for keyboard creates (guide §5.5),
 * `fitOnImport: false` and `undoRedoKeys: false` leave the view and the history keys to the host.
 */
export interface VcViewerOptions extends CollaborativeModelerOptions {
  /** Host element. If missing, a detached <div> is created (attach later via attachTo). */
  container?: HTMLElement;
  width?: number | string;
  height?: number | string;
  /** Concatenated to the end of the module list (extension point). */
  additionalModules?: ModuleDeclaration[];
}

interface CommandStackLike {
  clear(emit?: boolean): void;
}

interface PopupMenuLike {
  close(): void;
}

interface GesturesLike {
  cancel(): void;
  afterUserAction(work: () => void): void;
  runHeldWork(): void;
}

/**
 * DI bootstrap and lifecycle shared by Viewer/NavigatedViewer/Modeler, the diagram created on
 * first access. `_getModules()` is a method, not a field, for the subclasses' initialization order.
 */
export abstract class VcBaseViewer {
  protected abstract _getModules(): ModuleDeclaration[];

  private _diagram: Diagram | undefined;
  private readonly _container: HTMLElement;
  private readonly _options: VcViewerOptions;

  constructor(options: VcViewerOptions = {}) {
    this._options = options;
    this._container = this._createContainer(options);
  }

  get container(): HTMLElement {
    return this._container;
  }

  get<T>(name: string): T {
    return this._ensureDiagram().get<T>(name);
  }

  /** Like get(), but returns null instead of throwing when the service is absent. */
  getOptional<T>(name: string): T | null {
    return (this._ensureDiagram().get<T>(name, false) as T | null) ?? null;
  }

  on<T = unknown>(event: string, callback: EventBusEventCallback<T>, priority = 1000): void {
    this.get<EventBus>("eventBus").on(event, priority, callback as EventBusEventCallback<unknown>);
  }

  off<T = unknown>(event: string, callback: EventBusEventCallback<T>): void {
    this.get<EventBus>("eventBus").off(event, callback as EventBusEventCallback<unknown>);
  }

  /**
   * Replaces the diagram and erases the undo history silently (no `commandStack.changed`). The
   * document is validated first, so a rejected one leaves no trace; an open label edit is reopened
   * on its element when that is still there. A running gesture ends first, as Escape ends it, but
   * for a drop being applied; a pan runs on from the current view and an armed palette tool stays
   * armed, each bringing back its selection on the imported elements of the same ids. Synchronous:
   * a host imports through the collaborative modeler's `importText`, which waits for a running user
   * action. A valid document first runs an `importText` or `clear()` still waiting.
   */
  importDocument(document: ValueChainDocument): ImportWarning[] {
    const valid = validateDocument(document);
    this.getOptional<GesturesLike>("vcGestures")?.runHeldWork();
    const labelEditing = this.getOptional<VcLabelEditingProvider>("vcLabelEditingProvider");
    const previous = this._currentDocument();
    labelEditing?.suspend();
    this.getOptional<PopupMenuLike>("popupMenu")?.close();
    this.getOptional<GesturesLike>("vcGestures")?.cancel();
    let warnings: ImportWarning[];
    try {
      warnings = this._render(valid);
    } catch (error) {
      if (previous) {
        this._render(previous);
      }
      throw error;
    }
    labelEditing?.resumeAfterImport();
    return warnings;
  }

  exportDocument(): ValueChainDocument {
    return this.get<VcExporter>("vcExporter").export();
  }

  saveSVG(): { svg: string } {
    return saveSVG(this.get<Canvas>("canvas"), this.get<VcBounds>("vcBounds"));
  }

  /** Zooms to fit the diagram, never above 100%. */
  fitViewport(): void {
    const canvas = this.get<Canvas>("canvas");
    const hasContent = this.get<ElementRegistry>("elementRegistry").getAll().some(isVcElement);
    if (!hasContent) {
      return;
    }
    canvas.zoom("fit-viewport");
    if (canvas.zoom() > 1) {
      canvas.zoom(1);
    }
  }

  /**
   * Empties the diagram, ending a running gesture as `importDocument` does. Called while a user
   * action runs (a command counts until the next microtask, also the host's own), it waits until
   * the action has finished; an `importDocument` in between runs the waiting clear first.
   */
  clear(): void {
    const diagram = this._ensureDiagram();
    const gestures = diagram.get<GesturesLike | null>("vcGestures", false);
    const clearNow = (): void => {
      if (this._diagram !== diagram) return;
      gestures?.cancel();
      diagram.get<VcImporter>("vcImporter").clear();
      diagram.get<CommandStackLike | null>("commandStack", false)?.clear();
    };
    if (gestures) gestures.afterUserAction(clearNow);
    else clearNow();
  }

  attachTo(target: HTMLElement): void {
    this.detach();
    target.appendChild(this._container);
    this.get<Canvas>("canvas").resized();
  }

  detach(): void {
    this._container.parentNode?.removeChild(this._container);
  }

  destroy(): void {
    this._diagram?.destroy();
    this._diagram = undefined;
    this.detach();
  }

  private _render(document: ValueChainDocument): ImportWarning[] {
    const importer = this.get<VcImporter>("vcImporter");
    importer.clear();
    const warnings = importer.import(document);
    this.getOptional<CommandStackLike>("commandStack")?.clear(false);
    this.get<EventBus>("eventBus").fire("import.done", { warnings });
    return warnings;
  }

  private _currentDocument(): ValueChainDocument | undefined {
    try {
      return this.exportDocument();
    } catch {
      return undefined;
    }
  }

  private _createContainer(options: VcViewerOptions): HTMLElement {
    const container = options.container ?? document.createElement("div");
    container.classList.add("vc-container");
    container.style.width = CssLength.of(options.width ?? "100%");
    container.style.height = CssLength.of(options.height ?? (options.container ? "100%" : "600px"));
    return container;
  }

  private _ensureDiagram(): Diagram {
    if (!this._diagram) {
      const modules = [...this._getModules(), ...(this._options.additionalModules ?? [])];
      this._diagram = new Diagram({
        canvas: { container: this._container },
        modules,
        vcPalette: { freeArea: this._options.freeArea },
        vcKeyboard: { undoRedoKeys: this._options.undoRedoKeys ?? true },
        vcImport: { fitOnImport: this._options.fitOnImport ?? true },
      });
    }
    return this._diagram;
  }
}
