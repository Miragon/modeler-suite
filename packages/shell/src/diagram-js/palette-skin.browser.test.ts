import "diagram-js/assets/diagram-js.css";
import DiagramExport from "diagram-js";
import HandToolExport from "diagram-js/lib/features/hand-tool/index.js";
import LassoToolExport from "diagram-js/lib/features/lasso-tool/index.js";
import PaletteExport from "diagram-js/lib/features/palette/index.js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cdp, server, userEvent } from "vitest/browser";
import { shellModule } from "./module.js";
import type { ModuleDeclarationLike } from "./types.js";
import tokensCss from "../../fixtures/tokens/cd-tokens.generated.css?inline";
import shellCss from "../shell.css?inline";
import { iconMarkup, PALETTE_TOOL_ICON } from "../dom/icons.js";
import { mountShell } from "../dom/mount.js";
import type { ShellHandle } from "../dom/types.js";
import { connectDiagramJs } from "./connect.js";

/**
 * The palette skin in a real browser: Chromium reports the removal of the focused entry as a
 * focusout while the entry is still in the document, and diagram-js's drags listen to the real
 * pointer and keys on the document.
 */

interface Diagram {
  get<T>(name: string): T;
  destroy(): void;
}

type DiagramConstructor = new (options: {
  canvas: { container: HTMLElement };
  modules: ModuleDeclarationLike[];
}) => Diagram;

interface EventBusService {
  fire(type: string, data?: object): unknown;
  on(type: string, priority: number, listener: (event: never) => unknown): void;
}

interface ToolManagerService {
  isActive(tool: string): boolean;
}

interface DraggingService {
  context(): { prefix: string } | null;
}

interface PaletteService {
  registerProvider(provider: { getPaletteEntries(): Record<string, unknown> }): void;
}

function esDefault<T>(module: unknown): T {
  return ((module as { default?: T }).default ?? module) as T;
}

const Diagram = esDefault<DiagramConstructor>(DiagramExport);
const HandToolModule = esDefault<ModuleDeclarationLike>(HandToolExport);
const LassoToolModule = esDefault<ModuleDeclarationLike>(LassoToolExport);
const PaletteModule = esDefault<ModuleDeclarationLike>(PaletteExport);

/** The actions the provider stops offering, as a level or mode switch of a modeler does. */
const withdrawn = new Set<string>();

class ToolPaletteProvider {
  static $inject = ["palette", "lassoTool", "handTool"];
  constructor(
    palette: PaletteService,
    private readonly lassoTool: { activateSelection(event: Event): void },
    private readonly handTool: { activateHand(event: Event): void },
  ) {
    palette.registerProvider(this);
  }
  getPaletteEntries(): Record<string, unknown> {
    const entries: Record<string, unknown> = {
      "lasso-tool": {
        group: "tools",
        title: "Lasso",
        action: { click: (event: Event) => this.lassoTool.activateSelection(event) },
      },
      "hand-tool": {
        group: "tools",
        title: "Hand",
        action: { click: (event: Event) => this.handTool.activateHand(event) },
      },
      "create.box": { group: "shapes", title: "Box", action: { click: () => undefined } },
    };
    return Object.fromEntries(
      Object.entries(entries).filter(([actionName]) => !withdrawn.has(actionName)),
    );
  }
}

