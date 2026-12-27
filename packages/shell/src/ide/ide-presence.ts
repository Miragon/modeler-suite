import {
  PRESENCE_MAX_SELECTION,
  presenceColor,
  presenceLabel,
  type Point,
  type PresenceCanvas,
  type PresencePeer,
  type PresenceSurface,
} from "../core/index.js";
import type { CanvasLike, EventBusLike, InjectorLike } from "../diagram-js/index.js";

/**
 * The element surface of `@miragon/modeler-api` (`CollaborativeModeler.elements`) as far as
 * presence reads it: ids are the model's own element ids, never diagram-js canvas ids.
 */
export interface IdeElementsSurface {
  selection(): string[];
  onSelection(listener: (ids: string[]) => void): () => void;
  /** The element's box in diagram coordinates on the live canvas; without it no peer is drawn. */
  bounds?(id: string): { x: number; y: number; width: number; height: number } | undefined;
}

/** What `mountIdeEditor` does with the room of its document. */
export interface IdePresence {
  /**
   * Runs `task` without publishing the selection it changes on the way (an import clears and
   * selects again, a picture export hides the selection), then publishes the selection it left.
   */
  quiet<T>(task: () => Promise<T>): Promise<T>;
  destroy(): void;
}

/** The layer's class; the kit's leftover check expects it gone with the diagram. */
const PRESENCE_LAYER_CLASS = "cd-shell-presence";
const REDRAW_EVENTS = ["import.done", "elements.changed", "canvas.viewbox.changed"];
/** The outline's distance from the element's box, on screen, as designIQ's web draws it. */
const OUTLINE_GAP = 3;
/** A pointer move goes out at most this often: the room repeats the whole canvas with every one. */
const PRESENCE_POINTER_MS = 33;
/** designIQ's pointer glyph, the one its web canvases and the board draw. */
const ARROW = "M0,0 L0,14 L4,10.5 L6.5,16 L9,15 L6.5,9.5 L11,9.5 Z";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface View {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

type ClientPoint = Pick<PointerEvent, "clientX" | "clientY">;

/**
 * The peers over the canvas: an outline per selected element in the peer's colour, dashed for an
 * agent, and the peer's pointer with the name beside it. A peer without a pointer (an agent, an
 * editor that shares its selection only, a pointer off the canvas) is named above its first outline
 * instead. The layer is HTML beside the canvas's SVG, so no export of the diagram can take it
 * along. Ids the surface has no box for are left out.
 */
class PeersLayer {
  readonly #canvas: CanvasLike;
  readonly #eventBus: EventBusLike;
  readonly #elements: IdeElementsSurface;
  readonly #layer: HTMLElement;
  readonly #stopPeers: () => void;
  #peers: PresencePeer[] = [];
  #frame = 0;

  constructor(diagram: InjectorLike, elements: IdeElementsSurface, presence: PresenceSurface) {
    this.#canvas = diagram.get<CanvasLike>("canvas");
    this.#eventBus = diagram.get<EventBusLike>("eventBus");
    this.#elements = elements;
    this.#layer = PeersLayer.#layerIn(this.#canvas.getContainer());
    this.#eventBus.on(REDRAW_EVENTS, this.#schedule);
    this.#stopPeers = presence.onRemote((peers) => {
      this.#peers = Array.isArray(peers) ? peers : [];
      this.#schedule();
    });
  }

  destroy(): void {
    this.#stopPeers();
    this.#eventBus.off(REDRAW_EVENTS, this.#schedule);
    if (this.#frame !== 0) cancelAnimationFrame(this.#frame);
    this.#layer.remove();
  }

  static #layerIn(container: HTMLElement): HTMLElement {
    const layer = document.createElement("div");
    layer.className = PRESENCE_LAYER_CLASS;
    layer.setAttribute("aria-hidden", "true");
    const svg = container.querySelector(":scope > svg");
    if (svg) svg.after(layer);
    else container.append(layer);
    return layer;
  }

  readonly #schedule = (): void => {
    if (this.#frame === 0) this.#frame = requestAnimationFrame(this.#render);
  };

  readonly #render = (): void => {
    this.#frame = 0;
    const drawn: HTMLElement[] = [];
    try {
      const view = this.#canvas.viewbox();
      for (const peer of this.#peers) {
        if (!peer?.user || !peer.canvas) continue;
        const element = this.#drawn(peer, view);
        if (element) drawn.push(element);
      }
    } catch (error) {
      console.error("@miragon/modeler-shell: the peers could not be drawn", error);
      drawn.length = 0;
    }
    this.#layer.replaceChildren(...drawn);
  };

  #drawn(peer: PresencePeer, view: View): HTMLElement | undefined {
    const element = PeersLayer.#peerElement(peer);
    const outlines = this.#outlines(peer, view);
    const label = PeersLayer.#pointer(peer, view) ?? PeersLayer.#nameAbove(peer, outlines[0]);
    if (!label) return undefined;
    element.append(...outlines.map((box) => PeersLayer.#outline(box)), label);
    return element;
  }

  /** The boxes on screen of the peer's selected elements. */
  #outlines(peer: PresencePeer, view: View): ScreenBox[] {
    const selection = Array.isArray(peer.canvas?.selection) ? peer.canvas.selection : [];
    return selection.slice(0, PRESENCE_MAX_SELECTION).flatMap((id) => {
      const box = typeof id === "string" ? this.#elements.bounds?.(id) : undefined;
      if (!box) return [];
      return [
        {
          left: (box.x - view.x) * view.scale - OUTLINE_GAP,
          top: (box.y - view.y) * view.scale - OUTLINE_GAP,
          width: box.width * view.scale + 2 * OUTLINE_GAP,
          height: box.height * view.scale + 2 * OUTLINE_GAP,
        },
      ];
    });
  }

  static #peerElement(peer: PresencePeer): HTMLElement {
    const element = document.createElement("div");
    element.className = `${PRESENCE_LAYER_CLASS}__peer`;
    element.dataset.peer = String(peer.clientId);
    if (peer.user.kind === "agent") element.dataset.agent = "true";
    const color = presenceColor(peer.user.color);
    if (color) element.style.setProperty("--modeler-shell-presence-color", color);
    return element;
  }

  static #pointer(peer: PresencePeer, view: View): HTMLElement | undefined {
    const cursor = peer.canvas?.cursor;
    if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return undefined;
    const pointer = PeersLayer.#placed("cursor", {
      left: (cursor.x - view.x) * view.scale,
      top: (cursor.y - view.y) * view.scale,
    });
    // the stylesheet sets the name beside the arrow
    pointer.append(PeersLayer.#arrow(), PeersLayer.#name(peer));
    return pointer;
  }

  static #arrow(): SVGElement {
    const arrow = document.createElementNS(SVG_NAMESPACE, "svg");
    arrow.setAttribute("class", `${PRESENCE_LAYER_CLASS}__arrow`);
    arrow.setAttribute("width", "12");
    arrow.setAttribute("height", "17");
    arrow.setAttribute("viewBox", "0 0 12 17");
    const path = document.createElementNS(SVG_NAMESPACE, "path");
    path.setAttribute("d", ARROW);
    arrow.append(path);
    return arrow;
  }

  static #nameAbove(peer: PresencePeer, outline: ScreenBox | undefined): HTMLElement | undefined {
    if (!outline) return undefined;
    const name = PeersLayer.#name(peer);
    PeersLayer.#place(name, outline);
    return name;
  }

  static #name(peer: PresencePeer): HTMLElement {
    const name = PeersLayer.#part("name");
    name.textContent = presenceLabel(peer.user.name);
    return name;
  }

  static #outline(box: ScreenBox): HTMLElement {
    const outline = PeersLayer.#placed("outline", box);
    outline.style.width = `${box.width}px`;
    outline.style.height = `${box.height}px`;
    return outline;
  }

  static #placed(part: string, position: Pick<ScreenBox, "left" | "top">): HTMLElement {
    const element = PeersLayer.#part(part);
    PeersLayer.#place(element, position);
    return element;
  }

  static #part(part: string): HTMLElement {
    const element = document.createElement("div");
    element.className = `${PRESENCE_LAYER_CLASS}__${part}`;
    return element;
  }

  static #place(element: HTMLElement, { left, top }: Pick<ScreenBox, "left" | "top">): void {
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }
}

