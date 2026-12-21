import "../../src/assets/wardley.css";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type { ImportResult } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element as DiagramElement, Shape } from "diagram-js/lib/model/Types";
import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  INTERACTION_CHANGED,
  ROOT_ID,
  type CollaborativeWardleyModeler,
  type InteractionChangedEvent,
  type Modeler,
} from "../../src/index.js";
import type WardleyElementFactory from "../../src/elements/WardleyElementFactory.js";
import type WardleyModeling from "../../src/modeling/WardleyModeling.js";
import type WardleyLabelEditing from "../../src/label-editing/WardleyLabelEditing.js";
import type EvolutionGrid from "../../src/draw/EvolutionGrid.js";
import {
  isWardleyShape,
  type WardleyShape,
  isWardleyConnection,
} from "../../src/model/di-types.js";
import {
  GESTURE_KINDS,
  centreOf,
  clickEntry,
  mouse,
  type GestureKind,
  type Point,
  gesturesOf,
} from "./support/gesture-harness.js";
import teaShop from "./fixtures/tea-shop.wmap?raw";
import platformStrategy from "./fixtures/platform-strategy.wmap?raw";
import type WardleyDrawTool from "../../src/draw-tool/WardleyDrawTool.js";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type WardleyInteraction from "../../src/interaction/WardleyInteraction.js";

