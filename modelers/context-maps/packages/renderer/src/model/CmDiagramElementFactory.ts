import ElementFactory from "diagram-js/lib/core/ElementFactory";
import type { Connection, Label, Root, Shape } from "diagram-js/lib/model/Types";
import { newId } from "@miragon/context-maps-schema-model";

/**
 * Random model-style ids: diagram-js's session counter restarts on a reload and would hand out an
 * id an imported element already has, so the create would fail.
 */
export default class CmDiagramElementFactory extends ElementFactory {
  override create(type: "root", attrs?: Partial<Root>): Root;
  override create(type: "shape", attrs?: Partial<Shape>): Shape;
  override create(type: "connection", attrs?: Partial<Connection>): Connection;
  override create(type: "label", attrs?: Partial<Label>): Label;
  override create(
    type: "root" | "shape" | "connection" | "label",
    attrs?: Partial<Root | Shape | Connection | Label>,
  ): Root | Shape | Connection | Label {
    if (!attrs?.id && (type === "shape" || type === "connection")) {
      attrs = { ...attrs, id: newId(type === "shape" ? "ctx" : "rel") };
    }
    return super.create(type as "shape", attrs as Partial<Shape>);
  }
}
