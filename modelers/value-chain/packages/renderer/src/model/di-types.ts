import type { Connection, Shape } from "diagram-js/lib/model/Types";
import type {
  ChainConnection,
  ConnectionType,
  DiagramElement,
} from "@miragon/value-chain-schema-model";

export type VcShapeType = "step" | "orgUnit";

/** The editable truth as flat properties; `businessObject` is only the import's snapshot. */
export interface VcShape extends Shape {
  vcType: VcShapeType;
  vcLabel: string;
  color?: string;
  link?: string;
  businessObject?: DiagramElement;
}

export interface VcConnection extends Connection {
  vcType: ConnectionType;
  businessObject?: ChainConnection;
}

export function isVcShape(element: unknown): element is VcShape {
  if (typeof element !== "object" || element === null) return false;
  const type: unknown = Reflect.get(element, "vcType");
  return type === "step" || type === "orgUnit";
}

export function isStep(element: unknown): element is VcShape & { vcType: "step" } {
  return (
    typeof element === "object" && element !== null && Reflect.get(element, "vcType") === "step"
  );
}

export function isOrgUnit(element: unknown): element is VcShape & { vcType: "orgUnit" } {
  return (
    typeof element === "object" && element !== null && Reflect.get(element, "vcType") === "orgUnit"
  );
}

export function isVcConnection(element: unknown): element is VcConnection {
  if (typeof element !== "object" || element === null) return false;
  const type: unknown = Reflect.get(element, "vcType");
  return (
    (type === "sequence" || type === "hierarchy" || type === "assignment") && "waypoints" in element
  );
}

export function isVcElement(element: unknown): element is VcShape | VcConnection {
  return isVcShape(element) || isVcConnection(element);
}
