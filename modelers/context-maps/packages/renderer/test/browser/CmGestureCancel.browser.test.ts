import { afterEach, describe, expect, test, beforeEach } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { type Element as DiagramElement, type Shape } from "diagram-js/lib/model/Types";
import { type ModuleDeclaration } from "didi";
import {
  cmConnectHandlesModule,
  createCollaborativeModeler,
  type CollaborativeContextMapsModeler,
  type CmElementFactory,
  type CmLabelEditing,
  createCollaborativeViewer,
} from "@miragon/context-maps-renderer";
import {
  emptyDocument,
  parseDocumentText,
  serializeDocumentText,
  type CmDocument,
} from "@miragon/context-maps-schema-model";
import { draft } from "./support/draft";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import conferencePlanner from "./fixtures/conference-planner.cm?raw";
import orderFulfilment from "./fixtures/order-fulfilment.cm?raw";
import { CanvasUser, MOVED_CONTEXT, type GestureKind } from "./support/gestures.js";

describe("an import cancels a running gesture", () => {
  const CONTEXT_SIZE = { width: 200, height: 110 };

  function contextMapWithA(position: { x: number; y: number }): string {
    const contextMap = draft(emptyDocument("Gestures"));
    contextMap.contexts = [
      { id: "a", label: "A", position, size: CONTEXT_SIZE },
      { id: "b", label: "B", position: { x: 450, y: 100 }, size: CONTEXT_SIZE },
      { id: "c", label: "C", position: { x: 450, y: 380 }, size: CONTEXT_SIZE },
    ];
    contextMap.relationships = [{ id: "r", from: "a", to: "b", pattern: "upstream-downstream" }];
    return serializeDocumentText(contextMap);
  }

  const BEFORE = contextMapWithA({ x: 100, y: 100 });
  /** What a peer sent while the user's gesture runs: context A moved, the rest as before. */
  const AFTER = contextMapWithA({ x: 100, y: 380 });

  /** BEFORE without context B and its relationship: a peer deleted it. */
  const BEFORE_WITHOUT_B = (() => {
    const parsed = parseDocumentText(BEFORE);
    if (!parsed.ok) throw new Error(parsed.error);
    return serializeDocumentText({
      ...parsed.document,
      contexts: parsed.document.contexts.filter((context) => context.id !== "b"),
      relationships: [],
    });
  })();

  /** Free canvas between B and C, in diagram coordinates. */
  const FREE_SPOT = { x: 550, y: 295 };

  const GESTURE_PREVIEW = ".djs-drag-group, .djs-dragger, .djs-lasso-overlay";

  interface ClientPoint {
    clientX: number;
    clientY: number;
  }

  interface Stage {
    modeler: CollaborativeContextMapsModeler;
    changes(): number;
    errors: unknown[];
    /** Every value `interaction.onChange` delivered, with what `active()` said inside the listener. */
    interactions: Array<{ delivered: boolean; activeInside: boolean }>;
  }

  const teardowns: Array<() => void> = [];

  afterEach(() => {
    for (const teardown of teardowns.splice(0)) teardown();
  });

  async function stage(additionalModules: ModuleDeclaration[] = []): Promise<Stage> {
    const host = attachedHost(900, 640);
    const modeler = createCollaborativeModeler({ additionalModules });
    modeler.attachTo(host);
    await modeler.importText(BEFORE);
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const interactions: Stage["interactions"] = [];
    modeler.interaction.onChange((delivered) =>
      interactions.push({ delivered, activeInside: modeler.interaction.active() }),
    );
    const errors: unknown[] = [];
    const collectError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
    window.addEventListener("error", collectError);
    teardowns.push(() => {
      window.removeEventListener("error", collectError);
      modeler.destroy();
      host.parentElement?.remove();
    });
    return { modeler, changes: () => changes, errors, interactions };
  }

  function delivered(stage: Stage): boolean[] {
    for (const { delivered, activeInside } of stage.interactions) {
      expect(activeInside).toBe(delivered);
    }
    return stage.interactions.map((interaction) => interaction.delivered);
  }

  /** Lets the tasks run that the canvas deferred (the pad's position, the type menu). */
  async function nextTasks(count = 3): Promise<void> {
    for (let task = 0; task < count; task += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  function service<T>(stage: Stage, name: string): T {
    return stage.modeler.diagram.get<T>(name);
  }

  function container(stage: Stage): HTMLElement {
    return service<Canvas>(stage, "canvas").getContainer();
  }

  function svg(stage: Stage): SVGSVGElement {
    return container(stage).querySelector<SVGSVGElement>(":scope > svg")!;
  }

  function shape(stage: Stage, id: string): Shape {
    return service<ElementRegistry>(stage, "elementRegistry").get(id) as Shape;
  }

  function clientPoint(stage: Stage, point: { x: number; y: number }): ClientPoint {
    const canvas = service<Canvas>(stage, "canvas");
    const viewbox = canvas.viewbox();
    const box = canvas.getContainer().getBoundingClientRect();
    return {
      clientX: box.left + (point.x - viewbox.x) * viewbox.scale,
      clientY: box.top + (point.y - viewbox.y) * viewbox.scale,
    };
  }

  function centreOfShape(stage: Stage, id: string): ClientPoint {
    const { x, y, width, height } = shape(stage, id);
    return clientPoint(stage, { x: x + width / 2, y: y + height / 2 });
  }

  function centreOfBox(element: Element): ClientPoint {
    const box = element.getBoundingClientRect();
    return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
  }

  function shifted(point: ClientPoint, right: number, down: number): ClientPoint {
    return { clientX: point.clientX + right, clientY: point.clientY + down };
  }

  function pointer(
    target: EventTarget,
    type: string,
    at: ClientPoint,
    init: MouseEventInit = {},
  ): void {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...at, ...init }),
    );
  }

  function dragStart(target: Element, at: ClientPoint): void {
    target.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, ...at }));
  }

  function hitArea(stage: Stage, id: string): SVGElement {
    const graphics = service<ElementRegistry>(stage, "elementRegistry").getGraphics(id);
    return graphics.querySelector<SVGElement>(".djs-hit") ?? graphics;
  }

  function contextPadEntry(stage: Stage, contextId: string, action: string): HTMLElement {
    service<Selection>(stage, "selection").select(shape(stage, contextId) as DiagramElement);
    const entry = container(stage).querySelector<HTMLElement>(
      `.djs-context-pad.open [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the context pad of ${contextId} has no "${action}" entry`);
    return entry;
  }

  function paletteEntry(stage: Stage, action: string): HTMLElement {
    const entry = container(stage).querySelector<HTMLElement>(
      `.djs-palette [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the palette has no "${action}" entry`);
    return entry;
  }

  /** The pointer moves onto the canvas: diagram-js learns the drop target from the hover. */
  function hoverCanvasAt(stage: Stage, at: ClientPoint): void {
    pointer(document, "mousemove", at);
    pointer(svg(stage), "mouseover", at);
    pointer(document, "mousemove", at);
  }

  function exported(stage: Stage): CmDocument {
    const parsed = parseDocumentText(stage.modeler.exportText());
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.document;
  }

  function selectedIds(stage: Stage): string[] {
    return (service<Selection>(stage, "selection").get() as DiagramElement[])
      .map((element) => element.id)
      .sort();
  }

  interface Gesture {
    name: string;
    previewOnCanvas: boolean;
    /** Opt-in modules the gesture needs besides the default modeler's. */
    modules?: ModuleDeclaration[];
    /** Starts the gesture on BEFORE and takes it past the drag threshold; returns the pointer. */
    begin(stage: Stage): ClientPoint;
    /** Moves the pointer on from where it is and releases it. */
    release(stage: Stage, pointerAt: ClientPoint): void;
    /** What the gesture does when no import comes in between. */
    expectApplied(stage: Stage): void;
  }

  const MOVE: Gesture = {
    name: "a move of context B",
    previewOnCanvas: true,
    begin(stage) {
      const start = centreOfShape(stage, "b");
      pointer(hitArea(stage, "b"), "mousedown", start);
      pointer(document, "mousemove", shifted(start, 20, 10));
      hoverCanvasAt(stage, shifted(start, 40, 20));
      return shifted(start, 40, 20);
    },
    release(_stage, pointerAt) {
      pointer(document, "mousemove", shifted(pointerAt, 20, 0));
      pointer(document, "mouseup", shifted(pointerAt, 20, 0));
    },
    expectApplied(stage) {
      expect(stage.changes()).toBe(1);
      const b = exported(stage).contexts.find((context) => context.id === "b");
      expect(b?.position.x).toBeGreaterThan(450);
    },
  };

  /** The box of the lasso: around B and C, before and after the import, never around A. */
  const LASSO_FROM = { x: 420, y: 70 };
  const LASSO_TO = { x: 690, y: 520 };

  const LASSO: Gesture = {
    name: "a lasso drag around B and C",
    previewOnCanvas: true,
    begin(stage) {
      const start = clientPoint(stage, LASSO_FROM);
      pointer(svg(stage), "mousedown", start, { shiftKey: true });
      pointer(document, "mousemove", shifted(start, 20, 20));
      const end = clientPoint(stage, LASSO_TO);
      pointer(document, "mousemove", end);
      return end;
    },
    release(_stage, pointerAt) {
      pointer(document, "mousemove", shifted(pointerAt, 5, 5));
      pointer(document, "mouseup", shifted(pointerAt, 5, 5));
    },
    expectApplied(stage) {
      expect(stage.changes()).toBe(0);
      expect(selectedIds(stage)).toEqual(["b", "c"]);
    },
  };

  const GESTURES: Gesture[] = [
    MOVE,
    {
      name: "a connect dragged from the context pad of B to C",
      previewOnCanvas: true,
      begin(stage) {
        const entry = contextPadEntry(stage, "b", "connect");
        const start = centreOfBox(entry);
        dragStart(entry, start);
        const target = centreOfShape(stage, "c");
        pointer(document, "mousemove", shifted(start, 0, 20));
        pointer(hitArea(stage, "c"), "mouseover", target);
        pointer(document, "mousemove", target);
        return target;
      },
      release(_stage, pointerAt) {
        pointer(document, "mouseup", pointerAt);
      },
      expectApplied(stage) {
        expect(stage.changes()).toBe(1);
        const added = exported(stage).relationships.filter(
          (relationship) => relationship.id !== "r",
        );
        expect(added).toMatchObject([{ from: "b", to: "c" }]);
      },
    },
    {
      name: "a connect dragged from the bottom connect handle of B to C",
      previewOnCanvas: true,
      modules: [cmConnectHandlesModule],
      begin(stage) {
        service<Selection>(stage, "selection").select(shape(stage, "b") as DiagramElement);
        const handle = container(stage).querySelector<HTMLElement>(
          '.cm-connect-handle[data-side="bottom"]',
        );
        if (!handle) throw new Error("B shows no bottom connect handle");
        const start = centreOfBox(handle);
        pointer(handle, "mousedown", start);
        const target = centreOfShape(stage, "c");
        pointer(document, "mousemove", shifted(start, 0, 20));
        pointer(hitArea(stage, "c"), "mouseover", target);
        pointer(document, "mousemove", target);
        return target;
      },
      release(_stage, pointerAt) {
        pointer(document, "mouseup", pointerAt);
      },
      expectApplied(stage) {
        expect(stage.changes()).toBe(1);
        const added = exported(stage).relationships.filter(
          (relationship) => relationship.id !== "r",
        );
        expect(added).toMatchObject([{ from: "b", to: "c" }]);
      },
    },
    LASSO,
    {
      name: "a create dragged from the palette onto the canvas",
      previewOnCanvas: true,
      begin(stage) {
        const entry = paletteEntry(stage, "context.core");
        const start = centreOfBox(entry);
        dragStart(entry, start);
        const onCanvas = clientPoint(stage, FREE_SPOT);
        hoverCanvasAt(stage, onCanvas);
        return onCanvas;
      },
      release(_stage, pointerAt) {
        pointer(document, "mousemove", shifted(pointerAt, 10, 0));
        pointer(document, "mouseup", shifted(pointerAt, 10, 0));
      },
      expectApplied(stage) {
        expect(stage.changes()).toBe(1);
        expect(exported(stage).contexts).toHaveLength(4);
      },
    },
    {
      name: "a create clicked in the palette, its preview still off the canvas",
      previewOnCanvas: false,
      begin(stage) {
        const entry = paletteEntry(stage, "context.supporting");
        const start = centreOfBox(entry);
        pointer(entry, "click", start, { detail: 1 });
        pointer(document, "mousemove", shifted(start, 3, 2));
        return shifted(start, 3, 2);
      },
      release(stage) {
        const drop = clientPoint(stage, FREE_SPOT);
        hoverCanvasAt(stage, drop);
        pointer(svg(stage), "mousedown", drop);
        pointer(document, "mouseup", drop);
      },
      expectApplied(stage) {
        expect(stage.changes()).toBe(1);
        expect(exported(stage).contexts).toHaveLength(4);
      },
    },
    {
      name: "an append dragged from the context pad of B",
      previewOnCanvas: true,
      begin(stage) {
        const entry = contextPadEntry(stage, "b", "append-context");
        const start = centreOfBox(entry);
        dragStart(entry, start);
        const onCanvas = clientPoint(stage, FREE_SPOT);
        hoverCanvasAt(stage, onCanvas);
        return onCanvas;
      },
      release(_stage, pointerAt) {
        pointer(document, "mousemove", shifted(pointerAt, 10, 0));
        pointer(document, "mouseup", shifted(pointerAt, 10, 0));
      },
      expectApplied(stage) {
        expect(stage.changes()).toBe(1);
        expect(exported(stage).contexts).toHaveLength(4);
        expect(exported(stage).relationships).toHaveLength(2);
      },
    },
  ];

  function dragging(stage: Stage): Dragging {
    return service<Dragging>(stage, "dragging");
  }

  describe.each(GESTURES)("$name", (gesture) => {
    test("applies when no import comes in between", async () => {
      const running = await stage(gesture.modules);
      gesture.release(running, gesture.begin(running));
      expect(running.errors).toEqual([]);
      gesture.expectApplied(running);
    });

    test("is an interaction from its start until its drop", async () => {
      const running = await stage(gesture.modules);
      expect(running.modeler.interaction.active()).toBe(false);

      const pointerAt = gesture.begin(running);
      expect(running.modeler.interaction.active()).toBe(true);
      expect(delivered(running)).toEqual([true]);

      gesture.release(running, pointerAt);
      expect(running.modeler.interaction.active()).toBe(false);
      expect(delivered(running)).toEqual([true, false]);
      expect(running.errors).toEqual([]);
    });

    test("is an interaction until Escape cancels it", async () => {
      const running = await stage(gesture.modules);
      gesture.begin(running);
      expect(running.modeler.interaction.active()).toBe(true);

      document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
      expect(running.modeler.interaction.active()).toBe(false);
      expect(delivered(running)).toEqual([true, false]);
      expect(running.changes()).toBe(0);
    });

    test("is cancelled by an import that arrives while it runs, as Escape cancels it", async () => {
      const running = await stage(gesture.modules);
      const pointerAt = gesture.begin(running);
      expect(dragging(running).context()?.active).toBe(true);
      expect(container(running).querySelector(GESTURE_PREVIEW) !== null).toBe(
        gesture.previewOnCanvas,
      );

      const selections: string[][] = [];
      const stopRecording = running.modeler.elements.onSelection((ids) => selections.push(ids));
      const imported = running.modeler.importText(AFTER);
      expect(running.modeler.interaction.active()).toBe(false);
      expect(delivered(running)).toEqual([true, false]);
      await imported;
      stopRecording();
      expect(selections.flat()).toEqual([]);
      expect(dragging(running).context()).toBeFalsy();
      expect(container(running).querySelector(GESTURE_PREVIEW)).toBeNull();
      gesture.release(running, pointerAt);

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(selectedIds(running)).toEqual([]);
      expect(container(running).classList.contains("cm-dragging")).toBe(false);

      service<Modeling>(running, "modeling").moveElements([shape(running, "c")], { x: 30, y: 0 });
      expect(running.changes()).toBe(1);
    });

    // The lasso changes no content, so no host imports from its drop.
    if (gesture === LASSO) return;

    test("applies its drop, then the import the host makes from its change listener", async () => {
      const running = await stage(gesture.modules);
      const imports: Array<Promise<unknown>> = [];
      running.modeler.onContentChanged(() => {
        if (imports.length === 0) imports.push(running.modeler.importText(AFTER));
      });

      gesture.release(running, gesture.begin(running));
      expect(imports).toHaveLength(1);
      // The drop's own listeners finish on the map the drop changed; the import waits for them.
      gesture.expectApplied(running);
      await imports[0];

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(dragging(running).context()).toBeFalsy();
      expect(delivered(running)).toEqual([true, false]);
      await nextTasks();
      expect(document.querySelector(".djs-popup")).toBeNull();
      expect(running.errors).toEqual([]);
      service<Modeling>(running, "modeling").moveElements([shape(running, "c")], { x: 30, y: 0 });
      expect(running.changes()).toBe(2);
    });
  });

  describe("a press on context B that has not reached the drag threshold", () => {
    test("is ended by an import, so the moves after it start no drag", async () => {
      const running = await stage();
      const start = centreOfShape(running, "b");
      pointer(hitArea(running, "b"), "mousedown", start);
      pointer(document, "mousemove", shifted(start, 2, 1));
      expect(dragging(running).context()?.prefix).toBe("shape.move");
      expect(dragging(running).context()?.active).toBeFalsy();

      expect(running.modeler.interaction.active()).toBe(false);

      await running.modeler.importText(AFTER);
      expect(dragging(running).context()).toBeFalsy();
      hoverCanvasAt(running, shifted(start, 40, 20));
      pointer(document, "mouseup", shifted(start, 40, 20));

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(dragging(running).context()).toBeFalsy();
      expect(container(running).querySelector(GESTURE_PREVIEW)).toBeNull();
      expect(delivered(running)).toEqual([]);
      service<Modeling>(running, "modeling").moveElements([shape(running, "c")], { x: 30, y: 0 });
      expect(running.changes()).toBe(1);
    });
  });

  describe("an import the renderer rejects leaves the running gesture alone", () => {
    test("a text that does not parse", async () => {
      const running = await stage();
      const pointerAt = MOVE.begin(running);

      await expect(running.modeler.importText("{ no context map")).rejects.toThrow();
      expect(running.modeler.interaction.active()).toBe(true);
      expect(delivered(running)).toEqual([true]);
      MOVE.release(running, pointerAt);

      expect(running.errors).toEqual([]);
      MOVE.expectApplied(running);
      expect(delivered(running)).toEqual([true, false]);
    });

    test("a document the canvas cannot draw: two contexts share an id", async () => {
      const running = await stage();
      const pointerAt = MOVE.begin(running);
      const parsed = parseDocumentText(AFTER);
      if (!parsed.ok) throw new Error(parsed.error);
      const sharedId: CmDocument = {
        ...parsed.document,
        contexts: parsed.document.contexts.map((context) =>
          context.id === "c" ? { ...context, id: "b" } : context,
        ),
      };

      expect(() => running.modeler.diagram.importDocument(sharedId)).toThrow(/more than once/);
      MOVE.release(running, pointerAt);

      expect(running.errors).toEqual([]);
      MOVE.expectApplied(running);
    });
  });

  describe("the lasso tool armed in the palette", () => {
    function lassoEntry(stage: Stage): HTMLElement {
      return paletteEntry(stage, "lasso-tool");
    }

    function arm(stage: Stage): void {
      pointer(lassoEntry(stage), "click", centreOfBox(lassoEntry(stage)), { detail: 1 });
    }

    test.each([
      { pointer: "still on the palette", onCanvasFirst: false },
      { pointer: "already on the canvas", onCanvasFirst: true },
    ])("stays armed across an import, the pointer $pointer", async ({ onCanvasFirst }) => {
      const running = await stage();
      arm(running);
      if (onCanvasFirst) hoverCanvasAt(running, clientPoint(running, FREE_SPOT));
      expect(dragging(running).context()?.prefix).toBe("lasso.selection");

      expect(running.modeler.interaction.active()).toBe(false);

      await running.modeler.importText(AFTER);

      expect(dragging(running).context()?.prefix).toBe("lasso.selection");
      expect(lassoEntry(running).classList.contains("highlighted-entry")).toBe(true);
      expect(running.modeler.interaction.active()).toBe(false);
      expect(delivered(running)).toEqual([]);

      const start = clientPoint(running, LASSO_FROM);
      hoverCanvasAt(running, start);
      pointer(svg(running), "mousedown", start);
      expect(running.modeler.interaction.active()).toBe(true);
      const end = clientPoint(running, LASSO_TO);
      pointer(document, "mousemove", end);
      pointer(document, "mouseup", end);

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(selectedIds(running)).toEqual(["b", "c"]);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(delivered(running)).toEqual([true, false]);
    });

    test("its press starts a lasso drag, which an import cancels", async () => {
      const running = await stage();
      arm(running);
      const start = clientPoint(running, LASSO_FROM);
      hoverCanvasAt(running, start);
      pointer(svg(running), "mousedown", start);
      const end = clientPoint(running, LASSO_TO);
      pointer(document, "mousemove", end);
      expect(dragging(running).context()?.prefix).toBe("lasso");
      expect(container(running).querySelector(GESTURE_PREVIEW)).not.toBeNull();

      await running.modeler.importText(AFTER);
      expect(dragging(running).context()).toBeFalsy();
      expect(container(running).querySelector(GESTURE_PREVIEW)).toBeNull();
      pointer(document, "mousemove", shifted(end, 5, 5));
      pointer(document, "mouseup", shifted(end, 5, 5));

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(selectedIds(running)).toEqual([]);
      expect(lassoEntry(running).classList.contains("highlighted-entry")).toBe(false);
      expect(running.modeler.exportText()).toBe(AFTER);
    });
  });

  describe("a pan of the canvas, dragged on its empty ground", () => {
    test("is no interaction, and an import leaves it running", async () => {
      const running = await stage();
      const canvas = service<Canvas>(running, "canvas");
      canvas.focus();
      const start = clientPoint(running, FREE_SPOT);
      pointer(svg(running), "mousedown", start);
      pointer(document, "mousemove", shifted(start, 40, 0));
      const panned = canvas.viewbox();
      expect(running.modeler.interaction.active()).toBe(false);

      await running.modeler.importText(AFTER);
      const fitted = canvas.viewbox();
      expect(fitted.x).not.toBe(panned.x);
      pointer(document, "mousemove", shifted(start, 70, 0));
      expect(canvas.viewbox().x).toBeCloseTo(fitted.x - 30 / fitted.scale, 3);
      pointer(document, "mouseup", shifted(start, 70, 0));

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(delivered(running)).toEqual([]);
    });
  });

  describe("an import from the change listener of a drop waits until the drop has ended", () => {
    function dragEndings(stage: Stage): string[] {
      const endings: string[] = [];
      const eventBus = service<EventBus>(stage, "eventBus");
      eventBus.on("drag.ended", () => endings.push("ended"));
      eventBus.on("drag.canceled", () => endings.push("canceled"));
      return endings;
    }

    test("a map without the context the drop moved, with another one selected before the drag", async () => {
      const running = await stage();
      const endings = dragEndings(running);
      let reimport: Promise<unknown> | undefined;
      running.modeler.onContentChanged(() => {
        reimport ??= running.modeler.importText(BEFORE_WITHOUT_B);
      });
      running.modeler.elements.reveal("a");

      MOVE.release(running, MOVE.begin(running));
      expect(reimport).toBeDefined();
      await reimport;

      expect(running.errors).toEqual([]);
      expect(endings).toEqual(["ended"]);
      expect(running.changes()).toBe(1);
      expect(running.modeler.exportText()).toBe(BEFORE_WITHOUT_B);
      expect(selectedIds(running)).toEqual([]);
      service<Modeling>(running, "modeling").moveElements([shape(running, "c")], { x: 30, y: 0 });
      expect(running.changes()).toBe(2);
    });

    test("its promise settles after the import, in the order the host called it", async () => {
      const running = await stage();
      const settled: string[] = [];
      running.modeler.onContentChanged(() => {
        if (settled.length > 0) return;
        void running.modeler.importText(BEFORE_WITHOUT_B).then(() => settled.push("first"));
        void running.modeler.importText(AFTER).then(() => settled.push("second"));
        settled.push("called");
      });

      MOVE.release(running, MOVE.begin(running));
      expect(settled).toEqual(["called"]);
      MOVE.expectApplied(running);
      await nextTasks(1);

      expect(settled).toEqual(["called", "first", "second"]);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(running.errors).toEqual([]);
    });

    test("an echo of an append dropped from the context pad keeps its subdomain-type menu", async () => {
      const running = await stage();
      let echo: Promise<unknown> | undefined;
      running.modeler.onContentChanged(() => {
        echo ??= running.modeler.importText(running.modeler.exportText());
      });
      const entry = contextPadEntry(running, "b", "append-context");
      const start = centreOfBox(entry);
      dragStart(entry, start);
      const onCanvas = clientPoint(running, FREE_SPOT);
      hoverCanvasAt(running, onCanvas);
      pointer(document, "mousemove", shifted(onCanvas, 10, 0));
      pointer(document, "mouseup", shifted(onCanvas, 10, 0));
      const appendedText = running.modeler.exportText();
      await echo;
      await nextTasks();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(running.modeler.exportText()).toBe(appendedText);
      const appended = exported(running).contexts.find(
        (context) => !["a", "b", "c"].includes(context.id),
      );
      if (!appended) throw new Error("the append added no context");
      expect(selectedIds(running)).toEqual([appended.id]);
      expect(service<ContextPad>(running, "contextPad").isOpen(shape(running, appended.id))).toBe(
        true,
      );
      const menu = document.querySelector(".djs-popup");
      expect(menu?.querySelector(".djs-popup-title")?.textContent).toBe("Subdomain type");

      menu!
        .querySelector('[data-id="type-core"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      expect(running.changes()).toBe(2);
      expect(
        exported(running).contexts.find((context) => context.id === appended.id),
      ).toMatchObject({
        subdomainType: "core",
      });
    });
  });

  describe("an import from the interaction listener when Escape ends a gesture", () => {
    test("waits until the cancel has ended", async () => {
      const running = await stage();
      let reimport: Promise<unknown> | undefined;
      running.modeler.interaction.onChange((active) => {
        if (!active) reimport ??= running.modeler.importText(AFTER);
      });
      MOVE.begin(running);

      document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
      expect(reimport).toBeDefined();
      await reimport;

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(dragging(running).context()).toBeFalsy();
    });
  });

  describe("an interaction listener of the host that throws when the gesture ends", () => {
    const failure = new Error("the host's listener failed");

    async function settlesSoon(promise: Promise<unknown>): Promise<"settled" | "pending"> {
      return Promise.race([
        promise.then(() => "settled" as const),
        nextTasks(5).then(() => "pending" as const),
      ]);
    }

    function throwOnEnd(stage: Stage): boolean[] {
      stage.modeler.interaction.onChange((active) => {
        if (!active) throw failure;
      });
      const heardAfter: boolean[] = [];
      stage.modeler.interaction.onChange((active) => heardAfter.push(active));
      return heardAfter;
    }

    test("after a drop leaves the next import to run, and the next listener hears the end", async () => {
      const running = await stage();
      const heardAfter = throwOnEnd(running);

      MOVE.release(running, MOVE.begin(running));
      MOVE.expectApplied(running);

      expect(await settlesSoon(running.modeler.importText(AFTER))).toBe("settled");
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(delivered(running)).toEqual([true, false]);
      expect(heardAfter).toEqual([true, false]);
      expect(running.errors).toEqual([failure]);
    });

    test("while an import cancels the gesture leaves that import to apply", async () => {
      const running = await stage();
      const heardAfter = throwOnEnd(running);
      const pointerAt = MOVE.begin(running);

      await running.modeler.importText(AFTER);
      MOVE.release(running, pointerAt);

      expect(running.changes()).toBe(0);
      expect(running.modeler.exportText()).toBe(AFTER);
      expect(delivered(running)).toEqual([true, false]);
      expect(heardAfter).toEqual([true, false]);
      expect(running.errors).toEqual([failure]);
      expect(await settlesSoon(running.modeler.importText(BEFORE))).toBe("settled");
      expect(running.modeler.exportText()).toBe(BEFORE);
    });
  });

  describe("clear() during a running drag", () => {
    test("cancels the drag first, so its release applies nothing", async () => {
      const running = await stage();
      const pointerAt = MOVE.begin(running);

      running.modeler.diagram.clear();
      expect(dragging(running).context()).toBeFalsy();
      expect(delivered(running)).toEqual([true, false]);
      MOVE.release(running, pointerAt);

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      await running.modeler.importText(AFTER);
      service<Modeling>(running, "modeling").moveElements([shape(running, "c")], { x: 30, y: 0 });
      expect(running.changes()).toBe(1);
    });

    test("leaves the lasso tool armed in the palette", async () => {
      const running = await stage();
      const entry = paletteEntry(running, "lasso-tool");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });

      running.modeler.diagram.clear();

      expect(dragging(running).context()?.prefix).toBe("lasso.selection");
      expect(running.errors).toEqual([]);
    });
  });
});