/** This editor's pointer over the canvas, in diagram coordinates. */
class CanvasPointer {
  readonly #canvas: CanvasLike;
  readonly #eventBus: EventBusLike;
  readonly #container: HTMLElement;
  readonly #onMove: () => void;
  readonly #onLeave: () => void;
  #client: ClientPoint | null = null;
  #point: Point | null = null;

  constructor(diagram: InjectorLike, onMove: () => void, onLeave: () => void) {
    this.#canvas = diagram.get<CanvasLike>("canvas");
    this.#eventBus = diagram.get<EventBusLike>("eventBus");
    this.#container = this.#canvas.getContainer();
    this.#onMove = onMove;
    this.#onLeave = onLeave;
    this.#eventBus.on("canvas.viewbox.changed", this.#viewMoved);
    this.#container.addEventListener("pointermove", this.#moved, { passive: true });
    this.#container.addEventListener("pointerleave", this.#left);
  }

  /** `null` while the pointer is off the canvas. */
  get point(): Point | null {
    return this.#point;
  }

  destroy(): void {
    this.#eventBus.off("canvas.viewbox.changed", this.#viewMoved);
    this.#container.removeEventListener("pointermove", this.#moved);
    this.#container.removeEventListener("pointerleave", this.#left);
  }

  readonly #moved = ({ clientX, clientY }: PointerEvent): void => {
    this.#client = { clientX, clientY };
    this.#locate(this.#client);
  };

  // a wheel, a key or the fit moves the diagram under a pointer that stands still
  readonly #viewMoved = (): void => {
    if (this.#point && this.#client) this.#locate(this.#client);
  };

  readonly #left = (): void => {
    this.#client = null;
    if (!this.#point) return;
    this.#point = null;
    this.#onLeave();
  };

  #locate(client: ClientPoint): void {
    try {
      this.#point = this.#diagramPoint(client);
    } catch {
      this.#point = null;
    }
    this.#onMove();
  }

  /** To a tenth, as designIQ's web rounds it. */
  #diagramPoint({ clientX, clientY }: ClientPoint): Point | null {
    const view = this.#canvas.viewbox();
    const scale = view.scale || 1;
    const frame = this.#container.getBoundingClientRect();
    const x = Math.round((view.x + (clientX - frame.left) / scale) * 10) / 10;
    const y = Math.round((view.y + (clientY - frame.top) / scale) * 10) / 10;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }
}

