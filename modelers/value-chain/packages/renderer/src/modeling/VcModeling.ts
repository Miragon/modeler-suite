import type CommandStack from "diagram-js/lib/command/CommandStack";
import type { ConnectionType } from "@miragon/value-chain-schema-model";
import { PropertyCommands } from "@miragon/modeler-diagram-js";
import type { VcConnection, VcShape } from "../model/index.js";

/** The changes of value chain elements, one command and one method per intent. */
export default class VcModeling {
  static $inject = ["commandStack"];

  readonly #properties: PropertyCommands;

  constructor(commandStack: CommandStack) {
    this.#properties = new PropertyCommands(commandStack);
  }

  updateLabel(element: VcShape, label: string): void {
    if (label === element.vcLabel) {
      return;
    }
    this.#properties.set(element, { vcLabel: label });
  }

  setColor(element: VcShape, color: string | undefined): void {
    if (color === element.color) {
      return;
    }
    this.#properties.set(element, { color });
  }

  /** Re-routing happens in the same undo step via VcConnectionTypeBehavior. */
  setConnectionType(connection: VcConnection, type: ConnectionType): void {
    if (type === connection.vcType) {
      return;
    }
    this.#properties.set(connection, { vcType: type });
  }
}
