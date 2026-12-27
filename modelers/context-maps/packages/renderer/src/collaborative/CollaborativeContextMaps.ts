import {
  MODELER_API_VERSION,
  type AppearanceSurface,
  type CollaborativeModeler,
  type CollaborativeModelerOptions,
  type ElementBounds,
  type ElementInfo,
  type ElementsSurface,
  type ImportResult,
  type InteractionSurface,
  type ModelerMeta,
} from "@miragon/modeler-api";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { getBBox } from "diagram-js/lib/util/Elements";
import {
  appearanceSurface,
  destroyedError,
  SelectionListeners,
  ViewboxState,
} from "@miragon/modeler-diagram-js";
import type { CmViewerOptions } from "../viewer/index.js";
import type { CmGestureCancel } from "../gesture-cancel/index.js";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import { isCmElement, type CmElement } from "../model/index.js";
import { CONTEXT_MAPS_THEMES } from "../theme/index.js";

/**
 * The contract's factory options (`freeArea`, `fitOnImport`, `undoRedoKeys`, see
 * `CmViewerOptions`) and the renderer's own. The viewer ignores `undoRedoKeys`.
 */
export interface CollaborativeContextMapsOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's own modules (e.g. a host's chrome module). */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The contract surface plus the wrapped diagram for host-specific wiring. */
export interface CollaborativeContextMapsModeler extends CollaborativeModeler {
  readonly elements: ElementsSurface & { bounds(id: string): ElementBounds | undefined };
  contentBounds(): ElementBounds | undefined;
  readonly interaction: InteractionSurface;
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
}

/**
 * The editing mount (`meta.editable: true`) of the collaborative-modeler contract: the text lane
 * is the canonical JSON of a `.cm`/`.cm.json` file (`serializeDocumentText`).
 */
export function createCollaborativeModeler(
  options: CollaborativeContextMapsOptions = {},
): CollaborativeContextMapsModeler {
  return CollaborativeMount.modeler(options);
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeContextMapsOptions = {},
): CollaborativeContextMapsModeler {
  return CollaborativeMount.viewer(options);
}

/** Mounts the editor or the viewer as the collaborative-modeler contract. */
class CollaborativeMount {
  readonly #diagram: Modeler | NavigatedViewer;
  readonly #editable: boolean;
  readonly #eventBus: EventBus;
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  /** The viewer has no dragging: its pan runs outside of it. */
  readonly #gestures: CmGestureCancel | undefined;
  readonly #contentListeners = new Set<() => void>();
  readonly #selections: SelectionListeners;
  readonly #viewbox: ViewboxState;
  #destroyed = false;
  #lastExport = "";
  /** The last import that waits, settled once it has run or failed. */
  #waitingImports: Promise<void> | undefined;

  private constructor(diagram: Modeler | NavigatedViewer, editable: boolean) {
    this.#diagram = diagram;
    this.#editable = editable;
    this.#eventBus = diagram.get<EventBus>("eventBus");
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#gestures = editable ? diagram.get<CmGestureCancel>("cmGestureCancel") : undefined;
    this.#selections = new SelectionListeners(this.#eventBus, () => this.#destroyed);
    this.#viewbox = new ViewboxState(this.#canvas);
  }

  static modeler(options: CollaborativeContextMapsOptions = {}): CollaborativeContextMapsModeler {
    return new CollaborativeMount(
      new Modeler({
        ...CollaborativeMount.#diagramOptions(options),
        undoRedoKeys: options.undoRedoKeys ?? true,
      }),
      true,
    ).#surface();
  }

