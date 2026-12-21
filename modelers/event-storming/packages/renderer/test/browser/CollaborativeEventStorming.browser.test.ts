import { afterEach, describe, expect, it, beforeEach } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type { Shape } from "diagram-js/lib/model/Types";
import { parseDSL } from "@miragon/event-storming-dsl";
import { UndrawableBoardError } from "@miragon/event-storming-schema-model";
import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeEventStormingModeler,
} from "../../src/index.js";
import type EventStormingElementFactory from "../../src/elements/EventStormingElementFactory.js";
import type EventStormingLabelEditing from "../../src/label-editing/EventStormingLabelEditing.js";
import type EventStormingModeling from "../../src/modeling/EventStormingModeling.js";
import type EventStormingReadOnly from "../../src/read-only/EventStormingReadOnly.js";
import type { EventStormingShape } from "../../src/model/index.js";
import { STICKY_STYLES } from "../../src/draw/index.js";
import orderCheckout from "./fixtures/order-checkout.storm?raw";
import warehouseBigPicture from "./fixtures/warehouse-big-picture.storm?raw";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import {
  BoardDriver,
  GESTURE_BOARD as BOARD,
  centre,
  offset,
  type Point,
} from "./support/gestures.js";

const mounted: CollaborativeEventStormingModeler[] = [];
const wrappers: HTMLElement[] = [];

afterEach(() => {
  for (const modeler of mounted.splice(0)) modeler.destroy();
  for (const wrapper of wrappers.splice(0)) wrapper.remove();
});

function mount(modeler: CollaborativeEventStormingModeler): CollaborativeEventStormingModeler {
  const host = attachedHost();
  if (host.parentElement) wrappers.push(host.parentElement);
  modeler.attachTo(host);
  mounted.push(modeler);
  return modeler;
}

const editor = () => mount(createCollaborativeModeler());
const viewer = () => mount(createCollaborativeViewer());

function addDomainEvent(modeler: CollaborativeEventStormingModeler): EventStormingShape {
  const factory = modeler.diagram.get<EventStormingElementFactory>("eventStormingElementFactory");
  const sticky = factory.createNew("event", STICKY_STYLES.event.label);
  modeler.diagram
    .get<Modeling>("modeling")
    .createShape(
      sticky,
      { x: 1240, y: 700 },
      modeler.diagram.get<Canvas>("canvas").getRootElement() as Shape,
    );
  return sticky;
}

const ids = (modeler: CollaborativeEventStormingModeler) =>
  modeler.elements
    .list()
    .map((element) => element.id)
    .sort();

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("before the first import", () => {
  // Asking the canvas for its root creates an implicit one; removing that as a shape used to
  // corrupt the canvas, and every later import rejected.
  it.each([
    ["an export", (modeler: CollaborativeEventStormingModeler) => void modeler.exportText()],
    [
      "a user command",
      (modeler: CollaborativeEventStormingModeler) => void addDomainEvent(modeler),
    ],
    [
      "a level change",
      (modeler: CollaborativeEventStormingModeler) =>
        modeler.diagram.get<EventStormingModeling>("eventStormingModeling").setLevel("process"),
    ],
  ])("the editor still imports after %s, and again after that", async (_name, touch) => {
    const modeler = editor();
    touch(modeler);
    await expect(modeler.importText(orderCheckout)).resolves.toBeDefined();
    expect(modeler.exportText()).toBe(orderCheckout);
    await expect(modeler.importText(warehouseBigPicture)).resolves.toBeDefined();
    expect(modeler.exportText()).toBe(warehouseBigPicture);
    expect(modeler.diagram.get<Canvas>("canvas").getRootElements()).toHaveLength(1);
  });

  it("the viewer still imports after an export", async () => {
    const modeler = viewer();
    modeler.exportText();
    await expect(modeler.importText(orderCheckout)).resolves.toBeDefined();
    expect(modeler.exportText()).toBe(orderCheckout);
  });
});

describe("texts that used to reject after the previous board was cleared", () => {
  it.each(["event-storming-root", "__implicitroot_0"])(
    "a sticky declared as (id %s) gets a fresh id and the board imports",
    async (reserved) => {
      const modeler = editor();
      modeler.exportText();
      await modeler.importText(orderCheckout);
      const { warnings } = await modeler.importText(
        `title Broken\nevent Foo [0, 0] (id ${reserved})\nevent Bar [200, 0]\n`,
      );
      expect(warnings.join("\n")).toMatch(/belongs to the board itself/);
      expect(ids(modeler)).toEqual(["event_bar", "event_foo"]);
      expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
    },
  );

  // A board from JSON bypasses the DSL: the renderer refuses it before touching the canvas (L7).
  it("a board with a reserved id rejects without a trace", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    addDomainEvent(modeler);
    const before = modeler.exportText();
    const board = parseDSL("title T\nevent Foo [0, 0]\n");
    const reserved = {
      ...board,
      elements: board.elements.map((element) => ({ ...element, id: "event-storming-root" })),
    };
    await expect(modeler.diagram.importMap(reserved)).rejects.toThrow(/reserved/);
    expect(modeler.exportText()).toBe(before);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(true);
  });

  it.each([
    ["position", { x: 1e39, y: 100 }, undefined],
    ["note size", { x: 200, y: 100 }, { width: 1e39, height: 80 }],
  ])("a board with a %s beyond ±1e38 rejects without a trace", async (_, position, size) => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    addDomainEvent(modeler);
    const before = modeler.exportText();
    const board = parseDSL("title Huge\nevent Near [100, 100]\nnote Far [200, 100]\n");
    const huge = {
      ...board,
      elements: board.elements.map((element) =>
        element.label === "Far" ? { ...element, position, ...(size ? { size } : {}) } : element,
      ),
    };
    await expect(modeler.diagram.importMap(huge)).rejects.toThrow(UndrawableBoardError);
    expect(modeler.exportText()).toBe(before);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(true);
  });

  it.each([
    ["overflows to Infinity", "9".repeat(400)],
    ["lies beyond what SVG can draw", "9".repeat(39)],
  ])("a number that %s stays in the text as an unread line", async (_, number) => {
    const modeler = editor();
    const line = `event Big [${number}, 0]`;
    const { warnings } = await modeler.importText(`title T\n${line}\nevent Ok [0, 0]\n`);
    expect(warnings).toEqual([
      `Line 2: Couldn't read this line. It stays in the file unchanged. (“${line}”)`,
    ]);
    expect(ids(modeler)).toEqual(["event_ok"]);
    expect(modeler.exportText()).toContain(`${line}\n`);
  });
});

