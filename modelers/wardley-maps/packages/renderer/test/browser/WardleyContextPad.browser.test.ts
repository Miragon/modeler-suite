// The stylesheet places the pad, so layout matches production.
import "../../src/assets/wardley.css";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import { Modeler } from "../../src/index.js";
import { EVOLVED_TEA_SHOP, box, findByLabel, intersects, partsOf } from "./support/drawn-parts.js";

let container: HTMLElement;
let modeler: Modeler;
let registry: ElementRegistry;

beforeEach(() => {
  container = document.createElement("div");
  container.style.width = "1280px";
  container.style.height = "860px";
  document.body.appendChild(container);
  modeler = new Modeler({ container });
  registry = modeler.get<ElementRegistry>("elementRegistry");
});

afterEach(() => {
  modeler.destroy();
  container.remove();
});

const TEA_SHOP = EVOLVED_TEA_SHOP;

function parts(label: string) {
  return partsOf(registry, label);
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

describe("context pad", () => {
  it("relies on the private ContextPad#_getTargetBounds hook", () => {
    expect(
      typeof (ContextPad.prototype as unknown as Record<string, unknown>)["_getTargetBounds"],
    ).toBe("function");
  });

  it("sits next to the node and its own label, not next to the evolve target", async () => {
    await modeler.importDSL(TEA_SHOP);
    // The pad has a fixed screen size; at 100 % the Kettle evolve leaves room for it.
    modeler.get<Canvas>("canvas").zoom(1);
    modeler.get<Selection>("selection").select(findByLabel(registry, "Kettle"));
    await nextFrame();
    await nextFrame();
    const entry = container.querySelector(".djs-context-pad .entry");
    expect(entry).not.toBeNull();
    const { name, target } = parts("Kettle");
    const entryLeft = entry!.getBoundingClientRect().left;
    expect(entryLeft).toBeGreaterThanOrEqual(box(name).right - 1);
    expect(entryLeft - box(name).right).toBeLessThan(80);
    expect(entryLeft).toBeLessThan(box(target!).left);
    const pad = container.querySelector(".djs-context-pad")!;
    expect(intersects(box(pad), box(target!))).toBe(false);
  });

  it("clears a short evolve instead of covering its target handle", async () => {
    await modeler.importDSL(`title Short
component Online Ordering [0.8, 0.55]
evolve Online Ordering 0.6`);
    modeler.get<Selection>("selection").select(findByLabel(registry, "Online Ordering"));
    await nextFrame();
    await nextFrame();
    const pad = container.querySelector(".djs-context-pad")!;
    const { target, targetLabel } = parts("Online Ordering");
    expect(intersects(box(pad), box(target!))).toBe(false);
    expect(intersects(box(pad), box(targetLabel!))).toBe(false);
  });
});
