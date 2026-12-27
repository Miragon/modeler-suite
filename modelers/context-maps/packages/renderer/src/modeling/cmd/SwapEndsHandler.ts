import type CommandHandler from "diagram-js/lib/command/CommandHandler";
import type { Connection, Element } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";

export interface SwapEndsContext {
  connection: Connection & { source: Element; target: Element; waypoints: Point[] };
}

/** The roles stay with their side, not their context, as each role type is side-specific. */
export default class SwapEndsHandler implements CommandHandler {
  execute(context: SwapEndsContext): Element[] {
    return SwapEndsHandler.#swap(context.connection);
  }

  revert(context: SwapEndsContext): Element[] {
    return SwapEndsHandler.#swap(context.connection);
  }

  static #swap(connection: SwapEndsContext["connection"]): Element[] {
    const oldSource = connection.source;
    connection.source = connection.target;
    connection.target = oldSource;
    if (Array.isArray(connection.waypoints)) {
      connection.waypoints = [...connection.waypoints].reverse();
    }
    return [connection];
  }
}
