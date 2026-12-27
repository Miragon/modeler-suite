import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModuleDeclaration } from "didi";
import PaletteTooltip from "diagram-js/lib/features/palette/PaletteTooltip";
import { attachedHost } from "@miragon/modeler-api/conformance";
import {
  Modeler,
  createCollaborativeModeler,
  type CollaborativeWardleyModeler,
} from "../../src/index.js";
import teaShop from "./fixtures/tea-shop.wmap?raw";
import "../../src/assets/wardley.css";
import { wardleyPaletteModule } from "../../src/palette/index.js";
import { hoverTooltipTeardownModule } from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element as DiagramElement } from "diagram-js/lib/model/Types";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import type WardleyDrawTool from "../../src/draw-tool/WardleyDrawTool.js";
import { TEA_SHOP, pointerClick, pressKey, type LinkHandlers } from "./support/tea-shop-chrome.js";

// A palette entry's tooltip shows 300ms after the pointer enters it; a host may destroy the modeler
// before that (#400). The palette's own tooltip (the kit's `PaletteTooltip`) cancels its timer on
// `diagram.destroy`, but diagram-js's hover tooltip, which comes with its palette, does not, and a
// host may bring diagram-js's palette tooltip back.

const SHOW_DELAY_MS = 300;
const PAST_THE_DELAY_MS = SHOW_DELAY_MS + 300;

/** A host that leaves out diagram-js's hover tooltip, and the palette tooltip. */
const WITHOUT_HOVER_TOOLTIP: ModuleDeclaration = {
  hoverTooltip: ["value", null],
  paletteTooltip: ["value", null],
};

/** diagram-js's own palette tooltip, under a name of its own beside the kit's `PaletteTooltip`. */
const DIAGRAM_JS_PALETTE_TOOLTIP: ModuleDeclaration = {
  __init__: ["diagramJsPaletteTooltip"],
  diagramJsPaletteTooltip: ["type", PaletteTooltip],
};

function withDependencies(module: ModuleDeclaration): ModuleDeclaration[] {
  return [module, ...(module.__depends__ ?? []).flatMap(withDependencies)];
}

interface Mounted {
  modeler: CollaborativeWardleyModeler;
  host: HTMLElement;
}

const mounted: Mounted[] = [];

afterEach(() => {
  for (const { modeler, host } of mounted.splice(0)) {
    modeler.destroy();
    host.parentElement?.remove();
  }
});

async function mount(additionalModules: ModuleDeclaration[] = []): Promise<Mounted> {
  const modeler = createCollaborativeModeler({ additionalModules });
  const host = attachedHost();
  modeler.attachTo(host);
  mounted.push({ modeler, host });
  await modeler.importText(teaShop);
  return { modeler, host };
}

function lassoEntry(host: HTMLElement): Element {
  const entry = host.querySelector('.djs-palette-entries .entry[data-action="lasso-tool"]');
  if (!entry) throw new Error("the palette has no lasso entry");
  return entry;
}

/** The renderer's tooltip follows the pointer events, which tell a mouse from a touch. */
function pointPaletteEntry(host: HTMLElement): void {
  lassoEntry(host).dispatchEvent(
    new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
  );
}

/** diagram-js's tooltip follows `mouseover`. */
function mousePaletteEntry(host: HTMLElement): void {
  lassoEntry(host).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Errors that reach the window: a throw in a timer reaches no caller. */
function listenForWindowErrors(): { errors: string[]; stop(): void } {
  const errors: string[] = [];
  const onError = (event: ErrorEvent): void => {
    errors.push(String(event.error ?? event.message));
    event.preventDefault();
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    errors.push(String(event.reason));
    event.preventDefault();
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return {
    errors,
    stop: () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    },
  };
}

describe.each([
  { name: "the palette's own tooltip", modules: [], hover: pointPaletteEntry },
  {
    name: "diagram-js's hover tooltip, which a host brings back",
    modules: [DIAGRAM_JS_PALETTE_TOOLTIP],
    hover: mousePaletteEntry,
  },
])("$name", ({ modules, hover }) => {
  it("shows a hovered entry's tooltip after the delay", async () => {
    const { host } = await mount(modules);
    hover(host);
    expect(host.querySelector(".djs-hover-tooltip")).toBeNull();
    await vi.waitFor(() => expect(host.querySelector(".djs-hover-tooltip")).not.toBeNull(), {
      timeout: 5000,
    });
  });

  it("lets the host destroy the modeler before the tooltip shows", async () => {
    const { modeler, host } = await mount(modules);
    const watch = listenForWindowErrors();
    try {
      hover(host);
      modeler.destroy();
      await wait(PAST_THE_DELAY_MS);
    } finally {
      watch.stop();
    }
    expect(watch.errors).toEqual([]);
  });
});

describe("the palette's hover tooltip teardown", () => {
  it("lets a host that leaves out diagram-js's hover tooltip destroy the modeler", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const modeler = new Modeler({ container, additionalModules: [WITHOUT_HOVER_TOOLTIP] });
    try {
      modeler.get("canvas");
      expect(() => modeler.destroy()).not.toThrow();
    } finally {
      container.remove();
    }
  });

  it("comes with the palette module, for a host that builds its own modeler from it", () => {
    expect(withDependencies(wardleyPaletteModule)).toContain(hoverTooltipTeardownModule);
  });
});

