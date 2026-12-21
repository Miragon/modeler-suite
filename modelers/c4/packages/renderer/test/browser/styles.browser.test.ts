import { afterEach, describe, expect, it } from "vitest";
import { ROLE_LIGHT } from "../../src/draw/index.js";
import { everyPart } from "../support/handBuiltScenes.js";
import {
  destroyDrawings,
  exportOf,
  mountDrawing,
  removeFonts,
  type MountedDrawing,
} from "./support/drawingHarness.js";

afterEach(() => {
  destroyDrawings();
  removeFonts();
  document.documentElement.removeAttribute("data-cd-theme");
  document.documentElement.removeAttribute("data-cd-kontrast");
});

function drawnNodes(drawing: MountedDrawing): SVGElement[] {
  return [
    ...drawing.container.querySelectorAll<SVGElement>(
      ".djs-visual *, .layer-c4-frames *, .layer-c4-title *",
    ),
  ];
}

function roleClasses(node: Element): string[] {
  return [...node.classList].filter((name) => name.startsWith("cd-c-"));
}

function computedPaints(drawing: MountedDrawing): string[] {
  return drawnNodes(drawing).map((node) => {
    const style = getComputedStyle(node);
    return `${node.tagName} ${style.fill} ${style.stroke}`;
  });
}

describe("the drawing stays light, roles switch by CSS only (SPEC 6.4, guide §10.2, §10.7)", () => {
  it("gives every role class its light value as a presentation attribute, never an inline style", () => {
    const drawing = mountDrawing(everyPart());
    const classed = drawnNodes(drawing).filter((node) => roleClasses(node).length > 0);
    expect(classed.length).toBeGreaterThan(30);
    for (const node of classed) {
      for (const role of roleClasses(node)) {
        const light = ROLE_LIGHT[role as keyof typeof ROLE_LIGHT];
        expect(light, `${node.tagName}.${role}`).toBeDefined();
        expect(node.getAttribute(light.attribute), `${node.tagName}.${role}`).toBe(light.value);
      }
    }
    for (const node of drawnNodes(drawing)) {
      expect(node.getAttribute("style"), node.tagName).toBeNull();
    }
  });

  it("draws a self-set colour as stored, with no role class for what it paints", () => {
    const drawing = mountDrawing(everyPart());
    const database = drawing.visual("database");
    const body = database.querySelector(".c4-body")!;
    expect([body.getAttribute("fill"), body.getAttribute("stroke")]).toEqual([
      "#2D72B8",
      "#1F5A96",
    ]);
    expect(roleClasses(body)).toEqual([]);
    for (const text of database.querySelectorAll(":scope > text")) {
      expect(text.getAttribute("fill")).toBe("#FFFFFF");
      expect(roleClasses(text)).toEqual([]);
    }
    const line = drawing.visual("rel:shop->database").querySelector(".c4-line")!;
    expect(line.getAttribute("stroke")).toBe("#1F5A96");
    expect(roleClasses(line)).toEqual([]);
  });

  it("gives open paths fill none and never a fill class", () => {
    const drawing = mountDrawing(everyPart());
    const open = drawing.container.querySelectorAll(
      ".c4-line, .c4-arrow, path.c4-detail, .djs-visual .c4-frame, .layer-c4-frames .c4-frame, .c4-drill circle, .c4-drill line",
    );
    expect(open.length).toBeGreaterThan(8);
    for (const node of open) {
      expect(node.getAttribute("fill"), node.getAttribute("class") ?? node.tagName).toBe("none");
      expect(roleClasses(node).filter((role) => role.startsWith("cd-c-fill"))).toEqual([]);
    }
  });

  it("names Geist first on every text, with size, weight and geometric precision as attributes", () => {
    const drawing = mountDrawing(everyPart());
    const texts = drawing.container.querySelectorAll("svg text");
    expect(texts.length).toBeGreaterThan(15);
    for (const text of texts) {
      expect(text.getAttribute("font-family")).toMatch(/^'Geist Variable', 'Geist',/);
      expect(Number(text.getAttribute("font-size"))).toBeGreaterThan(10);
      expect(text.getAttribute("font-weight")).toMatch(/^[46]00$/);
      expect(text.getAttribute("text-rendering")).toBe("geometricPrecision");
    }
  });

  it("stays light in a light container on a dark page; a dark container switches roles, never self-set colours", () => {
    const drawing = mountDrawing(everyPart());
    const light = computedPaints(drawing);
    document.documentElement.setAttribute("data-cd-theme", "dark");
    document.documentElement.setAttribute("data-cd-kontrast", "hoch");
    drawing.container.setAttribute("data-cd-theme", "light");
    expect(computedPaints(drawing)).toEqual(light);

    drawing.container.setAttribute("data-cd-theme", "dark");
    const dark = computedPaints(drawing);
    const nodes = drawnNodes(drawing);
    const roleNodes = nodes.flatMap((node, index) => (roleClasses(node).length > 0 ? [index] : []));
    const selfSet = nodes.flatMap((node, index) =>
      roleClasses(node).length === 0 &&
      (node.getAttribute("fill")?.startsWith("#") || node.getAttribute("stroke")?.startsWith("#"))
        ? [index]
        : [],
    );
    expect(selfSet.length).toBeGreaterThan(3);
    expect(roleNodes.some((index) => dark[index] !== light[index])).toBe(true);
    for (const index of selfSet) expect(dark[index]).toBe(light[index]);
  });

  it("exports byte-identically in every mode of page and container", () => {
    const shown = everyPart();
    const drawing = mountDrawing(shown);
    const reference = exportOf(drawing, shown);
    for (const [page, container, contrast] of [
      ["dark", undefined, undefined],
      ["dark", "light", "hoch"],
      [undefined, "dark", "hoch"],
    ] as const) {
      if (page) document.documentElement.setAttribute("data-cd-theme", page);
      else document.documentElement.removeAttribute("data-cd-theme");
      if (container) drawing.container.setAttribute("data-cd-theme", container);
      if (contrast) drawing.container.setAttribute("data-cd-kontrast", contrast);
      expect(exportOf(drawing, shown)).toBe(reference);
    }
    expect(reference).toContain('class="c4-group"');
    expect(reference).toContain("System Landscape diagram");
  });
});
