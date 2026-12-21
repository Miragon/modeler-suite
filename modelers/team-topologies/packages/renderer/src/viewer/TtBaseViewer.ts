/** The lifecycle and DI bootstrap of every Team Topologies viewer; subclasses give `_getModules()`. */

import Diagram from "diagram-js/lib/Diagram";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type { Root } from "diagram-js/lib/model/Types";
import type { ElementBounds, FreeArea } from "@miragon/modeler-api";
import { CssLength } from "@miragon/modeler-diagram-js";
import { canonicalize, Topology, type TtDocument } from "@miragon/team-topologies-schema-model";
import { type DragContext, Gesture } from "./gestures.js";
import { saveSVG } from "../io/index.js";
import type { TtImporter } from "../io/index.js";
import type { TtExporter } from "../io/index.js";
import type { TtViewport } from "../io/index.js";
import type { ImportWarning, RootBusinessObject } from "../model/index.js";
import type { TtLabelEditing } from "../label-editing/index.js";

/** On the canvas SVG while a Tab gave it the focus: `:focus-visible` would also ring a click. */
const CANVAS_KEYBOARD_FOCUS_CLASS = "tt-canvas-keyboard-focus";

/** Ahead of every other listener of a drop, so that the command it runs finds the drop marked. */
const DROP_MARK_PRIORITY = 100_000;

export interface TtViewerOptions {
  /** Host element. When absent, a detached <div> is created (attach later). */
  container?: HTMLElement;
  width?: number | string;
  height?: number | string;
  /** Appended to the module list (extension point). */
  additionalModules?: ModuleDeclaration[];
  /**
   * Bind Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and Cmd/Ctrl+Y to the canvas history (default true). Pass
   * false when the host owns the history (the VS Code document), so the keys reach it.
   */
  undoRedoKeys?: boolean | undefined;
  /**
   * The part of the canvas no chrome covers, where a keyboard create places its element (guide
   * §5.5); given as `{ insets }`, the context pad keeps inside it too.
   */
  freeArea?: FreeArea | undefined;
}

export interface ImportOptions {
  /** Fit the diagram into view after the import (default true); hosts with own chrome fit it. */
  fit?: boolean | undefined;
}

export type EventCallback<T = unknown> = (event: T) => void;

type RootWithMeta = Root & { businessObject?: RootBusinessObject };

export abstract class TtBaseViewer {
  protected abstract _getModules(): ModuleDeclaration[];

  private _diagram: Diagram | undefined;
  private readonly _container: HTMLElement;
  private readonly _options: TtViewerOptions;
  /** The drag whose drop runs now, from its end until its cleanup. */
  private _dropping: DragContext = null;

  constructor(options: TtViewerOptions = {}) {
    this._options = options;
    this._container = this._createContainer(options);
  }

