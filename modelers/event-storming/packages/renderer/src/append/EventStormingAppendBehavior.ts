import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { POPUP_PROVIDER_ID } from "../popup/index.js";
import { STICKY_STYLES } from "../draw/index.js";

interface ConnectionPreviewLike {
  drawPreview(context: object, canConnect: unknown, hints: object): void;
  cleanUp(context: object): void;
}

interface LabelEditingLike {
  activate(element: object): void;
}

interface PopupMenuLike {
  open(target: object, providerId: string, position: { x: number; y: number }): void;
  isOpen(): boolean;
}

interface ModelingLike {
  removeElements(elements: object[]): void;
}

interface PlaceholderModelingLike {
  restorePlaceholder(shape: CreatedShape): void;
}

interface CanvasLike {
  getAbsoluteBBox(element: object): { x: number; y: number; width: number; height: number };
  getContainer(): HTMLElement;
}

interface SourceShape {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CreatedShape {
  id?: string;
  eventStormingType?: string;
  eventStormingLabel?: string;
  /** Blank append sticky awaiting its kind — see EventStormingElementFactory.createProvisional. */
  provisional?: boolean;
  /** Unset again once the shape leaves the canvas (e.g. undo of the create). */
  parent?: object | null;
}

interface ElementRegistryLike {
  get(id: string): unknown;
}

interface GesturesLike {
  holdAction(): () => void;
}

interface CreateEvent {
  x: number;
  y: number;
  context: {
    source?: SourceShape;
    shape?: CreatedShape;
    canExecute?: { connect?: unknown } | false | null;
  };
}

// diagram-js runs listeners in descending priority order; the default create.end handler (creation)
// sits at 1000 -> with < 1000 we run AFTERWARDS, once the shape already exists.
const AFTER_CREATE = 500;

/** Gap (px) between the placed sticky's bottom edge and the kind-chooser popup. */
const CHOOSER_GAP = 6;

/** The kind a blank append sticky holds until the user picks one (`createProvisional`). */
const PLACEHOLDER_KIND = "event";

/**
 * "Append sticky" (`create.start` with `context.source`): a live arrow from the source to the
 * cursor (with the `connectionPreview` service), then the change-type popup on the blank sticky,
 * whose retype hands over to the label editor; dismissing the popup removes the sticky and its
 * arrow. A plain create from the palette stays untouched.
 *
 * The step after the placement belongs to the drop (`eventStormingGestures.holdAction`), so a host
 * that imports from the create's change listener waits for it. The popup then reopens on the
 * sticky with the same id while it is still blank (contract L1), and the label editor opens on the
 * sticky with that id.
 */
export default class EventStormingAppendBehavior {
  static $inject = ["injector", "eventBus"];

  private readonly labelEditing: LabelEditingLike | null;
  private readonly popupMenu: PopupMenuLike | null;
  private readonly modeling: ModelingLike | null;
  private readonly eventStormingModeling: PlaceholderModelingLike | null;
  private readonly canvas: CanvasLike | null;
  private readonly elementRegistry: ElementRegistryLike | null;
  private readonly gestures: GesturesLike | null;
  // The chain steps run deferred (setTimeout): after a teardown they must do nothing instead of
  // executing commands on a destroyed diagram.
  private destroyed = false;

  constructor(
    injector: Injector,
    private readonly eventBus: EventBus,
  ) {
    // Looked up in this order, as each service registers its listeners when it is made.
    const connectionPreview = injector.get(
      "connectionPreview",
      false,
    ) as ConnectionPreviewLike | null;
    this.labelEditing = injector.get("eventStormingLabelEditing", false) as LabelEditingLike | null;
    this.popupMenu = injector.get("popupMenu", false) as PopupMenuLike | null;
    this.modeling = injector.get("modeling", false) as ModelingLike | null;
    this.eventStormingModeling = injector.get(
      "eventStormingModeling",
      false,
    ) as PlaceholderModelingLike | null;
    this.canvas = injector.get("canvas", false) as CanvasLike | null;
    this.elementRegistry = injector.get("elementRegistry", false) as ElementRegistryLike | null;
    this.gestures = injector.get("eventStormingGestures", false) as GesturesLike | null;

    eventBus.on("diagram.destroy", () => {
      this.destroyed = true;
    });
    if (connectionPreview) this.previewArrows(connectionPreview);
    eventBus.on("create.end", AFTER_CREATE, (event: CreateEvent) => this.afterCreate(event));
  }

  /** (1) The live arrow from the source to the cursor. */
  private previewArrows(connectionPreview: ConnectionPreviewLike): void {
    this.eventBus.on("create.move", (event: CreateEvent) => {
      const { context } = event;
      const source = context.source;
      if (!source) return;
      const canConnect =
        context.canExecute && (context.canExecute as { connect?: unknown }).connect;
      connectionPreview.drawPreview(context, canConnect ?? false, {
        source,
        connectionStart: { x: source.x + source.width / 2, y: source.y + source.height / 2 },
        connectionEnd: { x: event.x, y: event.y },
      });
    });

    this.eventBus.on(
      ["create.end", "create.cancel", "create.cleanup"],
      (event: { context: object }) => {
        connectionPreview.cleanUp(event.context);
      },
    );
  }

