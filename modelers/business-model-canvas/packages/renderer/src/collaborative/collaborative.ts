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
import type { ModuleDeclaration } from "didi";
import {
  CaughtError,
  SelectionListeners,
  ViewboxState,
  appearanceSurface,
  destroyedError,
  type ViewState,
} from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { DiagramOptions } from "../viewer/index.js";
import type { Gestures } from "../gestures/index.js";
import type { ContentBounds } from "../io/index.js";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import { isStickyShape, type StickyShape } from "../model/index.js";
import { THEMES } from "../theme/index.js";

/** `meta.notation`: the stable id hosts bind the notation by (Design IQ's `contractNotation`). */
const NOTATION = "business-model-canvas";

/** The contract's factory options plus the renderer's own. */
export interface CollaborativeOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's modules: the shell's `shellModule` in the apps. */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The elements surface with `bounds`, which every mount of this renderer answers. */
type DiagramElementsSurface = ElementsSurface & Required<Pick<ElementsSurface, "bounds">>;

/** The contract surface plus the wrapped diagram, for host-specific wiring (menus, exports). */
export interface CollaborativeDiagram extends CollaborativeModeler {
  readonly elements: DiagramElementsSurface;
  /** Whether the user holds a gesture (contract 1.5); always false on the viewer. */
  readonly interaction: InteractionSurface;
  /** The themes the diagram draws, `THEMES`, and the host's request for one (contract 1.5). */
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
  /** The canvas frame and every sticky (contract 1.3), `undefined` before the first import. */
  contentBounds(): ElementBounds | undefined;
}

/** The editing mount (`meta.editable: true`) of the collaborative-modeler contract. */
export function createCollaborativeModeler(
  options: CollaborativeOptions = {},
): CollaborativeDiagram {
  return new CollaborativeMount(
    new Modeler({
      ...CollaborativeMount.diagramOptions(options),
      freeArea: options.freeArea,
      undoRedoKeys: options.undoRedoKeys ?? true,
    }),
    true,
  ).surface();
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeOptions = {},
): CollaborativeDiagram {
  return new CollaborativeMount(
    new NavigatedViewer(CollaborativeMount.diagramOptions(options)),
    false,
  ).surface();
}

/**
 * The contract's surfaces around a diagram-js modeler or viewer.
 */
class CollaborativeMount {
  readonly #eventBus: EventBus;
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  readonly #content: ContentBounds;
  /** Only the editing mount runs gestures: the viewer has no dragging. */
  readonly #gestures: Gestures | undefined;
  readonly #contentListeners = new Set<() => void>();
  readonly #selections: SelectionListeners;
  readonly #view: ViewboxState;
  #destroyed = false;
  #lastExport = "";
  /** Each waits for the one called before it, so an earlier text never lands over a later one. */
  #waitingImports: Promise<unknown> | undefined;

  constructor(
    private readonly diagram: Modeler | NavigatedViewer,
    private readonly editable: boolean,
  ) {
    this.#eventBus = diagram.get<EventBus>("eventBus");
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#content = diagram.get<ContentBounds>("contentBounds");
    this.#gestures = diagram.getOptional<Gestures>("gestures");
    this.#selections = new SelectionListeners(this.#eventBus, () => this.#destroyed);
    this.#view = new ViewboxState(this.#canvas);
    if (editable) {
      // An import clears the history without this event, so every delivery is a user's change (L3).
      // An earlier listener may unsubscribe a later one during the same delivery.
      this.#eventBus.on("commandStack.changed", () => {
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }
  }

  static diagramOptions(options: CollaborativeOptions): DiagramOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      fitOnImport: options.fitOnImport ?? true,
    };
  }

  surface(): CollaborativeDiagram {
    const diagram = this.diagram;
    const meta: ModelerMeta = {
      notation: NOTATION,
      apiVersion: MODELER_API_VERSION,
      editable: this.editable,
    };
    return {
      meta,
      elements: this.#elements(),
      interaction: this.#interaction(),
      appearance: appearanceSurface(
        () => diagram.container,
        THEMES,
        () => this.#destroyed,
      ),
      diagram,
      attachTo: (host) => {
        diagram.attachTo(host as HTMLElement);
      },
      importText: (text) => this.#importText(text),
      // Asking a destroyed diagram would build a new one on the detached container.
      exportText: () => (this.#destroyed ? this.#lastExport : diagram.exportText()),
      onContentChanged: (callback) => {
        if (!this.editable) return () => undefined;
        this.#contentListeners.add(callback);
        return () => this.#contentListeners.delete(callback);
      },
      getViewState: (): ViewState | undefined => (this.#destroyed ? undefined : this.#view.read()),
      setViewState: (state) => {
        if (!this.#destroyed) this.#view.write(state);
      },
      // No padding: a host's fit adds its own margins (the shell's fit insets).
      contentBounds: () => (this.#destroyed ? undefined : this.#content.contentBounds(0)),
      destroy: () => this.#destroy(),
    };
  }

  #elements(): DiagramElementsSurface {
    const shapeOf = (id: string): StickyShape | undefined => {
      const element = this.#elementRegistry.get(id);
      return isStickyShape(element) ? element : undefined;
    };
    const shapeIds = (elements: readonly unknown[]) =>
      elements.filter(isStickyShape).map((element) => element.id);
    return {
      list: () =>
        this.#destroyed
          ? []
          : (this.#elementRegistry.filter(isStickyShape) as StickyShape[]).map(
              CollaborativeMount.#info,
            ),
      reveal: (id) => {
        const shape = this.#destroyed ? undefined : shapeOf(id);
        if (!shape) return false;
        this.#selection.select(shape);
        this.#canvas.scrollToElement(shape);
        return true;
      },
      selection: () => (this.#destroyed ? [] : shapeIds(this.#selection.get())),
      onSelection: (callback) =>
        this.#selections.subscribe((selected) => callback(shapeIds(selected))),
      bounds: (id): ElementBounds | undefined => {
        const shape = this.#destroyed ? undefined : shapeOf(id);
        return shape && { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
      },
    };
  }

  #interaction(): InteractionSurface {
    const gestures = this.#gestures;
    return {
      active: () => !this.#destroyed && (gestures?.isActive() ?? false),
      onChange: (callback) => {
        if (!gestures) return () => undefined;
        return gestures.onChange((active) => {
          if (!this.#destroyed) callback(active);
        });
      },
    };
  }

  /** After the user's action being applied, so nothing it still does finds its elements gone. */
  #importText(text: string): Promise<ImportResult> {
    const before = this.#waitingImports ?? this.#gestures?.actionEnded();
    if (!before) return this.#importNow(text);
    const imported = before.then(() => this.#importNow(text));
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

  #importNow(text: string): Promise<ImportResult> {
    if (this.#destroyed) return Promise.reject(destroyedError());
    try {
      const result = this.diagram.importText(text);
      // A listener the import called destroyed the modeler.
      return this.#destroyed ? Promise.reject(destroyedError()) : Promise.resolve(result);
    } catch (error) {
      return Promise.reject(CaughtError.of(error));
    }
  }

  #destroy(): void {
    if (this.#destroyed) return;
    const diagram = this.diagram;
    this.#lastExport = CollaborativeMount.#textToKeep(diagram);
    this.#destroyed = true;
    this.#contentListeners.clear();
    // An import whose listener destroyed the modeler still draws its document: keep it (#415).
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

  static #info(shape: StickyShape): ElementInfo {
    return shape.sticky.text ? { id: shape.id, name: shape.sticky.text } : { id: shape.id };
  }
}
