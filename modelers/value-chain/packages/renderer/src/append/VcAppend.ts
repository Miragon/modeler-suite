import type AutoPlace from "diagram-js/lib/features/auto-place/AutoPlace";
import type Create from "diagram-js/lib/features/create/Create";
import type { Shape } from "diagram-js/lib/model/Types";
import type { ConnectionType } from "@miragon/value-chain-schema-model";
import type { VcElementFactory } from "../model/index.js";
import type { VcConnect } from "../connect/index.js";
import type { VcShape } from "../model/index.js";

/** Append as in bpmn.io: a click auto-places, a drag shows a preview; `assignment` adds an org unit. */
export default class VcAppend {
  static $inject = ["autoPlace", "create", "vcElementFactory", "vcConnect"];

  constructor(
    private readonly autoPlace: AutoPlace,
    private readonly create: Create,
    private readonly factory: VcElementFactory,
    private readonly vcConnect: VcConnect,
  ) {}

  append(source: VcShape, type: ConnectionType): Shape {
    return this.vcConnect.appendAs(
      type,
      () =>
        this.autoPlace.append(source as Shape, this.createShape(type) as Shape, {
          connection: { vcType: type },
        }) as Shape,
    );
  }

  startAppendDrag(event: Event, source: VcShape, type: ConnectionType): void {
    this.vcConnect.expectDragOf(type);
    this.create.start(event as MouseEvent, this.createShape(type) as Shape, {
      source: source as Shape,
    });
  }

  private createShape(type: ConnectionType): VcShape {
    return type === "assignment" ? this.factory.createNewOrgUnit() : this.factory.createNewStep();
  }
}