  /**
   * The kind chooser on the placed blank sticky. A pick runs the retype, which clears
   * `provisional`, before the close event, so a sticky still provisional on close means nothing was
   * chosen.
   */
  private openKindChooser(shape: CreatedShape): void {
    const { popupMenu, modeling, canvas } = this;
    if (this.destroyed || !shape.parent || !popupMenu || !modeling || !canvas) return;
    // Anchor right below the placed sticky (client coords — the popup is position: fixed).
    const bbox = canvas.getAbsoluteBBox(shape);
    const container = canvas.getContainer().getBoundingClientRect();
    popupMenu.open(shape, POPUP_PROVIDER_ID, {
      x: container.left + bbox.x,
      y: container.top + bbox.y + bbox.height + CHOOSER_GAP,
    });
    if (!popupMenu.isOpen()) {
      // No chooser came up (e.g. a vetoed open): a blank sticky without one is unusable.
      modeling.removeElements([shape]);
      return;
    }
    this.eventBus.once("popupMenu.close", () => {
      // The close event fires inside PopupMenu.close(): a command here would re-enter it through
      // its auto-close, and the label editor would lose the focus to the popup's focus restore.
      setTimeout(() => this.afterKindChooserClosed(shape, modeling), 0);
    });
  }

  private afterKindChooserClosed(shape: CreatedShape, modeling: ModelingLike): void {
    if (this.destroyed) return;
    if (shape.provisional) {
      // Dismissed without choosing: the blank sticky goes away, its auto-arrow with it —
      // unless something else (e.g. undo of the create) already removed it.
      if (shape.parent) {
        modeling.removeElements([shape]);
        return;
      }
      const replacement = this.blankReplacementOf(shape);
      if (replacement) this.reopenKindChooser(replacement);
      return;
    }
    // A host that echoes the retype imports inside its change listener, before this runs.
    const named = shape.parent ? shape : this.replacementOf(shape);
    if (named) this.labelEditing?.activate(named);
  }

  /** The sticky an import put on the board in the place of `shape`: the same id. */
  private replacementOf(shape: CreatedShape): CreatedShape | undefined {
    if (shape.id === undefined) return undefined;
    const element = this.elementRegistry?.get(shape.id) as CreatedShape | undefined;
    return element && element !== shape && element.parent ? element : undefined;
  }

  /**
   * The sticky an import put in the place of `shape`, still the blank event the placeholder exports
   * as, so nobody has given it a kind or a label meanwhile.
   */
  private blankReplacementOf(shape: CreatedShape): CreatedShape | undefined {
    const element = this.replacementOf(shape);
    if (!element) return undefined;
    const label = element.eventStormingLabel ?? "";
    const blank =
      element.eventStormingType === PLACEHOLDER_KIND &&
      (label === "" || label === STICKY_STYLES[PLACEHOLDER_KIND].label);
    return blank ? element : undefined;
  }

  /**
   * Back to the placeholder the user placed, so the document stays as imported and the label editor
   * after the kind opens empty.
   */
  private reopenKindChooser(shape: CreatedShape): void {
    this.eventStormingModeling?.restorePlaceholder(shape);
    this.openKindChooser(shape);
  }

  /** A blank sticky gets the kind chooser first; any other append opens the label editor. */
  private afterCreate(event: CreateEvent): void {
    const { context } = event;
    if (!context.source || !context.canExecute || !context.shape) return;
    const shape = context.shape;
    const release = this.gestures?.holdAction();
    const afterDrop = (step: () => void) => () => {
      try {
        step();
      } finally {
        release?.();
      }
    };
    if (shape.provisional && this.popupMenu && this.modeling && this.canvas) {
      // Open only after render/cleanup — like the label edit below, plus the create's own
      // commandStack.changed would auto-close a popup opened synchronously.
      const original = (event as { originalEvent?: Event }).originalEvent;
      if (original?.type === "mousedown") {
        // Click-to-place ends the create on mousedown: its click is still to come and would close
        // the popup as an outside click. The timeout covers a click that never fires.
        const openAfterClick = () => {
          document.removeEventListener("click", openAfterClick, true);
          clearTimeout(fallback);
          setTimeout(
            afterDrop(() => this.openKindChooser(shape)),
            0,
          );
        };
        document.addEventListener("click", openAfterClick, true);
        const fallback = setTimeout(openAfterClick, 300);
        return;
      }
      setTimeout(
        afterDrop(() => this.openKindChooser(shape)),
        0,
      );
      return;
    }
    const labelEditing = this.labelEditing;
    if (!labelEditing) {
      release?.();
      return;
    }
    // Activate only after render/cleanup so the editor is positioned correctly.
    setTimeout(
      afterDrop(() => labelEditing.activate(shape)),
      0,
    );
  }
}