describe("the elements surface", () => {
  it("lists only stickies: notes, drawings and arrows have no id the text keeps", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    expect(ids(modeler)).toEqual([
      "actor_customer",
      "agg_order",
      "cmd_place_order",
      "event_order_placed",
      "ext_payment_provider",
      "hot_double_payment_on_retry",
      "policy_when_order_placed_reserve_stock",
      "read_order_summary",
    ]);
    for (const id of ["note_checkout_flow_n_reviewed_with_the_team", "draw_line", "arrow_1"]) {
      if (!registry.get(id)) continue;
      expect(modeler.elements.reveal(id)).toBe(false);
      expect(modeler.elements.bounds(id)).toBeUndefined();
    }
    expect(modeler.elements.reveal("event_order_placed")).toBe(true);
  });

  // Hosts outline a peer's selection and place todo markers with it, so it is the sticky's box on
  // the board (centre [660, 320]), whatever the zoom.
  it("gives a sticky its box in board coordinates, live through a move and a zoom", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const { width, height } = STICKY_STYLES.event;
    expect(modeler.elements.bounds("event_order_placed")).toEqual({
      x: 660 - width / 2,
      y: 320 - height / 2,
      width,
      height,
    });
    const sticky = modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .get("event_order_placed") as Shape;
    modeler.diagram.get<Modeling>("modeling").moveElements([sticky], { x: 40, y: -20 });
    modeler.diagram.get<Canvas>("canvas").zoom(2.5);
    expect(modeler.elements.bounds("event_order_placed")).toEqual({
      x: 700 - width / 2,
      y: 300 - height / 2,
      width,
      height,
    });
  });

  it("gives the viewer the same boxes", async () => {
    const modeler = viewer();
    await modeler.importText(orderCheckout);
    const { width, height } = STICKY_STYLES.event;
    expect(modeler.elements.bounds("event_order_placed")).toEqual({
      x: 660 - width / 2,
      y: 320 - height / 2,
      width,
      height,
    });
    expect(modeler.elements.bounds("event_no_such_sticky")).toBeUndefined();
  });

  // Hosts anchor todos, presence and deep links to these ids: a peer that imports the export,
  // or a reload, must find every id of the session under the same name.
  it("keeps every sticky id through an export and a re-import elsewhere", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const created = addDomainEvent(modeler);
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    modeler.diagram
      .get<EventStormingModeling>("eventStormingModeling")
      .updateLabel(registry.get("event_order_placed") as EventStormingShape, "Order Confirmed");

    const peer = viewer();
    await peer.importText(modeler.exportText());
    expect(peer.elements.list()).toEqual(modeler.elements.list());
    expect(peer.elements.list()).toContainEqual({ id: created.id, name: "Domain Event" });
    expect(peer.elements.list()).toContainEqual({
      id: "event_order_placed",
      name: "Order Confirmed",
    });
    expect(peer.exportText()).toBe(modeler.exportText());
  });
});

