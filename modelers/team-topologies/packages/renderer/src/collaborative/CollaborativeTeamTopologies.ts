/** The Team Topologies modeler behind the collaborative-modeler contract of `@miragon/modeler-api`. */

import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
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
import { Topology, type TtDocument } from "@miragon/team-topologies-schema-model";
import type { Injector, ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { Modeler } from "../viewer/index.js";
import { NavigatedViewer } from "../viewer/index.js";
import { isTtElement, type TtElement } from "../model/index.js";
import {
  appearanceSurface,
  destroyedError,
  SelectionListeners,
  ViewboxState,
} from "@miragon/modeler-diagram-js";
import { TEAM_TOPOLOGIES_THEMES } from "../theme/index.js";
import { InteractionTracker } from "./interaction.js";
import { UserActions } from "./user-actions.js";

/**
 * The contract's factory options (`freeArea`, `fitOnImport`, `undoRedoKeys`; the viewer ignores
 * `freeArea` and `undoRedoKeys`) plus the renderer's own.
 */
export interface CollaborativeTeamTopologiesOptions extends CollaborativeModelerOptions {
  /** Appended to the renderer's own modules (e.g. a host's chrome module). */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/** The elements surface with the optional `bounds` of contract 1.2, which this renderer has. */
export interface TtElementsSurface extends ElementsSurface {
  bounds(id: string): ElementBounds | undefined;
}

/**
 * The contract surface, with the optional `contentBounds` of contract 1.3 and `interaction` and
 * `appearance` of contract 1.5, which this renderer has, plus the wrapped diagram for
 * host-specific wiring.
 */
export interface CollaborativeTeamTopologiesModeler extends CollaborativeModeler {
  readonly elements: TtElementsSurface;
  readonly interaction: InteractionSurface;
  readonly appearance: AppearanceSurface;
  readonly diagram: Modeler | NavigatedViewer;
  contentBounds(): ElementBounds | undefined;
}

/** The editing mount (`meta.editable: true`) of the collaborative-modeler contract. */
export function createCollaborativeModeler(
  options: CollaborativeTeamTopologiesOptions = {},
): CollaborativeTeamTopologiesModeler {
  return CollaborativeMount.create(
    new Modeler({
      ...CollaborativeMount.optionsOf(options),
      undoRedoKeys: options.undoRedoKeys ?? true,
      freeArea: options.freeArea,
    }),
    true,
    options.fitOnImport ?? true,
  );
}

/** The read-only mount (`meta.editable: false`): imports, exports and reveals, never edits. */
export function createCollaborativeViewer(
  options: CollaborativeTeamTopologiesOptions = {},
): CollaborativeTeamTopologiesModeler {
  return CollaborativeMount.create(
    new NavigatedViewer(CollaborativeMount.optionsOf(options)),
    false,
    options.fitOnImport ?? true,
  );
}

class CollaborativeMount implements CollaborativeTeamTopologiesModeler {
  static optionsOf(options: Pick<CollaborativeTeamTopologiesOptions, "additionalModules">) {
    return { width: "100%", height: "100%", additionalModules: options.additionalModules ?? [] };
  }

  static create(
    diagram: Modeler | NavigatedViewer,
    editable: boolean,
    fitOnImport: boolean,
  ): CollaborativeTeamTopologiesModeler {
    return new CollaborativeMount(diagram, editable, fitOnImport);
  }

  readonly meta: ModelerMeta;
  readonly elements: TtElementsSurface;
  readonly interaction: InteractionSurface;
  readonly appearance: AppearanceSurface;
  readonly #eventBus: EventBus;
  readonly #interaction: InteractionTracker;
  readonly #userActions: UserActions;
  readonly #contentListeners = new Set<() => void>();
  readonly #selections: SelectionListeners;
  readonly #viewbox: ViewboxState;
  #importsRunning = 0;
  #destroyed = false;
  #lastExport = "";
  /** The imports that wait for a user action, each settled before the next one runs. */
  #waitingImports: Promise<unknown> | undefined;

  private constructor(
    readonly diagram: Modeler | NavigatedViewer,
    private readonly editable: boolean,
    private readonly fitOnImport: boolean,
  ) {
    const eventBus = diagram.get<EventBus>("eventBus");
    const canvas = diagram.get<Canvas>("canvas");
    const dragging =
      diagram.get<Injector>("injector").get<Dragging | null>("dragging", false) ?? null;
    this.#eventBus = eventBus;
    this.#interaction = new InteractionTracker(eventBus, dragging);
    this.#userActions = new UserActions(eventBus);
    this.#selections = new SelectionListeners(eventBus, () => this.#destroyed);
    this.#viewbox = new ViewboxState(canvas);
    this.meta = { notation: teamTopologiesNotation.id, apiVersion: MODELER_API_VERSION, editable };
    if (editable) {
      eventBus.on("commandStack.changed", () => {
        if (this.#importsRunning > 0) return;
        // An earlier listener may destroy the modeler or unsubscribe a later one.
        for (const listener of [...this.#contentListeners]) {
          if (this.#contentListeners.has(listener)) listener();
        }
      });
    }
    this.elements = this.#elementsSurface(canvas);
    this.interaction = this.#interaction.surface;
    this.appearance = appearanceSurface(
      () => diagram.container,
      TEAM_TOPOLOGIES_THEMES,
      () => this.#destroyed,
    );
  }

  attachTo(host: HTMLElement): void {
    this.diagram.attachTo(host);
  }

  async importText(text: string): Promise<ImportResult> {
    if (this.#destroyed) throw destroyedError();
    const document = Topology.parse(text).document;
    if (this.#userActions.running() || this.#waitingImports) {
      return this.#importAfterUserAction(document);
    }
    return this.#importNow(document);
  }

  exportText(): string {
    // Asking a destroyed diagram would build a new one on the detached container.
    if (this.#destroyed) return this.#lastExport;
    return this.#exportNow();
  }

  onContentChanged(callback: () => void): () => void {
    if (!this.editable) return () => undefined;
    this.#contentListeners.add(callback);
    return () => this.#contentListeners.delete(callback);
  }

  getViewState() {
    return this.#destroyed ? undefined : this.#viewbox.read();
  }

  setViewState(state: Parameters<CollaborativeModeler["setViewState"]>[0]): void {
    if (!this.#destroyed) this.#viewbox.write(state);
  }

  contentBounds(): ElementBounds | undefined {
    return this.diagram.contentBounds();
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#lastExport = this.#textToKeep();
    this.#destroyed = true;
    this.#contentListeners.clear();
    this.#interaction.stop();
    this.#userActions.stop();
    // An import whose listener destroyed the modeler still draws its document, which it keeps (#415).
    let imported = false;
    this.#eventBus.on("import.done", () => {
      imported = true;
    });
    const tearDown = () => {
      if (imported) this.#lastExport = this.#textToKeep();
      this.diagram.destroy();
    };
    if (this.#selections.delivering()) queueMicrotask(tearDown);
    else this.#userActions.tearDownAfterHandler(tearDown);
  }

  #exportNow(): string {
    return Topology.of(this.diagram.exportDocument()).text();
  }

  #textToKeep(): string {
    try {
      return this.#exportNow();
    } catch {
      return "";
    }
  }

  #importNow(document: TtDocument): ImportResult {
    if (this.#destroyed) throw destroyedError();
    this.#importsRunning += 1;
    try {
      const { warnings } = this.diagram.importDocument(document, { fit: this.fitOnImport });
      // A listener the import called destroyed the modeler: the import rejects, as a waiting one does.
      if (this.#destroyed) throw destroyedError();
      return { warnings: warnings.map((warning) => warning.message) };
    } finally {
      this.#importsRunning -= 1;
    }
  }

  #importAfterUserAction(document: TtDocument): Promise<ImportResult> {
    const imported = (this.#waitingImports ?? Promise.resolve())
      .then(() => this.#userActions.untilNoActionRuns())
      .then(() => this.#importNow(document));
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

  #elementsSurface(canvas: Canvas): TtElementsSurface {
    const elementRegistry = this.diagram.get<ElementRegistry>("elementRegistry");
    const selection = this.diagram.get<Selection>("selection");
    return {
      list: () =>
        this.#destroyed
          ? []
          : (elementRegistry.getAll() as unknown[])
              .filter(isTtElement)
              .map(CollaborativeMount.#elementInfo),
      reveal: (id) => {
        if (this.#destroyed) return false;
        const element = elementRegistry.get(id);
        if (!isTtElement(element)) return false;
        selection.select(element);
        canvas.scrollToElement(element);
        return true;
      },
      selection: () => (this.#destroyed ? [] : CollaborativeMount.#elementIds(selection.get())),
      onSelection: (callback) =>
        this.#selections.subscribe((selected) =>
          callback(CollaborativeMount.#elementIds(selected)),
        ),
      bounds: (id) => {
        if (this.#destroyed) return undefined;
        const element = elementRegistry.get(id);
        if (!isTtElement(element)) return undefined;
        const { x, y, width, height } = element;
        return { x, y, width, height };
      },
    };
  }

  /** Connectors are not addressable: their ids derive from the annotation and are never stored. */
  static #elementIds(elements: readonly unknown[]): string[] {
    return elements.filter(isTtElement).map((element) => element.id);
  }

  /** A team's, interaction's or flow's label; an annotation's text. */
  static #elementInfo(element: TtElement): ElementInfo {
    const name = element.ttLabel;
    return name ? { id: element.id, name } : { id: element.id };
  }
}
