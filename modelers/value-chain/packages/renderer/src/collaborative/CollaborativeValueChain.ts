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
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import {
  CaughtError,
  destroyedError,
  ViewboxState,
  type ViewState,
} from "@miragon/modeler-diagram-js";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import {
  documentFromText,
  serializeDocument,
  type ValueChainDocument,
} from "@miragon/value-chain-schema-model";
import { Modeler, NavigatedViewer, type VcViewerOptions } from "../viewer/index.js";
import { Appearance } from "../appearance/index.js";
import type { VcBounds } from "../bounds/index.js";
import { GESTURE_CHANGED_EVENT, type VcGestures } from "../gesture/index.js";
import { isVcShape, type VcShape } from "../model/index.js";

/** The contract's factory options (`VcViewerOptions`) plus the renderer's own. */
export interface CollaborativeValueChainOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's own modules (e.g. a host's chrome module). */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The contract surface plus the wrapped diagram for host-specific wiring. */
export interface CollaborativeValueChainModeler extends CollaborativeModeler {
  readonly elements: ElementsSurface & Required<Pick<ElementsSurface, "bounds">>;
  /**
   * The tight box around every element and label (also one that runs past its shape), in diagram
   * coordinates without a margin, as the SVG export frames it; undefined while the diagram is empty.
   */
  contentBounds(): ElementBounds | undefined;
  /** Whether the user holds a gesture (`VcGestures.isActive()`); never on the viewer. */
  readonly interaction: InteractionSurface;
  /** `themes` is `VALUE_CHAIN_THEMES`; `set` writes the mode on `diagram.container`. */
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
}

/** The editing mount (`meta.editable: true`) of the collaborative-modeler contract. */
export function createCollaborativeModeler(
  options: CollaborativeValueChainOptions = {},
): CollaborativeValueChainModeler {
  return CollaborativeValueChain.create(
    new Modeler({
      ...CollaborativeValueChain.diagramOptions(options),
      undoRedoKeys: options.undoRedoKeys ?? true,
      freeArea: options.freeArea,
    }),
    true,
  );
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeValueChainOptions = {},
): CollaborativeValueChainModeler {
  return CollaborativeValueChain.create(
    new NavigatedViewer(CollaborativeValueChain.diagramOptions(options)),
    false,
  );
}

/**
 * The host's selection listeners. The code that calls them (`reveal`, an import's clear) goes on
 * with the diagram afterwards, so a `destroy()` from one of them waits for it (`delivering`).
 */
class SelectionListeners {
  readonly #eventBus: EventBus;
  readonly #isDestroyed: () => boolean;
  #deliveries = 0;

  constructor(eventBus: EventBus, isDestroyed: () => boolean) {
    this.#eventBus = eventBus;
    this.#isDestroyed = isDestroyed;
  }

  delivering(): boolean {
    return this.#deliveries > 0;
  }

  subscribe(callback: (selected: readonly unknown[]) => void): () => void {
    // The teardown's cancelled drag brings a selection back, and diagram-js still calls a listener
    // unsubscribed earlier in the same delivery.
    let subscribed = true;
    const listener = (event: unknown) => {
      if (this.#isDestroyed() || !subscribed) return;
      this.#deliveries += 1;
      try {
        callback((event as { newSelection?: unknown[] }).newSelection ?? []);
      } finally {
        this.#deliveries -= 1;
      }
    };
    this.#eventBus.on("selection.changed", listener);
    return () => {
      subscribed = false;
      this.#eventBus.off("selection.changed", listener);
    };
  }
}

/** One mount of the contract; `surface()` is a plain object, so a method taken off it works. */
class CollaborativeValueChain {
  readonly #diagram: Modeler | NavigatedViewer;
  readonly #editable: boolean;
  readonly #eventBus: EventBus;
  readonly #canvas: Canvas;
  readonly #viewbox: ViewboxState;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  readonly #vcBounds: VcBounds;
  readonly #gestures: VcGestures | null;
  readonly #contentListeners = new Set<() => void>();
  readonly #interactionListeners = new Set<(active: boolean) => void>();
  readonly #selections: SelectionListeners;
  readonly #appearance: Appearance;
  #destroyed = false;
  #lastExport = "";

