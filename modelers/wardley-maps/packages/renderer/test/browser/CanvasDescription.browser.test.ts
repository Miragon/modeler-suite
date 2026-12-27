import { afterEach, describe, expect, it } from "vitest";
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
  it("names the canvas svg for assistive technology", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const svg = target.container.querySelector(".djs-container > svg")!;
    expect(svg.getAttribute("role")).toBe("application");
    expect(svg.getAttribute("aria-roledescription")).toBe("Wardley map");
    expect(svg.getAttribute("aria-label")).toBe("Map canvas");
  });
});