describe("interaction", () => {
  // The `interaction` surface of contract 1.5, the RECOMMENDED gesture cancel of L1, the export while
  // a gesture runs, which stays the committed document (#347), and an import from the change listener
  // of a drop, which waits until the drop has ended (#248). The first two describe blocks follow the
  // kit's cases (packages/api/README.md, "Cases for the 1.5 surfaces"), with the harness fields of
  // ./support/gesture-harness.ts.

  const mountedModelers: CollaborativeWardleyModeler[] = [];
  const hostWrappers: HTMLElement[] = [];
  const errors: unknown[] = [];
  const collectError = (event: ErrorEvent) => errors.push(event.error ?? event.message);
  const collectRejection = (event: PromiseRejectionEvent) => errors.push(event.reason);

  beforeEach(() => {
    errors.length = 0;
    window.addEventListener("error", collectError);
    window.addEventListener("unhandledrejection", collectRejection);
  });

  afterEach(() => {
    window.removeEventListener("error", collectError);
    window.removeEventListener("unhandledrejection", collectRejection);
    for (const modeler of mountedModelers.splice(0)) modeler.destroy();
    for (const wrapper of hostWrappers.splice(0)) wrapper.remove();
  });

  function mount(modeler: CollaborativeWardleyModeler): CollaborativeWardleyModeler {
    const host = attachedHost();
    hostWrappers.push(host.parentElement ?? host);
    modeler.attachTo(host);
    mountedModelers.push(modeler);
    return modeler;
  }

  interface Session {
    modeler: CollaborativeWardleyModeler;
    changes: () => number;
    /** Every value `interaction.onChange` delivered. */
    delivered: boolean[];
    /** Deliveries during which `interaction.active()` returned another value than the listener got. */
    mismatches: () => number;
  }

  async function session(text: string = teaShop): Promise<Session> {
    const modeler = mount(createCollaborativeModeler());
    await modeler.importText(text);
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const delivered: boolean[] = [];
    let mismatches = 0;
    modeler.interaction.onChange((active) => {
      delivered.push(active);
      if (modeler.interaction.active() !== active) mismatches += 1;
    });
    return { modeler, changes: () => changes, delivered, mismatches: () => mismatches };
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  let createdComponents = 0;

  /** The harness's `mutate`: adds a component of its own name by its command. */
  function addComponent(modeler: CollaborativeWardleyModeler): void {
    const diagram = gesturesOf(modeler).diagram();
    createdComponents += 1;
    const component = diagram
      .get<WardleyElementFactory>("wardleyElementFactory")
      .createNew("component", `Added Component ${createdComponents}`);
    diagram
      .get<Modeling>("modeling")
      .createShape(
        component as unknown as Shape,
        { x: 400, y: 300 },
        diagram.get<Canvas>("canvas").getRootElement() as Shape,
      );
  }

  function undo(modeler: CollaborativeWardleyModeler): void {
    gesturesOf(modeler).diagram().get<CommandStack>("commandStack").undo();
  }

  function expectNoRemovedElementSelected(modeler: CollaborativeWardleyModeler): void {
    const diagram = gesturesOf(modeler).diagram();
    const registry = diagram.get<ElementRegistry>("elementRegistry");
    for (const selected of diagram.get<Selection>("selection").get() as DiagramElement[]) {
      expect(registry.get(selected.id)).toBe(selected);
    }
  }

  describe("an import during a gesture cancels it (L1, the kit's gesture case)", () => {
    const imports: ReadonlyArray<readonly [string, string]> = [
      ["another document", platformStrategy],
      ["the same document again", teaShop],
    ];
    for (const kind of GESTURE_KINDS) {
      test.each(imports)(`${kind}: importing %s`, async (_, imported) => {
        const current = await session();
        const { modeler } = current;
        const held = await gesturesOf(modeler).startGesture(kind);
        expect(modeler.interaction.active()).toBe(true);
        expect(current.delivered).toEqual([true]);

        let deliveredBeforeResolve: boolean[] = [];
        await modeler.importText(imported).then((result) => {
          deliveredBeforeResolve = [...current.delivered];
          return result;
        });
        expect(deliveredBeforeResolve).toEqual([true, false]);
        expect(modeler.interaction.active()).toBe(false);

        held.drop();
        await settle();
        expect(errors).toEqual([]);
        expect(current.changes()).toBe(0);
        expect(modeler.exportText()).toBe(imported);
        undo(modeler);
        expect(modeler.exportText()).toBe(imported);
        expect(current.changes()).toBe(0);
        addComponent(modeler);
        expect(current.changes()).toBe(1);
        expect(modeler.exportText()).not.toBe(imported);
        expect(current.delivered).toEqual([true, false]);
        expect(current.mismatches()).toBe(0);
      });
    }

    test("a map the canvas cannot hold leaves a running gesture running, and its drop applies", async () => {
      const current = await session();
      const { modeler } = current;
      const diagram = gesturesOf(modeler).diagram();
      const held = await gesturesOf(modeler).startGesture("move");
      const invalid = {
        ...diagram.exportMap(),
        edges: [{ id: "e", edgeType: "dependency", from: "x", to: "y" }],
      };
      await expect(diagram.importMap(invalid as never)).rejects.toThrow();
      expect(modeler.interaction.active()).toBe(true);
      expect(current.delivered).toEqual([true]);

      held.drop();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(modeler.exportText()).not.toContain("component Cup [0.73, 0.78]");
      expect(current.delivered).toEqual([true, false]);
    });
  });

  describe("interaction (the kit's interaction case)", () => {
    test("is false before the first import and at rest", async () => {
      const modeler = mount(createCollaborativeModeler());
      expect(modeler.interaction.active()).toBe(false);
      await modeler.importText(teaShop);
      expect(modeler.interaction.active()).toBe(false);
    });

    const ends: ReadonlyArray<readonly [GestureKind, "drop" | "cancel"]> = GESTURE_KINDS.flatMap(
      (kind) => [[kind, "drop"] as const, [kind, "cancel"] as const],
    );
    test.each(ends)("follows a %s gesture to its %s", async (kind, end) => {
      const current = await session();
      const { modeler } = current;
      const held = await gesturesOf(modeler).startGesture(kind);
      expect(modeler.interaction.active()).toBe(true);
      expect(current.delivered).toEqual([true]);

      held[end]();
      expect(modeler.interaction.active()).toBe(false);
      expect(current.delivered).toEqual([true, false]);
      await settle();
      expect(errors).toEqual([]);
      expect(current.delivered).toEqual([true, false]);
      expect(current.mismatches()).toBe(0);
      expect(current.changes()).toBe(end === "drop" && kind !== "createOffCanvas" ? 1 : 0);
    });

    test("stays false while a tool is only armed, and calls no listener", async () => {
      const current = await session();
      const { modeler } = current;
      gesturesOf(modeler).armTool();
      expect(draggingPrefix(modeler)).toBe("lasso.selection");
      expect(modeler.interaction.active()).toBe(false);
      expect(current.delivered).toEqual([]);
    });

    test("delivers nothing after the unsubscribe", async () => {
      const current = await session();
      const { modeler } = current;
      const delivered: boolean[] = [];
      const unsubscribe = modeler.interaction.onChange((active) => delivered.push(active));
      unsubscribe();
      const held = await gesturesOf(modeler).startGesture("move");
      held.drop();
      expect(delivered).toEqual([]);
      expect(current.delivered).toEqual([true, false]);
    });

    test("calls no listener after destroy()", async () => {
      const current = await session();
      const { modeler } = current;
      await gesturesOf(modeler).startGesture("move");
      modeler.destroy();
      expect(current.delivered).toEqual([true]);
      expect(modeler.interaction.active()).toBe(false);
      expect(() => modeler.interaction.onChange(() => undefined)()).not.toThrow();
    });

    test("is false on the viewer, also while the view is panned", async () => {
      const viewer = mount(createCollaborativeViewer());
      const delivered: boolean[] = [];
      viewer.interaction.onChange((active) => delivered.push(active));
      await viewer.importText(teaShop);
      const from = gesturesOf(viewer).clientAt({ x: 300, y: 200 });
      mouse(gesturesOf(viewer).graphicsOf(ROOT_ID), "mousedown", from);
      mouse(document, "mousemove", { x: from.x + 40, y: from.y + 30 });
      expect(viewer.interaction.active()).toBe(false);
      mouse(document, "mouseup", { x: from.x + 40, y: from.y + 30 });
      expect(delivered).toEqual([]);
      expect(viewer.interaction.active()).toBe(false);
    });
  });

  function draggingPrefix(modeler: CollaborativeWardleyModeler): string | undefined {
    const context = gesturesOf(modeler).diagram().get<Dragging>("dragging").context() as {
      prefix?: string;
    } | null;
    return context?.prefix;
  }

  // A map with every element a Wardley gesture holds: components, an evolve target, a region and a
  // drawing.
  const GESTURE_MAP = `title Gestures
component Kettle [0.5, 0.5]
component Water [0.3, 0.3]
component Cup [0.7, 0.2]
evolve Kettle 0.7
pioneers [0.98, 0.05, 0.75, 0.3]
line [[0.85, 0.15], [0.9, 0.3], [0.8, 0.4]]
Kettle -> Water
`;

  function diagramPoint(
    modeler: CollaborativeWardleyModeler,
    visibility: number,
    evolution: number,
  ) {
    return gesturesOf(modeler).clientAt(
      gesturesOf(modeler)
        .diagram()
        .get<EvolutionGrid>("evolutionGrid")
        .toCanvas({ evolution, visibility }),
    );
  }

  function middleOf(modeler: CollaborativeWardleyModeler, shape: WardleyShape): Point {
    return gesturesOf(modeler).clientAt({
      x: shape.x + shape.width / 2,
      y: shape.y + shape.height / 2,
    });
  }

  function select(modeler: CollaborativeWardleyModeler, element: unknown): void {
    gesturesOf(modeler)
      .diagram()
      .get<Selection>("selection")
      .select(element as DiagramElement);
  }

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  function inCanvas(modeler: CollaborativeWardleyModeler, selector: string): Element {
    const found = gesturesOf(modeler)
      .diagram()
      .get<Canvas>("canvas")
      .getContainer()
      .querySelector(selector);
    if (!found) throw new Error(`the canvas has no ${selector}`);
    return found;
  }

  /** Presses `target` at `from`, then moves the pointer 40 px right and 20 px down in two steps. */
  function pressAndDrag(target: EventTarget, from: Point, init: MouseEventInit = {}): Point {
    mouse(target, "mousedown", from, init);
    mouse(document, "mousemove", { x: from.x + 20, y: from.y + 10 }, init);
    const to = { x: from.x + 40, y: from.y + 20 };
    mouse(document, "mousemove", to, init);
    return to;
  }

  /** A Wardley gesture beyond the kit's kinds: starts it and returns its release. */
  type WardleyGesture = (modeler: CollaborativeWardleyModeler) => Promise<() => void>;

  const releaseAt = (modeler: CollaborativeWardleyModeler, at: Point) => () =>
    mouse(gesturesOf(modeler).canvasSvg(), "mouseup", at);

  const WARDLEY_GESTURES: ReadonlyArray<readonly [string, WardleyGesture]> = [
    [
      "a resize of a region",
      async (modeler) => {
        const region = gesturesOf(modeler)
          .diagram()
          .get<ElementRegistry>("elementRegistry")
          .find((element) => isWardleyShape(element) && element.wardleyType === "attitude");
        select(modeler, region);
        const handle = inCanvas(modeler, ".djs-resizer-se .djs-resizer-hit");
        return releaseAt(modeler, pressAndDrag(handle, centreOf(handle)));
      },
    ],
    [
      "a connect from the context pad",
      async (modeler) => {
        select(modeler, gesturesOf(modeler).shapeNamed("Cup"));
        await nextFrame();
        const entry = inCanvas(modeler, '.djs-context-pad.open .entry[data-action="connect"]');
        const from = centreOf(entry);
        mouse(entry, "click", from, { detail: 1 });
        gesturesOf(modeler).enterCanvas();
        mouse(document, "mousemove", { x: from.x + 30, y: from.y + 30 });
        return releaseAt(modeler, { x: from.x + 30, y: from.y + 30 });
      },
    ],
    [
      "a lasso drag with Shift",
      async (modeler) => {
        const from = diagramPoint(modeler, 0.95, 0.4);
        return releaseAt(
          modeler,
          pressAndDrag(gesturesOf(modeler).graphicsOf(ROOT_ID), from, { shiftKey: true }),
        );
      },
    ],
    [
      "the drag of an armed lasso",
      async (modeler) => {
        gesturesOf(modeler).armTool();
        const from = diagramPoint(modeler, 0.95, 0.4);
        return releaseAt(modeler, pressAndDrag(gesturesOf(modeler).graphicsOf(ROOT_ID), from));
      },
    ],
    [
      "a label drag",
      async (modeler) => {
        const label = gesturesOf(modeler)
          .graphicsOf(gesturesOf(modeler).shapeNamed("Water").id)
          .querySelector(".wardley-label-handle");
        if (!label) throw new Error("Water has no label handle");
        const rect = label.getBoundingClientRect();
        const to = pressAndDrag(label, { x: rect.left + 4, y: rect.top + rect.height / 2 });
        return () => mouse(document, "mouseup", to);
      },
    ],
    [
      "a point drag of a drawing",
      async (modeler) => {
        const drawing = gesturesOf(modeler)
          .diagram()
          .get<ElementRegistry>("elementRegistry")
          .find((element) => isWardleyShape(element) && element.wardleyType === "drawing");
        select(modeler, drawing);
        const handle = inCanvas(modeler, ".wardley-drawing-handle");
        const to = pressAndDrag(handle, diagramPoint(modeler, 0.85, 0.15));
        return () => mouse(document, "mouseup", to);
      },
    ],
    [
      "a drag of the evolve target",
      async (modeler) => {
        const handle = gesturesOf(modeler)
          .graphicsOf(gesturesOf(modeler).shapeNamed("Kettle").id)
          .querySelector(".wardley-evolve-handle");
        if (!handle) throw new Error("Kettle has no evolve handle");
        const to = pressAndDrag(handle, diagramPoint(modeler, 0.5, 0.7));
        return () => mouse(document, "mouseup", to);
      },
    ],
    [
      "an evolve placement from the context pad",
      async (modeler) => {
        select(modeler, gesturesOf(modeler).shapeNamed("Water"));
        await nextFrame();
        const entry = inCanvas(modeler, '.djs-context-pad.open .entry[data-action="evolve"]');
        const from = centreOf(entry);
        mouse(entry, "click", from, { detail: 1 });
        gesturesOf(modeler).enterCanvas();
        const to = diagramPoint(modeler, 0.3, 0.6);
        mouse(document, "mousemove", { x: to.x - 20, y: to.y });
        mouse(document, "mousemove", to);
        return releaseAt(modeler, to);
      },
    ],
    [
      "a drag of the plot corner",
      async (modeler) => {
        const handle = inCanvas(modeler, ".wardley-map-resize-xy");
        return releaseAt(modeler, pressAndDrag(handle, centreOf(handle)));
      },
    ],
    [
      "a create the quick-create key C starts with the pointer over the canvas",
      async (modeler) => {
        const to = diagramPoint(modeler, 0.6, 0.85);
        mouse(gesturesOf(modeler).canvasSvg(), "mousemove", to);
        pressCanvasKey(modeler, "c");
        return releaseAt(modeler, to);
      },
    ],
    [
      "a connect the key A starts from the selected component",
      async (modeler) => {
        select(modeler, gesturesOf(modeler).shapeNamed("Cup"));
        const to = diagramPoint(modeler, 0.6, 0.85);
        mouse(gesturesOf(modeler).canvasSvg(), "mousemove", to);
        pressCanvasKey(modeler, "a");
        return releaseAt(modeler, to);
      },
    ],
  ];

  function pressCanvasKey(
    modeler: CollaborativeWardleyModeler,
    key: string | KeyboardEventInit,
  ): KeyboardEvent {
    const svg = gesturesOf(modeler).canvasSvg();
    svg.focus();
    const init = typeof key === "string" ? { key } : key;
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    svg.dispatchEvent(event);
    return event;
  }

  describe("interaction follows every Wardley gesture", () => {
    test.each(WARDLEY_GESTURES)("%s, from its start to its release", async (_, start) => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const release = await start(modeler);
      expect(modeler.interaction.active()).toBe(true);
      expect(current.delivered).toEqual([true]);

      release();
      expect(modeler.interaction.active()).toBe(false);
      expect(current.delivered).toEqual([true, false]);
      await settle();
      expect(errors).toEqual([]);
      expect(current.delivered).toEqual([true, false]);
      expect(current.mismatches()).toBe(0);
    });

    test.each(WARDLEY_GESTURES)("%s, ended by an import before it resolves", async (_, start) => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const release = await start(modeler);
      expect(current.delivered).toEqual([true]);

      const imported = GESTURE_MAP.replace(
        "component Cup [0.7, 0.2]",
        "component Cup [0.65, 0.25]",
      );
      let deliveredBeforeResolve: boolean[] = [];
      await modeler.importText(imported).then(() => {
        deliveredBeforeResolve = [...current.delivered];
      });
      expect(deliveredBeforeResolve).toEqual([true, false]);
      expect(modeler.interaction.active()).toBe(false);
      const afterImport = modeler.exportText();
      expect(afterImport).toContain("component Cup [0.65, 0.25]");

      release();
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(afterImport);
      expect(current.delivered).toEqual([true, false]);
    });

    test.each(WARDLEY_GESTURES)("%s, ended by Escape on the canvas", async (_, start) => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const before = modeler.exportText();
      const release = await start(modeler);
      expect(current.delivered).toEqual([true]);

      gesturesOf(modeler).pressEscape();
      expect(modeler.interaction.active()).toBe(false);
      expect(current.delivered).toEqual([true, false]);
      expect(modeler.exportText()).toBe(before);
      // exportText() holds a running preview back (#347), so only the canvas shows that Escape
      // put the evolve target or label back.
      expect(gesturesOf(modeler).diagram().exportDSL()).toBe(before);

      release();
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(before);
      expect(gesturesOf(modeler).diagram().exportDSL()).toBe(before);
      expect(gesturesOf(modeler).diagram().get<CommandStack>("commandStack").canUndo()).toBe(false);
      expect(current.delivered).toEqual([true, false]);
    });

    // The renderer's own drags (a label, a point of a drawing, the evolve target) read the canvas
    // right after they report their start, as diagram-js's drags do (#346).
    test.each(WARDLEY_GESTURES.filter(([name]) => name !== "the drag of an armed lasso"))(
      "%s, whose start a listener destroys the modeler at: nothing throws, and no later listener hears of it",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const svg = gesturesOf(modeler).canvasSvg();
        const box = svg.getBoundingClientRect();
        const free = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        let commands = 0;
        gesturesOf(modeler)
          .diagram()
          .get<EventBus>("eventBus")
          .on("commandStack.changed", () => (commands += 1));
        const later: boolean[] = [];
        modeler.interaction.onChange(() => modeler.destroy());
        modeler.interaction.onChange((active) => later.push(active));

        await start(modeler);
        await settle();
        expect(errors).toEqual([]);
        expect(svg.isConnected).toBe(false);
        mouse(document, "mousemove", free);
        mouse(document, "mouseup", free);
        await settle();
        expect(errors).toEqual([]);
        expect(commands).toBe(0);
        expect(current.delivered).toEqual([true]);
        expect(later).toEqual([]);
      },
    );

    // The renderer's own drags take Escape in their own key listener, which goes on after it
    // reported the end (#346).
    test.each(WARDLEY_GESTURES)(
      "%s, ended by Escape on the canvas whose end a listener destroys the modeler at: nothing throws",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const svg = gesturesOf(modeler).canvasSvg();
        const box = svg.getBoundingClientRect();
        const free = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        await start(modeler);
        await settle();
        expect(current.delivered).toEqual([true]);
        modeler.interaction.onChange((active) => {
          if (!active) modeler.destroy();
        });

        gesturesOf(modeler).pressEscape();
        // The teardown waits until the key's handler has returned (#380).
        expect(svg.isConnected).toBe(true);
        await Promise.resolve();
        expect(svg.isConnected).toBe(false);
        mouse(document, "mouseup", free);
        mouse(document, "click", free);
        await settle();
        expect(errors).toEqual([]);
        expect(current.delivered).toEqual([true, false]);
      },
    );

    // A drop runs inside the release's handler, which diagram-js and the renderer's own drags go on
    // with after the drop's command and after they reported the end (#380).
    test.each(WARDLEY_GESTURES)(
      "%s, whose release a listener destroys the modeler at: nothing throws, and no later listener hears of it",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const svg = gesturesOf(modeler).canvasSvg();
        const release = await start(modeler);
        await settle();
        const dragging = gesturesOf(modeler).diagram().get<Dragging>("dragging");
        let textAtDestroy: string | undefined;
        modeler.interaction.onChange((active) => {
          if (active) return;
          textAtDestroy = modeler.exportText();
          modeler.destroy();
        });
        const later: boolean[] = [];
        modeler.interaction.onChange((active) => later.push(active));

        release();
        expect(svg.isConnected).toBe(true);
        await settle();
        expect(errors).toEqual([]);
        expect(svg.isConnected).toBe(false);
        expect(dragging.context()).toBeFalsy();
        expect(() => modeler.destroy()).not.toThrow();
        expect(current.delivered).toEqual([true, false]);
        expect(later).toEqual([]);
        expect(textAtDestroy).toBeDefined();
        expect(modeler.exportText()).toBe(textAtDestroy);
      },
    );

    // The table's lassos select, and its connects and quick create release over no target.
    test.each(WARDLEY_GESTURES.filter(([name]) => !/lasso|connect|quick-create/.test(name)))(
      "%s, whose change at its release a listener destroys the modeler at: nothing throws, and no later listener hears of it",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const svg = gesturesOf(modeler).canvasSvg();
        const before = modeler.exportText();
        const release = await start(modeler);
        await settle();
        const dragging = gesturesOf(modeler).diagram().get<Dragging>("dragging");
        let textAtDestroy: string | undefined;
        modeler.onContentChanged(() => {
          textAtDestroy = modeler.exportText();
          modeler.destroy();
        });
        let later = 0;
        modeler.onContentChanged(() => (later += 1));

        release();
        expect(svg.isConnected).toBe(true);
        await settle();
        expect(errors).toEqual([]);
        expect(svg.isConnected).toBe(false);
        expect(dragging.context()).toBeFalsy();
        expect(() => modeler.destroy()).not.toThrow();
        expect(current.changes()).toBe(1);
        expect(later).toBe(0);
        expect(current.delivered).toEqual([true]);
        expect(textAtDestroy).toBeDefined();
        expect(textAtDestroy).not.toBe(before);
        expect(modeler.exportText()).toBe(textAtDestroy);
      },
    );
  });

  function theDrawing(modeler: CollaborativeWardleyModeler): WardleyShape {
    const drawing = gesturesOf(modeler)
      .diagram()
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isWardleyShape(element) && element.wardleyType === "drawing");
    if (!drawing) throw new Error("the map has no drawing");
    return drawing as WardleyShape;
  }

  /**
   * A release as the browser sends it: the mouseup on the element under the pointer, then the click
   * on the innermost element that holds both that one and the pressed one.
   */
  function releaseWithClick(pressed: Element, at: Point): void {
    const released = document.elementFromPoint(at.x, at.y) ?? document.body;
    mouse(released, "mouseup", at);
    let clicked: Element | null = pressed;
    while (clicked && !clicked.contains(released)) clicked = clicked.parentElement;
    mouse(clicked ?? document.documentElement, "click", at);
  }

  /** The renderer's own drags, outside diagram-js dragging: each binds its own Escape. */
  const OWN_DRAGS = WARDLEY_GESTURES.filter(([name]) =>
    ["a label drag", "a point drag of a drawing", "a drag of the evolve target"].includes(name),
  );

  describe("Escape during the renderer's own drags", () => {
    test("ends a drawing's point drag without a commit, and the drawing stays selected", async () => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const drawing = theDrawing(modeler);
      select(modeler, drawing);
      const container = gesturesOf(modeler).diagram().get<Canvas>("canvas").getContainer();
      const handleCount = container.querySelectorAll(".wardley-drawing-handle").length;
      expect(handleCount).toBeGreaterThan(0);
      const handle = inCanvas(modeler, ".wardley-drawing-handle");
      const to = pressAndDrag(handle, diagramPoint(modeler, 0.85, 0.15));
      const preview = ".layer-wardley-drawing-handles :is(polyline, polygon)";
      expect(container.querySelector(preview)).not.toBeNull();

      gesturesOf(modeler).pressEscape();
      expect(container.querySelector(preview)).toBeNull();
      expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([drawing]);
      expect(container.querySelectorAll(".wardley-drawing-handle")).toHaveLength(handleCount);

      releaseWithClick(handle, to);
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([drawing]);
      expect(container.querySelectorAll(".wardley-drawing-handle")).toHaveLength(handleCount);

      await settle();
      mouse(gesturesOf(modeler).canvasSvg(), "click", to);
      expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([]);
    });

    test.each(OWN_DRAGS)(
      "%s runs on through an Escape in a host field, which reaches the host",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const release = await start(modeler);
        const field = document.createElement("input");
        document.body.append(field);
        hostWrappers.push(field);
        const seenByHost: string[] = [];
        field.addEventListener("keydown", (event) => seenByHost.push(event.key));
        field.focus();

        const escape = new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        });
        field.dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(false);
        expect(seenByHost).toEqual(["Escape"]);
        expect(modeler.interaction.active()).toBe(true);

        release();
        await settle();
        expect(errors).toEqual([]);
        expect(current.changes()).toBe(1);
        expect(current.delivered).toEqual([true, false]);
      },
    );
  });

  /** A change to Kettle, which leaves the drawing and its handles as they are. */
  function moveKettle(modeler: CollaborativeWardleyModeler): void {
    gesturesOf(modeler)
      .diagram()
      .get<Modeling>("modeling")
      .moveElements([gesturesOf(modeler).shapeNamed("Kettle") as unknown as Shape], {
        x: 12,
        y: 0,
      });
  }

  /** A command that runs before the release of a point drag: what comes before the drag, and it. */
  const COMMANDS_BEFORE_THE_RELEASE: ReadonlyArray<
    readonly [
      string,
      (modeler: CollaborativeWardleyModeler) => void,
      (modeler: CollaborativeWardleyModeler) => void,
    ]
  > = [
    [
      "an undo of a change elsewhere",
      moveKettle,
      (modeler) => pressCanvasKey(modeler, { key: "z", ctrlKey: true }),
    ],
    [
      "a redo of a change elsewhere",
      (modeler) => {
        moveKettle(modeler);
        undo(modeler);
      },
      (modeler) => pressCanvasKey(modeler, { key: "z", ctrlKey: true, shiftKey: true }),
    ],
    ["a command from elsewhere", () => undefined, moveKettle],
  ];

  describe("a command before the release of a drawing's point drag (#410)", () => {
    test.each(COMMANDS_BEFORE_THE_RELEASE)(
      "%s ends the drag without a commit, and the drawing stays selected through the release's click",
      async (_, before, command) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        before(modeler);
        const changesBefore = current.changes();
        const drawing = theDrawing(modeler);
        select(modeler, drawing);
        const handlesBefore = handlePositionsOf(modeler);
        const handle = inCanvas(modeler, ".wardley-drawing-handle");
        const to = pressAndDrag(handle, centreOf(handle));
        expect(modeler.interaction.active()).toBe(true);

        command(modeler);
        expect(current.changes()).toBe(changesBefore + 1);
        expect(modeler.interaction.active()).toBe(false);
        // The command left the drawing as it was, so the pressed handle is still there to click.
        expect(handle.isConnected).toBe(true);
        const committed = modeler.exportText();

        releaseWithClick(handle, to);
        expect(errors).toEqual([]);
        expect(current.changes()).toBe(changesBefore + 1);
        expect(modeler.exportText()).toBe(committed);
        expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([drawing]);
        expect(handlePositionsOf(modeler)).toEqual(handlesBefore);
        expect(current.delivered).toEqual([true, false]);

        await settle();
        mouse(gesturesOf(modeler).canvasSvg(), "click", to);
        expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([]);
      },
    );
  });

  function handlePositionsOf(modeler: CollaborativeWardleyModeler): number[][] {
    const container = gesturesOf(modeler).diagram().get<Canvas>("canvas").getContainer();
    return [...container.querySelectorAll(".wardley-drawing-handle")].map((handle) => [
      Number(handle.getAttribute("cx")),
      Number(handle.getAttribute("cy")),
    ]);
  }

  function shapeCount(modeler: CollaborativeWardleyModeler): number {
    return gesturesOf(modeler)
      .diagram()
      .get<ElementRegistry>("elementRegistry")
      .filter(isWardleyShape).length;
  }

  const POINT_DRAG_PREVIEW = ".layer-wardley-drawing-handles :is(polyline, polygon)";

  /**
   * The canvas keys that would change the drawing under a point drag or start a second gesture next
   * to it, with whether the canvas takes them (`preventDefault`): a nudge or a duplicate is a command,
   * which ends the point drag, and a create, a connection, the lasso or a paste would end with the
   * drag's release. The canvas has the focus, so it takes the single-key tools too (#404).
   */
  const KEYS_A_POINT_DRAG_TAKES: ReadonlyArray<readonly [string, KeyboardEventInit, boolean]> = [
    ["ArrowRight, a nudge of the drawing", { key: "ArrowRight" }, true],
    ["Shift+ArrowRight, a coarse nudge", { key: "ArrowRight", shiftKey: true }, true],
    ["ArrowLeft", { key: "ArrowLeft" }, true],
    ["ArrowUp", { key: "ArrowUp" }, true],
    ["Shift+ArrowDown", { key: "ArrowDown", shiftKey: true }, true],
    ["C, a component at the pointer", { key: "c" }, true],
    ["U, a user at the pointer", { key: "u" }, true],
    ["N, a note at the pointer", { key: "n" }, true],
    ["P, a pipeline at the pointer", { key: "p" }, true],
    ["L, the lasso", { key: "l" }, true],
    ["Shift+C, a component as well", { key: "C", shiftKey: true }, true],
    ["paste, which attaches to the pointer", { key: "v", ctrlKey: true }, true],
    ["duplicate", { key: "d", ctrlKey: true }, true],
  ];

  describe("the canvas keys during a drawing's point drag (#375)", () => {
    /**
     * Kettle copied from the keyboard, so that a paste has something to attach to the pointer, then
     * the first point of the drawing pressed and dragged over the canvas, where a create attaches.
     */
    async function draggingAPoint(): Promise<{
      current: Session;
      drawing: WardleyShape;
      handle: Element;
      committed: string;
      handlesBefore: number[][];
      to: Point;
    }> {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      select(modeler, gesturesOf(modeler).shapeNamed("Kettle"));
      expect(pressCanvasKey(modeler, { key: "c", ctrlKey: true }).defaultPrevented).toBe(true);
      const committed = modeler.exportText();
      const drawing = theDrawing(modeler);
      select(modeler, drawing);
      const handlesBefore = handlePositionsOf(modeler);
      const handle = inCanvas(modeler, ".wardley-drawing-handle");
      const from = centreOf(handle);
      mouse(handle, "mousedown", from);
      const svg = gesturesOf(modeler).canvasSvg();
      mouse(svg, "mousemove", { x: from.x + 20, y: from.y + 10 });
      const to = { x: from.x + 40, y: from.y + 20 };
      mouse(svg, "mousemove", to);
      expect(modeler.interaction.active()).toBe(true);
      expect(inCanvas(modeler, POINT_DRAG_PREVIEW)).toBeTruthy();
      return { current, drawing, handle, committed, handlesBefore, to };
    }

    function expectTheDragRunningOn(current: Session, drawing: WardleyShape, committed: string) {
      const { modeler } = current;
      expect(errors).toEqual([]);
      expect(draggingPrefix(modeler)).toBeUndefined();
      expect(document.querySelector(".wardley-label-input")).toBeNull();
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(committed);
      expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([drawing]);
      expect(modeler.interaction.active()).toBe(true);
      expect(inCanvas(modeler, POINT_DRAG_PREVIEW)).toBeTruthy();
    }

    test.each(KEYS_A_POINT_DRAG_TAKES)(
      "%s does nothing, and the release moves the dragged point alone",
      async (_, init, taken) => {
        const { current, drawing, committed, handlesBefore, to } = await draggingAPoint();
        const { modeler } = current;
        const shapes = shapeCount(modeler);

        expect(pressCanvasKey(modeler, init).defaultPrevented).toBe(taken);
        await settle();
        expectTheDragRunningOn(current, drawing, committed);

        mouse(document, "mouseup", to);
        await settle();
        expect(errors).toEqual([]);
        expect(current.changes()).toBe(1);
        expect(current.delivered).toEqual([true, false]);
        const handlesAfter = handlePositionsOf(modeler);
        expect(handlesAfter[0]).not.toEqual(handlesBefore[0]);
        expect(handlesAfter.slice(1)).toEqual(handlesBefore.slice(1));
        expect(shapeCount(modeler)).toBe(shapes);
        undo(modeler);
        expect(modeler.exportText()).toBe(committed);
      },
    );

    /**
     * The drawing is no node a connection starts from, but a host may select one while the drag runs:
     * the selection takes the handles off the drawing, and the drag goes on to its release.
     */
    test("A starts no connection from a node a host selects during the drag", async () => {
      const { current, to } = await draggingAPoint();
      const { modeler } = current;
      select(modeler, gesturesOf(modeler).shapeNamed("Kettle"));

      expect(pressCanvasKey(modeler, { key: "a" }).defaultPrevented).toBe(true);
      await settle();
      expect(errors).toEqual([]);
      expect(draggingPrefix(modeler)).toBeUndefined();
      expect(current.changes()).toBe(0);
      expect(modeler.interaction.active()).toBe(true);

      mouse(document, "mouseup", to);
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([true, false]);
      expect(draggingPrefix(modeler)).toBeUndefined();
    });

    test("paste does nothing either when the board would wait for the host's paste event", async () => {
      const { current, drawing, committed, to } = await draggingAPoint();
      const { modeler } = current;
      document.dispatchEvent(new Event("copy"));

      expect(pressCanvasKey(modeler, { key: "v", ctrlKey: true }).defaultPrevented).toBe(true);
      await settle();
      expectTheDragRunningOn(current, drawing, committed);

      mouse(document, "mouseup", to);
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(draggingPrefix(modeler)).toBeUndefined();
    });

    test("Escape still ends the drag without a commit after the keys it took", async () => {
      const { current, drawing, handle, committed, handlesBefore, to } = await draggingAPoint();
      const { modeler } = current;
      pressCanvasKey(modeler, { key: "ArrowRight" });
      pressCanvasKey(modeler, { key: "c" });

      gesturesOf(modeler).pressEscape();
      expect(modeler.interaction.active()).toBe(false);
      expect(
        gesturesOf(modeler)
          .diagram()
          .get<Canvas>("canvas")
          .getContainer()
          .querySelector(POINT_DRAG_PREVIEW),
      ).toBeNull();

      releaseWithClick(handle, to);
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(committed);
      expect(gesturesOf(modeler).diagram().get<Selection>("selection").get()).toEqual([drawing]);
      expect(handlePositionsOf(modeler)).toEqual(handlesBefore);
    });

    test("Delete still removes the drawing, which ends the drag without a commit", async () => {
      const { current, drawing, to } = await draggingAPoint();
      const { modeler } = current;

      expect(pressCanvasKey(modeler, { key: "Delete" }).defaultPrevented).toBe(true);
      expect(current.changes()).toBe(1);
      expect(
        gesturesOf(modeler).diagram().get<ElementRegistry>("elementRegistry").get(drawing.id),
      ).toBeUndefined();
      expect(modeler.interaction.active()).toBe(false);

      mouse(document, "mouseup", to);
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([true, false]);
    });

    test("the keys act again once the release has ended the drag", async () => {
      const { current, handlesBefore, to } = await draggingAPoint();
      const { modeler } = current;
      pressCanvasKey(modeler, { key: "ArrowRight" });
      mouse(document, "mouseup", to);
      await settle();
      expect(current.changes()).toBe(1);
      const released = handlePositionsOf(modeler);
      expect(released[0]).not.toEqual(handlesBefore[0]);
      expect(released.slice(1)).toEqual(handlesBefore.slice(1));

      expect(pressCanvasKey(modeler, { key: "ArrowDown", shiftKey: true }).defaultPrevented).toBe(
        true,
      );
      expect(current.changes()).toBe(2);
      handlePositionsOf(modeler).forEach(([x, y], index) => {
        expect(x).toBeCloseTo(released[index]![0]!, 5);
        expect(y).toBeCloseTo(released[index]![1]! + 10, 5);
      });

      expect(pressCanvasKey(modeler, { key: "l" }).defaultPrevented).toBe(true);
      expect(draggingPrefix(modeler)).toBe("lasso.selection");
    });
  });

  function gestureNamed(name: string): WardleyGesture {
    const gesture = WARDLEY_GESTURES.find(([listed]) => listed === name);
    if (!gesture) throw new Error(`no Wardley gesture "${name}"`);
    return gesture[1];
  }

  /** An import whose render throws half-way, after the canvas has been cleared. */
  async function importFailingHalfWay(modeler: CollaborativeWardleyModeler): Promise<void> {
    const factory = gesturesOf(modeler)
      .diagram()
      .get<WardleyElementFactory>("wardleyElementFactory");
    const createFromModel = factory.createFromModel.bind(factory);
    factory.createFromModel = (element) => {
      if (element.label === "Broken") throw new Error("render failed");
      return createFromModel(element);
    };
    try {
      await expect(modeler.importText("title Next\ncomponent Broken [0.5, 0.5]")).rejects.toThrow(
        "render failed",
      );
    } finally {
      factory.createFromModel = createFromModel;
    }
  }

  /** Presses the name label of the component `name` and drags it, without a release. */
  function dragNameOf(modeler: CollaborativeWardleyModeler, name: string): Point {
    const label = gesturesOf(modeler)
      .graphicsOf(gesturesOf(modeler).shapeNamed(name).id)
      .querySelector('.wardley-label-handle[data-label-role="name"]');
    if (!label) throw new Error(`${name} has no name label handle`);
    const rect = label.getBoundingClientRect();
    return pressAndDrag(label, { x: rect.left + 4, y: rect.top + rect.height / 2 });
  }

  /** The lines of `text` that `committed` does not have. */
  function linesAdded(committed: string, text: string): string[] {
    const before = new Set(committed.split("\n"));
    return text.split("\n").filter((line) => !before.has(line));
  }

  // The drags that preview on the shapes themselves, and the line their release commits.
  const SHAPE_PREVIEWS: ReadonlyArray<readonly [string, WardleyGesture, RegExp]> = [
    [
      "a drag of the evolve target",
      gestureNamed("a drag of the evolve target"),
      /^evolve Kettle 0\.\d+$/,
    ],
    [
      "an evolve placement from the context pad",
      gestureNamed("an evolve placement from the context pad"),
      /^evolve Water 0\.\d+$/,
    ],
    [
      "a drag of a component's name",
      gestureNamed("a label drag"),
      /^component Water \[0\.3, 0\.3\] label \[-?\d+, -?\d+\]$/,
    ],
    [
      "a drag of an evolve target's name",
      async (modeler) => {
        const label = gesturesOf(modeler)
          .graphicsOf(gesturesOf(modeler).shapeNamed("Kettle").id)
          .querySelector('.wardley-label-handle[data-label-role="movement"]');
        if (!label) throw new Error("Kettle's evolve target has no label handle");
        const rect = label.getBoundingClientRect();
        const to = pressAndDrag(label, { x: rect.left + 4, y: rect.top + rect.height / 2 });
        return () => mouse(document, "mouseup", to);
      },
      /^evolve Kettle 0\.7 label \[-?\d+, -?\d+\]$/,
    ],
  ];

  // A host saves the export at any moment, also while the user drags (#347).
  describe("the export is the committed document while a gesture runs", () => {
    test.each(WARDLEY_GESTURES)("%s, until its release", async (_, start) => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const committed = modeler.exportText();
      const release = await start(modeler);
      expect(modeler.exportText()).toBe(committed);

      release();
      await settle();
      expect(errors).toEqual([]);
      expect(modeler.exportText()).toBe(gesturesOf(modeler).diagram().exportDSL());
      expect(current.changes()).toBe(modeler.exportText() === committed ? 0 : 1);
    });

    test.each(SHAPE_PREVIEWS)(
      "%s: without the preview the canvas shows, then with the commit of the release",
      async (_, start, committedLine) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        const release = await start(modeler);
        expect(gesturesOf(modeler).diagram().exportDSL()).not.toBe(committed);
        expect(modeler.exportText()).toBe(committed);
        expect(current.changes()).toBe(0);

        let exportedOnChange: string | undefined;
        modeler.onContentChanged(() => (exportedOnChange ??= modeler.exportText()));
        release();
        expect(current.changes()).toBe(1);
        const dropped = modeler.exportText();
        expect(exportedOnChange).toBe(dropped);
        expect(dropped).toBe(gesturesOf(modeler).diagram().exportDSL());
        const added = linesAdded(committed, dropped);
        expect(added).toHaveLength(1);
        expect(added[0]).toMatch(committedLine);
      },
    );

    test.each(SHAPE_PREVIEWS)(
      "%s: a command before the release ends it without a commit and keeps the command",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        const release = await start(modeler);
        gesturesOf(modeler).diagram().setTitle("Renamed mid-drag");
        const renamed = committed.replace("title Gestures", "title Renamed mid-drag");
        expect(modeler.exportText()).toBe(renamed);
        expect(gesturesOf(modeler).diagram().exportDSL()).toBe(renamed);
        expect(modeler.interaction.active()).toBe(false);

        release();
        await settle();
        expect(errors).toEqual([]);
        expect(modeler.exportText()).toBe(renamed);
        expect(current.changes()).toBe(1);
        expect(current.delivered).toEqual([true, false]);
        undo(modeler);
        expect(modeler.exportText()).toBe(committed);
      },
    );

    test.each(SHAPE_PREVIEWS)(
      "%s: Escape before the release ends it without a commit and puts the canvas back",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        const release = await start(modeler);
        expect(gesturesOf(modeler).diagram().exportDSL()).not.toBe(committed);

        gesturesOf(modeler).pressEscape();
        expect(modeler.interaction.active()).toBe(false);
        expect(gesturesOf(modeler).diagram().exportDSL()).toBe(committed);
        expect(modeler.exportText()).toBe(committed);

        release();
        await settle();
        expect(errors).toEqual([]);
        expect(current.changes()).toBe(0);
        expect(gesturesOf(modeler).diagram().exportDSL()).toBe(committed);
        expect(modeler.exportText()).toBe(committed);
        expect(current.delivered).toEqual([true, false]);
      },
    );

    test.each(SHAPE_PREVIEWS)(
      "%s: an undo before the release keeps its redo step",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        gesturesOf(modeler).diagram().setTitle("Edited title");
        const release = await start(modeler);
        undo(modeler);
        expect(modeler.exportText()).toBe(committed);
        expect(gesturesOf(modeler).diagram().exportDSL()).toBe(committed);

        release();
        await settle();
        expect(modeler.exportText()).toBe(committed);
        const commandStack = gesturesOf(modeler).diagram().get<CommandStack>("commandStack");
        expect(commandStack.canRedo()).toBe(true);
        commandStack.redo();
        expect(modeler.exportText()).toBe(
          committed.replace("title Gestures", "title Edited title"),
        );
      },
    );

    test.each(SHAPE_PREVIEWS)(
      "%s: the last export of a modeler destroyed mid-drag",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        await start(modeler);
        modeler.destroy();
        expect(modeler.exportText()).toBe(committed);
      },
    );

    test.each(WARDLEY_GESTURES)(
      "%s: an import that fails half-way puts the committed document back",
      async (_, start) => {
        const current = await session(GESTURE_MAP);
        const { modeler } = current;
        const committed = modeler.exportText();
        const release = await start(modeler);
        await importFailingHalfWay(modeler);
        expect(modeler.exportText()).toBe(committed);
        expect(gesturesOf(modeler).diagram().exportDSL()).toBe(committed);

        release();
        await settle();
        expect(errors).toEqual([]);
        expect(modeler.exportText()).toBe(committed);
        expect(modeler.interaction.active()).toBe(false);
      },
    );

    test("a label press while a label drag still runs ends that drag without a commit", async () => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const committed = modeler.exportText();
      // The release of the first drag never reaches the document (the window lost focus mid-drag).
      dragNameOf(modeler, "Water");
      const to = dragNameOf(modeler, "Cup");
      mouse(document, "mouseup", to);
      await settle();
      expect(errors).toEqual([]);
      expect(modeler.interaction.active()).toBe(false);
      const dropped = modeler.exportText();
      expect(dropped).toBe(gesturesOf(modeler).diagram().exportDSL());
      expect(linesAdded(committed, dropped)).toEqual([
        expect.stringMatching(/^component Cup \[0\.7, 0\.2\] label \[-?\d+, -?\d+\]$/),
      ]);
      expect(current.changes()).toBe(1);

      gesturesOf(modeler)
        .diagram()
        .get<WardleyModeling>("wardleyModeling")
        .evolveComponent(gesturesOf(modeler).shapeNamed("Water"), 0.6);
      expect(modeler.exportText()).toContain("evolve Water 0.6");
      expect(modeler.exportText()).toBe(gesturesOf(modeler).diagram().exportDSL());

      const release = dragNameOf(modeler, "Water");
      mouse(document, "mouseup", release);
      expect(modeler.exportText()).toContain("evolve Water 0.6");
      expect(modeler.exportText()).toBe(gesturesOf(modeler).diagram().exportDSL());
    });
  });

  describe("interaction reports no gesture", () => {
    test("for a press that never passes the drag threshold", async () => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const at = middleOf(modeler, gesturesOf(modeler).shapeNamed("Cup"));
      mouse(
        gesturesOf(modeler).graphicsOf(gesturesOf(modeler).shapeNamed("Cup").id),
        "mousedown",
        at,
      );
      mouse(document, "mousemove", { x: at.x + 2, y: at.y + 1 });
      expect(modeler.interaction.active()).toBe(false);
      mouse(gesturesOf(modeler).canvasSvg(), "mouseup", { x: at.x + 2, y: at.y + 1 });
      expect(current.delivered).toEqual([]);
    });

    test("for a pan of the view", async () => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      const viewbox = gesturesOf(modeler).diagram().get<Canvas>("canvas").viewbox();
      const to = pressAndDrag(
        gesturesOf(modeler).graphicsOf(ROOT_ID),
        diagramPoint(modeler, 0.95, 0.4),
      );
      expect(gesturesOf(modeler).diagram().get<Canvas>("canvas").viewbox().x).not.toBe(viewbox.x);
      expect(modeler.interaction.active()).toBe(false);
      mouse(gesturesOf(modeler).canvasSvg(), "mouseup", to);
      expect(current.delivered).toEqual([]);
    });

    test("while the draw tool places the points of a line", async () => {
      const current = await session(GESTURE_MAP);
      const { modeler } = current;
      clickEntry(gesturesOf(modeler).paletteEntry("draw-tool"));
      const svg = gesturesOf(modeler).canvasSvg();
      const first = diagramPoint(modeler, 0.6, 0.6);
      mouse(svg, "mousedown", first);
      mouse(svg, "mousemove", { x: first.x + 60, y: first.y + 30 });
      expect(modeler.interaction.active()).toBe(false);
      gesturesOf(modeler).pressEscape();
      expect(current.delivered).toEqual([]);
    });
  });

  /** The tea shop as a peer wrote it without Cup: the import removes the shape a move holds. */
  const TEA_SHOP_WITHOUT_CUP = teaShop
    .replace("component Cup [0.73, 0.78]\n", "")
    .replace("Cup of Tea -> Cup\n", "");

  interface DropLog {
    entries: string[];
    reimport: () => Promise<ImportResult> | undefined;
    activeInListener: () => boolean | undefined;
  }

  /**
   * A host that echoes its change back through its store imports `text` from inside the drop's change
   * listener; the log takes the drag's end, every import and the settling of the import's Promise.
   */
  function importFromChangeListener(current: Session, text: () => string): DropLog {
    const { modeler } = current;
    const entries: string[] = [];
    const eventBus = gesturesOf(modeler).diagram().get<EventBus>("eventBus");
    eventBus.on(["drag.ended", "drag.canceled", "import.done"], (event: { type: string }) => {
      entries.push(event.type);
    });
    let reimport: Promise<ImportResult> | undefined;
    let activeInListener: boolean | undefined;
    modeler.onContentChanged(() => {
      activeInListener ??= modeler.interaction.active();
      reimport ??= modeler.importText(text()).then((result) => {
        entries.push("settled");
        return result;
      });
    });
    return { entries, reimport: () => reimport, activeInListener: () => activeInListener };
  }

  describe("an import from the change listener of a drop waits until the drop has ended (#248)", () => {
    test("a move, with another shape selected before the drag, and an import without the moved shape", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      select(modeler, gesturesOf(modeler).shapeNamed("Tea"));
      const held = await gesturesOf(modeler).startGesture("move");

      held.drop();
      expect(errors).toEqual([]);
      expect(log.entries).toEqual(["drag.ended"]);
      expect(modeler.exportText()).toMatch(/^component Cup \[/m);
      expect(modeler.exportText()).not.toContain("component Cup [0.73, 0.78]");

      await expect(log.reimport()).resolves.toBeDefined();
      expect(log.entries).toEqual(["drag.ended", "import.done", "settled"]);
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(log.activeInListener()).toBe(true);
      expect(current.delivered).toEqual([true, false]);
      expectNoRemovedElementSelected(modeler);
      addComponent(modeler);
      expect(current.changes()).toBe(2);
    });

    test("a palette create, with a shape selected before the drag, and an import without it", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      select(modeler, gesturesOf(modeler).shapeNamed("Cup"));
      const held = await gesturesOf(modeler).startGesture("create");

      held.drop();
      expect(errors).toEqual([]);
      expect(log.entries).toEqual(["drag.ended"]);
      const components = (text: string) =>
        text.split("\n").filter((line) => line.startsWith("component ")).length;
      expect(components(modeler.exportText())).toBe(components(teaShop) + 1);

      await expect(log.reimport()).resolves.toBeDefined();
      expect(log.entries).toEqual(["drag.ended", "import.done", "settled"]);
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      await settle();
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(log.activeInListener()).toBe(true);
      expect(current.delivered).toEqual([true, false]);
      expectNoRemovedElementSelected(modeler);
      expect(
        gesturesOf(modeler)
          .diagram()
          .get<WardleyLabelEditing>("wardleyLabelEditing")
          .getActiveEdit(),
      ).toBeNull();
    });

    test("the name editor a create opens after its drop finds its element, and the echo keeps it open", async () => {
      const current = await session();
      const { modeler } = current;
      const diagram = gesturesOf(modeler).diagram();
      const labelEditing = diagram.get<WardleyLabelEditing>("wardleyLabelEditing");
      const registry = diagram.get<ElementRegistry>("elementRegistry");
      const log = importFromChangeListener(current, () => modeler.exportText());
      const activate = labelEditing.activate.bind(labelEditing);
      labelEditing.activate = (element, options) => {
        log.entries.push(
          registry.get(element.id) === element ? "editor" : "editor on a removed shape",
        );
        activate(element, options);
      };
      select(modeler, gesturesOf(modeler).shapeNamed("Cup"));
      const held = await gesturesOf(modeler).startGesture("create");

      held.drop();
      const echo = log.reimport();
      expect(echo).toBeDefined();
      await echo;
      expect(log.entries.slice(0, 4)).toEqual(["drag.ended", "editor", "import.done", "editor"]);
      const created = registry.filter(
        (element) =>
          isWardleyShape(element) &&
          element.wardleyType === "component" &&
          !teaShop.includes(`component ${element.wardleyLabel} [`),
      );
      expect(created).toHaveLength(1);
      expect(labelEditing.getActiveEdit()?.elementId).toBe(created[0]!.id);
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expectNoRemovedElementSelected(modeler);
    });

    test("a label drop, with an import without the shape the label names", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      const label = gesturesOf(modeler)
        .graphicsOf(gesturesOf(modeler).shapeNamed("Cup").id)
        .querySelector(".wardley-label-handle");
      if (!label) throw new Error("Cup has no label handle");
      const rect = label.getBoundingClientRect();
      const to = pressAndDrag(label, { x: rect.left + 4, y: rect.top + rect.height / 2 });
      mouse(document, "mouseup", to);
      expect(log.entries).toEqual([]);
      expect(modeler.exportText()).toContain("component Cup [0.73, 0.78] label [");

      await expect(log.reimport()).resolves.toBeDefined();
      expect(log.entries).toEqual(["import.done", "settled"]);
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      expect(errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expectNoRemovedElementSelected(modeler);
    });

    test("an import called after the drop, while it settles, waits as well", async () => {
      const current = await session();
      const { modeler } = current;
      const held = await gesturesOf(modeler).startGesture("move");
      held.drop();
      let applied = false;
      const imported = modeler.importText(TEA_SHOP_WITHOUT_CUP).then((result) => {
        applied = true;
        return result;
      });
      await Promise.resolve();
      expect(applied).toBe(false);
      expect(modeler.exportText()).toMatch(/^component Cup \[/m);
      await imported;
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
    });

    test("an import without a drop applies at once", async () => {
      const current = await session();
      const { modeler } = current;
      const imported = modeler.importText(TEA_SHOP_WITHOUT_CUP);
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      await imported;
    });

    test("a modeler destroyed while an import waits for a drop rejects the import", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      const held = await gesturesOf(modeler).startGesture("move");
      held.drop();
      const waiting = log.reimport();
      modeler.destroy();
      await expect(waiting).rejects.toThrow(/destroyed/);
    });

    test("a host listener of interaction that throws stops neither the drop, the other listeners nor the waiting import", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      const broken = new Error("a broken interaction listener");
      modeler.interaction.onChange(() => {
        throw broken;
      });
      const later: boolean[] = [];
      modeler.interaction.onChange((active) => later.push(active));
      select(modeler, gesturesOf(modeler).shapeNamed("Tea"));
      const held = await gesturesOf(modeler).startGesture("move");
      expect(modeler.interaction.active()).toBe(true);
      expect(later).toEqual([true]);

      held.drop();
      expect(log.entries).toEqual(["drag.ended"]);
      await expect(log.reimport()).resolves.toBeDefined();
      expect(log.entries).toEqual(["drag.ended", "import.done", "settled"]);
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      expect(later).toEqual([true, false]);
      expect(current.delivered).toEqual([true, false]);
      expect(errors).toEqual([broken, broken]);

      const next = await gesturesOf(modeler).startGesture("create");
      next.drop();
      await settle();
      expect(later).toEqual([true, false, true, false]);
      await expect(modeler.importText(teaShop)).resolves.toBeDefined();
      expect(modeler.exportText()).toBe(teaShop);
    });

    test("a listener of the interaction event that throws still lets the waiting import run", async () => {
      const current = await session();
      const { modeler } = current;
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      const broken = new Error("a broken event listener");
      gesturesOf(modeler)
        .diagram()
        .get<EventBus>("eventBus")
        .on(INTERACTION_CHANGED, (event: InteractionChangedEvent) => {
          if (!event.active) throw broken;
        });
      const held = await gesturesOf(modeler).startGesture("move");

      held.drop();
      expect(errors).toEqual([broken]);
      expect(modeler.interaction.active()).toBe(false);
      await expect(log.reimport()).resolves.toBeDefined();
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      expect(current.delivered).toEqual([true, false]);
    });

    test("a drop whose cleanup throws still lets the waiting import run", async () => {
      const current = await session();
      const { modeler } = current;
      const diagram = gesturesOf(modeler).diagram();
      const log = importFromChangeListener(current, () => TEA_SHOP_WITHOUT_CUP);
      diagram.get<EventBus>("eventBus").on("shape.move.cleanup", () => {
        throw new Error("a broken cleanup");
      });
      await gesturesOf(modeler).startGesture("move");

      // diagram-js rethrows the listener's error and never fires the drag's end.
      const release = new MouseEvent("mouseup", { bubbles: true, cancelable: true });
      expect(() => diagram.get<Dragging>("dragging").end(release)).toThrow("a broken cleanup");
      expect(log.entries).toEqual([]);
      expect(modeler.interaction.active()).toBe(true);

      await expect(log.reimport()).resolves.toBeDefined();
      expect(modeler.exportText()).toBe(TEA_SHOP_WITHOUT_CUP);
      expect(modeler.interaction.active()).toBe(false);
      expect(current.delivered).toEqual([true, false]);
    });
  });
});