describe("the palette skin's behaviour", () => {
  const mounted: Array<{ diagram: Diagram; container: HTMLElement }> = [];

  afterEach(() => {
    for (const { diagram, container } of mounted.splice(0)) {
      diagram.destroy();
      container.remove();
    }
    withdrawn.clear();
  });

  function createDiagram(): Diagram {
    const container = document.createElement("div");
    container.style.cssText = "position:absolute;left:0;top:0;width:800px;height:600px";
    document.body.append(container);
    const diagram = new Diagram({
      canvas: { container },
      modules: [
        PaletteModule,
        LassoToolModule,
        HandToolModule,
        { __init__: ["toolPaletteProvider"], toolPaletteProvider: ["type", ToolPaletteProvider] },
        shellModule,
      ],
    });
    mounted.push({ diagram, container });
    return diagram;
  }

  function entry(diagram: Diagram, actionName: string): HTMLElement {
    const container = diagram.get<{ getContainer(): HTMLElement }>("canvas").getContainer();
    const element = container.querySelector(`.djs-palette [data-action="${actionName}"]`);
    if (!(element instanceof HTMLElement)) throw new Error(`no entry ${actionName}`);
    return element;
  }

  function rebuild(diagram: Diagram): void {
    diagram.get<EventBusService>("eventBus").fire("i18n.changed");
  }

  function toolUpdates(diagram: Diagram): Array<string | null> {
    const tools: Array<string | null> = [];
    diagram
      .get<EventBusService>("eventBus")
      .on("tool-manager.update", 500, (event: { tool: string | null }) => {
        tools.push(event.tool);
      });
    return tools;
  }

  describe("focus across a rebuild (#461)", () => {
    it("brings the keyboard focus back to the entry the rebuild replaced", async () => {
      const diagram = createDiagram();
      entry(diagram, "lasso-tool").focus();
      await userEvent.keyboard("{ArrowRight}");
      const hand = entry(diagram, "hand-tool");
      expect(document.activeElement).toBe(hand);

      rebuild(diagram);

      expect(entry(diagram, "hand-tool")).not.toBe(hand);
      expect(document.activeElement).toBe(entry(diagram, "hand-tool"));
      expect(entry(diagram, "hand-tool").tabIndex).toBe(0);
    });

    it("hands the keyboard focus to the tab stop when the rebuild no longer offers the focused entry", async () => {
      const diagram = createDiagram();
      entry(diagram, "lasso-tool").focus();
      await userEvent.keyboard("{End}");
      expect(document.activeElement).toBe(entry(diagram, "create.box"));
      withdrawn.add("create.box");

      rebuild(diagram);

      expect(document.querySelector('.djs-palette [data-action="create.box"]')).toBeNull();
      expect(document.activeElement).toBe(entry(diagram, "lasso-tool"));
      expect(entry(diagram, "lasso-tool").tabIndex).toBe(0);
    });

    it("leaves a focus that left the palette on the page when the palette rebuilds later", async () => {
      const diagram = createDiagram();
      const before = document.createElement("button");
      document.body.prepend(before);
      entry(diagram, "lasso-tool").focus();
      before.focus();
      before.remove();
      await Promise.resolve();

      rebuild(diagram);

      expect(document.activeElement).toBe(document.body);
    });
  });

  describe("a tool armed from the palette (#458)", () => {
    function state(diagram: Diagram, tool: string): [string | null, boolean, string | null] {
      return [
        entry(diagram, `${tool}-tool`).getAttribute("aria-pressed"),
        diagram.get<ToolManagerService>("toolManager").isActive(tool),
        diagram.get<DraggingService>("dragging").context()?.prefix ?? null,
      ];
    }

    it.each([
      { tool: "lasso", prefix: "lasso.selection" },
      { tool: "hand", prefix: "hand" },
    ])("is put down when Escape cancels the $tool armed by Space", async ({ tool, prefix }) => {
      const diagram = createDiagram();
      entry(diagram, `${tool}-tool`).focus();

      await userEvent.keyboard(" ");
      expect(state(diagram, tool)).toEqual(["true", true, prefix]);

      await userEvent.keyboard("{Escape}");
      expect(state(diagram, tool)).toEqual(["false", false, null]);
      expect(entry(diagram, `${tool}-tool`).classList.contains("highlighted-entry")).toBe(false);
    });

    it("is put down when Escape cancels the lasso a click armed, before the pointer moves", async () => {
      const diagram = createDiagram();

      await userEvent.click(entry(diagram, "lasso-tool"));
      expect(state(diagram, "lasso")).toEqual(["true", true, "lasso.selection"]);

      await userEvent.keyboard("{Escape}");
      expect(state(diagram, "lasso")).toEqual(["false", false, null]);
    });

    it("stays pressed until a click on the next tool's entry has armed that tool", async () => {
      const diagram = createDiagram();
      const tools = toolUpdates(diagram);

      await userEvent.click(entry(diagram, "lasso-tool"));
      await userEvent.click(entry(diagram, "hand-tool"));

      expect(tools).toEqual(["lasso", "hand"]);
      expect(state(diagram, "hand")).toEqual(["true", true, "hand"]);
      expect(entry(diagram, "lasso-tool").getAttribute("aria-pressed")).toBe("false");
    });
  });
});

