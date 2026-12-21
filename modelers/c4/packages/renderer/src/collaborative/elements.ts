import type { ElementBounds, ElementInfo, ElementsSurface } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { ElementId, ViewKey } from "@miragon/c4-schema-model";
import type { DocumentStore } from "../document/index.js";
import type { C4Engine } from "../engine/index.js";
import type { Gestures } from "../gestures/index.js";
import type { Modeler } from "../viewer/index.js";
import type { NavigatedViewer } from "../viewer/index.js";
import type { SceneService } from "../scene/index.js";
import {
  isBoundaryShape,
  isElementShape,
  type C4BoundaryShape,
  type C4ElementShape,
} from "../model/index.js";
import type { ViewService } from "../views/index.js";
import { boundaryCanvasId } from "../model/index.js";

/** The elements surface with `bounds`, which every mount of this renderer answers. */
export type DiagramElementsSurface = ElementsSurface & Required<Pick<ElementsSurface, "bounds">>;

type DrawnShape = C4ElementShape | C4BoundaryShape;

interface SelectionListeners {
  subscribe(callback: (selected: unknown[]) => void): () => void;
}

/**
 * The contract's `elements` (SPEC 1.10): the elements of the view shown, by document id. A
 * boundary stands for its scope element (`boundary:<id>` is `<id>`); relationships are not
 * listed. `reveal` of an element the view does not show switches to a written view that shows
 * it, unless the user's action is being applied.
 */
export class C4ElementsSurface implements DiagramElementsSurface {
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  readonly #views: ViewService;
  readonly #scenes: SceneService;
  readonly #store: DocumentStore;
  readonly #engine: C4Engine;
  readonly #gestures: Gestures | undefined;
  readonly #selections: SelectionListeners;
  readonly #isDestroyed: () => boolean;

  constructor(
    diagram: Modeler | NavigatedViewer,
    selections: SelectionListeners,
    isDestroyed: () => boolean,
  ) {
    this.#canvas = diagram.get<Canvas>("canvas");
    this.#elementRegistry = diagram.get<ElementRegistry>("elementRegistry");
    this.#selection = diagram.get<Selection>("selection");
    this.#views = diagram.get<ViewService>("c4Views");
    this.#scenes = diagram.get<SceneService>("c4Scene");
    this.#store = diagram.get<DocumentStore>("c4Document");
    this.#engine = diagram.get<C4Engine>("c4Engine");
    this.#gestures = diagram.getOptional<Gestures>("gestures");
    this.#selections = selections;
    this.#isDestroyed = isDestroyed;
  }

  // Own properties, not methods: a host may take the surface's functions apart from it.
  readonly list = (): ElementInfo[] => (this.#isDestroyed() ? [] : this.#listed());

  readonly reveal = (id: string): boolean => {
    if (this.#isDestroyed()) return false;
    const shown = this.#shapeOf(id);
    if (shown) {
      this.#select(shown);
      return true;
    }
    // A switch during the user's action would pull the canvas out from under it.
    if (this.#gestures?.isActionRunning()) return false;
    const target = this.#viewShowing(id);
    if (target === undefined || !this.#views.open(target, { cause: "reveal" })) return false;
    const revealed = this.#isDestroyed() ? undefined : this.#shapeOf(id);
    if (!revealed) return false;
    this.#select(revealed);
    return true;
  };

  readonly selection = (): string[] =>
    this.#isDestroyed() ? [] : C4ElementsSurface.#idsOf(this.#selection.get());

  readonly onSelection = (callback: (ids: string[]) => void): (() => void) =>
    this.#selections.subscribe((selected) => callback(C4ElementsSurface.#idsOf(selected)));

  readonly bounds = (id: string): ElementBounds | undefined => {
    const shape = this.#isDestroyed() ? undefined : this.#shapeOf(id);
    return shape && { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  };

  /** An element of the view shown, else the boundary that frames its members. */
  #shapeOf(id: string): DrawnShape | undefined {
    const element = this.#elementRegistry.get(id);
    if (isElementShape(element)) return element;
    const boundary = this.#elementRegistry.get(boundaryCanvasId(id));
    return isBoundaryShape(boundary) ? boundary : undefined;
  }

  static #idsOf(selected: readonly unknown[]): string[] {
    return [
      ...new Set(
        selected.flatMap((element) =>
          isElementShape(element) || isBoundaryShape(element) ? [element.c4.id] : [],
        ),
      ),
    ];
  }

  /** Element shapes in document order first, so `list()[0]` is deletable; then boundaries. */
  #listed(): ElementInfo[] {
    const scene = this.#scenes.current();
    const seen = new Set<string>();
    const infos: ElementInfo[] = [];
    for (const item of [...scene.elements, ...scene.boundaries]) {
      if (seen.has(item.id) || !this.#shapeOf(item.id)) continue;
      seen.add(item.id);
      infos.push({ id: item.id, name: item.name });
    }
    return infos;
  }

  #select(shape: DrawnShape): void {
    this.#selection.select(shape);
    this.#canvas.scrollToElement(shape);
  }

  /** The first written editable view that shows `id`, the default view first (SPEC 1.7). */
  #viewShowing(id: ElementId): ViewKey | undefined {
    const catalog = this.#views.catalog();
    const fallback = catalog.defaultView();
    const { workspace } = this.#store.current().parse;
    const candidates = [fallback, ...catalog.list().filter((entry) => entry !== fallback)];
    return candidates.find((entry) => {
      if (entry.state !== "written" || !entry.editable) return false;
      const members = this.#engine.members(workspace, entry);
      return (
        members.elements.includes(id) ||
        members.boundaries.some((boundary) => boundary.elementId === id)
      );
    })?.key;
  }
}
