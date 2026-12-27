/// <reference types="@vitest/browser-playwright" />

import "../../src/assets/wardley.css";
import { afterEach, describe, expect, test, it, vi, beforeEach } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type { AppearanceRequest } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape, Element as DiagramElement } from "diagram-js/lib/model/Types";
import {
  WARDLEY_THEMES,
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeWardleyModeler,
  type CollaborativeWardleyOptions,
  type Modeler,
} from "../../src/index.js";
import type WardleyElementFactory from "../../src/elements/WardleyElementFactory.js";
import type WardleyLabelEditing from "../../src/label-editing/WardleyLabelEditing.js";
import type { WardleyShape } from "../../src/model/di-types.js";
import { gesturesOf, centreOf, mouse, type Point } from "./support/gesture-harness.js";
import teaShop from "./fixtures/tea-shop.wmap?raw";
import type { ModuleDeclaration } from "didi";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import platformStrategy from "./fixtures/platform-strategy.wmap?raw";
import { cdp, page as browserPage } from "vitest/browser";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import { POPUP_PROVIDER_ID } from "../../src/popup/index.js";
import { NOTE_COLORS } from "../../src/draw/styles.js";
import type WardleyColorPicker from "../../src/color-picker/WardleyColorPicker.js";

describe("appearance", () => {
  // The `appearance` surface of contract 1.5, following the kit's appearance case
  // (packages/api/README.md, "Cases for the 1.5 surfaces").

  const mountedModelers: CollaborativeWardleyModeler[] = [];
  const hostWrappers: HTMLElement[] = [];
  const page = document.documentElement;

  afterEach(() => {
    page.removeAttribute("data-cd-theme");
    page.removeAttribute("data-cd-kontrast");
    for (const modeler of mountedModelers.splice(0)) modeler.destroy();
    for (const wrapper of hostWrappers.splice(0)) wrapper.remove();
  });

  function mount(modeler: CollaborativeWardleyModeler): HTMLElement {
    const host = attachedHost();
    hostWrappers.push(host.parentElement ?? host);
    modeler.attachTo(host);
    mountedModelers.push(modeler);
    return host;
  }

  const VIEW_STATE = { x: 120, y: 80, width: 640, height: 480 };

  /** Every request a host may send, typed or not: listed, unlisted and unknown themes and contrasts. */
  const REQUESTS: readonly unknown[] = [
    { theme: "light" },
    { theme: "light", contrast: "normal" },
    { theme: "light", contrast: "high" },
    { theme: "dark" },
    { theme: "dark", contrast: "high" },
    { theme: "sepia", contrast: "high" },
    { theme: "sepia", contrast: "loud" },
    {},
    undefined,
    null,
    "dark",
  ];

  function set(modeler: CollaborativeWardleyModeler, request: unknown): void {
    modeler.appearance.set(request as AppearanceRequest);
  }

  function addComponent(modeler: CollaborativeWardleyModeler): void {
    const diagram = gesturesOf(modeler).diagram();
    const component = diagram
      .get<WardleyElementFactory>("wardleyElementFactory")
      .createNew("component", "Added Component");
    diagram
      .get<Modeling>("modeling")
      .createShape(
        component as unknown as Shape,
        { x: 400, y: 300 },
        diagram.get<Canvas>("canvas").getRootElement() as Shape,
      );
  }

  /** The map with one edit on its history, an element revealed and a panned view. */
  async function editedMap(modeler: CollaborativeWardleyModeler): Promise<string> {
    await modeler.importText(teaShop);
    addComponent(modeler);
    const [first] = modeler.elements.list();
    if (!first || !modeler.elements.reveal(first.id)) throw new Error("nothing to reveal");
    modeler.setViewState(VIEW_STATE);
    return teaShop;
  }

  const COLOUR_PROPERTIES = /color|fill|stroke|shadow|image|scheme/;

  /** The computed colours of every element the modeler drew into `host`, transitions finished. */
  function colours(host: HTMLElement): string[] {
    const read = () =>
      [...host.querySelectorAll("*")].map((element) => {
        const style = getComputedStyle(element);
        const values: string[] = [];
        for (let index = 0; index < style.length; index += 1) {
          const property = style.item(index);
          if (COLOUR_PROPERTIES.test(property)) {
            values.push(`${property}: ${style.getPropertyValue(property)}`);
          }
        }
        return `${element.tagName} ${element.getAttribute("class") ?? ""} { ${values.join("; ")} }`;
      });
    read();
    for (const animation of document.getAnimations()) {
      try {
        animation.finish();
      } catch {
        animation.cancel();
      }
    }
    return read();
  }

  function labelField(modeler: CollaborativeWardleyModeler): HTMLTextAreaElement | null {
    return gesturesOf(modeler)
      .diagram()
      .get<Canvas>("canvas")
      .getContainer()
      .querySelector<HTMLTextAreaElement>("textarea.wardley-label-input");
  }

  /** The harness's `openInteraction`: types into Kettle's name editor without committing. */
  function openInteraction(modeler: CollaborativeWardleyModeler): void {
    const diagram = gesturesOf(modeler).diagram();
    const kettle = diagram.get<ElementRegistry>("elementRegistry").get("cmp_kettle");
    diagram.get<WardleyLabelEditing>("wardleyLabelEditing").activate(kettle as WardleyShape);
    const field = labelField(modeler);
    if (!field) throw new Error("no label editor opened");
    field.value = "typed, not committed";
  }

  function commitInteraction(modeler: CollaborativeWardleyModeler): void {
    labelField(modeler)?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
  }

  describe("appearance (the kit's appearance case)", () => {
    test("lists light only, the same on every read, every instance and the viewer", () => {
      const modeler = createCollaborativeModeler();
      const other = createCollaborativeModeler();
      const viewer = createCollaborativeViewer();
      mountedModelers.push(modeler, other, viewer);
      const { themes } = modeler.appearance;
      expect(themes).toEqual(["light"]);
      expect(new Set(themes).size).toBe(themes.length);
      expect(modeler.appearance.themes).toBe(themes);
      expect(other.appearance.themes).toBe(themes);
      expect(viewer.appearance.themes).toBe(themes);
      expect(themes).toBe(WARDLEY_THEMES);
      expect(Object.isFrozen(themes)).toBe(true);
    });

    test("takes a request before attachTo and before the first import, for the first frame", async () => {
      const modeler = createCollaborativeModeler();
      const container = gesturesOf(modeler).diagram().container;
      expect(container.hasAttribute("data-cd-theme")).toBe(false);
      expect(() => set(modeler, { theme: "dark", contrast: "high" })).not.toThrow();
      mount(modeler);
      expect(() => set(modeler, { theme: "dark", contrast: "high" })).not.toThrow();
      await modeler.importText(teaShop);
      expect(container.getAttribute("data-cd-theme")).toBe("light");
      expect(container.getAttribute("data-cd-kontrast")).toBe("hoch");
    });

    test("is view state: no change event, the same exports, history, view and selection", async () => {
      const modeler = createCollaborativeModeler();
      mount(modeler);
      await editedMap(modeler);
      const commandStack = gesturesOf(modeler).diagram().get<CommandStack>("commandStack");
      let changes = 0;
      modeler.onContentChanged(() => (changes += 1));
      const text = modeler.exportText();
      const image = await gesturesOf(modeler).exportImage();
      const view = modeler.getViewState();
      const selection = modeler.elements.selection();
      expect(selection).toHaveLength(1);

      for (const request of REQUESTS) {
        expect(() => set(modeler, request)).not.toThrow();
        expect(changes).toBe(0);
        expect(modeler.exportText()).toBe(text);
        expect(await gesturesOf(modeler).exportImage()).toBe(image);
        expect(modeler.getViewState()).toEqual(view);
        expect(modeler.elements.selection()).toEqual(selection);
        expect(commandStack.canUndo()).toBe(true);
        expect(commandStack.canRedo()).toBe(false);
      }
      commandStack.undo();
      expect(modeler.exportText()).toBe(teaShop);
      expect(commandStack.canUndo()).toBe(false);
    });

    test("stays light on a dark page, and holds the requested contrast on any page", async () => {
      const modeler = createCollaborativeModeler();
      const host = mount(modeler);
      await editedMap(modeler);
      const [fallback] = modeler.appearance.themes;
      set(modeler, { theme: fallback, contrast: "normal" });
      const normal = colours(host);
      set(modeler, { theme: fallback, contrast: "high" });
      const high = colours(host);
      expect(high).not.toEqual(normal);

      page.setAttribute("data-cd-theme", "dark");
      page.setAttribute("data-cd-kontrast", "hoch");
      for (const theme of ["dark", "sepia"]) {
        set(modeler, { theme, contrast: "normal" });
        expect(colours(host)).toEqual(normal);
        set(modeler, { theme, contrast: "high" });
        expect(colours(host)).toEqual(high);
      }

      set(modeler, { theme: "dark" });
      await modeler.importText(teaShop);
      const imported = colours(host);
      page.removeAttribute("data-cd-theme");
      page.removeAttribute("data-cd-kontrast");
      expect(colours(host)).toEqual(imported);
      set(modeler, { theme: "dark", contrast: "high" });
      const importedHigh = colours(host);
      page.setAttribute("data-cd-theme", "dark");
      expect(colours(host)).toEqual(importedHigh);
      expect(importedHigh).not.toEqual(imported);
    });

    test("commits no open label editor, and keeps it open with its typed name", async () => {
      const reference = createCollaborativeModeler();
      mount(reference);
      await reference.importText(teaShop);
      openInteraction(reference);
      commitInteraction(reference);
      const committed = reference.exportText();
      expect(committed).toContain("typed, not committed");

      const modeler = createCollaborativeModeler();
      mount(modeler);
      await modeler.importText(teaShop);
      let changes = 0;
      modeler.onContentChanged(() => (changes += 1));
      openInteraction(modeler);
      for (const request of REQUESTS) set(modeler, request);
      expect(changes).toBe(0);
      expect(modeler.exportText()).toBe(teaShop);
      const edit = gesturesOf(modeler)
        .diagram()
        .get<WardleyLabelEditing>("wardleyLabelEditing")
        .getActiveEdit();
      expect(edit).toMatchObject({ elementId: "cmp_kettle", value: "typed, not committed" });
      commitInteraction(modeler);
      expect(modeler.exportText()).toBe(committed);
    });

    test("on the viewer: light, and view state only", async () => {
      const viewer = createCollaborativeViewer();
      const host = mount(viewer);
      await viewer.importText(teaShop);
      const text = viewer.exportText();
      const image = await gesturesOf(viewer).exportImage();
      set(viewer, { theme: "light" });
      const normal = colours(host);
      page.setAttribute("data-cd-theme", "dark");
      set(viewer, { theme: "dark" });
      expect(colours(host)).toEqual(normal);
      expect(viewer.exportText()).toBe(text);
      expect(await gesturesOf(viewer).exportImage()).toBe(image);
    });

    test("does nothing after destroy()", () => {
      const modeler = createCollaborativeModeler();
      mount(modeler);
      const container = gesturesOf(modeler).diagram().container;
      modeler.destroy();
      expect(() => set(modeler, { theme: "light", contrast: "high" })).not.toThrow();
      expect(container.hasAttribute("data-cd-kontrast")).toBe(false);
    });
  });
});

