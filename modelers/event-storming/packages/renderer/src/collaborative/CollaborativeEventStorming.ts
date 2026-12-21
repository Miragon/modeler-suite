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
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import type { Injector, ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import {
  appearanceSurface,
  destroyedError,
  SelectionListeners,
  ViewboxState,
} from "@miragon/modeler-diagram-js";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import { importWarningText } from "../io/index.js";
import type { EventStormingViewerOptions } from "../viewer/index.js";
import { isSticky, type EventStormingShape } from "../model/index.js";
import type { EventStormingGestures } from "../gesture/index.js";
import { EVENT_STORMING_THEMES } from "../theme/index.js";

/**
 * The modeler-api factory options plus the renderer's own. The viewer takes the same object and
 * ignores `undoRedoKeys` and `freeArea`.
 */
export interface CollaborativeEventStormingOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's own modules (e.g. a host's chrome module). */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The elements surface with `bounds`, which every Event Storming mount answers. */
export type EventStormingElementsSurface = ElementsSurface &
  Required<Pick<ElementsSurface, "bounds">>;

/** The contract surface plus the wrapped diagram for host-specific wiring. */
export interface CollaborativeEventStormingModeler extends CollaborativeModeler {
  /**
   * The tight box around what the board draws, arrow annotations and a hotspot's tilt included;
   * `undefined` while it has no element (contract 1.3).
   */
  contentBounds(): ElementBounds | undefined;
  readonly elements: EventStormingElementsSurface;
  /**
   * Whether the user holds a gesture on the board (contract 1.5): a drag, a create or append from
   * its first preview on, a paste, a drawing's point drag. An armed palette tool and a pan are
   * none; always false on the viewer.
   */
  readonly interaction: InteractionSurface;
  /**
   * The modes the board draws (`EVENT_STORMING_THEMES`) and the host's request for one (contract
   * 1.5), view state on the renderer's container.
   */
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
}

/**
 * Only stickies are addressable: the DSL writes their ids back. Those of notes, drawings and arrows
 * derive from text or position and would move to another element on the next import.
 */
type AddressableElement = EventStormingShape;

/** The editing mount (`meta.editable: true`) of the collaborative-modeler contract. */
export function createCollaborativeModeler(
  options: CollaborativeEventStormingOptions = {},
): CollaborativeEventStormingModeler {
  return new CollaborativeEventStorming(
    new Modeler({
      ...CollaborativeEventStorming.diagramOptions(options),
      undoRedoKeys: options.undoRedoKeys ?? true,
      freeArea: options.freeArea,
    }),
    true,
  ).mount();
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeEventStormingOptions = {},
): CollaborativeEventStormingModeler {
  return new CollaborativeEventStorming(
    new NavigatedViewer(CollaborativeEventStorming.diagramOptions(options)),
    false,
  ).mount();
}

