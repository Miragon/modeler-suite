import { describe, expect, it } from "vitest";
import {
  buildShell,
  clearShellPage,
  place,
  useSerializingPage,
} from "../../test/support/probe-page.js";
import { DiagramProbes } from "./diagram-facts.js";
import { PageProbes } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

describe("DiagramProbes in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("reads the focused label editor and the view", async () => {
    const root = buildShell();
    const svg = root.querySelector("svg")!;
    svg.innerHTML = '<g class="viewport" transform="matrix(1.35 0 0 1.35 -40 -60)"></g>';
    await expect(
      KitPage.of(page).inPage(DiagramProbes.labelEditorProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      editing: false,
      focused: "<body>",
      text: "",
    });
    const field = document.createElement("textarea");
    field.className = "demo-label-editor";
    field.value = "Renamed box 1";
    root.querySelector(".djs-container")!.append(field);
    field.focus();
    const facts = await KitPage.of(page).inPage(DiagramProbes.labelEditorProbe, {
      root: ".cd-shell",
    });
    expect(facts).toMatchObject({
      editing: true,
      focused: "textarea.demo-label-editor",
      text: "Renamed box 1",
    });
    expect(facts?.view).toMatch(/1\.35 0 0 1\.35 -40 -60/);
    await expect(
      KitPage.of(page).inPage(DiagramProbes.labelEditorProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("finds a spot where a pointer reaches the canvas itself, past elements and chrome", async () => {
    const root = buildShell();
    const svg = root.querySelector("svg")!;
    svg.innerHTML = '<g class="djs-element djs-shape"><rect></rect></g>';
    place(svg, 41, 41, 200, 120);
    const shape = svg.querySelector("rect")!;
    const zoom = root.querySelector('[data-chrome="zoom"]')!;
    document.elementFromPoint = (x: number, y: number) => (x < 100 ? shape : y > 80 ? zoom : svg);
    try {
      await expect(
        KitPage.of(page).inPage(DiagramProbes.emptyCanvasSpotProbe, { root: ".cd-shell" }),
      ).resolves.toEqual({
        x: 113,
        y: 65,
      });
      document.elementFromPoint = (x: number) => (x < 100 ? shape : zoom);
      await expect(
        KitPage.of(page).inPage(DiagramProbes.emptyCanvasSpotProbe, { root: ".cd-shell" }),
      ).resolves.toBeNull();
    } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
    await expect(
      KitPage.of(page).inPage(DiagramProbes.emptyCanvasSpotProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("finds the shapes and connections a pointer reaches, a connection on its line", async () => {
    const root = buildShell();
    const svg = root.querySelector("svg")!;
    svg.innerHTML = `
      <g class="djs-element djs-shape selected" data-element-id="box"><g class="djs-visual"><rect></rect></g></g>
      <g class="djs-element djs-shape" data-element-id="covered"><g class="djs-visual"><rect></rect></g></g>
      <g class="djs-element djs-connection" data-element-id="flow"><g class="djs-visual"><path></path></g><polyline class="djs-hit"></polyline></g>`;
    const [box, covered, flow] = [...svg.querySelectorAll(".djs-element")];
    place(box!, 100, 100, 160, 100);
    place(box!.querySelector(".djs-visual")!, 100, 100, 160, 100);
    place(covered!, 400, 100, 100, 100);
    place(covered!.querySelector(".djs-visual")!, 400, 100, 100, 100);
    place(flow!, 180, 150, 300, 60);
    const hitLine = flow!.querySelector(".djs-hit") as SVGGeometryElement & Element;
    Object.assign(hitLine, {
      getTotalLength: () => 300,
      getPointAtLength: (distance: number) => ({ x: distance, y: 0 }),
      getScreenCTM: () => ({ a: 1, b: 0, c: 0, d: 1, e: 180, f: 150 }),
    });
    const zoom = root.querySelector('[data-chrome="zoom"]')!;
    // Chrome covers the second shape and the middle of the line, not a quarter of the way along it.
    const hits = new Map<string, Element | null>([
      ["180,150", box!.querySelector("rect")],
      ["450,150", zoom],
      ["330,150", zoom],
      ["255,150", hitLine],
    ]);
    document.elementFromPoint = (x: number, y: number) => hits.get(`${x},${y}`) ?? null;
    try {
      await expect(
        KitPage.of(page).inPage(DiagramProbes.selectablesProbe, { root: ".cd-shell" }),
      ).resolves.toEqual([
        { id: "box", kind: "shape", selected: true, client: { x: 180, y: 150 } },
        { id: "flow", kind: "connection", selected: false, client: { x: 255, y: 150 } },
      ]);
    } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
    await expect(
      KitPage.of(page).inPage(DiagramProbes.selectablesProbe, { root: ".nothing" }),
    ).resolves.toEqual([]);
  });

  it("names the selected shapes and connections, also where no pointer reaches them", async () => {
    const root = buildShell();
    root.querySelector("svg")!.innerHTML = `
      <g class="djs-element djs-shape selected" data-element-id="box"></g>
      <g class="djs-element djs-shape" data-element-id="other"></g>
      <g class="djs-element djs-connection selected" data-element-id="flow"></g>
      <g class="djs-bendpoints selected" data-element-id="flow"></g>`;
    await expect(
      KitPage.of(page).inPage(DiagramProbes.selectedIdsProbe, { root: ".cd-shell" }),
    ).resolves.toEqual(["box", "flow"]);
    await expect(
      KitPage.of(page).inPage(DiagramProbes.selectedIdsProbe, { root: ".nothing" }),
    ).resolves.toEqual([]);
  });

  it("reads the shapes and the canvas state", async () => {
    const root = buildShell();
    const svg = root.querySelector(".djs-container > svg")!;
    svg.innerHTML =
      '<g class="djs-element djs-shape selected" data-element-id="shape_1" transform="matrix(1 0 0 1 20 50)"><g class="djs-visual"><rect width="160" height="100"></rect></g></g>';
    place(svg.querySelector(".djs-shape")!, 141, 141, 160, 100);
    place(svg.querySelector(".djs-visual")!, 141, 141, 160, 100);
    const pad = document.createElement("div");
    pad.className = "djs-context-pad";
    pad.innerHTML = '<div class="entry" data-action="delete"></div>';
    root.querySelector(".djs-container")!.append(pad);
    place(pad.firstElementChild!, 300, 141, 20, 20);
    (svg as SVGElement).focus();

    const [shape] = await KitPage.of(page).inPage(DiagramProbes.shapesProbe, { root: ".cd-shell" });
    expect(shape).toMatchObject({
      id: "shape_1",
      selected: true,
      transform: "matrix(1 0 0 1 20 50)",
      box: { left: 100, top: 100, width: 160, height: 100 },
      client: { x: 221, y: 191 },
    });
    await expect(
      KitPage.of(page).inPage(DiagramProbes.canvasStateProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      focusInCanvas: true,
      focused: "svg",
      contextPadEntries: ["delete"],
      textFields: [],
    });
  });

  it("finds the canvas's layers above a limit by their outermost stacking context", async () => {
    const root = buildShell();
    const container = root.querySelector<HTMLElement>(".djs-container")!;
    root.querySelector<HTMLElement>(".djs-palette")!.style.cssText =
      "position:absolute;z-index:110";
    container.insertAdjacentHTML(
      "beforeend",
      `<div class="djs-context-pad" style="position:absolute;z-index:100"><div class="entry" data-action="note"></div><div class="entry" data-action="delete"></div></div>
       <div class="toolbar" style="position:absolute;z-index:300"></div>
       <div class="djs-overlay-container" style="position:absolute;transform:matrix(1, 0, 0, 1, 10, 10)"><div class="trapped" style="position:absolute;z-index:500"></div></div>
       <div class="closed-popup" style="position:absolute;z-index:200;display:none"></div>
       <div class="wrapper"><div class="prompt" style="position:fixed;z-index:210"></div></div>`,
    );
    for (const selector of [".toolbar", ".trapped", ".closed-popup", ".prompt", ".entry"])
      for (const element of container.querySelectorAll(selector)) place(element, 300, 300, 20, 20);

    await expect(
      KitPage.of(page).inPage(DiagramProbes.canvasLayersProbe, { root: ".cd-shell", limit: 100 }),
    ).resolves.toEqual({
      palette: 110,
      layers: [
        { description: "div.toolbar", zIndex: 300 },
        { description: "div.prompt", zIndex: 210 },
      ],
    });
    await expect(
      KitPage.of(page).inPage(DiagramProbes.canvasLayersProbe, { root: ".nothing", limit: 100 }),
    ).resolves.toBeNull();
    await expect(
      KitPage.of(page).inPage(DiagramProbes.contextPadEntriesProbe, { root: ".cd-shell" }),
    ).resolves.toEqual([
      { action: "note", client: { x: 310, y: 310 } },
      { action: "delete", client: { x: 310, y: 310 } },
    ]);
  });

  it("holds window.open while the kit clicks context-pad entries and gives it back", async () => {
    const open = window.open;
    await KitPage.of(page).inPage(DiagramProbes.holdWindowOpenProbe, null);
    expect(window.open("https://example.com")).toBeNull();
    expect(window.open).not.toBe(open);
    await KitPage.of(page).inPage(PageProbes.removeInjectedProbe, null);
    expect(window.open).toBe(open);
  });
});
