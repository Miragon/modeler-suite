import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Overlays from "diagram-js/lib/features/overlays/Overlays";
import type { Point } from "diagram-js/lib/util/Types";
import { ContextMap, type SemanticFinding } from "@miragon/context-maps-schema-model";
import type { CmExporter } from "../io/index.js";
import { isCmRelationship, type CmRelationship } from "../model/index.js";
import { EndRoleChips } from "../draw/index.js";
import { LucideIcon } from "../draw/index.js";

const OVERLAY_TYPE = "cm-validation";
const MARKER_SIZE = 22;
const LINE_OFFSET = 16;
/** Fallback distance from the endpoint when the end has no role chips. */
const END_DISTANCE = 44;

type MarkerSide = "upstream" | "downstream" | "middle";

interface RankedFinding extends SemanticFinding {
  kind: "error" | "warning";
}

/**
 * A marker per relationship end a finding points at (the whole relationship's in the middle), as
 * overlays above the SVG, so the connection's hit layer does not swallow their hover.
 */
export default class CmValidationMarkers {
  static $inject = ["eventBus", "elementRegistry", "overlays", "cmExporter"];

  constructor(
    eventBus: EventBus,
    private readonly elementRegistry: ElementRegistry,
    private readonly overlays: Overlays,
    private readonly exporter: CmExporter,
  ) {
    const refresh = (): void => this.refresh();
    eventBus.on("import.render.done", refresh);
    eventBus.on("commandStack.changed", refresh);
  }

  private refresh(): void {
    this.overlays.remove({ type: OVERLAY_TYPE });

    const report = ContextMap.of(this.exporter.export()).validate();
    const byAnchor = new Map<string, { relationshipId: string; findings: RankedFinding[] }>();
    const collect = (findings: readonly SemanticFinding[], kind: RankedFinding["kind"]): void => {
      for (const finding of findings) {
        if (!finding.relationshipId) continue;
        const key = `${finding.relationshipId} ${finding.side ?? "middle"}`;
        const group = byAnchor.get(key) ?? { relationshipId: finding.relationshipId, findings: [] };
        group.findings.push({ ...finding, kind });
        byAnchor.set(key, group);
      }
    };
    collect(report.errors, "error");
    collect(report.warnings, "warning");

    for (const [key, group] of byAnchor) {
      const element = this.elementRegistry.get(group.relationshipId);
      if (!isCmRelationship(element)) continue;
      const waypoints = (element.waypoints ?? []) as Point[];
      if (waypoints.length < 2) continue;
      const side = key.split(" ")[1] as MarkerSide;
      const { x: markerX, y: markerY } = CmValidationMarkers.#anchorPoint(element, waypoints, side);

      // Overlay positions on a connection are relative to its waypoint bbox.
      const bboxX = Math.min(...waypoints.map((p) => p.x));
      const bboxY = Math.min(...waypoints.map((p) => p.y));
      this.overlays.add(element, OVERLAY_TYPE, {
        position: {
          left: markerX - bboxX - MARKER_SIZE / 2,
          top: markerY - bboxY - MARKER_SIZE / 2,
        },
        html: CmValidationMarkers.#markerHtml(group.findings),
      });
    }
  }

  static #markerHtml(findings: RankedFinding[]): HTMLElement {
    const hasError = findings.some((finding) => finding.kind === "error");
    const marker = document.createElement("div");
    marker.className = "cm-validation-marker";
    marker.dataset.severity = hasError ? "error" : "warning";
    marker.innerHTML = new LucideIcon(hasError ? "circle-x" : "triangle-alert").chrome();

    const tooltip = document.createElement("div");
    tooltip.className = "cm-validation-tooltip";
    for (const finding of findings) {
      const message = document.createElement("div");
      message.className = "cm-validation-tooltip__message";
      message.textContent = finding.message;
      tooltip.appendChild(message);
    }
    marker.appendChild(tooltip);
    return marker;
  }

  /** A sided finding at its end's role chips, else near the endpoint; a whole one mid-line. */
  static #anchorPoint(relationship: CmRelationship, waypoints: Point[], side: MarkerSide): Point {
    const start = waypoints[0];
    const end = waypoints[waypoints.length - 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;

    if (side === "middle") {
      return {
        x: (start.x + end.x) / 2 + -uy * LINE_OFFSET,
        y: (start.y + end.y) / 2 + ux * LINE_OFFSET,
      };
    }

    const customerSupplier = relationship.pattern === "customer-supplier";
    const layout =
      side === "upstream"
        ? EndRoleChips.at(
            start,
            end,
            customerSupplier ? "S" : "U",
            relationship.upstreamRoles ?? [],
          )
        : EndRoleChips.at(
            end,
            start,
            customerSupplier ? "C" : "D",
            relationship.downstreamRoles ?? [],
          );
    if (layout) {
      // The triangle is bottom-heavy: overlapping the corner, it reads as sitting at it.
      const corner = { x: layout.box.x + layout.box.width, y: layout.box.y + layout.box.height };
      return { x: corner.x + 1, y: corner.y + 1 };
    }

    const along = Math.min(END_DISTANCE, length * 0.35);
    const baseX = side === "upstream" ? start.x + ux * along : end.x - ux * along;
    const baseY = side === "upstream" ? start.y + uy * along : end.y - uy * along;
    return { x: baseX + -uy * LINE_OFFSET, y: baseY + ux * LINE_OFFSET };
  }
}
