import { serializeDocument, validateDocument } from "../serialize.js";
import type { Bounds, ChainConnection, DiagramElement, ValueChainDocument } from "../types.js";

/** Porter's value chain, the example of every host, and how a file takes it in. */
export class PorterExample {
  readonly #documentText: string;

  /** `documentText` is the text of the file the example goes into. */
  constructor(documentText: string) {
    this.#documentText = documentText;
  }

  static #step(id: string, name: string, bounds: Bounds) {
    return { id, elementType: "step", name, bounds } as const;
  }

  static #link(
    connection: Omit<ChainConnection, "waypoints">,
    ...points: readonly (readonly [number, number])[]
  ): ChainConnection {
    return { ...connection, waypoints: points.map(([x, y]) => ({ x, y })) };
  }

  static readonly #ELEMENTS: readonly DiagramElement[] = [
    PorterExample.#step("step-inbound", "Inbound Logistics", {
      x: 60,
      y: 120,
      width: 170,
      height: 64,
    }),
    PorterExample.#step("step-operations", "Operations", {
      x: 270,
      y: 120,
      width: 170,
      height: 64,
    }),
    PorterExample.#step("step-outbound", "Outbound Logistics", {
      x: 480,
      y: 120,
      width: 170,
      height: 64,
    }),
    PorterExample.#step("step-marketing", "Marketing & Sales", {
      x: 690,
      y: 120,
      width: 170,
      height: 64,
    }),
    {
      ...PorterExample.#step("step-service", "Service", { x: 900, y: 120, width: 150, height: 64 }),
      color: "#335DE5",
    },
    PorterExample.#step("step-assembly", "Assembly", { x: 380, y: 229, width: 160, height: 60 }),
    PorterExample.#step("step-testing", "Testing", { x: 380, y: 319, width: 160, height: 60 }),
    {
      id: "org-development",
      elementType: "orgUnit",
      name: "Entwicklung",
      bounds: { x: 395, y: 424, width: 130, height: 60 },
    },
  ];

  static readonly #CONNECTIONS: readonly ChainConnection[] = [
    PorterExample.#link(
      {
        id: "seq-1",
        connectionType: "sequence",
        source: "step-inbound",
        target: "step-operations",
      },
      [230, 152],
      [302, 152],
    ),
    PorterExample.#link(
      {
        id: "seq-2",
        connectionType: "sequence",
        source: "step-operations",
        target: "step-outbound",
      },
      [440, 152],
      [512, 152],
    ),
    PorterExample.#link(
      {
        id: "seq-3",
        connectionType: "sequence",
        source: "step-outbound",
        target: "step-marketing",
      },
      [650, 152],
      [722, 152],
    ),
    PorterExample.#link(
      { id: "seq-4", connectionType: "sequence", source: "step-marketing", target: "step-service" },
      [860, 152],
      [932, 152],
    ),
    PorterExample.#link(
      {
        id: "hier-1",
        connectionType: "hierarchy",
        source: "step-operations",
        target: "step-assembly",
      },
      [355, 184],
      [355, 259],
      [410, 259],
    ),
    PorterExample.#link(
      {
        id: "hier-2",
        connectionType: "hierarchy",
        source: "step-operations",
        target: "step-testing",
      },
      [355, 184],
      [355, 349],
      [410, 349],
    ),
    PorterExample.#link(
      {
        id: "assign-1",
        connectionType: "assignment",
        source: "step-testing",
        target: "org-development",
      },
      [460, 379],
      [460, 424],
    ),
  ];

  /** Porter's value chain; `example/porter.vc.json` holds the same text, a test keeps them equal. */
  static readonly #DOCUMENT: ValueChainDocument = {
    schemaVersion: 1,
    meta: { name: "Porter Value Chain" },
    elements: PorterExample.#ELEMENTS,
    connections: PorterExample.#CONNECTIONS,
  };

  /** The example's text, canonical. */
  static readonly text = serializeDocument(PorterExample.#DOCUMENT);

  /**
   * The text with the example inserted, as "Insert example" writes it: what the file holds stays,
   * so it needs no confirmation (guide §13.5); a file that is no empty diagram comes back as it is.
   */
  withExampleInserted(): string {
    const documentText = this.#documentText;
    if (documentText.trim() === "") {
      return PorterExample.text;
    }
    let current;
    try {
      current = validateDocument(JSON.parse(documentText) as unknown);
    } catch {
      return documentText;
    }
    if (current.elements.length > 0 || current.connections.length > 0) {
      return documentText;
    }
    return serializeDocument({
      ...current,
      elements: PorterExample.#ELEMENTS,
      connections: PorterExample.#CONNECTIONS,
    });
  }
}
