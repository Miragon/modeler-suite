import "../../src/style/domain-storytelling.css";

import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import { mounts } from "./support/mount.js";
import { FIRST_ACTIVITY } from "./support/stories.js";

/** In the example the first activity runs horizontally from x 175 to x 350. */
const MIDDLE = (175 + 350) / 2;

function labelOf(drawing: ParentNode, id: string): SVGTextElement {
  return drawing.querySelector<SVGTextElement>(`[data-element-id="${id}"] .djs-label`)!;
}

function middleOf(label: SVGTextElement): number {
  const box = label.getBBox();
  return box.x + box.width / 2;
}

describe("the label of a horizontal activity", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it.each([
    ["narrow letters", "fills till i ill"],
    ["wide letters", "WWWWWWWWW"],
    ["one letter", "a"],
    ["a long name, on several lines", "asks for two seats in the middle of the third row"],
  ])("sits in the middle of its line with %s", async (_what, name) => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT.replace('"asks for"', JSON.stringify(name)));
    const label = labelOf(modeler.diagram.container, FIRST_ACTIVITY);
    expect(label.textContent.replace(/\s/g, "")).toBe(name.replace(/\s/g, ""));
    expect(middleOf(label)).toBeGreaterThan(MIDDLE - 1);
    expect(middleOf(label)).toBeLessThan(MIDDLE + 1);
  });

  it("leaves the label beside a slanted activity where egon-core puts it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(
      labelOf(modeler.diagram.container, "connection_hands").getAttribute("text-anchor"),
    ).toBeNull();
  });

  it("is centred and in Geist in the exported SVG too", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const { svg } = await modeler.extensions.exportSVG();
    const exported = new DOMParser().parseFromString(svg, "image/svg+xml");
    const label = [...exported.querySelectorAll("text")].find(
      (text) => text.textContent.trim() === "asks for",
    )!;
    expect(label.getAttribute("text-anchor")).toBe("middle");
    expect(Number(label.querySelector("tspan")!.getAttribute("x"))).toBe(MIDDLE);
    expect(label.outerHTML).toContain("Geist Variable");
    expect(svg).not.toContain("Arial");
    expect(svg).not.toContain("radial-gradient");
  });
});
