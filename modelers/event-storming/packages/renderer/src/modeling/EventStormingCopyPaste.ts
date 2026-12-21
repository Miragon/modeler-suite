import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type Canvas from "diagram-js/lib/core/Canvas";
import type Create from "diagram-js/lib/features/create/Create";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Mouse from "diagram-js/lib/features/mouse/Mouse";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import {
  isEventStormingConnection,
  isEventStormingShape,
  type EventStormingConnection,
  type EventStormingShape,
  type EventStormingShapeType,
} from "../model/index.js";
import type { EventStormingElementFactory } from "../elements/index.js";

/** Offset (px) accumulated per paste operation. */
const PASTE_OFFSET = 24;

interface ShapeSnapshot {
  readonly props: Record<string, unknown>;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  /** Pinning: index of the copied HOST within the batch — absent if the host was not copied. */
  readonly hostIdx?: number;
}
interface ConnectionSnapshot {
  readonly sourceIdx: number;
  readonly targetIdx: number;
  readonly props: Record<string, unknown>;
}

/** Event Storming properties carried along when copying (geometry handled separately). */
const SHAPE_PROPS = [
  "eventStormingType",
  "color",
  "drawingPoints",
  "closed",
  "strokeStyle",
  "alignHorizontal",
  "alignVertical",
] as const;
const CONNECTION_PROPS = ["eventStormingType", "linkLabel"] as const;

/**
 * Copy and paste of the selection with the arrows between its shapes. Clones keep their labels and
 * get fresh ids. A paste follows the cursor like a palette create; a duplicate inserts at an
 * offset. Either is one undoable `elements.create`.
 */
export default class EventStormingCopyPaste {
  static $inject = [
    "selection",
    "modeling",
    "elementFactory",
    "eventStormingElementFactory",
    "canvas",
    "create",
    "mouse",
  ];

  private clipboard: { shapes: ShapeSnapshot[]; connections: ConnectionSnapshot[] } | null = null;
  private pasteCount = 0;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly selection: Selection,
    private readonly modeling: Modeling,
    private readonly elementFactory: ElementFactory,
    private readonly esFactory: EventStormingElementFactory,
    private readonly canvas: Canvas,
    private readonly create: Create,
    private readonly mouse: Mouse,
  ) {}

  /** Copies the current selection. Returns false if nothing copyable is selected. */
  copy(): boolean {
    const selected = this.selection.get() as Element[];
    const shapes = selected.filter((el) => isEventStormingShape(el)) as EventStormingShape[];
    if (!shapes.length) return false;

    const indexOf = new Map<EventStormingShape, number>(shapes.map((s, i) => [s, i]));
    const connections: ConnectionSnapshot[] = [];
    const seen = new Set<EventStormingConnection>();
    for (const shape of shapes) {
      for (const conn of [...(shape.incoming ?? []), ...(shape.outgoing ?? [])]) {
        if (!isEventStormingConnection(conn) || seen.has(conn)) continue;
        const sourceIdx = indexOf.get(conn.source as unknown as EventStormingShape);
        const targetIdx = indexOf.get(conn.target as unknown as EventStormingShape);
        if (sourceIdx === undefined || targetIdx === undefined) continue;
        seen.add(conn);
        connections.push({
          sourceIdx,
          targetIdx,
          props: EventStormingCopyPaste.snapshotProps(
            conn as unknown as Record<string, unknown>,
            CONNECTION_PROPS,
          ),
        });
      }
    }

    this.clipboard = {
      shapes: shapes.map((s) => {
        // A pin survives only when its host is copied along.
        const hostIdx = s.host ? indexOf.get(s.host as unknown as EventStormingShape) : undefined;
        return {
          props: EventStormingCopyPaste.snapshotProps(
            s as unknown as Record<string, unknown>,
            SHAPE_PROPS,
          ),
          x: s.x,
          y: s.y,
          width: s.width,
          height: s.height,
          label: s.eventStormingLabel ?? "",
          ...(hostIdx !== undefined ? { hostIdx } : {}),
        };
      }),
      connections,
    };
    this.pasteCount = 0;
    return true;
  }

  /**
   * Paste at the cursor, as a palette create; an offset insert while the pointer position is
   * unknown.
   */
  paste(): boolean {
    if (!this.clipboard?.shapes.length) return false;
    const clones = this.buildClones();
    const lastMove = this.mouse.getLastMoveEvent();
    if (lastMove) {
      this.create.start(lastMove, [...clones.shapes, ...clones.connections] as Element[]);
      return true;
    }
    return this.insertWithOffset(clones);
  }

  /** Copy + immediate offset insert of the selection (Ctrl+D) — no placement step. */
  duplicate(): boolean {
    if (!this.copy()) return false;
    return this.insertWithOffset(this.buildClones());
  }

  /** Builds fresh clone elements (fresh ids, labels kept, internal connections rewired). */
  private buildClones(): { shapes: Shape[]; connections: Element[] } {
    const clipboard = this.clipboard!;
    // Labels are kept, so every note's snapshot box stays right. Ids are allocated as the DSL does,
    // reserved within the batch, since the clones reach the registry only once placed.
    const reserved = new Set<string>();
    const shapes = clipboard.shapes.map((snap) => {
      const id = this.esFactory.allocateId(
        snap.props["eventStormingType"] as EventStormingShapeType,
        reserved,
      );
      reserved.add(id);
      return this.elementFactory.createShape({
        ...structuredClone(snap.props),
        id,
        x: snap.x,
        y: snap.y,
        width: snap.width,
        height: snap.height,
        eventStormingLabel: snap.label,
      });
    });
    // Re-pin clones onto their cloned hosts, which then move and delete them together.
    clipboard.shapes.forEach((snap, i) => {
      if (snap.hostIdx !== undefined) shapes[i]!.host = shapes[snap.hostIdx]!;
    });
    const connections = clipboard.connections.map((c) =>
      this.elementFactory.createConnection({
        ...structuredClone(c.props),
        source: shapes[c.sourceIdx]!,
        target: shapes[c.targetIdx]!,
        waypoints: [
          EventStormingCopyPaste.center(shapes[c.sourceIdx]!),
          EventStormingCopyPaste.center(shapes[c.targetIdx]!),
        ],
      }),
    );
    return { shapes, connections: connections as Element[] };
  }

  /** One `elements.create` command = one undo step; position = group center + offset. */
  private insertWithOffset(clones: { shapes: Shape[]; connections: Element[] }): boolean {
    this.pasteCount++;
    const offset = PASTE_OFFSET * this.pasteCount;
    const bbox = EventStormingCopyPaste.groupBBox(clones.shapes);
    const created = this.modeling.createElements(
      [...clones.shapes, ...clones.connections] as Element[],
      { x: bbox.cx + offset, y: bbox.cy + offset },
      this.canvas.getRootElement() as Shape,
    );
    this.selection.select(created as Element[]);
    return true;
  }

  private static snapshotProps(
    el: Record<string, unknown>,
    keys: readonly string[],
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const value = el[key];
      if (value !== undefined) out[key] = structuredClone(value);
    }
    return out;
  }

  private static center(s: { x: number; y: number; width: number; height: number }): {
    x: number;
    y: number;
  } {
    return { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  }

  private static groupBBox(
    shapes: Array<{ x: number; y: number; width: number; height: number }>,
  ): {
    cx: number;
    cy: number;
  } {
    const minX = Math.min(...shapes.map((s) => s.x));
    const minY = Math.min(...shapes.map((s) => s.y));
    const maxX = Math.max(...shapes.map((s) => s.x + s.width));
    const maxY = Math.max(...shapes.map((s) => s.y + s.height));
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
}