describe("the content bounds (modeler-api 1.3)", () => {
  /** The tight box around every shape on the canvas, read from the registry. */
  function shapeBox(modeler: CollaborativeEventStormingModeler) {
    const root = modeler.diagram.get<Canvas>("canvas").getRootElement();
    const shapes = modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .filter((element) => element !== root && !("waypoints" in element)) as Shape[];
    const left = Math.min(...shapes.map((shape) => shape.x));
    const top = Math.min(...shapes.map((shape) => shape.y));
    const right = Math.max(...shapes.map((shape) => shape.x + shape.width));
    const bottom = Math.max(...shapes.map((shape) => shape.y + shape.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  // The fixture's dashed frame and its note reach further than any sticky: the box is the whole
  // board, not only what `elements` lists, and without padding, since the host's fit adds the
  // only margin.
  it("frame every shape tightly, live after a new sticky, whatever the zoom", async () => {
    const modeler = editor();
    expect(modeler.contentBounds()).toBeUndefined();
    await modeler.importText(orderCheckout);
    const imported = shapeBox(modeler);
    expect(modeler.contentBounds()).toEqual(imported);
    expect(imported.x).toBe(40);
    for (const { id } of modeler.elements.list()) {
      const box = modeler.elements.bounds(id)!;
      expect(box.x).toBeGreaterThanOrEqual(imported.x);
      expect(box.y).toBeGreaterThanOrEqual(imported.y);
      expect(box.x + box.width).toBeLessThanOrEqual(imported.x + imported.width);
      expect(box.y + box.height).toBeLessThanOrEqual(imported.y + imported.height);
    }

    const created = addDomainEvent(modeler);
    const grown = shapeBox(modeler);
    expect(grown).not.toEqual(imported);
    expect(modeler.contentBounds()).toEqual(grown);
    expect(grown.x + grown.width).toBe(created.x + created.width);
    expect(grown.y + grown.height).toBe(created.y + created.height);

    const canvas = modeler.diagram.get<Canvas>("canvas");
    canvas.zoom(2.5);
    canvas.scroll({ dx: 300, dy: -120 });
    expect(modeler.contentBounds()).toEqual(grown);
    modeler.setViewState({ x: 120, y: 80, width: 640, height: 480 });
    expect(modeler.contentBounds()).toEqual(grown);
  });

  it("report none for a board without elements, and the viewer the same box", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    await modeler.importText("title Empty\nlevel process\n");
    expect(modeler.contentBounds()).toBeUndefined();

    const readOnly = viewer();
    await readOnly.importText(orderCheckout);
    const editing = editor();
    await editing.importText(orderCheckout);
    expect(readOnly.contentBounds()).toEqual(editing.contentBounds());
    expect(readOnly.contentBounds()).toEqual(shapeBox(readOnly));
  });

  /**
   * The union of what every element draws, read from the SVG in board coordinates, whatever the
   * zoom: strokes and the sticky shadow aside, as `getBBox` leaves them out.
   */
  function drawnBox(modeler: CollaborativeEventStormingModeler) {
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    const root = modeler.diagram.get<Canvas>("canvas").getRootElement();
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const element of registry.getAll()) {
      if (element === root) continue;
      const visual = registry.getGraphics(element).querySelector<SVGGElement>(".djs-visual")!;
      const box = visual.getBBox();
      const origin = "waypoints" in element ? { x: 0, y: 0 } : (element as Shape);
      left = Math.min(left, origin.x + box.x);
      top = Math.min(top, origin.y + box.y);
      right = Math.max(right, origin.x + box.x + box.width);
      bottom = Math.max(bottom, origin.y + box.y + box.height);
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  // One annotation reaches past both stickies on the left, the other is the board's right edge,
  // where the slant of its italic is the last thing drawn; the tilted hotspot is the bottom edge.
  const annotatedBoard = `title Annotated
command Place Order [100, 100]
event Order Placed [100, 400]
hotspot Double payment on retry? [400, 400]
command Ship Order [700, 100]
event Order Shipped [700, 400]
Place Order -> Order Placed; a very long arrow annotation that runs far wider than either sticky
Ship Order -> Order Shipped; another long annotation that is the right edge of the whole board
`;

  it("cover arrow annotations and the tilt of a hotspot, as drawn, at any zoom", async () => {
    for (const modeler of [editor(), viewer()]) {
      await modeler.importText(annotatedBoard);
      const canvas = modeler.diagram.get<Canvas>("canvas");
      canvas.zoom(1);
      const box = modeler.contentBounds()!;
      expect(box.x).toBeLessThan(0);
      expect(box.x + box.width).toBeGreaterThan(765);
      expect(box.y + box.height).toBeGreaterThan(445);

      // Chromium lays SVG text out at the zoomed font size unless told otherwise, and on Linux
      // with whole-pixel advances: an annotation drawn that way leaves the box at most zooms.
      for (const zoom of [1, 0.37, 0.745, 3.1]) {
        canvas.zoom(zoom);
        canvas.scroll({ dx: -42, dy: 13 });
        expect(modeler.contentBounds()).toEqual(box);
        const drawn = drawnBox(modeler);
        expect(box.x).toBeCloseTo(drawn.x, 1);
        expect(box.y).toBeCloseTo(drawn.y, 1);
        expect(box.x + box.width).toBeCloseTo(drawn.x + drawn.width, 1);
        expect(box.y + box.height).toBeCloseTo(drawn.y + drawn.height, 1);
      }

      const { svg } = await modeler.diagram.saveSVG();
      const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "";
      const [x = NaN, y = NaN, width = NaN, height = NaN] = viewBox.split(/\s+/).map(Number);
      expect(x).toBeLessThanOrEqual(box.x);
      expect(y).toBeLessThanOrEqual(box.y);
      expect(x + width).toBeGreaterThanOrEqual(box.x + box.width);
      expect(y + height).toBeGreaterThanOrEqual(box.y + box.height);
    }
  });

  // SVG collapses only spaces, tabs and line breaks: a no-break or an ideographic space is drawn at
  // its full width, and here the annotation of them is the board's widest thing.
  it("measure the no-break and ideographic spaces of an annotation as drawn", async () => {
    const modeler = editor();
    await modeler.importText(`title Spaced
command Place Order [100, 100]
event Order Placed [100, 400]
Place Order -> Order Placed; ideographic\u3000\u3000\u3000\u3000\u3000\u3000and no-break\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0spaces
`);
    const box = modeler.contentBounds()!;
    const drawn = drawnBox(modeler);
    expect(box.x).toBeLessThan(100);
    expect(box.x).toBeCloseTo(drawn.x, 1);
    expect(box.x + box.width).toBeCloseTo(drawn.x + drawn.width, 1);
  });
});

describe("an annotated board imported while its font loads", () => {
  const faces: FontFace[] = [];

  afterEach(() => {
    for (const face of faces.splice(0)) document.fonts.delete(face);
  });

  /** No font at all: it fails to load, as a blocked or broken file would. */
  function loadingAnnotationFont(): FontFace {
    const face = new FontFace("Geist Variable", "url(data:font/woff2;base64,AAAA)");
    document.fonts.add(face);
    faces.push(face);
    return face;
  }

  it("waits until the font has settled, even failed, and later imports wait their turn", async () => {
    const face = loadingAnnotationFont();
    const modeler = editor();
    const fontAtImport: string[] = [];
    modeler.diagram.on("import.done", () => fontAtImport.push(face.status));

    const annotated = modeler.importText(orderCheckout);
    const plain = modeler.importText("title Plain\nevent Only [0, 0]\n");
    expect(ids(modeler)).toEqual([]);
    await Promise.all([annotated, plain]);

    expect(fontAtImport).toEqual(["error", "error"]);
    expect(modeler.exportText()).toMatch(/^title Plain$/m);
  });

  it("rejects when the modeler is destroyed while the import waits", async () => {
    loadingAnnotationFont();
    const modeler = editor();
    const importing = modeler.importText(orderCheckout);
    modeler.destroy();
    await expect(importing).rejects.toThrow("The modeler was destroyed.");
  });
});

describe("a remote import while the user types a label", () => {
  it("reopens the label editor with the typed text on the same element", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    const labelEditing = modeler.diagram.get<EventStormingLabelEditing>(
      "eventStormingLabelEditing",
    );
    labelEditing.activate(registry.get("event_order_placed") as EventStormingShape);
    const field = () =>
      document.querySelector<HTMLTextAreaElement>("textarea.event-storming-label-textarea");
    field()!.value = "Order Confirmed";
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));

    const remote = orderCheckout.replace(
      "readmodel Order Summary [660, 120]",
      "readmodel Order Summary [700, 120]",
    );
    const view = modeler.getViewState();
    await modeler.importText(remote);
    modeler.setViewState(view);
    await settle();

    expect(field()?.value).toBe("Order Confirmed");
    expect(changes).toBe(0);
    field()!.blur();
    expect(changes).toBe(1);
    expect(modeler.exportText()).toContain("event Order Confirmed [660, 320]");
    expect(modeler.exportText()).toContain("readmodel Order Summary [700, 120]");
  });
});

