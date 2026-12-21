import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Root } from "diagram-js/lib/model/Types";
import type { BoardElement, EventStormingBoard } from "@miragon/event-storming-schema-model";
import type { BoardBounds } from "../board-bounds/index.js";
import type { EventStormingElementFactory } from "../elements/index.js";
import { isHostSticky, type EventStormingShape } from "../model/index.js";
import { ROOT_ID, type ImportWarning, type RootBusinessObject } from "./types.js";

/**
 * Z-order, smaller is further back: drawings at the back, so they never take the clicks of the
 * stickies they encircle; arrows between them and the stickies. Stickies and notes share the top
 * band in document order, as the ordering provider appends both.
 */
const TYPE_ORDER: Record<string, number> = {
  drawing: 0,
};

// diagram-js reads its zoom back rounded to three decimals: below 0.0005 it would read 0.
const SMALLEST_FIT_ZOOM = 0.001;

type BoardRoot = Root & { businessObject?: RootBusinessObject };

export interface EventStormingImporterConfig {
  /** Fit the board into the view after every import (default true). */
  fitOnImport?: boolean | undefined;
}

/** Puts a board on the diagram-js canvas, past the command stack: no undo, no change. */
export default class EventStormingImporter {
  static $inject = [
    "canvas",
    "elementFactory",
    "eventStormingElementFactory",
    "boardBounds",
    "eventBus",
    "elementRegistry",
    "config.eventStormingImporter",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly canvas: Canvas,
    private readonly elementFactory: ElementFactory,
    private readonly factory: EventStormingElementFactory,
    private readonly boardBounds: BoardBounds,
    private readonly eventBus: EventBus,
    private readonly elementRegistry: ElementRegistry,
    private readonly config?: EventStormingImporterConfig,
  ) {}

  import(board: EventStormingBoard): ImportWarning[] {
    const warnings: ImportWarning[] = [];
    this.eventBus.fire("import.render.start", { board });

    const meta: RootBusinessObject = {
      config: board.config,
      ...(board.rawPassthrough ? { rawPassthrough: board.rawPassthrough } : {}),
    };

    const root = this.boardRoot();
    root.businessObject = meta;

    const shapeById = new Map<string, EventStormingShape>();
    const ordered = [...board.elements].sort(
      (a, b) => (TYPE_ORDER[a.elementType] ?? 9) - (TYPE_ORDER[b.elementType] ?? 9),
    );

    // Drawings and stickies are added first; the arrows then go behind the stickies by parentIndex.
    const drawings = ordered.filter((el) => el.elementType === "drawing");
    const nodes = ordered.filter((el) => el.elementType !== "drawing");

    for (const el of drawings) {
      const shape = this.createShape(el);
      this.canvas.addShape(shape, root);
      shapeById.set(el.id, shape);
    }
    for (const el of nodes) {
      const shape = this.createShape(el);
      this.canvas.addShape(shape, root);
      shapeById.set(el.id, shape);
    }

    // Pins are wired once every shape exists, as a host may come after its attacher.
    for (const el of nodes) {
      const attachedTo = "attachedTo" in el ? el.attachedTo : undefined;
      if (!attachedTo) continue;
      const host = shapeById.get(attachedTo);
      if (!host || !isHostSticky(host)) {
        warnings.push({
          message: `“${el.id}” is pinned to “${attachedTo}”, which isn't on the board or can't hold a pin. It stays unpinned.`,
          elementId: el.id,
        });
        continue;
      }
      shapeById.get(el.id)!.host = host;
    }

    for (const edge of board.edges) {
      const source = shapeById.get(edge.from);
      const target = shapeById.get(edge.to);
      if (!source || !target) {
        warnings.push({
          message: `The arrow “${edge.id}” has an end that isn't on the board, so it was left out.`,
          elementId: edge.id,
        });
        continue;
      }
      const conn = this.factory.createArrow(edge, source, target);
      // Insert directly behind the drawings, before all nodes.
      this.canvas.addConnection(conn, root, drawings.length);
    }

    if (this.config?.fitOnImport !== false) this.fitToContent();
    this.eventBus.fire("import.render.done", { warnings });
    return warnings;
  }

  /**
   * The board root, created on the first import. Any other root goes: diagram-js makes an implicit
   * one when asked for the root before, under an id the next board could reuse.
   */
  private boardRoot(): BoardRoot {
    let root = this.elementRegistry.get(ROOT_ID) as BoardRoot | undefined;
    if (!root) {
      root = this.elementFactory.createRoot({ id: ROOT_ID }) as BoardRoot;
      this.canvas.setRootElement(root);
    }
    for (const other of this.canvas.getRootElements()) {
      if (other !== root) this.canvas.removeRootElement(other);
    }
    return root;
  }

  /**
   * Centres the content at the largest zoom that shows it, never above 100% (guide §5.9); an empty
   * board shows its default frame at 100%.
   */
  private fitToContent(): void {
    const bounds = this.boardBounds.contentBounds();
    const { width, height } = this.canvas.getSize();
    if (!(width > 0 && height > 0)) {
      this.canvas.viewbox(bounds);
      return;
    }
    const scale = this.boardBounds.isEmpty()
      ? 1
      : Math.max(Math.min(width / bounds.width, height / bounds.height, 1), SMALLEST_FIT_ZOOM);
    this.canvas.viewbox({
      x: bounds.x + bounds.width / 2 - width / 2 / scale,
      y: bounds.y + bounds.height / 2 - height / 2 / scale,
      width: width / scale,
      height: height / scale,
    });
  }

  private createShape(el: BoardElement): EventStormingShape {
    switch (el.elementType) {
      case "note":
        return this.factory.createNote(el);
      case "drawing":
        return this.factory.createDrawing(el);
      default:
        return this.factory.createSticky(el);
    }
  }

  /** Removes every element but the roots (removing a root as a shape corrupts the canvas). */
  clear(): void {
    const roots = new Set<unknown>(this.canvas.getRootElements());
    for (const el of [...this.elementRegistry.getAll()]) {
      if (roots.has(el)) continue;
      const e = el as { waypoints?: unknown; id: string };
      try {
        if (e.waypoints) this.canvas.removeConnection(e.id);
        else this.canvas.removeShape(e.id);
      } catch {
        // already removed (e.g. edge on a removed shape) — ignore
      }
    }
  }
}
