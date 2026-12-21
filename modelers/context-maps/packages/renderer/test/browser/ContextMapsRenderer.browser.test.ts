import { expect, test, describe } from "vitest";
import {
  Modeler,
  isCmContext,
  type CmContext,
  type CmLabelEditing,
} from "@miragon/context-maps-renderer";
import { emptyDocument, type CmDocument } from "@miragon/context-maps-schema-model";
import { draft, type Draft } from "./support/draft";
import vendoredTokens from "../../src/theme/cd-tokens.generated.json";
import {
  NON_TEXT_CONTRAST,
  TEXT_CONTRAST,
  composite,
  pairBelow,
  type Rgb,
} from "../support/contrast.js";

describe("the colours the canvas draws", () => {
  /** Guide §3.2 and §10.1: the token values the canvas draws its own neutrals in, as computed. */
  const TOKEN = {
    weiss: "rgb(255, 255, 255)",
    schwarz: "rgb(29, 29, 29)",
    linie: "rgb(230, 226, 226)",
    kontur: "rgb(143, 138, 138)",
    textLeise: "rgb(107, 102, 102)",
  };

  /** The geometry of Lucide `users` (lucide-static 1.59.0): three paths and the head circle. */
  const LUCIDE_USERS = [
    "path:M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "path:M16 3.128a4 4 0 0 1 0 7.744",
    "path:M22 21v-2a4 4 0 0 0-3-3.87",
    "circle:9,7,4",
  ];

  function mount(): { modeler: Modeler; container: HTMLDivElement } {
    const container = document.createElement("div");
    container.style.width = "1000px";
    container.style.height = "700px";
    document.body.appendChild(container);
    return { modeler: new Modeler({ container, width: 1000, height: 700 }), container };
  }

  function colourfulMap(): Draft<CmDocument> {
    const doc = draft(emptyDocument("Colours"));
    doc.contexts = [
      {
        id: "plain",
        label: "Unclassified",
        team: "Team Grey",
        position: { x: 40, y: 40 },
        size: { width: 200, height: 110 },
      },
      {
        id: "core",
        label: "Billing",
        subdomainType: "core",
        team: "Team Blue",
        position: { x: 320, y: 40 },
        size: { width: 200, height: 110 },
      },
      {
        id: "dark",
        label: "Night shift",
        subdomainType: "generic",
        team: "Team Dark",
        fill: "#333333",
        position: { x: 600, y: 40 },
        size: { width: 200, height: 110 },
      },
      {
        id: "light",
        label: "Light fill",
        subdomainType: "supporting",
        team: "Team Light",
        fill: "#FFFFFF",
        position: { x: 320, y: 400 },
        size: { width: 200, height: 110 },
      },
    ];
    doc.relationships = [
      {
        id: "roles",
        from: "core",
        to: "light",
        pattern: "upstream-downstream",
        upstreamRoles: ["OHS", "PL"],
        downstreamRoles: ["ACL"],
      },
    ];
    return doc;
  }

  function visualOf(container: HTMLElement, id: string): SVGGElement {
    const visual = container.querySelector<SVGGElement>(`[data-element-id="${id}"] .djs-visual`);
    expect(visual, `visual of "${id}"`).not.toBeNull();
    return visual!;
  }

  function contextById(modeler: Modeler, id: string): CmContext {
    const registry = modeler.get<{ getAll(): unknown[] }>("elementRegistry");
    return registry
      .getAll()
      .filter(isCmContext)
      .find((context) => context.id === id)!;
  }

  /** tiny-svg writes paint as inline style, so the computed value is what the canvas shows. */
  function paint(element: Element, property: "fill" | "stroke"): string {
    return getComputedStyle(element)[property];
  }

  function nameColours(visual: SVGGElement): string[] {
    return [...visual.querySelectorAll("text.cm-name")].map((line) => paint(line, "fill"));
  }

  function teamParts(visual: SVGGElement): { glyph: SVGGElement; caption: SVGTextElement } {
    const glyph = visual.querySelector<SVGGElement>("g.cm-team");
    const caption = visual.querySelector<SVGTextElement>("text.cm-team");
    expect(glyph, "team glyph").not.toBeNull();
    expect(caption, "team caption").not.toBeNull();
    return { glyph: glyph!, caption: caption! };
  }

  function shapesOf(glyph: SVGGElement): string[] {
    return [...glyph.children].map((shape) =>
      shape.tagName === "circle"
        ? `circle:${["cx", "cy", "r"].map((name) => shape.getAttribute(name)).join(",")}`
        : `${shape.tagName}:${shape.getAttribute("d")}`,
    );
  }

  test("an unclassified context is a white box with a contour in --cd-kontur", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(colourfulMap());
      const box = visualOf(container, "plain").querySelector("rect")!;
      expect(paint(box, "fill")).toBe(TOKEN.weiss);
      expect(paint(box, "stroke")).toBe(TOKEN.kontur);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the team glyph is Lucide users, stroked like the caption in --cd-text-leise, never filled", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(colourfulMap());
      for (const id of ["plain", "core"]) {
        const { glyph, caption } = teamParts(visualOf(container, id));
        expect(paint(caption, "fill"), id).toBe(TOKEN.textLeise);
        expect(shapesOf(glyph), id).toEqual(LUCIDE_USERS);
        for (const shape of glyph.children) {
          const style = getComputedStyle(shape);
          expect(style.fill, `${id} ${shape.tagName}`).toBe("none");
          expect(style.stroke, `${id} ${shape.tagName}`).toBe(TOKEN.textLeise);
          expect(style.strokeWidth, `${id} ${shape.tagName}`).toBe("2.5px");
          expect(style.strokeLinecap, `${id} ${shape.tagName}`).toBe("round");
        }
      }
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("a context's name, team and glyph are black or white, whichever reads better on its fill", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(colourfulMap());
      expect(nameColours(visualOf(container, "plain"))).toEqual([TOKEN.schwarz]);
      expect(nameColours(visualOf(container, "core"))).toEqual([TOKEN.schwarz]);

      const dark = visualOf(container, "dark");
      expect(nameColours(dark)).toEqual([TOKEN.weiss]);
      const darkTeam = teamParts(dark);
      expect(paint(darkTeam.caption, "fill")).toBe(TOKEN.weiss);
      expect(paint(darkTeam.glyph, "stroke")).toBe(TOKEN.weiss);

      const light = visualOf(container, "light");
      expect(nameColours(light)).toEqual([TOKEN.schwarz]);
      const lightTeam = teamParts(light);
      expect(paint(lightTeam.caption, "fill")).toBe(TOKEN.schwarz);
      expect(paint(lightTeam.glyph, "stroke")).toBe(TOKEN.schwarz);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the label editor writes in the colour the canvas draws the edited text in", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(colourfulMap());
      const labelEditing = modeler.get<CmLabelEditing>("cmLabelEditing");
      const editorColour = (): string =>
        getComputedStyle(container.querySelector<HTMLElement>(".djs-direct-editing-parent")!).color;

      labelEditing.activate(contextById(modeler, "dark"));
      expect(editorColour()).toBe(TOKEN.weiss);
      labelEditing.cancel();

      labelEditing.activateTeam(contextById(modeler, "dark"));
      expect(editorColour()).toBe(TOKEN.weiss);
      labelEditing.cancel();

      labelEditing.activate(contextById(modeler, "core"));
      expect(editorColour()).toBe(TOKEN.schwarz);
      labelEditing.cancel();

      labelEditing.activateTeam(contextById(modeler, "core"));
      expect(editorColour()).toBe(TOKEN.textLeise);
      labelEditing.cancel();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the role chips sit in a --cd-linie frame, each bordered in its own colour", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(colourfulMap());
      const visual = visualOf(container, "roles");
      const frames = [...visual.querySelectorAll("rect.cm-role-frame")];
      expect(frames).toHaveLength(2);
      for (const frame of frames) expect(paint(frame, "stroke")).toBe(TOKEN.linie);
      const chips = [...visual.querySelectorAll("rect.cm-role-chip")];
      expect(chips).toHaveLength(3);
      for (const chip of chips) expect(paint(chip, "stroke")).toBe(paint(chip, "fill"));
    } finally {
      modeler.destroy();
      container.remove();
    }
  });
});

