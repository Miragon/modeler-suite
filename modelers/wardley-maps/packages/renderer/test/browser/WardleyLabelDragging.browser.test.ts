// Pull the real stylesheet in so layout (getBBox) matches production. src/index.ts also imports it.
import "../../src/assets/wardley.css";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { Modeler } from "../../src/index.js";
import { isWardleyShape } from "../../src/model/di-types.js";
import { EVOLVED_TEA_SHOP, box, findByLabel, partsOf } from "./support/drawn-parts.js";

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

function mouse(target: EventTarget, type: string, x: number, y: number, init: MouseEventInit = {}) {
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...init }),
  );
}

describe("label dragging", () => {
  function drag(label: Element, deltaX: number, deltaY: number, steps = 3): void {
    const start = label.getBoundingClientRect();
    const x = Math.round(start.left + 4);
    const y = Math.round(start.top + start.height / 2);
    mouse(label, "mousedown", x, y);
    for (let step = 1; step <= steps; step++) {
      mouse(document, "mousemove", x + (deltaX * step) / steps, y + (deltaY * step) / steps);
    }
    mouse(document, "mouseup", x + deltaX, y + deltaY);
  }

  it("writes one undoable `label [dx, dy]` and keeps the owner selected", async () => {
    await modeler.importDSL(TEA_SHOP);
    // MouseEvent coordinates are integers, so drag at 100 % to get exact offsets.
    const zoom = modeler.get<Canvas>("canvas").zoom(1);
    drag(parts("Kettle").name, 30 * zoom, -10 * zoom);
    const kettle = findByLabel(registry, "Kettle");
    expect(kettle.labelOffset).toEqual({ dx: 30, dy: -10 });
    expect(modeler.exportDSL()).toContain("component Kettle [0.43, 0.35] label [30, -10]");
    expect(modeler.get<Selection>("selection").get()).toEqual([kettle]);

    modeler.undo();
    expect(kettle.labelOffset).toBeUndefined();
    expect(modeler.exportDSL()).toContain("component Kettle [0.43, 0.35]\n");
    expect(modeler.exportDSL()).not.toContain("label [");
  });

  it("takes keyboard focus from a host input, so Backspace deletes the owner", async () => {
    await modeler.importDSL(TEA_SHOP);
    const title = document.createElement("input");
    title.value = "Tea Shop";
    document.body.appendChild(title);
    try {
      title.focus();
      const name = parts("Kettle").name;
      const rect = name.getBoundingClientRect();
      mouse(name, "mousedown", rect.left + 4, rect.top + 4);
      mouse(document, "mouseup", rect.left + 4, rect.top + 4);
      mouse(name, "click", rect.left + 4, rect.top + 4);

      const svg = container.querySelector(".djs-container > svg")!;
      expect(document.activeElement).toBe(svg);
      expect(svg.matches(":focus-visible")).toBe(false);
      svg.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }),
      );
      expect(registry.find((el) => isWardleyShape(el) && el.wardleyLabel === "Kettle")).toBe(
        undefined,
      );
      expect(title.value).toBe("Tea Shop");
    } finally {
      title.remove();
    }
  });

  it("takes keyboard focus from a host input when the evolve handle is pressed", async () => {
    await modeler.importDSL(TEA_SHOP);
    const title = document.createElement("input");
    document.body.appendChild(title);
    try {
      title.focus();
      const handle = parts("Kettle").target!;
      const rect = handle.getBoundingClientRect();
      mouse(handle, "mousedown", rect.left + 2, rect.top + 2);
      mouse(document, "mouseup", rect.left + 2, rect.top + 2);
      expect(document.activeElement).toBe(container.querySelector(".djs-container > svg"));
    } finally {
      title.remove();
    }
  });

  it("ends the drag without an extra undo step when the owner is deleted mid-drag", async () => {
    await modeler.importDSL(TEA_SHOP);
    const kettle = findByLabel(registry, "Kettle");
    const name = parts("Kettle").name;
    const rect = name.getBoundingClientRect();
    const x = rect.left + 4;
    const y = rect.top + 4;
    mouse(name, "mousedown", x, y);
    mouse(document, "mousemove", x + 25, y);
    mouse(document, "mousemove", x + 50, y);
    modeler.get<{ removeElements(elements: unknown[]): void }>("modeling").removeElements([kettle]);
    mouse(document, "mouseup", x + 50, y);

    expect(modeler.exportDSL()).not.toContain("component Kettle");
    modeler.undo();
    expect(modeler.exportDSL()).toContain("component Kettle [0.43, 0.35]\n");
    expect(modeler.canUndo()).toBe(false);
  });

  it("selects the owner on a click without movement and changes nothing", async () => {
    await modeler.importDSL(TEA_SHOP);
    const name = parts("Hot Water").name;
    const rect = name.getBoundingClientRect();
    mouse(name, "mousedown", rect.left + 4, rect.top + 4);
    mouse(document, "mouseup", rect.left + 4, rect.top + 4);
    mouse(name, "click", rect.left + 4, rect.top + 4);
    expect(modeler.get<Selection>("selection").get()).toEqual([findByLabel(registry, "Hot Water")]);
    expect(modeler.canUndo()).toBe(false);
  });

  it("starts from the drawn position of an automatically placed label", async () => {
    await modeler.importDSL(`title Short
component Online Ordering [0.8, 0.55]
evolve Online Ordering 0.6`);
    // MouseEvent coordinates are integers, so drag at 100 % to get exact offsets.
    const zoom = modeler.get<Canvas>("canvas").zoom(1);
    const before = box(parts("Online Ordering").name);
    drag(parts("Online Ordering").name, 0, 20 * zoom);
    const after = box(parts("Online Ordering").name);
    expect(Math.abs(after.left - before.left)).toBeLessThan(2 * zoom);
    expect((after.top - before.top) / zoom).toBeCloseTo(20, 0);
    expect(findByLabel(registry, "Online Ordering").labelOffset?.dy).toBe(20);
  });

  it("drags the evolve target name into the evolve offset", async () => {
    await modeler.importDSL(TEA_SHOP);
    // MouseEvent coordinates are integers, so drag at 100 % to get exact offsets.
    const zoom = modeler.get<Canvas>("canvas").zoom(1);
    drag(parts("Kettle").targetLabel!, -12 * zoom, 18 * zoom);
    expect(findByLabel(registry, "Kettle").movement?.labelOffset).toEqual({ dx: -12, dy: 18 });
    expect(modeler.exportDSL()).toContain("evolve Kettle 0.62 label [-12, 18]");
  });

  it("clamps the offset to ±200px", async () => {
    await modeler.importDSL(TEA_SHOP);
    // MouseEvent coordinates are integers, so drag at 100 % to get exact offsets.
    const zoom = modeler.get<Canvas>("canvas").zoom(1);
    drag(parts("Business").name, 400 * zoom, 0, 6);
    expect(findByLabel(registry, "Business").labelOffset).toEqual({ dx: 200, dy: 0 });
  });

  it("resets an imported offset with Alt+double-click, also in the export", async () => {
    await modeler.importDSL(`title Reset
component Kettle [0.43, 0.35] label [-57, 4]`);
    const name = parts("Kettle").name;
    const rect = name.getBoundingClientRect();
    mouse(name, "dblclick", rect.left + 4, rect.top + 4, { altKey: true });
    expect(findByLabel(registry, "Kettle").labelOffset).toBeUndefined();
    expect(modeler.exportDSL()).not.toContain("label [");
    expect(container.querySelector(".wardley-label-input")).toBeNull();
    modeler.undo();
    expect(modeler.exportDSL()).toContain("component Kettle [0.43, 0.35] label [-57, 4]");
  });

  it("snaps back home (no offset) when dropped onto the default slot", async () => {
    await modeler.importDSL(`title Home
component Kettle [0.43, 0.35] label [20, 0]`);
    // MouseEvent coordinates are integers, so drag at 100 % to get exact offsets.
    const zoom = modeler.get<Canvas>("canvas").zoom(1);
    drag(parts("Kettle").name, -18 * zoom, 0);
    expect(findByLabel(registry, "Kettle").labelOffset).toBeUndefined();
  });

  it("leaves panning on empty canvas alone", async () => {
    await modeler.importDSL(TEA_SHOP);
    const canvas = modeler.get<Canvas>("canvas");
    const before = canvas.viewbox();
    const svg = container.querySelector(".djs-container > svg")!;
    const rect = svg.getBoundingClientRect();
    const x = rect.left + 20;
    const y = rect.top + rect.height - 20;
    mouse(svg, "mousedown", x, y);
    mouse(document, "mousemove", x + 30, y + 30);
    mouse(document, "mousemove", x + 60, y + 60);
    mouse(document, "mouseup", x + 60, y + 60);
    const after = canvas.viewbox();
    expect([after.x, after.y]).not.toEqual([before.x, before.y]);
    expect(modeler.canUndo()).toBe(false);
  });
});
