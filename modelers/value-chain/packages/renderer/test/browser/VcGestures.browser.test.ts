import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { parseDocumentJSON, serializeDocument } from "@miragon/value-chain-schema-model";
import {
  createCollaborativeModeler,
  isVcShape,
  type CollaborativeValueChainModeler,
  type VcModeling,
  type VcLabelEditingProvider,
  type VcShape,
  type VcReadOnly,
} from "../../src/index.js";
import "../../src/assets/value-chain.css";
import ORDER_TO_CASH from "./fixtures/order-to-cash.vc.json?raw";
import { CanvasPointer, FREE_SPOT } from "./support/pointer.js";
import { userEvent } from "vitest/browser";

describe("an import cancels a gesture", () => {
  interface Point {
    x: number;
    y: number;
  }

  /** A peer's edit of the document on the canvas: one element further right, in canonical form. */
  function withElementMoved(text: string, id: string, dx: number): string {
    const document = parseDocumentJSON(text);
    return serializeDocument({
      ...document,
      elements: document.elements.map((element) =>
        element.id === id
          ? { ...element, bounds: { ...element.bounds, x: element.bounds.x + dx } }
          : element,
      ),
    });
  }

  /** A peer's deletion of an element and the connections that end at it, in canonical form. */
  function withElementRemoved(text: string, id: string): string {
    const document = parseDocumentJSON(text);
    return serializeDocument({
      ...document,
      elements: document.elements.filter((element) => element.id !== id),
      connections: document.connections.filter(
        (connection) => connection.source !== id && connection.target !== id,
      ),
    });
  }

  const PEER_EDIT = withElementMoved(ORDER_TO_CASH, "step-invoice", 40);

  let modeler: CollaborativeValueChainModeler | undefined;
  let changes = 0;
  let errors: unknown[] = [];

  function recordError(event: ErrorEvent): void {
    errors.push(event.error);
  }

  beforeEach(async () => {
    modeler = createCollaborativeModeler({ fitOnImport: false });
    modeler.attachTo(attachedHost(1000, 700));
    await modeler.importText(ORDER_TO_CASH);
    changes = 0;
    errors = [];
    modeler.onContentChanged(() => (changes += 1));
    window.addEventListener("error", recordError);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    modeler?.destroy();
    modeler = undefined;
  });

  function editor(): CollaborativeValueChainModeler {
    if (!modeler) throw new Error("no modeler mounted");
    return modeler;
  }

  function service<T>(name: string): T {
    return editor().diagram.get<T>(name);
  }

  function shape(id: string): VcShape {
    const found = service<ElementRegistry>("elementRegistry").get(id);
    if (!isVcShape(found)) throw new Error(`no shape ${id}`);
    return found;
  }

  function graphics(element: VcShape): SVGElement {
    return service<ElementRegistry>("elementRegistry").getGraphics(element);
  }

  function centreOf(id: string): Point {
    const { x, y, width, height } = shape(id);
    return { x: x + width / 2, y: y + height / 2 };
  }

  function client(point: Point): { clientX: number; clientY: number } {
    const canvas = service<Canvas>("canvas");
    const rect = canvas.getContainer().getBoundingClientRect();
    const viewbox = canvas.viewbox();
    return {
      clientX: rect.left + (point.x - viewbox.x) * viewbox.scale,
      clientY: rect.top + (point.y - viewbox.y) * viewbox.scale,
    };
  }

  function pointer(type: string, at: Point, init: MouseEventInit = {}): MouseEvent {
    return new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      ...client(at),
      ...init,
    });
  }

  function press(target: EventTarget, at: Point, init: MouseEventInit = {}): void {
    target.dispatchEvent(pointer("mousedown", at, init));
  }

  function moveTo(at: Point): void {
    document.dispatchEvent(pointer("mousemove", at));
  }

  /** What the browser fires when the pointer enters an element's graphics (diagram-js hover). */
  function hover(target: EventTarget, at: Point): void {
    target.dispatchEvent(pointer("mouseover", at));
    moveTo(at);
  }

  function release(at: Point): void {
    document.dispatchEvent(pointer("mouseup", at));
  }

  function canvasSvg(): SVGSVGElement {
    const svg = editor().diagram.container.querySelector<SVGSVGElement>(".djs-container > svg");
    if (!svg) throw new Error("the canvas has no svg");
    return svg;
  }

  /** A palette entry and its centre in diagram coordinates, where a pointer clicks it. */
  function paletteEntry(action: string): { entry: Element; at: Point } {
    const entry = editor().diagram.container.querySelector(
      `.djs-palette [data-action="${action}"]`,
    );
    if (!entry) throw new Error(`no palette entry ${action}`);
    const box = entry.getBoundingClientRect();
    const canvas = service<Canvas>("canvas");
    const rect = canvas.getContainer().getBoundingClientRect();
    const viewbox = canvas.viewbox();
    const at = {
      x: viewbox.x + (box.left + box.width / 2 - rect.left) / viewbox.scale,
      y: viewbox.y + (box.top + box.height / 2 - rect.top) / viewbox.scale,
    };
    return { entry, at };
  }

  function gestureRuns(): boolean {
    return service<Dragging>("dragging").context() !== null;
  }

  /** The prefix of the running drag: an armed palette tool waits for its next press in one too. */
  function dragPrefix(): string | undefined {
    const context = service<Dragging>("dragging").context() as { prefix: string } | null;
    return context?.prefix;
  }

  function selectedIds(): string[] {
    return service<Selection>("selection")
      .get()
      .map((element) => element.id);
  }

  /** Selected as the element the canvas now shows under that id, not one an import removed. */
  function selectsShapeOnTheCanvas(id: string): boolean {
    return service<Selection>("selection").isSelected(shape(id));
  }

  function connects(source: string, target: string): boolean {
    return parseDocumentJSON(editor().exportText()).connections.some(
      (connection) => connection.source === source && connection.target === target,
    );
  }

  /** The peer's text arrives while the gesture runs: the gesture ends there, as Escape ends it. */
  async function importPeerEditMidGesture(): Promise<void> {
    expect(gestureRuns()).toBe(true);
    await editor().importText(PEER_EDIT);
    expect(gestureRuns()).toBe(false);
  }

  function expectNothingApplied(): void {
    expect(errors).toEqual([]);
    expect(changes).toBe(0);
    expect(editor().exportText()).toBe(PEER_EDIT);
  }

  /** The history is not stuck half-way through a failed command: the next edit is one change. */
  function expectNextEditSaves(): void {
    service<VcModeling>("vcModeling").updateLabel(shape("step-credit"), "Credit limit");
    expect(changes).toBe(1);
  }

  describe("an import while a gesture runs cancels the gesture first", () => {
    it("moving a shape past the drag threshold", async () => {
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 20, y: start.y });
      moveTo({ x: start.x + 40, y: start.y });

      await importPeerEditMidGesture();
      moveTo({ x: start.x + 60, y: start.y });
      release({ x: start.x + 60, y: start.y });

      expectNothingApplied();
      expect(shape("step-credit").x).toBe(240);
      expectNextEditSaves();
    });

    it("moving a shape still inside the drag threshold", async () => {
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);

      await importPeerEditMidGesture();
      moveTo({ x: start.x + 60, y: start.y });
      release({ x: start.x + 60, y: start.y });

      expectNothingApplied();
      expectNextEditSaves();
    });

    it("resizing a shape by its handle", async () => {
      service<Selection>("selection").select(shape("step-credit"));
      const handle = editor().diagram.container.querySelector(
        ".djs-resizer-step-credit.djs-resizer-se",
      );
      if (!handle) throw new Error("no resize handle");
      const corner = { x: 400, y: 140 };
      press(handle, corner);
      moveTo({ x: corner.x + 30, y: corner.y + 30 });

      await importPeerEditMidGesture();
      moveTo({ x: corner.x + 60, y: corner.y + 60 });
      release({ x: corner.x + 60, y: corner.y + 60 });

      expectNothingApplied();
      expect(shape("step-credit").width).toBe(160);
      expectNextEditSaves();
    });

    it("connecting from the context pad onto another shape", async () => {
      service<Selection>("selection").select(shape("step-stock"));
      const entry = editor().diagram.container.querySelector(
        '.djs-context-pad [data-action="connect.sequence"]',
      );
      if (!entry) throw new Error("no connect entry in the context pad");
      const start = centreOf("step-stock");
      entry.dispatchEvent(pointer("click", start, { detail: 1 }));
      const target = centreOf("step-delivery");
      moveTo({ x: start.x + 20, y: start.y });
      hover(graphics(shape("step-delivery")), target);

      await importPeerEditMidGesture();
      hover(graphics(shape("step-delivery")), target);
      release(target);

      expectNothingApplied();
      expectNextEditSaves();
    });

    it("dragging a lasso over shapes", async () => {
      const start = { x: 20, y: 60 };
      press(canvasSvg(), start, { shiftKey: true });
      moveTo({ x: 300, y: 160 });

      await importPeerEditMidGesture();
      moveTo({ x: 640, y: 160 });
      release({ x: 640, y: 160 });

      expectNothingApplied();
      expect(service<Selection>("selection").get()).toEqual([]);
    });

    describe("creating a shape", () => {
      const freeSpot = { x: 500, y: 450 };

      function dragPreview(): Element | null {
        return editor().diagram.container.querySelector(".djs-drag-group");
      }

      it("from the palette, with its preview on the canvas", async () => {
        const { entry, at } = paletteEntry("create.step");
        entry.dispatchEvent(pointer("click", at, { detail: 1 }));
        hover(canvasSvg(), freeSpot);
        expect(dragPreview()).not.toBeNull();

        await importPeerEditMidGesture();
        expect(dragPreview()).toBeNull();
        hover(canvasSvg(), freeSpot);
        release(freeSpot);

        expectNothingApplied();
        expectNextEditSaves();
      });

      it("from the palette, with its pointer still on the palette and the preview off the canvas", async () => {
        const { entry, at } = paletteEntry("create.step");
        entry.dispatchEvent(pointer("click", at, { detail: 1 }));
        moveTo({ x: at.x, y: at.y + 8 });
        expect(dragPreview()).toBeNull();

        await importPeerEditMidGesture();
        hover(canvasSvg(), freeSpot);
        release(freeSpot);

        expectNothingApplied();
        expectNextEditSaves();
      });

      it("dragged out of the context pad as an appended step", async () => {
        service<Selection>("selection").select(shape("step-delivery"));
        const entry = editor().diagram.container.querySelector(
          '.djs-context-pad [data-action="append.step"]',
        );
        if (!entry) throw new Error("no append entry in the context pad");
        entry.dispatchEvent(pointer("dragstart", centreOf("step-delivery")));
        hover(canvasSvg(), freeSpot);

        await importPeerEditMidGesture();
        hover(canvasSvg(), freeSpot);
        release(freeSpot);

        expectNothingApplied();
        expectNextEditSaves();
      });
    });

    it("making space with the palette's space tool", async () => {
      const { entry, at } = paletteEntry("space-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      const start = { x: 410, y: 40 };
      hover(canvasSvg(), start);
      press(canvasSvg(), start);
      moveTo({ x: start.x + 30, y: start.y });
      moveTo({ x: start.x + 60, y: start.y });

      await importPeerEditMidGesture();
      moveTo({ x: start.x + 90, y: start.y });
      release({ x: start.x + 90, y: start.y });

      expectNothingApplied();
      expectNextEditSaves();
    });

    it("a press of the armed connect tool on a shape, before the pointer leaves that shape", async () => {
      const { entry, at } = paletteEntry("global-connect-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      const start = centreOf("step-stock");
      hover(graphics(shape("step-stock")), start);
      press(graphics(shape("step-stock")), start);
      // The tool's own drag ended on the press; its connect starts once the pointer leaves the shape.
      expect(gestureRuns()).toBe(false);

      await editor().importText(PEER_EDIT);
      graphics(shape("step-stock")).dispatchEvent(pointer("mouseout", start));
      const target = centreOf("step-delivery");
      hover(graphics(shape("step-delivery")), target);
      release(target);

      expect(gestureRuns()).toBe(false);
      expect(entry.classList.contains("highlighted-entry")).toBe(false);
      expectNothingApplied();
      expectNextEditSaves();
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      expect(dragPrefix()).toBe("global-connect");
      expect(entry.classList.contains("highlighted-entry")).toBe(true);
    });

    it("a lasso that the armed lasso tool started", async () => {
      const { entry, at } = paletteEntry("lasso-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      const start = { x: 20, y: 60 };
      hover(canvasSvg(), start);
      press(canvasSvg(), start);
      moveTo({ x: 300, y: 160 });
      expect(dragPrefix()).toBe("lasso");

      await importPeerEditMidGesture();
      moveTo({ x: 640, y: 160 });
      release({ x: 640, y: 160 });

      expectNothingApplied();
      expect(entry.classList.contains("highlighted-entry")).toBe(false);
      expect(service<Selection>("selection").get()).toEqual([]);
    });

    it("a connect that the armed connect tool started, once the pointer left its shape", async () => {
      const { entry, at } = paletteEntry("global-connect-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      const start = centreOf("step-stock");
      hover(graphics(shape("step-stock")), start);
      press(graphics(shape("step-stock")), start);
      graphics(shape("step-stock")).dispatchEvent(pointer("mouseout", start));
      const target = centreOf("step-delivery");
      hover(graphics(shape("step-delivery")), target);
      expect(dragPrefix()).toBe("connect");

      await importPeerEditMidGesture();
      hover(graphics(shape("step-delivery")), target);
      release(target);

      expectNothingApplied();
      expect(entry.classList.contains("highlighted-entry")).toBe(false);
      expectNextEditSaves();
    });

    describe("a palette tool that only waits for its next press stays armed", () => {
      const freeSpot = { x: 500, y: 450 };

      function arm(action: string): Element {
        const { entry, at } = paletteEntry(action);
        entry.dispatchEvent(pointer("click", at, { detail: 1 }));
        return entry;
      }

      async function importWhileArmed(entry: Element, prefix: string): Promise<void> {
        expect(dragPrefix()).toBe(prefix);
        await editor().importText(PEER_EDIT);
        expect(dragPrefix()).toBe(prefix);
        expect(entry.classList.contains("highlighted-entry")).toBe(true);
        expectNothingApplied();
      }

      it.each([
        ["lasso-tool", "lasso.selection"],
        ["hand-tool", "hand"],
        ["space-tool", "spaceTool.selection"],
        ["global-connect-tool", "global-connect"],
      ])("the %s, also before the pointer moved", async (action, prefix) => {
        await importWhileArmed(arm(action), prefix);
      });

      it("the hand tool, armed while a shape was selected, which brings it back on Escape", async () => {
        service<Selection>("selection").select(shape("step-credit"));
        const entry = arm("hand-tool");
        hover(canvasSvg(), freeSpot);
        expect(selectedIds()).toEqual([]);
        await importWhileArmed(entry, "hand");

        document.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Escape", bubbles: true, cancelable: true }),
        );

        expect(gestureRuns()).toBe(false);
        expect(selectedIds()).toEqual(["step-credit"]);
        expect(selectsShapeOnTheCanvas("step-credit")).toBe(true);
      });

      it("the lasso tool, which then selects the shapes the import drew", async () => {
        const entry = arm("lasso-tool");
        hover(canvasSvg(), freeSpot);
        await importWhileArmed(entry, "lasso.selection");

        press(canvasSvg(), { x: 20, y: 60 });
        moveTo({ x: 300, y: 160 });
        moveTo({ x: 410, y: 160 });
        release({ x: 410, y: 160 });

        const selected = service<Selection>("selection").get();
        expect(selected).toContain(shape("step-order"));
        expect(selected).toContain(shape("step-credit"));
        expect(selected).not.toContain(shape("step-delivery"));
        expect(errors).toEqual([]);
        expect(changes).toBe(0);
      });

      it("the hand tool, which then pans the view", async () => {
        const entry = arm("hand-tool");
        hover(canvasSvg(), freeSpot);
        await importWhileArmed(entry, "hand");
        const before = service<Canvas>("canvas").viewbox().x;

        press(canvasSvg(), freeSpot);
        moveTo({ x: freeSpot.x + 50, y: freeSpot.y });
        moveTo({ x: freeSpot.x + 100, y: freeSpot.y });
        release({ x: freeSpot.x + 100, y: freeSpot.y });

        expect(service<Canvas>("canvas").viewbox().x).toBeLessThan(before);
        expect(errors).toEqual([]);
        expect(changes).toBe(0);
      });

      it("the space tool, which then makes space among the shapes the import drew", async () => {
        const entry = arm("space-tool");
        hover(canvasSvg(), freeSpot);
        await importWhileArmed(entry, "spaceTool.selection");

        const start = { x: 410, y: 40 };
        press(canvasSvg(), start);
        moveTo({ x: start.x + 30, y: start.y });
        moveTo({ x: start.x + 60, y: start.y });
        release({ x: start.x + 60, y: start.y });

        const moved = shape("step-delivery").x - 420;
        expect(moved).toBeGreaterThan(0);
        expect(shape("step-invoice").x).toBe(640 + moved);
        expect(shape("step-credit").x).toBe(240);
        expect(errors).toEqual([]);
        expect(changes).toBe(1);
      });

      it("the connect tool, resting on a shape the import replaces, which then connects the shapes the import drew", async () => {
        const entry = arm("global-connect-tool");
        const start = centreOf("step-stock");
        hover(graphics(shape("step-stock")), start);
        await importWhileArmed(entry, "global-connect");

        hover(graphics(shape("step-stock")), start);
        press(graphics(shape("step-stock")), start);
        graphics(shape("step-stock")).dispatchEvent(pointer("mouseout", start));
        const target = centreOf("step-delivery");
        hover(graphics(shape("step-delivery")), target);
        release(target);

        expect(errors).toEqual([]);
        expect(changes).toBe(1);
        expect(connects("step-stock", "step-delivery")).toBe(true);
        expect(entry.classList.contains("highlighted-entry")).toBe(false);
      });

      it("the connect tool, pressed before the pointer entered the shape the import drew under it, connects nothing", async () => {
        const entry = arm("global-connect-tool");
        const start = centreOf("step-stock");
        hover(graphics(shape("step-stock")), start);
        await importWhileArmed(entry, "global-connect");

        press(graphics(shape("step-stock")), start);
        graphics(shape("step-stock")).dispatchEvent(pointer("mouseout", start));
        const target = centreOf("step-delivery");
        hover(graphics(shape("step-delivery")), target);
        release(target);

        expect(gestureRuns()).toBe(false);
        expect(entry.classList.contains("highlighted-entry")).toBe(false);
        expectNothingApplied();
        expectNextEditSaves();
      });
    });

    describe("a host that imports from its change listener, while the drop applies", () => {
      let reimport: Promise<unknown> | undefined;

      function importOnFirstChange(): void {
        reimport = undefined;
        const unsubscribe = editor().onContentChanged(() => {
          unsubscribe();
          reimport = editor().importText(PEER_EDIT);
        });
      }

      /** The import waits until the drop has ended (#248), then replaces its result. */
      async function expectImportReplacedTheDrop(): Promise<void> {
        expect(reimport).toBeDefined();
        expect(editor().exportText()).not.toBe(PEER_EDIT);
        await reimport;
        expect(errors).toEqual([]);
        expect(changes).toBe(1);
        expect(gestureRuns()).toBe(false);
        expect(editor().exportText()).toBe(PEER_EDIT);
        service<VcModeling>("vcModeling").updateLabel(shape("step-credit"), "Credit limit");
        expect(changes).toBe(2);
      }

      it("of a move", async () => {
        importOnFirstChange();
        const start = centreOf("step-credit");
        press(graphics(shape("step-credit")), start);
        moveTo({ x: start.x + 40, y: start.y });
        release({ x: start.x + 40, y: start.y });

        await expectImportReplacedTheDrop();
      });

      it("of a create from the palette", async () => {
        importOnFirstChange();
        const { entry, at } = paletteEntry("create.step");
        entry.dispatchEvent(pointer("click", at, { detail: 1 }));
        const freeSpot = { x: 500, y: 450 };
        hover(canvasSvg(), freeSpot);
        release(freeSpot);

        await expectImportReplacedTheDrop();
      });

      it("of a connect from the context pad", async () => {
        importOnFirstChange();
        service<Selection>("selection").select(shape("step-stock"));
        const entry = editor().diagram.container.querySelector(
          '.djs-context-pad [data-action="connect.sequence"]',
        );
        if (!entry) throw new Error("no connect entry in the context pad");
        const start = centreOf("step-stock");
        entry.dispatchEvent(pointer("click", start, { detail: 1 }));
        const target = centreOf("step-delivery");
        moveTo({ x: start.x + 20, y: start.y });
        hover(graphics(shape("step-delivery")), target);
        release(target);

        await expectImportReplacedTheDrop();
      });
    });

    it("a text or a document the import rejects leaves the gesture running, and its drop applies", async () => {
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 40, y: start.y });

      await expect(editor().importText('{ "schemaVersion": 99 }')).rejects.toThrow();
      const current = parseDocumentJSON(ORDER_TO_CASH);
      const duplicateIds = { ...current, elements: [...current.elements, ...current.elements] };
      expect(() => editor().diagram.importDocument(duplicateIds)).toThrow();
      expect(gestureRuns()).toBe(true);
      moveTo({ x: start.x + 60, y: start.y });
      release({ x: start.x + 60, y: start.y });

      expect(errors).toEqual([]);
      expect(changes).toBe(1);
      expect(shape("step-credit").x).toBe(300);
    });

    it("a drop that ended in a failing cleanup listener does not keep a later import from ending a gesture", async () => {
      const eventBus = service<EventBus>("eventBus");
      const failingCleanup = (): never => {
        throw new Error("cleanup failed");
      };
      eventBus.on("shape.move.cleanup", failingCleanup);
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 40, y: start.y });
      expect(() =>
        service<Dragging>("dragging").end(pointer("mouseup", { x: start.x + 40, y: start.y })),
      ).toThrow("cleanup failed");
      eventBus.off("shape.move.cleanup", failingCleanup);
      errors = [];
      changes = 0;

      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 40, y: start.y });
      await importPeerEditMidGesture();
      release({ x: start.x + 40, y: start.y });

      expectNothingApplied();
      expectNextEditSaves();
    });

    it("clearing the diagram ends the gesture as well, and the release changes nothing", () => {
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 20, y: start.y });
      moveTo({ x: start.x + 40, y: start.y });
      expect(gestureRuns()).toBe(true);

      editor().diagram.clear();
      changes = 0;
      expect(gestureRuns()).toBe(false);
      moveTo({ x: start.x + 60, y: start.y });
      release({ x: start.x + 60, y: start.y });

      expect(errors).toEqual([]);
      expect(changes).toBe(0);
      expect(editor().diagram.exportDocument().elements).toEqual([]);
    });

    it("clearing the diagram leaves an armed palette tool armed", () => {
      const { entry, at } = paletteEntry("lasso-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));

      editor().diagram.clear();

      expect(dragPrefix()).toBe("lasso.selection");
      expect(entry.classList.contains("highlighted-entry")).toBe(true);
    });
  });

  describe("a pan is no gesture: an import leaves it running", () => {
    interface ClientPoint {
      clientX: number;
      clientY: number;
    }

    const START = { x: 500, y: 450 };

    function panTo(point: ClientPoint): void {
      document.dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, cancelable: true, ...point }),
      );
    }

    function viewboxX(): number {
      return service<Canvas>("canvas").viewbox().x;
    }

    function offset(point: ClientPoint, dx: number): ClientPoint {
      return { clientX: point.clientX + dx, clientY: point.clientY };
    }

    function diagramPointUnder(point: ClientPoint): Point {
      const canvas = service<Canvas>("canvas");
      const rect = canvas.getContainer().getBoundingClientRect();
      const { x, y, scale } = canvas.viewbox();
      return {
        x: x + (point.clientX - rect.left) / scale,
        y: y + (point.clientY - rect.top) / scale,
      };
    }

    function armHandTool(): Element {
      const { entry, at } = paletteEntry("hand-tool");
      entry.dispatchEvent(pointer("click", at, { detail: 1 }));
      return entry;
    }

    function pressForPan(start: ClientPoint, init: MouseEventInit = {}): void {
      canvasSvg().dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          ...start,
          ...init,
        }),
      );
    }

    function pressWithPrimaryModifier(start: ClientPoint): void {
      pressForPan(start, { ctrlKey: true, metaKey: true });
    }

    function pointerOnCanvas(start: ClientPoint): void {
      canvasSvg().dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true, cancelable: true, ...start }),
      );
      canvasSvg().dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, cancelable: true, ...start }),
      );
    }

    function releaseAt(point: ClientPoint): void {
      document.dispatchEvent(
        new MouseEvent("mouseup", { bubbles: true, cancelable: true, button: 0, ...point }),
      );
    }

    function spaceKey(type: "keydown" | "keyup"): void {
      canvasSvg().dispatchEvent(
        new KeyboardEvent(type, { key: " ", code: "Space", bubbles: true, cancelable: true }),
      );
    }

    /** What the running pan brings back to the selection when it ends. */
    function selectionTheRunningPanHolds(): string[] {
      const pan = service<Dragging>("dragging").context() as {
        payload: { previousSelection?: Array<{ id: string }> };
      } | null;
      return pan?.payload.previousSelection?.map((element) => element.id) ?? [];
    }

    it("a pan with the palette's hand tool continues, and the tool pans again after it", async () => {
      armHandTool();
      const start = client(START);
      pointerOnCanvas(start);
      pressForPan(start);
      panTo(offset(start, 30));
      panTo(offset(start, 60));
      expect(dragPrefix()).toBe("hand.move");

      await editor().importText(PEER_EDIT);
      expect(dragPrefix()).toBe("hand.move");
      const beforeFirstPan = viewboxX();
      panTo(offset(start, 90));
      expect(viewboxX()).toBeLessThan(beforeFirstPan);
      releaseAt(offset(start, 90));
      expect(dragPrefix()).toBe("hand");

      const beforeSecondPan = viewboxX();
      pressForPan(start);
      panTo(offset(start, 30));
      panTo(offset(start, 60));
      expect(dragPrefix()).toBe("hand.move");
      expect(viewboxX()).toBeLessThan(beforeSecondPan);
      releaseAt(offset(start, 60));
      expectNothingApplied();
    });

    it("a pan with Space held continues, and ends with the key", async () => {
      canvasSvg().focus();
      const start = client(START);
      pointerOnCanvas(start);
      spaceKey("keydown");
      panTo(offset(start, 30));
      panTo(offset(start, 60));
      expect(dragPrefix()).toBe("hand.move");

      await editor().importText(PEER_EDIT);
      expect(dragPrefix()).toBe("hand.move");
      const before = viewboxX();
      panTo(offset(start, 90));
      expect(viewboxX()).toBeLessThan(before);
      spaceKey("keyup");

      expect(gestureRuns()).toBe(false);
      expectNothingApplied();
    });

    it("a pan with Ctrl or Cmd and a press continues, and ends with the release", async () => {
      const start = client(START);
      pointerOnCanvas(start);
      pressWithPrimaryModifier(start);
      panTo(offset(start, 30));
      panTo(offset(start, 60));
      expect(dragPrefix()).toBe("hand.move");

      await editor().importText(PEER_EDIT);
      expect(dragPrefix()).toBe("hand.move");
      const before = viewboxX();
      panTo(offset(start, 90));
      expect(viewboxX()).toBeLessThan(before);
      releaseAt(offset(start, 90));

      expect(gestureRuns()).toBe(false);
      expectNothingApplied();
    });

    describe("a pan that holds the selection from before it started", () => {
      beforeEach(() => {
        service<Selection>("selection").select(shape("step-credit"));
      });

      function panWithSpaceHeld(): void {
        canvasSvg().focus();
        const start = client(START);
        pointerOnCanvas(start);
        spaceKey("keydown");
        panTo(offset(start, 30));
        panTo(offset(start, 60));
      }

      function panWithPrimaryModifier(): ClientPoint {
        const start = client(START);
        pointerOnCanvas(start);
        pressWithPrimaryModifier(start);
        panTo(offset(start, 30));
        panTo(offset(start, 60));
        return offset(start, 60);
      }

      it("with Space held brings the selection back onto the shapes the import drew", async () => {
        panWithSpaceHeld();
        expect(selectionTheRunningPanHolds()).toEqual(["step-credit"]);
        expect(selectedIds()).toEqual([]);

        await editor().importText(PEER_EDIT);
        expect(dragPrefix()).toBe("hand.move");
        spaceKey("keyup");

        expect(gestureRuns()).toBe(false);
        expect(selectedIds()).toEqual(["step-credit"]);
        expect(selectsShapeOnTheCanvas("step-credit")).toBe(true);
        expectNothingApplied();
      });

      it("with Ctrl or Cmd and a press brings the selection back onto the shapes the import drew", async () => {
        const end = panWithPrimaryModifier();
        expect(selectionTheRunningPanHolds()).toEqual(["step-credit"]);
        expect(selectedIds()).toEqual([]);

        await editor().importText(PEER_EDIT);
        expect(dragPrefix()).toBe("hand.move");
        releaseAt(end);

        expect(gestureRuns()).toBe(false);
        expect(selectedIds()).toEqual(["step-credit"]);
        expect(selectsShapeOnTheCanvas("step-credit")).toBe(true);
        expectNothingApplied();
      });

      it("with Space held brings nothing back when the import removed the selected shape", async () => {
        const withoutCredit = withElementRemoved(ORDER_TO_CASH, "step-credit");
        panWithSpaceHeld();

        await editor().importText(withoutCredit);
        expect(dragPrefix()).toBe("hand.move");
        expect(selectionTheRunningPanHolds()).toEqual([]);
        spaceKey("keyup");

        expect(gestureRuns()).toBe(false);
        expect(selectedIds()).toEqual([]);
        expect(errors).toEqual([]);
        expect(changes).toBe(0);
        expect(editor().exportText()).toBe(withoutCredit);
      });

      it("with Ctrl or Cmd and a press brings back only the selected shapes the import kept", async () => {
        service<Selection>("selection").select(shape("step-stock"), true);
        const withoutCredit = withElementRemoved(ORDER_TO_CASH, "step-credit");
        const end = panWithPrimaryModifier();
        expect(selectionTheRunningPanHolds()).toEqual(["step-credit", "step-stock"]);

        await editor().importText(withoutCredit);
        expect(dragPrefix()).toBe("hand.move");
        releaseAt(end);

        expect(gestureRuns()).toBe(false);
        expect(selectedIds()).toEqual(["step-stock"]);
        expect(selectsShapeOnTheCanvas("step-stock")).toBe(true);
        expect(errors).toEqual([]);
        expect(changes).toBe(0);
        expect(editor().exportText()).toBe(withoutCredit);
      });
    });

    it("clearing the diagram leaves it running as well", () => {
      armHandTool();
      const start = client(START);
      pointerOnCanvas(start);
      pressForPan(start);
      panTo(offset(start, 30));
      panTo(offset(start, 60));

      editor().diagram.clear();
      expect(dragPrefix()).toBe("hand.move");
      const before = viewboxX();
      panTo(offset(start, 90));
      expect(viewboxX()).toBeLessThan(before);
      releaseAt(offset(start, 90));

      expect(dragPrefix()).toBe("hand");
    });

    it("goes on from a view the host sets while it runs", () => {
      armHandTool();
      const start = client(START);
      pointerOnCanvas(start);
      pressForPan(start);
      panTo(offset(start, 30));
      panTo(offset(start, 60));
      const { x, y, width, height } = service<Canvas>("canvas").viewbox();

      editor().setViewState({ x: x + 500, y: y - 300, width: width * 2, height: height * 2 });
      const changed = service<Canvas>("canvas").viewbox();
      const end = { clientX: start.clientX + 100, clientY: start.clientY + 20 };
      panTo(end);
      const panned = service<Canvas>("canvas").viewbox();

      expect(panned.x).toBeCloseTo(changed.x - 40 / changed.scale, 3);
      expect(panned.y).toBeCloseTo(changed.y - 20 / changed.scale, 3);
      releaseAt(end);
      expect(dragPrefix()).toBe("hand");
      expect(changes).toBe(0);
    });

    it("keeps the diagram under the pointer of a slow pan at a high zoom", () => {
      const { x, y, width, height } = service<Canvas>("canvas").viewbox();
      editor().setViewState({ x, y, width: width / 3, height: height / 3 });
      const zoomed = service<Canvas>("canvas").viewbox();
      const rect = service<Canvas>("canvas").getContainer().getBoundingClientRect();
      const start = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
      armHandTool();
      pointerOnCanvas(start);
      pressForPan(start);
      for (let moved = 1; moved <= 30; moved += 1) panTo(offset(start, moved));

      expect(dragPrefix()).toBe("hand.move");
      expect(Math.abs(viewboxX() - (zoomed.x - 30 / zoomed.scale))).toBeLessThanOrEqual(0.5);
      releaseAt(offset(start, 30));
    });

    it("keeps the diagram under the pointer of a pan that rests at the edge of the canvas", async () => {
      const rect = service<Canvas>("canvas").getContainer().getBoundingClientRect();
      const start = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
      const edge = { clientX: rect.right - 10, clientY: start.clientY };
      const grabbed = diagramPointUnder(start);
      armHandTool();
      pointerOnCanvas(start);
      pressForPan(start);
      for (let x = start.clientX + 20; x < edge.clientX; x += 20) {
        panTo({ clientX: x, clientY: start.clientY });
      }
      panTo(edge);
      for (let jiggle = 1; jiggle <= 5; jiggle += 1) panTo(offset(edge, jiggle % 2));
      panTo(edge);
      await new Promise((resolve) => setTimeout(resolve, 150));

      expect(Math.abs(diagramPointUnder(edge).x - grabbed.x)).toBeLessThanOrEqual(1);
      panTo(start);
      expect(dragPrefix()).toBe("hand.move");
      expect(Math.abs(diagramPointUnder(start).x - grabbed.x)).toBeLessThanOrEqual(1);
      releaseAt(start);
    });

    it("goes on from a view the host sets after a pan that a failing view listener ended", () => {
      const eventBus = service<EventBus>("eventBus");
      const failingListener = (): never => {
        eventBus.off("canvas.viewbox.changed", failingListener);
        throw new Error("view listener failed");
      };
      armHandTool();
      const start = client(START);
      pointerOnCanvas(start);
      pressForPan(start);
      panTo(offset(start, 30));
      eventBus.on("canvas.viewbox.changed", failingListener);
      expect(() =>
        service<Dragging>("dragging").move(
          new MouseEvent("mousemove", { bubbles: true, cancelable: true, ...offset(start, 60) }),
          false,
        ),
      ).toThrow("view listener failed");
      expect(dragPrefix()).toBeUndefined();

      armHandTool();
      pointerOnCanvas(start);
      pressForPan(start);
      expect(dragPrefix()).toBe("hand.move");
      const { x, y, width, height } = service<Canvas>("canvas").viewbox();
      editor().setViewState({ x: x + 500, y, width, height });
      const changed = service<Canvas>("canvas").viewbox();
      panTo(offset(start, 40));

      expect(dragPrefix()).toBe("hand.move");
      expect(viewboxX()).toBeCloseTo(changed.x - 40 / changed.scale, 3);
      releaseAt(offset(start, 40));
    });

    it("a shape moved to the edge of the canvas still scrolls the view", async () => {
      const rect = service<Canvas>("canvas").getContainer().getBoundingClientRect();
      const start = centreOf("step-credit");
      const before = viewboxX();
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 20, y: start.y });
      document.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          cancelable: true,
          clientX: rect.right - 10,
          clientY: client(start).clientY,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(dragPrefix()).toBe("shape.move");
      expect(viewboxX()).toBeGreaterThan(before);
      service<Dragging>("dragging").cancel(false);
    });

    it("a move drag next to a pan is still cancelled", async () => {
      const start = centreOf("step-credit");
      press(graphics(shape("step-credit")), start);
      moveTo({ x: start.x + 20, y: start.y });
      moveTo({ x: start.x + 40, y: start.y });
      expect(dragPrefix()).toBe("shape.move");

      await importPeerEditMidGesture();
      release({ x: start.x + 60, y: start.y });

      expectNothingApplied();
      expect(shape("step-credit").x).toBe(240);
    });

    describe("an import that fits the view", () => {
      beforeEach(async () => {
        modeler?.destroy();
        modeler = createCollaborativeModeler();
        modeler.attachTo(attachedHost(1000, 700));
        await modeler.importText(ORDER_TO_CASH);
        modeler.onContentChanged(() => (changes += 1));
        service<Canvas>("canvas").scroll({ dx: -200, dy: 0 });
      });

      it("moves a running pan on from the fitted view, not back to the view before the import", async () => {
        armHandTool();
        const start = client(START);
        pointerOnCanvas(start);
        pressForPan(start);
        panTo(offset(start, 30));
        panTo(offset(start, 60));
        expect(dragPrefix()).toBe("hand.move");
        const viewBeforeImport = viewboxX();

        await editor().importText(PEER_EDIT);
        const fittedView = viewboxX();
        expect(Math.abs(fittedView - viewBeforeImport)).toBeGreaterThan(50);
        expect(dragPrefix()).toBe("hand.move");

        panTo(offset(start, 61));
        expect(viewboxX()).toBeCloseTo(fittedView - 1, 0);
        panTo(offset(start, 91));
        expect(viewboxX()).toBeCloseTo(fittedView - 31, 0);
        releaseAt(offset(start, 91));
        expect(dragPrefix()).toBe("hand");
      });

      it("moves a running pan on from the view the host restores after the import (L5)", async () => {
        armHandTool();
        const start = client(START);
        pointerOnCanvas(start);
        pressForPan(start);
        panTo(offset(start, 30));
        panTo(offset(start, 60));
        const before = service<Canvas>("canvas").viewbox();
        const snapshot = editor().getViewState();

        await editor().importText(PEER_EDIT);
        expect(Math.abs(viewboxX() - before.x)).toBeGreaterThan(50);
        editor().setViewState(snapshot);
        const restored = service<Canvas>("canvas").viewbox();
        panTo(offset(start, 100));
        const panned = service<Canvas>("canvas").viewbox();

        expect(restored.x).toBeCloseTo(before.x, 3);
        expect(restored.y).toBeCloseTo(before.y, 3);
        expect(panned.x).toBeCloseTo(restored.x - 40 / restored.scale, 3);
        expect(panned.y).toBeCloseTo(restored.y, 3);
        releaseAt(offset(start, 100));
        expect(dragPrefix()).toBe("hand");
        expect(changes).toBe(0);
      });

      it("moves a pan that has not left its press yet on from the fitted view", async () => {
        armHandTool();
        const start = client(START);
        pointerOnCanvas(start);
        pressForPan(start);
        expect(dragPrefix()).toBe("hand.move");
        const viewBeforeImport = viewboxX();

        await editor().importText(PEER_EDIT);
        const fittedView = viewboxX();
        expect(Math.abs(fittedView - viewBeforeImport)).toBeGreaterThan(50);
        expect(dragPrefix()).toBe("hand.move");

        panTo(offset(start, 60));
        expect(viewboxX()).toBeCloseTo(fittedView - 60, 0);
        releaseAt(offset(start, 60));
        expect(dragPrefix()).toBe("hand");
      });
    });
  });

  describe("an append whose change listener imports a text opens the label editor only on a live shape", () => {
    const freeSpot = { x: 500, y: 450 };
    let reimport: Promise<unknown> | undefined;

    interface DirectEditingService {
      isActive(): boolean;
      complete(): void;
    }

    function labelEditing(): VcLabelEditingProvider {
      return service<VcLabelEditingProvider>("vcLabelEditingProvider");
    }

    function importOnFirstChange(text: () => string): void {
      reimport = undefined;
      const unsubscribe = editor().onContentChanged(() => {
        unsubscribe();
        reimport = editor().importText(text());
      });
    }

    function appendEntry(): Element {
      service<Selection>("selection").select(shape("step-delivery"));
      const entry = editor().diagram.container.querySelector(
        '.djs-context-pad [data-action="append.step"]',
      );
      if (!entry) throw new Error("no append entry in the context pad");
      return entry;
    }

    function clickAppend(): void {
      appendEntry().dispatchEvent(pointer("click", centreOf("step-delivery"), { detail: 1 }));
    }

    function dragAppend(): void {
      appendEntry().dispatchEvent(pointer("dragstart", centreOf("step-delivery")));
      hover(canvasSvg(), freeSpot);
      release(freeSpot);
    }

    /** The import has run, and a label edit it took down has had its task to reopen. */
    async function importSettled(): Promise<void> {
      expect(reimport).toBeDefined();
      await reimport;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    function elementIds(): Set<string> {
      return new Set(parseDocumentJSON(editor().exportText()).elements.map(({ id }) => id));
    }

    function expectOnlyLiveElementsSelected(): void {
      const registry = service<ElementRegistry>("elementRegistry");
      for (const selected of service<Selection>("selection").get()) {
        expect(registry.get(selected.id)).toBe(selected);
      }
    }

    const appends = [
      { how: "clicked in the context pad", append: clickAppend },
      { how: "dragged out of the context pad", append: dragAppend },
    ];

    it.each(appends)(
      "$how, replaced by a peer's text without the new step: no label editor opens",
      async ({ append }) => {
        importOnFirstChange(() => PEER_EDIT);
        append();
        await importSettled();

        expect(labelEditing().openEdit()).toBeUndefined();
        expect(service<DirectEditingService>("directEditing").isActive()).toBe(false);
        expectOnlyLiveElementsSelected();
        expect(errors).toEqual([]);
        expect(changes).toBe(1);
        expect(editor().exportText()).toBe(PEER_EDIT);
        expect(service<CommandStack>("commandStack").canUndo()).toBe(false);
      },
    );

    it.each(appends)(
      "$how, replaced by an echo of its own text: the label editor opens on the new step and names it",
      async ({ append }) => {
        const idsBefore = elementIds();
        importOnFirstChange(() => editor().exportText());
        append();
        await importSettled();

        const open = labelEditing().openEdit();
        if (!open) throw new Error("no label editor open");
        expect(idsBefore.has(open.element.id)).toBe(false);
        expect(service<ElementRegistry>("elementRegistry").get(open.element.id)).toBe(open.element);
        expectOnlyLiveElementsSelected();

        const content = editor().diagram.container.querySelector<HTMLElement>(
          ".djs-direct-editing-content",
        );
        if (!content) throw new Error("no label editor text box");
        content.innerText = "Typed label";
        service<DirectEditingService>("directEditing").complete();

        expect(errors).toEqual([]);
        expect(changes).toBe(2);
        const appended = parseDocumentJSON(editor().exportText()).elements.find(
          ({ id }) => id === open.element.id,
        );
        expect(appended?.name).toBe("Typed label");
      },
    );
  });
});

