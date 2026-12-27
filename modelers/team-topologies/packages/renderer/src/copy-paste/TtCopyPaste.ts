/**
 * The stock copy-paste with the model's ids: diagram-js's `shape_N` ids could collide with imported
 * ones. A connector is pasted only with both of its ends.
 */

import CopyPaste from "diagram-js/lib/features/copy-paste/CopyPaste.js";
import { newId } from "@miragon/team-topologies-schema-model";

import type Canvas from "diagram-js/lib/core/Canvas";
import type Create from "diagram-js/lib/features/create/Create";
import type Clipboard from "diagram-js/lib/features/clipboard/Clipboard";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Mouse from "diagram-js/lib/features/mouse/Mouse";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type { Connection, Shape } from "diagram-js/lib/model/Types";

export default class TtCopyPaste extends CopyPaste {
  static override $inject = [
    "canvas",
    "create",
    "clipboard",
    "elementFactory",
    "eventBus",
    "modeling",
    "mouse",
    "rules",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    canvas: Canvas,
    create: Create,
    clipboard: Clipboard,
    private readonly elementFactory: ElementFactory,
    eventBus: EventBus,
    modeling: Modeling,
    mouse: Mouse,
    rules: Rules,
  ) {
    super(canvas, create, clipboard, elementFactory, eventBus, modeling, mouse, rules);
  }

  override createConnection(attrs: Record<string, unknown>): Connection {
    const prefix = TtCopyPaste.pasteIdPrefix(attrs.ttKind);
    if (!prefix) {
      return super.createConnection(attrs);
    }
    return this.elementFactory.createConnection({ ...attrs, id: newId(prefix) }) as Connection;
  }

  override createShape(attrs: Record<string, unknown>): Shape {
    const prefix = TtCopyPaste.pasteIdPrefix(attrs.ttKind);
    if (!prefix) {
      return super.createShape(attrs);
    }
    // Keep the id (unlike stock `createShape`, which strips it): a fresh
    // model-style id avoids "element already exists" on the next create.
    return this.elementFactory.createShape({ ...attrs, id: newId(prefix) }) as Shape;
  }

  /** Maps a `ttKind` to the id prefix the model package's factory uses. */
  private static pasteIdPrefix(ttKind: unknown): string | undefined {
    switch (ttKind) {
      case "team":
        return "team";
      case "interaction":
        return "int";
      case "flow":
        return "flow";
      case "annotation":
        return "ann";
      case "association":
        return "assoc";
      default:
        return undefined;
    }
  }
}
