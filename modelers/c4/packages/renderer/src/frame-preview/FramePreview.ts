import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import type { Injector } from "didi";
import type { ViewFrame } from "@miragon/c4-layout";
import type { Box, ElementId, ViewMembers } from "@miragon/c4-schema-model";
import type { DocumentStore } from "../document/index.js";
import { FRAMES_LAYER, FRAMES_LAYER_INDEX } from "../draw/index.js";
import { ShapeGeometry } from "../draw/index.js";
import { Svg } from "../draw/index.js";
import type { C4Engine } from "../engine/index.js";
import { BREADCRUMBS_CLASS } from "../navigation/index.js";
import { HIDDEN_RELATIONSHIPS_CLASS } from "../navigation/index.js";
import {
  c4ReferenceOf,
  isBoundaryShape,
  isElementShape,
  type SceneBoundary,
  type SceneGroup,
} from "../model/index.js";
import type { C4SceneService, C4Views } from "../model/index.js";
import type { ChipSurroundings } from "./chipPlace.js";
import { CreatedMembers } from "./createdMembers.js";
import { FrameCaption } from "./frameCaption.js";
import "./feedback.css";
import { boundaryCanvasId } from "../model/index.js";

/** After diagram-js's move, create and resize settled the drag (snapping included). */
const AFTER_THE_DRAG = 250;

const FRAME_PREVIEW_LAYER = "c4-frame-preview";
/** Above the plane: a warning frame stays visible over the elements it runs across. */
const FRAME_PREVIEW_LAYER_INDEX = 1;

const FRAME_PREVIEW_CLASS = "c4-frame-preview";
const FRAME_WARNING_CLASS = "c4-frame-preview-warning";
/** One previewed frame: its outline, its caption and, when it warns, the chip that says why. */
const FRAME_PREVIEW_ITEM_CLASS = "c4-frame-preview-item";
/** The frame as it was drawn before the drag, faded while its preview shows. */
const STALE_FRAME_CLASS = "c4-frame-stale";

/** Between a warning chip and the host's chrome, as the breadcrumb keeps from an island. */
const CHROME_GAP = 8;

const BOUNDARY_RADIUS = 6;
const GROUP_RADIUS = 8;
const PREVIEW_STROKE = 2;

interface MoveContext {
  shapes?: Element[];
}

interface CreateContext {
  shape?: Shape;
}

interface ResizeContext {
  shape?: Shape;
  newBounds?: Box;
}

interface DragEvent<Context> {
  context?: Context;
  dx?: number;
  dy?: number;
  x?: number;
  y?: number;
  hover?: unknown;
}

/** What one drag compares against: the frames of the view as drawn when it started. */
interface DragBase {
  readonly members: ViewMembers;
  readonly boxes: ReadonlyMap<ElementId, Box>;
  readonly boundaries: ReadonlyMap<ElementId, Box>;
  readonly groups: ReadonlyMap<string, Box>;
  readonly boundaryLooks: ReadonlyMap<ElementId, SceneBoundary>;
  readonly groupLooks: ReadonlyMap<string, SceneGroup>;
  /** The names a warning gives the elements a frame would run over. */
  readonly names: ReadonlyMap<ElementId, string>;
  /**
   * The host's chrome over the canvas when the drag started, in pixels from the container's top
   * left: it stays put while the drag runs, and reading it on every move would force a layout.
   */
  readonly chrome: readonly ScreenBox[];
}

interface DropDraft {
  readonly members: ViewMembers;
  readonly boxes: ReadonlyMap<ElementId, Box>;
  readonly boundaries: ReadonlyMap<ElementId, Box>;
  /** The boundaries the drag carries along. */
  readonly carried: ReadonlySet<ElementId>;
  readonly dragged: ReadonlySet<ElementId>;
  /** The names of elements the drop creates. */
  readonly createdNames?: Readonly<Record<ElementId, string>>;
}

interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const KIND_WORDS: Readonly<Record<string, string>> = {
  person: "person",
  softwareSystem: "software system",
  container: "container",
  component: "component",
};