describe("the labels of a context", () => {
  function mount(): { modeler: Modeler; container: HTMLDivElement } {
    const container = document.createElement("div");
    container.style.width = "900px";
    container.style.height = "640px";
    document.body.appendChild(container);
    return { modeler: new Modeler({ container }), container };
  }

  function mixedSizes(): Draft<CmDocument> {
    const doc = draft(emptyDocument("m"));
    doc.contexts = [
      {
        id: "a",
        label: "Billing",
        subdomainType: "core",
        team: "Team Blue",
        position: { x: 100, y: 100 },
        size: { width: 200, height: 110 },
      },
      {
        id: "b",
        label: "Payments and Settlement Processing",
        subdomainType: "generic",
        position: { x: 400, y: 300 },
        size: { width: 240, height: 170 },
      },
      {
        id: "c",
        label: "Unclassified",
        position: { x: 100, y: 400 },
        size: { width: 200, height: 110 },
      },
    ];
    return doc;
  }

  function firstNameLineY(container: HTMLElement, id: string): number {
    const line = container.querySelector(`[data-element-id="${id}"] .djs-visual text.cm-name`);
    expect(line, `name line of "${id}"`).not.toBeNull();
    return parseFloat(line!.getAttribute("y") ?? "NaN");
  }

  test("the name sits at the same fixed top offset in every box", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(mixedSizes());
      const small = firstNameLineY(container, "a");
      const tall = firstNameLineY(container, "b");
      const unclassified = firstNameLineY(container, "c");
      // CONTEXT_NAME_TOP (36) + half a line (13.5 * 1.2 / 2)
      expect(small).toBeCloseTo(44.1, 1);
      // taller box, wrapped multi-line name, missing type or team — the first
      // line never moves, so the gap below the header stays constant
      expect(tall).toBe(small);
      expect(unclassified).toBe(small);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("auto-wrap measures real glyph widths, so no line exceeds the box", () => {
    const { modeler, container } = mount();
    try {
      const doc = draft(emptyDocument("m"));
      doc.contexts = [
        {
          id: "wide",
          label: "WWWWWWWW MMMMMMMM Enterprise Integration Backbone",
          subdomainType: "core",
          position: { x: 100, y: 100 },
          size: { width: 200, height: 110 },
        },
        {
          id: "longword",
          label: "Supercalifragilisticexpialigetisch",
          position: { x: 400, y: 100 },
          size: { width: 200, height: 110 },
        },
      ];
      modeler.importDocument(doc);
      const wrapWidth = 200 - 20;
      for (const id of ["wide", "longword"]) {
        const lines = [
          ...container.querySelectorAll(`[data-element-id="${id}"] .djs-visual text.cm-name`),
        ] as SVGTextElement[];
        expect(lines.length, `"${id}" wraps into multiple lines`).toBeGreaterThan(1);
        for (const line of lines) {
          expect(line.getComputedTextLength(), `line "${line.textContent}"`).toBeLessThanOrEqual(
            wrapWidth + 2,
          );
        }
      }
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("a name that would overflow the fixed box is truncated with an ellipsis", () => {
    const { modeler, container } = mount();
    try {
      const doc = draft(emptyDocument("m"));
      doc.contexts = [
        {
          id: "long",
          label:
            "Customer Relationship Management and Order Fulfilment Coordination Platform of Everything",
          subdomainType: "core",
          team: "Team Blue",
          position: { x: 100, y: 100 },
          size: { width: 200, height: 110 },
        },
      ];
      modeler.importDocument(doc);
      const lines = [
        ...container.querySelectorAll('[data-element-id="long"] .djs-visual text.cm-name'),
      ];
      // 110px box with a team leaves room for 3 lines (36px top, 18px reserve)
      expect(lines.length).toBe(3);
      expect(lines[2].textContent!.endsWith("…")).toBe(true);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("undersized imported boxes are clamped up to the notation minimum", () => {
    const { modeler, container } = mount();
    try {
      const doc = draft(emptyDocument("m"));
      doc.contexts = [
        {
          id: "tiny",
          label: "Tiny",
          team: "Team Blue",
          position: { x: 100, y: 100 },
          size: { width: 100, height: 40 },
        },
      ];
      modeler.importDocument(doc);
      const registry = modeler.get<{ get(id: string): { width: number; height: number } }>(
        "elementRegistry",
      );
      const shape = registry.get("tiny");
      expect(shape.width).toBe(120);
      expect(shape.height).toBe(72);
      expect(modeler.exportDocument().contexts[0].size).toEqual({ width: 120, height: 72 });
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the name edit box overlays the rendered name band exactly", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(mixedSizes());
      const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
      const selection = modeler.get<{ select(el: unknown): void }>("selection");
      const canvas = modeler.get<{
        zoom(): number;
        getAbsoluteBBox(el: unknown): { x: number; y: number; width: number; height: number };
      }>("canvas");
      const a = registry.get("a");
      selection.select(a);

      modeler.get<{ activate(el: unknown): void }>("cmLabelEditing").activate(a);
      const parent = container.querySelector<HTMLElement>(".djs-direct-editing-parent");
      expect(parent).not.toBeNull();
      const zoom = canvas.zoom();
      const bbox = canvas.getAbsoluteBBox(a);
      // fixed name-top offset, minus the 1px border, above the team reserve
      expect(parseFloat(parent!.style.top)).toBeCloseTo(bbox.y + 36 * zoom - 1, 0);
      expect(parseFloat(parent!.style.height)).toBeCloseTo(bbox.height - (36 + 18) * zoom, 0);
      modeler.get<{ cancel(): void }>("directEditing").cancel();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("contexts cannot be resized", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(mixedSizes());
      const registry = modeler.get<{ getAll(): unknown[] }>("elementRegistry");
      const selection = modeler.get<{ select(el: unknown): void }>("selection");
      const rules = modeler.get<{ allowed(action: string, context: object): boolean }>("rules");
      const [a] = registry.getAll().filter(isCmContext);

      expect(rules.allowed("shape.resize", { shape: a })).toBe(false);

      selection.select(a);
      expect(container.querySelector(".djs-resizer")).toBeNull();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });
});

describe("the notation's contrast on the canvas", () => {
  /** Guide §10.6: a line is measured against the resting surface, on the canvas the ground. */
  const CANVAS_GROUND = vendoredTokens.hell["--cd-ui-grund"];

  /** The decided colours (#102), as computed. */
  const COMPUTED = {
    schwarz: "rgb(29, 29, 29)",
    weiss: "rgb(255, 255, 255)",
    textLeise: "rgb(107, 102, 102)",
  };

  function mount(): { modeler: Modeler; container: HTMLDivElement } {
    const container = document.createElement("div");
    container.style.width = "1200px";
    container.style.height = "800px";
    document.body.appendChild(container);
    return { modeler: new Modeler({ container, width: 1200, height: 800 }), container };
  }

  function context(
    id: string,
    x: number,
    y: number,
    fields: Partial<CmDocument["contexts"][number]> = {},
  ): CmDocument["contexts"][number] {
    return {
      id,
      label: id,
      team: `Team ${id}`,
      position: { x, y },
      size: { width: 200, height: 110 },
      ...fields,
    };
  }

  /** Every subdomain type, an unclassified and a dark custom context, every pattern and role. */
  function everyNotation(): Draft<CmDocument> {
    const doc = draft(emptyDocument("Every notation"));
    doc.contexts = [
      context("core", 40, 40, { subdomainType: "core" }),
      context("supporting", 440, 40, { subdomainType: "supporting" }),
      context("generic", 840, 40, { subdomainType: "generic" }),
      context("plain", 40, 400),
      context("dark", 440, 400, { subdomainType: "generic", fill: "#333333" }),
      context("second-core", 840, 400, { subdomainType: "core" }),
    ];
    doc.relationships = [
      { id: "partnership", from: "core", to: "supporting", pattern: "partnership" },
      { id: "shared-kernel", from: "supporting", to: "generic", pattern: "shared-kernel" },
      { id: "separate-ways", from: "plain", to: "dark", pattern: "separate-ways" },
      {
        id: "upstream-downstream",
        from: "core",
        to: "plain",
        pattern: "upstream-downstream",
        upstreamRoles: ["OHS", "PL"],
        downstreamRoles: ["ACL"],
      },
      {
        id: "conformist",
        from: "generic",
        to: "second-core",
        pattern: "upstream-downstream",
        upstreamRoles: ["OHS"],
        downstreamRoles: ["CF"],
      },
      {
        id: "customer-supplier",
        from: "dark",
        to: "second-core",
        pattern: "customer-supplier",
        upstreamRoles: ["PL"],
        downstreamRoles: ["ACL"],
      },
    ];
    return doc;
  }

  function visualOf(container: HTMLElement, id: string): SVGGElement {
    const visual = container.querySelector<SVGGElement>(`[data-element-id="${id}"] .djs-visual`);
    expect(visual, `visual of "${id}"`).not.toBeNull();
    return visual!;
  }

  /** tiny-svg writes paint as inline style, so the computed value is what the canvas shows. */
  function paint(element: Element, property: "fill" | "stroke"): string {
    return getComputedStyle(element)[property];
  }

  /** What a shape shows: its fill, mixed over `backdrop` when it is translucent. */
  function surfaceOf(shape: Element, backdrop: string): Rgb {
    const style = getComputedStyle(shape);
    return composite(style.fill, Number(style.fillOpacity), backdrop);
  }

  /** A context: every text on the box, the subdomain glyph on the box, the outline on the ground. */
  function contextFailures(visual: SVGGElement, id: string): string[] {
    const box = visual.querySelector("rect")!;
    const fill = paint(box, "fill");
    const pairs = [
      pairBelow(`${id} outline`, paint(box, "stroke"), CANVAS_GROUND, NON_TEXT_CONTRAST),
    ];
    for (const text of visual.querySelectorAll("text")) {
      const name = `${id} text "${text.textContent}"`;
      pairs.push(pairBelow(name, paint(text, "fill"), fill, TEXT_CONTRAST));
    }
    for (const glyph of visual.querySelectorAll(":scope > g:not(.cm-team)")) {
      for (const shape of glyph.querySelectorAll("path, circle")) {
        const colour = paint(shape, shape.tagName === "circle" ? "stroke" : "fill");
        pairs.push(pairBelow(`${id} glyph`, colour, fill, NON_TEXT_CONTRAST));
      }
    }
    return pairs.filter((pair): pair is string => pair !== undefined);
  }

  /**
   * The boxes a relationship draws: a symmetric pattern's chip, whose border is a line; an
   * integration role's chip, one filled area named by its text; the decorative `linie` frame
   * around the role chips.
   */
  const CHIP_KINDS = {
    pattern: "cm-pattern-chip",
    role: "cm-role-chip",
    frame: "cm-role-frame",
  } as const;

  function chipsOf(visual: SVGGElement, kind: keyof typeof CHIP_KINDS): SVGRectElement[] {
    return [...visual.querySelectorAll<SVGRectElement>(`rect.${CHIP_KINDS[kind]}`)];
  }

  /**
   * A relationship: the line and each pattern chip's border on the ground; a chip's text on the chip
   * it sits in (a translucent chip over the line under it), a direction letter on its paper halo.
   */
  function relationshipFailures(visual: SVGGElement, id: string): string[] {
    const line = visual.querySelector("polyline")!;
    const lineColour = paint(line, "stroke");
    const pairs = [pairBelow(`${id} line`, lineColour, CANVAS_GROUND, NON_TEXT_CONTRAST)];
    for (const chip of chipsOf(visual, "pattern")) {
      pairs.push(
        pairBelow(`${id} chip border`, paint(chip, "stroke"), CANVAS_GROUND, NON_TEXT_CONTRAST),
      );
    }
    for (const text of visual.querySelectorAll("text")) {
      const name = `${id} text "${text.textContent}"`;
      const style = getComputedStyle(text);
      const haloed = style.paintOrder.startsWith("stroke") && style.stroke !== "none";
      const chip = text.previousElementSibling;
      if (!haloed) {
        expect(chip?.matches(".cm-pattern-chip, .cm-role-chip"), `${name} sits on a chip`).toBe(
          true,
        );
      }
      const surface = haloed ? style.stroke : surfaceOf(chip!, lineColour);
      pairs.push(pairBelow(name, style.fill, surface, TEXT_CONTRAST));
    }
    return pairs.filter((pair): pair is string => pair !== undefined);
  }

  test("every text the canvas draws reaches 4.5:1 and every line 3:1, with no exception", () => {
    const { modeler, container } = mount();
    try {
      const doc = everyNotation();
      modeler.importDocument(doc);
      const relationships = doc.relationships.map(({ id }) => visualOf(container, id));
      const count = (kind: keyof typeof CHIP_KINDS) =>
        relationships.reduce((sum, visual) => sum + chipsOf(visual, kind).length, 0);
      expect({ pattern: count("pattern"), role: count("role"), frame: count("frame") }).toEqual({
        pattern: 3,
        role: 7,
        frame: 6,
      });
      for (const visual of relationships) {
        expect(visual.querySelectorAll("rect").length, "every box is a known chip").toBe(
          chipsOf(visual, "pattern").length +
            chipsOf(visual, "role").length +
            chipsOf(visual, "frame").length,
        );
      }
      const failures = [
        ...doc.contexts.flatMap(({ id }) => contextFailures(visualOf(container, id), id)),
        ...doc.relationships.flatMap(({ id }) => relationshipFailures(visualOf(container, id), id)),
      ];
      expect(failures).toEqual([]);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the subdomain badge and its glyph are text-leise, black or white on a fill the author set", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(everyNotation());
      const badgeColours = (id: string) => {
        const visual = visualOf(container, id);
        const badge = [...visual.querySelectorAll("text")].find((text) =>
          /Domain|Subdomain/.test(text.textContent ?? ""),
        );
        expect(badge, `badge of "${id}"`).toBeDefined();
        const glyph = visual.querySelector(":scope > g:not(.cm-team) :is(path, circle)")!;
        return [
          paint(badge!, "fill"),
          paint(glyph, glyph.tagName === "circle" ? "stroke" : "fill"),
        ];
      };
      for (const id of ["core", "supporting", "generic"]) {
        expect(badgeColours(id), id).toEqual([COMPUTED.textLeise, COMPUTED.textLeise]);
      }
      expect(badgeColours("dark")).toEqual([COMPUTED.weiss, COMPUTED.weiss]);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the role chips write in black or white, whichever reads better on the chip", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(everyNotation());
      const textColours: Record<string, string> = {};
      for (const id of ["upstream-downstream", "conformist"]) {
        for (const chip of chipsOf(visualOf(container, id), "role")) {
          const text = chip.nextElementSibling!;
          expect(paint(chip, "stroke"), `${text.textContent} has no border of its own`).toBe(
            paint(chip, "fill"),
          );
          textColours[text.textContent!] = paint(text, "fill");
        }
      }
      expect(textColours).toEqual({
        OHS: COMPUTED.weiss,
        PL: COMPUTED.schwarz,
        ACL: COMPUTED.weiss,
        CF: COMPUTED.schwarz,
      });
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("a symmetric pattern's chip writes in black on paper, bordered in the pattern's colour", () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(everyNotation());
      for (const id of ["partnership", "shared-kernel", "separate-ways"]) {
        const visual = visualOf(container, id);
        const chips = chipsOf(visual, "pattern");
        expect(chips, id).toHaveLength(1);
        const chip = chips[0];
        expect(paint(chip.nextElementSibling!, "fill"), id).toBe(COMPUTED.schwarz);
        expect(paint(chip, "fill"), id).toBe(COMPUTED.weiss);
        expect(paint(chip, "stroke"), id).toBe(paint(visual.querySelector("polyline")!, "stroke"));
      }
    } finally {
      modeler.destroy();
      container.remove();
    }
  });
});