describe("an import during a gesture", () => {
  // A host with a live sync (designIQ, the VS Code webview) imports a peer's text while the user may
  // be in the middle of a gesture, and a host that echoes its own change back through its store
  // imports from inside the change listener of the drop that made it.

  const MAP = `title Gestures
component Kettle [0.5, 0.5]
component Water [0.3, 0.3]
component Cup [0.7, 0.2]
line [[0.85, 0.15], [0.9, 0.3], [0.8, 0.4]]
Kettle -> Water
`;

  interface Point {
    x: number;
    y: number;
  }

  interface Mounted {
    modeler: CollaborativeWardleyModeler;
    host: HTMLElement;
    stopCollecting: () => void;
  }

  const mounted: Mounted[] = [];

  afterEach(() => {
    for (const { modeler, host, stopCollecting } of mounted.splice(0)) {
      stopCollecting();
      modeler.destroy();
      host.remove();
    }
  });

  interface Session {
    modeler: CollaborativeWardleyModeler;
    diagram: Modeler;
    container: HTMLElement;
    pointer: Pointer;
    /** The map before any gesture or peer edit. */
    initial: string;
    /** Change events of the contract since the session started. */
    changes: () => number;
    /** Errors thrown out of the canvas's DOM listeners since the session started. */
    errors: unknown[];
  }

  async function session(): Promise<Session> {
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; left: 0; top: 0; width: 1280px; height: 840px;";
    document.body.append(host);
    const modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    const errors: unknown[] = [];
    const collect = (event: ErrorEvent) => errors.push(event.error ?? event.message);
    window.addEventListener("error", collect);
    mounted.push({
      modeler,
      host,
      stopCollecting: () => window.removeEventListener("error", collect),
    });
    await modeler.importText(MAP);
    expect(modeler.exportText()).toBe(MAP);
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const diagram = modeler.diagram as Modeler;
    return {
      modeler,
      diagram,
      container: diagram.get<Canvas>("canvas").getContainer(),
      pointer: new Pointer(diagram),
      initial: MAP,
      changes: () => changes,
      errors,
    };
  }

  /** The map with Cup moved: a peer's edit of an element the gesture does not hold. */
  function peerMovesCup(current: Session): string {
    const moved = current.initial.replace("component Cup [0.7, 0.2]", "component Cup [0.65, 0.25]");
    if (moved === current.initial) throw new Error("the map lost the line of Cup");
    return moved;
  }

  /** The mouse as diagram-js sees it: presses on a target, then moves and releases on `document`. */
  class Pointer {
    constructor(private readonly diagram: Modeler) {}

    private client(point: Point): MouseEventInit {
      const canvas = this.diagram.get<Canvas>("canvas");
      const rect = canvas.getContainer().getBoundingClientRect();
      const viewbox = canvas.viewbox();
      return {
        clientX: rect.left + (point.x - viewbox.x) * viewbox.scale,
        clientY: rect.top + (point.y - viewbox.y) * viewbox.scale,
      };
    }

    graphics(id: string): SVGElement {
      const graphics = this.diagram.get<ElementRegistry>("elementRegistry").getGraphics(id);
      if (!graphics) throw new Error(`no graphics for ${id}`);
      return graphics;
    }

    private svg(): SVGSVGElement {
      return this.diagram
        .get<Canvas>("canvas")
        .getContainer()
        .querySelector<SVGSVGElement>(":scope > svg")!;
    }

    press(target: EventTarget, at: Point, init: MouseEventInit = {}): void {
      target.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          ...this.client(at),
          ...init,
        }),
      );
    }

    /** A pointer click on chrome outside the canvas, at the centre of `target`. */
    clickOn(target: HTMLElement): void {
      target.dispatchEvent(
        new MouseEvent("click", { bubbles: true, button: 0, detail: 1, ...centreOf(target) }),
      );
    }

    /** The pointer enters the canvas: diagram-js takes a drop target from the hover events. */
    enter(): void {
      this.svg().dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    }

    moveTo(at: Point): void {
      document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, ...this.client(at) }));
    }

    releaseAt(at: Point): void {
      this.svg().dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          cancelable: true,
          button: 0,
          ...this.client(at),
        }),
      );
    }
  }

  function centreOf(target: Element): { clientX: number; clientY: number } {
    const rect = target.getBoundingClientRect();
    return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
  }

  function shapeNamed(diagram: Modeler, name: string): WardleyShape {
    const shape = diagram
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isWardleyShape(element) && element.wardleyLabel === name);
    if (!shape) throw new Error(`the map has no ${name}`);
    return shape as WardleyShape;
  }

  /** The one component the session added to the map's Kettle, Water and Cup. */
  function theCreatedComponent(diagram: Modeler): WardleyShape {
    const created = diagram
      .get<ElementRegistry>("elementRegistry")
      .filter(
        (element) =>
          isWardleyShape(element) &&
          element.wardleyType === "component" &&
          !["Kettle", "Water", "Cup"].includes(element.wardleyLabel ?? ""),
      );
    if (created.length !== 1)
      throw new Error(`expected one created component, found ${created.length}`);
    return created[0] as WardleyShape;
  }

  function theDrawing(diagram: Modeler): WardleyShape {
    const drawing = diagram
      .get<ElementRegistry>("elementRegistry")
      .find((element) => isWardleyShape(element) && element.wardleyType === "drawing");
    if (!drawing) throw new Error("the map has no drawing");
    return drawing as WardleyShape;
  }

  function middle(element: Shape): Point {
    return { x: element.x + element.width / 2, y: element.y + element.height / 2 };
  }

  function at(diagram: Modeler, visibility: number, evolution: number): Point {
    return diagram.get<EvolutionGrid>("evolutionGrid").toCanvas({ evolution, visibility });
  }

  function paletteEntry(container: HTMLElement, action: string): HTMLElement {
    const entry = container.querySelector<HTMLElement>(
      `.djs-palette .entry[data-action="${action}"]`,
    );
    if (!entry) throw new Error(`the palette has no ${action} entry`);
    return entry;
  }

  const DRAG_PREVIEW = ".djs-drag-group, .djs-dragger, .djs-lasso-overlay";
  const POINT_DRAG_PREVIEW = ".layer-wardley-drawing-handles :is(polyline, polygon)";

  function expectNoReplacedElementSelected(diagram: Modeler): void {
    const registry = diagram.get<ElementRegistry>("elementRegistry");
    for (const selected of diagram.get<Selection>("selection").get() as DiagramElement[]) {
      expect(registry.get(selected.id)).toBe(selected);
    }
  }

  /** The command stack still reports the next edit: no command was left open. */
  function expectTheNextEditReported(current: Session, before: number): void {
    current.diagram
      .get<Modeling>("modeling")
      .moveElements([shapeNamed(current.diagram, "Kettle") as unknown as Shape], { x: 12, y: 0 });
    expect(current.changes()).toBe(before + 1);
  }

  /**
   * A host that echoes every change back through its store (a CRDT observer that does not filter its
   * own origin) imports inside `onContentChanged`, while the drop that made the change still runs.
   */
  function reimportOnFirstChange(current: Session): () => Promise<unknown> | undefined {
    let reimport: Promise<unknown> | undefined;
    current.modeler.onContentChanged(() => {
      reimport ??= current.modeler.importText(current.modeler.exportText());
    });
    return () => reimport;
  }

  /** The drop applied once and the re-import inside it left the drag finished and the canvas usable. */
  async function expectTheDropKept(
    current: Session,
    reimport: Promise<unknown> | undefined,
  ): Promise<string> {
    const { modeler, diagram, container } = current;
    await expect(reimport).resolves.toBeDefined();
    expect(current.errors).toEqual([]);
    expect(current.changes()).toBe(1);
    const dropped = modeler.exportText();
    expect(dropped).not.toBe(current.initial);
    expect(diagram.get<Dragging>("dragging").context()).toBeFalsy();
    expect(container.querySelector(`${DRAG_PREVIEW}, ${POINT_DRAG_PREVIEW}`)).toBeNull();
    expectNoReplacedElementSelected(diagram);
    expectTheNextEditReported(current, 1);
    expect(modeler.exportText()).not.toBe(dropped);
    return dropped;
  }

  describe("an import from inside the change listener of a drop", () => {
    test("keeps the move the drop applied", async () => {
      const current = await session();
      const { diagram, pointer } = current;
      const reimport = reimportOnFirstChange(current);
      const water = shapeNamed(diagram, "Water");
      // Selected before the drag: diagram-js hands the drop the selection it took away at the start.
      diagram.get<Selection>("selection").select(water as unknown as DiagramElement);
      const start = middle(water as unknown as Shape);
      pointer.press(pointer.graphics(water.id), start);
      pointer.enter();
      pointer.moveTo({ x: start.x + 20, y: start.y });
      pointer.moveTo({ x: start.x + 60, y: start.y });
      pointer.releaseAt({ x: start.x + 60, y: start.y });

      const dropped = await expectTheDropKept(current, reimport());
      expect(dropped).not.toContain("component Water [0.3, 0.3]");
    });

    test("keeps the element a palette create dropped, and its name editor on it", async () => {
      const current = await session();
      const { container, pointer, diagram } = current;
      const reimport = reimportOnFirstChange(current);
      pointer.clickOn(paletteEntry(container, "create.component"));
      pointer.enter();
      const drop = at(diagram, 0.6, 0.85);
      pointer.moveTo({ x: drop.x - 40, y: drop.y });
      pointer.moveTo(drop);
      pointer.releaseAt(drop);

      // The import waits for the drop and the name editor it opens a task later: the editor names the
      // created element, and the import keeps it open on the element with the same id (L1).
      await expect(reimport()).resolves.toBeDefined();
      const created = theCreatedComponent(diagram);
      const labelEditing = diagram.get<WardleyLabelEditing>("wardleyLabelEditing");
      expect(labelEditing.getActiveEdit()?.elementId).toBe(created.id);
      expect(container.querySelector(".wardley-label-input")).not.toBeNull();
      labelEditing.cancel();

      const dropped = await expectTheDropKept(current, reimport());
      expect(dropped.split("\n").filter((line) => line.startsWith("component "))).toHaveLength(4);
    });

    test("by the Modeler's own importDSL, which does not wait, leaves the drop to finish", async () => {
      const current = await session();
      const { diagram, pointer, container } = current;
      let reimport: Promise<unknown> | undefined;
      // The import clears the command stack, which fires the event again from inside the call.
      let reimporting = false;
      diagram.on("commandStack.changed", () => {
        if (reimporting) return;
        reimporting = true;
        reimport = diagram.importDSL(diagram.exportDSL());
      });
      const water = shapeNamed(diagram, "Water");
      const start = middle(water as unknown as Shape);
      pointer.press(pointer.graphics(water.id), start);
      pointer.enter();
      pointer.moveTo({ x: start.x + 20, y: start.y });
      pointer.moveTo({ x: start.x + 60, y: start.y });
      pointer.releaseAt({ x: start.x + 60, y: start.y });

      await expect(reimport).resolves.toBeDefined();
      expect(current.errors).toEqual([]);
      const dropped = current.modeler.exportText();
      expect(dropped).toMatch(/^component Water \[/m);
      expect(dropped).not.toContain("component Water [0.3, 0.3]");
      expect(diagram.get<Dragging>("dragging").context()).toBeFalsy();
      expect(container.querySelector(DRAG_PREVIEW)).toBeNull();
      expect(current.modeler.interaction.active()).toBe(false);
      expectNoReplacedElementSelected(diagram);
      expectTheNextEditReported(current, current.changes());
      expect(current.modeler.exportText()).not.toBe(dropped);
    });

    test("keeps the point a drawing's handle dropped", async () => {
      const current = await session();
      const { container, diagram, pointer } = current;
      const reimport = reimportOnFirstChange(current);
      diagram.get<Selection>("selection").select(theDrawing(diagram) as unknown as DiagramElement);
      const first = at(diagram, 0.85, 0.15);
      pointer.press(container.querySelector(".wardley-drawing-handle")!, first);
      pointer.moveTo({ x: first.x + 30, y: first.y + 20 });
      pointer.releaseAt({ x: first.x + 30, y: first.y + 20 });

      await expectTheDropKept(current, reimport());
    });
  });

  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** The three ways to create a component without a pointer, each opening the name editor at once. */
  const KEYBOARD_CREATES: ReadonlyArray<readonly [string, (current: Session) => Promise<void>]> = [
    [
      "the palette entry with Enter",
      async ({ container }) => {
        const entry = paletteEntry(container, "create.component");
        entry.focus();
        entry.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        );
      },
    ],
    [
      "the quick-create key C",
      async ({ container }) => {
        const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
        svg.focus();
        svg.dispatchEvent(
          new KeyboardEvent("keydown", { key: "c", bubbles: true, cancelable: true }),
        );
      },
    ],
    [
      "the context pad's append entry with Enter",
      async ({ diagram, container }) => {
        diagram
          .get<Selection>("selection")
          .select(shapeNamed(diagram, "Kettle") as unknown as DiagramElement);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const entry = container.querySelector<HTMLElement>(
          '.djs-context-pad.open .entry[data-action="append"]',
        );
        if (!entry) throw new Error("the context pad has no append entry");
        entry.focus();
        entry.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        );
      },
    ],
  ];

  describe("an import from inside the change listener of a create without a pointer", () => {
    test.each(KEYBOARD_CREATES)(
      "keeps the element %s created selected, with its name editor open",
      async (_, create) => {
        const current = await session();
        const { modeler, diagram, container } = current;
        const reimport = reimportOnFirstChange(current);
        const before = current.initial.split("\n").filter((line) => line.startsWith("component "));

        await create(current);

        await expect(reimport()).resolves.toBeDefined();
        await nextTask();
        expect(current.errors).toEqual([]);
        expect(current.changes()).toBe(1);
        const components = modeler
          .exportText()
          .split("\n")
          .filter((line) => line.startsWith("component "));
        expect(components).toHaveLength(before.length + 1);
        const created = theCreatedComponent(diagram);
        expect(diagram.get<Selection>("selection").get()).toEqual([created]);
        expectNoReplacedElementSelected(diagram);
        expect(diagram.get<WardleyLabelEditing>("wardleyLabelEditing").getActiveEdit()).toEqual({
          elementId: created.id,
          value: created.wardleyLabel,
          selection: { start: 0, end: created.wardleyLabel!.length },
        });

        const field = container.querySelector<HTMLTextAreaElement>(".wardley-label-input")!;
        expect(document.activeElement).toBe(field);
        field.value = "Tea";
        field.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        );
        expect(current.changes()).toBe(2);
        expect(modeler.exportText()).toContain("component Tea [");
        expect(container.querySelector(".wardley-label-input")).toBeNull();
        expectTheNextEditReported(current, 2);
      },
    );
  });

  describe("an import from inside the change listener of an edit", () => {
    test("runs once the edit has returned: the edit sees its own element", async () => {
      const current = await session();
      const { modeler, diagram } = current;
      const reimport = reimportOnFirstChange(current);
      const kettle = shapeNamed(diagram, "Kettle");
      diagram.get<Modeling>("modeling").moveElements([kettle as unknown as Shape], { x: 12, y: 0 });
      expect(diagram.get<ElementRegistry>("elementRegistry").get(kettle.id)).toBe(kettle);

      await expect(reimport()).resolves.toBeDefined();
      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(diagram.get<ElementRegistry>("elementRegistry").get(kettle.id)).not.toBe(kettle);
      expect(modeler.exportText()).not.toBe(current.initial);
    });

    test("rejects when the modeler is destroyed before the edit has returned", async () => {
      const current = await session();
      const { modeler, diagram } = current;
      const reimport = reimportOnFirstChange(current);
      diagram
        .get<Modeling>("modeling")
        .moveElements([shapeNamed(diagram, "Kettle") as unknown as Shape], { x: 12, y: 0 });
      modeler.destroy();

      await expect(reimport()).rejects.toThrow("The modeler was destroyed.");
      expect(current.errors).toEqual([]);
    });
  });

  describe("an import while the user drags a point of a drawing", () => {
    test("ends the point drag: the release changes no drawing", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      diagram.get<Selection>("selection").select(theDrawing(diagram) as unknown as DiagramElement);
      const first = at(diagram, 0.85, 0.15);
      pointer.press(container.querySelector(".wardley-drawing-handle")!, first);
      pointer.moveTo({ x: first.x + 30, y: first.y + 20 });
      expect(container.querySelector(POINT_DRAG_PREVIEW)).not.toBeNull();

      const imported = peerMovesCup(current);
      await modeler.importText(imported);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      pointer.moveTo({ x: first.x + 60, y: first.y + 40 });
      pointer.releaseAt({ x: first.x + 60, y: first.y + 40 });

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(imported);
      expect(diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      expectNoReplacedElementSelected(diagram);
      expectTheNextEditReported(current, 0);
    });

    test("ends the point drag when its drawing is deleted mid-drag", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      const drawing = theDrawing(diagram);
      diagram.get<Selection>("selection").select(drawing as unknown as DiagramElement);
      const first = at(diagram, 0.85, 0.15);
      pointer.press(container.querySelector(".wardley-drawing-handle")!, first);
      pointer.moveTo({ x: first.x + 30, y: first.y + 20 });

      diagram.get<Modeling>("modeling").removeElements([drawing as unknown as DiagramElement]);
      expect(current.changes()).toBe(1);
      pointer.moveTo({ x: first.x + 60, y: first.y + 40 });
      pointer.releaseAt({ x: first.x + 60, y: first.y + 40 });

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      diagram.get<CommandStack>("commandStack").undo();
      expect(modeler.exportText()).toBe(current.initial);
      expect(diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
    });
  });

  /** A key pressed on the canvas, which has the focus since the handle was pressed. */
  function pressKeyOnCanvas(current: Session, init: KeyboardEventInit): void {
    const svg = current.container.querySelector<SVGSVGElement>(":scope > svg")!;
    svg.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  }

  /** Presses the drawing's first handle and moves it: the point drag runs, its preview drawn. */
  function startPointDrag(current: Session): Point {
    const { diagram, container, pointer } = current;
    diagram.get<Selection>("selection").select(theDrawing(diagram) as unknown as DiagramElement);
    const first = at(diagram, 0.85, 0.15);
    pointer.press(container.querySelector(".wardley-drawing-handle")!, first);
    pointer.moveTo({ x: first.x + 30, y: first.y + 20 });
    expect(container.querySelector(POINT_DRAG_PREVIEW)).not.toBeNull();
    return first;
  }

  describe("a command while the user drags a point of a drawing", () => {
    test("an undo ends the point drag: the release keeps the undone drawing and the redo", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      const commandStack = diagram.get<CommandStack>("commandStack");
      diagram
        .get<Modeling>("modeling")
        .moveElements([theDrawing(diagram) as unknown as Shape], { x: 24, y: 0 });
      const moved = modeler.exportText();
      expect(moved).not.toBe(current.initial);
      const first = startPointDrag(current);

      pressKeyOnCanvas(current, { key: "z", ctrlKey: true });
      expect(current.changes()).toBe(2);
      expect(modeler.exportText()).toBe(current.initial);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      pointer.moveTo({ x: first.x + 60, y: first.y + 40 });
      pointer.releaseAt({ x: first.x + 60, y: first.y + 40 });

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(2);
      expect(modeler.exportText()).toBe(current.initial);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      expect(commandStack.canRedo()).toBe(true);
      commandStack.redo();
      expect(modeler.exportText()).toBe(moved);
    });

    // The arrow keys themselves do nothing during a point drag (#375): this nudge is a command that
    // comes from elsewhere, as a host's edit does.
    test("a nudge by a command ends the point drag: the release keeps the nudged drawing", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      const first = startPointDrag(current);

      diagram
        .get<Modeling>("modeling")
        .moveElements([theDrawing(diagram) as unknown as Shape], { x: 2, y: 0 });
      expect(current.changes()).toBe(1);
      const nudged = modeler.exportText();
      expect(nudged).not.toBe(current.initial);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      pointer.moveTo({ x: first.x + 60, y: first.y + 40 });
      pointer.releaseAt({ x: first.x + 60, y: first.y + 40 });

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(modeler.exportText()).toBe(nudged);
      expect(container.querySelector(POINT_DRAG_PREVIEW)).toBeNull();
      diagram.get<CommandStack>("commandStack").undo();
      expect(modeler.exportText()).toBe(current.initial);
    });

    test("its own release still commits the dragged point as one step", async () => {
      const current = await session();
      const { modeler, diagram, pointer } = current;
      const first = startPointDrag(current);
      pointer.releaseAt({ x: first.x + 30, y: first.y + 20 });

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(modeler.exportText()).not.toBe(current.initial);
      diagram.get<CommandStack>("commandStack").undo();
      expect(modeler.exportText()).toBe(current.initial);
    });
  });

  /** The armed lasso tool's next press and drag: a frame around Water only. */
  function lassoAroundWater(current: Session): void {
    const { diagram, pointer } = current;
    const from = at(diagram, 0.38, 0.22);
    const to = at(diagram, 0.22, 0.38);
    pointer.press(pointer.graphics(ROOT_ID), from);
    pointer.moveTo({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
    pointer.moveTo(to);
    pointer.releaseAt(to);
  }

  function draggingPrefix(diagram: Modeler): string | undefined {
    return (diagram.get<Dragging>("dragging").context() as { prefix?: string } | null)?.prefix;
  }

  describe("an import while a palette tool only waits for its press", () => {
    test("leaves the lasso tool armed, and its next drag selects the imported elements", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      const lassoEntry = paletteEntry(container, "lasso-tool");
      pointer.clickOn(lassoEntry);
      pointer.enter();
      pointer.moveTo(at(diagram, 0.95, 0.05));

      const imported = peerMovesCup(current);
      await modeler.importText(imported);
      expect(draggingPrefix(diagram)).toBe("lasso.selection");
      expect(lassoEntry.classList.contains("highlighted-entry")).toBe(true);

      lassoAroundWater(current);

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(imported);
      expect(modeler.elements.selection()).toEqual([shapeNamed(diagram, "Water").id]);
      expectNoReplacedElementSelected(diagram);
      expect(lassoEntry.classList.contains("highlighted-entry")).toBe(false);
    });

    test("leaves the lasso tool that L armed armed, and its next drag selects", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      pointer.enter();
      pointer.moveTo(at(diagram, 0.95, 0.05));
      const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
      svg.focus();
      svg.dispatchEvent(
        new KeyboardEvent("keydown", { key: "l", bubbles: true, cancelable: true }),
      );
      expect(draggingPrefix(diagram)).toBe("lasso.selection");

      const imported = peerMovesCup(current);
      await modeler.importText(imported);
      expect(draggingPrefix(diagram)).toBe("lasso.selection");

      lassoAroundWater(current);

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(imported);
      expect(modeler.elements.selection()).toEqual([shapeNamed(diagram, "Water").id]);
    });

    test("leaves the draw tool armed, and its next line lands on the imported map", async () => {
      const current = await session();
      const { modeler, diagram, container, pointer } = current;
      const drawEntry = paletteEntry(container, "draw-tool");
      pointer.clickOn(drawEntry);
      const drawTool = diagram.get<WardleyDrawTool>("wardleyDrawTool");
      expect(drawTool.isActive()).toBe(true);

      const imported = peerMovesCup(current);
      await modeler.importText(imported);
      expect(drawTool.isActive()).toBe(true);
      expect(drawEntry.classList.contains("highlighted-entry")).toBe(true);

      const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
      const points = [at(diagram, 0.6, 0.6), at(diagram, 0.5, 0.7), at(diagram, 0.5, 0.7)];
      for (const point of points) pointer.press(svg, point);

      expect(current.errors).toEqual([]);
      expect(drawTool.isActive()).toBe(false);
      expect(current.changes()).toBe(1);
      const lines = modeler.exportText().split("\n");
      expect(lines.filter((line) => line.startsWith("line "))).toHaveLength(2);
      expect(lines.find((line) => line.startsWith("component Cup "))).toBe(
        "component Cup [0.65, 0.25]",
      );
    });
  });

  const LINE_PREVIEW = ".layer-wardley-draw-preview polyline";

  /** Arms the draw tool from the palette and places two points of a line, its preview drawn. */
  function placeTwoPoints(current: Session): { drawTool: WardleyDrawTool; drawEntry: HTMLElement } {
    const { diagram, container, pointer } = current;
    const drawEntry = paletteEntry(container, "draw-tool");
    pointer.clickOn(drawEntry);
    const drawTool = diagram.get<WardleyDrawTool>("wardleyDrawTool");
    const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
    pointer.press(svg, at(diagram, 0.6, 0.6));
    pointer.press(svg, at(diagram, 0.5, 0.7));
    expect(container.querySelector(LINE_PREVIEW)).not.toBeNull();
    return { drawTool, drawEntry };
  }

  describe("an import while the draw tool holds the points of a line", () => {
    test("ends the line without a drawing: no change event, and Enter afterwards draws nothing", async () => {
      const current = await session();
      const { modeler, diagram, container } = current;
      const { drawTool, drawEntry } = placeTwoPoints(current);

      const imported = peerMovesCup(current);
      await modeler.importText(imported);
      expect(drawTool.isActive()).toBe(false);
      expect(drawEntry.classList.contains("highlighted-entry")).toBe(false);
      expect(container.querySelector(LINE_PREVIEW)).toBeNull();
      const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
      svg.focus();
      svg.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(0);
      expect(modeler.exportText()).toBe(imported);
      expect(diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
      expectTheNextEditReported(current, 0);
    });

    test("a map the canvas cannot hold leaves the line in progress, and Enter still finishes it", async () => {
      const current = await session();
      const { modeler, diagram, container } = current;
      const { drawTool } = placeTwoPoints(current);
      const invalid = {
        ...diagram.exportMap(),
        edges: [{ id: "e", edgeType: "dependency", from: "x", to: "y" }],
      };

      await expect(diagram.importMap(invalid as never)).rejects.toThrow();
      expect(drawTool.holdsLine()).toBe(true);
      expect(container.querySelector(LINE_PREVIEW)).not.toBeNull();
      const svg = container.querySelector<SVGSVGElement>(":scope > svg")!;
      svg.focus();
      svg.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );

      expect(current.errors).toEqual([]);
      expect(drawTool.isActive()).toBe(false);
      expect(current.changes()).toBe(1);
      expect(
        modeler
          .exportText()
          .split("\n")
          .filter((line) => line.startsWith("line ")),
      ).toHaveLength(2);
    });
  });
});