/** One editor in the room of its document: what it shares, and the layer of the peers. */
class EditorPresence implements IdePresence {
  readonly #elements: IdeElementsSurface;
  readonly #presence: PresenceSurface;
  readonly #eventBus: EventBusLike;
  readonly #pointer: CanvasPointer;
  readonly #peers: PeersLayer;
  readonly #stopSelection: () => void;
  #quiet = 0;
  #destroyed = false;
  #published: string | undefined;
  #publishedAt = Number.NEGATIVE_INFINITY;
  #trailing: ReturnType<typeof setTimeout> | undefined;

  constructor(diagram: InjectorLike, elements: IdeElementsSurface, presence: PresenceSurface) {
    this.#elements = elements;
    this.#presence = presence;
    this.#eventBus = diagram.get<EventBusLike>("eventBus");
    this.#stopSelection = elements.onSelection(this.#publish);
    // A rename gives the selected element another id without a new selection.
    this.#eventBus.on("commandStack.changed", this.#publish);
    this.#pointer = new CanvasPointer(diagram, this.#publishThrottled, this.#publish);
    this.#peers = new PeersLayer(diagram, elements, presence);
    this.#publish();
  }

  async quiet<T>(task: () => Promise<T>): Promise<T> {
    this.#quiet += 1;
    try {
      return await task();
    } finally {
      this.#quiet -= 1;
      this.#publish();
    }
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    clearTimeout(this.#trailing);
    this.#stopSelection();
    this.#eventBus.off("commandStack.changed", this.#publish);
    this.#pointer.destroy();
    this.#peers.destroy();
    this.#presence.setLocal(null);
  }

  readonly #publishThrottled = (): void => {
    const due = this.#publishedAt + PRESENCE_POINTER_MS - Date.now();
    if (due <= 0) this.#publish();
    else this.#trailing ??= setTimeout(this.#publish, due);
  };

  readonly #publish = (): void => {
    clearTimeout(this.#trailing);
    this.#trailing = undefined;
    if (this.#quiet > 0 || this.#destroyed) return;
    let selection: string[];
    try {
      selection = this.#elements.selection().slice(0, PRESENCE_MAX_SELECTION);
    } catch {
      return;
    }
    const cursor = this.#pointer.point;
    const canvas: PresenceCanvas = cursor ? { selection, cursor } : { selection };
    const key = JSON.stringify(canvas);
    if (key === this.#published) return;
    this.#published = key;
    this.#publishedAt = Date.now();
    this.#presence.setLocal(canvas);
  };
}

/**
 * Live presence for an IDE editor on diagram-js: publishes the element surface's selection and
 * the pointer over the canvas, and draws the peers. Nothing without a host's `presence` or a
 * modeler's `elements`.
 */
export function attachIdePresence(
  diagram: InjectorLike,
  elements: IdeElementsSurface | undefined,
  presence: PresenceSurface | undefined,
): IdePresence {
  if (!elements || !presence) return { quiet: (task) => task(), destroy: () => undefined };
  return new EditorPresence(diagram, elements, presence);
}
