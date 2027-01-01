import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import { EXAMPLE_DOCUMENT, ICON_CATALOGUE } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { mounts } from "./support/mount.js";

const INSETS = { top: 88, right: 24, bottom: 64, left: 24 };
const HOST = { width: 1024, height: 768 };

/** The pad of the ticket, drawn with its top left corner at `at`, in a story with `icons` more. */
async function padAt(at: { x: number; y: number }, icons: number) {
  const modeler = mounts.modeler({ freeArea: { insets: () => INSETS } });
  await modeler.importText(EXAMPLE_DOCUMENT);
  for (const { name, artwork } of ICON_CATALOGUE.slice(9, 9 + icons))
    modeler.extensions.addIcon("workObject", name, artwork);
  const ticket = modeler.diagram
    .get<ElementRegistry>("elementRegistry")
    .get("shape_ticket") as Shape;
  modeler.diagram
    .get<Canvas>("canvas")
    .viewbox({ x: ticket.x - at.x, y: ticket.y - at.y, ...HOST });
  modeler.diagram.get<Selection>("selection").select(ticket);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return { modeler, pad: padOf(modeler) };
}

const padOf = (modeler: CollaborativeDomainStoryModeler) =>
  modeler.diagram.container.querySelector<HTMLElement>(".djs-context-pad.open")!;

function wheelOn(target: Element): void {
  target.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 60 }));
}

describe("the context pad of a story with many icons", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("stays inside the free area in the lower right corner, cuts its eighth row and scrolls", async () => {
    const { modeler, pad } = await padAt({ x: 900, y: 660 }, 25);
    const box = pad.getBoundingClientRect();
    expect(box.right).toBeLessThanOrEqual(HOST.width - INSETS.right);
    expect(box.bottom).toBeLessThanOrEqual(HOST.height - INSETS.bottom);
    expect(box.height).toBe(230);
    expect(pad.scrollHeight).toBeGreaterThan(pad.clientHeight);
    const rows = new Map<number, number>();
    for (const entry of pad.querySelectorAll<HTMLElement>(".entry"))
      rows.set(entry.offsetTop, (rows.get(entry.offsetTop) ?? 0) + 1);
    expect(Math.max(...rows.values())).toBe(3);

    const canvas = modeler.diagram.get<Canvas>("canvas");
    const before = canvas.viewbox();
    wheelOn(pad.querySelector(".entry")!);
    expect(canvas.viewbox()).toMatchObject({ x: before.x, y: before.y });
  });

  it("shows few icons at once, and leaves the wheel to the canvas", async () => {
    const { modeler, pad } = await padAt({ x: 400, y: 300 }, 0);
    expect(pad.scrollHeight).toBe(pad.clientHeight);
    const canvas = modeler.diagram.get<Canvas>("canvas");
    const before = canvas.viewbox();
    wheelOn(pad.querySelector(".entry")!);
    expect(canvas.viewbox().y).not.toBe(before.y);
  });
});
