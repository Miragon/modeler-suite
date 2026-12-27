import Diagram from "diagram-js/lib/Diagram";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import { Board, type EventStormingBoard } from "@miragon/event-storming-schema-model";
import { IdAllocator, parseDSLWithDiagnostics, serializeDSL } from "@miragon/event-storming-dsl";
import { CssLength } from "@miragon/modeler-diagram-js";
import { saveSVG } from "../io/index.js";
import type { EventStormingImporter } from "../io/index.js";
import type { EventStormingExporter } from "../io/index.js";
import type { BoardBounds } from "../board-bounds/index.js";
import type { Bounds } from "../board-bounds/index.js";
import type { EventStormingLabelEditing } from "../label-editing/index.js";
import type { EventStormingDrawingHandles } from "../draw-tool/index.js";
import type { EventStormingDrawTool } from "../draw-tool/index.js";
import type { ImportWarning } from "../io/index.js";
import { ArrowGeometry } from "../draw/index.js";
import type { FreeArea } from "../palette/index.js";
import {
  ARMED_TOOL_PREFIXES,
  type DragContext,
  type EventStormingGestures,
} from "../gesture/index.js";

export interface EventStormingViewerOptions {
  /** Host element. If missing, a detached <div> is created (can be attached later via attachTo). */
  container?: HTMLElement;
  width?: number | string;
  height?: number | string;
  /** Concatenated to the end of the module list (extension point). */
  additionalModules?: ModuleDeclaration[];
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the board's undo/redo (default true).
   * Pass false when the host owns the history (the VS Code document), so the keys reach it.
   */
  undoRedoKeys?: boolean | undefined;
  /**
   * Where the host's chrome leaves the canvas free (palette row, zoom panel), as the margins it
   * covers (`{ insets }`) or the free centre in diagram coordinates (`{ center }`). An element
   * created from the palette with Enter or Space lands in that centre (guide §5.5); without it, in
   * the centre of the container. The modeler-api name.
   */
  freeArea?: FreeArea | undefined;
  /**
   * Fit the board into the view after every import (default true). A host whose chrome fits the
   * content itself (the modeler shell's viewport, into the free area) passes false and sets the
   * view after the import.
   */
  fitOnImport?: boolean | undefined;
}

export type EventCallback<T = unknown> = (event: T) => void;

/**
 * The lifecycle and DI bootstrap every Event Storming viewer shares, as bpmn-js's BaseViewer does
 * without bpmn-js. Subclasses override `_getModules()`, a method so that no field initialiser runs
 * after the constructor that needs it.
 */
export abstract class EventStormingBaseViewer {
  protected abstract _getModules(): ModuleDeclaration[];

  private _diagram: Diagram | undefined;
  private readonly _container: HTMLElement;
  private readonly _options: EventStormingViewerOptions;
  /** The last import still waiting for its turn; a later one queues behind it. */
  private _waitingImport: Promise<unknown> | undefined;
  private _replacementsRunning = 0;

  constructor(options: EventStormingViewerOptions = {}) {
    this._options = options;
    this._container = this._createContainer(options);
  }