  static viewer(options: CollaborativeContextMapsOptions = {}): CollaborativeContextMapsModeler {
    return new CollaborativeMount(
      new NavigatedViewer(CollaborativeMount.#diagramOptions(options)),
      false,
    ).#surface();
  }

  static #diagramOptions(options: CollaborativeContextMapsOptions): CmViewerOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      freeArea: options.freeArea,
      fitOnImport: options.fitOnImport,
    };
  }

  #surface(): CollaborativeContextMapsModeler {
    const diagram = this.#diagram;
    // An import erases the history without an event, so every change heard here is the user's.
    if (this.#editable) {
      // An earlier listener may unsubscribe a later one during the same delivery.
      this.#eventBus.on("commandStack.changed", () => {
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }
    return {
      meta: {
        notation: contextMapsNotation.id,
        apiVersion: MODELER_API_VERSION,
        editable: this.#editable,
      } satisfies ModelerMeta,
      elements: this.#elements(),
      interaction: this.#interaction(),
      appearance: appearanceSurface(
        () => diagram.container,
        CONTEXT_MAPS_THEMES,
        () => this.#destroyed,
      ),
      diagram,
      attachTo(host) {
        diagram.attachTo(host as HTMLElement);
      },
      importText: (text) => this.#importText(text),
      exportText: () => {
        // Asking a destroyed diagram would build a new one on the detached container.
        if (this.#destroyed) return this.#lastExport;
        return diagram.exportText();
      },
      onContentChanged: (callback) => {
        if (!this.#editable) return () => undefined;
        this.#contentListeners.add(callback);
        return () => this.#contentListeners.delete(callback);
      },
      getViewState: () => (this.#destroyed ? undefined : this.#viewbox.read()),
      setViewState: (state) => {
        if (!this.#destroyed) this.#viewbox.write(state);
      },
      contentBounds: () => (this.#destroyed ? undefined : diagram.contentBounds()),
      destroy: () => this.#destroy(),
    };
  }

  #interaction(): InteractionSurface {
    const gestures = this.#gestures;
    return {
      active: () => !this.#destroyed && (gestures?.isActive() ?? false),
      onChange: (callback) => {
        if (!gestures || this.#destroyed) return () => undefined;
        // Each on its own, so one that throws silences no other.
        const unsubscribe = gestures.onActiveChange((active) => {
          if (!this.#destroyed) callback(active);
        });
        return () => {
          unsubscribe();
        };
      },
    };
  }

  #elements(): CollaborativeContextMapsModeler["elements"] {
    const elementRegistry = this.#elementRegistry;
    const selection = this.#selection;
    return {
      list: () =>
        this.#destroyed
          ? []
          : (elementRegistry.getAll() as unknown[])
              .filter(isCmElement)
              .map(CollaborativeMount.#elementInfo),
      bounds: (id) => {
        if (this.#destroyed) return undefined;
        const element = elementRegistry.get(id);
        return isCmElement(element) ? CollaborativeMount.#boundsOf(element) : undefined;
      },
      reveal: (id) => {
        if (this.#destroyed) return false;
        const element = elementRegistry.get(id);
        if (!isCmElement(element)) return false;
        selection.select(element as Element);
        this.#canvas.scrollToElement(element as Element);
        return true;
      },
      selection: () => (this.#destroyed ? [] : CollaborativeMount.#elementIds(selection.get())),
      onSelection: (callback) =>
        this.#selections.subscribe((selected) =>
          callback(CollaborativeMount.#elementIds(selected)),
        ),
    };
  }

  /**
   * An import from a host's change or selection listener would replace the elements the user's
   * action still works on, so it waits until the action has finished.
   */
  #importText(text: string): Promise<ImportResult> {
    if (this.#waitingImports) {
      return this.#importLater(
        this.#waitingImports.then(() => this.#whenActionEnded()),
        text,
      );
    }
    const actionEnded = this.#whenActionEnded();
    return actionEnded ? this.#importLater(actionEnded, text) : this.#importNow(text);
  }

  async #importNow(text: string): Promise<ImportResult> {
    if (this.#destroyed) throw destroyedError();
    const { warnings } = this.#diagram.importText(text);
    // A listener the import called destroyed the modeler.
    if (this.#destroyed) throw destroyedError();
    return { warnings: warnings.map((warning) => warning.message) };
  }

  #whenActionEnded(): Promise<void> | undefined {
    return this.#destroyed ? undefined : this.#gestures?.whenActionEnded();
  }

  /** An import called before the waiting ones have run queues behind them, keeping the call order. */
  #importLater(ready: Promise<void>, text: string): Promise<ImportResult> {
    const imported = ready.then(() => this.#importNow(text));
    const settled = imported.then(
      () => undefined,
      () => undefined,
    );
    this.#waitingImports = settled;
    void settled.then(() => {
      if (this.#waitingImports === settled) this.#waitingImports = undefined;
    });
    return imported;
  }

  #destroy(): void {
    if (this.#destroyed) return;
    const diagram = this.#diagram;
    this.#lastExport = CollaborativeMount.#textToKeep(diagram);
    this.#destroyed = true;
    this.#contentListeners.clear();
    // An import whose listener destroyed the modeler still draws its map, which the modeler keeps.
    let imported = false;
    this.#eventBus.on("import.done", () => {
      imported = true;
    });
    const tearDown = () => {
      if (imported) this.#lastExport = CollaborativeMount.#textToKeep(diagram);
      diagram.destroy();
    };
    if (this.#selections.delivering()) queueMicrotask(tearDown);
    else if (this.#gestures) this.#gestures.tearDownAfterHandler(tearDown);
    else diagram.destroy();
  }

  static #textToKeep(diagram: Modeler | NavigatedViewer): string {
    try {
      return diagram.exportText();
    } catch {
      return "";
    }
  }

  static #elementIds(elements: readonly unknown[]): string[] {
    return elements.filter(isCmElement).map((element) => element.id);
  }

  /** The shape's box, or the box around a relationship's waypoints, in diagram coordinates. */
  static #boundsOf(element: CmElement): ElementBounds {
    const { x, y, width, height } = getBBox(element as unknown as Element);
    return { x, y, width, height };
  }

  static #elementInfo(element: CmElement): ElementInfo {
    return element.cmLabel ? { id: element.id, name: element.cmLabel } : { id: element.id };
  }
}
