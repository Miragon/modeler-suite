import { afterEach, describe, expect, it, beforeEach, vi } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Connection, Element, Shape } from "diagram-js/lib/model/Types";
import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeValueChainModeler,
  type CollaborativeValueChainOptions,
  type VcElementFactory,
  type VcLabelEditingProvider,
  type VcModeling,
  type VcShape,
} from "../../src/index.js";
import "../../src/assets/value-chain.css";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import ORDER_TO_CASH from "./fixtures/order-to-cash.vc.json?raw";
import ORDER_TO_CASH_FOREIGN from "./fixtures/order-to-cash.foreign.vc.json?raw";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { parseDocumentJSON, serializeDocument } from "@miragon/value-chain-schema-model";
import { CanvasPointer, FREE_SPOT, type Point, type GestureKind } from "./support/pointer.js";

describe("the collaborative modeler", () => {
  const PORTER = valueChainNotation.exampleText;

  const mounted: CollaborativeValueChainModeler[] = [];

  function mount(
    kind: "editor" | "viewer" = "editor",
    options: CollaborativeValueChainOptions = {},
  ): CollaborativeValueChainModeler {
    const modeler =
      kind === "editor" ? createCollaborativeModeler(options) : createCollaborativeViewer(options);
    modeler.attachTo(attachedHost());
    mounted.push(modeler);
    return modeler;
  }

  afterEach(() => {
    for (const modeler of mounted.splice(0)) modeler.destroy();
  });

  function changes(modeler: CollaborativeValueChainModeler): { count: number } {
    const counter = { count: 0 };
    modeler.onContentChanged(() => (counter.count += 1));
    return counter;
  }

  function shape(modeler: CollaborativeValueChainModeler, id: string): VcShape {
    return modeler.diagram.get<ElementRegistry>("elementRegistry").get(id) as VcShape;
  }

  function nextTask(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  interface DocumentGeometry {
    elements: Array<{ bounds: { x: number; y: number; width: number; height: number } }>;
    connections: Array<{ waypoints: Array<{ x: number; y: number }> }>;
  }

  /** The box around every element's bounds and every waypoint, read from the document itself. */
  function documentBox(text: string): { x: number; y: number; width: number; height: number } {
    const { elements, connections } = JSON.parse(text) as DocumentGeometry;
    const corners = [
      ...elements.flatMap(({ bounds }) => [
        { x: bounds.x, y: bounds.y },
        { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      ]),
      ...connections.flatMap((connection) => connection.waypoints),
    ];
    const left = Math.min(...corners.map((corner) => corner.x));
    const top = Math.min(...corners.map((corner) => corner.y));
    const right = Math.max(...corners.map((corner) => corner.x));
    const bottom = Math.max(...corners.map((corner) => corner.y));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  describe("createCollaborativeModeler", () => {
    it("declares the value-chain notation, editable for the modeler, read-only for the viewer", () => {
      expect(mount().meta).toMatchObject({ notation: valueChainNotation.id, editable: true });
      expect(mount("viewer").meta).toMatchObject({ notation: "value-chain", editable: false });
    });

    it("opens a blank text as an empty diagram at 100%", async () => {
      const modeler = mount();
      await modeler.importText(" \n");
      expect(JSON.parse(modeler.exportText())).toMatchObject({
        meta: { name: "New value chain" },
        elements: [],
        connections: [],
      });
      expect(modeler.diagram.get<Canvas>("canvas").zoom()).toBe(1);
    });

    it("imports silently, also over an undo history", async () => {
      const modeler = mount();
      const counter = changes(modeler);
      await modeler.importText(PORTER);
      modeler.diagram
        .get<VcModeling>("vcModeling")
        .updateLabel(shape(modeler, "step-service"), "Care");
      expect(counter.count).toBe(1);
      await modeler.importText(ORDER_TO_CASH);
      await nextTask();
      expect(counter.count).toBe(1);
      expect(modeler.exportText()).toBe(ORDER_TO_CASH);
    });

    it("writes unknown keys back after the canvas edited their elements", async () => {
      const modeler = mount();
      await modeler.importText(ORDER_TO_CASH_FOREIGN);
      const diagram = modeler.diagram;
      diagram.get<VcModeling>("vcModeling").updateLabel(shape(modeler, "step-order"), "Orders");
      diagram.get<Modeling>("modeling").moveShape(shape(modeler, "step-order") as Shape, {
        x: 20,
        y: 0,
      });

      const exported = JSON.parse(modeler.exportText()) as {
        "x-vendor": string;
        meta: Record<string, string>;
        elements: Array<Record<string, unknown>>;
        connections: Array<Record<string, unknown>>;
      };
      expect(exported["x-vendor"]).toBe("keep-me-document");
      expect(exported.meta).toEqual({ name: "Order to Cash", "x-vendor": "keep-me-meta" });
      expect(exported.elements.find((element) => element["id"] === "step-order")).toMatchObject({
        name: "Orders",
        "x-vendor": "keep-me-element",
      });
      expect(exported.connections.find((connection) => connection["id"] === "seq-1")).toMatchObject(
        {
          "x-vendor": { note: "keep-me-connection", weight: 1.23456789 },
        },
      );
    });

    it("rejects an id the element registry already resolves and keeps the undo history", async () => {
      const modeler = mount();
      await modeler.importText(PORTER);
      modeler.diagram
        .get<VcModeling>("vcModeling")
        .updateLabel(shape(modeler, "step-service"), "Care");
      const edited = modeler.exportText();
      const prototypeIds = ORDER_TO_CASH.replaceAll('"org-sales"', '"constructor"');
      await expect(modeler.importText(prototypeIds)).rejects.toThrow(/reserved/);
      expect(modeler.exportText()).toBe(edited);
      modeler.diagram.get<CommandStack>("commandStack").undo();
      expect(modeler.exportText()).toBe(PORTER);
    });

    it("rejects coordinates beyond the limit and fits content at the limit to a finite view", async () => {
      const modeler = mount();
      const far = (x: number) =>
        ORDER_TO_CASH.replace('"x": 600,\n        "y": 80', `"x": ${x},\n        "y": 80`);
      await expect(modeler.importText(far(2e9))).rejects.toThrow();
      await modeler.importText(far(1e9));
      const view = modeler.getViewState() as Record<string, number>;
      expect(Object.values(view).every(Number.isFinite)).toBe(true);
      expect(modeler.diagram.get<Canvas>("canvas").zoom()).toBeGreaterThan(0);
    });

    it("gives a new element a random id the export keeps, different on every instance", async () => {
      const ids: string[] = [];
      for (const modeler of [mount(), mount()]) {
        await modeler.importText(PORTER);
        const diagram = modeler.diagram;
        const created = diagram
          .get<Modeling>("modeling")
          .createShape(
            diagram.get<VcElementFactory>("vcElementFactory").createNewStep("New") as Shape,
            { x: 200, y: 600 },
            diagram.get<Canvas>("canvas").getRootElement() as Shape,
          );
        expect(created.id).toMatch(/^step_[0-9a-z]{8}$/);
        expect(modeler.exportText()).toContain(`"id": "${created.id}"`);
        ids.push(created.id);
      }
      expect(ids[0]).not.toBe(ids[1]);
    });

    it("keeps a label being typed across a re-import of the same document, uncommitted", async () => {
      const modeler = mount();
      await modeler.importText(PORTER);
      const counter = changes(modeler);
      const labelEditing = modeler.diagram.get<VcLabelEditingProvider>("vcLabelEditingProvider");
      modeler.diagram
        .get<{ activate(element: Element): boolean }>("directEditing")
        .activate(shape(modeler, "step-testing"));
      modeler.diagram.container.querySelector<HTMLElement>(
        ".djs-direct-editing-content",
      )!.innerText = "Quality";

      await modeler.importText(PORTER);
      expect(labelEditing.openEdit()).toBeUndefined();
      await nextTask();

      expect(labelEditing.openEdit()).toMatchObject({
        element: { id: "step-testing" },
        text: "Quality",
      });
      expect(counter.count).toBe(0);
      expect(modeler.exportText()).toBe(PORTER);
    });

    it("drops a label being typed when the import removes its element", async () => {
      const modeler = mount();
      await modeler.importText(PORTER);
      const labelEditing = modeler.diagram.get<VcLabelEditingProvider>("vcLabelEditingProvider");
      modeler.diagram
        .get<{ activate(element: Element): boolean }>("directEditing")
        .activate(shape(modeler, "step-testing"));

      await modeler.importText(ORDER_TO_CASH);
      await nextTask();

      expect(labelEditing.openEdit()).toBeUndefined();
      expect(modeler.exportText()).toBe(ORDER_TO_CASH);
    });

    it("keeps a label being typed open across a host's view change, over its element", async () => {
      const modeler = mount();
      await modeler.importText(PORTER);
      const counter = changes(modeler);
      const labelEditing = modeler.diagram.get<VcLabelEditingProvider>("vcLabelEditingProvider");
      modeler.diagram
        .get<{ activate(element: Element): boolean }>("directEditing")
        .activate(shape(modeler, "step-testing"));
      const content = modeler.diagram.container.querySelector<HTMLElement>(
        ".djs-direct-editing-content",
      )!;
      content.innerText = "Quality";
      const fontSizeBefore = content.style.fontSize;

      modeler.setViewState({ x: 120, y: 80, width: 640, height: 480 });
      modeler.diagram.get<Canvas>("canvas").zoom(1.5);

      expect(labelEditing.openEdit()).toMatchObject({
        element: { id: "step-testing" },
        text: "Quality",
      });
      expect(counter.count).toBe(0);
      expect(modeler.exportText()).toBe(PORTER);
      const box = content.parentElement!.getBoundingClientRect();
      const element = modeler.diagram.container
        .querySelector('[data-element-id="step-testing"]')!
        .getBoundingClientRect();
      expect(box.x + box.width / 2).toBeCloseTo(element.x + element.width / 2, 0);
      expect(box.y + box.height / 2).toBeCloseTo(element.y + element.height / 2, 0);
      expect(content.style.fontSize).not.toBe(fontSizeBefore);

      content.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          keyCode: 13,
          bubbles: true,
          cancelable: true,
        }),
      );
      expect(counter.count).toBe(1);
      expect(shape(modeler, "step-testing").vcLabel).toBe("Quality");
    });

    it("reports the live box of every listed element, none for a connection or an unknown id", async () => {
      const modeler = mount();
      await modeler.importText(ORDER_TO_CASH);
      const step = shape(modeler, "step-order");
      expect(modeler.elements.bounds("step-order")).toEqual({
        x: step.x,
        y: step.y,
        width: step.width,
        height: step.height,
      });
      modeler.diagram.get<Modeling>("modeling").moveShape(step, { x: 30, y: -10 });
      expect(modeler.elements.bounds("step-order")).toMatchObject({ x: step.x, y: step.y });
      expect(modeler.elements.bounds("seq-1")).toBeUndefined();
      expect(modeler.elements.bounds("missing")).toBeUndefined();
      modeler.destroy();
      expect(modeler.elements.bounds("step-order")).toBeUndefined();
    });

    it("reports no content box before the first import and for an empty diagram", async () => {
      for (const modeler of [mount(), mount("viewer")]) {
        expect(modeler.contentBounds()).toBeUndefined();
        await modeler.importText("");
        expect(modeler.contentBounds()).toBeUndefined();
        await modeler.importText(PORTER);
        expect(modeler.contentBounds()).toBeDefined();
      }
    });

    it("reports the tight box of every element and connection, editor and viewer alike", async () => {
      const editor = mount();
      const viewer = mount("viewer");
      for (const modeler of [editor, viewer]) await modeler.importText(ORDER_TO_CASH);
      const expected = documentBox(ORDER_TO_CASH);
      expect(editor.contentBounds()).toEqual(expected);
      expect(viewer.contentBounds()).toEqual(expected);
    });

    it("reads the live content box, which zoom and scroll leave alone", async () => {
      const modeler = mount();
      await modeler.importText(ORDER_TO_CASH);
      const diagram = modeler.diagram;
      const modeling = diagram.get<Modeling>("modeling");
      const imported = modeler.contentBounds();

      modeler.setViewState({ x: 120, y: 80, width: 640, height: 480 });
      diagram.get<Canvas>("canvas").zoom(2.5);
      expect(modeler.contentBounds()).toEqual(imported);

      modeling.moveShape(shape(modeler, "org-finance") as Shape, { x: 400, y: 120 });
      const assignment = diagram.get<ElementRegistry>("elementRegistry").get("assign-1");
      modeling.updateWaypoints(assignment as Connection, [
        { x: 120, y: 260 },
        { x: -60, y: 280 },
        { x: 120, y: 300 },
      ]);
      const edited = modeler.contentBounds();
      expect(edited).toEqual(documentBox(modeler.exportText()));
      const finance = shape(modeler, "org-finance");
      expect(edited).toMatchObject({ x: -60 });
      expect(edited!.x + edited!.width).toBe(finance.x + finance.width);

      modeler.destroy();
      expect(modeler.contentBounds()).toBeUndefined();
    });

    it("leaves the view to the host with fitOnImport false", async () => {
      const fitted = mount();
      const hostFitted = mount("editor", { fitOnImport: false });
      const viewer = mount("viewer", { fitOnImport: false });
      const view = { x: 120, y: 80, width: 640, height: 480 };
      for (const modeler of [fitted, hostFitted, viewer]) {
        await modeler.importText(PORTER);
        modeler.setViewState(view);
      }
      const readback = hostFitted.getViewState();

      for (const modeler of [fitted, hostFitted, viewer]) await modeler.importText(ORDER_TO_CASH);

      expect(fitted.getViewState()).not.toEqual(readback);
      expect(hostFitted.getViewState()).toEqual(readback);
      expect(viewer.getViewState()).toEqual(readback);
    });

    it("survives an export and a command before the first import", async () => {
      const modeler = mount();
      expect(JSON.parse(modeler.exportText())).toMatchObject({ elements: [] });
      const diagram = modeler.diagram;
      diagram
        .get<Modeling>("modeling")
        .createShape(
          diagram.get<VcElementFactory>("vcElementFactory").createNewStep("Early") as Shape,
          { x: 100, y: 100 },
          diagram.get<Canvas>("canvas").getRootElement() as Shape,
        );
      await modeler.importText(PORTER);
      expect(modeler.exportText()).toBe(PORTER);
      expect(diagram.get<Canvas>("canvas").getRootElements()).toHaveLength(1);
    });

    it("returns the last export after destroy and refuses further imports", async () => {
      const modeler = mount();
      await modeler.importText(PORTER);
      modeler.destroy();
      expect(modeler.exportText()).toBe(PORTER);
      await expect(modeler.importText(ORDER_TO_CASH)).rejects.toThrow(/destroyed/);
    });
  });
});

