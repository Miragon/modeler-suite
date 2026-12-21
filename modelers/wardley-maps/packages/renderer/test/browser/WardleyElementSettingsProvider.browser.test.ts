import { afterEach, describe, expect, it } from "vitest";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type { Element } from "diagram-js/lib/model/Types";
import { Modeler } from "../../src/index.js";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import { POPUP_PROVIDER_ID } from "../../src/popup/index.js";
import "../../src/assets/wardley.css";
import { TEA_SHOP, contains, nextFrame, type LinkHandlers } from "./support/tea-shop-chrome.js";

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

describe("settings popup", () => {
  it("shows the Inertia option without scrolling", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const cup = findByLabel(target, "Cup of Tea");
    target
      .get<PopupMenu>("popupMenu")
      .open(cup as unknown as Element, POPUP_PROVIDER_ID, { x: 300, y: 120 });
    await nextFrame();
    const results = document.querySelector<HTMLElement>(
      ".djs-popup.wardley-element-settings .djs-popup-results",
    )!;
    const inertia = results.querySelector<HTMLElement>('[data-id="prop-inertia"]')!;
    expect(results.scrollHeight).toBeLessThanOrEqual(results.clientHeight + 1);
    expect(contains(results.getBoundingClientRect(), inertia.getBoundingClientRect())).toBe(true);
    target.get<PopupMenu>("popupMenu").close();
  });
});
