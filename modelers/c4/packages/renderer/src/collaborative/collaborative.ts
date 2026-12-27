import {
  MODELER_API_VERSION,
  type AppearanceSurface,
  type CollaborativeModeler,
  type CollaborativeModelerOptions,
  type ElementBounds,
  type ImportResult,
  type InteractionSurface,
  type ModelerMeta,
} from "@miragon/modeler-api";
import { c4Notation } from "@miragon/c4-dsl/notation";
import type { ModuleDeclaration } from "didi";
import {
  CaughtError,
  SelectionListeners,
  appearanceSurface,
  destroyedError,
} from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ViewKey } from "@miragon/c4-schema-model";
import type { DiagramOptions, ImportOptions } from "../viewer/index.js";
import type { Gestures } from "../gestures/index.js";
import type { ContentBounds } from "../io/index.js";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import type { C4DiagramExtras, C4ModelingMethods } from "../model/index.js";
import type { ViewService } from "../views/index.js";
import { THEMES } from "../theme/index.js";
import { C4ElementsSurface, type DiagramElementsSurface } from "./elements.js";

/** The contract's factory options plus the renderer's own. */
export interface CollaborativeOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's modules: the shell's `shellModule` in the apps. */
  additionalModules?: ModuleDeclaration[] | undefined;
  /** See `DiagramOptions.identifiers`: `collision-free` for hosts where peers edit one text. */
  identifiers?: "readable" | "collision-free" | undefined;
}

export type { DiagramElementsSurface };

/** `getViewState()`: the view shown and the viewbox, in this key order (the kit compares JSON). */
export interface C4ViewState {
  view: ViewKey;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The contract surface plus the wrapped diagram, for host-specific wiring (menus, exports). */
export interface CollaborativeDiagram
  extends CollaborativeModeler, Omit<C4DiagramExtras, "importText"> {
  /** `options.view` is renderer-only (the VS Code webview); a contract import shows the default view. */
  importText(text: string, options?: ImportOptions): Promise<ImportResult>;
  readonly elements: DiagramElementsSurface;
  /** Whether the user holds a gesture (contract 1.5); always false on the viewer. */
  readonly interaction: InteractionSurface;
  /** The themes the diagram draws, `THEMES`, and the host's request for one (contract 1.5). */
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
  getViewState(): C4ViewState | undefined;
  /** The box of what the view draws (contract 1.3), `undefined` while it draws nothing. */
  contentBounds(): ElementBounds | undefined;
}

interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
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
      identifiers: options.identifiers,
    }),
    true,
  );
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeOptions = {},
): CollaborativeDiagram {
  return new CollaborativeMount(
    new NavigatedViewer(CollaborativeMount.diagramOptions(options)),
    false,
  );
}

/**
 * The contract surface around one diagram, for both mounts. Its functions are own properties, as
 * an object literal's are, so a host may take them apart from it.
 */
class CollaborativeMount implements CollaborativeDiagram {
  readonly meta: ModelerMeta;
  readonly diagram: Modeler | NavigatedViewer;
  readonly elements: DiagramElementsSurface;
  readonly interaction: InteractionSurface;
  readonly appearance: AppearanceSurface;
  readonly views: CollaborativeDiagram["views"];
  readonly c4: C4ModelingMethods;
  readonly #editable: boolean;
  readonly #eventBus: EventBus;
  readonly #canvas: Canvas;
  readonly #content: ContentBounds;
  readonly #views: ViewService;
  /** Only the editing mount runs gestures: the viewer has no dragging. */
  readonly #gestures: Gestures | undefined;
  readonly #contentListeners = new Set<() => void>();
  readonly #selections: SelectionListeners;
  readonly #queue: ActionQueue;
  #destroyed = false;
  #lastExport = "";

