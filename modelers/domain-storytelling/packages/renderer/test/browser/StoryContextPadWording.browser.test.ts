import "../../src/style/domain-storytelling.css";

import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { mounts } from "./support/mount.js";
import { clickOn } from "./support/pointer.js";
import { FIRST_ACTIVITY, MOVIEGOER } from "./support/stories.js";

function select(modeler: CollaborativeDomainStoryModeler, ...ids: string[]): HTMLElement {
  const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
  modeler.diagram.get<Selection>("selection").select(ids.map((id) => registry.get(id)!));
  return modeler.diagram.container.querySelector<HTMLElement>(".djs-context-pad.open")!;
}

function titleOf(pad: HTMLElement, action: string): string | null | undefined {
  return pad.querySelector(`[data-action="${action}"]`)?.getAttribute("title");
}

describe("the context pad", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("says Delete, as the other modelers do, for one element, a group and several", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(titleOf(select(modeler, MOVIEGOER), "delete")).toBe("Delete");
    expect(titleOf(select(modeler, FIRST_ACTIVITY), "delete")).toBe("Delete");
    expect(titleOf(select(modeler, MOVIEGOER, "shape_seats"), "delete")).toBe("Delete");
    expect(titleOf(select(modeler, "shape_box_office"), "deleteGroup")).toBe(
      "Delete group, keep members",
    );
  });

  it("deletes with the renamed entry", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    clickOn(select(modeler, MOVIEGOER).querySelector('[data-action="delete"]')!);
    expect(modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER)).toBeUndefined();
  });

  it("is one opaque island of 28px entries, three per row (guide §8)", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const pad = select(modeler, MOVIEGOER);
    const island = getComputedStyle(pad);
    expect(island.backgroundColor).toMatch(/^rgb\(/);
    expect(island.borderTopWidth).toBe("1px");
    expect(island.boxShadow).not.toBe("none");

    const boxes = [...pad.querySelectorAll(".entry")].map((entry) => entry.getBoundingClientRect());
    expect(boxes.length).toBeGreaterThan(3);
    for (const box of boxes) expect([box.width, box.height]).toEqual([28, 28]);
    expect(new Set(boxes.slice(0, 3).map((box) => box.top)).size).toBe(1);
    expect(boxes[3]!.top).toBe(boxes[0]!.top + 30);
  });
});