/**
 * The live frames of a drag (SPEC 4.3): every frame the drop would change is drawn where it will
 * be, dashed in the interaction colour, while the frame as drawn now fades. A frame that would run
 * over an element it does not hold is drawn in the danger colour: Structurizr allows it, so the
 * drop goes through, but the user sees it first. Nothing here runs a layout.
 */
export default class FramePreview {
  static $inject = ["eventBus", "canvas", "elementRegistry", "injector"];

  private base: DragBase | undefined;
  private readonly stale = new Set<string>();

  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly injector: Injector,
  ) {
    eventBus.on("shape.move.start", AFTER_THE_DRAG, () => this.start());
    eventBus.on("shape.move.move", AFTER_THE_DRAG, (event: DragEvent<MoveContext>) =>
      this.previewMove(event),
    );
    eventBus.on("create.start", AFTER_THE_DRAG, () => this.start());
    eventBus.on("create.move", AFTER_THE_DRAG, (event: DragEvent<CreateContext>) =>
      this.previewCreate(event),
    );
    eventBus.on("create.out", () => this.clear());
    eventBus.on("resize.start", AFTER_THE_DRAG, () => this.start());
    eventBus.on("resize.move", AFTER_THE_DRAG, (event: DragEvent<ResizeContext>) =>
      this.previewResize(event),
    );
    eventBus.on(["shape.move.cleanup", "create.cleanup", "resize.cleanup"], () => this.end());
    eventBus.on(["diagram.clear", "diagram.destroy"], () => this.end());
  }

  private start(): void {
    this.end();
    const scene = this.injector.get<C4SceneService>("c4Scene", false)?.current();
    if (!scene) return;
    const engine = this.injector.get<C4Engine>("c4Engine");
    const { workspace } = this.injector.get<DocumentStore>("c4Document").current().parse;
    const view = this.injector.get<C4Views>("c4Views").active();
    this.base = {
      members: engine.members(workspace, view),
      boxes: scene.boxes,
      boundaries: new Map(scene.boundaries.map((boundary) => [boundary.id, boundary.box])),
      groups: new Map(scene.groups.map((group) => [group.key, group.box])),
      boundaryLooks: new Map(scene.boundaries.map((boundary) => [boundary.id, boundary])),
      groupLooks: new Map(scene.groups.map((group) => [group.key, group])),
      names: new Map(scene.elements.map((element) => [element.id, element.name])),
      chrome: this.chromeOverCanvas(),
    };
  }

  /**
   * The breadcrumb, the chip after it and the shell's islands (what it marks `data-chrome` in its
   * root) that show over the canvas: a warning chip under them would be hidden, since HTML draws
   * over the canvas.
   */
  private chromeOverCanvas(): ScreenBox[] {
    const container = this.canvas.getContainer();
    const bounds = container.getBoundingClientRect();
    const root = container.closest(".cd-shell");
    const candidates = [
      container.querySelector(`nav.${BREADCRUMBS_CLASS}`),
      container.querySelector(`.${HIDDEN_RELATIONSHIPS_CLASS}:not([data-covered])`),
      ...(root ? root.querySelectorAll("[data-chrome]") : []),
    ];
    const chrome: ScreenBox[] = [];
    for (const node of candidates) {
      if (!(node instanceof HTMLElement) || node.contains(container) || !FramePreview.isShown(node))
        continue;
      const box = node.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      chrome.push({
        left: box.left - bounds.left - CHROME_GAP,
        top: box.top - bounds.top - CHROME_GAP,
        right: box.right - bounds.left + CHROME_GAP,
        bottom: box.bottom - bounds.top + CHROME_GAP,
      });
    }
    return chrome;
  }

  /** The chrome and the visible canvas in diagram units at the current zoom and scroll. */
  private chipSurroundings(base: DragBase): ChipSurroundings | undefined {
    const { width, height } = this.canvas.getSize();
    if (!(width > 0 && height > 0)) return undefined;
    const { x, y, scale } = this.canvas.viewbox();
    return {
      visible: { x, y, width: width / scale, height: height / scale },
      chrome: base.chrome.map((box) => ({
        x: x + box.left / scale,
        y: y + box.top / scale,
        width: (box.right - box.left) / scale,
        height: (box.bottom - box.top) / scale,
      })),
    };
  }

  private previewMove(event: DragEvent<MoveContext>): void {
    const base = this.base;
    const shapes = event.context?.shapes;
    if (!base || !shapes) return;
    const dx = event.dx ?? 0;
    const dy = event.dy ?? 0;
    const boxes = new Map(base.boxes);
    const boundaries = new Map(base.boundaries);
    const carried = new Set<ElementId>();
    const moved = new Set<ElementId>();
    for (const shape of shapes) {
      if (isElementShape(shape)) {
        moved.add(shape.c4.id);
        boxes.set(shape.c4.id, FramePreview.movedBox(shape, dx, dy));
      }
      if (isBoundaryShape(shape)) {
        carried.add(shape.c4.id);
        boundaries.set(shape.c4.id, FramePreview.movedBox(shape, dx, dy));
      }
    }
    this.draw(base, { members: base.members, boxes, boundaries, carried, dragged: moved });
  }

  private previewCreate(event: DragEvent<CreateContext>): void {
    const base = this.base;
    const shape = event.context?.shape;
    const reference = c4ReferenceOf(shape);
    if (!base || !shape || reference?.role !== "preview") return;
    if (!event.hover || event.x === undefined || event.y === undefined) {
      this.clear();
      return;
    }
    const { workspace } = this.injector.get<DocumentStore>("c4Document").current().parse;
    const view = this.injector.get<C4Views>("c4Views").active();
    const parentId = CreatedMembers.createdParentId(reference.kind, view, workspace);
    const members = new CreatedMembers(base.members).membersWithCreated(shape.id, parentId);
    const boxes = new Map(base.boxes);
    boxes.set(shape.id, {
      x: event.x + shape.x,
      y: event.y + shape.y,
      width: shape.width,
      height: shape.height,
    });
    const name = reference.name ?? `the new ${KIND_WORDS[reference.kind] ?? "element"}`;
    this.draw(base, {
      members,
      boxes,
      boundaries: base.boundaries,
      carried: new Set(),
      dragged: new Set([shape.id]),
      createdNames: { [shape.id]: name },
    });
  }

  private previewResize(event: DragEvent<ResizeContext>): void {
    const base = this.base;
    const shape = event.context?.shape;
    const bounds = event.context?.newBounds;
    if (!base || !isElementShape(shape) || !bounds) return;
    const boxes = new Map(base.boxes);
    boxes.set(shape.c4.id, {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    });
    this.draw(base, {
      members: base.members,
      boxes,
      boundaries: base.boundaries,
      carried: new Set(),
      dragged: new Set([shape.c4.id]),
    });
  }

  /**
   * Draws each frame the drop changes, and each frame the dragged elements would end up over
   * without belonging to it: a frame that stays put still makes a stranger look like a member. A
   * boundary the drag carries along shows in diagram-js's own drag preview already, so it is drawn
   * only when its frame differs from that or warns.
   */
  private draw(base: DragBase, drop: DropDraft): void {
    const { members, boxes, boundaries, carried, dragged, createdNames = {} } = drop;
    const frames = this.injector.get<C4Engine>("c4Engine").frames(members, boxes, boundaries);
    const nameOf = (id: ElementId) => createdNames[id] ?? base.names.get(id) ?? id;
    const layer = this.previewLayer();
    new Svg(layer).clearChildren();
    const stale = new Set<string>();
    const strayedInto = (frame: ViewFrame) => frame.intruders.some((id) => dragged.has(id));
    const surroundings = this.chipSurroundings(base);
    for (const [id, frame] of frames.boundaries) {
      const before = base.boundaries.get(id);
      if (before && FramePreview.sameBox(before, frame.box) && !strayedInto(frame)) continue;
      const shown = boundaries.get(id);
      const warns = frame.intruders.length > 0;
      if (carried.has(id) && shown && FramePreview.sameBox(shown, frame.box) && !warns) continue;
      const item = new Svg(layer).append(Svg.element("g", { class: FRAME_PREVIEW_ITEM_CLASS }));
      new Svg(item).append(FramePreview.frameNode(frame, BOUNDARY_RADIUS, { "data-boundary": id }));
      const look = base.boundaryLooks.get(id);
      if (look) new FrameCaption(item).appendBoundaryCaption(look, frame.box);
      if (warns) {
        new FrameCaption(item).appendWarningChip(
          frame.box,
          FrameCaption.overlapText(frame.intruders.map(nameOf)),
          {
            roomInside: true,
            surroundings,
          },
        );
      }
      if (!carried.has(id)) stale.add(boundaryCanvasId(id));
    }
    for (const [key, frame] of frames.groups) {
      const before = base.groups.get(key);
      if (before && FramePreview.sameBox(before, frame.box) && !strayedInto(frame)) continue;
      const item = new Svg(layer).append(Svg.element("g", { class: FRAME_PREVIEW_ITEM_CLASS }));
      new Svg(item).append(FramePreview.frameNode(frame, GROUP_RADIUS, { "data-group": key }));
      const look = base.groupLooks.get(key);
      if (look) new FrameCaption(item).appendGroupCaption(look, frame.box);
      if (frame.intruders.length > 0) {
        new FrameCaption(item).appendWarningChip(
          frame.box,
          FrameCaption.overlapText(frame.intruders.map(nameOf)),
          {
            surroundings,
          },
        );
      }
      stale.add(FramePreview.groupSelector(key));
    }
    this.markStale(stale);
  }

  private markStale(next: ReadonlySet<string>): void {
    for (const key of this.stale) {
      if (!next.has(key)) this.setStale(key, false);
    }
    for (const key of next) {
      if (!this.stale.has(key)) this.setStale(key, true);
    }
  }

  private setStale(key: string, stale: boolean): void {
    if (stale) this.stale.add(key);
    else this.stale.delete(key);
    if (key.startsWith(GROUP_SELECTOR_PREFIX)) {
      const node = this.framesLayer().querySelector(key.slice(GROUP_SELECTOR_PREFIX.length));
      node?.classList.toggle(STALE_FRAME_CLASS, stale);
      return;
    }
    if (!this.elementRegistry.get(key)) return;
    if (stale) this.canvas.addMarker(key, STALE_FRAME_CLASS);
    else this.canvas.removeMarker(key, STALE_FRAME_CLASS);
  }

  private clear(): void {
    new Svg(this.previewLayer()).clearChildren();
    this.markStale(new Set());
  }

  private end(): void {
    if (this.base === undefined && this.stale.size === 0) return;
    this.base = undefined;
    this.clear();
  }

  private previewLayer(): SVGGElement {
    const layer = this.canvas.getLayer(
      FRAME_PREVIEW_LAYER,
      FRAME_PREVIEW_LAYER_INDEX,
    ) as SVGGElement;
    layer.setAttribute("pointer-events", "none");
    return layer;
  }

  private framesLayer(): SVGGElement {
    return this.canvas.getLayer(FRAMES_LAYER, FRAMES_LAYER_INDEX) as SVGGElement;
  }

  private static groupSelector(key: string): string {
    return `${GROUP_SELECTOR_PREFIX}[data-group="${CSS.escape(key)}"]`;
  }

  private static isShown(element: HTMLElement): boolean {
    if (element.hidden) return false;
    if (typeof element.checkVisibility === "function") {
      return element.checkVisibility({ visibilityProperty: true });
    }
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  private static frameNode(
    frame: ViewFrame,
    radius: number,
    data: Readonly<Record<string, string>>,
  ): SVGPathElement {
    const inset = PREVIEW_STROKE / 2;
    const warns = frame.intruders.length > 0;
    return Svg.element("path", {
      class: warns ? `${FRAME_PREVIEW_CLASS} ${FRAME_WARNING_CLASS}` : FRAME_PREVIEW_CLASS,
      d: ShapeGeometry.rectanglePath(
        {
          x: frame.box.x + inset,
          y: frame.box.y + inset,
          width: frame.box.width - PREVIEW_STROKE,
          height: frame.box.height - PREVIEW_STROKE,
        },
        radius,
      ),
      fill: "none",
      "stroke-width": PREVIEW_STROKE,
      ...data,
    });
  }

  private static movedBox(shape: Box, dx: number, dy: number): Box {
    return { x: shape.x + dx, y: shape.y + dy, width: shape.width, height: shape.height };
  }

  private static sameBox(a: Box, b: Box): boolean {
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
  }
}

const GROUP_SELECTOR_PREFIX = "group:";