function findByLabel(target: Modeler, label: string): WardleyShape {
  const shape = target
    .get<ElementRegistry>("elementRegistry")
    .find((el) => isWardleyShape(el) && el.wardleyLabel === label) as WardleyShape | undefined;
  if (!shape) throw new Error(`shape not found: ${label}`);
  return shape;
}

function canvasSvgOf(target: Modeler): SVGElement {
  return target.get<Canvas>("canvas").getContainer().querySelector(":scope > svg")!;
}

/** Ends whatever a tool or an entry started, so the next test starts from a quiet canvas. */
function stopTools(target: Modeler): void {
  target.get<Dragging>("dragging").cancel(true);
  target.get<WardleyDrawTool>("wardleyDrawTool").cancel();
}

describe("palette", () => {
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

  it("creates a component at the visible plot centre on Enter and starts naming it", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const canvas = target.get<Canvas>("canvas");
    const entry = target.container.querySelector<HTMLElement>(
      '.djs-palette .entry[data-action="create.component"]',
    )!;
    entry.focus();
    const before = target.exportMap().elements.length;
    const event = pressKey(entry, "Enter");
    expect(event.defaultPrevented).toBe(true);

    expect(target.exportMap().elements.length).toBe(before + 1);
    const selected = target.get<Selection>("selection").get() as unknown as WardleyShape[];
    expect(selected).toHaveLength(1);
    const created = selected[0]!;
    expect(created.wardleyType).toBe("component");
    const viewbox = canvas.viewbox();
    expect(created.x + created.width / 2).toBeCloseTo(viewbox.x + viewbox.width / 2, 0);
    expect(document.activeElement?.classList.contains("wardley-label-input")).toBe(true);
  });

  it.each(["lasso-tool", "draw-tool", "create.component", "create.pioneers"])(
    "hands the focus to the canvas after a pointer click on %s (guide §5.8)",
    async (action) => {
      const target = mount();
      await target.importDSL(TEA_SHOP);
      const entry = target.container.querySelector<HTMLElement>(
        `.djs-palette .entry[data-action="${action}"]`,
      )!;
      entry.focus();
      pointerClick(entry);
      expect(document.activeElement).toBe(canvasSvgOf(target));
      stopTools(target);
    },
  );

  it("hands the focus to the canvas when an entry is dragged out", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const entry = target.container.querySelector<HTMLElement>(
      '.djs-palette .entry[data-action="create.note"]',
    )!;
    entry.focus();
    entry.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(canvasSvgOf(target));
    stopTools(target);
  });

  it("keeps the focus on the entry for Enter, as a toolbar does", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const entry = target.container.querySelector<HTMLElement>(
      '.djs-palette .entry[data-action="lasso-tool"]',
    )!;
    entry.focus();
    pressKey(entry, "Enter");
    expect(document.activeElement).toBe(entry);
    stopTools(target);
  });

  it("draws the tools with the Lucide icons in currentColor, so the chrome colours them", () => {
    const target = mount();
    void target.get<Canvas>("canvas");
    for (const tool of ["lasso-tool", "draw-tool", "explore"]) {
      const glyph = target.container.querySelector(
        `.djs-palette .entry[data-action="${tool}"] svg`,
      );
      expect(glyph?.getAttribute("stroke"), tool).toBe("currentColor");
      expect(glyph?.getAttribute("fill"), tool).toBe("none");
      expect(glyph?.getAttribute("width"), tool).toBe("20");
    }
    const draw = target.container.querySelector('.djs-palette .entry[data-action="draw-tool"] svg');
    expect(draw?.innerHTML).toContain("M6.5 17.5 17.5 6.5");
  });

  describe("keyboard create placement", () => {
    it("does not drop a keyboard-created element onto a node near the centre", async () => {
      const target = mount();
      await target.importDSL(TEA_SHOP);
      const viewbox = target.get<Canvas>("canvas").viewbox();
      const kettle = findByLabel(target, "Kettle");
      // Close to, but not exactly on, the spot the keyboard path would pick.
      target.get<Modeling>("modeling").moveElements([kettle as unknown as DiagramElement], {
        x: viewbox.x + viewbox.width / 2 + 5 - (kettle.x + kettle.width / 2),
        y: viewbox.y + viewbox.height / 2 + 5 - (kettle.y + kettle.height / 2),
      });
      const entry = target.container.querySelector<HTMLElement>(
        '.djs-palette .entry[data-action="create.component"]',
      )!;
      entry.focus();
      pressKey(entry, "Enter");
      const created = target.get<Selection>("selection").get()[0] as unknown as WardleyShape;
      expect(created).not.toBe(kettle);
      const overlapX =
        Math.abs(created.x + created.width / 2 - (kettle.x + kettle.width / 2)) <
        (created.width + kettle.width) / 2;
      const overlapY =
        Math.abs(created.y + created.height / 2 - (kettle.y + kettle.height / 2)) <
        (created.height + kettle.height) / 2;
      expect(overlapX && overlapY).toBe(false);
    });
  });
});