describe("an import waits until the user's action has finished", () => {
  const CONTEXT_SIZE = { width: 200, height: 110 };

  const BEFORE = (() => {
    const contextMap = draft(emptyDocument("User actions"));
    contextMap.contexts = [
      { id: "a", label: "A", position: { x: 100, y: 100 }, size: CONTEXT_SIZE },
      { id: "b", label: "B", position: { x: 450, y: 100 }, size: CONTEXT_SIZE },
      { id: "c", label: "C", position: { x: 450, y: 380 }, size: CONTEXT_SIZE },
    ];
    contextMap.relationships = [{ id: "r", from: "a", to: "b", pattern: "upstream-downstream" }];
    return serializeDocumentText(contextMap);
  })();

  /** Free canvas between B and C, in diagram coordinates. */
  const FREE_SPOT = { x: 550, y: 295 };

  interface ClientPoint {
    clientX: number;
    clientY: number;
  }

  interface DirectEditing {
    isActive(element?: unknown): boolean;
    complete(): void;
  }

  interface Stage {
    modeler: CollaborativeContextMapsModeler;
    changes(): number;
    errors: unknown[];
    /** What the canvas did, in order: the import, and each popup and label editor that opened. */
    steps: string[];
  }

  const teardowns: Array<() => void> = [];

  afterEach(() => {
    for (const teardown of teardowns.splice(0)) teardown();
  });

  async function stage(): Promise<Stage> {
    const host = attachedHost(900, 640);
    const modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    await modeler.importText(BEFORE);
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const steps: string[] = [];
    const eventBus = modeler.diagram.get<EventBus>("eventBus");
    eventBus.on("import.done", () => steps.push("import"));
    eventBus.on("popupMenu.open", () => steps.push("menu"));
    eventBus.on("directEditing.activate", () => steps.push("editor"));
    const errors: unknown[] = [];
    const collectError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
    window.addEventListener("error", collectError);
    teardowns.push(() => {
      window.removeEventListener("error", collectError);
      modeler.destroy();
      host.parentElement?.remove();
    });
    return { modeler, changes: () => changes, errors, steps };
  }

  /** The host echoes its own change back: it imports the export from inside the change listener. */
  function echoOnce(stage: Stage): () => Promise<unknown> | undefined {
    let echo: Promise<unknown> | undefined;
    stage.modeler.onContentChanged(() => {
      echo ??= stage.modeler.importText(stage.modeler.exportText());
    });
    return () => echo;
  }

  interface Echoes {
    calls: Array<Promise<unknown>>;
    /** The indices of the echoes in the order their promises settled. */
    settled: number[];
  }

  /** A host that echoes every change back, each with the export of the moment it was told. */
  function echoEach(stage: Stage): Echoes {
    const echoes: Echoes = { calls: [], settled: [] };
    stage.modeler.onContentChanged(() => {
      const index = echoes.calls.length;
      echoes.calls.push(
        stage.modeler.importText(stage.modeler.exportText()).then(() => echoes.settled.push(index)),
      );
    });
    return echoes;
  }

  /** Lets the tasks run that the canvas deferred (the pad's position, the type menu, the editor). */
  async function nextTasks(count = 4): Promise<void> {
    for (let task = 0; task < count; task += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  function service<T>(stage: Stage, name: string): T {
    return stage.modeler.diagram.get<T>(name);
  }

  function container(stage: Stage): HTMLElement {
    return service<Canvas>(stage, "canvas").getContainer();
  }

  function svg(stage: Stage): SVGSVGElement {
    return container(stage).querySelector<SVGSVGElement>(":scope > svg")!;
  }

  function shape(stage: Stage, id: string): Shape {
    return service<ElementRegistry>(stage, "elementRegistry").get(id) as Shape;
  }

  function clientPoint(stage: Stage, point: { x: number; y: number }): ClientPoint {
    const canvas = service<Canvas>(stage, "canvas");
    const viewbox = canvas.viewbox();
    const box = canvas.getContainer().getBoundingClientRect();
    return {
      clientX: box.left + (point.x - viewbox.x) * viewbox.scale,
      clientY: box.top + (point.y - viewbox.y) * viewbox.scale,
    };
  }

  function centreOfShape(stage: Stage, id: string): ClientPoint {
    const { x, y, width, height } = shape(stage, id);
    return clientPoint(stage, { x: x + width / 2, y: y + height / 2 });
  }

  function centreOfBox(element: Element): ClientPoint {
    const box = element.getBoundingClientRect();
    return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
  }

  function shifted(point: ClientPoint, right: number, down: number): ClientPoint {
    return { clientX: point.clientX + right, clientY: point.clientY + down };
  }

  function pointer(
    target: EventTarget,
    type: string,
    at: ClientPoint,
    init: MouseEventInit = {},
  ): void {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...at, ...init }),
    );
  }

  function hitArea(stage: Stage, id: string): SVGElement {
    const graphics = service<ElementRegistry>(stage, "elementRegistry").getGraphics(id);
    return graphics.querySelector<SVGElement>(".djs-hit") ?? graphics;
  }

  function hoverCanvasAt(stage: Stage, at: ClientPoint): void {
    pointer(document, "mousemove", at);
    pointer(svg(stage), "mouseover", at);
    pointer(document, "mousemove", at);
  }

  function contextPadEntry(stage: Stage, contextId: string, action: string): HTMLElement {
    service<Selection>(stage, "selection").select(shape(stage, contextId) as DiagramElement);
    const entry = container(stage).querySelector<HTMLElement>(
      `.djs-context-pad.open [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the context pad of ${contextId} has no "${action}" entry`);
    return entry;
  }

  function paletteEntry(stage: Stage, action: string): HTMLElement {
    const entry = container(stage).querySelector<HTMLElement>(
      `.djs-palette [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the palette has no "${action}" entry`);
    return entry;
  }

  function exported(stage: Stage): CmDocument {
    const parsed = parseDocumentText(stage.modeler.exportText());
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.document;
  }

  function exportedContext(stage: Stage, id: string): CmDocument["contexts"][number] | undefined {
    return exported(stage).contexts.find((context) => context.id === id);
  }

  function selectedIds(stage: Stage): string[] {
    return (service<Selection>(stage, "selection").get() as DiagramElement[])
      .map((element) => element.id)
      .sort();
  }

  function labelEditing(stage: Stage): CmLabelEditing {
    return service<CmLabelEditing>(stage, "cmLabelEditing");
  }

  function directEditing(stage: Stage): DirectEditing {
    return service<DirectEditing>(stage, "directEditing");
  }

  function editorContent(stage: Stage): HTMLElement {
    const content = container(stage).querySelector<HTMLElement>(".djs-direct-editing-content");
    if (!content) throw new Error("no label editor is open");
    return content;
  }

  /** Opens the name editor of context A and types a new name, uncommitted. */
  function typeNameOfA(stage: Stage, name: string): void {
    labelEditing(stage).activate(shape(stage, "a") as never);
    editorContent(stage).innerText = name;
  }

  /** The open label editor edits the element the canvas holds under `id`, not a removed one. */
  function expectEditorOnLiveElement(stage: Stage, id: string): void {
    expect(labelEditing(stage).openEdit()?.elementId).toBe(id);
    expect(directEditing(stage).isActive(shape(stage, id))).toBe(true);
  }

  /** The element the open popup menu acts on; its entries change exactly that element. */
  function popupTarget(stage: Stage): unknown {
    const popupMenu = service<PopupMenu>(stage, "popupMenu");
    if (!popupMenu.isOpen()) return undefined;
    return (popupMenu as unknown as { _current: { target: unknown } })._current.target;
  }

  function chooseInMenu(entryId: string): void {
    const entry = document.querySelector(`.djs-popup [data-id="${entryId}"]`);
    if (!entry) throw new Error(`the open menu has no "${entryId}" entry`);
    entry.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
  }

  function addedContextId(stage: Stage): string {
    const added = exported(stage).contexts.find((context) => !["a", "b", "c"].includes(context.id));
    if (!added) throw new Error("no context was added");
    return added.id;
  }

  /** A peer's text: the map on the canvas right now, with context C renamed. */
  function peerText(stage: Stage, label = "C by a peer"): string {
    const document = exported(stage);
    return serializeDocumentText({
      ...document,
      contexts: document.contexts.map((context) =>
        context.id === "c" ? { ...context, label } : context,
      ),
    });
  }

  /** Records each value `interaction` reports, in order. */
  function interactionChanges(stage: Stage): boolean[] {
    const changes: boolean[] = [];
    stage.modeler.interaction.onChange((active) => changes.push(active));
    return changes;
  }

  /** Opens the description prompt of context A and types a description, uncommitted. */
  function typeDescriptionOfA(stage: Stage, description: string): HTMLTextAreaElement {
    const entry = contextPadEntry(stage, "a", "description");
    pointer(entry, "click", centreOfBox(entry), { detail: 1 });
    const field = container(stage).querySelector<HTMLTextAreaElement>(".cm-pad-prompt__field");
    if (!field) throw new Error("no description prompt is open");
    field.value = description;
    return field;
  }

  /** Presses on context B, then moves it 60 px to the right and releases it. */
  async function pressAndMoveB(
    stage: Stage,
    afterPress: () => void = () => undefined,
  ): Promise<void> {
    const start = centreOfShape(stage, "b");
    pointer(hitArea(stage, "b"), "mousedown", start);
    afterPress();
    await nextTasks(1);
    pointer(document, "mousemove", shifted(start, 20, 0));
    hoverCanvasAt(stage, shifted(start, 60, 0));
    pointer(document, "mouseup", shifted(start, 60, 0));
    await nextTasks();
  }

  describe("an import from the change listener of a user action waits until the action has finished", () => {
    test("a click append from the context pad, the subdomain-type menu it opens included", async () => {
      const running = await stage();
      const echo = echoOnce(running);
      const entry = contextPadEntry(running, "b", "append-context");

      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      expect(echo()).toBeDefined();
      const appendedText = running.modeler.exportText();
      const appended = addedContextId(running);
      await echo();
      await nextTasks();

      expect(running.steps).toEqual(["menu", "import", "menu"]);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(running.modeler.exportText()).toBe(appendedText);
      expect(selectedIds(running)).toEqual([appended]);
      expect(service<ContextPad>(running, "contextPad").isOpen(shape(running, appended))).toBe(
        true,
      );
      expect(popupTarget(running)).toBe(shape(running, appended));
      expect(document.querySelector(".djs-popup-title")?.textContent).toBe("Subdomain type");

      chooseInMenu("type-core");
      expect(running.changes()).toBe(2);
      expect(exportedContext(running, appended)).toMatchObject({ subdomainType: "core" });
    });

    test("an append dragged from the context pad, the subdomain-type menu it opens included", async () => {
      const running = await stage();
      const echo = echoOnce(running);
      const entry = contextPadEntry(running, "b", "append-context");
      const start = centreOfBox(entry);
      entry.dispatchEvent(
        new DragEvent("dragstart", { bubbles: true, cancelable: true, ...start }),
      );
      const onCanvas = clientPoint(running, FREE_SPOT);
      hoverCanvasAt(running, onCanvas);
      pointer(document, "mousemove", shifted(onCanvas, 10, 0));
      pointer(document, "mouseup", shifted(onCanvas, 10, 0));
      expect(echo()).toBeDefined();
      const appended = addedContextId(running);
      await echo();
      await nextTasks();

      expect(running.steps).toEqual(["menu", "import", "menu"]);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(popupTarget(running)).toBe(shape(running, appended));
    });

    test("a keyboard create from the palette, its name editor included", async () => {
      const running = await stage();
      const echo = echoOnce(running);

      paletteEntry(running, "context.core").dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }),
      );
      expect(echo()).toBeDefined();
      const created = addedContextId(running);
      await echo();
      await nextTasks();

      expect(running.steps).toEqual(["editor", "import", "editor"]);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expectEditorOnLiveElement(running, created);
      expect(selectedIds(running)).toEqual([created]);

      editorContent(running).innerText = "Billing";
      directEditing(running).complete();
      expect(running.changes()).toBe(2);
      expect(exportedContext(running, created)?.label).toBe("Billing");
    });

    test.each([
      {
        commit: "Enter",
        event: () =>
          new KeyboardEvent("keydown", {
            key: "Enter",
            keyCode: 13,
            bubbles: true,
            cancelable: true,
          }),
      },
      { commit: "leaving the field", event: () => new FocusEvent("focusout", { bubbles: true }) },
    ])("a label commit with $commit, which closes the editor", async ({ event }) => {
      const running = await stage();
      const echo = echoOnce(running);
      typeNameOfA(running, "Billing");

      editorContent(running).dispatchEvent(event());
      expect(echo()).toBeDefined();
      await echo();
      await nextTasks();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(exportedContext(running, "a")?.label).toBe("Billing");
      expect(labelEditing(running).openEdit()).toBeUndefined();
      expect(container(running).querySelector(".djs-direct-editing-content")).toBeNull();
    });

    test("a toggle in the integration-roles menu, which keeps the menu open", async () => {
      const running = await stage();
      const echo = echoOnce(running);
      const entry = contextPadEntry(running, "r", "roles");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });

      chooseInMenu("upstream-OHS");
      expect(echo()).toBeDefined();
      await echo();
      await nextTasks();

      expect(running.steps).toEqual(["menu", "menu", "import", "menu"]);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(popupTarget(running)).toBe(shape(running, "r"));
      expect(document.querySelector(".djs-popup-title")?.textContent).toBe("Integration roles");

      chooseInMenu("upstream-PL");
      expect(running.changes()).toBe(2);
      expect(exported(running).relationships[0]).toMatchObject({ upstreamRoles: ["OHS", "PL"] });
    });

    test("a press on another context that commits the label, whose move the import ends", async () => {
      const running = await stage();
      const echoes = echoEach(running);
      const reported = interactionChanges(running);
      typeNameOfA(running, "Billing");
      running.steps.length = 0;

      await pressAndMoveB(running, () => {
        expect(echoes.calls).toHaveLength(1);
        expect(running.steps).toEqual([]);
      });
      await Promise.all(echoes.calls);

      expect(running.steps).toEqual(["import"]);
      expect(echoes.calls).toHaveLength(1);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(exportedContext(running, "a")?.label).toBe("Billing");
      expect(exportedContext(running, "b")?.position.x).toBe(450);
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();
      expect(reported).toEqual([]);
    });

    test("a press that commits the description prompt, whose move the import ends", async () => {
      const running = await stage();
      const echoes = echoEach(running);
      const field = typeDescriptionOfA(running, "Purpose");
      expect(document.activeElement).toBe(field);
      running.steps.length = 0;

      // The browser moves the focus after the press has run, which commits the prompt.
      await pressAndMoveB(running, () => svg(running).focus());
      await Promise.all(echoes.calls);

      expect(running.steps).toEqual(["import"]);
      expect(echoes.calls).toHaveLength(1);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(exportedContext(running, "a")?.description).toBe("Purpose");
      expect(exportedContext(running, "b")?.position.x).toBe(450);
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();
    });

    test("a peer's text imported during a press that committed a label ends the press, and nothing is reported after it", async () => {
      const running = await stage();
      let lastReported: string | undefined;
      running.modeler.onContentChanged(() => (lastReported = running.modeler.exportText()));
      typeNameOfA(running, "Billing");
      let peerImport: Promise<unknown> | undefined;
      let peer = "";

      await pressAndMoveB(running, () => {
        expect(running.changes()).toBe(1);
        expect(running.modeler.interaction.active()).toBe(false);
        peer = peerText(running);
        peerImport = running.modeler.importText(peer);
      });
      await peerImport;

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(lastReported).toBeDefined();
      expect(running.modeler.exportText()).toBe(peer);
      expect(exportedContext(running, "b")?.position.x).toBe(450);
      expect(exportedContext(running, "c")?.label).toBe("C by a peer");
    });

    test("a click on a creating palette entry that commits the label, whose create the import ends", async () => {
      const running = await stage();
      const echoes = echoEach(running);
      const reported = interactionChanges(running);
      typeNameOfA(running, "Billing");

      const entry = paletteEntry(running, "context.supporting");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      expect(echoes.calls).toHaveLength(1);
      expect(running.errors).toEqual([]);
      expect(service<Dragging>(running, "dragging").context()?.prefix).toBe("create");
      expect(running.modeler.interaction.active()).toBe(true);
      await Promise.all(echoes.calls);
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();
      expect(running.modeler.interaction.active()).toBe(false);

      const drop = clientPoint(running, FREE_SPOT);
      hoverCanvasAt(running, drop);
      pointer(svg(running), "mousedown", drop);
      pointer(document, "mouseup", drop);
      await nextTasks();

      expect(echoes.calls).toHaveLength(1);
      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(reported).toEqual([true, false]);
      expect(exportedContext(running, "a")?.label).toBe("Billing");
      expect(exported(running).contexts).toHaveLength(3);
    });

    test("a click on the lasso tool that commits the label leaves the tool armed", async () => {
      const running = await stage();
      const echo = echoOnce(running);
      typeNameOfA(running, "Billing");

      const entry = paletteEntry(running, "lasso-tool");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      expect(echo()).toBeDefined();
      await echo();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(1);
      expect(exportedContext(running, "a")?.label).toBe("Billing");
      expect(service<Dragging>(running, "dragging").context()?.prefix).toBe("lasso.selection");
      expect(running.modeler.interaction.active()).toBe(false);
    });

    test("a peer's import after the append has finished closes its subdomain-type menu", async () => {
      const running = await stage();
      const entry = contextPadEntry(running, "b", "append-context");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      await nextTasks();
      expect(document.querySelector(".djs-popup-title")?.textContent).toBe("Subdomain type");

      await running.modeler.importText(peerText(running));
      await nextTasks();

      expect(running.steps).toEqual(["menu", "import"]);
      expect(service<PopupMenu>(running, "popupMenu").isOpen()).toBe(false);
      expect(exportedContext(running, "c")?.label).toBe("C by a peer");
    });

    test("a peer's import after a roles toggle has finished closes the integration-roles menu", async () => {
      const running = await stage();
      const entry = contextPadEntry(running, "r", "roles");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      chooseInMenu("upstream-OHS");
      await nextTasks();
      expect(document.querySelector(".djs-popup-title")?.textContent).toBe("Integration roles");

      await running.modeler.importText(peerText(running));
      await nextTasks();

      expect(running.steps).toEqual(["menu", "menu", "import"]);
      expect(service<PopupMenu>(running, "popupMenu").isOpen()).toBe(false);
      expect(exported(running).relationships[0]).toMatchObject({ upstreamRoles: ["OHS"] });
    });

    test("an import that waits for the action rejects once the modeler is destroyed", async () => {
      const running = await stage();
      const echo = echoOnce(running);
      const entry = contextPadEntry(running, "b", "append-context");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });

      running.modeler.destroy();

      await expect(echo()).rejects.toThrow(/destroyed/);
      expect(running.errors).toEqual([]);
    });
  });

  function commandStack(stage: Stage): CommandStack {
    return service<CommandStack>(stage, "commandStack");
  }

  function modeling(stage: Stage): Modeling {
    return service<Modeling>(stage, "modeling");
  }

  function select(stage: Stage, id: string): void {
    service<Selection>(stage, "selection").select(shape(stage, id) as DiagramElement);
  }

  /** A host that imports `text` once, from the first selection change after this call. */
  function importOnSelection(stage: Stage, text: string): () => Promise<unknown> | undefined {
    let reimport: Promise<unknown> | undefined;
    stage.modeler.elements.onSelection(() => {
      reimport ??= stage.modeler.importText(text);
    });
    return () => reimport;
  }

  /** The next edit is reported and exported, and its undo goes back to the imported text only. */
  function expectTheNextEditApplied(stage: Stage, imported: string): void {
    const changesBefore = stage.changes();
    modeling(stage).moveElements([shape(stage, "c")], { x: 40, y: 0 });
    expect(stage.changes()).toBe(changesBefore + 1);
    expect(exportedContext(stage, "c")?.position.x).toBe(490);
    commandStack(stage).undo();
    expect(stage.modeler.exportText()).toBe(imported);
    expect(commandStack(stage).canUndo()).toBe(false);
  }

  interface DeselectingCommand {
    what: string;
    /** Selects the context the command removes; returns the command. */
    prepare(stage: Stage): () => void;
  }

  // diagram-js deselects an element its canvas removes, inside the command and before its change.
  const DESELECTING_COMMANDS: DeselectingCommand[] = [
    {
      what: "a delete of the selected context from its context pad",
      prepare(stage) {
        const entry = contextPadEntry(stage, "b", "delete");
        return () => pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      },
    },
    {
      what: "an undo of the create of the selected context",
      prepare(stage) {
        const context = service<CmElementFactory>(stage, "cmElementFactory").createNewContext(
          "core",
          "Billing",
        );
        const created = modeling(stage).createShape(
          context as unknown as Shape,
          { x: 900, y: 450 },
          service<Canvas>(stage, "canvas").getRootElement() as Shape,
        );
        select(stage, created.id);
        return () => commandStack(stage).undo();
      },
    },
    {
      what: "a redo of the delete of the selected context",
      prepare(stage) {
        modeling(stage).removeElements([shape(stage, "b")]);
        commandStack(stage).undo();
        select(stage, "b");
        return () => commandStack(stage).redo();
      },
    },
  ];

  describe("an import from the selection listener inside a command, an undo or a redo waits until it has finished", () => {
    test.each(DESELECTING_COMMANDS)(
      "$what: the command runs whole, then the import replaces its result",
      async ({ prepare }) => {
        const running = await stage();
        const run = prepare(running);
        await nextTasks();
        const changesBefore = running.changes();
        const imported = peerText(running);
        const reimport = importOnSelection(running, imported);
        running.steps.length = 0;

        run();
        expect(reimport()).toBeDefined();
        expect(running.steps).not.toContain("import");
        expect(running.errors).toEqual([]);
        await reimport();
        await nextTasks();

        expect(running.steps).toEqual(["import"]);
        expect(running.errors).toEqual([]);
        expect(running.changes()).toBe(changesBefore + 1);
        expect(running.modeler.exportText()).toBe(imported);
        expect(commandStack(running).canUndo()).toBe(false);
        expect(commandStack(running).canRedo()).toBe(false);
        expectTheNextEditApplied(running, imported);
      },
    );
  });

  interface DragStart {
    what: string;
    /** Activates a drag; its start deselects context A. */
    start(stage: Stage): void;
  }

  const DRAG_STARTS_WHILE_A_IS_SELECTED: DragStart[] = [
    {
      what: "a move of another context",
      start(stage) {
        const from = centreOfShape(stage, "b");
        pointer(hitArea(stage, "b"), "mousedown", from);
        pointer(document, "mousemove", shifted(from, 20, 0));
      },
    },
    {
      what: "a create from the palette",
      start(stage) {
        const entry = paletteEntry(stage, "context.supporting");
        pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      },
    },
  ];

  describe("an import from the selection listener at a drag's start runs once diagram-js has started the drag, and ends it", () => {
    test("a move of another context, whose start deselects the selected one", async () => {
      const running = await stage();
      const reported = interactionChanges(running);
      select(running, "a");
      const imported = peerText(running);
      const reimport = importOnSelection(running, imported);
      const start = centreOfShape(running, "b");

      pointer(hitArea(running, "b"), "mousedown", start);
      expect(reimport()).toBeUndefined();
      pointer(document, "mousemove", shifted(start, 20, 0));
      expect(reimport()).toBeDefined();
      expect(running.errors).toEqual([]);
      expect(service<Dragging>(running, "dragging").context()?.prefix).toBe("shape.move");
      expect(running.modeler.interaction.active()).toBe(true);
      await reimport();
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();

      hoverCanvasAt(running, shifted(start, 60, 0));
      pointer(document, "mouseup", shifted(start, 60, 0));
      await nextTasks();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(reported).toEqual([true, false]);
      expect(running.modeler.exportText()).toBe(imported);
      expect(exportedContext(running, "b")?.position.x).toBe(450);
      expectTheNextEditApplied(running, imported);
    });

    test("a create from the palette while a context is selected", async () => {
      const running = await stage();
      const reported = interactionChanges(running);
      select(running, "a");
      const imported = peerText(running);
      const reimport = importOnSelection(running, imported);

      const entry = paletteEntry(running, "context.supporting");
      pointer(entry, "click", centreOfBox(entry), { detail: 1 });
      expect(reimport()).toBeDefined();
      expect(running.errors).toEqual([]);
      expect(service<Dragging>(running, "dragging").context()?.prefix).toBe("create");
      expect(running.modeler.interaction.active()).toBe(true);
      await reimport();
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();

      const drop = clientPoint(running, FREE_SPOT);
      hoverCanvasAt(running, drop);
      pointer(svg(running), "mousedown", drop);
      pointer(document, "mouseup", drop);
      await nextTasks();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(reported).toEqual([true, false]);
      expect(running.modeler.exportText()).toBe(imported);
      expect(exported(running).contexts).toHaveLength(3);
      expectTheNextEditApplied(running, imported);
    });

    test.each(DRAG_STARTS_WHILE_A_IS_SELECTED)(
      "$what: an import called after the one that waits, in the same task, runs after it",
      async ({ start }) => {
        const running = await stage();
        select(running, "a");
        const waiting = importOnSelection(running, peerText(running, "C by the first peer"));
        const later = peerText(running, "C by the second peer");
        const settled: string[] = [];

        start(running);
        expect(waiting()).toBeDefined();
        void waiting()?.then(() => settled.push("first"));
        await running.modeler.importText(later).then(() => settled.push("second"));
        await nextTasks();

        expect(running.errors).toEqual([]);
        expect(settled).toEqual(["first", "second"]);
        expect(running.steps.filter((step) => step === "import")).toHaveLength(2);
        expect(running.modeler.exportText()).toBe(later);
        expect(service<Dragging>(running, "dragging").context()).toBeFalsy();
        expect(running.changes()).toBe(0);
        expectTheNextEditApplied(running, later);
      },
    );

    test("an import from the interaction listener when the move starts", async () => {
      const running = await stage();
      const imported = peerText(running);
      let reimport: Promise<unknown> | undefined;
      running.modeler.interaction.onChange((active) => {
        if (active) reimport ??= running.modeler.importText(imported);
      });
      const reported = interactionChanges(running);
      const start = centreOfShape(running, "b");

      pointer(hitArea(running, "b"), "mousedown", start);
      pointer(document, "mousemove", shifted(start, 20, 0));
      expect(reimport).toBeDefined();
      expect(running.errors).toEqual([]);
      expect(service<Dragging>(running, "dragging").context()?.prefix).toBe("shape.move");
      await reimport;
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();

      hoverCanvasAt(running, shifted(start, 60, 0));
      pointer(document, "mouseup", shifted(start, 60, 0));
      await nextTasks();

      expect(running.errors).toEqual([]);
      expect(running.changes()).toBe(0);
      expect(reported).toEqual([true, false]);
      expect(running.modeler.exportText()).toBe(imported);
      expectTheNextEditApplied(running, imported);
    });

    test("a first move that a listener aborts leaves no import waiting", async () => {
      const running = await stage();
      const failure = new Error("a listener of the first move failed");
      service<EventBus>(running, "eventBus").once("drag.move", () => {
        throw failure;
      });
      const imported = peerText(running);
      const start = centreOfShape(running, "b");
      pointer(hitArea(running, "b"), "mousedown", start);
      pointer(document, "mousemove", shifted(start, 20, 0));
      await nextTasks(1);

      const settled = await Promise.race([
        running.modeler.importText(imported).then(() => "settled"),
        nextTasks(5).then(() => "pending"),
      ]);

      expect(settled).toBe("settled");
      expect(running.errors).toEqual([failure]);
      expect(running.modeler.exportText()).toBe(imported);
      expect(service<Dragging>(running, "dragging").context()).toBeFalsy();
    });
  });

  /**
   * Read before the destroy, since a service read afterwards would build a fresh diagram: once the
   * input's handler has returned, the modeler is destroyed, no error reached the window, the drag
   * and the canvas are gone, the release runs no command, and the modeler keeps its text.
   */
  function destroyedCleanly(running: Stage): () => Promise<void> {
    const dragging = service<Dragging>(running, "dragging");
    let commands = 0;
    service<EventBus>(running, "eventBus").on("commandStack.changed", () => (commands += 1));
    const canvas = svg(running);
    const release = clientPoint(running, FREE_SPOT);
    const before = running.modeler.exportText();
    return async () => {
      await nextTasks(1);
      expect(running.errors).toEqual([]);
      expect(dragging.context()).toBeFalsy();
      expect(canvas.isConnected).toBe(false);
      pointer(document, "mouseup", release);
      await nextTasks(1);
      expect(running.errors).toEqual([]);
      expect(commands).toBe(0);
      expect(running.modeler.interaction.active()).toBe(false);
      expect(running.modeler.exportText()).toBe(before);
    };
  }

  describe("a destroy from a listener at a drag's start throws nothing, and nothing reaches the host afterwards (#346)", () => {
    test.each(DRAG_STARTS_WHILE_A_IS_SELECTED)(
      "$what, from the selection listener: the listener hears nothing more",
      async ({ start }) => {
        const running = await stage();
        select(running, "a");
        const expectDestroyedCleanly = destroyedCleanly(running);
        const reported = interactionChanges(running);
        const heard: string[][] = [];
        running.modeler.elements.onSelection((ids) => {
          heard.push(ids);
          running.modeler.destroy();
        });

        start(running);
        expect(heard).toEqual([[]]);
        await expectDestroyedCleanly();
        expect(heard).toEqual([[]]);
        expect(reported).toEqual([]);
      },
    );

    test.each(DRAG_STARTS_WHILE_A_IS_SELECTED)(
      "$what, from the interaction listener: no later listener hears of it",
      async ({ start }) => {
        const running = await stage();
        const expectDestroyedCleanly = destroyedCleanly(running);
        running.modeler.interaction.onChange(() => running.modeler.destroy());
        const later = interactionChanges(running);

        start(running);
        await expectDestroyedCleanly();
        expect(later).toEqual([]);
      },
    );
  });
});

