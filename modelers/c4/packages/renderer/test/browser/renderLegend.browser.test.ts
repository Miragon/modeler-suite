import { describe, expect, it } from "vitest";
import { ROLE_LIGHT } from "../../src/draw/index.js";
import { legendRows, renderLegend } from "../../src/legend/index.js";
import { everyPart } from "../support/handBuiltScenes.js";

function roleClasses(node: Element): string[] {
  return [...node.classList].filter((name) => name.startsWith("cd-c-"));
}

describe("the legend's rows (SPEC 6.6)", () => {
  it("replaces the body's rows, with the shell's classes and a separator between the parts", () => {
    const body = document.createElement("div");
    body.append(document.createElement("p"));
    document.body.append(body);
    renderLegend(body, legendRows(everyPart()));
    const kinds = [...body.children].map((child) =>
      child.classList.contains("cd-shell-legend-separator")
        ? "|"
        : (child as HTMLElement).dataset.legendKind,
    );
    expect(kinds).toEqual([
      "element",
      "element",
      "element",
      "element",
      "|",
      "boundary",
      "group",
      "|",
      "relationship",
      "relationship",
    ]);
    for (const preview of body.querySelectorAll(".cd-shell-legend-preview svg")) {
      expect(preview.getAttribute("width")).toBe("24");
      for (const node of preview.querySelectorAll("[class]")) {
        for (const role of roleClasses(node)) {
          const light = ROLE_LIGHT[role as keyof typeof ROLE_LIGHT];
          expect(node.getAttribute(light.attribute)).toBe(light.value);
        }
      }
    }
    renderLegend(body, []);
    expect(body.textContent).toBe("Nothing in this view yet");
    body.remove();
  });
});
