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
import { destroyedError, ViewboxState, type ViewState } from "@miragon/modeler-diagram-js";
import { readBackIds, serializeDSL } from "@miragon/wardley-dsl";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import type { WardleyViewerOptions } from "../viewer/index.js";
import { WARDLEY_THEMES } from "../appearance/index.js";
import { restoreEditorState, setAsideEditorState } from "../viewer/index.js";
import type { WardleyExplore } from "../explore/index.js";
import {
  INTERACTION_CHANGED,
  type InteractionChangedEvent,
  type WardleyInteraction,
} from "../interaction/index.js";
import type { LivePreview } from "../live-preview/index.js";
import { isWardleyShape, type WardleyShape } from "../model/index.js";
import type { PanConstraint } from "../pan-constraint/index.js";

/**
 * The contract's factory options (`freeArea`, `fitOnImport`, `undoRedoKeys`, see
 * `WardleyViewerOptions`) plus the renderer's own. The viewer ignores `undoRedoKeys` and the link
 * handlers, as it has no context pad.
 */
export interface CollaborativeWardleyOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's own modules (e.g. a host's chrome module). */
  additionalModules?: ModuleDeclaration[] | undefined;
  /** Follows a link without a scheme, see `WardleyViewerOptions`. */
  openRelativeLink?: ((address: string) => void) | undefined;
  /** Opens an http(s) or `mailto:` link, see `WardleyViewerOptions`. */
  openExternalLink?: ((address: string) => void) | undefined;
  /** Chooses another map as a link, see `WardleyViewerOptions`. */
  chooseLinkTarget?: (() => Promise<string | undefined>) | undefined;
}

/** The contract's element surface, with the optional `bounds` of contract 1.2 always present. */
export interface WardleyElementsSurface extends ElementsSurface {
  bounds(id: string): ElementBounds | undefined;
}

/**
 * The contract surface, with the optional `contentBounds` of contract 1.3 and `interaction` and
 * `appearance` of contract 1.5 always present, plus the wrapped diagram for host-specific wiring.
 */
export interface CollaborativeWardleyModeler extends CollaborativeModeler {
  readonly elements: WardleyElementsSurface;
  readonly interaction: InteractionSurface;
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
  contentBounds(): ElementBounds | undefined;
}

/** The document id of each canvas element and back (`#documentIds`). */
interface DocumentIds {
  of(canvasId: string): string;
  canvasIdOf(documentId: string): string;
}

/** The host's selection listeners (`#selectionListeners`). */
interface SelectionListeners {
  subscribe(callback: (selected: unknown[]) => void): () => void;
}

/**
 * The named elements: components, anchors, pipelines, submaps and accelerators. Their names are
 * unique on a map, so the id the document derives from a name survives edits to other elements.
 * Notes, annotations, regions and drawings may repeat their text, number or kind, and the parser
 * tells repeats apart by line order, so their ids would move to another element.
 */
const ADDRESSABLE_TYPES: ReadonlySet<string> = new Set([
  "component",
  "anchor",
  "pipeline",
  "submap",
  "accelerator",
]);

/** The editing mount (`meta.editable: true`) of the collaborative-modeler contract. */
export function createCollaborativeModeler(
  options: CollaborativeWardleyOptions = {},
): CollaborativeWardleyModeler {
  return new CollaborativeWardley(
    new Modeler({
      ...CollaborativeWardley.diagramOptions(options),
      undoRedoKeys: options.undoRedoKeys,
      openRelativeLink: options.openRelativeLink,
      openExternalLink: options.openExternalLink,
      chooseLinkTarget: options.chooseLinkTarget,
    }),
    true,
  ).modeler();
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeWardleyOptions = {},
): CollaborativeWardleyModeler {
  return new CollaborativeWardley(
    new NavigatedViewer(CollaborativeWardley.diagramOptions(options)),
    false,
  ).modeler();
}

/** What the elements surface reads of a modeler. */
interface ElementsSurfaceParts {
  readonly ids: DocumentIds;
  readonly selections: SelectionListeners;
  readonly isDestroyed: () => boolean;
}

