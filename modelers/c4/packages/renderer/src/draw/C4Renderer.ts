import BaseRenderer from "diagram-js/lib/draw/BaseRenderer";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ConnectionLike, ElementLike, ShapeLike } from "diagram-js/lib/model/Types";
import type { Box, Point } from "@miragon/c4-schema-model";
import { c4ReferenceOf, type SceneRelationship } from "../model/index.js";
import { Colour } from "./colour.js";
import { ItemDrawing } from "./drawItems.js";
import { LinePath } from "./lines.js";
import type RelationshipLabels from "./RelationshipLabels.js";
import type SceneLookup from "./SceneLookup.js";
import { ShapeGeometry } from "./shapes.js";
import { Paints, ROLE_LIGHT, type FillRole, type Paint } from "./styles.js";
import { Svg } from "./svg.js";

/** Above diagram-js's default renderer (1000). */
const RENDER_PRIORITY = 1500;
const TEXT_CONTRAST = 4.5;

/**
 * Draws every element that carries a C4 reference from the current scene (SPEC 6): element shapes
 * and previews, boundaries and relationships, whose labels go into the labels layer
 * (`RelationshipLabels`). The group frames and the title are no diagram-js elements; `C4Layers`
 * draws them.
 */
export default class C4Renderer extends BaseRenderer {
  static $inject = ["eventBus", "c4SceneLookup", "c4RelationshipLabels"];

  constructor(
    eventBus: EventBus,
    private readonly lookup: SceneLookup,
    private readonly labels: RelationshipLabels,
  ) {
    super(eventBus, RENDER_PRIORITY);
  }

  override canRender(element: ElementLike): boolean {
    return c4ReferenceOf(element) !== undefined;
  }

  override drawShape(visuals: SVGElement, shape: ShapeLike): SVGElement {
    new Svg(visuals).clearChildren();
    if (c4ReferenceOf(shape)?.role === "boundary") {
      const boundary = this.lookup.boundary(shape);
      return boundary
        ? new ItemDrawing(visuals).boundary(boundary)
        : new ItemDrawing(visuals).placeholder(shape);
    }
    const element = this.lookup.element(shape);
    return element
      ? new ItemDrawing(visuals).element(element)
      : new ItemDrawing(visuals).placeholder(shape);
  }

  override drawConnection(visuals: SVGElement, connection: ConnectionLike): SVGElement {
    new Svg(visuals).clearChildren();
    if (C4Renderer.#isRelationshipPreview(connection)) {
      return new ItemDrawing(visuals).relationshipPreview(connection.waypoints ?? []);
    }
    const relationship = this.lookup.relationship(connection);
    return new ItemDrawing(visuals).relationship(relationship, connection.waypoints ?? [], {
      ground: relationship && this.labelGround(relationship),
      visuals: this.labels.visual(connection) ?? visuals,
    });
  }

  /**
   * What lies behind the label (guide §10.1, Label-Halo): the innermost filled boundary under it,
   * else the canvas's ground. The plot white where the label's text would lose 4.5:1 there, since
   * the style resolver tunes a self-set text colour on white.
   */
  private labelGround(relationship: SceneRelationship): Paint<FillRole> {
    const centre = {
      x: relationship.labelBox.x + relationship.labelBox.width / 2,
      y: relationship.labelBox.y + relationship.labelBox.height / 2,
    };
    const filled = (this.lookup.scene()?.boundaries ?? [])
      .filter(
        (boundary) =>
          boundary.style.fill !== undefined && C4Renderer.contains(boundary.box, centre),
      )
      .sort((left, right) => right.depth - left.depth)[0];
    const behind: Paint<FillRole> =
      filled?.style.fill === undefined
        ? { role: "cd-c-fill-grund" }
        : { colour: filled.style.fill };
    const texts =
      relationship.style.text === undefined
        ? [ROLE_LIGHT["cd-c-fill-text"].value, ROLE_LIGHT["cd-c-fill-text-leise"].value]
        : [relationship.style.text];
    const readable = texts.every(
      (text) => (new Colour(text).contrastWith(Paints.valueOf(behind)) ?? 0) >= TEXT_CONTRAST,
    );
    return readable ? behind : { role: "cd-c-fill-plot" };
  }

  /** The drawn outline, where connections dock (SPEC 5.7). */
  override getShapePath(shape: ShapeLike): string {
    const element =
      c4ReferenceOf(shape)?.role === "boundary" ? undefined : this.lookup.element(shape);
    if (element) return ShapeGeometry.ofShape(element.shape).outlinePath(element.box);
    return ShapeGeometry.rectanglePath({
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
    });
  }

  override getConnectionPath(connection: ConnectionLike): string {
    return new LinePath(connection.waypoints ?? []).polyline();
  }

  static #isRelationshipPreview(element: unknown): boolean {
    return c4ReferenceOf(element)?.role === "relationshipPreview";
  }

  private static contains(box: Box, point: Point): boolean {
    return (
      point.x >= box.x &&
      point.y >= box.y &&
      point.x <= box.x + box.width &&
      point.y <= box.y + box.height
    );
  }
}
