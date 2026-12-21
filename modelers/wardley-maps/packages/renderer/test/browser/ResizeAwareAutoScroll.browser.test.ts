import { afterEach, describe, expect, it } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import { Modeler } from "../../src/index.js";
import "../../src/assets/wardley.css";
import { TEA_SHOP, type LinkHandlers } from "./support/tea-shop-chrome.js";

let container: HTMLElement | undefined;
let modeler: Modeler | undefined;

function mount(width = 1024, height = 768, links: LinkHandlers = {}): Modeler {
  container = document.createElement("div");
  document.body.appendChild(container);
  // The viewer sizes its container from these options (default 100%), not from inline styles.
  modeler = new Modeler({ container, width, height, ...links });
  return modeler;
}

afterEach(() => {
  modeler?.destroy();
  container?.remove();
  modeler = undefined;
  container = undefined;
});

describe("canvas accessibility", () => {
  it("auto-scrolls the canvas while dragging near an edge", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const canvas = target.get<Canvas>("canvas");
    canvas.zoom(2.5);
    const before = canvas.viewbox().x;
    const autoScroll = target.get<{
      startScroll(point: { x: number; y: number }): void;
      stopScroll(): void;
    }>("autoScroll");
    autoScroll.startScroll({ x: 5, y: 300 });
    autoScroll.stopScroll();
    expect(canvas.viewbox().x).toBeLessThan(before);
  });
});
