import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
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

describe("a sticky's full text", () => {
  it("is no native tooltip on the live canvas, and the exported picture names it", () => {
    expect(document.querySelectorAll(".djs-element title")).toHaveLength(0);
    const svg = new DOMParser().parseFromString(modeler.diagram.saveSVG().svg, "image/svg+xml");
    const titles = [...svg.querySelectorAll("title")].map((title) => title.textContent);
    expect(titles).toEqual(expect.arrayContaining(["Place order", "Pay", "Ship"]));
    expect(svg.querySelector("[data-bmc-description]")).toBeNull();
  });

  it("leaves out the control characters XML forbids, so the picture stays readable", async () => {
    await modeler.importText(orders.replace("text: Pay\n", 'text: "Pa\\u0001y"\n'));
    const svg = new DOMParser().parseFromString(modeler.diagram.saveSVG().svg, "image/svg+xml");
    expect(svg.querySelector("parsererror")).toBeNull();
    expect([...svg.querySelectorAll("title")].map((title) => title.textContent)).toContain("Pay");
  });
});