describe("an import during a drop", () => {
  /**
   * #248: a host that imports (or clears) from its change listener does so while the drop that made
   * the change is still being applied. The import waits until the drop has ended (`drag.ended` or
   * `drag.canceled`) and then runs, its promise settling after it, so no listener of the drop meets
   * a replaced diagram: diagram-js's own selection on `shape.move.end` threw on a removed shape, and
   * the label editor a dragged append opens would open on a shape the import had replaced.
   */

  /** The document without one element and the connections that touch it. */
  function withoutElement(text: string, id: string): string {
    const document = parseDocumentJSON(text);
    return serializeDocument({
      ...document,
      elements: document.elements.filter((element) => element.id !== id),
      connections: document.connections.filter(
        (connection) => connection.source !== id && connection.target !== id,
      ),
    });
  }

  /** The document with one element moved right, in canonical form. */
  function withElementMoved(text: string, id: string, dx: number): string {
    const document = parseDocumentJSON(text);
    return serializeDocument({
      ...document,
      elements: document.elements.map((element) =>
        element.id === id
          ? { ...element, bounds: { ...element.bounds, x: element.bounds.x + dx } }
          : element,
      ),
    });
  }

  const WITHOUT_CREDIT = withoutElement(ORDER_TO_CASH, "step-credit");

  let modeler: CollaborativeValueChainModeler | undefined;
  let pointer: CanvasPointer;
  let changes = 0;
  let errors: unknown[] = [];
  let dragEnds: string[] = [];

  function recordError(event: ErrorEvent): void {
    errors.push(event.error);
  }

  function editor(): CollaborativeValueChainModeler {
    if (!modeler) throw new Error("no modeler mounted");
    return modeler;
  }

  function eventBus(): EventBus {
    return editor().diagram.get<EventBus>("eventBus");
  }

  /** Calls `react` in the change listener of the first change only, as an echoing host does. */
  function onFirstChange(react: () => void): void {
    const unsubscribe = editor().onContentChanged(() => {
      unsubscribe();
      react();
    });
  }

  function moveCredit(dx = 60): void {
    const start = pointer.centreOf("step-credit");
    pointer.press(pointer.graphics("step-credit"), start);
    pointer.moveTo({ x: start.x + dx / 2, y: start.y });
    pointer.moveTo({ x: start.x + dx, y: start.y });
    pointer.release();
  }

  function expectDropEndedCleanly(): void {
    expect(errors).toEqual([]);
    expect(dragEnds).toEqual(["drag.ended"]);
  }

  beforeEach(async () => {
    modeler = createCollaborativeModeler({ fitOnImport: false });
    modeler.attachTo(attachedHost(1000, 700));
    await modeler.importText(ORDER_TO_CASH);
    pointer = new CanvasPointer(modeler);
    changes = 0;
    errors = [];
    dragEnds = [];
    modeler.onContentChanged(() => (changes += 1));
    eventBus().on(["drag.ended", "drag.canceled"], (event: { type: string }) => {
      dragEnds.push(event.type);
    });
    window.addEventListener("error", recordError);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    modeler?.destroy();
    modeler = undefined;
  });

  describe("an import from the change listener of a drop waits until the drop has ended", () => {
    it.each([
      ["another shape", "step-order"],
      ["the moved shape", "step-credit"],
    ])(
      "a move, with %s selected before the drag, whose import removes the moved shape",
      async (_, selected) => {
        editor().elements.reveal(selected);
        let reimport: Promise<unknown> | undefined;
        onFirstChange(() => {
          reimport = editor().importText(WITHOUT_CREDIT);
        });

        moveCredit();
        expectDropEndedCleanly();
        expect(pointer.shape("step-credit").x).toBe(300);

        await reimport;
        expect(editor().exportText()).toBe(WITHOUT_CREDIT);
        expect(changes).toBe(1);
        expect(errors).toEqual([]);
      },
    );

    it("a create from the palette, with a shape selected before", async () => {
      editor().elements.reveal("step-order");
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(ORDER_TO_CASH);
      });

      pointer.pickFromPalette("create.step");
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.release(FREE_SPOT);
      expectDropEndedCleanly();
      expect(editor().elements.list()).toHaveLength(
        parseDocumentJSON(ORDER_TO_CASH).elements.length + 1,
      );

      await reimport;
      expect(editor().exportText()).toBe(ORDER_TO_CASH);
      expect(changes).toBe(1);
    });

    it("an append from the context pad opens its label editor on the live step, open again after an echo import", async () => {
      const registry = editor().diagram.get<ElementRegistry>("elementRegistry");
      const labelEditing = editor().diagram.get<VcLabelEditingProvider>("vcLabelEditingProvider");
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(editor().exportText());
      });

      const entry = pointer.contextPadEntry("step-delivery", "append.step");
      entry.dispatchEvent(pointer.event("dragstart", pointer.centreOf("step-delivery")));
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.release(FREE_SPOT);
      expectDropEndedCleanly();
      const appended = labelEditing.openEdit()?.element;
      expect(appended).toBeDefined();
      expect(registry.get(appended!.id)).toBe(appended);

      await reimport;
      await new Promise((resolve) => setTimeout(resolve, 0));
      const reopened = labelEditing.openEdit()?.element;
      expect(reopened?.id).toBe(appended!.id);
      expect(registry.get(reopened!.id)).toBe(reopened);
      expect(errors).toEqual([]);
    });

    it("settles after the drop has ended and the import has run", async () => {
      const order: string[] = [];
      eventBus().on("drag.ended", () => order.push("drop ended"));
      eventBus().on("import.done", () => order.push("imported"));
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        order.push("import called");
        reimport = editor()
          .importText(WITHOUT_CREDIT)
          .then(() => order.push("settled"));
      });

      moveCredit();
      expect(order).toEqual(["import called", "drop ended"]);

      await reimport;
      expect(order).toEqual(["import called", "drop ended", "imported", "settled"]);
    });

    it("runs the imports that wait in the order they came, and one called once the drop ended waits behind them", async () => {
      const first = withElementMoved(ORDER_TO_CASH, "step-order", 10);
      const second = withElementMoved(ORDER_TO_CASH, "step-order", 20);
      const third = withElementMoved(ORDER_TO_CASH, "step-order", 30);
      const settled: string[] = [];
      const imports: Promise<unknown>[] = [];
      onFirstChange(() => {
        imports.push(
          editor()
            .importText(first)
            .then(() => settled.push("first")),
        );
        imports.push(
          editor()
            .importText(second)
            .then(() => settled.push("second")),
        );
      });
      eventBus().once("drag.ended", () => {
        imports.push(
          editor()
            .importText(third)
            .then(() => settled.push("third")),
        );
      });

      moveCredit();
      await Promise.all(imports);

      expect(settled).toEqual(["first", "second", "third"]);
      expect(editor().exportText()).toBe(third);
      expect(errors).toEqual([]);
    });

    it("a text the import rejects rejects at once, and the drop applies", async () => {
      let rejected: Promise<unknown> | undefined;
      onFirstChange(() => {
        rejected = editor().importText('{ "schemaVersion": 99 }');
      });

      moveCredit();
      expectDropEndedCleanly();

      await expect(rejected).rejects.toThrow();
      expect(pointer.shape("step-credit").x).toBe(300);
      expect(changes).toBe(1);
    });

    it("runs also when a listener threw in the drop's cleanup, which keeps diagram-js from announcing the end", async () => {
      const failingCleanup = (): never => {
        throw new Error("cleanup failed");
      };
      eventBus().on("shape.move.cleanup", failingCleanup);
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(WITHOUT_CREDIT);
      });
      const start = pointer.centreOf("step-credit");
      pointer.press(pointer.graphics("step-credit"), start);
      pointer.moveTo({ x: start.x + 60, y: start.y });
      expect(() =>
        editor()
          .diagram.get<Dragging>("dragging")
          .end(pointer.event("mouseup", { x: start.x + 60, y: start.y })),
      ).toThrow("cleanup failed");
      eventBus().off("shape.move.cleanup", failingCleanup);
      expect(dragEnds).toEqual([]);

      await reimport;
      expect(editor().exportText()).toBe(WITHOUT_CREDIT);
    });

    it("rejects when the modeler is destroyed before the drop's import ran", async () => {
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(WITHOUT_CREDIT);
      });

      moveCredit();
      editor().destroy();

      await expect(reimport).rejects.toThrow("The modeler was destroyed.");
    });

    it("leaves the interaction surface reporting the drop once each way", async () => {
      const seen: boolean[] = [];
      editor().interaction.onChange((active) => seen.push(active));
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        expect(editor().interaction.active()).toBe(true);
        reimport = editor().importText(WITHOUT_CREDIT);
      });

      moveCredit();
      await reimport;

      expect(seen).toEqual([true, false]);
      expect(editor().interaction.active()).toBe(false);
    });
  });

  describe("clear() from the change listener of a drop", () => {
    it("empties the diagram once the drop has ended, with a shape selected before the drag", async () => {
      editor().elements.reveal("step-order");
      onFirstChange(() => editor().diagram.clear());

      moveCredit();
      expectDropEndedCleanly();
      expect(pointer.shape("step-credit").x).toBe(300);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(editor().diagram.exportDocument().elements).toEqual([]);
      expect(errors).toEqual([]);
    });

    it("outside a drop empties the diagram at once", () => {
      editor().diagram.clear();
      expect(editor().diagram.exportDocument().elements).toEqual([]);
    });
  });
});