/** The collaborative-modeler contract on a Wardley Maps modeler or viewer. */
class CollaborativeWardley {
  readonly #diagram: Modeler | NavigatedViewer;
  readonly #editable: boolean;

  constructor(diagram: Modeler | NavigatedViewer, editable: boolean) {
    this.#diagram = diagram;
    this.#editable = editable;
  }

  static #isAddressable(element: unknown): element is WardleyShape {
    return isWardleyShape(element) && ADDRESSABLE_TYPES.has(element.wardleyType);
  }

  static diagramOptions(options: CollaborativeWardleyOptions): WardleyViewerOptions {
    return {
      width: "100%",
      height: "100%",
      additionalModules: options.additionalModules ?? [],
      freeArea: options.freeArea,
      fitOnImport: options.fitOnImport,
    };
  }

  /**
   * The document ids of the canvas's elements and back, read once per content change: an element
   * created or renamed on the canvas keeps its canvas id until the text is read again.
   */
  #documentIds(eventBus: EventBus) {
    const diagram = this.#diagram;
    let byCanvasId: Map<string, string> | undefined;
    let byDocumentId: Map<string, string> | undefined;
    eventBus.on(
      ["elements.changed", "import.done", "diagram.clear", "commandStack.changed"],
      () => (byCanvasId = byDocumentId = undefined),
    );
    const read = () => {
      if (!byCanvasId) {
        try {
          byCanvasId = readBackIds(diagram.exportMap());
        } catch {
          byCanvasId = new Map();
        }
        byDocumentId = new Map([...byCanvasId].map(([canvasId, id]) => [id, canvasId]));
      }
      return { byCanvasId, byDocumentId: byDocumentId! };
    };
    return {
      of: (canvasId: string) => read().byCanvasId.get(canvasId) ?? canvasId,
      canvasIdOf: (documentId: string) => read().byDocumentId.get(documentId) ?? documentId,
    };
  }

  /**
   * The contract's `interaction`, read from the Modeler's `wardleyInteraction`; a viewer has no
   * editing gesture and reports none. `afterUserAction` is the service's wait for the user's running
   * action.
   */
  #interactionOf() {
    const diagram = this.#diagram;
    const service = this.#editable
      ? diagram.get<WardleyInteraction>("wardleyInteraction")
      : undefined;
    const listeners = new Set<(active: boolean) => void>();
    let destroyed = false;
    // The event fires inside diagram-js's drag handling: a host listener that throws there would
    // cancel the user's drag and keep the listeners after it from hearing of the change.
    diagram.get<EventBus>("eventBus").on(INTERACTION_CHANGED, (event: InteractionChangedEvent) => {
      for (const listener of [...listeners]) {
        // An earlier listener may have destroyed the modeler, which drops every listener, or
        // unsubscribed this one during the same delivery.
        if (!listeners.has(listener)) continue;
        try {
          listener(event.active);
        } catch (error) {
          queueMicrotask(() => {
            throw error;
          });
        }
      }
    });
    const surface: InteractionSurface = {
      active: () => !destroyed && service?.isActive() === true,
      onChange(callback) {
        if (destroyed) return () => undefined;
        listeners.add(callback);
        return () => {
          listeners.delete(callback);
        };
      },
    };
    return {
      surface,
      afterUserAction: (): Promise<void> | undefined =>
        destroyed ? undefined : service?.afterUserAction(),
      /** Ends every delivery. */
      stop() {
        destroyed = true;
        listeners.clear();
      },
      /** Runs `teardown` at once, or after the handler of the user's input that runs. */
      tearDownAfterHandler(teardown: () => void) {
        if (service) service.tearDownAfterHandler(teardown);
        else teardown();
      },
    };
  }

  /**
   * The host's selection listeners. The code that calls them goes on with the map once they have
   * returned, also when it is the host's own call: `reveal` scrolls to the element it selected, and
   * an import draws the map after the clear that emptied the selection. A `destroy()` from one of
   * them waits for that code (`delivering`).
   */
  #selectionListeners(eventBus: EventBus, isDestroyed: () => boolean) {
    let deliveries = 0;
    return {
      delivering: (): boolean => deliveries > 0,
      subscribe(callback: (selected: unknown[]) => void): () => void {
        // The teardown cancels a running drag, which brings back the selection from before it.
        // diagram-js's event bus still calls a listener that an earlier one unsubscribed during the
        // same delivery after unsubscribing itself.
        let subscribed = true;
        const listener = (event: unknown) => {
          if (isDestroyed() || !subscribed) return;
          deliveries += 1;
          try {
            callback((event as { newSelection?: unknown[] }).newSelection ?? []);
          } finally {
            deliveries -= 1;
          }
        };
        eventBus.on("selection.changed", listener);
        return () => {
          subscribed = false;
          eventBus.off("selection.changed", listener);
        };
      },
    };
  }

  /**
   * The contract's `appearance`: written onto the container the map is drawn in, so the design tokens
   * resolve their roles there and not from the page around it. View state only: the map, its
   * exports, its history and the view are left as they are.
   */
  #appearanceOf(isDestroyed: () => boolean): AppearanceSurface {
    const root = this.#diagram.container;
    return {
      themes: WARDLEY_THEMES,
      set(request) {
        if (isDestroyed()) return;
        // A host without the contract's types may send anything: it counts as an unlisted theme and
        // as normal contrast.
        const { theme, contrast } = (
          typeof request === "object" && request !== null ? request : {}
        ) as { theme?: unknown; contrast?: unknown };
        const drawn =
          WARDLEY_THEMES.find((listed) => listed === theme) ?? WARDLEY_THEMES[0] ?? "light";
        root.setAttribute("data-cd-theme", drawn);
        if (contrast === "high") root.setAttribute("data-cd-kontrast", "hoch");
        else root.removeAttribute("data-cd-kontrast");
      },
    };
  }

  /**
   * The wait of each import: behind the imports that waited before it, then until each user action
   * still running by then has finished; `undefined` when there is nothing to wait for. A wait rejects
   * once the modeler has been destroyed meanwhile.
   */
  #importTurns(
    afterUserAction: () => Promise<void> | undefined,
    isDestroyed: () => boolean,
  ): () => Promise<void> | undefined {
    let lastWaiting: Promise<void> | undefined;
    const wait = async (ahead: Promise<void> | undefined, action: Promise<void> | undefined) => {
      if (ahead) await ahead.catch(() => undefined);
      for (; ; action = afterUserAction()) {
        if (isDestroyed()) throw destroyedError();
        if (!action) return;
        await action;
      }
    };
    return () => {
      const ahead = lastWaiting;
      const action = afterUserAction();
      if (!ahead && !action) return undefined;
      const turn = wait(ahead, action);
      lastWaiting = turn;
      const taken = () => {
        if (lastWaiting === turn) lastWaiting = undefined;
      };
      turn.then(taken, taken);
      return turn;
    };
  }

  /**
   * Selects an element for `reveal`; explore mode shows it first, never selected out of sight. A
   * listener of that step may destroy the modeler, and reading a destroyed map would build a new one
   * on the detached container: then nothing is selected, and the result is false.
   */
  #selectShown(element: WardleyShape, isDestroyed: () => boolean): boolean {
    const diagram = this.#diagram;
    if (this.#editable) diagram.get<WardleyExplore>("wardleyExplore").revealElement(element.id);
    if (isDestroyed()) return false;
    diagram.get<Selection>("selection").select(element as unknown as Element);
    return true;
  }

  modeler(): CollaborativeWardleyModeler {
    const diagram = this.#diagram;
    const editable = this.#editable;
    const eventBus = diagram.get<EventBus>("eventBus");
    const viewbox = new ViewboxState(diagram.get<Canvas>("canvas"));
    const panConstraint = diagram.get<PanConstraint>("panConstraint");
    const ids = this.#documentIds(eventBus);
    const livePreview = editable ? diagram.get<LivePreview>("wardleyLivePreview") : undefined;
    const interaction = this.#interactionOf();
    const contentListeners = new Set<() => void>();
    let destroyed = false;
    let lastExport = "";
    const selections = this.#selectionListeners(eventBus, () => destroyed);
    const untilItsTurn = this.#importTurns(interaction.afterUserAction, () => destroyed);

    const meta: ModelerMeta = {
      notation: wardleyNotation.id,
      apiVersion: MODELER_API_VERSION,
      editable,
    };

    const imports = new MapImports({
      diagram,
      editable,
      untilItsTurn,
      isDestroyed: () => destroyed,
    });

    // The command stack is the one channel of every user-visible change, config edits included;
    // an import clears it, which is housekeeping, not a change (L1, L3).
    if (editable) {
      eventBus.on("commandStack.changed", () => {
        if (imports.running) return;
        // An earlier listener may destroy the modeler, which drops every listener, or unsubscribe a
        // later one during the same delivery.
        for (const listener of [...contentListeners]) {
          if (contentListeners.has(listener)) listener();
        }
      });
    }

    const elements = this.#elementsOf({
      ids,
      selections,
      isDestroyed: () => destroyed,
    });

    // Never a live preview: a host saves the export at any moment, also while the user drags the plot
    // corner, an evolve target or a label.
    const committedText = (): string => {
      const committed = livePreview?.committedMap();
      return committed ? serializeDSL(committed) : diagram.exportDSL();
    };

    return {
      meta,
      elements,
      interaction: interaction.surface,
      appearance: this.#appearanceOf(() => destroyed),
      diagram,
      attachTo(host) {
        diagram.attachTo(host as HTMLElement);
      },
      importText: (text) => imports.importText(text),
      exportText() {
        // Asking a destroyed diagram would build a new one on the detached container.
        if (destroyed) return lastExport;
        return committedText();
      },
      onContentChanged(callback) {
        if (!editable) return () => undefined;
        contentListeners.add(callback);
        return () => contentListeners.delete(callback);
      },
      getViewState(): ViewState | undefined {
        return destroyed ? undefined : viewbox.read();
      },
      setViewState(state) {
        if (!destroyed) viewbox.write(state);
      },
      // Every map draws its plot, also one without elements, so there is always a box to fit (before
      // the first import the default plot's). A host fits to the box the pan constraint keeps in view.
      contentBounds() {
        if (destroyed) return undefined;
        const { x, y, width, height } = panConstraint.contentBounds();
        return { x, y, width, height };
      },
      destroy() {
        if (destroyed) return;
        lastExport = CollaborativeWardley.#textToKeep(committedText);
        destroyed = true;
        contentListeners.clear();
        interaction.stop();
        // An import whose listener destroyed the modeler goes on to draw its map before its Promise
        // rejects: the modeler keeps that map (#415). Whatever else runs on after the destroy
        // reaches no host, so the text read above stays.
        let imported = false;
        eventBus.on("import.done", () => {
          imported = true;
        });
        const tearDown = () => {
          if (imported) lastExport = CollaborativeWardley.#textToKeep(committedText);
          diagram.destroy();
        };
        if (selections.delivering()) queueMicrotask(tearDown);
        else interaction.tearDownAfterHandler(tearDown);
      },
    };
  }

  /** The contract's `elements`: the named elements under their document ids. */
  #elementsOf({ ids, selections, isDestroyed }: ElementsSurfaceParts): WardleyElementsSurface {
    const diagram = this.#diagram;
    const canvas = diagram.get<Canvas>("canvas");
    const elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    const selection = diagram.get<Selection>("selection");
    const documentIdsOf = (elements: readonly unknown[]): string[] =>
      elements.filter(CollaborativeWardley.#isAddressable).map((element) => ids.of(element.id));

    const elementInfo = (element: WardleyShape): ElementInfo => {
      const id = ids.of(element.id);
      return element.wardleyLabel ? { id, name: element.wardleyLabel } : { id };
    };

    /** The element `list()` reports under `id`, read from the live canvas. */
    const listedElement = (id: string): WardleyShape | undefined => {
      if (isDestroyed()) return undefined;
      const element: unknown = elementRegistry.get(ids.canvasIdOf(id));
      return CollaborativeWardley.#isAddressable(element) && ids.of(element.id) === id
        ? element
        : undefined;
    };

    const selectShown = (element: WardleyShape) => this.#selectShown(element, isDestroyed);

    return {
      list: () =>
        isDestroyed()
          ? []
          : (elementRegistry.getAll() as unknown[])
              .filter(CollaborativeWardley.#isAddressable)
              .map(elementInfo),
      reveal(id) {
        if (isDestroyed()) return false;
        const element = elementRegistry.get(ids.canvasIdOf(id));
        if (!CollaborativeWardley.#isAddressable(element)) return false;
        if (!selectShown(element)) return false;
        canvas.scrollToElement(element as unknown as Element);
        return true;
      },
      selection: () => (isDestroyed() ? [] : documentIdsOf(selection.get())),
      onSelection: (callback) =>
        selections.subscribe((selected) => callback(documentIdsOf(selected))),
      bounds(id) {
        const element = listedElement(id);
        if (!element) return undefined;
        const { x, y, width, height } = element;
        return { x, y, width, height };
      },
    };
  }

  static #textToKeep(committedText: () => string): string {
    try {
      return committedText();
    } catch {
      return "";
    }
  }
}

