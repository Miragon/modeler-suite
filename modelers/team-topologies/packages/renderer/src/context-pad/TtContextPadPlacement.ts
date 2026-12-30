import { ContextPadPlacement } from "@miragon/modeler-diagram-js";

/** The kit's placement, on the free area the viewer hands in as `ttContextPad`. */
export default class TtContextPadPlacement extends ContextPadPlacement {
  static override $inject = ["config.ttContextPad", "eventBus", "canvas", "scheduler"];
}
