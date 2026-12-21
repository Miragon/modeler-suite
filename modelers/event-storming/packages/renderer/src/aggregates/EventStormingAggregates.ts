import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { getBBox } from "diagram-js/lib/util/Elements";
import {
  groupByAggregate,
  isPlaceholderLabel,
  type AggregateBoard,
  type AggregateGroup,
  type ArrowEnds,
  type PlacedSticky,
} from "@miragon/event-storming-schema-model";
import { focusCanvasWithoutRing } from "@miragon/modeler-diagram-js";
import {
  isEventStormingConnection,
  isEventStormingShape,
  type EventStormingShape,
} from "../model/index.js";
import type { EventStormingPaletteConfig } from "../palette/index.js";
import { CHROME_SPACING } from "../theme/index.js";
import { aggregateTableRows, type AggregateTableEntry, type AggregateTableRow } from "./rows.js";
import { renderAggregateTable } from "./table.js";

/** The dialog's title; the menu entry is "Aggregates…". */
export const AGGREGATES_DIALOG_TITLE = "Aggregates";

/** The class next to the dialog's own, which the table's rules in event-storming.css hang on. */
export const AGGREGATES_DIALOG_CLASS = "event-storming-aggregates";

/** What a dialog of guide §8 takes to open: the shell's `ShellDialogOptions`, structurally. */
export interface AggregatesDialogOptions {
  readonly container: HTMLElement;
  readonly title: string;
  readonly className: string;
  render(body: HTMLElement): void;
  onClose(): void;
  focusFallback(): void;
}

/** An open dialog: the shell's `ShellDialog`, structurally. */
export interface AggregatesDialog {
  isOpen(): boolean;
  close(): void;
}

/**
 * Where the dialog opens: `{ container: shell.root, openDialog: openShellDialog }` with a mounted
 * shell, the modeler's element instead of `shell.root` in an embedding host without one.
 */
export interface AggregatesDialogChrome {
  readonly container: HTMLElement;
  openDialog(options: AggregatesDialogOptions): AggregatesDialog;
}

// A host's insets are its fit insets (guide §5.9); without a host, the reveal keeps the fit's side
// margin on every edge.
const NO_HOST_INSETS = {
  top: CHROME_SPACING.einpassenSeite,
  right: CHROME_SPACING.einpassenSeite,
  bottom: CHROME_SPACING.einpassenSeite,
  left: CHROME_SPACING.einpassenSeite,
};

const GESTURE_EVENTS = ["mousedown", "mouseup", "click", "dblclick"] as const;

const CLOSED: AggregatesDialog = { isOpen: () => false, close: () => undefined };

interface OpenDialog {
  dialog: AggregatesDialog;
  body: HTMLElement | undefined;
}

/**
 * The board's aggregates with their commands and events (issue #116), read through
 * `groupByAggregate`, and the "Aggregates…" dialog. A name there closes it, selects its stickies
 * and brings them into view: never a command, so also under the read-only lock. The open dialog
 * follows every import and command.
 */
export default class EventStormingAggregates {
  static $inject = [
    "eventBus",
    "canvas",
    "elementRegistry",
    "selection",
    "config.eventStormingPalette",
  ];

