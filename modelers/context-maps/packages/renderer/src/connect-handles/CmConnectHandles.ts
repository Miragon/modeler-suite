import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Overlays from "diagram-js/lib/features/overlays/Overlays";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Connect from "diagram-js/lib/features/connect/Connect";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type { Element } from "diagram-js/lib/model/Types";
import { getMid } from "diagram-js/lib/layout/LayoutUtil";
import { isCmContext } from "../model/index.js";
import { LucideIcon } from "../draw/index.js";
import { READ_ONLY_CHANGED_EVENT, type CmReadOnly } from "../read-only/index.js";
import type { CmGestureCancel } from "../gesture-cancel/index.js";

const OVERLAY_TYPE = "cm-connect-handle";
const HANDLE_SIZE = 28;
/** Clear of the selection outline and its mid-side resize handles. */
const HANDLE_GAP = 12;

const SIDES = [
  { side: "top", rotationDeg: -90 },
  { side: "right", rotationDeg: 0 },
  { side: "bottom", rotationDeg: 90 },
  { side: "left", rotationDeg: 180 },
] as const;

type Side = (typeof SIDES)[number]["side"];

/**
 * Four connect handles around a selected context, as overlays outside the shape. Press, drag and
 * release only: a click listener would restart the tool after the mouseup.
 */
export default class CmConnectHandles {
  static $inject = [
    "eventBus",
    "selection",
    "overlays",
    "connect",
    "dragging",
    "cmReadOnly",
    "canvas",
    "cmGestureCancel",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly eventBus: EventBus,
    private readonly selection: Selection,
    private readonly overlays: Overlays,
    connect: Connect,
    private readonly dragging: Dragging,
    private readonly readOnly: Pick<CmReadOnly, "isReadOnly">,
    private readonly canvas: Canvas,
    private readonly gestureCancel: Pick<CmGestureCancel, "isCancellingForClear">,
  ) {
    // Injected so its connect.* handlers exist: the module does not init it eagerly.
    void connect;
    const refresh = (): void => this.refresh();
    eventBus.on("selection.changed", refresh);
    eventBus.on("commandStack.changed", refresh);
    eventBus.on(READ_ONLY_CHANGED_EVENT, refresh);
  }

  private refresh(): void {
    this.overlays.remove({ type: OVERLAY_TYPE });

    if (this.readOnly.isReadOnly()) return;
    const selected = this.selection.get() as Element[];
    if (selected.length !== 1) return;
    const element = selected[0];
    if (!isCmContext(element)) return;
    const shape = element as unknown as { width: number; height: number };

    for (const { side, rotationDeg } of SIDES) {
      const handle = document.createElement("div");
      handle.className = "cm-connect-handle";
      handle.dataset.side = side;
      handle.title = "Connect to another context";
      handle.setAttribute("aria-label", "Connect to another context");
      const arrow = document.createElement("span");
      arrow.className = "cm-connect-handle__arrow";
      arrow.style.transform = `rotate(${rotationDeg}deg)`;
      arrow.innerHTML = new LucideIcon("arrow-right").chrome();
      handle.append(arrow);
      handle.addEventListener("mousedown", (event: MouseEvent) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        // No click trap: a drag from this HTML handle never sends the canvas the click that consumes it.
        this.dragging.init(event, "connect", {
          autoActivate: false,
          trapClick: false,
          data: {
            shape: element,
            context: { start: element, connectionStart: getMid(element) },
          },
        });
        this.canvas.focus();
        // The drag clears the selection; the source stays selected unless a clear cancelled it.
        this.eventBus.once("connect.cleanup", 250, () => {
          if (this.gestureCancel.isCancellingForClear()) return;
          if (this.selection.get().length === 0) this.selection.select(element);
        });
      });

      this.overlays.add(element, OVERLAY_TYPE, {
        position: CmConnectHandles.#handlePosition(side, shape),
        html: handle,
      });
    }
  }

  static #handlePosition(
    side: Side,
    shape: { width: number; height: number },
  ): { top: number; left: number } {
    const centeredLeft = shape.width / 2 - HANDLE_SIZE / 2;
    const centeredTop = shape.height / 2 - HANDLE_SIZE / 2;
    const outside = HANDLE_SIZE + HANDLE_GAP;
    switch (side) {
      case "top":
        return { top: -outside, left: centeredLeft };
      case "bottom":
        return { top: shape.height + HANDLE_GAP, left: centeredLeft };
      case "left":
        return { top: centeredTop, left: -outside };
      case "right":
        return { top: centeredTop, left: shape.width + HANDLE_GAP };
    }
  }
}