  constructor(diagram: Modeler | NavigatedViewer, editable: boolean) {
    this.diagram = diagram;
    this.#editable = editable;
    this.#eventBus = diagram.get<EventBus>("eventBus");
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#content = diagram.get<ContentBounds>("contentBounds");
    const views = diagram.get<ViewService>("c4Views");
    this.#views = views;
    this.#gestures = diagram.getOptional<Gestures>("gestures");
    const isDestroyed = () => this.#destroyed;
    this.#selections = new SelectionListeners(this.#eventBus, isDestroyed);
    this.#queue = new ActionQueue(this.#gestures);
    this.meta = { notation: c4Notation.id, apiVersion: MODELER_API_VERSION, editable };
    if (editable) {
      // An import clears the history without this event, so every delivery is a user's change (L3).
      // An earlier listener may destroy the modeler, which drops every listener, or unsubscribe a
      // later one during the same delivery.
      this.#eventBus.on("commandStack.changed", () => {
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }
    this.elements = new C4ElementsSurface(diagram, this.#selections, isDestroyed);
    const gestures = this.#gestures;
    this.interaction = {
      active: () => !this.#destroyed && (gestures?.isActive() ?? false),
      onChange: (callback) => {
        if (!gestures) return () => undefined;
        return gestures.onChange((active) => {
          if (!this.#destroyed) callback(active);
        });
      },
    };
    this.appearance = appearanceSurface(() => diagram.container, THEMES, isDestroyed);
    this.views = {
      active: () => views.active(),
      catalog: () => views.catalog(),
      open: (key, options) => !this.#destroyed && views.open(key, options),
      parent: () => views.parent(),
      viewboxFor: (key) => views.viewboxFor(key),
    };
    this.c4 = editable
      ? CollaborativeMount.#modelingMethods(diagram, isDestroyed)
      : REFUSING_METHODS;
  }

  readonly attachTo = (host: unknown): void => {
    this.diagram.attachTo(host as HTMLElement);
  };

  /**
   * Imports at once, unless a user's action is being applied (a host importing from the change
   * listener of a drop, a keyboard create or a label commit, or from the selection listener
   * inside a delete or at a drag's start): then it waits until the action has finished, so
   * nothing the action still does finds its elements replaced, and settles after that import.
   */
  readonly importText = (text: string, options: ImportOptions = {}): Promise<ImportResult> =>
    this.#queue.run(() => this.#importNow(text, options));

  // Asking a destroyed diagram would build a new one on the detached container.
  readonly exportText = (): string =>
    this.#destroyed ? this.#lastExport : this.diagram.exportText();

  readonly rebaseText = (text: string): boolean =>
    !this.#destroyed && this.diagram.rebaseText(text);

  readonly isModelEmpty = (): boolean => (this.#destroyed ? true : this.diagram.isModelEmpty());

  readonly onContentChanged = (callback: () => void): (() => void) => {
    if (!this.#editable) return () => undefined;
    this.#contentListeners.add(callback);
    return () => this.#contentListeners.delete(callback);
  };

  readonly getViewState = (): C4ViewState | undefined => {
    if (this.#destroyed) return undefined;
    try {
      const { x, y, width, height } = this.#canvas.viewbox();
      const state = { view: this.#views.active().key, x, y, width, height };
      return CollaborativeMount.#isViewBox(state) ? state : undefined;
    } catch {
      return undefined;
    }
  };

  /**
   * A view the state names that the document has and the canvas does not show switches first;
   * during the user's action that switch and its box wait in the import queue, and an import
   * that ran meanwhile may have removed or shown the view already. Without such a view the box
   * applies at once, and an unknown view is ignored. Nothing commits and nothing changes the
   * export (L5).
   */
  readonly setViewState = (state: unknown): void => {
    if (this.#destroyed || !CollaborativeMount.#isViewBox(state)) return;
    const views = this.#views;
    const box = { x: state.x, y: state.y, width: state.width, height: state.height };
    const named = (state as { view?: unknown }).view;
    const target =
      typeof named === "string" && named !== views.active().key && views.resolves(named)
        ? named
        : undefined;
    const apply = () => {
      if (this.#destroyed) return;
      if (target !== undefined && views.resolves(target) && views.active().key !== target) {
        views.open(target, { cause: "host" });
      }
      if (!this.#destroyed) this.#canvas.viewbox(box);
    };
    if (target === undefined) {
      apply();
      return;
    }
    void this.#queue.run(() => {
      apply();
      return Promise.resolve();
    });
  };

  // No padding: a host's fit adds its own margins (the shell's fit insets).
  readonly contentBounds = (): ElementBounds | undefined =>
    this.#destroyed ? undefined : this.#content.contentBounds(0);

  readonly destroy = (): void => {
    if (this.#destroyed) return;
    const diagram = this.diagram;
    this.#lastExport = CollaborativeMount.#textToKeep(diagram);
    this.#destroyed = true;
    this.#contentListeners.clear();
    // An import whose listener destroyed the modeler goes on to draw its document before its
    // Promise rejects: the modeler keeps that document (#415). Whatever else runs on after the
    // destroy reaches no host, so the text read above stays.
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
  };

  static diagramOptions(options: CollaborativeOptions): DiagramOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      fitOnImport: options.fitOnImport ?? true,
    };
  }

  #importNow(text: string, options: ImportOptions): Promise<ImportResult> {
    if (this.#destroyed) return Promise.reject(destroyedError());
    try {
      const result = this.diagram.importText(text, options);
      // A listener the import called (the end of a held gesture, the clear of the selection)
      // destroyed the modeler: the import rejects, as one that waits does once the modeler is
      // destroyed.
      return this.#destroyed ? Promise.reject(destroyedError()) : Promise.resolve(result);
    } catch (error) {
      return Promise.reject(CaughtError.of(error));
    }
  }

  /** The domain methods of the editing mount; after `destroy()` they run nothing. */
  static #modelingMethods(
    diagram: Modeler | NavigatedViewer,
    isDestroyed: () => boolean,
  ): C4ModelingMethods {
    const modeling = () => (isDestroyed() ? undefined : diagram.get<C4ModelingMethods>("modeling"));
    return {
      editElement: (id, fields) => modeling()?.editElement(id, fields),
      createRelationship: (sourceId, destinationId, fields) =>
        modeling()?.createRelationship(sourceId, destinationId, fields),
      editRelationship: (key, fields) => modeling()?.editRelationship(key, fields),
      moveRelationshipEnd: (key, end, to) => modeling()?.moveRelationshipEnd(key, end, to),
      renameIdentifier: (id, identifier) => modeling()?.renameIdentifier(id, identifier),
      removeFromView: (ids, relationships) => modeling()?.removeFromView(ids, relationships),
      deleteFromModel: (ids, relationships) => modeling()?.deleteFromModel(ids, relationships),
      includeInView: (ids) => modeling()?.includeInView(ids),
      createView: (type, scopeId, title) => modeling()?.createView(type, scopeId, title),
      editView: (key, fields) => modeling()?.editView(key, fields),
      deleteView: (key) => modeling()?.deleteView(key),
      layOutAutomatically: () => modeling()?.layOutAutomatically(),
      editWorkspace: (fields) => modeling()?.editWorkspace(fields),
      applyC4Colours: () => modeling()?.applyC4Colours(),
      insertExample: (exampleText) => modeling()?.insertExample(exampleText),
    };
  }

  static #textToKeep(diagram: Modeler | NavigatedViewer): string {
    try {
      return diagram.exportText();
    } catch {
      return "";
    }
  }

  /** A view the state names is optional; the box is finite with a size. */
  static #isViewBox(state: unknown): state is ViewBox {
    if (typeof state !== "object" || state === null) return false;
    const { x, y, width, height } = state as Record<string, unknown>;
    const finite = (value: unknown): value is number =>
      typeof value === "number" && Number.isFinite(value);
    return finite(x) && finite(y) && finite(width) && finite(height) && width > 0 && height > 0;
  }
}

/** The viewer edits nothing. */
const REFUSING_METHODS: C4ModelingMethods = {
  editElement: () => undefined,
  createRelationship: () => undefined,
  editRelationship: () => undefined,
  moveRelationshipEnd: () => undefined,
  renameIdentifier: () => undefined,
  removeFromView: () => undefined,
  deleteFromModel: () => undefined,
  includeInView: () => undefined,
  createView: () => undefined,
  editView: () => undefined,
  deleteView: () => undefined,
  layOutAutomatically: () => undefined,
  editWorkspace: () => undefined,
  applyC4Colours: () => undefined,
  insertExample: () => undefined,
};

/**
 * The imports called during a user's action, in call order: each waits for the action and for
 * the one called before it, so an earlier text never lands over a later one. A host's
 * `setViewState` that switches views joins the same queue.
 */
class ActionQueue {
  #waiting: Promise<unknown> | undefined;

  constructor(private readonly gestures: Gestures | undefined) {}

  /** Runs `step` once the user's action and every step queued before have finished. */
  run<T>(step: () => Promise<T>): Promise<T> {
    const before = this.#waiting ?? this.gestures?.actionEnded();
    if (!before) return step();
    const ran = before.then(step);
    const settled = ran.then(
      () => undefined,
      () => undefined,
    );
    this.#waiting = settled;
    void settled.then(() => {
      if (this.#waiting === settled) this.#waiting = undefined;
    });
    return ran;
  }
}