describe("an import during a user action", () => {
  /**
   * #285: a host that imports (or clears) from its change listener does so while the user's action
   * that made the change still runs. A drop waits until its drag has ended
   * (`import-during-drop.browser.test.ts`, #248); every other action that runs a command, an undo or
   * a redo waits until the handler that ran it has returned. Without that, the label editor of a
   * click append or a keyboard create opened on a shape the import had replaced and lost the name
   * typed into it, and a press on the palette that committed a label threw in diagram-js's
   * `Dragging.init`. A drag's activation waits as well (#336): an import from the selection
   * listener, which hears diagram-js empty the selection there, threw in `Dragging.move`.
   */

  let modeler: CollaborativeValueChainModeler | undefined;
  let pointer: CanvasPointer;
  let changes = 0;
  let errors: unknown[] = [];
  let dragEnds: string[] = [];

  function recordError(event: ErrorEvent): void {
    errors.push(event.error);
  }

  function editor(): CollaborativeValueChainModeler {
    if (!modeler) throw new Error("no modeler mounted");
    return modeler;
  }

  function service<T>(name: string): T {
    return editor().diagram.get<T>(name);
  }

  function eventBus(): EventBus {
    return service<EventBus>("eventBus");
  }

  /** Calls `react` in the change listener of the first change only, as an echoing host does. */
  function onFirstChange(react: () => void): void {
    const unsubscribe = editor().onContentChanged(() => {
      unsubscribe();
      react();
    });
  }

  beforeEach(async () => {
    modeler = createCollaborativeModeler({ fitOnImport: false });
    modeler.attachTo(attachedHost(1000, 700));
    await modeler.importText(ORDER_TO_CASH);
    pointer = new CanvasPointer(modeler);
    changes = 0;
    errors = [];
    dragEnds = [];
    modeler.onContentChanged(() => (changes += 1));
    eventBus().on(["drag.ended", "drag.canceled"], (event: { type: string }) => {
      dragEnds.push(event.type);
    });
    window.addEventListener("error", recordError);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    vi.restoreAllMocks();
    modeler?.destroy();
    modeler = undefined;
  });

  interface DirectEditingService {
    isActive(): boolean;
    complete(): void;
  }

  function labelEditing(): VcLabelEditingProvider {
    return service<VcLabelEditingProvider>("vcLabelEditingProvider");
  }

  function textBox(): HTMLElement {
    const content = editor().diagram.container.querySelector<HTMLElement>(
      ".djs-direct-editing-content",
    );
    if (!content) throw new Error("no label editor text box");
    return content;
  }

  /** Types into the open label editor and commits it, as Enter does. */
  function typeAndCommit(text: string): void {
    textBox().innerText = text;
    service<DirectEditingService>("directEditing").complete();
  }

  /** Opens the label editor of `id` with a double click and types into it, without a commit. */
  function startTyping(id: string, text: string): void {
    pointer
      .graphics(id)
      .dispatchEvent(pointer.event("dblclick", pointer.centreOf(id), { detail: 2 }));
    textBox().innerText = text;
  }

  /**
   * Moves the real pointer off the palette while the modeler still lives, to a spot no later test's
   * diagram covers: diagram-js's tooltip timer of a hovered entry outlives a destroyed modeler and
   * throws, and a palette drawn under a resting pointer would start one.
   */
  async function parkPointerBelowTheDiagrams(): Promise<void> {
    const spot = document.createElement("div");
    spot.style.cssText = "position:absolute;left:0;top:860px;width:10px;height:10px";
    document.body.append(spot);
    await userEvent.hover(spot);
    spot.remove();
  }

  /** Every microtask has run by then, the import or clear a user action held back included. */
  function nextTask(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  /** The import has run, and a label edit it took down has had its task to reopen. */
  async function settled(work: Promise<unknown> | undefined): Promise<void> {
    expect(work).toBeDefined();
    await work;
    await nextTask();
  }

  function exportedElement(id: string): { elementType: string; name?: string } | undefined {
    return parseDocumentJSON(editor().exportText()).elements.find((element) => element.id === id);
  }

  function importsDone(): string[] {
    const done: string[] = [];
    eventBus().on("import.done", () => {
      done.push("imported");
    });
    return done;
  }

  function clickAppend(action: string): void {
    pointer.click(
      pointer.contextPadEntry("step-delivery", action),
      pointer.centreOf("step-delivery"),
    );
  }

  /** What a host's chrome dispatches for Enter or Space on a palette entry: a click with detail 0. */
  function keyboardCreate(action: string): void {
    pointer
      .paletteEntry(action)
      .entry.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
  }

  const ELEMENT_COUNT = parseDocumentJSON(ORDER_TO_CASH).elements.length;

  /** A peer's edit of the document on the canvas: one element further right, in canonical form. */
  function withElementMoved(text: string, id: string, dx: number): string {
    const document = parseDocumentJSON(text);
    return serializeDocument({
      ...document,
      elements: document.elements.map((element) =>
        element.id === id
          ? { ...element, bounds: { ...element.bounds, x: element.bounds.x + dx } }
          : element,
      ),
    });
  }

  const PEER_EDIT = withElementMoved(ORDER_TO_CASH, "step-invoice", 40);

  describe("an import from the change listener of a click append or a keyboard create waits until the action has finished (#285)", () => {
    const actions = [
      {
        how: "a click on the context pad's append step",
        act: () => clickAppend("append.step"),
        elementType: "step",
      },
      {
        how: "a click on the context pad's append sub-step",
        act: () => clickAppend("append.sub-step"),
        elementType: "step",
      },
      {
        how: "a click on the context pad's append organizational unit",
        act: () => clickAppend("append.org-unit"),
        elementType: "orgUnit",
      },
      {
        how: "Enter or Space on the palette's Step",
        act: () => keyboardCreate("create.step"),
        elementType: "step",
      },
      {
        how: "Enter or Space on the palette's Organizational unit",
        act: () => keyboardCreate("create.org-unit"),
        elementType: "orgUnit",
      },
    ];

    it.each(actions)(
      "$how, echoed: the label editor opens on the live element, open again after the import, and the typed name reaches the export",
      async ({ act, elementType }) => {
        const registry = service<ElementRegistry>("elementRegistry");
        const imported = importsDone();
        let reimport: Promise<unknown> | undefined;
        onFirstChange(() => {
          reimport = editor().importText(editor().exportText());
        });

        act();
        const opened = labelEditing().openEdit()?.element;
        if (!opened) throw new Error("no label editor open");
        expect(registry.get(opened.id)).toBe(opened);
        expect(imported).toEqual([]);

        await settled(reimport);
        expect(imported).toEqual(["imported"]);
        const reopened = labelEditing().openEdit()?.element;
        expect(reopened?.id).toBe(opened.id);
        expect(registry.get(opened.id)).toBe(reopened);

        typeAndCommit("Typed after the action");
        expect(exportedElement(opened.id)).toMatchObject({
          elementType,
          name: "Typed after the action",
        });
        expect(changes).toBe(2);
        expect(errors).toEqual([]);
      },
    );

    it.each(actions)(
      "$how, cleared: the diagram is empty once the action has finished, and no label editor stays open",
      async ({ act }) => {
        onFirstChange(() => editor().diagram.clear());

        act();
        expect(labelEditing().openEdit()).toBeDefined();
        expect(editor().diagram.exportDocument().elements).toHaveLength(ELEMENT_COUNT + 1);

        await nextTask();
        expect(editor().diagram.exportDocument().elements).toEqual([]);
        expect(labelEditing().openEdit()).toBeUndefined();
        expect(service<DirectEditingService>("directEditing").isActive()).toBe(false);
        expect(service<Selection>("selection").get()).toEqual([]);
        expect(errors).toEqual([]);
      },
    );

    it("settles after the action has returned and the import has run", async () => {
      const order: string[] = [];
      eventBus().on("directEditing.activate", () => {
        order.push("label editor opened");
      });
      eventBus().on("import.done", () => {
        order.push("imported");
      });
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        order.push("import called");
        reimport = editor()
          .importText(editor().exportText())
          .then(() => order.push("settled"));
      });

      keyboardCreate("create.step");
      expect(order).toEqual(["import called", "label editor opened"]);

      await settled(reimport);
      expect(order).toEqual([
        "import called",
        "label editor opened",
        "imported",
        "settled",
        "label editor opened",
      ]);
    });

    it("an import from the selection listener of a keyboard create waits as well", async () => {
      const registry = service<ElementRegistry>("elementRegistry");
      let reimport: Promise<unknown> | undefined;
      const unsubscribe = editor().elements.onSelection(() => {
        unsubscribe();
        reimport = editor().importText(editor().exportText());
      });

      keyboardCreate("create.step");
      const opened = labelEditing().openEdit()?.element;
      if (!opened) throw new Error("no label editor open");
      expect(registry.get(opened.id)).toBe(opened);

      await settled(reimport);
      expect(labelEditing().openEdit()?.element).toBe(registry.get(opened.id));
      typeAndCommit("Typed after the create");
      expect(exportedElement(opened.id)?.name).toBe("Typed after the create");
      expect(errors).toEqual([]);
    });

    it("rejects when the modeler is destroyed before the action's import ran", async () => {
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(editor().exportText());
      });

      keyboardCreate("create.step");
      editor().destroy();

      await expect(reimport).rejects.toThrow("The modeler was destroyed.");
    });
  });

  describe("an import from the change listener of a label commit at a press waits until the press has returned (#285)", () => {
    const TYPED = "Credit check, typed";

    beforeEach(() => {
      startTyping("step-credit", TYPED);
    });

    /**
     * A pointer click on a palette entry gives the canvas the focus, which commits the label before
     * the create starts. In a page without the focus nothing moves it, and the create's own
     * `drag.init` commits the label, inside diagram-js's `Dragging.init`.
     */
    const paletteCommits = [
      { where: "where the canvas takes the focus", focusMoves: true },
      { where: "in a page without the focus, at the create's start", focusMoves: false },
    ];

    it.each(paletteCommits)(
      "a press on the palette's Step, $where: no error, and the import ends the create it started",
      async ({ focusMoves }) => {
        if (!focusMoves) vi.spyOn(service<Canvas>("canvas"), "focus").mockImplementation(() => {});
        const committedAt: string[] = [];
        eventBus().on("drag.init", 100_001, () => {
          committedAt.push("drag.init");
        });
        eventBus().on("commandStack.changed", () => {
          committedAt.push("committed");
        });
        const seen: boolean[] = [];
        editor().interaction.onChange((active) => seen.push(active));
        let reimport: Promise<unknown> | undefined;
        onFirstChange(() => {
          reimport = editor().importText(editor().exportText());
        });

        pointer.pickFromPalette("create.step");
        expect(committedAt).toEqual(
          focusMoves ? ["committed", "drag.init"] : ["drag.init", "committed"],
        );
        expect(errors).toEqual([]);
        expect(editor().interaction.active()).toBe(true);

        await reimport;
        expect(editor().interaction.active()).toBe(false);
        expect(seen).toEqual([true, false]);
        pointer.hover(pointer.canvasSvg(), FREE_SPOT);
        pointer.release(FREE_SPOT);

        expect(exportedElement("step-credit")?.name).toBe(TYPED);
        expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);
        expect(changes).toBe(1);
        expect(errors).toEqual([]);
      },
    );

    it("a real pointer on the palette's Step commits the label at its mousedown: the import runs before the click, and the create the click starts survives", async () => {
      const committedAt: string[] = [];
      eventBus().on("drag.init", 100_001, () => {
        committedAt.push("drag.init");
      });
      eventBus().on("commandStack.changed", () => {
        committedAt.push("committed");
      });
      eventBus().on("import.done", () => {
        committedAt.push("imported");
      });
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(editor().exportText());
      });

      await userEvent.click(pointer.paletteEntry("create.step").entry);
      expect(committedAt).toEqual(["committed", "imported", "drag.init"]);
      await reimport;
      expect(editor().interaction.active()).toBe(true);
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.release(FREE_SPOT);

      expect(exportedElement("step-credit")?.name).toBe(TYPED);
      expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT + 1);
      expect(changes).toBe(2);
      expect(errors).toEqual([]);
      await parkPointerBelowTheDiagrams();
    });

    it("a press on another step: the import runs once the press has returned and ends the drag it started", async () => {
      const imported = importsDone();
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(editor().exportText());
      });
      const start = pointer.centreOf("step-order");

      pointer.press(pointer.graphics("step-order"), start);
      expect(errors).toEqual([]);
      expect(imported).toEqual([]);
      expect(service<Dragging>("dragging").context()).not.toBeNull();

      await reimport;
      expect(imported).toEqual(["imported"]);
      expect(service<Dragging>("dragging").context()).toBeNull();
      pointer.moveTo({ x: start.x + 30, y: start.y });
      pointer.moveTo({ x: start.x + 60, y: start.y });
      pointer.release();

      expect(pointer.shape("step-order").x).toBe(40);
      expect(exportedElement("step-credit")?.name).toBe(TYPED);
      expect(changes).toBe(1);
      expect(dragEnds).toEqual([]);
      expect(errors).toEqual([]);
    });

    const presses = [
      { on: "the palette's Step", press: () => void pointer.pickFromPalette("create.step") },
      {
        on: "another step",
        press: () => pointer.press(pointer.graphics("step-order"), pointer.centreOf("step-order")),
      },
    ];

    it.each(presses)(
      "a press on $on, cleared: the diagram is empty once the press has returned, and its release changes nothing",
      async ({ press }) => {
        onFirstChange(() => editor().diagram.clear());

        press();
        expect(errors).toEqual([]);

        await nextTask();
        expect(editor().diagram.exportDocument().elements).toEqual([]);
        expect(service<Dragging>("dragging").context()).toBeNull();
        pointer.hover(pointer.canvasSvg(), FREE_SPOT);
        pointer.release(FREE_SPOT);

        expect(editor().diagram.exportDocument().elements).toEqual([]);
        expect(editor().interaction.active()).toBe(false);
        expect(errors).toEqual([]);
      },
    );
  });

  describe("an import from a listener inside a command, an undo or a redo waits until it has finished", () => {
    let deleteEntry: Element | undefined;

    const commands = [
      {
        what: "a delete from the context pad",
        before: () => {
          deleteEntry = pointer.contextPadEntry("step-credit", "delete");
        },
        run: () => {
          if (!deleteEntry) throw new Error("no delete entry");
          pointer.click(deleteEntry, pointer.centreOf("step-credit"));
        },
      },
      {
        what: "an undo of a keyboard create",
        before: () => keyboardCreate("create.step"),
        run: () => service<CommandStack>("commandStack").undo(),
      },
      {
        what: "a redo of a delete",
        before: () => {
          editor().elements.reveal("step-credit");
          service<{ removeElements(elements: unknown[]): void }>("modeling").removeElements([
            pointer.shape("step-credit"),
          ]);
          service<CommandStack>("commandStack").undo();
          editor().elements.reveal("step-credit");
        },
        run: () => service<CommandStack>("commandStack").redo(),
      },
    ];

    it.each(commands)(
      "$what, whose selection listener imports: the command runs whole, then the import replaces it",
      async ({ before, run }) => {
        before();
        await nextTask();
        changes = 0;
        let reimport: Promise<unknown> | undefined;
        const unsubscribe = editor().elements.onSelection(() => {
          unsubscribe();
          reimport = editor().importText(ORDER_TO_CASH);
        });

        run();
        expect(errors).toEqual([]);
        expect(changes).toBe(1);
        expect(() => editor().exportText()).not.toThrow();

        await reimport;
        expect(editor().exportText()).toBe(ORDER_TO_CASH);
        expect(service<CommandStack>("commandStack").canUndo()).toBe(false);
        expect(service<CommandStack>("commandStack").canRedo()).toBe(false);
        expect(errors).toEqual([]);
      },
    );
  });

  describe("an import from the selection listener at a drag's start runs once diagram-js has activated the drag, and ends it (#336)", () => {
    let entry: Element | undefined;

    function heldEntry(): Element {
      if (!entry) throw new Error("no context pad entry");
      return entry;
    }

    /** Each gesture starts with a shape selected, which diagram-js deselects as it activates the drag. */
    const gestures = [
      {
        what: "a press on another step, moved past the drag threshold",
        select: () => editor().elements.reveal("step-credit"),
        activate: () => {
          const start = pointer.centreOf("step-order");
          pointer.press(pointer.graphics("step-order"), start);
          pointer.moveTo({ x: start.x + 60, y: start.y });
        },
      },
      {
        what: "a click on the palette's Step",
        select: () => editor().elements.reveal("step-credit"),
        activate: () => void pointer.pickFromPalette("create.step"),
      },
      {
        what: "an append dragged out of the context pad",
        select: () => {
          entry = pointer.contextPadEntry("step-delivery", "append.step");
        },
        activate: () =>
          heldEntry().dispatchEvent(pointer.event("dragstart", pointer.centreOf("step-delivery"))),
      },
      {
        what: "a connect from the context pad, moved past the drag threshold",
        select: () => {
          entry = pointer.contextPadEntry("step-stock", "connect.sequence");
        },
        activate: () => {
          const start = pointer.centreOf("step-stock");
          pointer.click(heldEntry(), start);
          pointer.moveTo({ x: start.x + 40, y: start.y });
        },
      },
    ];

    function releaseOnAFreeSpot(): void {
      pointer.hover(pointer.canvasSvg(), FREE_SPOT);
      pointer.release(FREE_SPOT);
    }

    it.each(gestures)(
      "$what: no error, the import applies, the release changes nothing and the next edit saves",
      async ({ select, activate }) => {
        select();
        const imported = importsDone();
        const seen: boolean[] = [];
        editor().interaction.onChange((active) => seen.push(active));
        let reimport: Promise<unknown> | undefined;
        const unsubscribe = editor().elements.onSelection(() => {
          unsubscribe();
          reimport = editor().importText(PEER_EDIT);
        });

        activate();
        expect(errors).toEqual([]);
        expect(reimport).toBeDefined();
        expect(imported).toEqual([]);
        expect(editor().interaction.active()).toBe(true);

        await reimport;
        expect(imported).toEqual(["imported"]);
        expect(service<Dragging>("dragging").context()).toBeNull();
        expect(seen).toEqual([true, false]);
        expect(dragEnds).toEqual(["drag.canceled"]);
        releaseOnAFreeSpot();

        expect(editor().exportText()).toBe(PEER_EDIT);
        expect(changes).toBe(0);
        expect(errors).toEqual([]);
        service<VcModeling>("vcModeling").updateLabel(pointer.shape("step-credit"), "Credit limit");
        expect(changes).toBe(1);
        expect(exportedElement("step-credit")?.name).toBe("Credit limit");
      },
    );

    it.each(gestures)(
      "$what, cleared: the diagram is empty once diagram-js has activated the drag, and the release changes nothing",
      async ({ select, activate }) => {
        select();
        const unsubscribe = editor().elements.onSelection(() => {
          unsubscribe();
          editor().diagram.clear();
        });

        activate();
        expect(errors).toEqual([]);
        expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);

        await nextTask();
        expect(editor().diagram.exportDocument().elements).toEqual([]);
        expect(service<Dragging>("dragging").context()).toBeNull();
        const changesOfTheClear = changes;
        releaseOnAFreeSpot();

        expect(editor().diagram.exportDocument().elements).toEqual([]);
        expect(changes).toBe(changesOfTheClear);
        expect(editor().interaction.active()).toBe(false);
        expect(errors).toEqual([]);
      },
    );

    it("a drag whose start is refused holds nothing: under the edit lock a press on a step moved past the threshold starts no move, and the next importText applies at once", async () => {
      service<VcReadOnly>("vcReadOnly").setReadOnly(true);
      const start = pointer.centreOf("step-order");
      pointer.press(pointer.graphics("step-order"), start);
      pointer.moveTo({ x: start.x + 60, y: start.y });
      expect(service<Dragging>("dragging").context()).toBeNull();
      pointer.release();

      const imported = importsDone();
      const reimport = editor().importText(PEER_EDIT);
      expect(imported).toEqual(["imported"]);
      await reimport;
      expect(editor().exportText()).toBe(PEER_EDIT);
      expect(errors).toEqual([]);
    });
  });

  describe("a destroy from a listener at a drag's start throws nothing, and nothing runs on the modeler afterwards (#346)", () => {
    /** Each starts with a step selected, which diagram-js deselects as it activates the drag. */
    const starts = [
      {
        what: "a press on another step, moved past the drag threshold",
        activate: () => {
          const start = pointer.centreOf("step-order");
          pointer.press(pointer.graphics("step-order"), start);
          pointer.moveTo({ x: start.x + 60, y: start.y });
        },
      },
      {
        what: "a click on the palette's Step",
        activate: () => void pointer.pickFromPalette("create.step"),
      },
    ];

    /**
     * Read before the destroy, which a later read of a service would undo with a fresh diagram: once
     * the input's handler has returned, the modeler is destroyed, no error reached the window, the
     * drag and the canvas are gone, the release runs no command, and the modeler keeps its text.
     */
    function destroyedCleanly(): () => Promise<void> {
      const dragging = service<Dragging>("dragging");
      const svg = pointer.canvasSvg();
      const release = pointer.event("mouseup", FREE_SPOT);
      const before = editor().exportText();
      let commands = 0;
      eventBus().on("commandStack.changed", () => (commands += 1));
      return async () => {
        await nextTask();
        expect(errors).toEqual([]);
        expect(dragging.context()).toBeNull();
        expect(svg.isConnected).toBe(false);
        document.dispatchEvent(release);
        await nextTask();
        expect(errors).toEqual([]);
        expect(commands).toBe(0);
        expect(editor().interaction.active()).toBe(false);
        expect(editor().exportText()).toBe(before);
      };
    }

    it.each(starts)(
      "$what, from the selection listener: the listener hears nothing more",
      async ({ activate }) => {
        editor().elements.reveal("step-credit");
        const expectDestroyedCleanly = destroyedCleanly();
        const heard: string[][] = [];
        const delivered: boolean[] = [];
        editor().interaction.onChange((active) => delivered.push(active));
        editor().elements.onSelection((ids) => {
          heard.push(ids);
          editor().destroy();
        });

        activate();
        expect(heard).toEqual([[]]);
        await expectDestroyedCleanly();
        expect(heard).toEqual([[]]);
        expect(delivered).toEqual([]);
      },
    );

    it.each(starts)(
      "$what, from the interaction listener: no later listener hears of it",
      async ({ activate }) => {
        const expectDestroyedCleanly = destroyedCleanly();
        const later: boolean[] = [];
        editor().interaction.onChange(() => editor().destroy());
        editor().interaction.onChange((active) => later.push(active));

        activate();
        await expectDestroyedCleanly();
        expect(later).toEqual([]);
      },
    );
  });

  describe("importDocument keeps the order of the calls before it", () => {
    /** A host's own command, such as a rename from its UI: the hold cannot tell it from the user's. */
    function hostCommand(): void {
      service<{ updateLabel(element: unknown, label: string): void }>("vcModeling").updateLabel(
        pointer.shape("step-credit"),
        "Renamed by the host",
      );
    }

    it("a clear() held back by a command, then importDocument in the same task: the import stays", async () => {
      hostCommand();
      editor().diagram.clear();
      editor().diagram.importDocument(parseDocumentJSON(ORDER_TO_CASH));

      expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);
      await nextTask();
      expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);
      expect(editor().exportText()).toBe(ORDER_TO_CASH);
      expect(service<CommandStack>("commandStack").canUndo()).toBe(false);
      expect(errors).toEqual([]);
    });

    it("an importText held back by a command, then importDocument in the same task: the later document stays", async () => {
      const first = parseDocumentJSON(ORDER_TO_CASH);
      const later = {
        ...first,
        elements: first.elements.map((element) =>
          element.id === "step-order" ? { ...element, name: "The later document" } : element,
        ),
      };
      hostCommand();
      const held = editor().importText(ORDER_TO_CASH);
      editor().diagram.importDocument(later);

      await expect(held).resolves.toEqual({ warnings: [] });
      await nextTask();
      expect(exportedElement("step-order")?.name).toBe("The later document");
      expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);
      expect(errors).toEqual([]);
    });

    it("an import that a held importText runs takes nothing else from the queue ahead of it", async () => {
      const done: string[] = [];
      hostCommand();
      const first = editor()
        .importText(ORDER_TO_CASH)
        .then(() => done.push("first"));
      editor().diagram.clear();
      const second = editor()
        .importText(ORDER_TO_CASH)
        .then(() => done.push("second"));

      await Promise.all([first, second]);
      expect(done).toEqual(["first", "second"]);
      expect(editor().elements.list()).toHaveLength(ELEMENT_COUNT);
      expect(errors).toEqual([]);
    });
  });

  describe("clear() outside a user action", () => {
    it("reports its emptied history as no user action: an import from that change runs at once", async () => {
      const imported = importsDone();
      let reimport: Promise<unknown> | undefined;
      onFirstChange(() => {
        reimport = editor().importText(ORDER_TO_CASH);
      });

      editor().diagram.clear();
      expect(imported).toEqual(["imported"]);

      await reimport;
      expect(editor().exportText()).toBe(ORDER_TO_CASH);
    });
  });
});
