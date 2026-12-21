import { afterEach, describe, expect, test } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import { type AppearanceRequest, MODELER_API_VERSION } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import { type Shape } from "diagram-js/lib/model/Types";
import {
  CONTEXT_MAPS_THEMES,
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CmContext,
  type CmElementFactory,
  type CmLabelEditing,
  type CollaborativeContextMapsModeler,
  Modeler,
  isCmContext,
  type CmPaletteConfig,
  type CmViewerOptions,
} from "@miragon/context-maps-renderer";
import conferencePlanner from "./fixtures/conference-planner.cm?raw";
import orderFulfilment from "./fixtures/order-fulfilment.cm?raw";
import { CanvasUser, GESTURE_KINDS, MOVED_CONTEXT } from "./support/gestures.js";
import { serializeDocumentText, parseDocumentText } from "@miragon/context-maps-schema-model";
import { draft } from "./support/draft";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

describe("the contract's surfaces", () => {
  /**
   * The 1.5 surfaces of the collaborative-modeler contract (`interaction`, `appearance`) and the
   * gesture cancel of L1, checked the way the conformance kit's cases check them
   * (`packages/api/README.md`, "Cases for the 1.5 surfaces and the gesture rules of 1.6"), with the
   * harness fields they read: `startGesture`, `armTool` and `exportImage` (./support/gestures.ts).
   */

  const CANONICAL_TEXTS = [conferencePlanner, orderFulfilment] as const;
  const INVALID_TEXT = '{ "version": 1, "title": "Half typed", "contexts": [';
  const VIEW_STATE = { x: 120, y: 80, width: 640, height: 480 };

  const teardowns: Array<() => void> = [];

  afterEach(() => {
    for (const teardown of teardowns.splice(0)) teardown();
    delete document.documentElement.dataset.cdTheme;
    delete document.documentElement.dataset.cdKontrast;
  });

  function mounted(modeler: CollaborativeContextMapsModeler): HTMLElement {
    const host = attachedHost();
    modeler.attachTo(host);
    teardowns.push(() => {
      modeler.destroy();
      host.parentElement?.remove();
    });
    return host;
  }

  async function editorOn(
    text: string = CANONICAL_TEXTS[0],
  ): Promise<CollaborativeContextMapsModeler> {
    const modeler = createCollaborativeModeler();
    mounted(modeler);
    await modeler.importText(text);
    return modeler;
  }

  function windowErrors(): unknown[] {
    const errors: unknown[] = [];
    const collect = (event: ErrorEvent) => errors.push(event.error ?? event.message);
    window.addEventListener("error", collect);
    teardowns.push(() => window.removeEventListener("error", collect));
    return errors;
  }

  function changeCounter(modeler: CollaborativeContextMapsModeler): () => number {
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    return () => changes;
  }

  function interactionRecorder(modeler: CollaborativeContextMapsModeler): boolean[] {
    const delivered: boolean[] = [];
    modeler.interaction.onChange((active) => {
      expect(modeler.interaction.active()).toBe(active);
      delivered.push(active);
    });
    return delivered;
  }

  let createdContexts = 0;

  function mutate(modeler: CollaborativeContextMapsModeler): void {
    createdContexts += 1;
    const context = CanvasUser.of(modeler)
      .service<CmElementFactory>("cmElementFactory")
      .createNewContext("core", `Surface context ${createdContexts}`);
    CanvasUser.of(modeler)
      .service<Modeling>("modeling")
      .createShape(
        context as unknown as Shape,
        { x: 1200, y: 900 },
        CanvasUser.of(modeler).service<Canvas>("canvas").getRootElement() as Shape,
      );
  }

  function undo(modeler: CollaborativeContextMapsModeler): void {
    CanvasUser.of(modeler).service<CommandStack>("commandStack").undo();
  }

  describe("the L1 gesture case: an accepted import cancels a running gesture", () => {
    describe.each(GESTURE_KINDS)("%s", (kind) => {
      test.each([
        { imported: "the other canonical text", index: 1 },
        { imported: "the same text again", index: 0 },
      ])("$imported", async ({ index }) => {
        const modeler = await editorOn();
        const errors = windowErrors();
        const changes = changeCounter(modeler);
        const delivered = interactionRecorder(modeler);
        const gesture = CanvasUser.of(modeler).startGesture(kind);
        expect(modeler.interaction.active()).toBe(true);

        const imported = modeler.importText(CANONICAL_TEXTS[index]);
        expect(modeler.interaction.active()).toBe(false);
        expect(delivered).toEqual([true, false]);
        await imported;
        gesture.drop();

        expect(errors).toEqual([]);
        expect(changes()).toBe(0);
        expect(delivered).toEqual([true, false]);
        expect(modeler.exportText()).toBe(CANONICAL_TEXTS[index]);
        undo(modeler);
        expect(modeler.exportText()).toBe(CANONICAL_TEXTS[index]);
        mutate(modeler);
        expect(changes()).toBe(1);
      });

      test("a rejected import leaves it running", async () => {
        const modeler = await editorOn();
        const errors = windowErrors();
        const changes = changeCounter(modeler);
        const delivered = interactionRecorder(modeler);
        const gesture = CanvasUser.of(modeler).startGesture(kind);

        await expect(modeler.importText(INVALID_TEXT)).rejects.toThrow();
        expect(modeler.interaction.active()).toBe(true);
        expect(delivered).toEqual([true]);
        gesture.drop();

        expect(errors).toEqual([]);
        expect(delivered).toEqual([true, false]);
        expect(changes()).toBe(1);
      });
    });
  });

  describe("the interaction case: active() follows every gesture", () => {
    test("false before the first import and at rest", async () => {
      const modeler = createCollaborativeModeler();
      expect(modeler.interaction.active()).toBe(false);
      mounted(modeler);
      expect(modeler.interaction.active()).toBe(false);
      await modeler.importText(CANONICAL_TEXTS[0]);
      expect(modeler.interaction.active()).toBe(false);
    });

    describe.each(GESTURE_KINDS)("%s", (kind) => {
      test.each([{ end: "drop" as const }, { end: "cancel" as const }])(
        "true while held, false after its $end, one onChange each way",
        async ({ end }) => {
          const modeler = await editorOn();
          const delivered = interactionRecorder(modeler);

          const gesture = CanvasUser.of(modeler).startGesture(kind);
          expect(modeler.interaction.active()).toBe(true);
          expect(delivered).toEqual([true]);

          gesture[end]();
          expect(modeler.interaction.active()).toBe(false);
          expect(delivered).toEqual([true, false]);
        },
      );
    });

    test("an armed tool is no gesture", async () => {
      const modeler = await editorOn();
      const delivered = interactionRecorder(modeler);

      CanvasUser.of(modeler).armTool();

      expect(modeler.interaction.active()).toBe(false);
      expect(delivered).toEqual([]);
    });

    test("the unsubscribe ends the delivery", async () => {
      const modeler = await editorOn();
      const delivered: boolean[] = [];
      const unsubscribe = modeler.interaction.onChange((active) => delivered.push(active));

      CanvasUser.of(modeler).startGesture("move").drop();
      unsubscribe();
      CanvasUser.of(modeler).startGesture("move").drop();

      expect(delivered).toEqual([true, false]);
    });

    test("nothing is delivered after destroy()", async () => {
      const modeler = await editorOn();
      const delivered: boolean[] = [];
      modeler.interaction.onChange((active) => delivered.push(active));
      const dragging = CanvasUser.of(modeler).service<Dragging>("dragging");
      CanvasUser.of(modeler).startGesture("move");
      // Held past the input that started it: the destroy ends the drag at once.
      await Promise.resolve();

      modeler.destroy();

      expect(dragging.context()).toBeFalsy();
      expect(delivered).toEqual([true]);
      expect(modeler.interaction.active()).toBe(false);
    });

    test("the viewer reports no gesture", async () => {
      const viewer = createCollaborativeViewer();
      mounted(viewer);
      await viewer.importText(CANONICAL_TEXTS[0]);
      expect(viewer.interaction.active()).toBe(false);
      expect(typeof viewer.interaction.onChange(() => undefined)).toBe("function");
    });
  });

  /**
   * Every computed colour of what the modeler put into its host, the way the kit compares them. The
   * host element itself is the page's.
   */
  const COLOUR_PROPERTIES = [
    "color",
    "background-color",
    "background-image",
    "border-top-color",
    "border-right-color",
    "border-bottom-color",
    "border-left-color",
    "outline-color",
    "fill",
    "stroke",
    "box-shadow",
  ] as const;

  function computedColours(host: Element): string[] {
    return [...host.querySelectorAll("*")].map((element) => {
      const style = getComputedStyle(element);
      return COLOUR_PROPERTIES.map((property) => style.getPropertyValue(property)).join(" | ");
    });
  }

  function hostOf(modeler: CollaborativeContextMapsModeler): HTMLElement {
    return modeler.diagram.container.parentElement!;
  }

  function pageInTheOtherMode(): void {
    document.documentElement.dataset.cdTheme = "dark";
    document.documentElement.dataset.cdKontrast = "hoch";
  }

  const UNKNOWN_THEME = { theme: "sepia" } as unknown as AppearanceRequest;

  describe("the appearance case: a theme is view state, an unlisted one falls back to themes[0]", () => {
    test("themes is light only, the same on every read, on every instance and on the viewer", () => {
      const modeler = createCollaborativeModeler();
      const another = createCollaborativeModeler();
      const viewer = createCollaborativeViewer();
      teardowns.push(() => {
        modeler.destroy();
        another.destroy();
        viewer.destroy();
      });

      expect(modeler.appearance.themes).toEqual(["light"]);
      expect(modeler.appearance.themes).toBe(CONTEXT_MAPS_THEMES);
      expect(modeler.appearance.themes).toBe(modeler.appearance.themes);
      expect(another.appearance.themes).toBe(CONTEXT_MAPS_THEMES);
      expect(viewer.appearance.themes).toBe(CONTEXT_MAPS_THEMES);
      expect(Object.isFrozen(CONTEXT_MAPS_THEMES)).toBe(true);
    });

    test("set before attachTo and the first import draws the request, and it holds across imports", async () => {
      const modeler = createCollaborativeModeler();
      expect(() => modeler.appearance.set({ theme: "dark", contrast: "high" })).not.toThrow();
      const root = modeler.diagram.container;
      expect(root.dataset.cdTheme).toBe("light");
      expect(root.dataset.cdKontrast).toBe("hoch");

      mounted(modeler);
      await modeler.importText(CANONICAL_TEXTS[0]);
      await modeler.importText(CANONICAL_TEXTS[1]);
      expect(root.dataset.cdTheme).toBe("light");
      expect(root.dataset.cdKontrast).toBe("hoch");

      modeler.appearance.set({ theme: "light" });
      expect(root.dataset.cdKontrast).toBeUndefined();
    });

    test("until the first set the modeler draws as it does without the surface", () => {
      const modeler = createCollaborativeModeler();
      teardowns.push(() => modeler.destroy());
      expect(modeler.diagram.container.dataset.cdTheme).toBeUndefined();
      expect(modeler.diagram.container.dataset.cdKontrast).toBeUndefined();
    });

    test("a request from an untyped host never throws and counts as light at normal contrast", () => {
      const modeler = createCollaborativeModeler();
      teardowns.push(() => modeler.destroy());
      const root = modeler.diagram.container;
      for (const request of [
        undefined,
        null,
        "dark",
        UNKNOWN_THEME,
        { theme: "light", contrast: "maximal" },
      ] as unknown as AppearanceRequest[]) {
        modeler.appearance.set({ theme: "light", contrast: "high" });
        expect(() => modeler.appearance.set(request)).not.toThrow();
        expect(root.dataset.cdTheme).toBe("light");
        expect(root.dataset.cdKontrast).toBeUndefined();
      }
    });

    test("no change event, byte-identical exports, the view, the selection and the history kept", async () => {
      const modeler = await editorOn();
      const changes = changeCounter(modeler);
      mutate(modeler);
      expect(changes()).toBe(1);
      modeler.elements.reveal(MOVED_CONTEXT);
      modeler.setViewState(VIEW_STATE);
      const text = modeler.exportText();
      const image = CanvasUser.of(modeler).exportImage();
      const view = modeler.getViewState();
      const selection = modeler.elements.selection();

      for (const request of [
        { theme: "light" },
        { theme: "dark" },
        { theme: "light", contrast: "high" },
        { theme: "dark", contrast: "high" },
        UNKNOWN_THEME,
      ] as AppearanceRequest[]) {
        modeler.appearance.set(request);
        expect(changes()).toBe(1);
        expect(modeler.exportText()).toBe(text);
        expect(CanvasUser.of(modeler).exportImage()).toBe(image);
        expect(modeler.getViewState()).toEqual(view);
        expect(modeler.elements.selection()).toEqual(selection);
      }

      undo(modeler);
      expect(modeler.exportText()).toBe(CANONICAL_TEXTS[0]);
    });

    test("a light-only modeler stays light, at the contrast asked for, on a page in the other mode", async () => {
      const modeler = await editorOn();
      const host = hostOf(modeler);

      modeler.appearance.set({ theme: "light", contrast: "normal" });
      const normal = computedColours(host);
      modeler.appearance.set({ theme: "light", contrast: "high" });
      const high = computedColours(host);
      expect(high).not.toEqual(normal);

      pageInTheOtherMode();
      for (const theme of ["dark", "sepia"]) {
        modeler.appearance.set({ theme, contrast: "normal" } as AppearanceRequest);
        expect(computedColours(host)).toEqual(normal);
        modeler.appearance.set({ theme, contrast: "high" } as AppearanceRequest);
        expect(computedColours(host)).toEqual(high);
      }
      await modeler.importText(CANONICAL_TEXTS[0]);
      expect(computedColours(host)).toEqual(high);
      modeler.appearance.set({ theme: "dark" });
      expect(computedColours(host)).toEqual(normal);
    });

    test("without a request the roles come from the page: the comparison above bites", async () => {
      const reference = await editorOn();
      reference.appearance.set({ theme: "light" });
      const light = computedColours(hostOf(reference));

      pageInTheOtherMode();
      const unrequested = await editorOn();
      expect(computedColours(hostOf(unrequested))).not.toEqual(light);
    });

    test("a set over an open label edit commits nothing and keeps it open", async () => {
      const modeler = await editorOn();
      const changes = changeCounter(modeler);
      const context = CanvasUser.of(modeler)
        .service<ElementRegistry>("elementRegistry")
        .get(MOVED_CONTEXT);
      CanvasUser.of(modeler)
        .service<CmLabelEditing>("cmLabelEditing")
        .activate(context as unknown as CmContext);
      const field = CanvasUser.of(modeler)
        .canvasContainer()
        .querySelector<HTMLElement>(".djs-direct-editing-content")!;
      field.innerText = "typed, not committed";

      modeler.appearance.set({ theme: "dark", contrast: "high" });
      modeler.appearance.set({ theme: "light" });

      expect(changes()).toBe(0);
      expect(modeler.exportText()).toBe(CANONICAL_TEXTS[0]);
      expect(CanvasUser.of(modeler).service<CmLabelEditing>("cmLabelEditing").openEdit()).toEqual({
        elementId: MOVED_CONTEXT,
        text: "typed, not committed",
      });
    });

    test("the viewer has the same surface", async () => {
      const viewer = createCollaborativeViewer();
      mounted(viewer);
      await viewer.importText(CANONICAL_TEXTS[0]);
      const text = viewer.exportText();

      viewer.appearance.set({ theme: "dark", contrast: "high" });

      expect(viewer.diagram.container.dataset.cdTheme).toBe("light");
      expect(viewer.diagram.container.dataset.cdKontrast).toBe("hoch");
      expect(viewer.exportText()).toBe(text);
    });

    test("set after destroy() throws nothing", () => {
      const modeler = createCollaborativeModeler();
      modeler.destroy();
      expect(() => modeler.appearance.set({ theme: "dark" })).not.toThrow();
    });
  });
});

