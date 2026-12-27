/*
 * The conformance harness of SPEC 9.3 on the shipped stack: the real engine, drawing, palette and
 * label editor on the kit's fixtures, with the gestures it holds by real pointer events. The kit
 * run and the ported gestures tests share it.
 */
import "@fontsource-variable/geist/wght.css";
import "../../../src/assets/c4.css";
import {
  attachedHost,
  type ConformanceHarness,
  type GestureKind,
  type HeldGesture,
  type HeldPan,
} from "@miragon/modeler-api/conformance";
import type { CollaborativeModeler } from "@miragon/modeler-api";
import { IdSequence } from "@miragon/modeler-diagram-js";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type { ModuleDeclaration } from "didi";
import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeDiagram,
} from "../../../src/collaborative/index.js";
import type { LabelEditing } from "../../../src/label-editing/index.js";
import type { C4ElementShape, C4ElementFactory } from "../../../src/model/index.js";
import {
  BOOKSHOP,
  BOOKSHOP_FOREIGN,
  BOOKSHOP_LOOSE,
  FOREIGN_FRAGMENTS,
  INVALID_TEXTS,
  LIBRARY,
  PROBES,
} from "../fixtures/texts.js";
import { pointerOn, pressEscape, type Point } from "./pointer.js";

export const GESTURE_KINDS: readonly GestureKind[] = ["move", "create", "createOffCanvas"];

/**
 * Free canvas inside the view an import of `BOOKSHOP` fits: below its title block, outside every
 * box and label, clear of the palette. A software system created there overlaps nothing.
 */
export const FREE_SPOT: Point = { x: 300, y: 470 };

/** Right of the content of both canonical texts, outside `LIBRARY`'s boundary: where creates land. */
const FAR_SPOT: Point = { x: 1260, y: 148 };

/** One step of the kit's pan, in screen pixels. */
const PAN_STEP = 40;

/**
 * The faces the canvas measures its text in, loaded before a modeler exists: the renderer's
 * `fonts.check` then passes, so no relayout (SPEC 6.3) changes a wrapped line during a case.
 */
export async function fontsReady(): Promise<void> {
  for (const face of ['600 15px "Geist Variable"', '400 13px "Geist Variable"']) {
    // `fonts.check` also passes for a family the page never declared, so a missing face would
    // let every case measure in the fallback font without a word.
    if ((await document.fonts.load(face)).length === 0) throw new Error(`${face} did not load`);
  }
  await document.fonts.ready;
}

const hosts: HTMLElement[] = [];

/** A host of the kit's size; `removeHarnessHosts` takes it off the page again. */
export function harnessHost(): HTMLElement {
  const host = attachedHost();
  hosts.push(host);
  return host;
}

export function removeHarnessHosts(): void {
  for (const host of hosts.splice(0)) host.parentElement?.remove();
}

/**
 * The editing mount once the faces are loaded, attached to a host of the kit's size, with
 * `additionalModules` over the shipped ones (a probed engine).
 */
export async function mountModeler(
  additionalModules: readonly ModuleDeclaration[] = [],
): Promise<CollaborativeDiagram> {
  await fontsReady();
  const modeler = createCollaborativeModeler({ additionalModules: [...additionalModules] });
  modeler.attachTo(harnessHost());
  return modeler;
}

/** The read-only mount once the faces are loaded, attached. */
export async function mountViewer(): Promise<CollaborativeDiagram> {
  await fontsReady();
  const viewer = createCollaborativeViewer();
  viewer.attachTo(harnessHost());
  return viewer;
}

/**
 * Shared across instances: every call creates an element of its own name, so the kit's collision
 * case compares the identifiers two peers derive for DIFFERENT elements.
 */
const mutationNames = new IdSequence("Mutation");

/** The input the kit's interaction cases type; the name editor writes it verbatim. */
const TYPED = "typed, not committed";

/** Every hook of the kit filled (SPEC 9.3), so a skip is a gap of this harness. */
export const harness: ConformanceHarness = {
  create: () => mountModeler(),
  createReadonly: () => mountViewer(),
  // Two DISTINCT texts, reviewed byte by byte: the undo law needs a second document.
  canonicalTexts: [BOOKSHOP, LIBRARY],
  looseTexts: [BOOKSHOP_LOOSE],
  invalidTexts: [...INVALID_TEXTS],
  foreignTexts: [{ text: BOOKSHOP_FOREIGN, mustSurvive: [...FOREIGN_FRAGMENTS] }],
  probeTexts: [...PROBES],
  viewState: { x: 120, y: 80, width: 640, height: 480 },
  mutate: (modeler) => new HarnessModeler(modeler).mutate(),
  // Every document surface outside the element command (SPEC 1.8 L3), each on a fresh import of
  // `BOOKSHOP`, whose default view is pinned and excludes `mail`.
  configMutations: [
    {
      name: "workspace name",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.editWorkspace({ name: "Renamed workspace" });
      },
    },
    {
      name: "workspace description",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.editWorkspace({ description: "Edited description" });
      },
    },
    {
      name: "view title",
      run: (modeler) => {
        const diagram = modeler as CollaborativeDiagram;
        diagram.c4.editView(diagram.views.active().key, { title: "Edited title" });
      },
    },
    {
      name: "view description",
      run: (modeler) => {
        const diagram = modeler as CollaborativeDiagram;
        diagram.c4.editView(diagram.views.active().key, { description: "Edited description" });
      },
    },
    {
      name: "Apply C4 colours",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.applyC4Colours();
      },
    },
    {
      name: "Lay out automatically",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.layOutAutomatically();
      },
    },
    {
      name: "New view",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.createView("systemContext", "payments");
      },
    },
    {
      name: "Delete view",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.deleteView("BookshopContext");
      },
    },
    {
      name: "Add existing element",
      run: (modeler) => {
        (modeler as CollaborativeDiagram).c4.includeInView(["mail"]);
      },
    },
  ],
  undo: (modeler) => new HarnessModeler(modeler).service<CommandStack>("commandStack").undo(),
  redo: (modeler) => new HarnessModeler(modeler).service<CommandStack>("commandStack").redo(),
  moveElement(modeler) {
    const [first] = (modeler as CollaborativeDiagram).elements.list();
    if (!first) throw new Error("nothing to move");
    new HarnessModeler(modeler)
      .service<Modeling>("modeling")
      .moveElements([new HarnessModeler(modeler).shapeIn(first.id)], {
        x: 160,
        y: 120,
      });
    return first.id;
  },
  // The same input on every call: the kit compares the commit with and without a view change.
  openInteraction(modeler) {
    new HarnessModeler(modeler)
      .service<LabelEditing>("labelEditing")
      .activate(new HarnessModeler(modeler).shapeIn("customer"));
    const field = new HarnessModeler(modeler).labelField();
    field.value = TYPED;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  },
  interactionState: (modeler) =>
    new HarnessModeler(modeler).service<LabelEditing>("labelEditing").openEdit(),
  commitInteraction(modeler) {
    new HarnessModeler(modeler)
      .labelField()
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  },
  startGesture: (modeler, kind) => new HarnessModeler(modeler).holdGesture(kind),
  armTool: (modeler) => new HarnessModeler(modeler).armLasso(),
  startPan: (modeler) => new HarnessModeler(modeler).holdPan(),
  exportImage: (modeler) => new HarnessModeler(modeler).diagram().saveSVG().svg,
  settle: () => new Promise((resolve) => setTimeout(resolve, 30)),
};

