import Diagram from "diagram-js/lib/Diagram";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type { Root } from "diagram-js/lib/model/Types";
import {
  DEFAULT_MAP_TITLE,
  normalizeEvolutionLabels,
  normalizeMapSize,
  sameEvolutionLabels,
  presetIdForSize,
  validateMap,
  type MapConfig,
  type MapSize,
  type MapSizePresetId,
  type WardleyMap,
} from "@miragon/wardley-schema-model";
import { parseDSLWithDiagnostics, serializeDSL } from "@miragon/wardley-dsl";
import { saveSVG } from "../io/index.js";
import { exportBounds } from "../io/index.js";
import type { WardleyImporter } from "../io/index.js";
import type { WardleyExporter } from "../io/index.js";
import type { EvolutionGrid } from "../draw/index.js";
import { ROOT_ID, type ImportWarning, type RootBusinessObject } from "../io/index.js";
import { MapRoot, MapProjection, type ProjectionSnapshot } from "../modeling/index.js";
import type { WardleyModeling } from "../modeling/index.js";
import type { FreeArea } from "@miragon/modeler-api";
import { CssLength } from "@miragon/modeler-diagram-js";
import type { FreeRectConfig } from "../free-rect/index.js";
import type { WardleyLinksConfig } from "../link-editing/index.js";
import {
  COMMAND_START_EVENTS,
  PUT_BACK_PRIORITY,
  type LivePreview,
} from "../live-preview/index.js";
import type { MapConfigUpdate } from "../modeling/index.js";
import { ACTION_MARK_PRIORITY, ARMED_TOOL_PREFIXES } from "../interaction/index.js";

export interface WardleyViewerOptions {
  /** Host element. If missing, a detached <div> is created (can be attached later via attachTo). */
  container?: HTMLElement;
  width?: number | string;
  height?: number | string;
  /** Concatenated to the end of the module list (extension point, §12). */
  additionalModules?: ModuleDeclaration[];
  /**
   * The part of the canvas no host chrome covers (`@miragon/modeler-api` `freeArea`), read
   * whenever it is needed. `{ insets }` names what the chrome covers along the container's edges,
   * in px (e.g. `() => shell.fitInsets()` of the Miragon modeler shell): the import fits the plot
   * into the rest, panning keeps the map inside it, and keyboard creation places elements in its
   * centre. `{ center }` gives only that centre, in diagram coordinates. Default: the whole
   * container.
   */
  freeArea?: FreeArea | undefined;
  /**
   * Fit the plot into the view after every import. Default `true`; `false` when the host's chrome
   * fits the view itself.
   */
  fitOnImport?: boolean | undefined;
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the canvas history. Default `true`;
   * `false` leaves them to the host (e.g. VS Code, which owns the document's undo stack).
   */
  undoRedoKeys?: boolean | undefined;
  /**
   * Follows a link without a scheme (`details/payment.wmap`) from the context pad. Only the host
   * knows where the map's file lies, so it resolves the address or says why it can't. Without this
   * option the pad offers no "Open link" on such an address; http(s) and `mailto:` addresses open
   * in a new tab either way.
   */
  openRelativeLink?: ((address: string) => void) | undefined;
  /**
   * Opens an http(s) or `mailto:` address from the context pad. Default: a new browser tab. A host
   * whose page can't open windows (a VS Code webview) hands the address to its own opener.
   */
  openExternalLink?: ((address: string) => void) | undefined;
  /**
   * Lets the user choose another map as the link of a component or submap, from the context pad's
   * "Link to map…": resolves with its address relative to the current map, or `undefined` when the
   * user cancels. Only the host knows the files around the map; without this option the pad offers
   * no "Link to map…".
   */
  chooseLinkTarget?: (() => Promise<string | undefined>) | undefined;
}

export type EventCallback<T = unknown> = (event: T) => void;

/** The plot size as drawn, plus whether the map writes it explicitly (`size [w, h]`). */
export interface MapSizeInfo {
  width: number;
  height: number;
  isExplicit: boolean;
  presetId?: MapSizePresetId;
}

/** Payload of `wardley.config.changed`: title, size or axis labels changed. */
export interface WardleyConfigChangedEvent {
  config: MapConfig;
  /** A live preview (typing, dragging the plot corner): not a change to persist. */
  transient?: true;
}

export interface SetEvolutionLabelsOptions {
  /** Live preview: applied directly, without an undo step (commit later without this flag). */
  transient?: boolean;
}

export interface SetMapSizeOptions {
  /** Live preview: drawn at once, without an undo step (commit later without this flag). */
  transient?: boolean;
}

type EvolutionLabels = readonly [string, string, string, string];

/** diagram-js names its implicit roots so; an element of that id would replace the plane. */
const IMPLICIT_ROOT_PREFIX = "__implicitroot";

type DragContext = { prefix: string } | null;

/**
 * Shared lifecycle & DI bootstrap for all Wardley viewers (analogous to bpmn-js BaseViewer, but OUR
 * OWN code — no bpmn-js as a dependency, §3.3). Subclasses only override `_getModules()` (a method
 * rather than a field, to sidestep the constructor/field initialization order). `attachTo`/`detach`
 * are own implementations (not a diagram-js primitive, §6.1).
 */
export abstract class WardleyBaseViewer {
  protected abstract _getModules(): ModuleDeclaration[];