describe("the factories' options", () => {
  interface Viewbox {
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
  }

  interface CanvasLike {
    viewbox(box?: { x: number; y: number; width: number; height: number }): Viewbox;
  }

  const wrappers: HTMLElement[] = [];

  afterEach(() => {
    for (const wrapper of wrappers.splice(0)) wrapper.remove();
  });

  function host(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:640px";
    const container = document.createElement("div");
    wrapper.append(container);
    document.body.appendChild(wrapper);
    wrappers.push(wrapper);
    return container;
  }

  function mountModeler(options: CmViewerOptions = {}): Modeler {
    const modeler = new Modeler({ container: host(), ...options });
    modeler.importDocument(SAMPLE_DOCUMENT);
    return modeler;
  }

  /** Enter on the palette's core-domain entry; the id of the context it created. */
  function createByKeyboard(modeler: Modeler): CmContext {
    const registry = modeler.get<{ getAll(): unknown[] }>("elementRegistry");
    const before = new Set(registry.getAll());
    modeler.container
      .querySelector<HTMLElement>('.djs-palette [data-action="context.core"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
    const created = registry
      .getAll()
      .filter((element) => !before.has(element) && isCmContext(element));
    expect(created).toHaveLength(1);
    modeler.get<CmLabelEditing>("cmLabelEditing").cancel();
    return created[0] as CmContext;
  }

  function screenCentre(modeler: Modeler, shape: CmContext): { x: number; y: number } {
    const viewbox = modeler.get<CanvasLike>("canvas").viewbox();
    return {
      x: (shape.x + shape.width / 2 - viewbox.x) * viewbox.scale,
      y: (shape.y + shape.height / 2 - viewbox.y) * viewbox.scale,
    };
  }

  const INSETS = { top: 88, right: 24, bottom: 64, left: 24 };

  const OWN_PALETTE_ROOM = { top: 84, right: 56, bottom: 56, left: 56 };

  test("freeArea.insets places a keyboard-created context in the centre of what they leave", () => {
    const modeler = mountModeler({ freeArea: { insets: () => INSETS } });
    try {
      const centre = screenCentre(modeler, createByKeyboard(modeler));
      expect(centre.x).toBeCloseTo((900 - INSETS.left - INSETS.right) / 2 + INSETS.left, 0);
      expect(centre.y).toBeCloseTo((640 - INSETS.top - INSETS.bottom) / 2 + INSETS.top, 0);
    } finally {
      modeler.destroy();
    }
  });

  test("the palette config holds the host's freeArea as given, as in the other renderers", () => {
    const freeArea = { insets: () => INSETS };
    const withFreeArea = mountModeler({ freeArea });
    const withoutOption = mountModeler();
    try {
      const paletteConfig = (modeler: Modeler) =>
        modeler.get<CmPaletteConfig>("config.cmPalette").freeArea;
      expect(paletteConfig(withFreeArea)).toBe(freeArea);
      expect(paletteConfig(withFreeArea)?.insets?.()).toEqual(INSETS);
      expect(paletteConfig(withoutOption)).toBeUndefined();
    } finally {
      withFreeArea.destroy();
      withoutOption.destroy();
    }
  });

  test("without insets a keyboard-created context lands in the room of the renderer's palette", () => {
    const withoutOption = mountModeler();
    const unknownCentre = mountModeler({ freeArea: { center: () => undefined } });
    try {
      for (const modeler of [withoutOption, unknownCentre]) {
        const centre = screenCentre(modeler, createByKeyboard(modeler));
        const room = OWN_PALETTE_ROOM;
        expect(centre.x).toBeCloseTo((900 - room.left - room.right) / 2 + room.left, 0);
        expect(centre.y).toBeCloseTo((640 - room.top - room.bottom) / 2 + room.top, 0);
      }
    } finally {
      withoutOption.destroy();
      unknownCentre.destroy();
    }
  });

  test("freeArea.center places a keyboard-created context at that diagram point", () => {
    const point = { x: 1234, y: 567 };
    const modeler = mountModeler({ freeArea: { center: () => point } });
    try {
      const shape = createByKeyboard(modeler);
      expect(shape.x + shape.width / 2).toBeCloseTo(point.x, 0);
      expect(shape.y + shape.height / 2).toBeCloseTo(point.y, 0);
      expect(point).toEqual({ x: 1234, y: 567 });
      const next = createByKeyboard(modeler);
      expect(next.x - shape.x).toBe(24);
    } finally {
      modeler.destroy();
    }
  });

  test("given only freeArea.center, the fit after an import is the fit without the option", () => {
    const centreOnly = mountModeler({ freeArea: { center: () => ({ x: 1234, y: 567 }) } });
    const withoutOption = mountModeler();
    try {
      const viewboxOf = (modeler: Modeler) => modeler.get<CanvasLike>("canvas").viewbox();
      expect(viewboxOf(centreOnly)).toEqual(viewboxOf(withoutOption));
    } finally {
      centreOnly.destroy();
      withoutOption.destroy();
    }
  });

  test("fitOnImport: false leaves the view to the host; the default fits every import", () => {
    const view = { x: -500, y: -400, width: 450, height: 320 };
    const fitted = mountModeler();
    const hostFits = mountModeler({ fitOnImport: false });
    try {
      for (const modeler of [fitted, hostFits]) {
        modeler.get<CanvasLike>("canvas").viewbox(view);
        modeler.importDocument(SAMPLE_DOCUMENT);
      }
      const kept = hostFits.get<CanvasLike>("canvas").viewbox();
      expect(kept.x).toBeCloseTo(view.x, 3);
      expect(kept.scale).toBeCloseTo(2, 3);
      expect(fitted.get<CanvasLike>("canvas").viewbox().x).not.toBeCloseTo(view.x, 0);
    } finally {
      fitted.destroy();
      hostFits.destroy();
    }
  });

  test("the contract factories take the aligned options; the viewer ignores undoRedoKeys", async () => {
    const modeler = createCollaborativeModeler({
      fitOnImport: false,
      freeArea: { insets: () => INSETS },
    });
    const viewer = createCollaborativeViewer({ undoRedoKeys: false, fitOnImport: false });
    try {
      for (const mount of [modeler, viewer]) {
        mount.attachTo(host());
        mount.setViewState({ x: -500, y: -400, width: 450, height: 320 });
        const set = mount.getViewState();
        await mount.importText(serializeDocumentText(SAMPLE_DOCUMENT));
        expect(mount.getViewState()).toEqual(set);
      }
      expect(modeler.meta.apiVersion).toBe(MODELER_API_VERSION);
    } finally {
      modeler.destroy();
      viewer.destroy();
    }
  });

  test("elements.bounds reads the live canvas: contexts, relationship waypoints, unknown ids", async () => {
    const modeler = createCollaborativeModeler();
    modeler.attachTo(host());
    const document = draft(SAMPLE_DOCUMENT);
    document.relationships.push({
      id: "rel_unplaced",
      from: "ctx_auth",
      to: "ctx_gone",
      pattern: "partnership",
    });
    await modeler.importText(serializeDocumentText(document));
    const { elements } = modeler;
    const context = SAMPLE_DOCUMENT.contexts.find((candidate) => candidate.id === "ctx_cfp")!;
    expect(elements.bounds("ctx_cfp")).toEqual({ ...context.position, ...context.size });

    const waypoints = modeler.diagram
      .get<{ get(id: string): { waypoints: Array<{ x: number; y: number }> } }>("elementRegistry")
      .get("rel_auth_cfp").waypoints;
    const xs = waypoints.map((point) => point.x);
    const ys = waypoints.map((point) => point.y);
    expect(elements.bounds("rel_auth_cfp")).toEqual({
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    });

    expect(elements.bounds("rel_unplaced")).toBeUndefined();
    expect(elements.bounds("cm-root")).toBeUndefined();
    expect(elements.bounds("constructor")).toBeUndefined();
    modeler.destroy();
    expect(elements.bounds("ctx_cfp")).toBeUndefined();
  });
});