/** A tool that changes the diagram, so the read-only lock disables it (guide §13.5). */
class SpaceToolPaletteProvider {
  static $inject = ["palette"];
  constructor(palette: PaletteService) {
    palette.registerProvider(this);
  }
  getPaletteEntries(): Record<string, unknown> {
    return {
      "space-tool": {
        group: "tools",
        title: "Space",
        html: `<div class="entry">${iconMarkup("hand", PALETTE_TOOL_ICON)}</div>`,
        action: { click: () => undefined },
      },
    };
  }
}

describe("the palette skin's look, with the tokens and the shell's stylesheet", () => {
  const stylesheets = [tokensCss, shellCss].map((css) => {
    const style = document.createElement("style");
    style.textContent = css;
    return style;
  });
  beforeAll(() => document.head.append(...stylesheets));
  afterAll(() => {
    for (const style of stylesheets) style.remove();
  });

  const mountedShells: Array<{ diagram: Diagram; shell: ShellHandle; root: HTMLElement }> = [];

  afterEach(async () => {
    if (server.browser === "chromium") {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    }
    for (const { diagram, shell, root } of mountedShells.splice(0)) {
      diagram.destroy();
      shell.destroy();
      root.remove();
    }
  });

  function mountReadOnly(): { shell: ShellHandle; space: HTMLElement } {
    const root = document.createElement("div");
    root.style.cssText = "position:absolute;left:0;top:0;width:1000px;height:700px";
    document.body.append(root);
    const shell = mountShell(root, { host: "ide" });
    const diagram = new Diagram({
      canvas: { container: shell.canvas },
      modules: [
        PaletteModule,
        {
          __init__: ["spaceToolPaletteProvider"],
          spaceToolPaletteProvider: ["type", SpaceToolPaletteProvider],
        },
        shellModule,
      ],
    });
    connectDiagramJs(shell, diagram, { contentBounds: () => undefined });
    mountedShells.push({ diagram, shell, root });
    shell.setReadOnly(true);
    const space = shell.root.querySelector<HTMLElement>('.djs-palette [data-action="space-tool"]');
    if (!space) throw new Error("no space entry");
    expect(space.getAttribute("aria-disabled")).toBe("true");
    return { shell, space };
  }

  /**
   * What `color: value` computes to inside `container`. The probe keeps its own colours under forced
   * colours, so a system colour resolves as itself.
   */
  function resolvedColor(container: HTMLElement, value: string): string {
    const probe = document.createElement("div");
    probe.style.forcedColorAdjust = "none";
    probe.style.color = value;
    container.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }

  /** The colours of the entry and its tool icon once their transitions have ended. */
  async function iconColors(entry: HTMLElement): Promise<[string, string]> {
    const icon = entry.querySelector("svg")!;
    await Promise.all(
      [...entry.getAnimations(), ...icon.getAnimations()].map((animation) => animation.finished),
    );
    return [getComputedStyle(entry).color, getComputedStyle(icon).color];
  }

  describe.runIf(server.browser === "chromium")("a disabled entry in forced colours (#480)", () => {
    // Chromium keeps a system colour the stylesheet sets and forces any other to CanvasText, which
    // the muted role turns into: the hover rule outside forced colours is just as specific.
    it("keeps its tool icon GrayText, also under the pointer", async () => {
      const { shell, space } = mountReadOnly();
      await cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "forced-colors", value: "active" }],
      });
      const grayText = resolvedColor(shell.root, "GrayText");
      expect(grayText).not.toBe(resolvedColor(shell.root, "CanvasText"));
      expect(getComputedStyle(space).forcedColorAdjust).not.toBe("none");

      expect(await iconColors(space)).toEqual([grayText, grayText]);
      await userEvent.hover(space);
      await vi.waitFor(async () => {
        expect(space.matches(":hover")).toBe(true);
        expect(await iconColors(space)).toEqual([grayText, grayText]);
      });
    });

    it("keeps it GrayText while diagram-js still marks it as the active tool", async () => {
      const { shell, space } = mountReadOnly();
      space.classList.add("highlighted-entry");
      await cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "forced-colors", value: "active" }],
      });
      const grayText = resolvedColor(shell.root, "GrayText");

      expect(await iconColors(space)).toEqual([grayText, grayText]);
      await userEvent.hover(space);
      await vi.waitFor(async () => {
        expect(space.matches(":hover")).toBe(true);
        expect(await iconColors(space)).toEqual([grayText, grayText]);
      });
    });
  });
});
