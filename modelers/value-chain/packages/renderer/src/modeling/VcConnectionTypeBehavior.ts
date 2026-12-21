import CommandInterceptor from "diagram-js/lib/command/CommandInterceptor";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Connection } from "diagram-js/lib/model/Types";
import { SET_PROPERTIES_COMMAND, type PropertyChange } from "@miragon/modeler-diagram-js";
import { isVcConnection } from "../model/index.js";

/** A type switch re-routes inside the property command, so both are one undo step. */
export default class VcConnectionTypeBehavior extends CommandInterceptor {
  static override $inject = ["eventBus", "modeling"];

  constructor(eventBus: EventBus, modeling: Modeling) {
    super(eventBus);

    this.postExecute(
      [SET_PROPERTIES_COMMAND],
      (context: PropertyChange) => {
        const { element, properties } = context;
        if ("vcType" in properties && isVcConnection(element)) {
          modeling.layoutConnection(element as Connection);
        }
      },
      true,
    );
  }
}