export class HarnessModeler {
  constructor(private readonly modeler: CollaborativeModeler) {}

  diagram(): CollaborativeDiagram["diagram"] {
    return (this.modeler as CollaborativeDiagram).diagram;
  }

  service<T>(name: string): T {
    return this.diagram().get<T>(name);
  }

  shapeIn(id: string): C4ElementShape {
    const found = this.service<ElementRegistry>("elementRegistry").get(id);
    if (!found) throw new Error(`no element ${id} on the canvas`);
    return found as C4ElementShape;
  }

  labelField(): HTMLTextAreaElement {
    const field = this.service<Canvas>("canvas")
      .getContainer()
      .querySelector<HTMLTextAreaElement>("textarea.diagram-label-editor");
    if (!field) throw new Error("no label editor is open");
    return field;
  }

  /**
   * A software system at `at` through the stock call diagram-js's create tool makes, onto the root;
   * the C4 modeling turns it into one `createElement` edit. `undefined` when the edit was refused.
   */
  createSystem(name: string, at: Point = FAR_SPOT): Shape | undefined {
    const factory = this.service<C4ElementFactory>("c4ElementFactory");
    const root = this.service<Canvas>("canvas").getRootElement() as Shape;
    return this.service<Modeling>("modeling").createShape(
      factory.createNew("softwareSystem", name),
      at,
      root,
    ) as Shape | undefined;
  }

  /** The harness's `mutate`: a new software system "Mutation-<n>" right of the content. */
  mutate(): void {
    this.createSystem(mutationNames.next());
  }

  /**
   * The kit's gestures on `BOOKSHOP`, by real pointer events: a move of `customer` past the drag
   * threshold, a palette create held over free canvas, or still over the palette. A drop lands
   * where it applies, so the create held over the palette is brought onto the canvas first.
   */
  holdGesture(kind: GestureKind): HeldGesture {
    const pointer = pointerOn(this.diagram());
    if (kind === "move") {
      const shape = this.shapeIn("customer");
      const start = { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
      const target = { x: start.x + 60, y: start.y + 160 };
      pointer.press(this.service<ElementRegistry>("elementRegistry").getGraphics(shape), start);
      pointer.moveTo({ x: start.x + 20, y: start.y + 40 });
      pointer.moveTo({ x: start.x + 40, y: start.y + 80 });
      return {
        drop() {
          pointer.hover(target);
          pointer.release(target);
        },
        cancel: pressEscape,
      };
    }
    const at = pointer.clickPalette("create.softwareSystem");
    if (kind === "create") pointer.hover(FREE_SPOT);
    else pointer.moveTo({ x: at.x + 4, y: at.y + 4 });
    return {
      drop() {
        pointer.hover(FREE_SPOT);
        pointer.release(FREE_SPOT);
      },
      cancel: pressEscape,
    };
  }

  /** The palette's lasso, armed and waiting for its next press over the canvas. */
  armLasso(): void {
    const pointer = pointerOn(this.diagram());
    const at = pointer.clickPalette("lasso-tool");
    pointer.moveTo({ x: at.x + 60, y: at.y + 60 });
  }

  /** A pan with the palette's hand tool, pressed on free canvas and moved one step at a time. */
  holdPan(): HeldPan {
    const pointer = pointerOn(this.diagram());
    const at = pointer.clickPalette("hand-tool");
    pointer.hover({ x: at.x + 60, y: at.y + 60 });
    pointer.hover(FREE_SPOT);
    const { clientX, clientY } = pointer.client(FREE_SPOT);
    let steps = 0;
    const fire = (type: string, target: EventTarget): void => {
      target.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: clientX + steps * PAN_STEP,
          clientY,
        }),
      );
    };
    fire("mousedown", pointer.svg);
    steps = 1;
    fire("mousemove", document);
    return {
      move() {
        steps += 1;
        fire("mousemove", document);
      },
      drop() {
        fire("mouseup", document);
      },
    };
  }
}
