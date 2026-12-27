/**
 * diagram-js copies only an element's geometry; the domain data are flat attributes of the shape,
 * so this listener copies them onto the descriptor.
 */

import type EventBus from "diagram-js/lib/core/EventBus";
import { isTtAssociation, isTtElement } from "../model/index.js";

/** Flat props that define a Team Topologies shape, beyond geometry. */
const TT_PROPS = [
  "ttKind",
  "teamType",
  "mode",
  "ttLabel",
  "description",
  "fill",
  "stroke",
  "ttForeign",
] as const;

export default class TtCopyPasteProps {
  static $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    eventBus.on(
      "copyPaste.copyElement",
      (event: { descriptor: Record<string, unknown>; element: unknown }) => {
        const { descriptor, element } = event;
        if (!isTtElement(element) && !isTtAssociation(element)) return;
        const source = element as Record<string, unknown>;
        for (const prop of TT_PROPS) {
          if (source[prop] !== undefined) descriptor[prop] = structuredClone(source[prop]);
        }
      },
    );
  }
}