describe("the factory options", () => {
  const MAP = `title Options
component Kettle [0.43, 0.35]
component Power [0.1, 0.71]
Kettle -> Power`;

  const INSETS = { top: 88, right: 324, bottom: 64, left: 24 };
  /** Enter on a palette entry is a keyboard creation only inside a host chrome. */
  const shellStandIn: ModuleDeclaration = { modelerShell: ["value", { host: "web" }] };

  const mounted: Array<{ host: HTMLElement; modeler: CollaborativeWardleyModeler }> = [];

  afterEach(() => {
    for (const { host, modeler } of mounted.splice(0)) {
      modeler.destroy();
      host.remove();
    }
  });

  async function mount(
    options: CollaborativeWardleyOptions = {},
    create = createCollaborativeModeler,
  ): Promise<CollaborativeWardleyModeler> {
    const host = document.createElement("div");
    host.style.width = "1600px";
    host.style.height = "1000px";
    document.body.appendChild(host);
    const modeler = create(options);
    modeler.attachTo(host);
    mounted.push({ host, modeler });
    await modeler.importText(MAP);
    return modeler;
  }

  function canvasOf(modeler: CollaborativeWardleyModeler): Canvas {
    return modeler.diagram.get<Canvas>("canvas");
  }

  /** Cmd/Ctrl+Z on the canvas after one edit: whether the canvas took the key and undid it. */
  function undoByKey(modeler: CollaborativeWardleyModeler): {
    prevented: boolean;
    undone: boolean;
  } {
    const diagram = modeler.diagram as Modeler;
    diagram.setTitle("Edited");
    const svg = canvasOf(modeler).getContainer().querySelector<SVGSVGElement>(":scope > svg")!;
    svg.focus();
    const event = new KeyboardEvent("keydown", {
      key: "z",
      metaKey: true,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    svg.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      undone: !modeler.exportText().includes("title Edited"),
    };
  }

  /** The plot's centre in screen px from the container's top left. */
  function plotCentreOnScreen(modeler: CollaborativeWardleyModeler): { x: number; y: number } {
    const viewbox = canvasOf(modeler).viewbox();
    return {
      x: (1190 / 2 - viewbox.x) * viewbox.scale,
      y: (776 / 2 - viewbox.y) * viewbox.scale,
    };
  }

  describe("the factory options of contract 1.2", () => {
    it("undoRedoKeys: false leaves Cmd/Ctrl+Z to the host", async () => {
      expect(undoByKey(await mount())).toEqual({ prevented: true, undone: true });
      expect(undoByKey(await mount({ undoRedoKeys: false }))).toEqual({
        prevented: false,
        undone: false,
      });
    });

    it("freeArea: { insets }: the import fits the plot into the free rectangle", async () => {
      for (const create of [createCollaborativeModeler, createCollaborativeViewer]) {
        const centre = plotCentreOnScreen(
          await mount({ freeArea: { insets: () => INSETS } }, create),
        );
        expect(centre.x).toBeCloseTo(24 + (1600 - 348) / 2, 0);
        expect(centre.y).toBeCloseTo(88 + (1000 - 152) / 2, 0);
      }
    });

    it("freeArea: { center } places a keyboard-created element there", async () => {
      const point = { x: 300, y: 250 };
      const modeler = await mount({
        additionalModules: [shellStandIn],
        freeArea: { center: () => point },
      });
      const entry = canvasOf(modeler)
        .getContainer()
        .querySelector<HTMLElement>('.djs-palette .entry[data-action="create.component"]')!;
      entry.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
      const [created] = modeler.diagram
        .get<Selection>("selection")
        .get() as unknown as WardleyShape[];
      expect(created!.x + created!.width / 2).toBeCloseTo(point.x, 0);
      expect(created!.y + created!.height / 2).toBeCloseTo(point.y, 0);
    });

    it("fitOnImport: false leaves the view to the host", async () => {
      const zoomedIn = { x: 100, y: 50, width: 800, height: 500 };
      const viewAfterImport = async (modeler: CollaborativeWardleyModeler) => {
        modeler.setViewState(zoomedIn);
        const before = canvasOf(modeler).viewbox();
        expect(before.scale).toBeCloseTo(2, 3);
        await modeler.importText(`${MAP}\ncomponent Grid [0.2, 0.9]`);
        const after = canvasOf(modeler).viewbox();
        return {
          before: [before.x, before.y, before.scale],
          after: [after.x, after.y, after.scale],
        };
      };

      const kept = await viewAfterImport(await mount({ fitOnImport: false }));
      expect(kept.after).toEqual(kept.before);
      const fitted = await viewAfterImport(await mount());
      expect(fitted.after[2]).toBeCloseTo(1, 3);
    });
  });

  describe("the renderer's own factory options", () => {
    it("openRelativeLink reaches the context pad of the editing mount", async () => {
      const openRelativeLink = vi.fn();
      const modeler = await mount({ openRelativeLink });
      await modeler.importText(`title Linked
url Spec [details/kettle.wmap]
component Kettle [0.43, 0.35] url(Spec)`);

      const kettle = modeler.diagram.get<ElementRegistry>("elementRegistry").get("cmp_kettle");
      modeler.diagram.get<Selection>("selection").select(kettle as DiagramElement);
      await new Promise(requestAnimationFrame);
      canvasOf(modeler)
        .getContainer()
        .querySelector<HTMLElement>('.djs-context-pad.open .entry[data-action="open-link"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));

      expect(openRelativeLink.mock.calls).toEqual([["details/kettle.wmap"]]);
    });

    it("openExternalLink and chooseLinkTarget reach the context pad of the editing mount", async () => {
      const openExternalLink = vi.fn();
      const chooseLinkTarget = vi.fn(() => Promise.resolve("details/kettle.wmap"));
      const modeler = await mount({ openExternalLink, chooseLinkTarget });
      await modeler.importText(`title Linked
url Spec [https://example.com/kettle]
component Kettle [0.43, 0.35] url(Spec)`);

      const kettle = modeler.diagram.get<ElementRegistry>("elementRegistry").get("cmp_kettle");
      modeler.diagram.get<Selection>("selection").select(kettle as DiagramElement);
      await new Promise(requestAnimationFrame);
      const pad = canvasOf(modeler)
        .getContainer()
        .querySelector<HTMLElement>(".djs-context-pad.open")!;
      for (const action of ["open-link", "link-map"]) {
        pad
          .querySelector<HTMLElement>(`.entry[data-action="${action}"]`)!
          .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
      }

      expect(openExternalLink.mock.calls).toEqual([["https://example.com/kettle"]]);
      expect(chooseLinkTarget).toHaveBeenCalledTimes(1);
    });
  });

  describe("elements.bounds", () => {
    it("reads the live box of a listed element in diagram coordinates", async () => {
      const modeler = await mount();
      const kettle = modeler.elements.list().find((element) => element.name === "Kettle")!;
      const box = modeler.elements.bounds(kettle.id)!;
      const shape = modeler.diagram
        .get<{ get(id: string): WardleyShape }>("elementRegistry")
        .get(kettle.id);
      expect(box).toEqual({ x: shape.x, y: shape.y, width: shape.width, height: shape.height });

      canvasOf(modeler).zoom(2);
      expect(modeler.elements.bounds(kettle.id)).toEqual(box);
    });

    it("answers by the id the document gives an element created on the canvas", async () => {
      const modeler = await mount();
      const diagram = modeler.diagram as Modeler;
      const created = diagram
        .get<WardleyElementFactory>("wardleyElementFactory")
        .createNew("component", "Brand New") as unknown as Shape;
      diagram
        .get<Modeling>("modeling")
        .createShape(created, { x: 400, y: 300 }, canvasOf(modeler).getRootElement() as Shape);

      expect(created.id).not.toBe("cmp_brand_new");
      expect(modeler.elements.bounds("cmp_brand_new")).toMatchObject({
        width: created.width,
        height: created.height,
      });
      expect(modeler.elements.bounds(created.id)).toBeUndefined();
      expect(modeler.elements.bounds("cmp_missing")).toBeUndefined();
    });

    it("answers nothing once the modeler is destroyed", async () => {
      const modeler = await mount();
      const [first] = modeler.elements.list();
      modeler.destroy();
      expect(modeler.elements.bounds(first!.id)).toBeUndefined();
    });
  });
});

describe("a destroy from a listener", () => {
  // #380, #373: a host may destroy the modeler from any listener (#170). A destroy from the change
  // listener at a drop, a create without a pointer or a paste placed with a click tore the map down
  // while diagram-js and the palette still selected the new element on it, and a later change
  // listener of the same delivery was still called. The teardown now waits until the handler of the
  // input has returned, and no delivery reaches a listener after `destroy()` or after its
  // unsubscribe. The release of every Wardley gesture is in `WardleyInteraction.browser.test.ts`.

  let modeler: CollaborativeWardleyModeler;
  let host: HTMLElement;
  const errors: unknown[] = [];
  const collectError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
  const collectRejection = (event: PromiseRejectionEvent) => errors.push(event.reason);

  beforeEach(async () => {
    errors.length = 0;
    window.addEventListener("error", collectError);
    window.addEventListener("unhandledrejection", collectRejection);
    host = attachedHost();
    modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    await modeler.importText(teaShop);
  });

  afterEach(() => {
    window.removeEventListener("error", collectError);
    window.removeEventListener("unhandledrejection", collectRejection);
    modeler.destroy();
    (host.parentElement ?? host).remove();
  });

  /** The steps a create defers by a task (its name editor) have run by then. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  /**
   * The handler of the input that started a drag has returned: the release or the key that ends it
   * comes in a handler of its own, as it does for a user.
   */
  const handlerReturned = () => Promise.resolve();

  /**
   * Read before the destroy, since reading a service afterwards would build a fresh diagram. Once
   * the input's handler and the steps it deferred have run: no error reached the window, the drag
   * and the canvas are gone, a second destroy throws nothing, and the modeler keeps the text of the
   * map it tore down: the one it had at the destroy, or the one drawn by the host's call that
   * reached the listener.
   */
  function destroyedCleanly(): (textKept: string | undefined) => Promise<void> {
    const dragging = gesturesOf(modeler).diagram().get<Dragging>("dragging");
    const svg = gesturesOf(modeler).canvasSvg();
    return async (textKept) => {
      await settle();
      expect(errors).toEqual([]);
      expect(textKept).toBeDefined();
      expect(dragging.context()).toBeFalsy();
      expect(svg.isConnected).toBe(false);
      expect(() => modeler.destroy()).not.toThrow();
      expect(modeler.interaction.active()).toBe(false);
      expect(modeler.exportText()).toBe(textKept);
    };
  }

  function componentCount(text: string): number {
    return text.split("\n").filter((line) => line.startsWith("component ")).length;
  }

  function pressCanvasKey(key: string, init: KeyboardEventInit = {}): void {
    const svg = gesturesOf(modeler).canvasSvg();
    svg.focus();
    svg.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }),
    );
  }

  /** A spot of the plot right of the tea shop's components. */
  function freeSpot(): Point {
    return gesturesOf(modeler).clientAt({ x: 500, y: 330 });
  }

  describe("a destroy from the interaction listener when it hears the gesture end (#380)", () => {
    describe.each(["move", "create"] as const)("a %s", (kind) => {
      test.each([
        { ending: "drop", changes: 1 },
        { ending: "cancel", changes: 0 },
      ] as const)(
        "at its $ending: nothing throws and no later listener hears of it",
        async ({ ending, changes }) => {
          const expectDestroyedCleanly = destroyedCleanly();
          const before = modeler.exportText();
          let textAtDestroy: string | undefined;
          modeler.interaction.onChange((active) => {
            if (active) return;
            textAtDestroy = modeler.exportText();
            modeler.destroy();
          });
          const later: boolean[] = [];
          modeler.interaction.onChange((active) => later.push(active));
          let changed = 0;
          modeler.onContentChanged(() => (changed += 1));

          const gesture = await gesturesOf(modeler).startGesture(kind);
          await handlerReturned();
          gesture[ending]();

          expect(later).toEqual([true]);
          await expectDestroyedCleanly(textAtDestroy);
          expect(later).toEqual([true]);
          expect(changed).toBe(changes);
          const created = kind === "create" ? changes : 0;
          expect(componentCount(textAtDestroy ?? "")).toBe(componentCount(before) + created);
        },
      );
    });
  });

  describe("a destroy from the change listener of an element the user made (#380, #373)", () => {
    /** Each makes one change; the change comes in the handler of the input's last step. */
    const changes = [
      {
        what: "the drop of a move",
        components: 0,
        make: async () => {
          const gesture = await gesturesOf(modeler).startGesture("move");
          await handlerReturned();
          gesture.drop();
        },
      },
      {
        what: "a click on the palette's Component, placed with a click on the canvas",
        components: 1,
        make: async () => {
          const gesture = await gesturesOf(modeler).startGesture("create");
          await handlerReturned();
          gesture.drop();
        },
      },
      {
        what: "Enter or Space on the palette's Component (a click without a pointer)",
        components: 1,
        make: async () => {
          const entry = gesturesOf(modeler).paletteEntry("create.component");
          mouse(entry, "click", centreOf(entry), { detail: 0 });
        },
      },
      {
        what: "a paste that follows the pointer, placed with a click",
        components: 1,
        make: async () => {
          gesturesOf(modeler)
            .diagram()
            .get<Selection>("selection")
            .select(gesturesOf(modeler).shapeNamed("Cup") as unknown as DiagramElement);
          pressCanvasKey("c", { ctrlKey: true });
          gesturesOf(modeler).diagram().get<Selection>("selection").select(null);
          mouse(gesturesOf(modeler).canvasSvg(), "mousemove", freeSpot());
          pressCanvasKey("v", { ctrlKey: true });
          await handlerReturned();
          gesturesOf(modeler).enterCanvas();
          mouse(document, "mousemove", freeSpot());
          mouse(gesturesOf(modeler).canvasSvg(), "mouseup", freeSpot());
        },
      },
    ];

    test.each(changes)(
      "$what: nothing throws, and neither a later change listener nor the selection listener hears more",
      async ({ components, make }) => {
        const expectDestroyedCleanly = destroyedCleanly();
        const before = modeler.exportText();
        const selections: string[][] = [];
        modeler.elements.onSelection((ids) => selections.push(ids));
        let textAtDestroy: string | undefined;
        let selectionsAtDestroy = -1;
        modeler.onContentChanged(() => {
          textAtDestroy = modeler.exportText();
          selectionsAtDestroy = selections.length;
          modeler.destroy();
        });
        let later = 0;
        modeler.onContentChanged(() => (later += 1));

        await make();

        await expectDestroyedCleanly(textAtDestroy);
        expect(later).toBe(0);
        expect(selections).toHaveLength(selectionsAtDestroy);
        expect(textAtDestroy).not.toBe(before);
        expect(componentCount(textAtDestroy ?? "")).toBe(componentCount(before) + components);
      },
    );
  });

  describe("no delivery reaches a listener that an earlier listener of it unsubscribed", () => {
    test("of a change", async () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.onContentChanged(() => unsubscribeLater());
      let later = 0;
      unsubscribeLater = modeler.onContentChanged(() => (later += 1));

      (await gesturesOf(modeler).startGesture("move")).drop();

      expect(later).toBe(0);
      expect(errors).toEqual([]);
    });

    test("of the interaction", async () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.interaction.onChange(() => unsubscribeLater());
      const later: boolean[] = [];
      unsubscribeLater = modeler.interaction.onChange((active) => later.push(active));

      (await gesturesOf(modeler).startGesture("move")).cancel();

      expect(later).toEqual([]);
      expect(errors).toEqual([]);
    });

    test("of the selection", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.elements.onSelection(() => unsubscribeLater());
      const later: string[][] = [];
      unsubscribeLater = modeler.elements.onSelection((ids) => later.push(ids));

      modeler.elements.reveal(modeler.elements.list()[0]?.id ?? "");

      expect(later).toEqual([]);
    });

    test("of the selection, also when the earlier listener unsubscribed itself first", () => {
      const unsubscribes: (() => void)[] = [];
      unsubscribes.push(
        modeler.elements.onSelection(() => {
          for (const unsubscribe of unsubscribes) unsubscribe();
        }),
      );
      const later: string[][] = [];
      unsubscribes.push(modeler.elements.onSelection((ids) => later.push(ids)));

      modeler.elements.reveal(modeler.elements.list()[0]?.id ?? "");

      expect(later).toEqual([]);
    });
  });

  test("no later selection listener hears of a selection whose first listener destroyed the modeler", async () => {
    modeler.elements.reveal(modeler.elements.list()[0]?.id ?? "");
    const expectDestroyedCleanly = destroyedCleanly();
    const text = modeler.exportText();
    modeler.elements.onSelection(() => modeler.destroy());
    const later: string[][] = [];
    modeler.elements.onSelection((ids) => later.push(ids));

    // diagram-js clears the selection as it activates the move.
    await gesturesOf(modeler).startGesture("move");

    await expectDestroyedCleanly(text);
    expect(later).toEqual([]);
  });

  // #415: a host's own call that reaches a listener goes on with the map once the listener has
  // returned. `reveal` scrolls to the element after its selection listener, and an import draws the
  // map after it ended a held gesture and after the clear that empties the selection, so a destroy()
  // from those listeners tears the map down once the call has returned.
  describe("a destroy from a listener that a host's call reaches (#415)", () => {
    test.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "reveal on the $mount: it scrolls to the element first, and nothing reaches the host afterwards",
      async ({ create }) => {
        const revealHost = attachedHost();
        const revealing = create();
        revealing.attachTo(revealHost);
        await revealing.importText(teaShop);
        const { x, y, width, height } = gesturesOf(revealing)
          .diagram()
          .get<Canvas>("canvas")
          .viewbox();
        revealing.setViewState({ x: x + 5000, y: y + 5000, width, height });
        const steps: string[] = [];
        const eventBus = gesturesOf(revealing).diagram().get<EventBus>("eventBus");
        eventBus.on("canvas.viewbox.changing", () => steps.push("scroll"));
        eventBus.on("diagram.destroy", () => steps.push("teardown"));
        const svg = gesturesOf(revealing).canvasSvg();
        const text = revealing.exportText();
        revealing.elements.onSelection(() => revealing.destroy());
        const later: unknown[] = [];
        revealing.elements.onSelection((ids) => later.push(ids));
        revealing.interaction.onChange((active) => later.push(active));
        revealing.onContentChanged(() => later.push("change"));

        try {
          expect(revealing.elements.reveal(gesturesOf(revealing).shapeNamed("Cup").id)).toBe(true);
          expect(steps).toEqual(["scroll"]);
          await settle();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["scroll", "teardown"]);
          expect(svg.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => revealing.destroy()).not.toThrow();
          expect(revealing.exportText()).toBe(text);
        } finally {
          (revealHost.parentElement ?? revealHost).remove();
        }
      },
    );

    /** The text a fresh viewer exports once it has imported `text`. */
    async function exportedAfterImporting(text: string): Promise<string> {
      const referenceHost = attachedHost();
      const reference = createCollaborativeViewer();
      reference.attachTo(referenceHost);
      try {
        await reference.importText(text);
        return reference.exportText();
      } finally {
        reference.destroy();
        (referenceHost.parentElement ?? referenceHost).remove();
      }
    }

    /**
     * When the import has drawn and when the teardown runs, in order. The listeners return nothing:
     * diagram-js's event bus stops a delivery at a listener that returns a value.
     */
    function recordImportSteps(diagram: CollaborativeWardleyModeler): string[] {
      const steps: string[] = [];
      const eventBus = gesturesOf(diagram).diagram().get<EventBus>("eventBus");
      eventBus.on("import.done", () => {
        steps.push("drawn");
      });
      eventBus.on("diagram.destroy", () => {
        steps.push("teardown");
      });
      return steps;
    }

    // Decision 3 of batch 12 on #170: the import draws on the live map, the teardown waits until its
    // call has returned, and its Promise rejects, as one that waits when the modeler is destroyed.
    test.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "an import on the $mount, whose clear empties the selection: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async ({ create }) => {
        const imported = await exportedAfterImporting(platformStrategy);
        const importHost = attachedHost();
        const importing = create();
        importing.attachTo(importHost);
        try {
          await importing.importText(teaShop);
          importing.elements.reveal(gesturesOf(importing).shapeNamed("Cup").id);
          const steps = recordImportSteps(importing);
          const svg = gesturesOf(importing).canvasSvg();
          const heard: string[][] = [];
          importing.elements.onSelection((ids) => {
            heard.push(ids);
            importing.destroy();
          });
          const later: unknown[] = [];
          importing.elements.onSelection((ids) => later.push(ids));
          importing.interaction.onChange((active) => later.push(active));
          importing.onContentChanged(() => later.push("change"));

          const result = importing.importText(platformStrategy);

          expect(steps).toEqual(["drawn"]);
          await expect(result).rejects.toThrow("The modeler was destroyed.");
          expect(heard).toEqual([[]]);
          await settle();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["drawn", "teardown"]);
          expect(svg.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => importing.destroy()).not.toThrow();
          expect(importing.exportText()).toBe(imported);
          // The selection the import brings back after it has drawn the map built no new one.
          expect(importing.diagram.container.querySelector(".djs-container")).toBeNull();
        } finally {
          (importHost.parentElement ?? importHost).remove();
        }
      },
    );

    test.each(["move", "create"] as const)(
      "an import that ends a held %s, heard by the interaction listener: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async (kind) => {
        const imported = await exportedAfterImporting(platformStrategy);
        const expectDestroyedCleanly = destroyedCleanly();
        await gesturesOf(modeler).startGesture(kind);
        await handlerReturned();
        expect(modeler.interaction.active()).toBe(true);
        const steps = recordImportSteps(modeler);
        const heard: boolean[] = [];
        modeler.interaction.onChange((active) => {
          heard.push(active);
          modeler.destroy();
        });
        const later: unknown[] = [];
        modeler.interaction.onChange((active) => later.push(active));
        modeler.elements.onSelection((ids) => later.push(ids));
        modeler.onContentChanged(() => later.push("change"));

        const result = modeler.importText(platformStrategy);

        expect(steps).toEqual(["drawn"]);
        await expect(result).rejects.toThrow("The modeler was destroyed.");
        expect(heard).toEqual([false]);
        await expectDestroyedCleanly(imported);
        expect(steps).toEqual(["drawn", "teardown"]);
        expect(later).toEqual([]);
      },
    );

    // The modeler's import selects again what was selected before it, once it has drawn the map.
    test("an import that brings the selection back, heard by the selection listener: it rejects as destroyed, and nothing reaches the host afterwards", async () => {
      const imported = await exportedAfterImporting(teaShop);
      const expectDestroyedCleanly = destroyedCleanly();
      modeler.elements.reveal(gesturesOf(modeler).shapeNamed("Cup").id);
      const selected = modeler.elements.selection();
      expect(selected).toHaveLength(1);
      const heard: string[][] = [];
      modeler.elements.onSelection((ids) => {
        heard.push(ids);
        if (ids.length > 0) modeler.destroy();
      });
      const later: unknown[] = [];
      modeler.elements.onSelection((ids) => later.push(ids));
      modeler.interaction.onChange((active) => later.push(active));
      modeler.onContentChanged(() => later.push("change"));

      await expect(modeler.importText(teaShop)).rejects.toThrow("The modeler was destroyed.");

      expect(heard).toEqual([[], selected]);
      await expectDestroyedCleanly(imported);
      expect(later).toEqual([[]]);
    });

    // A destroy that comes after the import's call has returned, from no listener of the import,
    // leaves an import that has drawn by then to resolve, as in every other renderer.
    test("an import that has drawn when its call returns resolves, though the host destroys the modeler right after that call", async () => {
      modeler.elements.reveal(gesturesOf(modeler).shapeNamed("Cup").id);
      const steps = recordImportSteps(modeler);
      const heard: string[][] = [];
      modeler.elements.onSelection((ids) => heard.push(ids));

      const result = modeler.importText(platformStrategy);
      expect(steps).toEqual(["drawn"]);
      modeler.destroy();

      await expect(result).resolves.toEqual({ warnings: [] });
      await settle();
      expect(errors).toEqual([]);
      expect(steps).toEqual(["drawn", "teardown"]);
      // The selection from before the import is not brought back on the destroyed modeler.
      expect(heard).toEqual([[]]);
    });
  });
});

