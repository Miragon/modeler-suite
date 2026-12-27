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
} from '@miragon/modeler-api';
import {
  appearanceSurface,
  CaughtError,
  destroyedError,
  SelectionListeners,
  ViewboxState,
} from '@miragon/modeler-diagram-js';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import type { ModuleDeclaration } from 'didi';
import type Canvas from 'diagram-js/lib/core/Canvas';
import type ElementRegistry from 'diagram-js/lib/core/ElementRegistry';
import type EventBus from 'diagram-js/lib/core/EventBus';
import type Selection from 'diagram-js/lib/features/selection/Selection';
import type { Gestures } from '../gestures/index.js';
import type { ContentBounds } from '../io/index.js';
import { isNodeShape, type NodeShape } from '../model/index.js';
import { THEMES } from '../theme/index.js';
import { Modeler, NavigatedViewer, type DiagramOptions } from '../viewer/index.js';

/** The contract's factory options plus the renderer's own. */
export interface CollaborativeOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's modules: the shell's `shellModule` in the apps. */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The elements surface with `bounds`, which every mount of this renderer answers. */
export type DiagramElementsSurface = ElementsSurface & Required<Pick<ElementsSurface, 'bounds'>>;

/** The contract surface plus the wrapped diagram, for host-specific wiring (menus, exports). */
export interface CollaborativeDiagram extends CollaborativeModeler {
  readonly elements: DiagramElementsSurface;
  /** Whether the user holds a gesture (contract 1.5); always false on the viewer. */
  readonly interaction: InteractionSurface;
  /** The themes the diagram draws, `THEMES`, and the host's request for one (contract 1.5). */
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
  /** The tight box of the nodes (contract 1.3), `undefined` on an empty canvas. */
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
  readonly #viewbox: ViewboxState;
  #destroyed = false;
  #lastExport = '';
  /**
   * The imports called during a user's action, in call order: each waits for the action and for
   * the one called before it, so an earlier text never lands over a later one.
   */
  #waitingImports: Promise<unknown> | undefined;

  constructor(
    private readonly diagram: Modeler | NavigatedViewer,
    private readonly editable: boolean,
  ) {
    this.#eventBus = diagram.get<EventBus>('eventBus');
    this.#canvas = diagram.get<Canvas>('canvas');
    this.#elementRegistry = diagram.get<ElementRegistry>('elementRegistry');
    this.#selection = diagram.get<Selection>('selection');
    this.#content = diagram.get<ContentBounds>('contentBounds');
    this.#gestures = diagram.getOptional<Gestures>('gestures');
    this.#selections = new SelectionListeners(this.#eventBus, () => this.#destroyed);
    this.#viewbox = new ViewboxState(this.#canvas);
    if (editable) {
      // An import clears the history without this event, so every delivery is a user's change (L3).
      // An earlier listener may destroy the modeler, which drops every listener, or unsubscribe a
      // later one during the same delivery.
      this.#eventBus.on('commandStack.changed', () => {
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }
  }

  static diagramOptions(options: CollaborativeOptions): DiagramOptions {
    return {
      width: '100%',
      height: '100%',
      additionalModules: options.additionalModules ?? [],
      fitOnImport: options.fitOnImport ?? true,
    };
  }

  surface(): CollaborativeDiagram {
    const diagram = this.diagram;
    const meta: ModelerMeta = {
      notation: diagramNotation.id,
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
      getViewState: () => (this.#destroyed ? undefined : this.#viewbox.read()),
      setViewState: (state) => {
        if (!this.#destroyed) this.#viewbox.write(state);
      },
      // No padding: a host's fit adds its own margins (the shell's fit insets).
      contentBounds: () => (this.#destroyed ? undefined : this.#content.contentBounds(0)),
      destroy: () => this.#destroy(),
    };
  }

  #elements(): DiagramElementsSurface {
    const shapeOf = (id: string): NodeShape | undefined => {
      const element = this.#elementRegistry.get(id);
      return isNodeShape(element) ? element : undefined;
    };
    const shapeIds = (elements: readonly unknown[]) =>
      elements.filter(isNodeShape).map((element) => element.id);
    return {
      list: () =>
        this.#destroyed
          ? []
          : (this.#elementRegistry.filter(isNodeShape) as NodeShape[]).map(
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

  /**
   * Imports at once, unless a user's action is being applied (a host importing from the change
   * listener of a drop, a keyboard create or a label commit, or from the selection listener inside a
   * delete or at a drag's start): then it waits until the action has finished, so nothing the
   * action still does finds its elements replaced, and settles after that import.
   */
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
      // A listener the import called (the end of a held gesture, the clear of the selection)
      // destroyed the modeler: the import rejects, as one that waits does once the modeler is
      // destroyed.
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
    // An import whose listener destroyed the modeler goes on to draw its document before its
    // Promise rejects: the modeler keeps that document (#415). Whatever else runs on after the
    // destroy reaches no host, so the text read above stays.
    let imported = false;
    this.#eventBus.on('import.done', () => {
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
      return '';
    }
  }

  static #info(shape: NodeShape): ElementInfo {
    return shape.elementLabel ? { id: shape.id, name: shape.elementLabel } : { id: shape.id };
  }
}
