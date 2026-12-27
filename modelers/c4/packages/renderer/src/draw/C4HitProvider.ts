import type { Injector } from "didi";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type InteractionEvents from "diagram-js/lib/features/interaction-events/InteractionEvents";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import { c4ReferenceOf } from "../model/index.js";
import { TextLayout } from "./elementTextLayout.js";
import type { TextBands } from "./textTypes.js";
import { BOUNDARY_CAPTION } from "./typography.js";
import { DRILL_CLASS, DrillBadgeLayout } from "./drillBadge.js";
import type SceneLookup from "./SceneLookup.js";

interface HitEvent {
  readonly element?: Element;
  readonly gfx?: SVGElement;
}

/**
 * Hit areas the default box hit gets wrong (the Wardley and Event Storming precedent):
 *
 * - a boundary takes clicks on its outline and its caption band only, so a click inside reaches
 *   the canvas and the members (SPEC 6.5);
 * - a drill badge gets a hit of its own above the shape's, carrying `c4-drill`, so a click
 *   listener tells it from a click on the element (the visual takes no pointer events);
 * - a relationship's label takes clicks as its line does, with its hit in the label's own group in
 *   the labels layer (`RelationshipLabels`), so a click on a label reaches its relationship even
 *   where another line crosses it;
 * - a band of text cut short gets a hit of its own, carrying `c4-cut-band`, titled with the whole
 *   text, so the pointer shows what the ellipsis left out (the visual takes no pointer events,
 *   and the export drops every hit).
 *
 * Answers before diagram-js's default (low priority) and stops it by returning false.
 */
export default class C4HitProvider {
  static $inject = ["eventBus", "injector", "c4SceneLookup", "elementRegistry"];

  constructor(
    eventBus: EventBus,
    private readonly injector: Injector,
    private readonly lookup: SceneLookup,
    private readonly elementRegistry: ElementRegistry,
  ) {
    eventBus.on("interactionEvents.createHit", (event: HitEvent) => this.createHits(event, false));
    eventBus.on("interactionEvents.updateHit", (event: HitEvent) => this.createHits(event, true));
  }

  private createHits({ element, gfx }: HitEvent, replace: boolean): false | undefined {
    const reference = c4ReferenceOf(element);
    const interactionEvents = this.injector.get<InteractionEvents>("interactionEvents", false);
    if (!element || !gfx || !reference || !interactionEvents) return undefined;
    if (replace) interactionEvents.removeHits(gfx);
    if (reference.role === "relationship") {
      const waypoints = "waypoints" in element ? element.waypoints : undefined;
      interactionEvents.createWaypointsHit(gfx, waypoints ?? []);
      const labelGfx = this.labelGraphics(element) ?? gfx;
      if (labelGfx !== gfx) interactionEvents.removeHits(labelGfx);
      const relationship = this.lookup.relationship(element);
      const label = relationship && TextLayout.ofRelationshipLabel(relationship);
      if (label?.backing) interactionEvents.createBoxHit(labelGfx, "all", { ...label.backing });
      if (label) C4HitProvider.cutBandHits(interactionEvents, labelGfx, label, { x: 0, y: 0 });
      return false;
    }
    if (!C4HitProvider.isShape(element)) return undefined;
    const { width, height } = element;
    if (reference.role === "boundary") {
      interactionEvents.createBoxHit(gfx, "stroke", { width, height });
      const boundary = this.lookup.boundary(element);
      const band = boundary
        ? TextLayout.ofBoundary(boundary).area.height
        : Math.min(BOUNDARY_CAPTION.band, height);
      interactionEvents.createBoxHit(gfx, "all", { y: height - band, width, height: band });
      if (boundary)
        C4HitProvider.cutBandHits(
          interactionEvents,
          gfx,
          TextLayout.ofBoundary(boundary),
          boundary.box,
        );
      return false;
    }
    interactionEvents.createBoxHit(gfx, "all", { width, height });
    const sceneElement = reference.role === "element" ? this.lookup.element(element) : undefined;
    if (sceneElement) {
      C4HitProvider.cutBandHits(
        interactionEvents,
        gfx,
        TextLayout.ofElement(sceneElement),
        sceneElement.box,
      );
    }
    const badge = sceneElement && DrillBadgeLayout.of(sceneElement);
    if (sceneElement && badge) {
      const hit = interactionEvents.createBoxHit(gfx, "all", {
        x: badge.box.x - sceneElement.box.x,
        y: badge.box.y - sceneElement.box.y,
        width: badge.box.width,
        height: badge.box.height,
      });
      hit.classList.add(DRILL_CLASS);
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
      title.textContent = badge.title;
      hit.appendChild(title);
    }
    return false;
  }

  /** The relationship's group in the labels layer, its secondary graphics. */
  private labelGraphics(element: Element): SVGElement | undefined {
    return (this.elementRegistry.getGraphics(element, true) as SVGElement | undefined) ?? undefined;
  }

  private static isShape(element: Element): element is Shape {
    return "width" in element && "height" in element && "x" in element && "y" in element;
  }

  /** One titled hit per band of `layout` that was cut short; `origin` is the gfx's corner. */
  private static cutBandHits(
    interactionEvents: InteractionEvents,
    gfx: SVGElement,
    layout: TextBands,
    origin: { readonly x: number; readonly y: number },
  ): void {
    for (const band of layout.bands) {
      if (band.fullText === undefined) continue;
      const hit = interactionEvents.createBoxHit(gfx, "all", {
        x: band.box.x - origin.x,
        y: band.box.y - origin.y,
        width: band.box.width,
        height: band.box.height,
      });
      hit.classList.add(CUT_BAND_CLASS);
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
      title.textContent = band.fullText;
      hit.appendChild(title);
    }
  }
}

/** A band's tooltip carries the class that tells it from the element's own hit. */
const CUT_BAND_CLASS = "c4-cut-band";