  private open: OpenDialog | undefined;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly selection: Selection,
    private readonly config: EventStormingPaletteConfig | undefined,
  ) {
    eventBus.on(["import.done", "elements.changed"], () => this.redraw());
    eventBus.on("diagram.destroy", () => this.open?.dialog.close());
  }

  /** Whether the board holds a named aggregate, the condition of the menu's "Aggregates…". */
  hasAggregates(): boolean {
    return this.elementRegistry
      .getAll()
      .some(
        (element) =>
          isEventStormingShape(element) &&
          !element.provisional &&
          element.eventStormingType === "aggregate" &&
          !isPlaceholderLabel(element.eventStormingType, element.eventStormingLabel),
      );
  }

  groups(): AggregateGroup[] {
    return groupByAggregate(this.board());
  }

  rows(): AggregateTableRow[] {
    return aggregateTableRows(this.groups());
  }

  /**
   * Selects the stickies of `elementIds` on the canvas and brings them into the free part of the
   * view (`freeArea.insets`): scrolled when they fit, else zoomed out until they do, never zoomed
   * in.
   */
  reveal(elementIds: readonly string[]): EventStormingShape[] {
    const shapes = [...new Set(elementIds)]
      .map((id) => this.elementRegistry.get(id))
      .filter(isEventStormingShape);
    if (shapes.length === 0) return [];
    this.selection.select(shapes);
    this.bringIntoView(shapes);
    return shapes;
  }

  /** Opens the dialog, or gives back the one already open. */
  showDialog(chrome: AggregatesDialogChrome): AggregatesDialog {
    if (this.open?.dialog.isOpen()) return this.open.dialog;
    const opened: OpenDialog = { dialog: CLOSED, body: undefined };
    this.open = opened;
    try {
      opened.dialog = chrome.openDialog({
        container: chrome.container,
        title: AGGREGATES_DIALOG_TITLE,
        className: AGGREGATES_DIALOG_CLASS,
        render: (body) => {
          opened.body = body;
          this.draw(body);
        },
        onClose: () => {
          if (this.open === opened) this.open = undefined;
        },
        focusFallback: () => this.canvas.focus(),
      });
    } catch (error) {
      this.open = undefined;
      throw error;
    }
    return opened.dialog;
  }

  private board(): AggregateBoard {
    const elements: PlacedSticky[] = [];
    const edges: ArrowEnds[] = [];
    for (const element of this.elementRegistry.getAll()) {
      if (isEventStormingConnection(element)) {
        if (element.source && element.target) {
          edges.push({ from: element.source.id, to: element.target.id });
        }
      } else if (isEventStormingShape(element) && !element.provisional) {
        elements.push({
          id: element.id,
          elementType: element.eventStormingType,
          label: element.eventStormingLabel,
          position: { x: element.x + element.width / 2, y: element.y + element.height / 2 },
        });
      }
    }
    return { elements, edges };
  }

  private draw(body: HTMLElement): void {
    renderAggregateTable(body, this.rows(), {
      onSelect: (entry, event) => this.select(entry, event),
    });
  }

  private redraw(): void {
    const body = this.open?.body;
    if (body && this.open?.dialog.isOpen()) this.draw(body);
  }

  /** The dialog is modal: it closes first, so the canvas shows the selection and takes the keys. */
  private select(entry: AggregateTableEntry, event: MouseEvent): void {
    this.open?.dialog.close();
    this.reveal(entry.elementIds);
    if (event.detail === 0) {
      this.canvas.focus();
      return;
    }
    EventStormingAggregates.absorbGestureTail(this.canvas.getContainer().ownerDocument);
    focusCanvasWithoutRing(this.canvas);
  }

  private bringIntoView(shapes: readonly EventStormingShape[]): void {
    const insets = this.config?.freeArea?.insets?.() ?? NO_HOST_INSETS;
    const viewbox = this.canvas.viewbox();
    const { outer, scale } = viewbox;
    const freeWidth = outer.width - insets.left - insets.right;
    const freeHeight = outer.height - insets.top - insets.bottom;
    if (freeWidth <= 0 || freeHeight <= 0) return;
    const box = getBBox([...shapes]);
    if (box.width * scale <= freeWidth && box.height * scale <= freeHeight) {
      // diagram-js's scrollToElement would replace an inset of 0 by its own 100px padding.
      const left = viewbox.x + insets.left / scale;
      const top = viewbox.y + insets.top / scale;
      const right = left + freeWidth / scale;
      const bottom = top + freeHeight / scale;
      const dx = Math.max(0, box.x + box.width - right) || Math.min(0, box.x - left);
      const dy = Math.max(0, box.y + box.height - bottom) || Math.min(0, box.y - top);
      if (dx !== 0 || dy !== 0) this.canvas.scroll({ dx: -dx * scale, dy: -dy * scale });
      return;
    }
    const zoom = Math.min(freeWidth / box.width, freeHeight / box.height);
    this.canvas.viewbox({
      x: box.x + box.width / 2 - (insets.left + freeWidth / 2) / zoom,
      y: box.y + box.height / 2 - (insets.top + freeHeight / 2) / zoom,
      width: outer.width / zoom,
      height: outer.height / zoom,
    });
  }

  /**
   * Absorbs the rest of a multi-click whose first click chose a name: the dialog is gone, so the
   * second click would land on the board and undo the selection. Ends with a new gesture's first
   * press.
   */
  private static absorbGestureTail(ownerDocument: Document): void {
    const absorb = (event: MouseEvent): void => {
      if (event.detail <= 1) {
        for (const type of GESTURE_EVENTS) ownerDocument.removeEventListener(type, absorb, true);
        return;
      }
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    for (const type of GESTURE_EVENTS) ownerDocument.addEventListener(type, absorb, true);
  }
}
