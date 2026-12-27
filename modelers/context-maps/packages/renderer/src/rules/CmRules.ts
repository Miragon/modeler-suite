import RuleProvider from "diagram-js/lib/features/rules/RuleProvider";
import type EventBus from "diagram-js/lib/core/EventBus";
import { isCmContext } from "../model/index.js";

interface MoveContext {
  target?: { parent?: unknown } | null;
}

interface ConnectContext {
  source?: unknown;
  target?: unknown;
}

interface ReconnectContext {
  source?: unknown;
  target?: unknown;
  connection?: unknown;
}

export default class CmRules extends RuleProvider {
  static override $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus);
  }

  override init(): void {
    // Contexts overlap but never nest.
    this.addRule(["shape.move", "elements.move"], (context: MoveContext) =>
      context.target && context.target.parent ? null : true,
    );
    this.addRule("shape.create", () => true);
    this.addRule("shape.resize", () => false);

    // Attributes, not `true`: diagram-js stamps them on the new connection. One relationship per
    // pair, as a second line between them could not be told apart.
    this.addRule("connection.create", (context: ConnectContext) =>
      CmRules.#canConnect(context.source, context.target),
    );
    this.addRule("connection.reconnect", (context: ReconnectContext) =>
      CmRules.#canConnect(context.source, context.target, context.connection) ? true : false,
    );
    this.addRule("connection.updateWaypoints", () => true);
  }

  /** True if any relationship (other than `ignore`) already links the two contexts, either way. */
  static #alreadyConnected(source: unknown, target: unknown, ignore?: unknown): boolean {
    const { incoming = [], outgoing = [] } = source as ConnectedElement;
    return [...incoming, ...outgoing].some(
      (connection) =>
        connection !== ignore &&
        ((connection.source === source && connection.target === target) ||
          (connection.source === target && connection.target === source)),
    );
  }

  /** Returns default relationship attributes if the connection is allowed, else false. */
  static #canConnect(
    source: unknown,
    target: unknown,
    ignore?: unknown,
  ): false | { cmKind: "relationship"; pattern: "upstream-downstream" } {
    if (!isCmContext(source) || !isCmContext(target)) return false;
    if (source === target) return false;
    if (CmRules.#alreadyConnected(source, target, ignore)) return false;
    return { cmKind: "relationship", pattern: "upstream-downstream" };
  }
}

interface ConnectedElement {
  incoming?: Array<{ source?: unknown; target?: unknown }>;
  outgoing?: Array<{ source?: unknown; target?: unknown }>;
}
