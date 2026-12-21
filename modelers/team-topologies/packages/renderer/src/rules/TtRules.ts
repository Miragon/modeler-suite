/** Every element is a free shape; the only connection is an annotation's connector. */

import RuleProvider from "diagram-js/lib/features/rules/RuleProvider";
import type EventBus from "diagram-js/lib/core/EventBus";
import { isTtAnnotation, isTtElement } from "../model/index.js";

interface MoveContext {
  target?: { parent?: unknown } | null;
}

interface ConnectContext {
  source?: unknown;
  target?: unknown;
}

export default class TtRules extends RuleProvider {
  static override $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus);
  }

  override init(): void {
    this.addRule(["shape.move", "elements.move"], (context: MoveContext) =>
      context.target && context.target.parent ? null : true,
    );
    this.addRule("shape.create", () => true);
    this.addRule("shape.resize", () => true);
    this.addRule("element.copy", () => true);
    this.addRule("connection.create", ({ source, target }: ConnectContext) =>
      (isTtAnnotation(source) && TtRules.#isAttachable(target)) ||
      (isTtAnnotation(target) && TtRules.#isAttachable(source))
        ? { ttKind: "association" }
        : false,
    );
  }

  static #isAttachable(element: unknown): boolean {
    return isTtElement(element) && !isTtAnnotation(element);
  }
}
