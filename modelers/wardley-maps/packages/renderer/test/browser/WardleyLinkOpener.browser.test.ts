import { afterEach, describe, expect, it, vi } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { Modeler } from "../../src/index.js";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import "../../src/assets/wardley.css";
import {
  mapWithLinkedKettle,
  nextFrame,
  padEntry,
  pointerClick,
  type LinkHandlers,
} from "./support/tea-shop-chrome.js";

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

async function selectAndOpenPad(target: Modeler, shape: WardleyShape): Promise<HTMLElement> {
  target.get<Selection>("selection").select(shape as unknown as Element);
  await nextFrame();
  const pad = target.container.querySelector<HTMLElement>(".djs-context-pad.open");
  if (!pad) throw new Error("context pad not open");
  return pad;
}

function canvasSvgOf(target: Modeler): SVGElement {
  return target.get<Canvas>("canvas").getContainer().querySelector(":scope > svg")!;
}

describe("links (OWM url)", () => {
  it.each([
    "details/kettle.wmap",
    "./kettle.wmap",
    "kettle.wmap",
    "../kettle.wmap",
    "//example.com/kettle.wmap",
  ])("hands the relative address %s to the host, never to the browser", async (address) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const openRelativeLink = vi.fn();
    try {
      const target = mount(1024, 768, { openRelativeLink });
      await target.importDSL(mapWithLinkedKettle(address));
      const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
      const entry = padEntry(pad, "open-link")!;
      entry.focus();
      pointerClick(entry);
      expect(openRelativeLink.mock.calls).toEqual([[address]]);
      expect(open).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(canvasSvgOf(target));
    } finally {
      open.mockRestore();
    }
  });

  it("offers no relative link to open in a host that doesn't follow them", async () => {
    const target = mount();
    await target.importDSL(mapWithLinkedKettle("details/kettle.wmap"));
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    expect(padEntry(pad, "open-link")).toBeNull();
    expect(padEntry(pad, "link")?.getAttribute("aria-label")).toBe("Edit link…");
  });

  it.each(["https://example.com/kettle", "http://example.com/kettle", "mailto:team@example.com"])(
    "leaves %s to the browser in a host that follows relative links",
    async (address) => {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      const openRelativeLink = vi.fn();
      try {
        const target = mount(1024, 768, { openRelativeLink });
        await target.importDSL(mapWithLinkedKettle(address));
        const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
        pointerClick(padEntry(pad, "open-link")!);
        expect(open.mock.calls).toEqual([[address, "_blank", "noopener,noreferrer"]]);
        expect(openRelativeLink).not.toHaveBeenCalled();
      } finally {
        open.mockRestore();
      }
    },
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,hello",
    "file:///maps/kettle.wmap",
    "C:\\maps\\kettle.wmap",
  ])("never offers to open %s, not even through the host", async (address) => {
    const target = mount(1024, 768, {
      openRelativeLink: () => {},
      openExternalLink: () => {},
    });
    await target.importDSL(mapWithLinkedKettle(address));
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    expect(padEntry(pad, "open-link")).toBeNull();
  });

  it.each(["https://example.com/kettle", "mailto:team@example.com"])(
    "hands %s to a host that opens external links itself, never to the browser",
    async (address) => {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      const openExternalLink = vi.fn();
      try {
        const target = mount(1024, 768, { openExternalLink });
        await target.importDSL(mapWithLinkedKettle(address));
        const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
        pointerClick(padEntry(pad, "open-link")!);
        expect(openExternalLink.mock.calls).toEqual([[address]]);
        expect(open).not.toHaveBeenCalled();
      } finally {
        open.mockRestore();
      }
    },
  );

  it("offers no relative link to open in a host that opens only external ones", async () => {
    const target = mount(1024, 768, { openExternalLink: () => {} });
    await target.importDSL(mapWithLinkedKettle("details/kettle.wmap"));
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    expect(padEntry(pad, "open-link")).toBeNull();
  });
});