describe("a host's view change while the user types a label (modeler-api L5)", () => {
  it("neither commits nor closes the editor, which stays over its sticky", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const canvas = modeler.diagram.get<Canvas>("canvas");
    const sticky = modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .get("event_order_placed") as EventStormingShape;
    modeler.diagram.get<EventStormingLabelEditing>("eventStormingLabelEditing").activate(sticky);
    const field = () =>
      document.querySelector<HTMLTextAreaElement>("textarea.event-storming-label-textarea");
    const opened = field()!;
    opened.value = "Order Confirmed";
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const document_ = modeler.exportText();

    modeler.setViewState({ x: 120, y: 80, width: 640, height: 480 });
    canvas.zoom("fit-viewport");
    canvas.scroll({ dx: 37, dy: -21 });
    canvas.zoom(1.5);
    await settle();

    expect(changes).toBe(0);
    expect(modeler.exportText()).toBe(document_);
    expect(field()).toBe(opened);
    expect(opened.value).toBe("Order Confirmed");
    const fieldBox = opened.getBoundingClientRect();
    const stickyBox = canvas.getGraphics(sticky).getBoundingClientRect();
    expect(fieldBox.left + fieldBox.width / 2).toBeCloseTo(stickyBox.left + stickyBox.width / 2, 0);
    expect(fieldBox.top + fieldBox.height / 2).toBeCloseTo(stickyBox.top + stickyBox.height / 2, 0);

    opened.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
    );
    expect(changes).toBe(1);
    expect(modeler.exportText()).toContain("event Order Confirmed [660, 320]");
  });
});

describe("destroy while the user types a label", () => {
  it("takes the editor down without a commit and leaves no focus call on the destroyed canvas", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    modeler.diagram
      .get<EventStormingLabelEditing>("eventStormingLabelEditing")
      .activate(registry.get("event_order_placed") as EventStormingShape);
    const field = () =>
      document.querySelector<HTMLTextAreaElement>("textarea.event-storming-label-textarea");
    field()!.value = "typed, not committed";
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    try {
      modeler.destroy();
      await settle();
    } finally {
      window.removeEventListener("error", onError);
    }
    expect(errors).toEqual([]);
    expect(field()).toBeNull();
    expect(changes).toBe(0);
  });
});

