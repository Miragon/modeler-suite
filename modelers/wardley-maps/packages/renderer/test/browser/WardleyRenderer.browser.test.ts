// Pull the real stylesheet in so layout (getBBox) matches production. src/index.ts also imports it.
import "../../src/assets/wardley.css";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { Modeler, NavigatedViewer, type WardleyViewerOptions } from "../../src/index.js";
import {
  isWardleyShape,
  type WardleyConnection,
  type WardleyShape,
} from "../../src/model/di-types.js";
import { TEA_SHOP, type LinkHandlers } from "./support/tea-shop-chrome.js";
import { EVOLVED_TEA_SHOP, box, findByLabel, intersects, partsOf } from "./support/drawn-parts.js";
import { COLORS, FONT, LINK_BADGE_CLASS } from "../../src/draw/styles.js";
import { MIRAGON } from "../../src/theme/palette.js";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type WardleyLinkEditing from "../../src/link-editing/WardleyLinkEditing.js";
import type { WardleyElementFactory } from "../../src/elements/index.js";
import type { WardleyModeling } from "../../src/modeling/index.js";

describe("canvas rendering", () => {
  const TEA_SHOP = EVOLVED_TEA_SHOP;

  describe("canvas rendering (real browser DOM)", () => {
    let container: HTMLElement;
    let modeler: Modeler;
    let registry: ElementRegistry;

    beforeEach(() => {
      container = document.createElement("div");
      container.style.width = "1280px";
      container.style.height = "860px";
      document.body.appendChild(container);
      modeler = new Modeler({ container });
      registry = modeler.get<ElementRegistry>("elementRegistry");
    });

    afterEach(() => {
      modeler.destroy();
      container.remove();
    });

    function gfx(label: string): SVGGElement {
      return registry.getGraphics(findByLabel(registry, label)) as SVGGElement;
    }

    function parts(label: string) {
      return partsOf(registry, label);
    }

    describe("evolve labels", () => {
      it("groups every movement visual and keeps the evolve drag handle", async () => {
        await modeler.importDSL(TEA_SHOP);
        const { movement, target, targetLabel } = parts("Kettle");
        expect(movement).not.toBeNull();
        expect(target?.getAttribute("class")).toBe("wardley-evolve-handle");
        expect(targetLabel?.textContent).toBe("Kettle");
        // underlay + dashed line + arrow + target circle + target label
        expect(movement!.children).toHaveLength(5);
      });

      it("moves the source name left of its circle for a short rightward evolve", async () => {
        await modeler.importDSL(`title Short
component Online Ordering [0.8, 0.55]
evolve Online Ordering 0.6`);
        const { name, ring, target, targetLabel } = parts("Online Ordering");
        expect(getComputedStyle(name).textAnchor).toBe("end");
        expect(box(name).right).toBeLessThanOrEqual(box(ring).left);
        expect(intersects(box(name), box(target!))).toBe(false);
        expect(intersects(box(name), box(targetLabel!))).toBe(false);
        expect(intersects(box(target!), box(targetLabel!))).toBe(false);
      });

      it("puts the target name on the far side of a leftward evolve", async () => {
        await modeler.importDSL(`title Leftward
component Legacy CRM [0.25, 0.75]
evolve Legacy CRM 0.55`);
        const { name, ring, target, targetLabel } = parts("Legacy CRM");
        expect(getComputedStyle(targetLabel!).textAnchor).toBe("end");
        expect(box(targetLabel!).right).toBeLessThanOrEqual(box(target!).left);
        expect(getComputedStyle(name).textAnchor).toBe("start");
        expect(box(name).left).toBeGreaterThanOrEqual(box(ring).right);
        expect(intersects(box(name), box(targetLabel!))).toBe(false);
      });

      it("renders the evolve `label [dx, dy]` offset from the canonical target slot", async () => {
        await modeler.importDSL(`title Offset
component Payment Processing [0.6, 0.3]
evolve Payment Processing 0.7`);
        const plain = box(parts("Payment Processing").targetLabel!);
        await modeler.importDSL(`title Offset
component Payment Processing [0.6, 0.3]
evolve Payment Processing 0.7 label [10, 20]`);
        const zoom = modeler.get<Canvas>("canvas").zoom();
        const moved = box(parts("Payment Processing").targetLabel!);
        expect((moved.left - plain.left) / zoom).toBeCloseTo(10, 0);
        expect((moved.top - plain.top) / zoom).toBeCloseTo(20, 0);
        expect(modeler.exportDSL()).toContain("evolve Payment Processing 0.7 label [10, 20]");
      });

      it("draws a paper-coloured knock-out under the evolve line of a pipeline anchor", async () => {
        await modeler.importDSL(`title Pipeline evolve
component Shop [0.5, 0.4]
pipeline Shop [0.3, 0.8]
evolve Shop 0.62`);
        const shop = registry.find(
          (el) => isWardleyShape(el) && el.wardleyType === "component",
        ) as WardleyShape;
        const underlay = (registry.getGraphics(shop) as SVGGElement).querySelector(
          ".wardley-movement-underlay",
        ) as SVGLineElement;
        expect(underlay).not.toBeNull();
        expect(getComputedStyle(underlay).stroke).toBe("rgb(255, 255, 255)");
        expect(parseFloat(getComputedStyle(underlay).strokeWidth)).toBeGreaterThan(1.5);
      });
    });

    describe("canon and colours", () => {
      it("titles attitude regions canonically, above the region", async () => {
        await modeler.importDSL(`title Regions
townplanners [0.35, 0.72, 0.05, 0.99]
pioneers [1, 0.02, 0.7, 0.3]`);
        const titleOf = (kind: string) => {
          const shape = registry.find(
            (el) => isWardleyShape(el) && el.attitudeKind === kind,
          ) as WardleyShape;
          const graphics = registry.getGraphics(shape) as SVGGElement;
          return {
            title: graphics.querySelector(".wardley-attitude-title")!,
            frame: graphics.querySelector(".djs-visual > rect")!,
          };
        };
        const townPlanners = titleOf("townplanners");
        expect(townPlanners.title.textContent).toBe("Town Planners");
        expect(box(townPlanners.title).bottom).toBeLessThanOrEqual(box(townPlanners.frame).top);
        expect(townPlanners.title.getAttribute("style") ?? "").toContain("fill: rgb(11, 122, 85)");
        // At the top of the plot there is no room above, so the title stays inside the corner.
        const pioneers = titleOf("pioneers");
        expect(pioneers.title.textContent).toBe("Pioneers");
        expect(box(pioneers.title).top).toBeGreaterThanOrEqual(box(pioneers.frame).top);
      });

      it("ignores a stored region label: regions are unlabelled as in OWM", async () => {
        await modeler.importDSL(`title Regions
settlers [0.6, 0.3, 0.4, 0.6]`);
        const settlers = registry.find(
          (el) => isWardleyShape(el) && el.attitudeKind === "settlers",
        ) as WardleyShape;
        settlers.wardleyLabel = "Team Alpha";
        modeler.get<EventBus>("eventBus").fire("element.changed", { element: settlers });
        const title = (registry.getGraphics(settlers) as SVGGElement).querySelector(
          ".wardley-attitude-title",
        );
        expect(title?.textContent).toBe("Settlers");
      });

      it("keeps the evolve knock-out and the colours of a selected component (no filter)", async () => {
        await modeler.importDSL(TEA_SHOP);
        const underlay = gfx("Kettle").querySelector(".wardley-movement-underlay")!;
        expect(getComputedStyle(underlay).visibility).toBe("visible");
        modeler.get<Selection>("selection").select(findByLabel(registry, "Kettle"));
        expect(getComputedStyle(underlay).visibility).toBe("visible");
        const circle = gfx("Kettle").querySelector(".djs-visual circle")!;
        expect(getComputedStyle(circle).filter).toBe("none");
      });

      it("keeps the inertia bar clear of the default name label", async () => {
        await modeler.importDSL(`title Inertia
component Legacy [0.5, 0.5] inertia`);
        const graphics = gfx("Legacy");
        const bar = graphics.querySelector(".djs-visual > line")!;
        const name = graphics.querySelector(".wardley-name-label")!;
        const zoom = modeler.get<Canvas>("canvas").zoom();
        expect((box(name).left - box(bar).right) / zoom).toBeGreaterThanOrEqual(6);
      });

      it("draws dependencies in the design-system kontur grey and text in Geist", async () => {
        await modeler.importDSL(TEA_SHOP);
        const edge = registry.find((el) => !isWardleyShape(el) && "waypoints" in el)!;
        const line = (registry.getGraphics(edge) as SVGGElement).querySelector("polyline")!;
        expect(getComputedStyle(line).stroke).toBe("rgb(143, 138, 138)");
        expect(COLORS.dependency).toBe(MIRAGON.kontur);
        const name = parts("Kettle").name;
        expect(getComputedStyle(name).fontFamily).toBe(
          FONT.family.replace(/'/g, '"').replace('"Geist",', "Geist,"),
        );
      });

      it("draws a `style dark` map like any other: the directive round-trips, nothing turns navy", async () => {
        await modeler.importDSL(`title Dark
style dark
component Kettle [0.43, 0.35]`);
        expect(container.className).not.toMatch(/wardley-dark/);
        expect(getComputedStyle(container).backgroundColor).toBe("rgb(249, 247, 247)");
        const stageLabel = container.querySelector(".layer-wardley-axes .wardley-axis-text")!;
        expect(getComputedStyle(stageLabel).fill).toBe("rgb(107, 102, 102)");
        expect(modeler.exportDSL()).toContain("style dark");
      });
    });
  });
});

describe("linked elements", () => {
  const LINKED_MAP = `title Linked
url Payment URL [details/payment.wmap]
url Docs URL [https://example.com/docs]
url Trap URL [javascript:alert(1)]
component Kettle [0.43, 0.35] url(Docs URL)
submap Payment [0.6, 0.5] url(Payment URL)
component Trap [0.3, 0.7] url(Trap URL)
component Power [0.1, 0.71]`;

  type Mount = Modeler | NavigatedViewer;

  let mounted: Mount | undefined;
  let container: HTMLElement | undefined;

  afterEach(() => {
    mounted?.destroy();
    container?.remove();
    mounted = undefined;
    container = undefined;
  });

  async function mount(
    Type: typeof Modeler | typeof NavigatedViewer,
    options: Pick<WardleyViewerOptions, "openRelativeLink"> = {},
  ): Promise<Mount> {
    container = document.createElement("div");
    document.body.appendChild(container);
    mounted = new Type({ container, width: 1024, height: 768, ...options });
    await mounted.importDSL(LINKED_MAP);
    return mounted;
  }

  function shapeOf(target: Mount, label: string): WardleyShape {
    const shape = target
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isWardleyShape(element) && element.wardleyLabel === label);
    if (!shape) throw new Error(`shape not found: ${label}`);
    return shape as WardleyShape;
  }

  function badgeOf(target: Mount, label: string): SVGGElement | null {
    return target.container.querySelector<SVGGElement>(
      `.djs-shape[data-element-id="${shapeOf(target, label).id}"] .${LINK_BADGE_CLASS}`,
    );
  }

  function centerOf(element: Element): { x: number; y: number } {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  describe("linked elements", () => {
    it("marks a component and a submap whose link the editor opens, at their lower left", async () => {
      const target = await mount(Modeler, { openRelativeLink: () => {} });

      for (const label of ["Kettle", "Payment"]) {
        const badge = badgeOf(target, label);
        expect(badge, label).not.toBeNull();
        expect(badge!.getAttribute("aria-hidden"), label).toBe("true");
        const node = target.container.querySelector(
          `.djs-shape[data-element-id="${shapeOf(target, label).id}"] .djs-visual > :first-child`,
        )!;
        const badgeCenter = centerOf(badge!);
        const nodeCenter = centerOf(node);
        expect(badgeCenter.x, label).toBeLessThan(nodeCenter.x);
        expect(badgeCenter.y, label).toBeGreaterThan(nodeCenter.y);
      }
    });

    it("draws in the link role and takes no pointer, so a click on it selects the element", async () => {
      const target = await mount(Modeler, { openRelativeLink: () => {} });
      const badge = badgeOf(target, "Kettle")!;
      const style = getComputedStyle(badge);
      const probe = document.createElement("span");
      probe.style.color = "var(--cd-ui-link)";
      target.container.appendChild(probe);

      expect(style.color).toBe(getComputedStyle(probe).color);
      expect(style.pointerEvents).toBe("none");
      const { x, y } = centerOf(badge.querySelector("circle")!);
      expect(document.elementFromPoint(x, y)?.closest(`.${LINK_BADGE_CLASS}`)).toBeNull();
      probe.remove();
    });

    it("marks no element whose link the editor can't open, nor one without a link", async () => {
      const target = await mount(Modeler);

      expect(badgeOf(target, "Kettle")).not.toBeNull();
      expect(badgeOf(target, "Payment")).toBeNull();
      expect(badgeOf(target, "Trap")).toBeNull();
      expect(badgeOf(target, "Power")).toBeNull();
    });

    it("marks nothing in the viewer, which opens no links", async () => {
      const target = await mount(NavigatedViewer, { openRelativeLink: () => {} });

      expect(target.container.querySelector(`.${LINK_BADGE_CLASS}`)).toBeNull();
    });

    it("follows the link as it is set, removed and brought back", async () => {
      const target = await mount(Modeler, { openRelativeLink: () => {} });
      const linkEditing = target.get<WardleyLinkEditing>("wardleyLinkEditing");
      const commandStack = target.get<CommandStack>("commandStack");

      expect(linkEditing.setLink(shapeOf(target, "Power"), "power.wmap")).toBe(true);
      expect(badgeOf(target, "Power")).not.toBeNull();
      expect(linkEditing.setLink(shapeOf(target, "Kettle"), "")).toBe(true);
      expect(badgeOf(target, "Kettle")).toBeNull();
      commandStack.undo();
      expect(badgeOf(target, "Kettle")).not.toBeNull();
    });

    it("gives a shape made on the canvas a whole businessObject when the modeling links it", async () => {
      const target = await mount(Modeler, { openRelativeLink: () => {} });
      const created = target
        .get<WardleyElementFactory>("wardleyElementFactory")
        .createNew("component", "Brand New");
      target
        .get<Modeling>("modeling")
        .createShape(
          created as unknown as Shape,
          { x: 400, y: 300 },
          target.get<Canvas>("canvas").getRootElement() as Shape,
        );

      target.get<WardleyModeling>("wardleyModeling").setLink(created, "brand-new.wmap");

      expect(created.businessObject).toMatchObject({
        id: created.id,
        elementType: "component",
        label: "Brand New",
        url: "brand-new.wmap",
      });
      expect((target as Modeler).exportDSL()).toMatch(/^component Brand New \[.+\] url\(.+\)$/m);
    });

    it("is left out of the export", async () => {
      const target = await mount(Modeler, { openRelativeLink: () => {} });
      expect(target.container.querySelectorAll(`.${LINK_BADGE_CLASS}`)).toHaveLength(2);

      const { svg } = await (target as Modeler).saveSVG();

      expect(svg).not.toContain(LINK_BADGE_CLASS);
      expect(target.container.querySelectorAll(`.${LINK_BADGE_CLASS}`)).toHaveLength(2);
    });
  });
});

describe("emphasis of the drawn elements", () => {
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

  describe("hover and selection emphasis", () => {
    it("shows the dashed interaction outline on hover and keeps the colours (guide §10.4)", async () => {
      const target = mount();
      await target.importDSL(TEA_SHOP);
      const kettle = findByLabel(target, "Kettle");
      const canvas = target.get<Canvas>("canvas");
      const gfx = canvas.getGraphics(kettle);
      // diagram-js creates the outline lazily, on the first hover or selection.
      const outline = target
        .get<{ createOutline(element: unknown): SVGElement }>("outline")
        .createOutline(kettle);
      expect(getComputedStyle(outline).visibility).toBe("hidden");
      canvas.addMarker(kettle, "hover");
      expect(getComputedStyle(outline).visibility).toBe("visible");
      expect(getComputedStyle(outline).stroke).toBe("rgb(51, 93, 229)");
      const circle = gfx.querySelector(".djs-visual circle")!;
      expect(getComputedStyle(circle).filter).toBe("none");
    });

    it("marks a selected connection with a darker, thicker line", async () => {
      const target = mount();
      await target.importDSL(TEA_SHOP);
      const connection = target
        .get<ElementRegistry>("elementRegistry")
        .find((el) => (el as { wardleyType?: string }).wardleyType === "dependency")!;
      const line = target
        .get<Canvas>("canvas")
        .getGraphics(connection as unknown as WardleyConnection)
        .querySelector(".djs-visual > polyline")!;
      const idleWidth = parseFloat(getComputedStyle(line).strokeWidth);
      target.get<Selection>("selection").select(connection);
      expect(parseFloat(getComputedStyle(line).strokeWidth)).toBeGreaterThan(idleWidth);
      expect(getComputedStyle(line).stroke).toBe("rgb(29, 29, 29)");
    });
  });

  describe("flow link emphasis", () => {
    it("keeps the flow colour on a selected flow link and only thickens it", async () => {
      const target = mount();
      await target.importDSL(`${TEA_SHOP}\nBusiness +> Power`);
      const flow = target
        .get<ElementRegistry>("elementRegistry")
        .find((el) => (el as { wardleyType?: string }).wardleyType === "flow")!;
      const visual = target
        .get<Canvas>("canvas")
        .getGraphics(flow as unknown as WardleyConnection)
        .querySelector(".djs-visual")!;
      const line = visual.querySelector("polyline")!;
      const idleStroke = getComputedStyle(line).stroke;
      const idleWidth = parseFloat(getComputedStyle(line).strokeWidth);
      target.get<Selection>("selection").select(flow);
      expect(getComputedStyle(line).stroke).toBe(idleStroke);
      expect(parseFloat(getComputedStyle(line).strokeWidth)).toBeGreaterThan(idleWidth);
    });
  });
});