/** What the imports of a modeler read: the diagram, whether it edits, and when it may import. */
interface MapImportParts {
  readonly diagram: Modeler | NavigatedViewer;
  readonly editable: boolean;
  readonly untilItsTurn: () => Promise<void> | undefined;
  readonly isDestroyed: () => boolean;
}

/** The imports of a modeler's text, one after the other, each after the user's action. */
class MapImports {
  readonly #parts: MapImportParts;
  #running = 0;
  #imported = false;

  constructor(parts: MapImportParts) {
    this.#parts = parts;
  }

  /** An import runs: the command stack's changes are housekeeping, not the user's. */
  get running(): boolean {
    return this.#running > 0;
  }

  async importText(text: string): Promise<ImportResult> {
    const { diagram, editable, untilItsTurn, isDestroyed } = this.#parts;
    if (isDestroyed()) throw destroyedError();
    // A host that echoes its own change back through its store imports from the change listener,
    // while the user's action still runs: a create goes on to select its element and open its name
    // editor, a press that saved a name goes on to start its drag, and a drop's later steps, also
    // those it defers by a task, hold the shapes the import would replace. So the import waits
    // until the action has finished, and after the imports that waited before it.
    const turn = untilItsTurn();
    if (turn) await turn;
    this.#running += 1;
    // An open label editor neither commits during the import nor loses what was typed (L1): it
    // is taken down and reopened on the element with the same id.
    const editorState =
      editable && this.#imported ? setAsideEditorState(diagram as Modeler) : undefined;
    try {
      const importing = diagram.importDSL(text);
      // The map is drawn by the time that call returns: a destroy after it comes from outside the
      // import and leaves it resolved, as in the other renderers.
      const destroyedWhenDrawn = isDestroyed();
      const { warnings } = await importing;
      this.#imported = true;
      // Reading a destroyed map would build a new one on the detached container.
      const restoring = editorState !== undefined && !isDestroyed();
      if (restoring) restoreEditorState(diagram as Modeler, editorState);
      // A listener the import called (the end of a held gesture, the clear of the selection, the
      // selection it brings back) destroyed the modeler: the import rejects, as one that waits
      // does once the modeler is destroyed.
      if (restoring ? isDestroyed() : destroyedWhenDrawn) throw destroyedError();
      return { warnings: warnings.map((warning) => warning.message) };
    } catch (error) {
      if (editorState && !isDestroyed())
        restoreEditorState(diagram as Modeler, editorState, { importRejected: true });
      throw error;
    } finally {
      this.#running -= 1;
    }
  }
}
