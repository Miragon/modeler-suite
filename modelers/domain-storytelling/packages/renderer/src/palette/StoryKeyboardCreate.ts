import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Create from "diagram-js/lib/features/create/Create";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element as DiagramElement, Shape } from "diagram-js/lib/model/Types";
import type { DiagramPoint, FreeAreaInsets } from "@miragon/modeler-api";
import { isKeyboardClick } from "@miragon/modeler-diagram-js";
import type { Injector } from "didi";
import type { StoryClientState } from "../model/index.js";

/** Guide §5.5: a keyboard-created element lands this far down-right of one already centred there. */
const KEYBOARD_CREATE_OFFSET = 24;

interface DirectEditing {
  activate(element: DiagramElement): boolean;
}

type CreateStart = Create["start"];

/**
 * Enter or Space on a creating palette entry (guide §5.5). egon-core's entries start diagram-js's
 * create, which follows the pointer and never ends without one; a click without a pointer (detail
 * 0, what a keyboard sends) places the element in the centre of the free area instead, selects it,
 * gives the canvas the focus and opens its label editor: one user action, one undo step. A click of
 * the pointer and every other create keep diagram-js's own way.
 */
export default class StoryKeyboardCreate {
  static $inject = ["create", "injector", "domainStoryClientState"];

  constructor(
    create: Create,
    private readonly injector: Injector,
    private readonly state: StoryClientState,
  ) {
    const start: CreateStart = create.start.bind(create);
    create.start = ((event, elements, context) => {
      if (!StoryKeyboardCreate.#isKeyboardClickOnPalette(event) || Array.isArray(elements)) {
        start(event, elements, context);
        return;
      }
      if (!this.state.readOnly) this.placeInFreeArea(elements as Shape);
    }) as CreateStart;
  }

  private placeInFreeArea(shape: Shape): void {
    const canvas = this.injector.get<Canvas>("canvas");
    const position = this.freeAreaCentre(canvas) ?? StoryKeyboardCreate.#visibleCentre(canvas);
    while (this.centreTaken(position)) {
      position.x += KEYBOARD_CREATE_OFFSET;
      position.y += KEYBOARD_CREATE_OFFSET;
    }
    const created = this.injector
      .get<Modeling>("modeling")
      .createShape(shape, position, canvas.getRootElement() as Shape);
    this.injector.get<Selection>("selection").select(created);
    canvas.focus();
    this.injector.get<DirectEditing>("directEditing", false)?.activate(created);
  }

  private freeAreaCentre(canvas: Canvas): DiagramPoint | undefined {
    const area = this.state.freeArea;
    const centre = area?.center
      ? area.center()
      : area?.insets
        ? StoryKeyboardCreate.#centreWithin(canvas, area.insets())
        : undefined;
    return centre && Number.isFinite(centre.x) && Number.isFinite(centre.y)
      ? { x: centre.x, y: centre.y }
      : undefined;
  }

  private centreTaken(point: DiagramPoint): boolean {
    return this.injector
      .get<ElementRegistry>("elementRegistry")
      .filter(
        (element) => "x" in element && !("waypoints" in element) && element.parent !== undefined,
      )
      .some((element) => {
        const shape = element as Shape;
        return (
          Math.abs(shape.x + shape.width / 2 - point.x) < 1 &&
          Math.abs(shape.y + shape.height / 2 - point.y) < 1
        );
      });
  }

  /** The centre of the container without `insets`, in diagram coordinates, as a fit centres. */
  static #centreWithin(canvas: Canvas, insets: FreeAreaInsets): DiagramPoint | undefined {
    const { width, height } = canvas.getSize();
    if (!(width > 0 && height > 0)) return undefined;
    // An axis the insets leave no room on centres in the whole container instead.
    const middle = (size: number, start: number, end: number): number =>
      start + end < size ? start + (size - start - end) / 2 : size / 2;
    const { x, y, scale } = canvas.viewbox();
    return {
      x: x + middle(width, insets.left, insets.right) / scale,
      y: y + middle(height, insets.top, insets.bottom) / scale,
    };
  }

  static #visibleCentre(canvas: Canvas): DiagramPoint {
    const { x, y, width, height } = canvas.viewbox();
    return { x: x + width / 2, y: y + height / 2 };
  }

  /** The click Enter or Space sends to a palette entry: no pointer, detail 0. */
  static #isKeyboardClickOnPalette(event: unknown): boolean {
    if (!(event instanceof MouseEvent) || !isKeyboardClick(event)) return false;
    return event.target instanceof Element && event.target.closest(".djs-palette") !== null;
  }
}
