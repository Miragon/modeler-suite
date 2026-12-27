import type EventBus from "diagram-js/lib/core/EventBus";
import type Canvas from "diagram-js/lib/core/Canvas";

const DRAGGING_CLS = "cm-dragging";

/** During a drag the overlays let the pointer through, so a drop on a marker reaches the element. */
export default class CmDragBehavior {
  static $inject = ["eventBus", "canvas"];

  constructor(eventBus: EventBus, canvas: Canvas) {
    eventBus.on("drag.init", () => {
      canvas.getContainer().classList.add(DRAGGING_CLS);
    });
    eventBus.on("drag.cleanup", () => {
      canvas.getContainer().classList.remove(DRAGGING_CLS);
    });
  }
}