describe("an import during a user action", () => {
  // Dominik's decision on #285 and #305 generalises #248: an `importText` called while a user's
  // action runs waits until the action has finished, together with the steps it defers, and its
  // Promise settles after that import. A host that echoes its own change back through its store
  // imports from the change listener of the action. The drops are pinned in the interaction
  // cases, the three creates without a pointer under one echo in the cases of an import during a
  // gesture; this part holds the click append, the keyboard creates
  // under a host that echoes every change, the saves of a name editor, the presses that save one,
  // the listeners a command calls while it runs, and the selection listener at a drag's start (#336).

  const MAP = `title Actions
component Kettle [0.5, 0.5]
component Water [0.3, 0.3]
component Cup [0.7, 0.2]
evolve Cup 0.6
Kettle -> Water
`;

  /** A peer's edit of an element the user's action does not hold. */
  const PEER_MAP = MAP.replace("component Kettle [0.5, 0.5]", "component Kettle [0.55, 0.45]");

  interface Session {
    modeler: CollaborativeWardleyModeler;
    diagram: Modeler;
    svg: SVGSVGElement;
    labelEditing: WardleyLabelEditing;
    /** Change events of the contract since the session started. */
    changes: () => number;
    /** Errors thrown out of the canvas's DOM listeners since the session started. */
    errors: unknown[];
    /** In order: each name editor that opened (on a live or a removed shape) and each import. */
    log: string[];
    /** Every value `interaction.onChange` delivered. */
    delivered: boolean[];
  }

  const mounted: Array<{
    modeler: CollaborativeWardleyModeler;
    host: HTMLElement;
    stop: () => void;
  }> = [];

  afterEach(() => {
    for (const { modeler, host, stop } of mounted.splice(0)) {
      stop();
      modeler.destroy();
      host.remove();
    }
  });

  async function session(text: string = MAP): Promise<Session> {
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; left: 0; top: 0; width: 1280px; height: 840px;";
    document.body.append(host);
    const modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    const errors: unknown[] = [];
    const collect = (event: ErrorEvent) => errors.push(event.error ?? event.message);
    window.addEventListener("error", collect);
    mounted.push({ modeler, host, stop: () => window.removeEventListener("error", collect) });
    await modeler.importText(text);
    expect(modeler.exportText()).toBe(text);

    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const diagram = modeler.diagram as Modeler;
    const registry = diagram.get<ElementRegistry>("elementRegistry");
    const labelEditing = diagram.get<WardleyLabelEditing>("wardleyLabelEditing");
    const log: string[] = [];
    const activate = labelEditing.activate.bind(labelEditing);
    labelEditing.activate = (element, options) => {
      log.push(registry.get(element.id) === element ? "editor" : "editor on a removed shape");
      activate(element, options);
    };
    diagram.get<EventBus>("eventBus").on("import.done", () => log.push("import"));
    const delivered: boolean[] = [];
    modeler.interaction.onChange((active) => delivered.push(active));
    return {
      modeler,
      diagram,
      svg: gesturesOf(modeler).canvasSvg(),
      labelEditing,
      changes: () => changes,
      errors,
      log,
      delivered,
    };
  }

  interface Echo {
    /** The import of the first change's text, called inside its change listener. */
    reimport: () => Promise<ImportResult> | undefined;
    /** Whether the import has settled. */
    settled: () => boolean;
  }

  /** The host of the reproductions in #285 and #305: it echoes the first change it hears of. */
  function echoFirstChange({ modeler }: Session): Echo {
    let reimport: Promise<ImportResult> | undefined;
    let settled = false;
    modeler.onContentChanged(() => {
      reimport ??= modeler.importText(modeler.exportText()).finally(() => (settled = true));
    });
    return { reimport: () => reimport, settled: () => settled };
  }

  /** A host whose store echoes every change: each change listener imports the new text. */
  function echoEveryChange({ modeler }: Session): {
    started: () => number;
    settled: () => Promise<unknown>;
  } {
    const imports: Promise<ImportResult>[] = [];
    modeler.onContentChanged(() => imports.push(modeler.importText(modeler.exportText())));
    return { started: () => imports.length, settled: () => Promise.all(imports) };
  }

  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  function registryOf(current: Session): ElementRegistry {
    return current.diagram.get<ElementRegistry>("elementRegistry");
  }

  /** Whether each shape is still the one the map holds under its id: no import has replaced it. */
  function onTheMap(current: Session, ...shapes: WardleyShape[]): boolean {
    return shapes.every((shape) => registryOf(current).get(shape.id) === shape);
  }

  function middleOf(current: Session, shape: WardleyShape): Point {
    return gesturesOf(current.modeler).clientAt({
      x: shape.x + shape.width / 2,
      y: shape.y + shape.height / 2,
    });
  }

  function gridPoint(current: Session, visibility: number, evolution: number): Point {
    return gesturesOf(current.modeler).clientAt(
      current.diagram.get<EvolutionGrid>("evolutionGrid").toCanvas({ evolution, visibility }),
    );
  }

  function select(current: Session, element: unknown): void {
    current.diagram.get<Selection>("selection").select(element as DiagramElement);
  }

  function selected(current: Session): unknown[] {
    return current.diagram.get<Selection>("selection").get();
  }

  function nameField(): HTMLTextAreaElement | HTMLInputElement | null {
    return document.querySelector<HTMLTextAreaElement | HTMLInputElement>(".wardley-label-input");
  }

  /** Opens the name editor of `name` the way a double click does, and types `typed` into it. */
  function typeName(current: Session, name: string, typed: string): HTMLElement {
    const shape = gesturesOf(current.modeler).shapeNamed(name);
    select(current, shape);
    mouse(gesturesOf(current.modeler).graphicsOf(shape.id), "dblclick", middleOf(current, shape));
    return typeInto(typed);
  }

  function typeInto(typed: string): HTMLElement {
    const field = nameField();
    if (!field) throw new Error("no name editor is open");
    field.value = typed;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    return field;
  }

  function pressKey(target: EventTarget, key: string): void {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }

  function linesOf(text: string, start: string): string[] {
    return text.split("\n").filter((line) => line.startsWith(start));
  }

  /** The shape the session added to the map, the one whose name the map did not have. */
  function theCreatedShape(current: Session): WardleyShape {
    const created = registryOf(current).filter(
      (element) =>
        isWardleyShape(element) &&
        !["Kettle", "Water", "Cup", ""].includes(element.wardleyLabel ?? ""),
    );
    if (created.length !== 1)
      throw new Error(`expected one created shape, found ${created.length}`);
    return created[0] as WardleyShape;
  }

  /** The command stack still reports the next edit: no command was left open. */
  function expectTheNextEditReported(current: Session): void {
    const before = current.changes();
    current.diagram
      .get<Modeling>("modeling")
      .moveElements([gesturesOf(current.modeler).shapeNamed("Cup") as unknown as Shape], {
        x: 12,
        y: 0,
      });
    expect(current.changes()).toBe(before + 1);
  }

  function expectTheActionFinishedCleanly(current: Session): void {
    expect(current.errors).toEqual([]);
    expect(current.log).not.toContain("editor on a removed shape");
    expect(current.diagram.get<Dragging>("dragging").context()).toBeFalsy();
    expect(current.modeler.interaction.active()).toBe(false);
    const registry = registryOf(current);
    for (const element of selected(current) as DiagramElement[]) {
      expect(registry.get(element.id)).toBe(element);
    }
    expectTheNextEditReported(current);
  }

  /** Selects the shape `name` and waits for the `action` entry of its context pad. */
  async function contextPadEntry(
    current: Session,
    name: string,
    action: string,
  ): Promise<HTMLElement> {
    const shape = gesturesOf(current.modeler).shapeNamed(name);
    select(current, shape);
    await nextFrame();
    const entry = current.diagram
      .get<ContextPad>("contextPad")
      .getPad(shape as unknown as DiagramElement)
      .html.querySelector<HTMLElement>(`.entry[data-action="${action}"]`);
    if (!entry) throw new Error(`the context pad of ${name} has no ${action} entry`);
    return entry;
  }

  /** Selects Kettle and waits for its context pad. */
  function appendEntryOfKettle(current: Session): Promise<HTMLElement> {
    return contextPadEntry(current, "Kettle", "append");
  }

  /** A pointer click on the context pad's append entry, then a click where the component goes. */
  async function appendWithClicks(current: Session): Promise<void> {
    const entry = await appendEntryOfKettle(current);
    mouse(entry, "click", centreOf(entry), { detail: 1 });
    gesturesOf(current.modeler).enterCanvas();
    const place = gridPoint(current, 0.35, 0.75);
    mouse(document, "mousemove", { x: place.x - 20, y: place.y });
    mouse(document, "mousemove", place);
    mouse(current.svg, "mouseup", place);
  }

  describe("an import from the change listener of a click append (#285)", () => {
    test("waits for the name editor the append opens a task after its drop, then reopens it on the appended component", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);

      await appendWithClicks(current);
      expect(current.changes()).toBe(1);
      expect(echo.reimport()).toBeDefined();
      expect(current.log).toEqual([]);

      await expect(echo.reimport()).resolves.toBeDefined();
      expect(current.log).toEqual(["editor", "import", "editor"]);
      const appended = theCreatedShape(current);
      expect(current.labelEditing.getActiveEdit()?.elementId).toBe(appended.id);
      expect(document.activeElement).toBe(nameField());

      pressKey(typeInto("Teapot"), "Enter");
      expect(current.changes()).toBe(2);
      const exported = modeler.exportText();
      expect(linesOf(exported, "component Teapot [")).toHaveLength(1);
      expect(exported).toContain("Kettle -> Teapot\n");
      expect(current.delivered).toEqual([true, false]);
      expectTheActionFinishedCleanly(current);
    });

    test("keeps the name typed after it, with a host that echoes every change", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoEveryChange(current);

      await appendWithClicks(current);
      await echo.settled();
      pressKey(typeInto("Teapot"), "Enter");
      await echo.settled();

      expect(echo.started()).toBe(2);
      expect(current.changes()).toBe(2);
      expect(modeler.exportText()).toContain("Kettle -> Teapot\n");
      expect(modeler.elements.selection()).toEqual(["cmp_teapot"]);
      expect(current.labelEditing.getActiveEdit()).toBeNull();
      expectTheActionFinishedCleanly(current);
    });
  });

  /** The ways to create a named element without a pointer, each opening its name editor at once. */
  const KEYBOARD_CREATES: ReadonlyArray<
    readonly [string, string, (current: Session) => Promise<void>]
  > = [
    [
      "the palette entry with Enter",
      "component",
      async ({ modeler }) => {
        const entry = gesturesOf(modeler).paletteEntry("create.component");
        entry.focus();
        pressKey(entry, "Enter");
      },
    ],
    [
      "the palette entry with Space",
      "pipeline",
      async ({ modeler }) => {
        const entry = gesturesOf(modeler).paletteEntry("create.pipeline");
        entry.focus();
        pressKey(entry, " ");
      },
    ],
    [
      "the quick-create key U",
      "anchor",
      async ({ svg }) => {
        svg.focus();
        pressKey(svg, "u");
      },
    ],
    [
      "the context pad's append entry with Enter",
      "component",
      async (current) => {
        const entry = await appendEntryOfKettle(current);
        entry.focus();
        pressKey(entry, "Enter");
      },
    ],
  ];

  describe("an import from the change listener of a keyboard create (#285, #305)", () => {
    test.each(KEYBOARD_CREATES)(
      "%s keeps the typed name, with a host that echoes every change",
      async (_, type, create) => {
        const current = await session();
        const { modeler } = current;
        const echo = echoEveryChange(current);

        await create(current);
        expect(current.changes()).toBe(1);
        const created = theCreatedShape(current);
        expect(onTheMap(current, created)).toBe(true);
        expect(selected(current)).toEqual([created]);
        expect(current.labelEditing.getActiveEdit()?.elementId).toBe(created.id);
        await echo.settled();
        expect(current.log).toEqual(["editor", "import", "editor"]);

        pressKey(typeInto("Teapot"), "Enter");
        await echo.settled();

        expect(echo.started()).toBe(2);
        expect(current.changes()).toBe(2);
        expect(linesOf(modeler.exportText(), `${type} Teapot [`)).toHaveLength(1);
        expect(selected(current)).toEqual([gesturesOf(modeler).shapeNamed("Teapot")]);
        expect(current.labelEditing.getActiveEdit()).toBeNull();
        expectTheActionFinishedCleanly(current);
      },
    );

    test("waits as well when the host imports from the selection listener the create calls", async () => {
      const current = await session();
      const { modeler } = current;
      let reimport: Promise<ImportResult> | undefined;
      modeler.elements.onSelection(() => {
        reimport ??= modeler.importText(modeler.exportText());
      });

      const entry = gesturesOf(modeler).paletteEntry("create.component");
      entry.focus();
      pressKey(entry, "Enter");
      const created = theCreatedShape(current);
      expect(reimport).toBeDefined();
      expect(onTheMap(current, created)).toBe(true);
      expect(current.labelEditing.getActiveEdit()?.elementId).toBe(created.id);

      await expect(reimport).resolves.toBeDefined();
      expect(current.log).toEqual(["editor", "import", "editor"]);
      const echoed = theCreatedShape(current);
      expect(echoed).not.toBe(created);
      expect(selected(current)).toEqual([echoed]);
      expect(current.labelEditing.getActiveEdit()?.elementId).toBe(echoed.id);
      pressKey(typeInto("Teapot"), "Enter");
      expect(current.changes()).toBe(2);
      expect(modeler.exportText()).toContain("component Teapot [");
      expectTheActionFinishedCleanly(current);
    });
  });

  describe("an import from the change listener of a name editor's save", () => {
    test("with Enter runs once the save has returned: the renamed element keeps the selection, its context pad and the canvas the focus", async () => {
      const current = await session();
      const { modeler, diagram, svg } = current;
      const echo = echoFirstChange(current);
      const kettle = gesturesOf(modeler).shapeNamed("Kettle");
      const field = typeName(current, "Kettle", "Teapot");

      pressKey(field, "Enter");
      expect(current.changes()).toBe(1);
      expect(echo.reimport()).toBeDefined();
      expect(onTheMap(current, kettle)).toBe(true);
      await expect(echo.reimport()).resolves.toBeDefined();
      await nextFrame();

      expect(modeler.exportText()).toBe(MAP.replaceAll("Kettle", "Teapot"));
      const teapot = gesturesOf(modeler).shapeNamed("Teapot");
      expect(teapot).not.toBe(kettle);
      expect(selected(current)).toEqual([teapot]);
      expect(
        diagram.get<ContextPad>("contextPad").isOpen(teapot as unknown as DiagramElement),
      ).toBe(true);
      expect(document.activeElement).toBe(svg);
      expect(current.labelEditing.getActiveEdit()).toBeNull();
      expect(current.changes()).toBe(1);
      expectTheActionFinishedCleanly(current);
    });

    test("on blur keeps the saved name and the selection", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      const field = typeName(current, "Kettle", "Teapot");

      field.blur();
      expect(current.changes()).toBe(1);
      await expect(echo.reimport()).resolves.toBeDefined();

      expect(modeler.exportText()).toBe(MAP.replaceAll("Kettle", "Teapot"));
      expect(modeler.elements.selection()).toEqual(["cmp_teapot"]);
      expect(current.labelEditing.getActiveEdit()).toBeNull();
      expect(current.changes()).toBe(1);
      expectTheActionFinishedCleanly(current);
    });

    test("of a link's annotation with Enter keeps the annotation", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      const link = registryOf(current).find(isWardleyConnection);
      if (!link) throw new Error("the map has no link");
      mouse(
        gesturesOf(modeler).graphicsOf(link.id),
        "dblclick",
        centreOf(gesturesOf(modeler).graphicsOf(link.id)),
      );

      pressKey(typeInto("heats"), "Enter");
      expect(current.changes()).toBe(1);
      await expect(echo.reimport()).resolves.toBeDefined();

      expect(modeler.exportText()).toContain("Kettle -> Water; heats\n");
      expect(current.labelEditing.getActiveEdit()).toBeNull();
      expect(current.changes()).toBe(1);
      expectTheActionFinishedCleanly(current);
    });
  });

  /** Presses `target` at `from` and leaves the pointer there, as the press's own handler does. */
  function press(target: EventTarget, from: Point): void {
    mouse(target, "mousedown", from);
  }

  /** Moves the pointer past the drag threshold, 60 px right of `from`, and releases it there. */
  function dragOnAndRelease(
    current: Session,
    from: Point,
    releaseOn: EventTarget = document,
  ): void {
    gesturesOf(current.modeler).enterCanvas();
    mouse(document, "mousemove", { x: from.x + 20, y: from.y });
    mouse(document, "mousemove", { x: from.x + 60, y: from.y });
    mouse(releaseOn, "mouseup", { x: from.x + 60, y: from.y });
  }

  const RENAMED = MAP.replaceAll("Kettle", "Teapot");

  describe("an import from the change listener of the save a press makes", () => {
    test("on another component runs once the press has been handled, and ends the move the press started", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      const water = gesturesOf(modeler).shapeNamed("Water");
      const from = middleOf(current, water);
      typeName(current, "Kettle", "Teapot");

      press(gesturesOf(modeler).graphicsOf(water.id), from);
      expect(current.changes()).toBe(1);
      expect(echo.reimport()).toBeDefined();
      expect(onTheMap(current, water)).toBe(true);
      await expect(echo.reimport()).resolves.toBeDefined();
      dragOnAndRelease(current, from);

      expect(modeler.exportText()).toBe(RENAMED);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([]);
      expectTheActionFinishedCleanly(current);

      const echoed = gesturesOf(modeler).shapeNamed("Water");
      press(gesturesOf(modeler).graphicsOf(echoed.id), from);
      dragOnAndRelease(current, from, current.svg);
      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(3);
      expect(linesOf(modeler.exportText(), "component Water [")).not.toEqual([
        "component Water [0.3, 0.3]",
      ]);
    });

    test("with a pointer click on a palette entry runs after the click, and ends the create the click started", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      typeName(current, "Kettle", "Teapot");

      clickEntry(gesturesOf(modeler).paletteEntry("create.component"));
      expect(current.changes()).toBe(1);
      expect(echo.reimport()).toBeDefined();
      expect(modeler.interaction.active()).toBe(true);
      await expect(echo.reimport()).resolves.toBeDefined();
      expect(modeler.interaction.active()).toBe(false);
      const place = gridPoint(current, 0.35, 0.75);
      dragOnAndRelease(current, place, current.svg);
      await nextTask();

      expect(modeler.exportText()).toBe(RENAMED);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([true, false]);
      expect(current.labelEditing.getActiveEdit()).toBeNull();
      expectTheActionFinishedCleanly(current);

      clickEntry(gesturesOf(modeler).paletteEntry("create.component"));
      dragOnAndRelease(current, place, current.svg);
      await nextTask();
      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(3);
      expect(linesOf(modeler.exportText(), "component ")).toHaveLength(4);
      expect(current.labelEditing.getActiveEdit()?.elementId).toBe(
        gesturesOf(modeler).shapeNamed("Component").id,
      );
    });

    test("on a component's label runs once the press has been handled, and ends the label drag", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      const water = gesturesOf(modeler).shapeNamed("Water");
      const label = gesturesOf(modeler).graphicsOf(water.id).querySelector(".wardley-label-handle");
      if (!label) throw new Error("Water has no label handle");
      const rect = label.getBoundingClientRect();
      const from = { x: rect.left + 4, y: rect.top + rect.height / 2 };
      typeName(current, "Kettle", "Teapot");

      press(label, from);
      expect(current.changes()).toBe(1);
      expect(onTheMap(current, water)).toBe(true);
      await expect(echo.reimport()).resolves.toBeDefined();
      dragOnAndRelease(current, from);

      expect(modeler.exportText()).toBe(RENAMED);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([]);
      expectTheActionFinishedCleanly(current);
    });

    test("on a component's evolve target runs once the press has been handled, and ends its drag", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      const cup = gesturesOf(modeler).shapeNamed("Cup");
      const handle = gesturesOf(modeler).graphicsOf(cup.id).querySelector(".wardley-evolve-handle");
      if (!handle) throw new Error("Cup has no evolve target");
      const from = centreOf(handle);
      typeName(current, "Kettle", "Teapot");

      press(handle, from);
      expect(current.changes()).toBe(1);
      expect(onTheMap(current, cup)).toBe(true);
      await expect(echo.reimport()).resolves.toBeDefined();
      dragOnAndRelease(current, from);

      expect(modeler.exportText()).toBe(RENAMED);
      expect(current.changes()).toBe(1);
      expect(current.delivered).toEqual([]);
      expectTheActionFinishedCleanly(current);
    });
  });

  function commandStackOf(current: Session): CommandStack {
    return current.diagram.get<CommandStack>("commandStack");
  }

  /** A host that imports `text` from the first selection change it hears of. */
  function importOnFirstSelection(
    current: Session,
    text: string,
  ): () => Promise<ImportResult> | undefined {
    let reimport: Promise<ImportResult> | undefined;
    current.modeler.elements.onSelection(() => {
      reimport ??= current.modeler.importText(text);
    });
    return () => reimport;
  }

  /** Lets the setup's own commands finish, so that only the command under test can hold the import. */
  async function untilNoActionRuns(current: Session): Promise<void> {
    await nextTask();
    const interaction = current.diagram.get<WardleyInteraction>("wardleyInteraction");
    expect(interaction.afterUserAction()).toBeUndefined();
  }

  /** The history was cleared by the import and still records: one undo, then nothing to undo. */
  function expectAFreshHistory(current: Session, imported: string): void {
    expectTheNextEditReported(current);
    const commandStack = commandStackOf(current);
    commandStack.undo();
    expect(current.modeler.exportText()).toBe(imported);
    expect(commandStack.canUndo()).toBe(false);
  }

  describe("an import from a listener a command calls while it runs waits until the command has returned", () => {
    test("a delete of a selected component, whose removal deselects it", async () => {
      const current = await session();
      const { modeler, svg } = current;
      const water = gesturesOf(modeler).shapeNamed("Water");
      select(current, water);
      const reimport = importOnFirstSelection(current, PEER_MAP);

      svg.focus();
      pressKey(svg, "Delete");
      expect(reimport()).toBeDefined();
      expect(modeler.exportText()).not.toContain("component Water [");
      await expect(reimport()).resolves.toBeDefined();

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(1);
      expect(modeler.exportText()).toBe(PEER_MAP);
      expectAFreshHistory(current, PEER_MAP);
    });

    test("an undo of a create, which deselects the component it removes", async () => {
      const current = await session();
      const { modeler } = current;
      const entry = gesturesOf(modeler).paletteEntry("create.component");
      entry.focus();
      pressKey(entry, "Enter");
      current.labelEditing.cancel();
      expect(selected(current)).toEqual([theCreatedShape(current)]);
      await untilNoActionRuns(current);
      const reimport = importOnFirstSelection(current, PEER_MAP);

      commandStackOf(current).undo();
      expect(reimport()).toBeDefined();
      expect(modeler.exportText()).toBe(MAP);
      await expect(reimport()).resolves.toBeDefined();

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(2);
      expect(modeler.exportText()).toBe(PEER_MAP);
      expectAFreshHistory(current, PEER_MAP);
    });

    test("a redo of a delete, which deselects the component it removes", async () => {
      const current = await session();
      const { modeler } = current;
      const commandStack = commandStackOf(current);
      current.diagram
        .get<Modeling>("modeling")
        .removeElements([gesturesOf(modeler).shapeNamed("Water") as unknown as DiagramElement]);
      commandStack.undo();
      select(current, gesturesOf(modeler).shapeNamed("Water"));
      await untilNoActionRuns(current);
      const reimport = importOnFirstSelection(current, PEER_MAP);

      commandStack.redo();
      expect(reimport()).toBeDefined();
      expect(modeler.exportText()).not.toContain("component Water [");
      await expect(reimport()).resolves.toBeDefined();

      expect(current.errors).toEqual([]);
      expect(current.changes()).toBe(3);
      expect(modeler.exportText()).toBe(PEER_MAP);
      expectAFreshHistory(current, PEER_MAP);
    });
  });

  /** The session's map with a region to resize. */
  const DRAG_MAP = MAP.replace(
    "evolve Cup 0.6",
    "pioneers [0.98, 0.05, 0.75, 0.3]\nevolve Cup 0.6",
  );

  const DRAG_PEER_MAP = DRAG_MAP.replace(
    "component Kettle [0.5, 0.5]",
    "component Kettle [0.55, 0.45]",
  );

  interface DragSteps {
    /** The input that makes diagram-js activate the drag, which clears the selection. */
    activate: () => void;
    /** Moves the pointer on to where the drop would apply, and releases it there. */
    release: () => void;
  }

  /** Moves the pointer 60 px right of `from` and releases it on the canvas there. */
  function releaseRightOf(current: Session, from: Point): () => void {
    return () => {
      const to = { x: from.x + 60, y: from.y };
      mouse(document, "mousemove", to);
      mouse(current.svg, "mouseup", to);
    };
  }

  /** Presses `target` at `from` and moves the pointer 20 px right, past the drag threshold. */
  function pressAndPassTheThreshold(current: Session, target: EventTarget, from: Point): void {
    press(target, from);
    gesturesOf(current.modeler).enterCanvas();
    mouse(document, "mousemove", { x: from.x + 20, y: from.y });
  }

  /** A click on a context pad entry, then a move of the pointer onto the canvas. */
  async function startFromTheContextPad(
    current: Session,
    name: string,
    action: string,
  ): Promise<DragSteps> {
    const entry = await contextPadEntry(current, name, action);
    const from = centreOf(entry);
    return {
      activate: () => {
        mouse(entry, "click", from, { detail: 1 });
        gesturesOf(current.modeler).enterCanvas();
        mouse(document, "mousemove", { x: from.x + 20, y: from.y + 20 });
      },
      release: releaseRightOf(current, { x: from.x + 20, y: from.y + 20 }),
    };
  }

  /** A key on the canvas, with the pointer over it, that starts a drag at the pointer. */
  function startWithAKey(current: Session, key: string, at: Point): DragSteps {
    mouse(current.svg, "mousemove", at);
    return {
      activate: () => {
        current.svg.focus();
        pressKey(current.svg, key);
      },
      release: releaseRightOf(current, at),
    };
  }

  // Each starts while an element is selected: diagram-js's Dragging.move fires the drag's start,
  // clears the selection and goes on with the drag.
  const DRAGS_THAT_CLEAR_THE_SELECTION: ReadonlyArray<
    readonly [string, (current: Session) => Promise<DragSteps>]
  > = [
    [
      "a move of a component past the drag threshold",
      async (current) => {
        select(current, gesturesOf(current.modeler).shapeNamed("Kettle"));
        const water = gesturesOf(current.modeler).shapeNamed("Water");
        const from = middleOf(current, water);
        return {
          activate: () =>
            pressAndPassTheThreshold(
              current,
              gesturesOf(current.modeler).graphicsOf(water.id),
              from,
            ),
          release: releaseRightOf(current, { x: from.x + 20, y: from.y }),
        };
      },
    ],
    [
      "a resize of a region",
      async (current) => {
        const region = registryOf(current).find(
          (element) => isWardleyShape(element) && element.wardleyType === "attitude",
        );
        select(current, region);
        const handle = current.svg.querySelector(".djs-resizer-se .djs-resizer-hit");
        if (!handle) throw new Error("the region has no resize handle");
        const from = centreOf(handle);
        return {
          activate: () => pressAndPassTheThreshold(current, handle, from),
          release: releaseRightOf(current, { x: from.x + 20, y: from.y }),
        };
      },
    ],
    [
      "a create from the palette, which a pointer click activates at once",
      async (current) => {
        select(current, gesturesOf(current.modeler).shapeNamed("Kettle"));
        const entry = gesturesOf(current.modeler).paletteEntry("create.component");
        const place = gridPoint(current, 0.35, 0.75);
        return {
          activate: () => clickEntry(entry),
          release: () => {
            gesturesOf(current.modeler).enterCanvas();
            mouse(document, "mousemove", place);
            mouse(current.svg, "mouseup", place);
          },
        };
      },
    ],
    [
      "an append from the context pad",
      (current) => startFromTheContextPad(current, "Kettle", "append"),
    ],
    [
      "a connect from the context pad",
      (current) => startFromTheContextPad(current, "Kettle", "connect"),
    ],
    [
      "the evolve placement of the context pad",
      (current) => startFromTheContextPad(current, "Kettle", "evolve"),
    ],
    [
      "a create the quick-create key C starts at the pointer",
      async (current) => {
        select(current, gesturesOf(current.modeler).shapeNamed("Kettle"));
        return startWithAKey(current, "c", gridPoint(current, 0.35, 0.75));
      },
    ],
    [
      "a connect the key A starts from the selected component",
      async (current) => {
        select(current, gesturesOf(current.modeler).shapeNamed("Cup"));
        return startWithAKey(current, "a", gridPoint(current, 0.35, 0.75));
      },
    ],
  ];

  describe("an import from the selection listener at a drag's start (#336)", () => {
    test.each(DRAGS_THAT_CLEAR_THE_SELECTION)(
      "%s: runs once diagram-js has activated the drag, then ends it",
      async (_, start) => {
        const current = await session(DRAG_MAP);
        const { modeler } = current;
        const steps = await start(current);
        const reimport = importOnFirstSelection(current, DRAG_PEER_MAP);

        steps.activate();
        expect(reimport()).toBeDefined();
        expect(current.errors).toEqual([]);
        expect(modeler.interaction.active()).toBe(true);
        expect(current.log).not.toContain("import");
        await expect(reimport()).resolves.toBeDefined();
        expect(modeler.exportText()).toBe(DRAG_PEER_MAP);
        expect(modeler.interaction.active()).toBe(false);

        steps.release();
        await nextTask();
        expect(current.changes()).toBe(0);
        expect(modeler.exportText()).toBe(DRAG_PEER_MAP);
        expect(current.delivered).toEqual([true, false]);
        expect(current.labelEditing.getActiveEdit()).toBeNull();
        expectTheActionFinishedCleanly(current);
      },
    );
  });

  /** The drag the table names `what`. */
  function dragNamed(what: string): (current: Session) => Promise<DragSteps> {
    const found = DRAGS_THAT_CLEAR_THE_SELECTION.find(([name]) => name === what);
    if (!found) throw new Error(`no drag ${what}`);
    return found[1];
  }

  /**
   * Read before the destroy, which takes the canvas the pointer reads: once the input's handler has
   * returned, the modeler is destroyed, no error reached the window, the drag and the canvas are
   * gone, a move and a release on the page run no command, and the modeler keeps its text.
   */
  function destroyedCleanly(current: Session): () => Promise<void> {
    const dragging = current.diagram.get<Dragging>("dragging");
    let commands = 0;
    current.diagram.get<EventBus>("eventBus").on("commandStack.changed", () => (commands += 1));
    const box = current.svg.getBoundingClientRect();
    const free = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    return async () => {
      await nextTask();
      expect(current.errors).toEqual([]);
      expect(dragging.context()).toBeNull();
      expect(current.svg.isConnected).toBe(false);
      mouse(document, "mousemove", free);
      mouse(document, "mouseup", free);
      await nextTask();
      expect(current.errors).toEqual([]);
      expect(commands).toBe(0);
      expect(current.modeler.interaction.active()).toBe(false);
      expect(current.modeler.exportText()).toBe(DRAG_MAP);
    };
  }

  describe("a destroy from a listener at a drag's start throws nothing, and nothing reaches the host afterwards (#346)", () => {
    test.each(DRAGS_THAT_CLEAR_THE_SELECTION)(
      "%s, from the selection listener: the listener hears nothing more",
      async (_, start) => {
        const current = await session(DRAG_MAP);
        const steps = await start(current);
        const expectDestroyedCleanly = destroyedCleanly(current);
        const heard: string[][] = [];
        current.modeler.elements.onSelection((ids) => {
          heard.push(ids);
          current.modeler.destroy();
        });

        steps.activate();
        expect(heard).toEqual([[]]);
        await expectDestroyedCleanly();
        expect(heard).toEqual([[]]);
        expect(current.delivered).toEqual([]);
      },
    );

    test.each([
      "a move of a component past the drag threshold",
      "a create from the palette, which a pointer click activates at once",
    ])("%s, from the interaction listener: no later listener hears of it", async (what) => {
      const current = await session(DRAG_MAP);
      const steps = await dragNamed(what)(current);
      const expectDestroyedCleanly = destroyedCleanly(current);
      const later: boolean[] = [];
      current.modeler.interaction.onChange(() => current.modeler.destroy());
      current.modeler.interaction.onChange((active) => later.push(active));

      steps.activate();
      await expectDestroyedCleanly();
      expect(current.delivered).toEqual([true]);
      expect(later).toEqual([]);
    });
  });

  describe("waiting imports", () => {
    test("an import called in the task of a command waits until that task has returned", async () => {
      const current = await session();
      const { modeler, diagram } = current;
      const kettle = gesturesOf(modeler).shapeNamed("Kettle");
      diagram.get<Modeling>("modeling").moveElements([kettle as unknown as Shape], { x: 12, y: 0 });

      const imported = modeler.importText(PEER_MAP);
      expect(onTheMap(current, kettle)).toBe(true);
      await imported;
      expect(modeler.exportText()).toBe(PEER_MAP);
    });

    test("keep their call order: one called right after an action's wait has ended imports after the waiting one", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      pressKey(typeName(current, "Kettle", "Teapot"), "Enter");
      expect(echo.reimport()).toBeDefined();

      await Promise.resolve();
      const peer = modeler.importText(PEER_MAP);
      await Promise.all([echo.reimport(), peer]);

      expect(current.log.filter((entry) => entry === "import")).toHaveLength(2);
      expect(modeler.exportText()).toBe(PEER_MAP);
      expect(current.errors).toEqual([]);
    });

    test("reject when the modeler is destroyed before the action has finished", async () => {
      const current = await session();
      const { modeler } = current;
      const echo = echoFirstChange(current);
      pressKey(typeName(current, "Kettle", "Teapot"), "Enter");
      expect(echo.reimport()).toBeDefined();
      modeler.destroy();

      await expect(echo.reimport()).rejects.toThrow("The modeler was destroyed.");
      expect(current.errors).toEqual([]);
    });
  });
});