describe("the view after an import (guide §5.9)", () => {
  it("never zooms above 100%, and shows an empty board at 100%", async () => {
    const modeler = editor();
    const canvas = modeler.diagram.get<Canvas>("canvas");
    await modeler.importText("title Small\nevent Only [0, 0]\n");
    expect(canvas.zoom()).toBeCloseTo(1, 5);
    await modeler.importText("title Empty\n");
    expect(canvas.zoom()).toBeCloseTo(1, 5);
    await modeler.importText(orderCheckout);
    expect(canvas.zoom()).toBeLessThanOrEqual(1);
  });

  it("centres the content", async () => {
    const modeler = editor();
    await modeler.importText("title Small\nevent Only [0, 0]\n");
    const { x, y, width, height } = modeler.diagram.get<Canvas>("canvas").viewbox();
    expect(x + width / 2).toBeCloseTo(0, 5);
    expect(y + height / 2).toBeCloseTo(0, 5);
  });

  it.each([
    ["a note too large to show whole", "note Huge [10, 10] (size 100000000x100000000)"],
    ["stickies too far apart to show together", "event A [0, 0]\nevent B [5000000, 0]"],
    [
      "stickies at both ends of the drawable range",
      `event A [-1${"0".repeat(38)}, 0]\nevent B [1${"0".repeat(38)}, 0]`,
    ],
  ])("keeps a readable view for %s, at the smallest zoom", async (_, lines) => {
    const modeler = editor();
    await modeler.importText(`title Wide\n${lines}\n`);
    const fitted = modeler.getViewState();
    expect(fitted).toBeDefined();
    expect(modeler.diagram.get<Canvas>("canvas").zoom()).toBeCloseTo(0.001, 6);
    await modeler.importText(`title Wide\n${lines}\n`);
    expect(modeler.getViewState()).toEqual(fitted);
  });
});

describe("the modeler-api factory options", () => {
  it("fitOnImport: false keeps the view the host set, on the modeler and on the viewer", async () => {
    for (const modeler of [
      mount(createCollaborativeModeler({ fitOnImport: false })),
      mount(createCollaborativeViewer({ fitOnImport: false })),
    ]) {
      await modeler.importText("title Small\nevent Only [0, 0]\n");
      const view = { x: -2000, y: -1500, width: 800, height: 600 };
      modeler.setViewState(view);
      const set = modeler.getViewState();
      await modeler.importText(orderCheckout);
      expect(modeler.getViewState()).toEqual(set);
    }
  });

  it("fitOnImport defaults to the fit", async () => {
    const modeler = editor();
    modeler.setViewState({ x: -2000, y: -1500, width: 800, height: 600 });
    const moved = modeler.getViewState();
    await modeler.importText(orderCheckout);
    expect(modeler.getViewState()).not.toEqual(moved);
  });

  function keyboardCreateCentre(modeler: CollaborativeEventStormingModeler): {
    x: number;
    y: number;
  } {
    const before = new Set(ids(modeler));
    const entry = modeler.diagram
      .get<Canvas>("canvas")
      .getContainer()
      .querySelector<HTMLElement>('.djs-palette [data-action="create.event"]')!;
    entry.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    const id = ids(modeler).find((candidate) => !before.has(candidate))!;
    const shape = modeler.diagram.get<ElementRegistry>("elementRegistry").get(id) as Shape;
    return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
  }

  it("freeArea: { center } places a keyboard-created sticky there", async () => {
    const modeler = mount(
      createCollaborativeModeler({ freeArea: { center: () => ({ x: 300, y: 200 }) } }),
    );
    await modeler.importText("title Empty\n");
    expect(keyboardCreateCentre(modeler)).toEqual({ x: 300, y: 200 });
  });

  it("freeArea: { insets } places a keyboard-created sticky in the centre of the free rectangle", async () => {
    const insets = () => ({ top: 200, right: 0, bottom: 0, left: 300 });
    const inset = mount(createCollaborativeModeler({ freeArea: { insets } }));
    await inset.importText("title Empty\n");
    const insetCentre = keyboardCreateCentre(inset);
    const plain = mount(createCollaborativeModeler());
    await plain.importText("title Empty\n");
    const centre = keyboardCreateCentre(plain);
    const scale = plain.diagram.get<Canvas>("canvas").zoom();
    expect(insetCentre.x - centre.x).toBeCloseTo(150 / scale, 5);
    expect(insetCentre.y - centre.y).toBeCloseTo(100 / scale, 5);
  });
});

describe("the `style dark` directive (guide §10.7)", () => {
  it("survives the round trip and paints nothing", async () => {
    const modeler = editor();
    await modeler.importText("title Night\nstyle dark\nevent A [0, 0]\n");
    expect(modeler.exportText()).toBe("title Night\nstyle dark\nevent A [0, 0]\n");
    const { container } = modeler.diagram;
    expect([...container.classList].filter((name) => /dark|classic/.test(name))).toEqual([]);
    expect(getComputedStyle(container).backgroundColor).toBe("rgb(249, 247, 247)");
  });
});

describe("the read-only lock", () => {
  it("blocks the context pad, moves, resizes, connections and deletes, and lifts again", async () => {
    const modeler = editor();
    await modeler.importText(orderCheckout);
    const diagram = modeler.diagram;
    const registry = diagram.get<ElementRegistry>("elementRegistry");
    const rules = diagram.get<Rules>("rules");
    const contextPad = diagram.get<ContextPad>("contextPad");
    const readOnly = diagram.get<EventStormingReadOnly>("eventStormingReadOnly");
    const event = registry.get("event_order_placed") as Shape;
    const policy = registry.get("policy_when_order_placed_reserve_stock") as Shape;

    readOnly.setReadOnly(true);
    expect(rules.allowed("elements.move", { shapes: [event] })).toBe(false);
    expect(rules.allowed("connection.create", { source: event, target: policy })).toBe(false);
    expect(rules.allowed("elements.delete", { elements: [event] })).toBe(false);
    contextPad.open(event);
    expect(document.querySelectorAll(".djs-context-pad .entry")).toHaveLength(0);

    readOnly.setReadOnly(false);
    expect(rules.allowed("elements.move", { shapes: [event] })).not.toBe(false);
    contextPad.close();
    contextPad.open(event);
    expect(document.querySelectorAll(".djs-context-pad .entry").length).toBeGreaterThan(0);
  });
});