  private _createContainer(options: TtViewerOptions): HTMLElement {
    const container = options.container ?? document.createElement("div");
    container.classList.add("tt-djs-container");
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
        ttKeyboard: { undoRedoKeys: this._options.undoRedoKeys ?? true },
        ttPalette: { freeArea: this._options.freeArea },
        ttContextPad: { freeArea: this._options.freeArea },
      });
      this._describeCanvas(this._diagram);
      this._markDrops(this._diagram);
    }
    return this._diagram;
  }

  private _markDrops(diagram: Diagram): void {
    const dragging = diagram.get<Dragging | null>("dragging", false);
    if (!dragging) return;
    const eventBus = diagram.get<EventBus>("eventBus");
    eventBus.on("drag.end", DROP_MARK_PRIORITY, () => {
      this._dropping = dragging.context() as DragContext;
    });
    eventBus.on("drag.cleanup", DROP_MARK_PRIORITY, () => {
      this._dropping = null;
    });
  }

  /** Its role stays the host's: the shell makes it an `application` for the single-key commands. */
  private _describeCanvas(diagram: Diagram): void {
    const canvasContainer = diagram.get<Canvas>("canvas").getContainer();
    const svg = canvasContainer.querySelector<SVGSVGElement>(":scope > svg");
    if (!svg) return;
    svg.setAttribute("aria-label", "Team Topologies diagram");

    const ownerDocument = canvasContainer.ownerDocument;
    let lastKeyWasTab = false;
    const onKeyDown = (event: KeyboardEvent) => {
      lastKeyWasTab = event.key === "Tab";
    };
    const onPointerDown = () => {
      lastKeyWasTab = false;
      svg.classList.remove(CANVAS_KEYBOARD_FOCUS_CLASS);
    };
    const onFocusIn = () => svg.classList.toggle(CANVAS_KEYBOARD_FOCUS_CLASS, lastKeyWasTab);
    const onFocusOut = () => svg.classList.remove(CANVAS_KEYBOARD_FOCUS_CLASS);
    ownerDocument.addEventListener("keydown", onKeyDown, true);
    ownerDocument.addEventListener("pointerdown", onPointerDown, true);
    svg.addEventListener("focusin", onFocusIn);
    svg.addEventListener("focusout", onFocusOut);
    diagram.get<EventBus>("eventBus").on("diagram.destroy", () => {
      ownerDocument.removeEventListener("keydown", onKeyDown, true);
      ownerDocument.removeEventListener("pointerdown", onPointerDown, true);
    });
  }

  /** Resolve a diagram-js service from the didi injector. */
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
   * Replaces the canvas's content and, unless `fit: false`, fits it. Clears the undo history without
   * a change event, as an import is no edit; a running gesture ends first, as on Escape, but a running
   * drop finishes and an armed lasso stays armed. Throws, before anything changes, for colliding ids
   * (`Topology.idProblems`) and for a document `canonicalize` refuses (one that contains itself, or
   * holds more than 1,000,000 repeated entries); the previous document then stays in place.
   */
  importDocument(doc: TtDocument, options: ImportOptions = {}): { warnings: ImportWarning[] } {
    const problems = Topology.of(doc).idProblems();
    if (problems.length > 0) {
      throw new Error(
        problems.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; "),
      );
    }
    // The canvas copies a shared value per element, so only a copy of the whole document counts it.
    canonicalize(doc);
    const diagram = this._ensureDiagram();
    const eventBus = diagram.get<EventBus>("eventBus");
    const importer = diagram.get<TtImporter>("ttImporter");
    const labelEditing = diagram.get<TtLabelEditing>("ttLabelEditing", false);
    eventBus.fire("import.parse.start", { document: doc });
    labelEditing?.suspend();
    TtBaseViewer.cancelGesture(diagram, this._dropping);
    diagram.get<CommandStack>("commandStack", false)?.clear(false);
    importer.clear();
    const warnings = importer.import(doc);
    if (options.fit !== false) this._fit();
    eventBus.fire("import.done", { warnings });
    labelEditing?.resumeAfterImport();
    return { warnings };
  }

  private _fit(): void {
    const viewport = this._ensureDiagram().get<TtViewport>("ttViewport", false);
    if (viewport) viewport.fit();
    else this.get<Canvas>("canvas").zoom("fit-viewport");
  }

  /** The box around the content (`contentBounds()` of contract 1.3), undefined while it is empty. */
  contentBounds(): ElementBounds | undefined {
    // Asking for a diagram before the first use or after destroy() would build one.
    const bounds = this._diagram?.get<TtViewport | null>("ttViewport", false)?.contentBounds();
    return (
      bounds && {
        x: bounds.minX,
        y: bounds.minY,
        width: bounds.maxX - bounds.minX,
        height: bounds.maxY - bounds.minY,
      }
    );
  }

  /** Current canvas state as a canonical document. */
  exportDocument(): TtDocument {
    return this.get<TtExporter>("ttExporter").export();
  }

  /** Read diagram-level metadata (the title) from the root. */
  getMeta(): RootBusinessObject | undefined {
    try {
      const root = this.get<Canvas>("canvas").getRootElement() as RootWithMeta;
      return root.businessObject;
    } catch {
      return undefined;
    }
  }

  /** Standalone, self-contained SVG snapshot. */
  saveSVG(): { svg: string } {
    return saveSVG(this.get<Canvas>("canvas"), this.get<ElementRegistry>("elementRegistry"));
  }

  /** Attach the container into `target`. */
  attachTo(target: Element): void {
    target.appendChild(this._container);
    this.get<Canvas>("canvas").resized();
  }

  /** Detach the container from the DOM, preserving state. */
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

  /**
   * Ends a running gesture as Escape does: diagram-js keeps it across the import, and its release
   * would apply to removed elements. A running drop finishes: its command has applied, and cancelling
   * it inside diagram-js's own end would throw.
   */
  private static cancelGesture(diagram: Diagram, dropping: DragContext): void {
    const dragging = diagram.get<Dragging | null>("dragging", false);
    const gesture = dragging?.context() as DragContext;
    if (!dragging || !gesture || gesture === dropping) return;
    if (!new Gesture(gesture).isArmedTool()) dragging.cancel(false);
  }
}
