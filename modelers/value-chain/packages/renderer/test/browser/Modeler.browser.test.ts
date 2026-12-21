import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type { ValueChainDocument } from "@miragon/value-chain-schema-model";
import {
  Modeler,
  isVcConnection,
  isVcElement,
  isVcShape,
  type VcShape,
  Viewer,
} from "../../src/index.js";
import type VcAppend from "../../src/append/VcAppend.js";
import type VcModeling from "../../src/modeling/VcModeling.js";
import "../../src/assets/value-chain.css";

describe("the modeler, integrated", () => {
  const DOC: ValueChainDocument = {
    schemaVersion: 1,
    meta: { name: "Order to Cash" },
    elements: [
      {
        id: "s1",
        elementType: "step",
        name: "Inbound Logistics",
        bounds: { x: 40, y: 80, width: 160, height: 60 },
      },
      {
        id: "s2",
        elementType: "step",
        name: "Operations",
        bounds: { x: 240, y: 80, width: 160, height: 60 },
      },
    ],
    connections: [
      {
        id: "c1",
        connectionType: "sequence",
        source: "s1",
        target: "s2",
        waypoints: [
          { x: 200, y: 110 },
          { x: 240, y: 110 },
        ],
      },
    ],
  };

  describe("Modeler integration", () => {
    let container: HTMLDivElement;
    let modeler: Modeler;

    beforeEach(() => {
      container = document.createElement("div");
      // Explicit pixel size: without it the canvas collapses and getBBox boxes are empty.
      container.style.width = "1024px";
      container.style.height = "768px";
      document.body.appendChild(container);
      modeler = new Modeler({ container });
    });

    afterEach(() => {
      modeler.destroy();
      container.remove();
    });

    function registry(): ElementRegistry {
      return modeler.get<ElementRegistry>("elementRegistry");
    }

    it("imports a document and renders non-empty shapes", () => {
      const warnings = modeler.importDocument(DOC);
      expect(warnings).toEqual([]);

      const step = registry().get("s1") as VcShape;
      expect(isVcShape(step)).toBe(true);

      const gfx = registry().getGraphics(step) as SVGGElement;
      const bbox = gfx.getBBox();
      expect(bbox.width).toBeGreaterThan(0);
      expect(bbox.height).toBeGreaterThan(0);

      expect(isVcConnection(registry().get("c1"))).toBe(true);
    });

    it("round-trips import → export", () => {
      modeler.importDocument(DOC);
      const exported = modeler.exportDocument();

      expect(exported.meta.name).toBe("Order to Cash");
      expect(exported.elements.map((element) => element.id).sort()).toEqual(["s1", "s2"]);
      expect(exported.connections).toHaveLength(1);
      const connection = exported.connections[0]!;
      expect(connection).toMatchObject({ connectionType: "sequence", source: "s1", target: "s2" });

      const s1 = exported.elements.find((element) => element.id === "s1")!;
      expect(s1.bounds).toEqual({ x: 40, y: 80, width: 160, height: 60 });
    });

    it("moves a step undoably and re-crops its connections", () => {
      modeler.importDocument(DOC);
      const modeling = modeler.get<Modeling>("modeling");
      const step = registry().get("s2") as Shape;

      modeling.moveShape(step, { x: 100, y: 50 });
      expect(step.x).toBe(340);

      const connection = registry().get("c1");
      if (!isVcConnection(connection)) {
        throw new Error("c1 must be a connection");
      }
      expect(connection.waypoints.length).toBeGreaterThanOrEqual(2);

      // endpoints must be cropped to the chevron contours, never the shape mids —
      // an endpoint at the mid hides the arrowhead behind the shape (regression)
      const first = connection.waypoints[0]!;
      const last = connection.waypoints[connection.waypoints.length - 1]!;
      const s1 = registry().get("s1") as Shape;
      const midS1 = { x: s1.x + s1.width / 2, y: s1.y + s1.height / 2 };
      const midS2 = { x: step.x + step.width / 2, y: step.y + step.height / 2 };
      expect(Math.hypot(first.x - midS1.x, first.y - midS1.y)).toBeGreaterThan(10);
      expect(Math.hypot(last.x - midS2.x, last.y - midS2.y)).toBeGreaterThan(10);

      modeler.undo();
      expect((registry().get("s2") as Shape).x).toBe(240);
      modeler.redo();
      expect((registry().get("s2") as Shape).x).toBe(340);
    });

    it("appends steps with typed connections via auto-place", () => {
      modeler.importDocument(DOC);
      const append = modeler.get<VcAppend>("vcAppend");
      const source = registry().get("s2") as VcShape;

      const sequenceStep = append.append(source, "sequence");
      expect(sequenceStep.x).toBeGreaterThan(source.x);

      const hierarchyStep = append.append(source, "hierarchy");
      expect(hierarchyStep.y).toBeGreaterThan(source.y + source.height);

      const types = (source.outgoing ?? [])
        .filter(isVcConnection)
        .map((connection) => connection.vcType)
        .sort();
      expect(types).toEqual(["hierarchy", "sequence"]);

      // one undo removes shape + connection together
      modeler.undo();
      modeler.undo();
      expect(registry().getAll().filter(isVcElement)).toHaveLength(3);
    });

    it("updates labels through the command stack", () => {
      modeler.importDocument(DOC);
      const vcModeling = modeler.get<VcModeling>("vcModeling");
      const step = registry().get("s1") as VcShape;

      vcModeling.updateLabel(step, "Beschaffung");
      expect(step.vcLabel).toBe("Beschaffung");
      modeler.undo();
      expect(step.vcLabel).toBe("Inbound Logistics");
    });

    it("rejects duplicate connections of the same type via rules", () => {
      modeler.importDocument(DOC);
      const rules = modeler.get<{ allowed(action: string, context: unknown): unknown }>("rules");
      const source = registry().get("s1");
      const target = registry().get("s2");

      expect(rules.allowed("connection.create", { source, target })).toBe(false);
      expect(rules.allowed("connection.create", { source: target, target: source })).toMatchObject({
        vcType: "sequence",
      });
    });
  });
});

