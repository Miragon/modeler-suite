import ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Connection, Label, Root, Shape } from "diagram-js/lib/model/Types";

const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const ID_LENGTH = 8;

/** The id prefix of a new element: its value chain type where it has one. */
const PREFIXES: Readonly<Record<string, string>> = {
  step: "step",
  orgUnit: "org",
  sequence: "sequence",
  hierarchy: "hierarchy",
  assignment: "assignment",
};

/**
 * The stock elementFactory with random ids (`step_k3x9q2mf`), probed against the registry: two
 * people editing one document never create the same id, as a counter would.
 */
export default class VcDiagramElementFactory extends ElementFactory {
  static $inject = ["elementRegistry"];

  constructor(private readonly elementRegistry: ElementRegistry) {
    super();
  }

  override create(type: "root", attrs?: Partial<Root>): Root;
  override create(type: "shape", attrs?: Partial<Shape>): Shape;
  override create(type: "connection", attrs?: Partial<Connection>): Connection;
  override create(type: "label", attrs?: Partial<Label>): Label;
  override create(
    type: "root" | "shape" | "connection" | "label",
    attrs?: Partial<Root & Shape & Connection & Label>,
  ): Root | Shape | Connection | Label {
    const withId = attrs?.id ? attrs : { ...attrs, id: this.unusedId(type, attrs) };
    switch (type) {
      case "root":
        return super.create(type, withId);
      case "shape":
        return super.create(type, withId);
      case "connection":
        return super.create(type, withId);
      case "label":
        return super.create(type, withId);
    }
  }

  private unusedId(type: string, attrs: Record<string, unknown> | undefined): string {
    const vcType = attrs?.["vcType"];
    const prefix = (typeof vcType === "string" && PREFIXES[vcType]) || type;
    let id: string;
    do {
      id = `${prefix}_${VcDiagramElementFactory.randomSuffix()}`;
    } while (this.elementRegistry.get(id));
    return id;
  }

  private static randomSuffix(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
    return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("");
  }
}