  private _createContainer(options: EventStormingViewerOptions): HTMLElement {
    const container = options.container ?? document.createElement("div");
    container.classList.add("event-storming-container");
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
        eventStormingKeyboard: { undoRedoKeys: this._options.undoRedoKeys ?? true },
        eventStormingPalette: { freeArea: this._options.freeArea },
        eventStormingImporter: { fitOnImport: this._options.fitOnImport ?? true },
      });
    }
    return this._diagram;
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
   * Loads a board into the canvas, replacing what it holds. Resolves once the board stands fitted
   * on its final content box, an annotated board after its annotations' font loaded. Called while a
   * user action runs (a drop, a keyboard create, a label commit, a delete, an undo), it waits for
   * the action and the step it scheduled, so none of them finds its shapes replaced.
   */
  async importMap(board: EventStormingBoard): Promise<{ warnings: ImportWarning[] }> {
    const diagram = this._ensureDiagram();
    const eventBus = diagram.get<EventBus>("eventBus");
    const importer = diagram.get<EventStormingImporter>("eventStormingImporter");
    EventStormingBaseViewer.assertNoEngineIds(board);
    // A board straight from code skips loadBoard; its import would stop at the first shape the SVG
    // transforms cannot hold, after the previous board was cleared.
    Board.of(board).assertDrawable();
    EventStormingBaseViewer.cancelGesture(diagram);
    const turn = this._importTurn(
      board,
      EventStormingBaseViewer.gesturesOf(diagram)?.actionEnded(),
    );
    let waited = false;
    if (turn) {
      await turn;
      waited = true;
      if (this._waitingImport === turn) this._waitingImport = undefined;
      this._assertNotDestroyed(diagram);
    }
    let action = EventStormingBaseViewer.gesturesOf(diagram)?.actionEnded();
    while (action) {
      await action;
      waited = true;
      this._assertNotDestroyed(diagram);
      action = EventStormingBaseViewer.gesturesOf(diagram)?.actionEnded();
    }
    if (waited) EventStormingBaseViewer.cancelGesture(diagram);
    const labelEditing = diagram.get<EventStormingLabelEditing>("eventStormingLabelEditing", false);
    this._replacementsRunning++;
    let warnings: ImportWarning[];
    try {
      labelEditing?.suspend();
      diagram.get<PopupMenu>("popupMenu", false)?.close();
      importer.clear();
      warnings = importer.import(board);
      // The previous board's undo history would act on orphaned elements. Cleared silently, since
      // an import is no content change a host should echo back.
      diagram.get<CommandStack>("commandStack", false)?.clear(false);
      eventBus.fire("import.done", { warnings });
    } finally {
      this._replacementsRunning--;
    }
    labelEditing?.resumeAfterImport();
    return { warnings };
  }

  /**
   * Whether an import replaces the board right now, past everything it waited for: what the command
   * stack reports meanwhile is the import's own, not the user's.
   */
  isReplacingBoard(): boolean {
    return this._replacementsRunning > 0;
  }

  private _assertNotDestroyed(diagram: Diagram): void {
    if (this._diagram !== diagram) throw new Error("The viewer was destroyed during the import.");
  }

  /**
   * What an import waits for, `undefined` when it can run at once: the annotations' font, since the
   * fit on import measures them, and the import ahead of it, as imports run in call order.
   */
  private _importTurn(
    board: EventStormingBoard,
    actionEnded: Promise<void> | undefined,
  ): Promise<unknown> | undefined {
    const waits = [
      this._waitingImport,
      actionEnded,
      ArrowGeometry.labelFontLoading(EventStormingBaseViewer.annotationTexts(board)),
    ].filter((wait) => wait !== undefined);
    if (waits.length === 0) return undefined;
    const turn = Promise.all(waits);
    this._waitingImport = turn;
    return turn;
  }

  /** Load `.storm` DSL text (internally parse -> importMap). Parser findings land in the warnings. */
  async importDSL(text: string): Promise<{ warnings: ImportWarning[] }> {
    const eventBus = this._ensureDiagram().get<EventBus>("eventBus");
    eventBus.fire("import.parse.start", { text });
    const { board, diagnostics } = parseDSLWithDiagnostics(text);
    eventBus.fire("import.parse.done", { board, diagnostics });
    const { warnings } = await this.importMap(board);
    return {
      warnings: [
        ...diagnostics.map((d) => ({
          message: `Line ${d.line}: ${d.message}`,
          line: d.line,
          source: d.text,
        })),
        ...warnings,
      ],
    };
  }

  /** Current state as the canonical model (from the DI properties). */
  exportMap(): EventStormingBoard {
    return this.get<EventStormingExporter>("eventStormingExporter").export();
  }

  exportDSL(): string {
    return serializeDSL(this.exportMap());
  }

  /**
   * The tight box around what the board draws in diagram coordinates, a hotspot's tilt and every
   * arrow annotation included, read from the live canvas; `undefined` while the board has no
   * element. What a host fits its view to (modeler-api 1.3 `contentBounds`).
   */
  contentBounds(): Bounds | undefined {
    // A diagram not built yet, or destroyed, holds no board: asking must not build one.
    if (!this._diagram) return undefined;
    const boardBounds = this._diagram.get<BoardBounds>("boardBounds");
    return boardBounds.isEmpty() ? undefined : boardBounds.contentBounds(0);
  }

  /** Static, standalone SVG — framed by the content bounds of the free canvas. */
  async saveSVG(): Promise<{ svg: string }> {
    return saveSVG(
      this.get<Canvas>("canvas"),
      this.get<BoardBounds>("boardBounds").contentBounds(),
    );
  }

  /** Attaches the container to `target`. */
  attachTo(target: Element): void {
    target.appendChild(this._container);
    this.get<Canvas>("canvas").resized();
  }

  /** Detaches the container from the DOM, keeping the board. */
  detach(): void {
    this._container.remove();
  }

  clear(): void {
    const diagram = this._ensureDiagram();
    EventStormingBaseViewer.cancelGesture(diagram);
    diagram.clear();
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

  /**
   * Board ids become diagram-js ids next to the root elements; a collision would throw only after
   * the previous board was cleared. Checked first, so such a board is rejected without a trace.
   */
  private static assertNoEngineIds(board: EventStormingBoard): void {
    for (const { id } of [...board.elements, ...board.edges]) {
      if (IdAllocator.isReserved(id)) {
        throw new Error(`Element id "${id}" is reserved for the board itself.`);
      }
    }
  }

  /**
   * Ends a running gesture (a move, resize, connect, lasso, create, paste or a drawing's point
   * drag) without applying it, before an import or a clear replaces its shapes: diagram-js keeps a
   * drag across `diagram.clear`, and its release would command a removed shape. Ended here rather
   * than on the removal, since an annotated import waits for its font first. An armed palette tool
   * stays; a line the draw tool holds ends without a drawing (#243).
   *
   * A running drop is left to finish, as an import waits for its end. A drag diagram-js still
   * initializes is refused at the end of `drag.init`, and one it activates right now ends at the
   * last step of the activation: a host may import from a listener inside either, and diagram-js
   * reads the drag again after it.
   */
  private static cancelGesture(diagram: Diagram): void {
    diagram
      .get<EventStormingDrawingHandles | null>("eventStormingDrawingHandles", false)
      ?.endPointDrag();
    diagram.get<EventStormingDrawTool | null>("eventStormingDrawTool", false)?.endLine();
    const dragging = diagram.get<Dragging | null>("dragging", false);
    const gesture = dragging?.context() as DragContext | null | undefined;
    if (!dragging || !gesture || ARMED_TOOL_PREFIXES.has(gesture.prefix)) return;
    const gestures = EventStormingBaseViewer.gesturesOf(diagram);
    if (gestures?.isDropping(gesture)) return;
    if (gestures?.isStarting(gesture)) gestures.refuseStart();
    else if (gestures?.isActivating(gesture)) gestures.endOnceActivated();
    else dragging.cancel(false);
  }

  private static gesturesOf(diagram: Diagram): EventStormingGestures | null {
    return diagram.get<EventStormingGestures>("eventStormingGestures", false) ?? null;
  }

  private static annotationTexts(board: EventStormingBoard): string[] {
    return board.edges.flatMap((edge) => (edge.label ? [edge.label] : []));
  }
}
