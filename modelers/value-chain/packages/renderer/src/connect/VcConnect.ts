import type Connect from "diagram-js/lib/features/connect/Connect";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ConnectionType } from "@miragon/value-chain-schema-model";
import type { VcShape } from "../model/index.js";

/** The diagram-js connect with a type: the rules read `pendingType` while the drag runs. */
export default class VcConnect {
  static $inject = ["connect", "eventBus"];

  #pendingType: ConnectionType = "sequence";

  constructor(
    private readonly connect: Connect,
    eventBus: EventBus,
  ) {
    eventBus.on(["connect.cleanup", "create.cleanup", "global-connect.cleanup"], () => {
      this.#pendingType = "sequence";
    });
  }

  /** The type of the connection the running interaction makes. */
  get pendingType(): ConnectionType {
    return this.#pendingType;
  }

  start(event: MouseEvent | Event, source: VcShape, type: ConnectionType): void {
    this.#pendingType = type;
    this.connect.start(event as MouseEvent, source);
  }

  /** A create drag about to start makes a connection of `type`, until the drag cleans up. */
  expectDragOf(type: ConnectionType): void {
    this.#pendingType = type;
  }

  /** What `append` creates while it runs connects with `type`; the default holds again after it. */
  appendAs<T>(type: ConnectionType, append: () => T): T {
    this.#pendingType = type;
    try {
      return append();
    } finally {
      this.#pendingType = "sequence";
    }
  }
}
