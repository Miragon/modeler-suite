import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { createCollaborativeModeler, type CollaborativeDiagram } from "../../src/index.js";
import orders from "./fixtures/orders.bmc?raw";

let modeler: CollaborativeDiagram;
let host: HTMLElement;

beforeEach(async () => {
  modeler = createCollaborativeModeler();
  host = attachedHost();
  modeler.attachTo(host);
  await modeler.importText(orders);
});

afterEach(() => {
  modeler.destroy();
  host.parentElement?.remove();
});

const service = <T>(name: string): T => modeler.diagram.get<T>(name);

describe("colours", () => {
  it("show as one tape across a sticky's top edge, on white paper as every sticky's", () => {
    const graphics = (id: string) => service<ElementRegistry>("elementRegistry").getGraphics(id);
    const fill = (id: string) =>
      graphics(id).querySelector<SVGPathElement>(".djs-visual > path")!.style.fill;
    const tapes = (id: string) =>
      [...graphics(id).querySelectorAll<SVGRectElement>(".bmc-tape")].map(
        (tape) => tape.style.fill,
      );
    expect(fill("order")).toBe(fill("pay"));
    expect(tapes("order")).toHaveLength(1);
    expect(tapes("order")).toEqual(tapes("shoppers"));
    expect(tapes("pay")).toEqual([]);
    expect(graphics("pay").querySelectorAll(".bmc-tape-plain")).toHaveLength(1);
    expect(graphics("order").querySelectorAll(".bmc-tape-plain")).toHaveLength(0);
  });

  it("leans every sticky the same slight way, rising to the right", () => {
    const lean = (id: string) =>
      service<ElementRegistry>("elementRegistry")
        .getGraphics(id)
        .querySelector(".djs-visual")!
        .getAttribute("transform");
    expect(lean("order")).toMatch(/^rotate\(-1 /);
    expect(lean("pay")).toBe(lean("order"));
    expect(lean("shoppers")).toBe(lean("order"));
  });
});