describe("a destroy from a listener", () => {
  const PORTER = valueChainNotation.exampleText;

  /**
   * #380, #373: a host may destroy the modeler from any listener (#170). A destroy from the change
   * listener at a drop, a keyboard create or a paste placed with a click tore the canvas down while
   * diagram-js and the palette still selected the new step on it (`Cannot read properties of
   * undefined (reading 'length')` in `Canvas.getRootElement`), and a later change listener of the
   * same delivery was still called. The teardown now waits until the handler of the input has
   * returned, and no delivery reaches a listener after `destroy()` or after its unsubscribe.
   */

  /** An empty spot right of the fixture's steps, where a paste follows the pointer from. */
  const EMPTY_STRETCH: Point = { x: 820, y: 560 };

  let modeler: CollaborativeValueChainModeler | undefined;
  let pointer: CanvasPointer;
  let errors: unknown[] = [];

  function recordError(event: ErrorEvent): void {
    errors.push(event.error);
  }

  function recordRejection(event: PromiseRejectionEvent): void {
    errors.push(event.reason);
  }

  function editor(): CollaborativeValueChainModeler {
    if (!modeler) throw new Error("no modeler mounted");
    return modeler;
  }

  /** Every microtask has run by then, the deferred teardown included. */
  function nextTask(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  /**
   * The handler of the input that started a drag has returned: the release or the key that ends it
   * comes in a handler of its own, as it does for a user.
   */
  function handlerReturned(): Promise<void> {
    return Promise.resolve();
  }

  beforeEach(async () => {
    modeler = createCollaborativeModeler({ fitOnImport: false });
    modeler.attachTo(attachedHost(1000, 700));
    await modeler.importText(ORDER_TO_CASH);
    pointer = new CanvasPointer(modeler);
    errors = [];
    window.addEventListener("error", recordError);
    window.addEventListener("unhandledrejection", recordRejection);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    window.removeEventListener("unhandledrejection", recordRejection);
    modeler?.destroy();
    modeler = undefined;
  });

  /**
   * Read before the destroy, since reading a service afterwards would build a fresh diagram. Once
   * the input's handler has returned: no error reached the window, the drag and the canvas are gone,
   * a second destroy throws nothing, and the modeler keeps the text of the diagram it tore down: the
   * one it had at the destroy, or the one drawn by the host's call that reached the listener.
   */
  function destroyedCleanly(): (textKept: string | undefined) => Promise<void> {
    const dragging = editor().diagram.get<Dragging>("dragging");
    const svg = pointer.canvasSvg();
    return async (textKept) => {
      await nextTask();
      expect(errors).toEqual([]);
      expect(textKept).toBeDefined();
      expect(dragging.context()).toBeFalsy();
      expect(svg.isConnected).toBe(false);
      expect(() => editor().destroy()).not.toThrow();
      expect(editor().interaction.active()).toBe(false);
      expect(editor().exportText()).toBe(textKept);
    };
  }

  function stepCount(text: string): number {
    return parseDocumentJSON(text).elements.filter((element) => element.elementType === "step")
      .length;
  }

  function keydownWithCmd(key: string): void {
    pointer
      .canvasSvg()
      .dispatchEvent(
        new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }),
      );
  }

  describe("a destroy from the interaction listener when it hears the gesture end (#380)", () => {
    describe.each(["move", "create"] as const)("a %s", (kind) => {
      it.each([
        { ending: "drop", changes: 1 },
        { ending: "cancel", changes: 0 },
      ] as const)(
        "at its $ending: nothing throws and no later listener hears of it",
        async ({ ending, changes }) => {
          const expectDestroyedCleanly = destroyedCleanly();
          const before = editor().exportText();
          let textAtDestroy: string | undefined;
          editor().interaction.onChange((active) => {
            if (active) return;
            textAtDestroy = editor().exportText();
            editor().destroy();
          });
          const later: boolean[] = [];
          editor().interaction.onChange((active) => later.push(active));
          let changed = 0;
          editor().onContentChanged(() => (changed += 1));

          const gesture = new CanvasPointer(editor()).startGesture(kind);
          await handlerReturned();
          gesture[ending]();

          expect(later).toEqual([true]);
          await expectDestroyedCleanly(textAtDestroy);
          expect(later).toEqual([true]);
          expect(changed).toBe(changes);
          const created = kind === "create" ? changes : 0;
          expect(stepCount(textAtDestroy ?? "")).toBe(stepCount(before) + created);
        },
      );
    });
  });

  describe("a destroy from the change listener of a step the user made (#380, #373)", () => {
    /** Each makes one change; the change comes in the handler of the input's last step. */
    const changes = [
      {
        what: "the drop of a move",
        steps: 0,
        make: async () => {
          const gesture = new CanvasPointer(editor()).startGesture("move");
          await handlerReturned();
          gesture.drop();
        },
      },
      {
        what: "the drop of a step dragged from the palette",
        steps: 1,
        make: async () => {
          const gesture = new CanvasPointer(editor()).startGesture("create");
          await handlerReturned();
          gesture.drop();
        },
      },
      {
        what: "a click on the palette's Step, placed with a click on the canvas",
        steps: 1,
        make: async () => {
          pointer.pickFromPalette("create.step");
          await handlerReturned();
          pointer.hover(pointer.canvasSvg(), FREE_SPOT);
          pointer.release();
        },
      },
      {
        what: "the drop of a step dragged from the context pad's append",
        steps: 1,
        make: async () => {
          const entry = pointer.contextPadEntry("step-delivery", "append.step");
          entry.dispatchEvent(pointer.event("dragstart", pointer.centreOf("step-delivery")));
          await handlerReturned();
          pointer.hover(pointer.canvasSvg(), FREE_SPOT);
          pointer.release(FREE_SPOT);
        },
      },
      {
        what: "Enter or Space on the palette's Step (a click without a pointer)",
        steps: 1,
        make: () => {
          const { entry } = pointer.paletteEntry("create.step");
          entry.dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }),
          );
          return Promise.resolve();
        },
      },
      {
        what: "a paste that follows the pointer, placed with a click",
        steps: 1,
        make: async () => {
          pointer.canvasSvg().dispatchEvent(pointer.event("mousemove", EMPTY_STRETCH));
          keydownWithCmd("v");
          await handlerReturned();
          pointer.hover(pointer.canvasSvg(), FREE_SPOT);
          pointer.release();
        },
      },
    ];

    it.each(changes)(
      "$what: nothing throws, and neither a later change listener nor the selection listener hears more",
      async ({ steps, make }) => {
        const selection = editor().diagram.get<Selection>("selection");
        selection.select(pointer.shape("step-credit"));
        pointer.canvasSvg().focus();
        keydownWithCmd("c");
        selection.select(null);
        const expectDestroyedCleanly = destroyedCleanly();
        const before = editor().exportText();
        const selections: string[][] = [];
        editor().elements.onSelection((ids) => selections.push(ids));
        let textAtDestroy: string | undefined;
        let selectionsAtDestroy = -1;
        editor().onContentChanged(() => {
          textAtDestroy = editor().exportText();
          selectionsAtDestroy = selections.length;
          editor().destroy();
        });
        let later = 0;
        editor().onContentChanged(() => (later += 1));

        const making = make();
        expect(later).toBe(0);
        await making;

        await expectDestroyedCleanly(textAtDestroy);
        expect(later).toBe(0);
        expect(selections).toHaveLength(selectionsAtDestroy);
        expect(stepCount(textAtDestroy ?? "")).toBe(stepCount(before) + steps);
        expect(textAtDestroy).not.toBe(before);
      },
    );
  });

  describe("no delivery reaches a listener that an earlier listener of it unsubscribed", () => {
    it("of a change", () => {
      let unsubscribeLater: () => void = () => undefined;
      editor().onContentChanged(() => unsubscribeLater());
      let later = 0;
      unsubscribeLater = editor().onContentChanged(() => (later += 1));

      new CanvasPointer(editor()).startGesture("move").drop();

      expect(later).toBe(0);
      expect(errors).toEqual([]);
    });

    it("of the interaction", () => {
      let unsubscribeLater: () => void = () => undefined;
      editor().interaction.onChange(() => unsubscribeLater());
      const later: boolean[] = [];
      unsubscribeLater = editor().interaction.onChange((active) => later.push(active));

      new CanvasPointer(editor()).startGesture("move").cancel();

      expect(later).toEqual([]);
      expect(errors).toEqual([]);
    });

    it("of the selection", () => {
      let unsubscribeLater: () => void = () => undefined;
      editor().elements.onSelection(() => unsubscribeLater());
      const later: string[][] = [];
      unsubscribeLater = editor().elements.onSelection((ids) => later.push(ids));

      editor().elements.reveal("step-credit");

      expect(later).toEqual([]);
    });

    it("of the selection, also when the earlier listener unsubscribed itself first", () => {
      const unsubscribes: (() => void)[] = [];
      unsubscribes.push(
        editor().elements.onSelection(() => {
          for (const unsubscribe of unsubscribes) unsubscribe();
        }),
      );
      const later: string[][] = [];
      unsubscribes.push(editor().elements.onSelection((ids) => later.push(ids)));

      editor().elements.reveal("step-credit");

      expect(later).toEqual([]);
    });
  });

  it("no later selection listener hears of a selection whose first listener destroyed the modeler", async () => {
    editor().elements.reveal("step-credit");
    const expectDestroyedCleanly = destroyedCleanly();
    const text = editor().exportText();
    editor().elements.onSelection(() => editor().destroy());
    const later: string[][] = [];
    editor().elements.onSelection((ids) => later.push(ids));

    // diagram-js empties the selection as it activates the move.
    new CanvasPointer(editor()).startGesture("move");

    await expectDestroyedCleanly(text);
    expect(later).toEqual([]);
  });

  // #415: a host's own call that reaches a listener goes on with the diagram once the listener has
  // returned. `reveal` scrolls to the element after its selection listener, and an import draws the
  // diagram after it ended a held gesture and after the clear that empties the selection, so a
  // destroy() from those listeners tears the diagram down once the call has returned.
  describe("a destroy from a listener that a host's call reaches (#415)", () => {
    it.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "reveal on the $mount: it scrolls to the element first, and nothing reaches the host afterwards",
      async ({ create }) => {
        const revealHost = attachedHost(1000, 700);
        const revealing = create();
        revealing.attachTo(revealHost);
        await revealing.importText(ORDER_TO_CASH);
        const { x, y, width, height } = revealing.diagram.get<Canvas>("canvas").viewbox();
        revealing.setViewState({ x: x + 5000, y: y + 5000, width, height });
        const steps: string[] = [];
        const eventBus = revealing.diagram.get<EventBus>("eventBus");
        eventBus.on("canvas.viewbox.changing", () => steps.push("scroll"));
        eventBus.on("diagram.destroy", () => steps.push("teardown"));
        const svg = new CanvasPointer(revealing).canvasSvg();
        const text = revealing.exportText();
        revealing.elements.onSelection(() => revealing.destroy());
        const later: unknown[] = [];
        revealing.elements.onSelection((ids) => later.push(ids));
        revealing.interaction.onChange((active) => later.push(active));
        revealing.onContentChanged(() => later.push("change"));

        try {
          expect(revealing.elements.reveal("step-credit")).toBe(true);
          expect(steps).toEqual(["scroll"]);
          await nextTask();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["scroll", "teardown"]);
          expect(svg.isConnected).toBe(false);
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
      const referenceHost = attachedHost(1000, 700);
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
    function recordImportSteps(diagram: CollaborativeValueChainModeler): string[] {
      const steps: string[] = [];
      const eventBus = diagram.diagram.get<EventBus>("eventBus");
      eventBus.on("import.done", () => {
        steps.push("drawn");
      });
      eventBus.on("diagram.destroy", () => {
        steps.push("teardown");
      });
      return steps;
    }

    // Decision 3 of batch 12 on #170: the import draws on the live diagram, the teardown waits until
    // its call has returned, and its Promise rejects, as one that waits when the modeler is destroyed.
    it.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "an import on the $mount, whose clear empties the selection: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async ({ create }) => {
        const imported = await exportedAfterImporting(PORTER);
        const importHost = attachedHost(1000, 700);
        const importing = create();
        importing.attachTo(importHost);
        try {
          await importing.importText(ORDER_TO_CASH);
          importing.elements.reveal("step-credit");
          const steps = recordImportSteps(importing);
          const svg = new CanvasPointer(importing).canvasSvg();
          const heard: string[][] = [];
          importing.elements.onSelection((ids) => {
            heard.push(ids);
            importing.destroy();
          });
          const later: unknown[] = [];
          importing.elements.onSelection((ids) => later.push(ids));
          importing.interaction.onChange((active) => later.push(active));
          importing.onContentChanged(() => later.push("change"));

          const result = importing.importText(PORTER);

          expect(steps).toEqual(["drawn"]);
          await expect(result).rejects.toThrow("The modeler was destroyed.");
          expect(heard).toEqual([[]]);
          await nextTask();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["drawn", "teardown"]);
          expect(svg.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => importing.destroy()).not.toThrow();
          expect(importing.exportText()).toBe(imported);
        } finally {
          importHost.parentElement?.remove();
        }
      },
    );

    it.each(["move", "create"] as const)(
      "an import that ends a held %s, heard by the interaction listener: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async (kind) => {
        const imported = await exportedAfterImporting(PORTER);
        const expectDestroyedCleanly = destroyedCleanly();
        new CanvasPointer(editor()).startGesture(kind);
        await handlerReturned();
        expect(editor().interaction.active()).toBe(true);
        const steps = recordImportSteps(editor());
        const heard: boolean[] = [];
        editor().interaction.onChange((active) => {
          heard.push(active);
          editor().destroy();
        });
        const later: unknown[] = [];
        editor().interaction.onChange((active) => later.push(active));
        editor().elements.onSelection((ids) => later.push(ids));
        editor().onContentChanged(() => later.push("change"));

        const result = editor().importText(PORTER);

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

describe("the interaction surface", () => {
  /**
   * Contract 1.5 `interaction` (`packages/api/README.md`, "Cases for the 1.5 surfaces"): `active()`
   * from a gesture's start until its drop or cancel, `onChange` once each way. A paste that follows
   * the pointer is one (#286); an armed palette tool and a pan are none (#170).
   */

  const PEER_EDIT = (() => {
    const document = parseDocumentJSON(ORDER_TO_CASH);
    return serializeDocument({
      ...document,
      elements: document.elements.map((element) =>
        element.id === "step-invoice"
          ? { ...element, bounds: { ...element.bounds, x: element.bounds.x + 40 } }
          : element,
      ),
    });
  })();

  let modeler: CollaborativeValueChainModeler | undefined;
  let pointer: CanvasPointer;
  let calls: boolean[] = [];
  let errors: unknown[] = [];

  function recordError(event: ErrorEvent): void {
    errors.push(event.error);
  }

  function editor(): CollaborativeValueChainModeler {
    if (!modeler) throw new Error("no modeler mounted");
    return modeler;
  }

  function active(): boolean {
    return editor().interaction.active();
  }

  function dragPrefix(): string | undefined {
    const context = editor().diagram.get<Dragging>("dragging").context() as {
      prefix: string;
    } | null;
    return context?.prefix;
  }

  beforeEach(async () => {
    modeler = createCollaborativeModeler({ fitOnImport: false });
    modeler.attachTo(attachedHost(1000, 700));
    await modeler.importText(ORDER_TO_CASH);
    pointer = new CanvasPointer(modeler);
    calls = [];
    errors = [];
    modeler.interaction.onChange((value) => calls.push(value));
    window.addEventListener("error", recordError);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    modeler?.destroy();
    modeler = undefined;
    expect(errors).toEqual([]);
  });

  describe("interaction: active() follows every gesture", () => {
    it("is false before the first import, before attachTo and at rest", () => {
      const fresh = createCollaborativeModeler();
      expect(fresh.interaction.active()).toBe(false);
      fresh.attachTo(attachedHost(1000, 700));
      expect(fresh.interaction.active()).toBe(false);
      fresh.destroy();
      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });

    it.each<GestureKind>(["move", "create", "createOffCanvas"])(
      "%s: true while held, false after the drop, once each way",
      (kind) => {
        const gesture = new CanvasPointer(editor()).startGesture(kind);
        expect(active()).toBe(true);
        expect(calls).toEqual([true]);

        gesture.drop();
        expect(active()).toBe(false);
        expect(calls).toEqual([true, false]);
      },
    );

    it.each<GestureKind>(["move", "create", "createOffCanvas"])(
      "%s: true while held, false after Escape, once each way",
      (kind) => {
        const gesture = new CanvasPointer(editor()).startGesture(kind);
        expect(calls).toEqual([true]);

        gesture.cancel();
        expect(active()).toBe(false);
        expect(calls).toEqual([true, false]);
        expect(dragPrefix()).toBeUndefined();
      },
    );

    it("a press that has not reached the drag threshold is no gesture yet", () => {
      const start = pointer.centreOf("step-credit");
      pointer.press(pointer.graphics("step-credit"), start);
      pointer.moveTo({ x: start.x + 2, y: start.y });
      expect(dragPrefix()).toBe("shape.move");
      expect(active()).toBe(false);

      pointer.moveTo({ x: start.x + 40, y: start.y });
      expect(active()).toBe(true);
      pointer.release();
      expect(calls).toEqual([true, false]);
    });

    it("resizing a shape by its handle", () => {
      editor().elements.reveal("step-credit");
      const handle = editor().diagram.container.querySelector(
        ".djs-resizer-step-credit.djs-resizer-se",
      );
      if (!handle) throw new Error("no resize handle");
      const corner = { x: 400, y: 140 };
      pointer.press(handle, corner);
      pointer.moveTo({ x: corner.x + 30, y: corner.y + 30 });
      expect(active()).toBe(true);

      pointer.release();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("connecting from the context pad onto another shape", () => {
      const entry = pointer.contextPadEntry("step-stock", "connect.sequence");
      const start = pointer.centreOf("step-stock");
      pointer.click(entry, start);
      pointer.moveTo({ x: start.x + 20, y: start.y });
      pointer.hover(pointer.graphics("step-delivery"), pointer.centreOf("step-delivery"));
      expect(active()).toBe(true);

      pointer.release();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("appending a step dragged out of the context pad, its preview held over the canvas", () => {
      const entry = pointer.contextPadEntry("step-delivery", "append.step");
      entry.dispatchEvent(pointer.event("dragstart", pointer.centreOf("step-delivery")));
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      expect(active()).toBe(true);

      pointer.release(FREE_SPOT);
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("a lasso with Shift and a press", () => {
      pointer.press(pointer.canvasSvg(), { x: 20, y: 60 }, { shiftKey: true });
      pointer.moveTo({ x: 300, y: 160 });
      expect(active()).toBe(true);

      pointer.release();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("a lasso that the armed lasso tool starts with its press", () => {
      new CanvasPointer(editor()).armTool();
      pointer.hover(pointer.canvasSvg(), { x: 20, y: 60 });
      expect(active()).toBe(false);

      pointer.press(pointer.canvasSvg(), { x: 20, y: 60 });
      expect(dragPrefix()).toBe("lasso");
      expect(active()).toBe(true);
      pointer.moveTo({ x: 300, y: 160 });
      pointer.release();

      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("making space, which the armed space tool starts with its press", () => {
      pointer.pickFromPalette("space-tool");
      const start = { x: 410, y: 40 };
      pointer.hover(pointer.canvasSvg(), start);
      expect(active()).toBe(false);

      pointer.press(pointer.canvasSvg(), start);
      pointer.moveTo({ x: start.x + 60, y: start.y });
      expect(active()).toBe(true);
      pointer.release();

      expect(dragPrefix()).toBe("spaceTool.selection");
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });
  });

  describe("interaction: no gesture", () => {
    it.each([
      ["lasso-tool", "lasso.selection"],
      ["hand-tool", "hand"],
      ["space-tool", "spaceTool.selection"],
      ["global-connect-tool", "global-connect"],
    ])("the %s while it only waits for its next press", (action, prefix) => {
      pointer.pickFromPalette(action);
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.moveTo({ x: FREE_SPOT.x + 40, y: FREE_SPOT.y + 40 });

      expect(dragPrefix()).toBe(prefix);
      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });

    it("a pan with the palette's hand tool", () => {
      pointer.pickFromPalette("hand-tool");
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.press(pointer.canvasSvg(), FREE_SPOT);
      pointer.moveTo({ x: FREE_SPOT.x + 60, y: FREE_SPOT.y });
      expect(dragPrefix()).toBe("hand.move");
      pointer.release();

      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });

    it("a pan with Space held", () => {
      const canvas = pointer.canvasSvg();
      canvas.focus();
      pointer.hover(canvas, FREE_SPOT);
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }),
      );
      pointer.moveTo({ x: FREE_SPOT.x + 60, y: FREE_SPOT.y });
      expect(dragPrefix()).toBe("hand.move");
      canvas.dispatchEvent(
        new KeyboardEvent("keyup", { key: " ", code: "Space", bubbles: true, cancelable: true }),
      );

      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });

    it("a pan with Ctrl or Cmd and a press", () => {
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.press(pointer.canvasSvg(), FREE_SPOT, { ctrlKey: true, metaKey: true });
      pointer.moveTo({ x: FREE_SPOT.x + 60, y: FREE_SPOT.y });
      expect(dragPrefix()).toBe("hand.move");
      pointer.release();

      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });

    it("a label being typed", () => {
      pointer
        .graphics("step-credit")
        .dispatchEvent(pointer.event("dblclick", pointer.centreOf("step-credit")));
      expect(
        editor().diagram.container.querySelector(".djs-direct-editing-content"),
      ).not.toBeNull();

      expect(active()).toBe(false);
      expect(calls).toEqual([]);
    });
  });

  describe("interaction: the listener", () => {
    it("reads the value it gets from active(), and stops with its unsubscribe", () => {
      const seen: [boolean, boolean][] = [];
      const unsubscribe = editor().interaction.onChange((value) => seen.push([value, active()]));

      new CanvasPointer(editor()).startGesture("move").drop();
      expect(seen).toEqual([
        [true, true],
        [false, false],
      ]);

      unsubscribe();
      new CanvasPointer(editor()).startGesture("move").drop();
      expect(seen).toHaveLength(2);
      expect(calls).toEqual([true, false, true, false]);
    });

    it("that throws costs the user neither the gesture nor the other listeners", () => {
      const report = vi.spyOn(globalThis, "reportError").mockImplementation(() => undefined);
      const failure = new Error("host listener failed");
      editor().interaction.onChange(() => {
        throw failure;
      });
      const later: boolean[] = [];
      editor().interaction.onChange((value) => later.push(value));
      try {
        const start = pointer.centreOf("step-credit");
        pointer.press(pointer.graphics("step-credit"), start);
        pointer.moveTo({ x: start.x + 40, y: start.y });
        expect(dragPrefix()).toBe("shape.move");
        pointer.release();

        expect(pointer.shape("step-credit").x).toBe(280);
        expect(later).toEqual([true, false]);
        expect(report).toHaveBeenCalledWith(failure);
      } finally {
        report.mockRestore();
      }
    });

    it("hears the end of a drop whose cleanup listener threw, which diagram-js then never announces", async () => {
      const eventBus = editor().diagram.get<EventBus>("eventBus");
      const failingCleanup = (): never => {
        throw new Error("cleanup failed");
      };
      eventBus.on("shape.move.cleanup", failingCleanup);
      new CanvasPointer(editor()).startGesture("move");
      expect(() =>
        editor()
          .diagram.get<Dragging>("dragging")
          .end(pointer.event("mouseup", pointer.centreOf("step-credit"))),
      ).toThrow("cleanup failed");
      eventBus.off("shape.move.cleanup", failingCleanup);
      expect(dragPrefix()).toBeUndefined();

      await Promise.resolve();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
    });

    it("that destroys the modeler leaves the later listeners uncalled and the drag ended", async () => {
      const later: boolean[] = [];
      const dragging = editor().diagram.get<Dragging>("dragging");
      let commands = 0;
      editor()
        .diagram.get<EventBus>("eventBus")
        .on("commandStack.changed", () => (commands += 1));
      editor().interaction.onChange(() => editor().destroy());
      editor().interaction.onChange((value) => later.push(value));
      const start = pointer.centreOf("step-credit");
      const end = { x: start.x + 60, y: start.y };
      const furtherMove = pointer.event("mousemove", end);
      const release = pointer.event("mouseup", end);
      pointer.press(pointer.graphics("step-credit"), start);
      pointer.moveTo({ x: start.x + 40, y: start.y });
      // The destroy came at the drag's start: it tears the diagram down once that input has returned.
      await Promise.resolve();
      expect(dragging.context()).toBeNull();
      document.dispatchEvent(furtherMove);
      document.dispatchEvent(release);

      expect(calls).toEqual([true]);
      expect(later).toEqual([]);
      expect(commands).toBe(0);
      expect(editor().interaction.active()).toBe(false);
    });

    it("unsubscribed by an earlier listener is not called in the same delivery", () => {
      const later: boolean[] = [];
      let unsubscribeLater = (): void => undefined;
      editor().interaction.onChange(() => unsubscribeLater());
      unsubscribeLater = editor().interaction.onChange((value) => later.push(value));

      new CanvasPointer(editor()).startGesture("move").drop();

      expect(later).toEqual([]);
      expect(calls).toEqual([true, false]);
    });

    it("is not called once the modeler is destroyed, also not for the gesture it ends", async () => {
      const dragging = editor().diagram.get<Dragging>("dragging");
      new CanvasPointer(editor()).startGesture("move");
      expect(calls).toEqual([true]);
      // Held past the input that started it: the destroy ends the drag at once.
      await Promise.resolve();

      editor().destroy();

      expect(dragging.context()).toBeNull();
      expect(calls).toEqual([true]);
      expect(editor().interaction.active()).toBe(false);
    });
  });

  describe("interaction: an import during a gesture", () => {
    it.each<GestureKind>(["move", "create", "createOffCanvas"])(
      "%s: the cancel reports false once before importText resolves",
      async (kind) => {
        const gesture = new CanvasPointer(editor()).startGesture(kind);
        let settled = false;
        const imported = editor()
          .importText(PEER_EDIT)
          .then(() => {
            settled = true;
          });
        expect(calls).toEqual([true, false]);
        expect(settled).toBe(false);
        expect(active()).toBe(false);

        await imported;
        gesture.drop();
        expect(calls).toEqual([true, false]);
        expect(editor().exportText()).toBe(PEER_EDIT);
      },
    );

    it("a rejected text leaves the gesture running, and active() true until the drop", async () => {
      const gesture = new CanvasPointer(editor()).startGesture("move");

      await expect(editor().importText('{ "schemaVersion": 99 }')).rejects.toThrow();
      expect(active()).toBe(true);
      expect(calls).toEqual([true]);

      gesture.drop();
      expect(calls).toEqual([true, false]);
    });

    it("a pan stays no gesture across the import", async () => {
      pointer.pickFromPalette("hand-tool");
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.press(pointer.canvasSvg(), FREE_SPOT);
      pointer.moveTo({ x: FREE_SPOT.x + 60, y: FREE_SPOT.y });

      await editor().importText(PEER_EDIT);
      expect(dragPrefix()).toBe("hand.move");
      pointer.moveTo({ x: FREE_SPOT.x + 90, y: FREE_SPOT.y });
      pointer.release();

      expect(calls).toEqual([]);
    });
  });

  describe("interaction: a paste that follows the pointer (#286)", () => {
    function pressWithCtrl(key: string): void {
      pointer
        .canvasSvg()
        .dispatchEvent(
          new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }),
        );
    }

    /** Cmd/Ctrl+C on a step, then Cmd/Ctrl+V with the pointer over the canvas. */
    function startPaste(): void {
      editor().diagram.get<Selection>("selection").select(pointer.shape("step-credit"));
      pointer.canvasSvg().focus();
      pressWithCtrl("c");
      pointer.canvasSvg().dispatchEvent(pointer.event("mousemove", FREE_SPOT));
      pressWithCtrl("v");
    }

    it("is a gesture from the key until the click places the copy", () => {
      startPaste();
      expect(dragPrefix()).toBe("create");
      expect(active()).toBe(true);
      expect(calls).toEqual([true]);

      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.release();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
      expect(editor().elements.list()).toHaveLength(9);
    });

    it("ends with Escape, without a copy", () => {
      startPaste();

      pointer.escape();
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
      expect(editor().elements.list()).toHaveLength(8);
    });

    it("ends with an import, without a change event", async () => {
      let changes = 0;
      editor().onContentChanged(() => (changes += 1));
      startPaste();

      await editor().importText(PEER_EDIT);
      expect(active()).toBe(false);
      expect(calls).toEqual([true, false]);
      pointer.release();
      expect(changes).toBe(0);
      expect(editor().exportText()).toBe(PEER_EDIT);
    });
  });

  describe("interaction: the viewer", () => {
    it("reports no gesture, a pan included", async () => {
      const viewer = createCollaborativeViewer({ fitOnImport: false });
      viewer.attachTo(attachedHost(1000, 700));
      await viewer.importText(ORDER_TO_CASH);
      const seen: boolean[] = [];
      const unsubscribe = viewer.interaction.onChange((value) => seen.push(value));
      const viewerPointer = new CanvasPointer(viewer);
      const canvas = viewer.diagram.get<Canvas>("canvas");
      const before = canvas.viewbox().x;
      const start: Point = FREE_SPOT;
      viewerPointer.press(viewerPointer.canvasSvg(), start);
      viewerPointer.moveTo({ x: start.x + 60, y: start.y });
      viewerPointer.release();

      expect(canvas.viewbox().x).not.toBe(before);
      expect(viewer.interaction.active()).toBe(false);
      expect(seen).toEqual([]);
      unsubscribe();
      viewer.destroy();
    });
  });
});
