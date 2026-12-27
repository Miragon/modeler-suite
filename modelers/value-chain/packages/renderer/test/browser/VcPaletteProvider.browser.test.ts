import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { createEmptyDocument } from "@miragon/value-chain-schema-model";
import { Modeler, isVcShape, type VcShape } from "../../src/index.js";
import "../../src/assets/value-chain.css";
import type { ModuleDeclaration } from "didi";
import PaletteTooltip from "diagram-js/lib/features/palette/PaletteTooltip";
import { vcPaletteModule } from "../../src/palette/index.js";
import { hoverTooltipTeardownModule } from "@miragon/modeler-diagram-js";

describe("the palette", () => {
  interface PaletteEntryLike {
    group: string;
    title?: string;
    shortcut?: string;
    separator?: boolean;
  }

  function createHost(): HTMLDivElement {
    const host = document.createElement("div");
    host.style.width = "1024px";
    host.style.height = "768px";
    document.body.appendChild(host);
    return host;
  }

  function keyboardClick(entry: Element): void {
    entry.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
  }

  describe("palette", () => {
    let host: HTMLDivElement;
    let modeler: Modeler;
    const freeAreaCenter = { x: 400, y: 300 };

    beforeEach(() => {
      host = createHost();
      modeler = new Modeler({ container: host, freeArea: { center: () => freeAreaCenter } });
      modeler.importDocument(createEmptyDocument("Palette"));
    });

    afterEach(() => {
      modeler.destroy();
      host.remove();
    });

    function shapes(): VcShape[] {
      return modeler.get<ElementRegistry>("elementRegistry").filter(isVcShape) as VcShape[];
    }

    function entry(action: string): HTMLElement {
      const found = host.querySelector<HTMLElement>(`.djs-palette [data-action="${action}"]`);
      if (!found) throw new Error(`no palette entry ${action}`);
      return found;
    }

    it("lists Lasso, Hand, Space and Connect, then Step and Organizational unit", () => {
      const entries = modeler.get<Palette>("palette").getEntries() as Record<
        string,
        PaletteEntryLike
      >;
      expect(Object.keys(entries)).toEqual([
        "lasso-tool",
        "hand-tool",
        "space-tool",
        "global-connect-tool",
        "create.step",
        "create.org-unit",
      ]);
      expect(Object.values(entries).some((candidate) => candidate.separator)).toBe(false);
      expect(
        Object.values(entries).map(({ title, shortcut }) =>
          shortcut ? [title, shortcut] : [title],
        ),
      ).toEqual([
        ["Lasso", "L"],
        ["Hand", "H"],
        ["Space", "S"],
        ["Connect", "C"],
        ["Step"],
        ["Organizational unit"],
      ]);
    });

    it("puts no native title on an entry, so only the chrome tooltip names it", () => {
      const entries = [...host.querySelectorAll(".djs-palette [data-action]")];
      expect(entries.length).toBe(6);
      expect(entries.filter((element) => element.hasAttribute("title"))).toEqual([]);
    });

    it("creates a step at the free area's centre on Enter or Space, selected and in edit", () => {
      keyboardClick(entry("create.step"));

      const [created] = shapes();
      expect(created?.vcType).toBe("step");
      expect(created!.x + created!.width / 2).toBe(freeAreaCenter.x);
      expect(created!.y + created!.height / 2).toBe(freeAreaCenter.y);
      expect(modeler.get<Selection>("selection").get()).toEqual([created]);
      expect(host.querySelector(".djs-direct-editing-parent")).not.toBeNull();
    });

    it("steps 24px diagonally while the centre is taken", () => {
      keyboardClick(entry("create.org-unit"));
      keyboardClick(entry("create.org-unit"));

      const centres = shapes().map((shape) => [
        shape.x + shape.width / 2,
        shape.y + shape.height / 2,
      ]);
      expect(centres).toEqual([
        [400, 300],
        [424, 324],
      ]);
    });

    it("lets a pointer click start the create that follows the pointer", () => {
      entry("create.step").dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
      );
      expect(shapes()).toEqual([]);
      expect(modeler.get<{ context(): unknown }>("dragging").context()).toBeTruthy();
    });
  });

  describe("palette free area", () => {
    let host: HTMLDivElement;
    let modeler: Modeler | undefined;

    beforeEach(() => {
      host = createHost();
    });

    afterEach(() => {
      modeler?.destroy();
      host.remove();
    });

    /** Where Enter on Step places the step, with the canvas size the options were read at. */
    function placedCentre(options: ConstructorParameters<typeof Modeler>[0]): {
      centre: [number, number];
      size: { width: number; height: number };
    } {
      modeler = new Modeler({ container: host, ...options });
      modeler.importDocument(createEmptyDocument("Palette"));
      const step = host.querySelector<HTMLElement>('.djs-palette [data-action="create.step"]')!;
      keyboardClick(step);
      const [created] = modeler
        .get<ElementRegistry>("elementRegistry")
        .filter(isVcShape) as VcShape[];
      return {
        centre: [created!.x + created!.width / 2, created!.y + created!.height / 2],
        size: modeler.get<Canvas>("canvas").getSize(),
      };
    }

    // An empty diagram opens at 100% with its origin top left: container pixels are diagram units.
    it("centres in the container without the insets freeArea gives", () => {
      const insets = { top: 30, right: 24, bottom: 20, left: 40 };
      const { centre, size } = placedCentre({ freeArea: { insets: () => insets } });
      expect(centre).toEqual([
        insets.left + (size.width - insets.left - insets.right) / 2,
        insets.top + (size.height - insets.top - insets.bottom) / 2,
      ]);
    });

    it("centres an axis the insets leave no room on in the whole container", () => {
      const { centre, size } = placedCentre({
        freeArea: { insets: () => ({ top: 5000, right: 0, bottom: 5000, left: 0 }) },
      });
      expect(centre).toEqual([size.width / 2, size.height / 2]);
    });
  });
});