describe("high contrast", () => {
  // The surfaces and focus rings of the canvas chrome in high contrast (guide §5.3, §5.14, §6, §12):
  // no shadow, a 3px ring, under the nearest mode carrier (guide §10.2). The popovers and dialogs are
  // in popover.browser.test.ts, the inline editors in WardleyLabelEditing.browser.test.ts.

  const page = document.documentElement;
  const modelers: CollaborativeWardleyModeler[] = [];
  const wrappers: HTMLElement[] = [];

  afterEach(() => {
    page.removeAttribute("data-cd-theme");
    page.removeAttribute("data-cd-kontrast");
    for (const modeler of modelers.splice(0)) modeler.destroy();
    for (const wrapper of wrappers.splice(0)) wrapper.remove();
  });

  interface Mode {
    page?: { theme: string; kontrast?: string };
    request?: { theme: "light"; contrast: "normal" | "high" };
  }

  async function mapIn(mode: Mode): Promise<CollaborativeWardleyModeler> {
    if (mode.page) {
      page.setAttribute("data-cd-theme", mode.page.theme);
      if (mode.page.kontrast) page.setAttribute("data-cd-kontrast", mode.page.kontrast);
    }
    const modeler = createCollaborativeModeler();
    if (mode.request) modeler.appearance.set(mode.request);
    const host = attachedHost();
    wrappers.push(host.parentElement ?? host);
    modeler.attachTo(host);
    modelers.push(modeler);
    await modeler.importText(teaShop);
    return modeler;
  }

  function nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  function kettleOf(modeler: CollaborativeWardleyModeler): WardleyShape {
    const kettle = gesturesOf(modeler)
      .diagram()
      .get<ElementRegistry>("elementRegistry")
      .get("cmp_kettle");
    if (!kettle) throw new Error("no Kettle on the map");
    return kettle as unknown as WardleyShape;
  }

  function within<T extends HTMLElement>(scope: ParentNode, selector: string): T {
    const found = scope.querySelector<T>(selector);
    if (!found) throw new Error(`nothing matches ${selector}`);
    return found;
  }

  async function openContextPad(modeler: CollaborativeWardleyModeler): Promise<HTMLElement> {
    const diagram = gesturesOf(modeler).diagram();
    diagram.get<Selection>("selection").select(kettleOf(modeler) as unknown as DiagramElement);
    await nextFrame();
    return within(diagram.container, ".djs-context-pad.open");
  }

  async function openSettingsPopup(modeler: CollaborativeWardleyModeler): Promise<HTMLElement> {
    const diagram = gesturesOf(modeler).diagram();
    diagram
      .get<PopupMenu>("popupMenu")
      .open(kettleOf(modeler) as unknown as DiagramElement, POPUP_PROVIDER_ID, { x: 300, y: 120 });
    await nextFrame();
    return within(diagram.container, ".djs-popup.wardley-element-settings");
  }

  function closeSettingsPopup(modeler: CollaborativeWardleyModeler): void {
    gesturesOf(modeler).diagram().get<PopupMenu>("popupMenu").close();
  }

  function openColourPicker(modeler: CollaborativeWardleyModeler): HTMLElement {
    const diagram = gesturesOf(modeler).diagram();
    diagram.get<WardleyColorPicker>("wardleyColorPicker").open(kettleOf(modeler), 200, 200);
    return within(diagram.container, ".wardley-color-picker");
  }

  function closeColourPicker(modeler: CollaborativeWardleyModeler): void {
    gesturesOf(modeler).diagram().get<WardleyColorPicker>("wardleyColorPicker").close();
  }

  function paletteOf(modeler: CollaborativeWardleyModeler): HTMLElement {
    return within(gesturesOf(modeler).diagram().container, ".djs-palette.wardley-palette");
  }

  /** diagram-js shows the palette's tooltip a moment after the pointer enters an entry. */
  async function showPaletteTooltip(modeler: CollaborativeWardleyModeler): Promise<HTMLElement> {
    const entry = within(paletteOf(modeler), '.entry[data-action="create.component"]');
    entry.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    return vi.waitFor(() => within(gesturesOf(modeler).diagram().container, ".djs-hover-tooltip"));
  }

  interface Edge {
    style: string;
    width: string;
    color: string;
  }

  function edgeOf(surface: HTMLElement): Edge {
    const style = getComputedStyle(surface);
    return {
      style: style.borderTopStyle,
      width: style.borderTopWidth,
      color: style.borderTopColor,
    };
  }

  /** The colour a role resolves to where the surface lies, under its nearest mode carrier. */
  function roleColourAt(surface: HTMLElement, role: string): string {
    const probe = document.createElement("span");
    probe.style.color = `var(${role})`;
    surface.after(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }

  /** A tooltip of another diagram-js editor on the same page, outside every map. */
  function foreignTooltip(): HTMLElement {
    const diagramContainer = document.createElement("div");
    diagramContainer.className = "bio-theme-parent djs-parent djs-container";
    const mount = document.createElement("div");
    mount.className = "djs-hover-tooltip-container";
    const tooltip = document.createElement("div");
    tooltip.className = "djs-hover-tooltip djs-hover-tooltip--right";
    tooltip.textContent = "Create task";
    mount.append(tooltip);
    diagramContainer.append(mount);
    document.body.append(diagramContainer);
    wrappers.push(diagramContainer);
    return tooltip;
  }

  /** The shadow of every surface the chrome lays over the canvas, each open in turn. */
  async function shadowsOf(modeler: CollaborativeWardleyModeler): Promise<Record<string, string>> {
    const shadowOf = (surface: HTMLElement) => getComputedStyle(surface).boxShadow;
    const shadows: Record<string, string> = {
      "context pad": shadowOf(await openContextPad(modeler)),
      palette: shadowOf(paletteOf(modeler)),
      "palette tooltip": shadowOf(await showPaletteTooltip(modeler)),
    };
    shadows["settings popup"] = shadowOf(await openSettingsPopup(modeler));
    closeSettingsPopup(modeler);
    shadows["colour picker"] = shadowOf(openColourPicker(modeler));
    closeColourPicker(modeler);
    return shadows;
  }

  interface Ring {
    width: string;
    offset: string;
  }

  function ringOf(focused: HTMLElement | SVGElement, drawnOn: Element = focused): Ring {
    expect(document.activeElement).toBe(focused);
    expect(focused.matches(":focus-visible")).toBe(true);
    const style = getComputedStyle(drawnOn);
    expect(style.outlineStyle).toBe("solid");
    return { width: style.outlineWidth, offset: style.outlineOffset };
  }

  function focusFromKeyboard(target: HTMLElement | SVGElement): void {
    target.focus({ focusVisible: true } as FocusOptions);
  }

  function boxIn(element: Element, origin: Element): DOMRect {
    const box = element.getBoundingClientRect();
    const originBox = origin.getBoundingClientRect();
    return new DOMRect(box.left - originBox.left, box.top - originBox.top, box.width, box.height);
  }

  /** `element` as drawn on screen: the colour at a point in px from its top left. */
  async function drawnColours(element: HTMLElement): Promise<(x: number, y: number) => number[]> {
    const base64 = await browserPage.screenshot({ element, save: false });
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob(),
    );
    const scale = bitmap.width / element.getBoundingClientRect().width;
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return (x, y) => {
      const data = context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data;
      return [data[0]!, data[1]!, data[2]!];
    };
  }

  /** The WCAG contrast ratio of two sRGB colours. */
  function contrast(first: number[], second: number[]): number {
    const channel = (value: number) => {
      const share = value / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([red = 0, green = 0, blue = 0]: number[]) =>
      0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (lighter! + 0.05) / (darker! + 0.05);
  }

  /** The keyboard focus ring of each focusable part of the canvas chrome, focused in turn. */
  async function focusRingsOf(modeler: CollaborativeWardleyModeler): Promise<Record<string, Ring>> {
    const rings: Record<string, Ring> = {};
    const padEntry = within<HTMLElement>(await openContextPad(modeler), ".entry");
    focusFromKeyboard(padEntry);
    rings["context pad entry"] = ringOf(padEntry);

    const paletteEntry = within<HTMLElement>(paletteOf(modeler), ".entry");
    focusFromKeyboard(paletteEntry);
    rings["palette entry"] = ringOf(paletteEntry);

    const popup = await openSettingsPopup(modeler);
    const results = within<HTMLElement>(popup, ".djs-popup-results");
    focusFromKeyboard(results);
    rings["settings popup"] = ringOf(results, popup);
    closeSettingsPopup(modeler);

    const picker = openColourPicker(modeler);
    const activeSwatch = within<HTMLElement>(picker, "button.wardley-cp-active");
    focusFromKeyboard(activeSwatch);
    rings["active colour swatch"] = ringOf(activeSwatch);
    const swatch = within<HTMLElement>(picker, "button:not(.wardley-cp-active)");
    focusFromKeyboard(swatch);
    rings["colour swatch"] = ringOf(swatch);
    closeColourPicker(modeler);

    const canvas = gesturesOf(modeler).canvasSvg();
    focusFromKeyboard(canvas);
    rings.canvas = ringOf(canvas);
    return rings;
  }

  const SURFACES = ["context pad", "palette", "palette tooltip", "settings popup", "colour picker"];

  const NORMAL_RINGS: Record<string, Ring> = {
    "context pad entry": { width: "2px", offset: "2px" },
    "palette entry": { width: "2px", offset: "-2px" },
    "settings popup": { width: "2px", offset: "2px" },
    "active colour swatch": { width: "2px", offset: "5px" },
    "colour swatch": { width: "2px", offset: "2px" },
    canvas: { width: "2px", offset: "-2px" },
  };

  const HIGH_CONTRAST_RINGS: Record<string, Ring> = {
    "context pad entry": { width: "3px", offset: "2px" },
    "palette entry": { width: "3px", offset: "-3px" },
    "settings popup": { width: "3px", offset: "2px" },
    "active colour swatch": { width: "3px", offset: "5px" },
    "colour swatch": { width: "3px", offset: "2px" },
    canvas: { width: "3px", offset: "-3px" },
  };

  const HIGH_CONTRAST: Record<string, Mode> = {
    "on a high-contrast page": { page: { theme: "light", kontrast: "hoch" } },
    "for a host's request of high contrast on a page in normal contrast": {
      page: { theme: "light" },
      request: { theme: "light", contrast: "high" },
    },
  };

  const NORMAL_CONTRAST: Record<string, Mode> = {
    "on a page in normal contrast": { page: { theme: "light" } },
    "for a host's request of normal contrast on a high-contrast page": {
      page: { theme: "dark", kontrast: "hoch" },
      request: { theme: "light", contrast: "normal" },
    },
  };

  describe("the canvas chrome in high contrast (guide §5.3, §5.14, §6)", () => {
    it.each(Object.entries(NORMAL_CONTRAST))("keeps every shadow %s", async (_, mode) => {
      const shadows = await shadowsOf(await mapIn(mode));
      expect(Object.keys(shadows).sort()).toEqual([...SURFACES].sort());
      for (const surface of SURFACES) expect(shadows[surface], surface).not.toBe("none");
    });

    it.each(Object.entries(HIGH_CONTRAST))("drops every shadow %s", async (_, mode) => {
      const shadows = await shadowsOf(await mapIn(mode));
      expect(shadows).toEqual(Object.fromEntries(SURFACES.map((surface) => [surface, "none"])));
    });

    it.each(Object.entries(NORMAL_CONTRAST))("keeps the 2px focus rings %s", async (_, mode) => {
      expect(await focusRingsOf(await mapIn(mode))).toEqual(NORMAL_RINGS);
    });

    it.each(Object.entries(HIGH_CONTRAST))(
      "widens the focus rings to 3px, inside at -3px, %s",
      async (_, mode) => {
        expect(await focusRingsOf(await mapIn(mode))).toEqual(HIGH_CONTRAST_RINGS);
      },
    );

    it.each(Object.entries({ ...NORMAL_CONTRAST, ...HIGH_CONTRAST }))(
      "outlines the palette tooltip with the line role (guide §5.6) %s",
      async (_, mode) => {
        const tooltip = await showPaletteTooltip(await mapIn(mode));
        const lineColour = roleColourAt(tooltip, "--cd-ui-linie");
        expect(edgeOf(tooltip)).toEqual({ style: "solid", width: "1px", color: lineColour });
        expect(lineColour).not.toBe(getComputedStyle(tooltip).backgroundColor);
      },
    );

    // The chosen colour's state ring lay under the focus ring, in nearly the same blue, so the focus
    // on the swatch the picker focuses first could not be seen (guide §5.5, §8, §12).
    it.each(Object.entries({ ...NORMAL_CONTRAST, ...HIGH_CONTRAST }))(
      "shows the focus on the chosen colour's swatch around its state ring, clear of the neighbours and the picker's edge (#407) %s",
      async (_, mode) => {
        const picker = openColourPicker(await mapIn(mode));
        const active = within<HTMLElement>(picker, "button.wardley-cp-active");
        focusFromKeyboard(active);
        const ring = ringOf(active);
        const reach = parseFloat(ring.offset) + parseFloat(ring.width);
        const pickerStyle = getComputedStyle(picker);
        for (const room of [
          pickerStyle.columnGap,
          pickerStyle.rowGap,
          pickerStyle.paddingTop,
          pickerStyle.paddingLeft,
        ]) {
          expect(reach).toBeLessThan(parseFloat(room));
        }
        const focused = await drawnColours(picker);
        active.blur();
        expect(picker.isConnected).toBe(true);
        const unfocused = await drawnColours(picker);

        const swatchBox = boxIn(active, picker);
        const ringMiddle = parseFloat(ring.offset) + parseFloat(ring.width) / 2;
        const centre = {
          x: swatchBox.left + swatchBox.width / 2,
          y: swatchBox.top + swatchBox.height / 2,
        };
        const onTheRing = [
          [swatchBox.left - ringMiddle, centre.y],
          [swatchBox.right + ringMiddle, centre.y],
          [centre.x, swatchBox.top - ringMiddle],
          [centre.x, swatchBox.bottom + ringMiddle],
        ] as const;
        for (const [x, y] of onTheRing) {
          expect(contrast(focused(x, y), unfocused(x, y))).toBeGreaterThanOrEqual(3);
        }
      },
    );

    it("leaves the tooltip of another editor on a high-contrast page as diagram-js draws it", async () => {
      const tooltip = await showPaletteTooltip(await mapIn({ page: { theme: "light" } }));
      const otherTooltip = foreignTooltip();
      const diagramJsShadow = getComputedStyle(otherTooltip).boxShadow;
      expect(diagramJsShadow).not.toBe("none");

      page.setAttribute("data-cd-kontrast", "hoch");

      expect(getComputedStyle(tooltip).boxShadow).toBe("none");
      expect(getComputedStyle(otherTooltip).boxShadow).toBe(diagramJsShadow);
      expect(edgeOf(otherTooltip).style).toBe("none");
    });
  });

  /**
   * What `property: value` computes to next to `element`. The probe keeps its own colours under
   * forced colours, so a system colour resolves as itself.
   */
  function computedNextTo(element: HTMLElement, property: string, value: string): string {
    const probe = document.createElement("span");
    probe.style.forcedColorAdjust = "none";
    probe.style.setProperty(property, value);
    element.after(probe);
    const computed = getComputedStyle(probe).getPropertyValue(property);
    probe.remove();
    return computed;
  }

  /** `rgb(r, g, b)` as its three channels. */
  function channelsOf(colour: string): number[] {
    return (colour.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  }

  // Forced colours turned every swatch into Canvas and dropped the chosen colour's ring, a box
  // shadow: nine blank squares (guide §5.14, §12). The case without a theme on the page is the one
  // where the roles keep their own colours, so only the picker's own system colours hold there.
  describe("the note colour picker in forced colours (guide §5.14, #497)", () => {
    afterEach(async () => {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
    });

    const FORCED_COLOUR_PAGES: Record<string, Mode> = {
      "on a page without a theme": {},
      "on a light page": { page: { theme: "light" } },
      "on a high-contrast page": { page: { theme: "light", kontrast: "hoch" } },
    };

    async function forcedPicker(mode: Mode): Promise<HTMLElement> {
      const picker = openColourPicker(await mapIn(mode));
      await cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "forced-colors", value: "active" }],
      });
      return picker;
    }

    function swatchesOf(picker: HTMLElement): HTMLElement[] {
      return [...picker.querySelectorAll<HTMLElement>("button.wardley-cp-swatch")];
    }

    it.each(Object.entries(FORCED_COLOUR_PAGES))(
      "keeps each note colour on its swatch, edged in CanvasText, and the diagonal of No color in CanvasText %s",
      async (_, mode) => {
        const picker = await forcedPicker(mode);
        const [noColour, ...coloured] = swatchesOf(picker);
        const canvasText = computedNextTo(picker, "color", "CanvasText");

        for (const swatch of [noColour!, ...coloured]) {
          const style = getComputedStyle(swatch);
          expect(style.forcedColorAdjust, swatch.title).toBe("none");
          expect(style.borderTopColor, swatch.title).toBe(canvasText);
        }
        const fills = coloured.map((swatch) => getComputedStyle(swatch).backgroundColor);
        expect(fills).toEqual(
          NOTE_COLORS.map((colour) => computedNextTo(picker, "background-color", colour.value)),
        );
        expect(new Set(fills).size).toBe(NOTE_COLORS.length);

        const noColourStyle = getComputedStyle(noColour!);
        expect(noColour!.title).toBe("No color");
        expect(noColourStyle.backgroundColor).toBe(
          computedNextTo(picker, "background-color", "Canvas"),
        );
        expect(noColourStyle.backgroundImage).toBe(
          computedNextTo(
            picker,
            "background-image",
            "linear-gradient(45deg, transparent 44%, CanvasText 45%, CanvasText 55%, transparent 56%)",
          ),
        );
      },
    );

    it.each(Object.entries(FORCED_COLOUR_PAGES))(
      "keeps the chosen colour's ring in Highlight around its swatch, and the focus 1px outside it in Highlight %s",
      async (_, mode) => {
        const picker = await forcedPicker(mode);
        const active = within<HTMLElement>(picker, "button.wardley-cp-active");
        const highlight = computedNextTo(picker, "color", "Highlight");
        const canvas = computedNextTo(picker, "color", "Canvas");

        expect(getComputedStyle(active).boxShadow).toBe(
          computedNextTo(picker, "box-shadow", "0 0 0 2px Canvas, 0 0 0 4px Highlight"),
        );
        for (const swatch of swatchesOf(picker).filter((other) => other !== active)) {
          expect(getComputedStyle(swatch).boxShadow, swatch.title).toBe("none");
        }

        focusFromKeyboard(active);
        const ring = ringOf(active);
        expect(ring.offset).toBe("5px");
        expect(getComputedStyle(active).outlineColor).toBe(highlight);
        const focused = await drawnColours(picker);
        active.blur();
        const unfocused = await drawnColours(picker);

        // Highlight may carry an alpha, so the rings are compared as drawn, not with its value.
        const swatchBox = boxIn(active, picker);
        const middle = swatchBox.top + swatchBox.height / 2;
        const stateRing = swatchBox.right + 3;
        const focusRing = swatchBox.right + parseFloat(ring.offset) + parseFloat(ring.width) / 2;
        for (const drawn of [focused, unfocused]) {
          expect(contrast(drawn(stateRing, middle), channelsOf(canvas))).toBeGreaterThanOrEqual(3);
        }
        expect(contrast(focused(stateRing, middle), unfocused(stateRing, middle))).toBeLessThan(
          1.1,
        );
        expect(contrast(focused(focusRing, middle), focused(stateRing, middle))).toBeLessThan(1.1);
        expect(contrast(unfocused(focusRing, middle), channelsOf(canvas))).toBeLessThan(1.1);

        const other = within<HTMLElement>(picker, "button:not(.wardley-cp-active)");
        focusFromKeyboard(other);
        expect(getComputedStyle(other).outlineColor).toBe(highlight);
      },
    );
  });
});