  static diagramOptions(options: CollaborativeValueChainOptions): VcViewerOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      fitOnImport: options.fitOnImport ?? true,
    };
  }

  static create(
    diagram: Modeler | NavigatedViewer,
    editable: boolean,
  ): CollaborativeValueChainModeler {
    return new CollaborativeValueChain(diagram, editable).#surface();
  }

  private constructor(diagram: Modeler | NavigatedViewer, editable: boolean) {
    this.#diagram = diagram;
    this.#editable = editable;
    this.#eventBus = diagram.get<EventBus>("eventBus");
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#viewbox = new ViewboxState(this.#canvas);
    this.#elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#vcBounds = diagram.get<VcBounds>("vcBounds");
    this.#gestures = diagram.getOptional<VcGestures>("vcGestures");
    this.#selections = new SelectionListeners(this.#eventBus, () => this.#destroyed);
    this.#appearance = new Appearance(diagram.container, () => this.#destroyed);
    this.#deliverChanges();
  }

  #surface(): CollaborativeValueChainModeler {
    const meta: ModelerMeta = {
      notation: valueChainNotation.id,
      apiVersion: MODELER_API_VERSION,
      editable: this.#editable,
    };
    return {
      meta,
      elements: {
        list: () => this.#list(),
        reveal: (id) => this.#reveal(id),
        selection: () =>
          this.#destroyed ? [] : CollaborativeValueChain.#shapeIds(this.#selection.get()),
        onSelection: (callback) =>
          this.#selections.subscribe((selected) =>
            callback(CollaborativeValueChain.#shapeIds(selected)),
          ),
        bounds: (id) => this.#bounds(id),
      },
      interaction: {
        active: () => !this.#destroyed && (this.#gestures?.isActive() ?? false),
        onChange: (callback) => this.#onInteractionChange(callback),
      },
      appearance: this.#appearance.surface(),
      diagram: this.#diagram,
      attachTo: (host) => {
        host.appendChild(this.#diagram.container);
        this.#canvas.resized();
      },
      importText: (text) => this.#importText(text),
      exportText: () => this.#exportText(),
      onContentChanged: (callback) => this.#onContentChanged(callback),
      getViewState: (): ViewState | undefined =>
        this.#destroyed ? undefined : this.#viewbox.read(),
      setViewState: (state) => {
        if (!this.#destroyed) this.#viewbox.write(state);
      },
      // A host's fit adds its own insets (contract 1.3), so no padding here.
      contentBounds: () => (this.#destroyed ? undefined : this.#vcBounds.contentBounds(0)),
      destroy: () => this.#destroy(),
    };
  }

  #list(): ElementInfo[] {
    if (this.#destroyed) return [];
    return (this.#elementRegistry.getAll() as unknown[])
      .filter(isVcShape)
      .map(CollaborativeValueChain.#elementInfo);
  }

  #reveal(id: string): boolean {
    if (this.#destroyed) return false;
    const element = this.#elementRegistry.get(id);
    if (!isVcShape(element)) return false;
    this.#selection.select(element);
    this.#canvas.scrollToElement(element);
    return true;
  }

  #bounds(id: string): ElementBounds | undefined {
    if (this.#destroyed) return undefined;
    const element = this.#elementRegistry.get(id);
    if (!isVcShape(element)) return undefined;
    const { x, y, width, height } = element;
    return { x, y, width, height };
  }

  #onInteractionChange(callback: (active: boolean) => void): () => void {
    if (this.#destroyed) return () => undefined;
    const listener = (active: boolean): void => callback(active);
    this.#interactionListeners.add(listener);
    return () => this.#interactionListeners.delete(listener);
  }

  #onContentChanged(callback: () => void): () => void {
    if (!this.#editable) return () => undefined;
    this.#contentListeners.add(callback);
    return () => this.#contentListeners.delete(callback);
  }

  #importText(text: string): Promise<ImportResult> {
    if (this.#destroyed) return Promise.reject(destroyedError());
    let document: ValueChainDocument;
    try {
      document = documentFromText(text);
    } catch (error) {
      return Promise.reject(CaughtError.of(error));
    }
    // From a change listener the user's action still runs and would meet the replaced diagram.
    return new Promise<ImportResult>((resolve, reject) => {
      const importNow = (): void => {
        if (this.#destroyed) {
          reject(destroyedError());
          return;
        }
        try {
          const warnings = this.#diagram.importDocument(document);
          // A listener the import called may have destroyed the modeler.
          if (this.#destroyed) reject(destroyedError());
          else resolve({ warnings: warnings.map((warning) => warning.message) });
        } catch (error) {
          reject(CaughtError.of(error));
        }
      };
      if (this.#gestures) this.#gestures.afterUserAction(importNow);
      else importNow();
    });
  }

  #exportText(): string {
    // Asking a destroyed diagram would build a new one on the detached container.
    if (this.#destroyed) return this.#lastExport;
    return serializeDocument(this.#diagram.exportDocument());
  }

  #destroy(): void {
    if (this.#destroyed) return;
    this.#lastExport = this.#textToKeep();
    this.#destroyed = true;
    this.#contentListeners.clear();
    this.#interactionListeners.clear();
    // An import whose listener destroyed the modeler still draws its document, which the modeler
    // keeps (#415).
    let imported = false;
    this.#eventBus.on("import.done", () => {
      imported = true;
    });
    const tearDown = () => {
      if (imported) this.#lastExport = this.#textToKeep();
      this.#diagram.destroy();
    };
    if (this.#selections.delivering()) queueMicrotask(tearDown);
    else if (this.#gestures) this.#gestures.tearDownAfterHandler(tearDown);
    else this.#diagram.destroy();
  }

  /** Hands the user's changes and the gestures' changes on to the host's listeners. */
  #deliverChanges(): void {
    if (this.#editable) {
      // Imports erase the history without this event, so every delivery is a user's change. An
      // earlier listener may destroy the modeler or unsubscribe a later one.
      this.#eventBus.on("commandStack.changed", () => {
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }

    // Inside the drag's pointer handler diagram-js ends a drag on an error: a throwing host must not
    // cost the user the gesture.
    this.#eventBus.on(GESTURE_CHANGED_EVENT, (event: { active: boolean }) => {
      for (const listener of [...this.#interactionListeners]) {
        if (this.#destroyed || !this.#interactionListeners.has(listener)) continue;
        try {
          listener(event.active);
        } catch (error) {
          reportError(error);
        }
      }
    });
  }

  #textToKeep(): string {
    try {
      return serializeDocument(this.#diagram.exportDocument());
    } catch {
      return "";
    }
  }

  static #shapeIds(selected: readonly unknown[]): string[] {
    return selected.filter(isVcShape).map((element) => element.id);
  }

  static #elementInfo(element: VcShape): ElementInfo {
    return element.vcLabel ? { id: element.id, name: element.vcLabel } : { id: element.id };
  }
}