describe("the palette's hover tooltip", () => {
  // The palette's own tooltip (the kit's `PaletteTooltip`) cancels its timer on `diagram.destroy`, but
  // diagram-js's hover tooltip, which comes with its palette, does not: a host that brings
  // diagram-js's palette tooltip back gets its tooltip 300ms after the pointer enters an entry, and
  // may destroy the modeler before that (#400).

  const SHOW_DELAY_MS = 300;
  const PAST_THE_DELAY_MS = SHOW_DELAY_MS + 300;

  /** A host that leaves out diagram-js's hover tooltip; the kit's `PaletteTooltip` does not use it. */
  const WITHOUT_HOVER_TOOLTIP: ModuleDeclaration = {
    hoverTooltip: ["value", null],
  };

  function withDependencies(module: ModuleDeclaration): ModuleDeclaration[] {
    return [module, ...(module.__depends__ ?? []).flatMap(withDependencies)];
  }

  /** diagram-js's own palette tooltip, under a name of its own beside the kit's `PaletteTooltip`. */
  const diagramJsPaletteTooltipModule: ModuleDeclaration = {
    __init__: ["diagramJsPaletteTooltip"],
    diagramJsPaletteTooltip: ["type", PaletteTooltip],
  };

  interface Mounted {
    modeler: Modeler;
    wrapper: HTMLElement;
  }

  const mounted: Mounted[] = [];

  afterEach(() => {
    for (const { modeler, wrapper } of mounted.splice(0)) {
      modeler.destroy();
      wrapper.remove();
    }
  });

  function mount(): Mounted {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:absolute;left:0;top:0;width:1024px;height:768px";
    const host = document.createElement("div");
    host.style.cssText = "width:100%;height:100%";
    wrapper.append(host);
    document.body.append(wrapper);
    const modeler = new Modeler({
      container: host,
      additionalModules: [diagramJsPaletteTooltipModule],
    });
    mounted.push({ modeler, wrapper });
    modeler.importDocument(createEmptyDocument("Palette tooltip"));
    return { modeler, wrapper };
  }

  function hoverPaletteEntry(wrapper: HTMLElement): void {
    const entry = wrapper.querySelector('.djs-palette-entries .entry[data-action="lasso-tool"]');
    if (!entry) throw new Error("the palette has no lasso entry");
    entry.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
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

  describe("diagram-js's hover tooltip on the palette", () => {
    it("shows a hovered entry's tooltip after the delay", async () => {
      const { wrapper } = mount();
      hoverPaletteEntry(wrapper);
      expect(wrapper.querySelector(".djs-hover-tooltip")).toBeNull();
      await vi.waitFor(() => expect(wrapper.querySelector(".djs-hover-tooltip")).not.toBeNull(), {
        timeout: 5000,
      });
    });

    it("lets the host destroy the modeler before the tooltip shows", async () => {
      const { modeler, wrapper } = mount();
      const watch = listenForWindowErrors();
      try {
        hoverPaletteEntry(wrapper);
        modeler.destroy();
        await wait(PAST_THE_DELAY_MS);
      } finally {
        watch.stop();
      }
      expect(watch.errors).toEqual([]);
    });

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
      expect(withDependencies(vcPaletteModule)).toContain(hoverTooltipTeardownModule);
    });
  });
});
