import { afterEach, describe, expect, it } from "vitest";
import type { ModuleDeclaration } from "didi";
import * as api from "../../src/index.js";
import wardleyCss from "../../src/assets/wardley.css?raw";
import { Modeler } from "../../src/index.js";
import "../../src/assets/wardley.css";
import { type LinkHandlers } from "./support/tea-shop-chrome.js";

describe("public API", () => {
  it("exports every Wardley module the Modeler is built from, for custom editors", () => {
    const modeler = new api.Modeler();
    const modules = (modeler as unknown as { _getModules(): ModuleDeclaration[] })._getModules();
    const exported = new Set<unknown>(Object.values(api));
    const ownService =
      /^(wardley|mapResize|mapProjection|pipelineGroup|evolution|stageSnapping|panConstraint)/u;
    const wardleyModules = modules.filter(
      (module) =>
        module === api.canvasAccessibilityModule ||
        Object.keys(module).some((name) => ownService.test(name)),
    );
    expect(wardleyModules.length).toBeGreaterThan(10);
    for (const module of wardleyModules) {
      expect(exported.has(module), JSON.stringify(Object.keys(module))).toBe(true);
    }
    modeler.destroy();
  });

  it("leaves the keyboard shortcuts dialog and the PNG to the shell, keeping their data and helpers (#258)", () => {
    expect(api).not.toHaveProperty("createShortcutsDialog");
    expect(api).not.toHaveProperty("svgToPng");
    expect(api).not.toHaveProperty("blobToBase64");
    expect(wardleyCss).not.toContain(".wardley-shortcuts");
    for (const kept of [
      api.mapShortcuts,
      api.mapMenu,
      api.createMapDialog,
      api.createTitleDialog,
    ]) {
      expect(kept).toBeTypeOf("function");
    }
  });
});

describe("styles stay with the Wardley editor", () => {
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

  it("keeps a host page’s own --cd-* tokens over the vendored copy", () => {
    mount();
    const style = document.createElement("style");
    style.textContent = ":root { --cd-blau: rgb(1, 2, 3); }";
    // Before the renderer's stylesheet: only the cascade layer lets the host's value win.
    document.head.prepend(style);
    try {
      expect(getComputedStyle(document.documentElement).getPropertyValue("--cd-blau").trim()).toBe(
        "rgb(1, 2, 3)",
      );
    } finally {
      style.remove();
    }
  });
});
