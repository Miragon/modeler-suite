import { afterEach, describe, expect, it } from "vitest";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { Modeler } from "../../src/index.js";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import type WardleyColorPicker from "../../src/color-picker/WardleyColorPicker.js";
import "../../src/assets/wardley.css";
import { TEA_SHOP, pressKey, type LinkHandlers } from "./support/tea-shop-chrome.js";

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

function findByLabel(target: Modeler, label: string): WardleyShape {
  const shape = target
    .get<ElementRegistry>("elementRegistry")
    .find((el) => isWardleyShape(el) && el.wardleyLabel === label) as WardleyShape | undefined;
  if (!shape) throw new Error(`shape not found: ${label}`);
  return shape;
}

describe("colour picker", () => {
  it("is a labelled dialog with pressed state, grid navigation and focus return", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    target.get<WardleyColorPicker>("wardleyColorPicker").open(kettle, 200, 200);
    const dialog = target.container.querySelector<HTMLElement>(".wardley-color-picker")!;
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-label")).toBe("Color");

    const swatches = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button"));
    expect(swatches[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(
      swatches.slice(1).every((swatch) => swatch.getAttribute("aria-pressed") === "false"),
    ).toBe(true);
    expect(document.activeElement).toBe(swatches[0]);

    pressKey(swatches[0]!, "ArrowRight");
    expect(document.activeElement).toBe(swatches[1]);
    pressKey(swatches[1]!, "ArrowDown");
    expect(document.activeElement).toBe(swatches[4]);

    await new Promise((resolve) => setTimeout(resolve, 0));
    pressKey(swatches[4]!, "Escape");
    expect(target.container.querySelector(".wardley-color-picker")).toBeNull();
    expect(document.activeElement?.tagName.toLowerCase()).toBe("svg");
  });

  it("closes with the modeler and leaves no listener behind", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    target
      .get<WardleyColorPicker>("wardleyColorPicker")
      .open(findByLabel(target, "Kettle"), 200, 200);
    await new Promise((resolve) => setTimeout(resolve, 0));
    target.destroy();
    modeler = undefined;

    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    try {
      expect(pressKey(document.body, "Escape").defaultPrevented).toBe(false);
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(errors).toEqual([]);
    expect(document.querySelector(".wardley-color-picker")).toBeNull();
  });
});