describe("the viewer and the modeler, regressions", () => {
  const DOC: ValueChainDocument = {
    schemaVersion: 1,
    meta: { name: "Chain A" },
    elements: [
      {
        // deliberately a diagram-js style generated id — must not collide with new elements
        id: "shape_1",
        elementType: "step",
        name: "Step one",
        bounds: { x: 40, y: 80, width: 160, height: 60 },
      },
    ],
    connections: [],
  };

  function createHost(): HTMLDivElement {
    const host = document.createElement("div");
    host.style.width = "1024px";
    host.style.height = "768px";
    document.body.appendChild(host);
    return host;
  }

  describe("read-only Viewer (regression: no commandStack in DI)", () => {
    let host: HTMLDivElement;
    let viewer: Viewer;

    beforeEach(() => {
      host = createHost();
      viewer = new Viewer({ container: host });
    });

    afterEach(() => {
      viewer.destroy();
      host.remove();
    });

    it("imports, exports and clears without a command stack", () => {
      expect(() => viewer.importDocument(DOC)).not.toThrow();
      expect(viewer.exportDocument().elements).toHaveLength(1);
      expect(() => viewer.clear()).not.toThrow();
      expect(viewer.exportDocument().elements).toHaveLength(0);
    });
  });

  describe("canvas look (guide §4, §10.1)", () => {
    let host: HTMLDivElement;
    let viewer: Viewer;

    beforeEach(() => {
      host = createHost();
      viewer = new Viewer({ container: host });
    });

    afterEach(() => {
      viewer.destroy();
      host.remove();
    });

    it("exports labels in Geist and contours in the light text role on the plot fill", () => {
      viewer.importDocument({
        ...DOC,
        elements: [
          ...DOC.elements,
          {
            id: "org",
            elementType: "orgUnit",
            name: "Sales",
            bounds: { x: 40, y: 200, width: 130, height: 60 },
          },
        ],
        connections: [
          {
            id: "assign",
            connectionType: "assignment",
            source: "shape_1",
            target: "org",
            waypoints: [
              { x: 120, y: 140 },
              { x: 105, y: 200 },
            ],
          },
        ],
      });
      const exported = new DOMParser().parseFromString(viewer.saveSVG().svg, "image/svg+xml");
      const labels = [...exported.querySelectorAll("text")];
      expect(labels.map((label) => label.getAttribute("style"))).toEqual([
        expect.stringMatching(/font-family: "Geist Variable", Geist, ui-sans-serif/),
        expect.stringMatching(/font-family: "Geist Variable", Geist, ui-sans-serif/),
      ]);
      const visuals = [...exported.querySelectorAll(".djs-visual > path, .djs-visual > polyline")];
      expect(visuals).toHaveLength(3);
      for (const visual of visuals) {
        expect(visual.getAttribute("style") ?? "").toMatch(/stroke: rgb\(29, 29, 29\)/);
      }
      expect(labels[0]!.getAttribute("style")).toMatch(/fill: rgb\(29, 29, 29\)/);
      for (const contour of exported.querySelectorAll(".djs-shape > .djs-visual > path")) {
        expect(contour.getAttribute("style")).toMatch(/fill: rgb\(255, 255, 255\)/);
      }
    });
  });

  describe("Modeler regressions", () => {
    let host: HTMLDivElement;
    let modeler: Modeler;

    beforeEach(() => {
      host = createHost();
      modeler = new Modeler({ container: host });
    });

    afterEach(() => {
      modeler.destroy();
      host.remove();
    });

    it("creates collision-free ids after importing diagram-js style ids", () => {
      modeler.importDocument(DOC);
      const registry = modeler.get<ElementRegistry>("elementRegistry");
      const source = registry.get("shape_1") as VcShape;

      const appended = modeler.get<VcAppend>("vcAppend").append(source, "sequence");
      expect(appended.id).not.toBe("shape_1");
      expect(registry.getAll().filter((element) => element.id === appended.id)).toHaveLength(1);
    });

    it("exports a standalone SVG with a finite viewBox", () => {
      modeler.importDocument(DOC);
      const { svg } = modeler.saveSVG();
      expect(svg).not.toContain("NaN");
      const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1]?.split(" ").map(Number) ?? [];
      expect(viewBox).toHaveLength(4);
      expect(viewBox.every(Number.isFinite)).toBe(true);
    });

    it("forgets the previous document name after clear()", () => {
      modeler.importDocument(DOC);
      expect(modeler.exportDocument().meta.name).toBe("Chain A");
      modeler.clear();
      expect(modeler.exportDocument().meta.name).toBe("Untitled value chain");
    });

    it("rejects a document using the reserved root id before touching the canvas", () => {
      modeler.importDocument(DOC);
      const reserved: ValueChainDocument = {
        ...DOC,
        meta: { name: "Reserved" },
        elements: [
          ...DOC.elements,
          {
            id: "vc-root",
            elementType: "step",
            name: "Bad",
            bounds: { x: 0, y: 0, width: 100, height: 50 },
          },
        ],
      };
      expect(() => modeler.importDocument(reserved)).toThrow(/reserved/);
      expect(modeler.exportDocument()).toEqual(DOC);
    });

    it("rejects ids of diagram-js roots before touching the canvas", () => {
      modeler.importDocument(DOC);
      const engine: ValueChainDocument = {
        ...DOC,
        elements: [{ ...DOC.elements[0]!, id: "__implicitroot_1" }],
      };
      expect(() => modeler.importDocument(engine)).toThrow(/reserved/);
      expect(modeler.exportDocument()).toEqual(DOC);
    });
  });

  describe("sub-step arrangement (row vs column)", () => {
    let host: HTMLDivElement;
    let modeler: Modeler;

    beforeEach(() => {
      host = createHost();
      modeler = new Modeler({ container: host });
      modeler.importDocument({
        schemaVersion: 1,
        meta: { name: "arrangement" },
        elements: [
          {
            id: "parent",
            elementType: "step",
            name: "Parent",
            bounds: { x: 100, y: 60, width: 420, height: 70 },
          },
        ],
        connections: [],
      });
    });

    afterEach(() => {
      modeler.destroy();
      host.remove();
    });

    it("grows a row to the right once the first child sits under the parent", () => {
      const registry = modeler.get<ElementRegistry>("elementRegistry");
      const append = modeler.get<VcAppend>("vcAppend");
      const modeling = modeler.get<{ moveShape(s: unknown, d: unknown): void }>("modeling");
      const parent = registry.get("parent") as VcShape;

      const first = append.append(parent, "hierarchy");
      // drag the first child under the parent's span → row mode
      modeling.moveShape(first, { x: parent.x + 60 - first.x, y: 0 });

      const second = append.append(parent, "hierarchy");
      expect(second.y).toBe(first.y);
      expect(second.x).toBeGreaterThan(first.x + first.width);

      // every row edge exits at the parent's bottom center and drops into the child top
      const parentMidX = parent.x + parent.width / 2;
      for (const connection of parent.outgoing ?? []) {
        const waypoints = (connection as { waypoints: { x: number; y: number }[] }).waypoints;
        expect(waypoints[0]!.x).toBe(parentMidX);
        const last = waypoints[waypoints.length - 1]!;
        const beforeLast = waypoints[waypoints.length - 2]!;
        expect(last.x).toBe(beforeLast.x);
      }
    });

    it("keeps growing the column when children are stacked (narrow parent)", () => {
      const registry = modeler.get<ElementRegistry>("elementRegistry");
      const append = modeler.get<VcAppend>("vcAppend");
      const modeling = modeler.get<{ resizeShape(s: unknown, b: unknown): void }>("modeling");
      const parent = registry.get("parent") as VcShape;
      // narrow parent: the default indent places the first child outside the drop span
      modeling.resizeShape(parent, { x: parent.x, y: parent.y, width: 160, height: 60 });

      const first = append.append(parent, "hierarchy");
      const second = append.append(parent, "hierarchy");
      expect(second.x).toBe(first.x);
      expect(second.y).toBeGreaterThan(first.y + first.height);
    });

    it("offers align and distribute entries for multi-selections", () => {
      const registry = modeler.get<ElementRegistry>("elementRegistry");
      const append = modeler.get<VcAppend>("vcAppend");
      const parent = registry.get("parent") as VcShape;
      const a = append.append(parent, "hierarchy");
      const b = append.append(parent, "hierarchy");

      const provider = modeler.get<{
        getPopupMenuEntries(target: unknown): Record<string, { action: () => void }>;
      }>("vcAlignMenuProvider");

      const two = provider.getPopupMenuEntries([a, b]);
      expect(Object.keys(two)).toContain("align-left");
      expect(Object.keys(two)).not.toContain("distribute-horizontally");

      const three = provider.getPopupMenuEntries([parent, a, b]);
      expect(Object.keys(three)).toContain("distribute-horizontally");

      // aligning actually moves the shapes
      two["align-top"]!.action();
      expect(a.y).toBe(b.y);
    });
  });

  describe("hierarchy group re-layout consistency", () => {
    let host: HTMLDivElement;
    let modeler: Modeler;

    beforeEach(() => {
      host = createHost();
      modeler = new Modeler({ container: host });
      modeler.importDocument({
        schemaVersion: 1,
        meta: { name: "group" },
        elements: [
          {
            id: "parent",
            elementType: "step",
            name: "Parent",
            bounds: { x: 100, y: 60, width: 480, height: 70 },
          },
        ],
        connections: [],
      });
    });

    afterEach(() => {
      modeler.destroy();
      host.remove();
    });

    /** 'top' = row notation (vertical entry), 'left' = column rake (horizontal arm). */
    function entrySides(parent: VcShape): string[] {
      return (parent.outgoing ?? [])
        .filter((connection) => isVcConnection(connection) && connection.vcType === "hierarchy")
        .map((connection) => {
          const waypoints = (connection as { waypoints: { x: number; y: number }[] }).waypoints;
          const last = waypoints[waypoints.length - 1]!;
          const beforeLast = waypoints[waypoints.length - 2]!;
          return last.x === beforeLast.x ? "top" : "left";
        });
    }

    function exitXs(parent: VcShape): number[] {
      return (parent.outgoing ?? [])
        .filter((connection) => isVcConnection(connection) && connection.vcType === "hierarchy")
        .map((connection) => (connection as { waypoints: { x: number }[] }).waypoints[0]!.x);
    }

    it("re-routes all siblings when the arrangement flips", () => {
      const registry = modeler.get<ElementRegistry>("elementRegistry");
      const append = modeler.get<VcAppend>("vcAppend");
      const modeling = modeler.get<{ moveShape(s: unknown, d: unknown): void }>("modeling");
      const parent = registry.get("parent") as VcShape;
      const parentMidX = parent.x + parent.width / 2;

      const a = append.append(parent, "hierarchy");
      const b = append.append(parent, "hierarchy");
      // row: both children are entered from the top
      expect(entrySides(parent)).toEqual(["top", "top"]);
      expect(exitXs(parent)).toEqual([parentMidX, parentMidX]);

      // misalign one child → the whole group flips to the rake, including the sibling
      modeling.moveShape(b, { x: 0, y: 120 });
      expect(entrySides(parent)).toEqual(["left", "left"]);
      // exit stays at the parent's bottom center in both notations
      expect(exitXs(parent)).toEqual([parentMidX, parentMidX]);

      // re-align → the whole group flips back to drops
      modeling.moveShape(b, { x: 0, y: -120 });
      expect(entrySides(parent)).toEqual(["top", "top"]);

      // arrangement flip participates in undo as part of the move
      modeler.undo();
      expect(entrySides(parent)).toEqual(["left", "left"]);
      void a;
    });
  });
});