/** The contract's surfaces around a diagram: its elements, interaction, appearance and text. */
class CollaborativeEventStorming {
  static diagramOptions(
    options: Pick<CollaborativeEventStormingOptions, "additionalModules" | "fitOnImport">,
  ): EventStormingViewerOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      fitOnImport: options.fitOnImport ?? true,
    };
  }

  readonly #diagram: Modeler | NavigatedViewer;
  readonly #editable: boolean;
  readonly #eventBus: EventBus;
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  readonly #gestures: EventStormingGestures | null | undefined;
  readonly #contentListeners = new Set<() => void>();
  readonly #interactionListeners = new Set<(active: boolean) => void>();
  readonly #selections: SelectionListeners;
  readonly #viewbox: ViewboxState;
  readonly #appearance: AppearanceSurface;
  #destroyed = false;
  #lastExport = "";
  /** How many imports have drawn so far; an import that waits for nothing draws inside its call. */
  #importsDrawn = 0;

  constructor(diagram: Modeler | NavigatedViewer, editable: boolean) {
    this.#diagram = diagram;
    this.#editable = editable;
    const eventBus = diagram.get<EventBus>("eventBus");
    this.#eventBus = eventBus;
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#gestures = diagram
      .get<Injector>("injector")
      .get<EventStormingGestures | null>("eventStormingGestures", false);
    eventBus.on("import.done", () => {
      this.#importsDrawn += 1;
    });
    this.#selections = new SelectionListeners(eventBus, () => this.#destroyed);
    this.#viewbox = new ViewboxState(this.#canvas);

    if (editable) {
      eventBus.on("commandStack.changed", () => {
        if (diagram.isReplacingBoard()) return;
        // An earlier listener may destroy the modeler, which drops every listener, or unsubscribe a
        // later one during the same delivery.
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }

    this.#gestures?.onChange((active) => {
      for (const listener of [...this.#interactionListeners]) {
        // An earlier listener may have destroyed the modeler, which drops every listener, or
        // unsubscribed this one during the same delivery.
        if (this.#interactionListeners.has(listener)) listener(active);
      }
    });

    this.#appearance = appearanceSurface(
      () => diagram.container,
      EVENT_STORMING_THEMES,
      () => this.#destroyed,
    );
  }

  mount(): CollaborativeEventStormingModeler {
    const diagram = this.#diagram;
    const meta: ModelerMeta = {
      notation: eventStormingNotation.id,
      apiVersion: MODELER_API_VERSION,
      editable: this.#editable,
    };
    return {
      meta,
      elements: this.#elementsSurface(),
      interaction: this.#interactionSurface(),
      appearance: this.#appearance,
      diagram,
      attachTo(host) {
        diagram.attachTo(host);
      },
      importText: (text) => this.#importText(text),
      exportText: () => {
        // Asking a destroyed diagram would build a new one on the detached container.
        if (this.#destroyed) return this.#lastExport;
        return diagram.exportDSL();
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
      contentBounds() {
        return diagram.contentBounds();
      },
      destroy: () => this.#destroy(),
    };
  }

  #elementsSurface(): EventStormingElementsSurface {
    const elementRegistry = this.#elementRegistry;
    const selection = this.#selection;
    return {
      list: () =>
        this.#destroyed
          ? []
          : (elementRegistry.getAll() as unknown[])
              .filter(CollaborativeEventStorming.#isAddressable)
              .map((element) => CollaborativeEventStorming.#elementInfo(element)),
      reveal: (id) => {
        if (this.#destroyed) return false;
        const element = elementRegistry.get(id);
        if (!CollaborativeEventStorming.#isAddressable(element)) return false;
        selection.select(element);
        this.#canvas.scrollToElement(element);
        return true;
      },
      selection: () =>
        this.#destroyed ? [] : CollaborativeEventStorming.#addressableIds(selection.get()),
      onSelection: (callback) =>
        this.#selections.subscribe((selected) =>
          callback(CollaborativeEventStorming.#addressableIds(selected)),
        ),
      bounds: (id) => {
        if (this.#destroyed) return undefined;
        const element = elementRegistry.get(id);
        return CollaborativeEventStorming.#isAddressable(element)
          ? CollaborativeEventStorming.#elementBounds(element)
          : undefined;
      },
    };
  }

  #interactionSurface(): InteractionSurface {
    return {
      active: () => !this.#destroyed && (this.#gestures?.isActive() ?? false),
      onChange: (callback) => {
        if (this.#destroyed) return () => undefined;
        this.#interactionListeners.add(callback);
        return () => {
          this.#interactionListeners.delete(callback);
        };
      },
    };
  }

  async #importText(text: string): Promise<ImportResult> {
    if (this.#destroyed) throw destroyedError();
    const drawnBefore = this.#importsDrawn;
    const importing = this.#diagram.importDSL(text);
    // An import that waits for nothing has drawn when its call returns, so a later destroy leaves
    // it resolved; one that waits runs until it has drawn.
    const drewInItsCall = this.#importsDrawn > drawnBefore;
    const destroyedInItsCall = this.#destroyed;
    const { warnings } = await importing.catch((error: unknown) => {
      // The viewer rejects in words of its own when the board was torn down while the import
      // waited, also after a listener of the gesture end it began with destroyed the modeler.
      throw this.#destroyed ? destroyedError() : error;
    });
    // A listener the import called destroyed the modeler: the import rejects.
    if (drewInItsCall ? destroyedInItsCall : this.#destroyed) throw destroyedError();
    return { warnings: warnings.map(importWarningText) };
  }

  #destroy(): void {
    if (this.#destroyed) return;
    const diagram = this.#diagram;
    this.#lastExport = CollaborativeEventStorming.#textToKeep(diagram);
    this.#destroyed = true;
    this.#contentListeners.clear();
    this.#interactionListeners.clear();
    // An import whose listener destroyed the modeler still draws its board, which the modeler keeps
    // (#415); nothing else that runs on reaches a host.
    let imported = false;
    this.#eventBus.on("import.done", () => {
      imported = true;
    });
    const tearDown = () => {
      if (imported) this.#lastExport = CollaborativeEventStorming.#textToKeep(diagram);
      diagram.destroy();
    };
    if (this.#selections.delivering()) queueMicrotask(tearDown);
    else if (this.#gestures) this.#gestures.tearDownAfterHandler(tearDown);
    else diagram.destroy();
  }

  static #textToKeep(diagram: Modeler | NavigatedViewer): string {
    try {
      return diagram.exportDSL();
    } catch {
      return "";
    }
  }

  static #isAddressable(element: unknown): element is AddressableElement {
    return isSticky(element);
  }

  static #addressableIds(elements: readonly unknown[]): string[] {
    return elements.filter(CollaborativeEventStorming.#isAddressable).map((element) => element.id);
  }

  /** The sticky's own box in diagram coordinates, read from the live shape. */
  static #elementBounds(element: AddressableElement): ElementBounds {
    return { x: element.x, y: element.y, width: element.width, height: element.height };
  }

  static #elementInfo(element: AddressableElement): ElementInfo {
    const name = element.eventStormingLabel;
    return name ? { id: element.id, name } : { id: element.id };
  }
}
