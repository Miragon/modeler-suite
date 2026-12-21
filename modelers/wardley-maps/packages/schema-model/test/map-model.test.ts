import { describe, it, expect } from "vitest";
import {
  MapModel,
  createEmptyMap,
  type ComponentElement,
  type PipelineElement,
  type WardleyMap,
} from "../src/index.js";

function mapWith(...elements: WardleyMap["elements"]): MapModel {
  return MapModel.of({ ...createEmptyMap("T"), elements });
}

const comp: ComponentElement = {
  id: "cmp_x",
  elementType: "component",
  label: "X",
  position: { visibility: 0.5, evolution: 0.3 },
};

const pipe: PipelineElement = {
  id: "pipe_1",
  elementType: "pipeline",
  label: "P",
  position: { visibility: 0.7, evolution: 0.5 },
  evolutionStart: 0.2,
  evolutionEnd: 0.6,
  childIds: [],
};

describe("MapModel", () => {
  it("element finds an element by id", () => {
    expect(mapWith(comp).element("cmp_x")).toBe(comp);
    expect(mapWith(comp).element("cmp_y")).toBeUndefined();
  });

  it("withEvolution sets the movement immutably", () => {
    const before = mapWith(comp);
    const after = before.withEvolution("cmp_x", 0.8, { method: "buy" });
    expect(before.document.elements[0]).toBe(comp);
    const x = after.element("cmp_x");
    expect(x?.elementType === "component" && x.movement).toEqual({
      targetEvolution: 0.8,
      method: "buy",
    });
  });

  it("withEvolution rejects values outside [0,1] and moves only forward", () => {
    expect(() => mapWith(comp).withEvolution("cmp_x", 1.4)).toThrow();
    expect(() => mapWith(comp).withEvolution("cmp_x", 0.2)).toThrow();
  });

  it("withoutMovement removes the movement", () => {
    const evolved = mapWith(comp).withEvolution("cmp_x", 0.8);
    const x = evolved.withoutMovement("cmp_x").element("cmp_x");
    expect(x?.elementType === "component" && x.movement).toBeUndefined();
  });

  it("withMethod sets and removes the method", () => {
    const set = mapWith(comp).withMethod("cmp_x", "outsource");
    const x = set.element("cmp_x");
    expect(x?.elementType === "component" && x.decorators?.method).toBe("outsource");
    const y = set.withMethod("cmp_x", undefined).element("cmp_x");
    expect(y?.elementType === "component" && y.decorators).toBeUndefined();
  });

  it("withInertia toggles, or sets the value it is given", () => {
    const on = mapWith(comp).withInertia("cmp_x");
    const x = on.element("cmp_x");
    expect(x?.elementType === "component" && x.decorators?.inertia).toBe(true);
    const y = on.withInertia("cmp_x").element("cmp_x");
    expect(y?.elementType === "component" && y.decorators).toBeUndefined();
    const z = on.withInertia("cmp_x", true).element("cmp_x");
    expect(z?.elementType === "component" && z.decorators?.inertia).toBe(true);
  });

  it("throws for an element it does not know", () => {
    expect(() => mapWith(comp).withInertia("cmp_missing")).toThrow(/not found/);
  });

  it("withPipelineRange validates the range", () => {
    const p = mapWith(pipe).withPipelineRange("pipe_1", 0.1, 0.9).element("pipe_1");
    expect(p?.elementType === "pipeline" && p.evolutionEnd).toBe(0.9);
    expect(() => mapWith(pipe).withPipelineRange("pipe_1", 0.9, 0.1)).toThrow();
  });

  describe("pipeline membership", () => {
    it("withComponentInPipeline sets pipelineId, inherits visibility and maintains childIds", () => {
      const out = mapWith(pipe, comp).withComponentInPipeline("cmp_x", "pipe_1");
      const c = out.element("cmp_x");
      expect(c?.elementType === "component" && c.pipelineId).toBe("pipe_1");
      expect(c?.position.visibility).toBe(0.7);
      const p = out.element("pipe_1");
      expect(p?.elementType === "pipeline" && p.childIds).toEqual(["cmp_x"]);
    });

    it("withComponentOutOfPipeline clears the membership including childIds", () => {
      const out = mapWith(pipe, comp)
        .withComponentInPipeline("cmp_x", "pipe_1")
        .withComponentOutOfPipeline("cmp_x");
      const c = out.element("cmp_x");
      expect(c?.elementType === "component" && c.pipelineId).toBeUndefined();
      const p = out.element("pipe_1");
      expect(p?.elementType === "pipeline" && p.childIds).toEqual([]);
    });

    it("withPipelineRangeOfMembers derives the range from the members' evolution", () => {
      const child2: ComponentElement = {
        id: "cmp_y",
        elementType: "component",
        label: "Y",
        position: { visibility: 0.7, evolution: 0.85 },
      };
      const out = mapWith(pipe, comp, child2)
        .withComponentInPipeline("cmp_x", "pipe_1")
        .withComponentInPipeline("cmp_y", "pipe_1")
        .withPipelineRangeOfMembers("pipe_1");
      const p = out.element("pipe_1");
      expect(p?.elementType === "pipeline" && p.evolutionStart).toBe(0.3);
      expect(p?.elementType === "pipeline" && p.evolutionEnd).toBe(0.85);
    });
  });
});