describe("a destroy from a listener", () => {
  /**
   * #380, #373: a host may destroy the modeler from any listener (#170). `interaction.onChange(false)`
   * comes inside diagram-js's `drag.cleanup`, and a destroy there made diagram-js cancel the drag a
   * second time from inside its own cleanup (`Cannot read properties of null (reading 'trapClick')`).
   * A destroy from the change listener at a drop or a keyboard create tore the map down while
   * diagram-js and the palette still selected the new context on it (`reading 'length'` in
   * `Canvas.getRootElement`), and a later change listener of the same delivery was still called. The
   * teardown now waits until the handler of the input has returned, and no delivery reaches a
   * listener after `destroy()` or after its unsubscribe.
   */

  let modeler: CollaborativeContextMapsModeler;
  let host: HTMLElement;
  let errors: unknown[] = [];
  const recordError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
  const recordRejection = (event: PromiseRejectionEvent) => errors.push(event.reason);

  beforeEach(async () => {
    errors = [];
    window.addEventListener("error", recordError);
    window.addEventListener("unhandledrejection", recordRejection);
    host = attachedHost();
    modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    await modeler.importText(conferencePlanner);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    window.removeEventListener("unhandledrejection", recordRejection);
    modeler.destroy();
    host.parentElement?.remove();
  });

  /** Every microtask has run by then, the deferred teardown included. */
  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

  /**
   * The handler of the input that started a drag has returned: the release or the key that ends it
   * comes in a handler of its own, as it does for a user.
   */
  const handlerReturned = () => Promise.resolve();

  /**
   * Read before the destroy, since a service read afterwards would build a fresh diagram. Once the
   * input's handler has returned: no error reached the window, the drag and the canvas are gone, a
   * second destroy throws nothing, and the modeler keeps the text of the map it tore down: the one
   * it had at the destroy, or the one drawn by the host's call that reached the listener.
   */
  function destroyedCleanly(): (textKept: string | undefined) => Promise<void> {
    const dragging = CanvasUser.of(modeler).service<Dragging>("dragging");
    const container = CanvasUser.of(modeler).canvasContainer();
    return async (textKept) => {
      await nextTask();
      expect(errors).toEqual([]);
      expect(textKept).toBeDefined();
      expect(dragging.context()).toBeFalsy();
      expect(container.isConnected).toBe(false);
      expect(() => modeler.destroy()).not.toThrow();
      expect(modeler.interaction.active()).toBe(false);
      expect(modeler.exportText()).toBe(textKept);
    };
  }

  function contextCount(text: string): number {
    const parsed = parseDocumentText(text);
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.document.contexts.length;
  }

  /** The kit's kinds: a move, a palette entry dragged onto the canvas, one clicked onto it. */
  const KINDS: { kind: GestureKind; what: string; creates: boolean }[] = [
    { kind: "move", what: "a move", creates: false },
    { kind: "create", what: "a palette create dragged onto the canvas", creates: true },
    { kind: "createOffCanvas", what: "a palette create clicked onto the canvas", creates: true },
  ];

  describe("a destroy from the interaction listener when it hears the gesture end (#380)", () => {
    for (const { kind, what, creates } of KINDS) {
      for (const ending of ["drop", "cancel"] as const) {
        test(`${what}, at its ${ending}: nothing throws and no later listener hears of it`, async () => {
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

          const gesture = CanvasUser.of(modeler).startGesture(kind);
          await handlerReturned();
          gesture[ending]();

          expect(later).toEqual([true]);
          await expectDestroyedCleanly(textAtDestroy);
          expect(later).toEqual([true]);
          expect(changed).toBe(ending === "drop" ? 1 : 0);
          const created = creates && ending === "drop" ? 1 : 0;
          expect(contextCount(modeler.exportText())).toBe(contextCount(before) + created);
        });
      }
    }
  });

  describe("a destroy from the change listener of a context the user made (#380, #373)", () => {
    const changes: { what: string; contexts: number; make: () => Promise<void> }[] = [
      ...KINDS.map(({ kind, what, creates }) => ({
        what: `the drop of ${what}`,
        contexts: creates ? 1 : 0,
        make: async () => {
          const gesture = CanvasUser.of(modeler).startGesture(kind);
          await handlerReturned();
          gesture.drop();
        },
      })),
      {
        what: "Enter or Space on the palette's core context (a click without a pointer)",
        contexts: 1,
        make: async () => {
          CanvasUser.of(modeler)
            .paletteEntry("context.core")
            .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
        },
      },
    ];

    for (const { what, contexts, make } of changes) {
      test(`${what}: nothing throws, and neither a later change listener nor the selection listener hears more`, async () => {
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
        expect(contextCount(textAtDestroy ?? before)).toBe(contextCount(before) + contexts);
      });
    }
  });

  describe("no delivery reaches a listener that an earlier listener of it unsubscribed", () => {
    test("of a change", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.onContentChanged(() => unsubscribeLater());
      let later = 0;
      unsubscribeLater = modeler.onContentChanged(() => (later += 1));

      CanvasUser.of(modeler).startGesture("move").drop();

      expect(later).toBe(0);
      expect(errors).toEqual([]);
    });

    test("of the interaction", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.interaction.onChange(() => unsubscribeLater());
      const later: boolean[] = [];
      unsubscribeLater = modeler.interaction.onChange((active) => later.push(active));

      CanvasUser.of(modeler).startGesture("move").cancel();

      expect(later).toEqual([]);
      expect(errors).toEqual([]);
    });

    test("of the selection", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.elements.onSelection(() => unsubscribeLater());
      const later: string[][] = [];
      unsubscribeLater = modeler.elements.onSelection((ids) => later.push(ids));

      modeler.elements.reveal(MOVED_CONTEXT);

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

      modeler.elements.reveal(MOVED_CONTEXT);

      expect(later).toEqual([]);
    });
  });

  test("no later selection listener hears of a selection whose first listener destroyed the modeler", async () => {
    const [other] = modeler.elements.list().filter((element) => element.id !== MOVED_CONTEXT);
    modeler.elements.reveal(other?.id ?? "");
    const expectDestroyedCleanly = destroyedCleanly();
    const text = modeler.exportText();
    modeler.elements.onSelection(() => modeler.destroy());
    const later: string[][] = [];
    modeler.elements.onSelection((ids) => later.push(ids));

    // diagram-js clears the selection as it activates the move.
    CanvasUser.of(modeler).startGesture("move");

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
        await revealing.importText(conferencePlanner);
        const { x, y, width, height } = CanvasUser.of(revealing)
          .service<Canvas>("canvas")
          .viewbox();
        revealing.setViewState({ x: x + 5000, y: y + 5000, width, height });
        const steps: string[] = [];
        const eventBus = CanvasUser.of(revealing).service<EventBus>("eventBus");
        eventBus.on("canvas.viewbox.changing", () => steps.push("scroll"));
        eventBus.on("diagram.destroy", () => steps.push("teardown"));
        const container = CanvasUser.of(revealing).canvasContainer();
        const text = revealing.exportText();
        revealing.elements.onSelection(() => revealing.destroy());
        const later: unknown[] = [];
        revealing.elements.onSelection((ids) => later.push(ids));
        revealing.interaction.onChange((active) => later.push(active));
        revealing.onContentChanged(() => later.push("change"));

        try {
          expect(revealing.elements.reveal(MOVED_CONTEXT)).toBe(true);
          expect(steps).toEqual(["scroll"]);
          await nextTask();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["scroll", "teardown"]);
          expect(container.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => revealing.destroy()).not.toThrow();
          expect(revealing.exportText()).toBe(text);
        } finally {
          revealHost.parentElement?.remove();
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
        referenceHost.parentElement?.remove();
      }
    }

    /**
     * When the import has drawn and when the teardown runs, in order. The listeners return nothing:
     * diagram-js's event bus stops a delivery at a listener that returns a value.
     */
    function recordImportSteps(diagram: CollaborativeContextMapsModeler): string[] {
      const steps: string[] = [];
      const eventBus = CanvasUser.of(diagram).service<EventBus>("eventBus");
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
        const imported = await exportedAfterImporting(orderFulfilment);
        const importHost = attachedHost();
        const importing = create();
        importing.attachTo(importHost);
        try {
          await importing.importText(conferencePlanner);
          importing.elements.reveal(MOVED_CONTEXT);
          const steps = recordImportSteps(importing);
          const container = CanvasUser.of(importing).canvasContainer();
          const heard: string[][] = [];
          importing.elements.onSelection((ids) => {
            heard.push(ids);
            importing.destroy();
          });
          const later: unknown[] = [];
          importing.elements.onSelection((ids) => later.push(ids));
          importing.interaction.onChange((active) => later.push(active));
          importing.onContentChanged(() => later.push("change"));

          const result = importing.importText(orderFulfilment);

          expect(steps).toEqual(["drawn"]);
          await expect(result).rejects.toThrow("The modeler was destroyed.");
          expect(heard).toEqual([[]]);
          await nextTask();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["drawn", "teardown"]);
          expect(container.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => importing.destroy()).not.toThrow();
          expect(importing.exportText()).toBe(imported);
        } finally {
          importHost.parentElement?.remove();
        }
      },
    );

    test.each(KINDS)(
      "an import that ends $what, heard by the interaction listener: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async ({ kind }) => {
        const imported = await exportedAfterImporting(orderFulfilment);
        const expectDestroyedCleanly = destroyedCleanly();
        CanvasUser.of(modeler).startGesture(kind);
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

        const result = modeler.importText(orderFulfilment);

        expect(steps).toEqual(["drawn"]);
        await expect(result).rejects.toThrow("The modeler was destroyed.");
        expect(heard).toEqual([false]);
        await expectDestroyedCleanly(imported);
        expect(steps).toEqual(["drawn", "teardown"]);
        expect(later).toEqual([]);
      },
    );
  });
});