  private _diagram: Diagram | undefined;
  private readonly _container: HTMLElement;
  private readonly _options: WardleyViewerOptions;
  /** Labels before the first transient preview, so the commit becomes one undo step from there. */
  private _labelsBeforePreview: { labels: EvolutionLabels | undefined } | undefined;
  /** The map before the first transient size preview, put back before the size is committed. */
  private _sizePreview: { snapshot: ProjectionSnapshot; model: WardleyMap } | undefined;
  /** The drag whose drop runs now, from its end until its cleanup. */
  private _dropping: DragContext = null;

  constructor(options: WardleyViewerOptions = {}) {
    this._options = options;
    this._container = this._createContainer(options);
  }

  private _createContainer(options: WardleyViewerOptions): HTMLElement {
    const container = options.container ?? document.createElement("div");
    container.classList.add("wardley-container");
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
        ...WardleyBaseViewer.#diagramConfig(this._options),
      });
      // The size preview re-projects the map it started with and puts it back before its commit,
      // which would overwrite a command in between (a title a host sets mid-preview) and leave
      // the history out of step with the document: the preview goes first.
      this._diagram
        .get<EventBus>("eventBus")
        .on([...COMMAND_START_EVENTS], PUT_BACK_PRIORITY, () => this._putBackSizePreview());
      this._markDrops(this._diagram);
    }
    return this._diagram;
  }

  private _markDrops(diagram: Diagram): void {
    const dragging = diagram.get<Dragging | null>("dragging", false);
    if (!dragging) return;
    const eventBus = diagram.get<EventBus>("eventBus");
    eventBus.on("drag.end", ACTION_MARK_PRIORITY, () => {
      this._dropping = dragging.context() as DragContext;
    });
    eventBus.on("drag.cleanup", ACTION_MARK_PRIORITY, () => {
      this._dropping = null;
    });
  }

  get<T>(name: string): T {
    return this._ensureDiagram().get<T>(name);
  }

  on<T = unknown>(event: string, callback: EventCallback<T>, priority = 1000): void {
    this.get<EventBus>("eventBus").on(event, priority, callback as EventCallback);
  }

  off(event: string, callback: EventCallback): void {
    this.get<EventBus>("eventBus").off(event, callback);
  }

  /**
   * Load a model into the canvas (replaces existing content). Rejects a map the canvas cannot
   * hold (invalid, or ids the canvas reserves for itself) before anything changes, so the current
   * map, its rendering and its undo history stay as they were. A gesture that runs ends first, as
   * on Escape, so its release applies nothing; an armed lasso tool stays armed, and an import from
   * the change listener of a drop leaves that drop to finish, with its change applied.
   */
  async importMap(map: WardleyMap): Promise<{ warnings: ImportWarning[] }> {
    const checked = WardleyBaseViewer.#importableMap(map);
    const diagram = this._ensureDiagram();
    const eventBus = diagram.get<EventBus>("eventBus");
    const importer = diagram.get<WardleyImporter>("wardleyImporter");
    const commandStack = diagram.get<CommandStack>("commandStack", false);
    // Kept to put back if rendering fails half-way: a blank canvas is no way to fail an import. The
    // committed document, since the import ends a running live preview without its commit.
    const previous = this._rootBusinessObject()
      ? (this._livePreview()?.committedMap() ?? this.exportMap())
      : undefined;
    this._labelsBeforePreview = undefined;
    this._sizePreview = undefined;
    WardleyBaseViewer.#cancelGesture(diagram, this._dropping);
    importer.clear();
    let warnings: ImportWarning[];
    try {
      warnings = importer.import(checked);
    } catch (error) {
      importer.clear();
      if (previous) importer.import(previous);
      // The history pointed at the shapes the failed render removed.
      commandStack?.clear();
      eventBus.fire("import.done", { warnings: [] });
      throw error;
    }
    // Discard the PREVIOUS map's undo history (concept doc §5.6): undo on orphaned
    // elements would otherwise crash or insert zombie elements into the new map.
    // The read-only Viewer has no command stack.
    commandStack?.clear();
    eventBus.fire("import.done", { warnings });
    return { warnings };
  }

  /** Load OWM DSL text (internally parse -> importMap). Parser findings land in the warnings. */
  async importDSL(text: string): Promise<{ warnings: ImportWarning[] }> {
    const eventBus = this._ensureDiagram().get<EventBus>("eventBus");
    eventBus.fire("import.parse.start", { text });
    const { map, diagnostics } = parseDSLWithDiagnostics(text);
    eventBus.fire("import.parse.done", { map, diagnostics });
    const { warnings } = await this.importMap(map);
    return {
      warnings: [
        ...diagnostics.map((d) => ({
          message: `Line ${d.line}: ${d.message} ("${d.text}")`,
          line: d.line,
          source: d.text,
        })),
        ...warnings,
      ],
    };
  }

  /** Current state as the canonical model (from the DI properties). */
  exportMap(): WardleyMap {
    return this.get<WardleyExporter>("wardleyExporter").export();
  }

  /**
   * Sets the plot size in diagram-px. The size is normalized first (whole pixels, clamped to
   * PLOT_MIN..PLOT_MAX); non-finite input throws a RangeError before anything changes. In the
   * Modeler this is one undoable step that re-projects the shapes in place (selection, viewport and
   * history survive); the read-only viewers re-import. An explicit size line is written even for
   * the default size — only `resetMapSize` removes it. In the Modeler `{ transient: true }` shows
   * a live preview without an undo step, and the next call without it commits ONE step from the
   * size before the preview (none when the size ends where the preview started), like
   * `setEvolutionLabels`. A command before that call (e.g. `setTitle`) puts the preview back first.
   */
  async setMapSize(
    width: number,
    height: number,
    options: SetMapSizeOptions = {},
  ): Promise<{ warnings: ImportWarning[] }> {
    return this._resizeMap(normalizeMapSize(width, height), options);
  }

  /** Removes the `size` line: the map is drawn at the default plot size again. */
  async resetMapSize(options: SetMapSizeOptions = {}): Promise<{ warnings: ImportWarning[] }> {
    return this._resizeMap(undefined, options);
  }

  private async _resizeMap(
    size: MapSize | undefined,
    options: SetMapSizeOptions,
  ): Promise<{ warnings: ImportWarning[] }> {
    const modeling = this._wardleyModeling();
    if (!modeling) return this._reimportWithSize(size);
    const projection = this.get<MapProjection>("wardleyMapProjection");
    if (options.transient) {
      if (!this._sizePreview) {
        const snapshot = projection.snapshot();
        if (!snapshot) return { warnings: [] };
        this._sizePreview = { snapshot, model: projection.captureModel() };
      }
      const businessObject = projection.withSize(size);
      if (!businessObject) return { warnings: [] };
      projection.redraw(
        projection.apply(businessObject, this._sizePreview.model, { transient: true }),
      );
      return { warnings: [] };
    }
    // The command must take the size before the preview as its old state.
    this._putBackSizePreview();
    modeling.resizeMap(size);
    return { warnings: [] };
  }

  /** Shows the map without the size preview again, if one is open. */
  private _putBackSizePreview(): void {
    if (!this._sizePreview) return;
    const projection = this.get<MapProjection>("wardleyMapProjection");
    const { snapshot } = this._sizePreview;
    this._sizePreview = undefined;
    projection.redraw(projection.restore(snapshot, { transient: true }));
  }

  getMapSize(): MapSizeInfo {
    const { width, height } = this.get<EvolutionGrid>("evolutionGrid").getPlotSize();
    const presetId = presetIdForSize({ width, height });
    return {
      width,
      height,
      isExplicit: this._rootBusinessObject()?.config.size !== undefined,
      ...(presetId ? { presetId } : {}),
    };
  }

  private async _reimportWithSize(
    size: { width: number; height: number } | undefined,
  ): Promise<{ warnings: ImportWarning[] }> {
    if (!this._rootBusinessObject()) return { warnings: [] };
    const map = this.exportMap();
    const current = map.config.size;
    const unchanged = size
      ? current?.width === size.width && current.height === size.height
      : current === undefined;
    if (unchanged) return { warnings: [] };
    const rawPassthrough = MapProjection.withoutRawSizeStatements(map.rawPassthrough);
    const { rawPassthrough: _previous, ...rest } = map;
    return this.importMap({
      ...rest,
      config: MapProjection.configWithSize(map.config, size),
      ...(rawPassthrough?.length ? { rawPassthrough } : {}),
    });
  }

  /**
   * Sets the map title (one undoable step in the Modeler). Line breaks become spaces so the DSL
   * `title` line stays one line; an empty title falls back to the default.
   */
  setTitle(title: string): void {
    const cleaned = title.replace(/\s*[\r\n]+\s*/g, " ").trim() || DEFAULT_MAP_TITLE;
    const modeling = this._wardleyModeling();
    if (modeling) modeling.updateConfig({ title: cleaned });
    else this._applyConfigDirectly({ title: cleaned });
  }

  /**
   * Sets the four X-axis stage labels (`undefined` = default Genesis/Custom/Product/Commodity).
   * Empty stages fall back to their default and a `->` becomes `→`, so the labels always write a
   * valid `evolution` line; the default set is stored as `undefined`.
   * Changes only the labeling, not the geometry (no re-import -> no view jump, no selection loss).
   * In the Modeler this is one undoable step; `{ transient: true }` applies a live preview without
   * an undo step, and the next non-transient call commits it as ONE step from the state before the
   * preview (no step at all when the labels end where the preview started). Fires
   * `wardley.config.changed` (`{ config, transient? }`): transient events are live previews and
   * must not be persisted; in the Modeler every committed change is followed by
   * `commandStack.changed`.
   */
  setEvolutionLabels(
    requested: readonly string[] | undefined,
    options: SetEvolutionLabelsOptions = {},
  ): void {
    // Labels that would break the `evolution` line (empty stage, `->`) never reach the map.
    const labels = normalizeEvolutionLabels(requested);
    const modeling = this._wardleyModeling();
    if (options.transient && modeling) {
      if (!this._labelsBeforePreview) {
        const businessObject = this._rootBusinessObject();
        if (!businessObject) return;
        this._labelsBeforePreview = { labels: businessObject.config.evolutionLabels };
      }
      this._livePreview()?.begin("evolutionLabels");
      this._applyConfigDirectly({ evolutionLabels: labels }, { transient: true });
      return;
    }
    if (modeling) {
      if (this._labelsBeforePreview) {
        const before = this._labelsBeforePreview.labels;
        this._applyConfigDirectly({ evolutionLabels: before });
        this._livePreview()?.end("evolutionLabels");
        this._labelsBeforePreview = undefined;
        // A preview that ends where it started (typed, then reverted) is no edit: no undo step.
        if (sameEvolutionLabels(before, labels)) return;
      }
      modeling.updateConfig({ evolutionLabels: labels });
      return;
    }
    this._applyConfigDirectly({ evolutionLabels: labels });
  }

  /**
   * Config change without the command stack (read-only viewers, live previews): updates the root
   * config in place and re-renders only the axis background.
   */
  private _applyConfigDirectly(
    update: MapConfigUpdate,
    options: { transient?: boolean } = {},
  ): void {
    new MapRoot(this.get<Canvas>("canvas")).updateConfig(
      update,
      this.get<EvolutionGrid>("evolutionGrid"),
      this.get<EventBus>("eventBus"),
      options,
    );
  }

  /** The Modeler's command API, or null in the read-only viewers. */
  private _wardleyModeling(): WardleyModeling | null {
    return this._ensureDiagram().get<WardleyModeling>("wardleyModeling", false) ?? null;
  }

  private _livePreview(): LivePreview | null {
    return this._ensureDiagram().get<LivePreview>("wardleyLivePreview", false) ?? null;
  }

  private _root(): (Root & { businessObject?: RootBusinessObject }) | undefined {
    return new MapRoot(this.get<Canvas>("canvas")).element();
  }

  private _rootBusinessObject(): RootBusinessObject | undefined {
    return this._root()?.businessObject;
  }

  exportDSL(): string {
    return serializeDSL(this.exportMap());
  }

  /**
   * Static, standalone SVG covering the whole plot (at its actual `config.size`) plus any content
   * drawn beyond it, such as long labels of commodity components.
   */
  async saveSVG(): Promise<{ svg: string }> {
    const canvas = this.get<Canvas>("canvas");
    return saveSVG(canvas, exportBounds(canvas, this.get<EvolutionGrid>("evolutionGrid")));
  }

  /** Own implementation (not a diagram-js primitive): attach the container to `target`. */
  attachTo(target: HTMLElement): void {
    target.appendChild(this._container);
    this.get<Canvas>("canvas").resized();
  }

  /** Own implementation: detach the container from the DOM, keeping state. */
  detach(): void {
    this._container.remove();
  }

  clear(): void {
    this._ensureDiagram().clear();
  }

  destroy(): void {
    if (this._diagram) {
      this._diagram.destroy();
      this._diagram = undefined;
    }
    this._container.remove();
  }

  get container(): HTMLElement {
    return this._container;
  }

  /** The link handlers the host passed, as the diagram config `wardleyLinks`; none without one. */
  static #linksConfig(options: WardleyViewerOptions): WardleyLinksConfig | undefined {
    const { openRelativeLink, openExternalLink, chooseLinkTarget } = options;
    if (!openRelativeLink && !openExternalLink && !chooseLinkTarget) return undefined;
    return {
      ...(openRelativeLink ? { openRelative: openRelativeLink } : {}),
      ...(openExternalLink ? { openExternal: openExternalLink } : {}),
      ...(chooseLinkTarget ? { chooseTarget: chooseLinkTarget } : {}),
    };
  }

  /** The diagram config the viewer options stand for. */
  static #diagramConfig(options: WardleyViewerOptions): Record<string, unknown> {
    const undoRedo = options.undoRedoKeys;
    const freeArea: FreeRectConfig | undefined = options.freeArea
      ? options.freeArea.insets
        ? { insets: options.freeArea.insets }
        : { center: options.freeArea.center }
      : undefined;
    const links = WardleyBaseViewer.#linksConfig(options);
    return {
      ...(undoRedo === undefined ? {} : { wardleyKeyboard: { undoRedo } }),
      ...(freeArea ? { wardleyFreeRect: freeArea } : {}),
      ...(options.fitOnImport === false ? { wardleyImport: { fit: false } } : {}),
      ...(links ? { wardleyLinks: links } : {}),
    };
  }

  /** `map`, validated, or a throw when the canvas cannot hold it. */
  static #importableMap(map: WardleyMap): WardleyMap {
    const checked = validateMap(map);
    const reserved = [...checked.elements, ...checked.edges].find(
      ({ id }) => id === ROOT_ID || id.startsWith(IMPLICIT_ROOT_PREFIX),
    );
    if (reserved) throw new Error(`The id "${reserved.id}" is reserved for the canvas itself.`);
    return checked;
  }

  /**
   * Ends a running diagram-js drag (a move, resize, connect, lasso, evolve or plot-resize drag, a
   * create from the palette, the context pad or a quick-create key) the way Escape does. The gesture
   * holds the elements an import is about to replace, and diagram-js keeps it running across the
   * import: released after it, its command would fail half-way and leave the command stack stuck, so
   * no later edit would fire `commandStack.changed` again. The selection is not restored, since it
   * holds those elements too. The renderer's own drags (a label, a point of a drawing, the evolve
   * target) are no diagram-js drags: each ends by itself when the import removes its element.
   *
   * A drop that runs (`dropping`) is left to finish: its command has applied, and a caller of
   * `importDSL` or `importMap` that imports from that command's change listener would otherwise
   * cancel the drag inside diagram-js's own end of it, which then cleans up a drag that is gone and
   * throws. The collaborative `importText` waits until the drop has ended instead.
   */
  static #cancelGesture(diagram: Diagram, dropping: DragContext): void {
    const dragging = diagram.get<Dragging | null>("dragging", false);
    const gesture = dragging?.context() as DragContext | undefined;
    if (!dragging || !gesture || gesture === dropping) return;
    if (!ARMED_TOOL_PREFIXES.has(gesture.prefix)) dragging.cancel(false);
  }
}
