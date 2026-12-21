/** The canonical `TtDocument` of the canvas; an annotation's `attachedTo` comes from its connector. */

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Root } from "diagram-js/lib/model/Types";
import {
  ANNOTATION_FIELDS,
  DOCUMENT_FIELDS,
  DOCUMENT_VERSION,
  FLOW_FIELDS,
  INTERACTION_FIELDS,
  TEAM_NODE_FIELDS,
  withForeignFields,
} from "@miragon/team-topologies-schema-model";
import type {
  FlowShape,
  InteractionShape,
  TeamNode,
  TextAnnotation,
  TtDocument,
} from "@miragon/team-topologies-schema-model";
import {
  isTtAnnotation,
  isTtAssociation,
  isTtFlow,
  isTtInteraction,
  isTtTeam,
  type TtAnnotation,
} from "../model/index.js";
import { ROOT_ID, type RootBusinessObject } from "../model/index.js";

export default class TtExporter {
  static $inject = ["elementRegistry", "canvas"];

  constructor(
    private readonly elementRegistry: ElementRegistry,
    private readonly canvas: Canvas,
  ) {}

  export(): TtDocument {
    let meta: RootBusinessObject | undefined;
    try {
      const root = this.canvas.getRootElement() as Root & {
        businessObject?: RootBusinessObject;
      };
      meta = root.businessObject;
    } catch {
      meta = undefined;
    }

    const nodes: TeamNode[] = [];
    const interactions: InteractionShape[] = [];
    const flows: FlowShape[] = [];
    const annotations: TextAnnotation[] = [];

    for (const el of this.elementRegistry.getAll()) {
      if (el.id === ROOT_ID) continue;
      const geom = el as unknown as { x: number; y: number; width: number; height: number };
      const position = { x: geom.x, y: geom.y };
      const size = { width: geom.width, height: geom.height };

      if (isTtTeam(el)) {
        nodes.push(
          withForeignFields(
            {
              id: el.id,
              type: el.teamType,
              label: el.ttLabel ?? "",
              position,
              size,
              ...(el.description ? { description: el.description } : {}),
              ...(el.fill ? { fill: el.fill } : {}),
              ...(el.stroke ? { stroke: el.stroke } : {}),
            },
            el.ttForeign,
            TEAM_NODE_FIELDS,
          ),
        );
      } else if (isTtInteraction(el)) {
        interactions.push(
          withForeignFields(
            {
              id: el.id,
              mode: el.mode,
              position,
              size,
              ...(el.ttLabel ? { label: el.ttLabel } : {}),
              ...(el.fill ? { fill: el.fill } : {}),
              ...(el.stroke ? { stroke: el.stroke } : {}),
            },
            el.ttForeign,
            INTERACTION_FIELDS,
          ),
        );
      } else if (isTtFlow(el)) {
        flows.push(
          withForeignFields(
            {
              id: el.id,
              position,
              size,
              ...(el.ttLabel ? { label: el.ttLabel } : {}),
            },
            el.ttForeign,
            FLOW_FIELDS,
          ),
        );
      } else if (isTtAnnotation(el)) {
        const attachedTo = TtExporter.attachedElementId(el);
        annotations.push(
          withForeignFields(
            {
              id: el.id,
              text: el.ttLabel ?? "",
              position,
              size,
              ...(attachedTo ? { attachedTo } : {}),
            },
            el.ttForeign,
            ANNOTATION_FIELDS,
          ),
        );
      }
    }

    return withForeignFields(
      {
        version: DOCUMENT_VERSION,
        title: meta?.title ?? "Untitled team topology",
        nodes,
        interactions,
        flows,
        annotations,
      },
      meta?.foreign,
      DOCUMENT_FIELDS,
    );
  }

  private static attachedElementId(annotation: TtAnnotation): string | undefined {
    const connections = [...annotation.outgoing, ...annotation.incoming];
    const association = connections.find(isTtAssociation);
    if (!association) return undefined;
    const other = association.source === annotation ? association.target : association.source;
    return other?.id;
  }
}