describe("a destroy from a listener", () => {
  // #380, #373: a host may destroy the modeler from any listener (#170). A destroy from the change
  // listener at a drop, a keyboard create or a paste placed with a click tore the board down while
  // diagram-js and the palette still selected the new sticky on it, and a later change listener of
  // the same delivery was still called. The teardown now waits until the handler of the input has
  // returned, and no delivery reaches a listener after `destroy()` or after its unsubscribe. The end
  // of every gesture of the board is in `EventStormingGestures.browser.test.ts`.

  const FREE: Point = { x: 640, y: 380 };

  let modeler: CollaborativeEventStormingModeler;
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
    await modeler.importText(BOARD);
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    window.removeEventListener("unhandledrejection", recordRejection);
    modeler.destroy();
    (host.parentElement ?? host).remove();
  });

  /** Every microtask and the steps an action defers by a task have run by then. */
  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

  /**
   * The handler of the input that started a drag has returned: the release or the key that ends it
   * comes in a handler of its own, as it does for a user.
   */
  const handlerReturned = () => Promise.resolve();

  /**
   * Read before the destroy, since reading a service afterwards would build a fresh diagram. Once
   * the input's handler has returned: no error reached the window, the drag and the canvas are gone,
   * a second destroy throws nothing, and the modeler keeps the text of the board it tore down: the
   * one it had at the destroy, or the one drawn by the host's call that reached the listener.
   */
  function destroyedCleanly(): (textKept: string | undefined) => Promise<void> {
    const dragging = BoardDriver.of(modeler).service<Dragging>("dragging");
    const { svg } = BoardDriver.of(modeler).pointer();
    return async (textKept) => {
      await nextTask();
      expect(errors).toEqual([]);
      expect(textKept).toBeDefined();
      expect(dragging.context()).toBeFalsy();
      expect(svg.isConnected).toBe(false);
      expect(() => modeler.destroy()).not.toThrow();
      expect(modeler.interaction.active()).toBe(false);
      expect(modeler.exportText()).toBe(textKept);
    };
  }

  const paletteEntry = (action: string) =>
    modeler.diagram.container.querySelector<HTMLElement>(`.djs-palette [data-action="${action}"]`)!;

  function stickyCount(text: string): number {
    return text.split("\n").filter((line) => /^(event|command|policy) /.test(line)).length;
  }

  function pressCanvasKey(key: string): void {
    const canvas = BoardDriver.of(modeler).service<Canvas>("canvas");
    canvas.focus();
    BoardDriver.of(modeler)
      .pointer()
      .svg.dispatchEvent(
        new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }),
      );
  }

  /** Each makes one change; the change comes in the handler of the input's last step. */
  const CHANGES: { what: string; stickies: number; make: () => Promise<void> }[] = [
    {
      what: "the drop of a move",
      stickies: 0,
      make: async () => {
        const pointer = BoardDriver.of(modeler).pointer();
        const start = centre(BoardDriver.of(modeler).sticky("event_order_placed"));
        pointer.press(
          pointer.graphicsOf(BoardDriver.of(modeler).sticky("event_order_placed")),
          start,
        );
        pointer.moveTo(offset(start, 60, 40));
        await handlerReturned();
        pointer.release(offset(start, 60, 40));
      },
    },
    {
      what: "a click on the palette's event, placed with a click on the canvas",
      stickies: 1,
      make: async () => {
        const pointer = BoardDriver.of(modeler).pointer();
        pointer.click(paletteEntry("create.event"), FREE);
        await handlerReturned();
        pointer.moveTo(FREE);
        pointer.press(pointer.svg, FREE);
        pointer.release(FREE);
      },
    },
    {
      what: "Enter or Space on the palette's event (a click without a pointer)",
      stickies: 1,
      make: async () => {
        paletteEntry("create.event").dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }),
        );
      },
    },
    {
      what: "a paste that follows the pointer, placed with a click",
      stickies: 1,
      make: async () => {
        const pointer = BoardDriver.of(modeler).pointer();
        BoardDriver.of(modeler)
          .service<Selection>("selection")
          .select(BoardDriver.of(modeler).sticky("event_order_placed"));
        pressCanvasKey("c");
        BoardDriver.of(modeler).service<Selection>("selection").select(null);
        pointer.moveTo(offset(FREE, -40, -20));
        pressCanvasKey("v");
        await handlerReturned();
        pointer.moveTo(FREE);
        pointer.press(pointer.svg, FREE);
        pointer.release(FREE);
      },
    },
  ];

  describe("a destroy from the change listener of a sticky the user made (#380, #373)", () => {
    it.each(CHANGES)(
      "$what: nothing throws, and neither a later change listener nor the selection listener hears more",
      async ({ stickies, make }) => {
        const expectDestroyedCleanly = destroyedCleanly();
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
        expect(textAtDestroy).not.toBe(BOARD);
        expect(stickyCount(textAtDestroy ?? "")).toBe(stickyCount(BOARD) + stickies);
      },
    );
  });

  describe("no delivery reaches a listener that an earlier listener of it unsubscribed", () => {
    it("of a change", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.onContentChanged(() => unsubscribeLater());
      let later = 0;
      unsubscribeLater = modeler.onContentChanged(() => (later += 1));

      paletteEntry("create.event").dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }),
      );

      expect(later).toBe(0);
      expect(errors).toEqual([]);
    });

    it("of the interaction", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.interaction.onChange(() => unsubscribeLater());
      const later: boolean[] = [];
      unsubscribeLater = modeler.interaction.onChange((active) => later.push(active));
      const pointer = BoardDriver.of(modeler).pointer();
      const start = centre(BoardDriver.of(modeler).sticky("event_order_placed"));

      pointer.press(
        pointer.graphicsOf(BoardDriver.of(modeler).sticky("event_order_placed")),
        start,
      );
      pointer.moveTo(offset(start, 60, 40));
      pointer.release(offset(start, 60, 40));

      expect(later).toEqual([]);
      expect(errors).toEqual([]);
    });

    it("of the selection", () => {
      let unsubscribeLater: () => void = () => undefined;
      modeler.elements.onSelection(() => unsubscribeLater());
      const later: string[][] = [];
      unsubscribeLater = modeler.elements.onSelection((ids) => later.push(ids));

      modeler.elements.reveal("event_order_placed");

      expect(later).toEqual([]);
    });

    it("of the selection, also when the earlier listener unsubscribed itself first", () => {
      const unsubscribes: (() => void)[] = [];
      unsubscribes.push(
        modeler.elements.onSelection(() => {
          for (const unsubscribe of unsubscribes) unsubscribe();
        }),
      );
      const later: string[][] = [];
      unsubscribes.push(modeler.elements.onSelection((ids) => later.push(ids)));

      modeler.elements.reveal("event_order_placed");

      expect(later).toEqual([]);
    });
  });

  it("no later selection listener hears of a selection whose first listener destroyed the modeler", async () => {
    modeler.elements.reveal("policy_reserve_stock");
    const expectDestroyedCleanly = destroyedCleanly();
    modeler.elements.onSelection(() => modeler.destroy());
    const later: string[][] = [];
    modeler.elements.onSelection((ids) => later.push(ids));
    const pointer = BoardDriver.of(modeler).pointer();
    const start = centre(BoardDriver.of(modeler).sticky("event_order_placed"));

    // diagram-js clears the selection as it activates the move.
    pointer.press(pointer.graphicsOf(BoardDriver.of(modeler).sticky("event_order_placed")), start);
    pointer.moveTo(offset(start, 60, 40));

    await expectDestroyedCleanly(BOARD);
    expect(later).toEqual([]);
  });

  // #415: a host's own call that reaches a listener goes on with the board once the listener has
  // returned. `reveal` scrolls to the sticky after its selection listener, and an import draws the
  // board after it ended a held gesture and after the clear that empties the selection, so a
  // destroy() from those listeners tears the board down once the call has returned.
  describe("a destroy from a listener that a host's call reaches (#415)", () => {
    it.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "reveal on the $mount: it scrolls to the sticky first, and nothing reaches the host afterwards",
      async ({ create }) => {
        const revealHost = attachedHost();
        const revealing = create();
        revealing.attachTo(revealHost);
        await revealing.importText(BOARD);
        const { x, y, width, height } = BoardDriver.of(revealing)
          .service<Canvas>("canvas")
          .viewbox();
        revealing.setViewState({ x: x + 5000, y: y + 5000, width, height });
        const steps: string[] = [];
        const eventBus = BoardDriver.of(revealing).service<EventBus>("eventBus");
        eventBus.on("canvas.viewbox.changing", () => steps.push("scroll"));
        eventBus.on("diagram.destroy", () => steps.push("teardown"));
        const { svg } = BoardDriver.of(revealing).pointer();
        revealing.elements.onSelection(() => revealing.destroy());
        const later: unknown[] = [];
        revealing.elements.onSelection((ids) => later.push(ids));
        revealing.interaction.onChange((active) => later.push(active));
        revealing.onContentChanged(() => later.push("change"));

        try {
          expect(revealing.elements.reveal("event_order_placed")).toBe(true);
          expect(steps).toEqual(["scroll"]);
          await nextTask();
          expect(errors).toEqual([]);
          expect(steps).toEqual(["scroll", "teardown"]);
          expect(svg.isConnected).toBe(false);
          expect(later).toEqual([]);
          expect(() => revealing.destroy()).not.toThrow();
          expect(revealing.exportText()).toBe(BOARD);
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
    function recordImportSteps(diagram: CollaborativeEventStormingModeler): string[] {
      const steps: string[] = [];
      const eventBus = BoardDriver.of(diagram).service<EventBus>("eventBus");
      eventBus.on("import.done", () => {
        steps.push("drawn");
      });
      eventBus.on("diagram.destroy", () => {
        steps.push("teardown");
      });
      return steps;
    }

    // Decision 3 of batch 12 on #170: the import draws on the live board, the teardown waits until
    // its call has returned, and its Promise rejects, as one that waits when the modeler is destroyed.
    it.each([
      { mount: "modeler", create: createCollaborativeModeler },
      { mount: "viewer", create: createCollaborativeViewer },
    ])(
      "an import on the $mount, whose clear empties the selection: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async ({ create }) => {
        const imported = await exportedAfterImporting(orderCheckout);
        const importHost = attachedHost();
        const importing = create();
        importing.attachTo(importHost);
        try {
          await importing.importText(BOARD);
          importing.elements.reveal("event_order_placed");
          const steps = recordImportSteps(importing);
          const { svg } = BoardDriver.of(importing).pointer();
          const heard: string[][] = [];
          importing.elements.onSelection((ids) => {
            heard.push(ids);
            importing.destroy();
          });
          const later: unknown[] = [];
          importing.elements.onSelection((ids) => later.push(ids));
          importing.interaction.onChange((active) => later.push(active));
          importing.onContentChanged(() => later.push("change"));

          const result = importing.importText(orderCheckout);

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
          (importHost.parentElement ?? importHost).remove();
        }
      },
    );

    /** A move of Order Placed past the drag threshold, or a create held over free board. */
    const HELD_GESTURES = {
      move: () => {
        const pointer = BoardDriver.of(modeler).pointer();
        const moved = BoardDriver.of(modeler).sticky("event_order_placed");
        const start = centre(moved);
        pointer.press(pointer.graphicsOf(moved), start);
        pointer.moveTo(offset(start, 30, 20));
        pointer.moveTo(offset(start, 60, 40));
      },
      create: () => {
        const pointer = BoardDriver.of(modeler).pointer();
        pointer.click(paletteEntry("create.event"), FREE);
        pointer.moveTo(offset(FREE, -40, -20));
        pointer.moveTo(FREE);
      },
    };

    it.each(["move", "create"] as const)(
      "an import that ends a held %s, heard by the interaction listener: it draws, then rejects as destroyed, and nothing reaches the host afterwards",
      async (kind) => {
        const imported = await exportedAfterImporting(orderCheckout);
        const expectDestroyedCleanly = destroyedCleanly();
        HELD_GESTURES[kind]();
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

        const result = modeler.importText(orderCheckout);

        expect(steps).toEqual(["drawn"]);
        await expect(result).rejects.toThrow("The modeler was destroyed.");
        expect(heard).toEqual([false]);
        await expectDestroyedCleanly(imported);
        expect(steps).toEqual(["drawn", "teardown"]);
        expect(later).toEqual([]);
      },
    );

    // The import ends the gesture before it waits for its annotations' font, so the teardown comes
    // while it waits and it never draws: it rejects with the same error as one that draws.
    it("an import that ends a held move and then waits for its font, heard by the interaction listener: it draws nothing and rejects as destroyed", async () => {
      const before = modeler.exportText();
      const expectDestroyedCleanly = destroyedCleanly();
      HELD_GESTURES.move();
      await handlerReturned();
      expect(modeler.interaction.active()).toBe(true);
      // No font at all: it fails to load, as a blocked or broken file would.
      const loadingFont = new FontFace("Geist Variable", "url(data:font/woff2;base64,AAAA)");
      document.fonts.add(loadingFont);
      try {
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

        const result = modeler.importText(orderCheckout);

        expect(steps).toEqual([]);
        await expect(result).rejects.toThrow("The modeler was destroyed.");
        expect(heard).toEqual([false]);
        await expectDestroyedCleanly(before);
        expect(steps).toEqual(["teardown"]);
        expect(later).toEqual([]);
      } finally {
        document.fonts.delete(loadingFont);
      }
    });

    it("an import that waited for its font, whose clear empties the selection: it draws, then rejects as destroyed, and nothing reaches the host afterwards", async () => {
      const imported = await exportedAfterImporting(orderCheckout);
      modeler.elements.reveal("event_order_placed");
      const expectDestroyedCleanly = destroyedCleanly();
      const loadingFont = new FontFace("Geist Variable", "url(data:font/woff2;base64,AAAA)");
      document.fonts.add(loadingFont);
      try {
        const steps = recordImportSteps(modeler);
        const heard: string[][] = [];
        modeler.elements.onSelection((ids) => {
          heard.push(ids);
          modeler.destroy();
        });
        const later: unknown[] = [];
        modeler.elements.onSelection((ids) => later.push(ids));
        modeler.interaction.onChange((active) => later.push(active));
        modeler.onContentChanged(() => later.push("change"));

        const result = modeler.importText(orderCheckout);

        expect(steps).toEqual([]);
        await expect(result).rejects.toThrow("The modeler was destroyed.");
        expect(heard).toEqual([[]]);
        await expectDestroyedCleanly(imported);
        expect(steps).toEqual(["drawn", "teardown"]);
        expect(later).toEqual([]);
      } finally {
        document.fonts.delete(loadingFont);
      }
    });

    // A destroy that comes after the import's call has returned, from no listener of the import,
    // leaves an import that has drawn by then to resolve, as in every other renderer.
    it("an import that has drawn when its call returns resolves, though the host destroys the modeler right after that call", async () => {
      const steps = recordImportSteps(modeler);

      const result = modeler.importText(orderCheckout);
      expect(steps).toEqual(["drawn"]);
      modeler.destroy();

      await expect(result).resolves.toEqual({ warnings: [] });
      await nextTask();
      expect(errors).toEqual([]);
      expect(steps).toEqual(["drawn", "teardown"]);
    });
  });
});
