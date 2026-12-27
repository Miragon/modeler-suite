import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Root } from "diagram-js/lib/model/Types";
import { PropertyCommands } from "@miragon/modeler-diagram-js";
import {
  DEFAULT_BOARD_LEVEL,
  type BoardLevel,
  type Coordinate,
  type DrawingStrokeStyle,
  type NoteAlignHorizontal,
  type NoteAlignVertical,
} from "@miragon/event-storming-schema-model";
import {
  isStickyKind,
  ROOT_ID,
  type EventStormingConnection,
  type EventStormingShape,
  type StickyKind,
} from "../model/index.js";
import type { RootBusinessObject } from "../io/index.js";
import { STICKY_STYLES, NoteBox } from "../draw/index.js";
import UpdateLabelsHandler, { type LabelChange } from "./cmd/UpdateLabelsHandler.js";

const UPDATE_LABELS = "elements.updateLabels";

/** A note's text alignment, both axes; left and top are the defaults. */
export interface NoteAlignment {
  readonly horizontal: NoteAlignHorizontal;
  readonly vertical: NoteAlignVertical;
}

/** A drawing's smallest box, so a straight line keeps handles apart. */
const DRAWING_MIN_EXTENT = 4;

/**
 * The changes of Event Storming elements, each one command on the commandStack (undo/redo). Each
 * intent is a method of its own; the generic property command behind them stays inside.
 */
export default class EventStormingModeling {
  static $inject = ["commandStack", "canvas", "elementRegistry", "eventBus"];

  readonly #properties: PropertyCommands;

  constructor(
    private readonly commandStack: CommandStack,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly eventBus: EventBus,
  ) {
    this.#properties = new PropertyCommands(commandStack);
    commandStack.registerHandler(UPDATE_LABELS, UpdateLabelsHandler);
  }

  updateLabel(element: EventStormingShape, label: string): void {
    this.#updateProperties(element, this.#labelProperties(element, label));
  }

  /**
   * A note's text and alignment in one command. A default axis is written as absent; nothing runs
   * when neither changed, and an empty text keeps the old one.
   */
  updateNote(element: EventStormingShape, label: string, align: NoteAlignment): void {
    const labelChanged = label !== "" && label !== element.eventStormingLabel;
    const alignChanged =
      align.horizontal !== (element.alignHorizontal ?? "left") ||
      align.vertical !== (element.alignVertical ?? "top");
    if (!labelChanged && !alignChanged) return;
    this.#updateProperties(element, {
      ...(labelChanged ? this.#labelProperties(element, label) : {}),
      ...(alignChanged
        ? {
            alignHorizontal: align.horizontal === "left" ? undefined : align.horizontal,
            alignVertical: align.vertical === "top" ? undefined : align.vertical,
          }
        : {}),
    });
  }

  /** An arrow's annotation; `undefined` removes it. */
  setLinkLabel(connection: EventStormingConnection, label: string | undefined): void {
    this.#updateProperties(connection, { linkLabel: label });
  }

  /** A drawing's points in board coordinates: its box follows them, in ONE command. */
  setDrawingPoints(shape: EventStormingShape, points: readonly Coordinate[]): void {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    this.#updateProperties(shape, {
      x,
      y,
      width: Math.max(Math.max(...xs) - x, DRAWING_MIN_EXTENT),
      height: Math.max(Math.max(...ys) - y, DRAWING_MIN_EXTENT),
      drawingPoints: points.map((point) => ({ x: point.x - x, y: point.y - y })),
    });
  }

  /**
   * Renames several stickies in one command (unifying a spelling); every sticky named is marked
   * changed, so its context pad follows. Notes resize to their text and take `updateLabel`.
   */
  updateLabels(changes: readonly LabelChange[]): void {
    if (changes.every(({ element, label }) => element.eventStormingLabel === label)) return;
    if (changes.some(({ element }) => !isStickyKind(element.eventStormingType))) {
      throw new Error("updateLabels: only fixed-size stickies are renamed together");
    }
    this.commandStack.execute(UPDATE_LABELS, { changes });
  }

  /**
   * Retypes a sticky among the sticky kinds, keeping id, label, position and colour, resized around
   * its centre. On a blank append sticky the same command clears `provisional`.
   */
  setStickyKind(element: EventStormingShape, elementType: StickyKind): void {
    if (!isStickyKind(element.eventStormingType) || !isStickyKind(elementType)) {
      throw new Error(`setStickyKind: only sticky kinds can be retyped`);
    }
    if (element.eventStormingType === elementType && !element.provisional) return;
    const { width, height } = STICKY_STYLES[elementType];
    const cx = element.x + element.width / 2;
    const cy = element.y + element.height / 2;
    this.#updateProperties(element, {
      eventStormingType: elementType,
      ...(element.provisional ? { provisional: undefined } : {}),
      width,
      height,
      x: cx - width / 2,
      y: cy - height / 2,
    });
  }

  /**
   * The blank append sticky again after an import put one with its id in its place. No command: the
   * document stays as imported, and the kind chooser ends the placeholder.
   */
  restorePlaceholder(shape: EventStormingShape): void {
    shape.provisional = true;
    shape.eventStormingLabel = "";
    this.eventBus.fire("element.changed", { element: shape });
  }

  /** Sets the element color (CSS color/hex) or removes it (`undefined` = the kind's default). */
  setColor(element: EventStormingShape, color: string | undefined): void {
    this.#updateProperties(element, { color });
  }

  /** Sets a drawing's stroke style (`undefined` = solid). */
  setStrokeStyle(element: EventStormingShape, strokeStyle: DrawingStrokeStyle | undefined): void {
    this.#updateProperties(element, { strokeStyle });
  }

  /**
   * The workshop level (absent means design), read through the registry: `getRootElement()` would
   * create an implicit root, which the palette's early call would leave behind to break the import.
   */
  getLevel(): BoardLevel {
    const root = this.elementRegistry.get(ROOT_ID) as
      (Root & { businessObject?: RootBusinessObject }) | undefined;
    return root?.businessObject?.config.level ?? DEFAULT_BOARD_LEVEL;
  }

  /**
   * Sets the level in one undoable command; the root's business object is replaced, not mutated.
   */
  setLevel(level: BoardLevel): void {
    if (this.getLevel() === level) return;
    const root = this.root();
    const meta = root.businessObject ?? { config: { title: "Untitled Board" } };
    this.#properties.set(root, {
      businessObject: { ...meta, config: { ...meta.config, level } },
    });
  }

  private root(): Root & { businessObject?: RootBusinessObject } {
    return (this.elementRegistry.get(ROOT_ID) ?? this.canvas.getRootElement()) as Root & {
      businessObject?: RootBusinessObject;
    };
  }

  /**
   * A new label; an auto-sized note's box follows the text around its centre, a box set by hand
   * stays.
   */
  #labelProperties(element: EventStormingShape, label: string): Record<string, unknown> {
    if (
      element.eventStormingType !== "note" ||
      new NoteBox(element.eventStormingLabel).isManual(element)
    ) {
      return { eventStormingLabel: label };
    }
    const { width, height } = new NoteBox(label).metrics();
    const cx = element.x + element.width / 2;
    const cy = element.y + element.height / 2;
    return { eventStormingLabel: label, width, height, x: cx - width / 2, y: cy - height / 2 };
  }

  #updateProperties(
    element: EventStormingShape | EventStormingConnection,
    properties: Record<string, unknown>,
  ): void {
    this.#properties.set(element, properties);
  }
}
