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
export const PRESENCE_LAYER_CLASS = "cd-shell-presence";
const REDRAW_EVENTS = ["import.done", "elements.changed", "canvas.viewbox.changed"];
/** The outline's distance from the element's box, on screen, as designIQ's web draws it. */
const OUTLINE_GAP = 3;
/** A pointer move goes out at most this often: the room repeats the whole canvas with every one. */
export const PRESENCE_POINTER_MS = 33;
/** designIQ's pointer glyph, the one its web canvases and the board draw. */
const ARROW = "M0,0 L0,14 L4,10.5 L6.5,16 L9,15 L6.5,9.5 L11,9.5 Z";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const noPresence: IdePresence = { quiet: (task) => task(), destroy: () => undefined };

function peerElement(peer: PresencePeer): HTMLElement {
  const element = document.createElement("div");
  element.className = `${PRESENCE_LAYER_CLASS}__peer`;
  element.dataset.peer = String(peer.clientId);
  if (peer.user.kind === "agent") element.dataset.agent = "true";
  const color = presenceColor(peer.user.color);
  if (color) element.style.setProperty("--modeler-shell-presence-color", color);
  return element;
}

function placed(className: string, left: number, top: number): HTMLElement {
  const element = document.createElement("div");
  element.className = className;
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  return element;
}

function nameOf(peer: PresencePeer): HTMLElement {
  const name = document.createElement("div");
  name.className = `${PRESENCE_LAYER_CLASS}__name`;
  name.textContent = presenceLabel(peer.user.name);
  return name;
}

function nameAbove(peer: PresencePeer, left: number, top: number): HTMLElement {
  const name = placed(`${PRESENCE_LAYER_CLASS}__name`, left, top);
  name.textContent = presenceLabel(peer.user.name);
  return name;
}

function isFinitePoint(value: unknown): value is Point {
  if (typeof value !== "object" || value === null) return false;
  const { x, y } = value as Record<string, unknown>;
  return typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y);
}

function pointerOf(peer: PresencePeer, left: number, top: number): HTMLElement {
  const pointer = placed(`${PRESENCE_LAYER_CLASS}__cursor`, left, top);
  const arrow = document.createElementNS(SVG_NAMESPACE, "svg");
  arrow.setAttribute("class", `${PRESENCE_LAYER_CLASS}__arrow`);
  arrow.setAttribute("width", "12");
  arrow.setAttribute("height", "17");
  arrow.setAttribute("viewBox", "0 0 12 17");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", ARROW);
  arrow.append(path);
  // the stylesheet sets the name beside the arrow
  pointer.append(arrow, nameOf(peer));
  return pointer;
}

/**
 * Draws the peers over the canvas: an outline per selected element in the peer's colour, dashed
 * for an agent, and the peer's pointer with the name beside it. A peer without a pointer (an
 * agent, an editor that shares its selection only, a pointer off the canvas) is named above its
 * first outline instead. The layer is HTML beside the canvas's SVG, so no export of the diagram
 * can take it along. Ids the surface has no box for are left out.
 */
function drawPeers(
  diagram: InjectorLike,
  elements: IdeElementsSurface,
  presence: PresenceSurface,
): () => void {
  const canvas = diagram.get<CanvasLike>("canvas");
  const eventBus = diagram.get<EventBusLike>("eventBus");
  const container = canvas.getContainer();
  const layer = document.createElement("div");
  layer.className = PRESENCE_LAYER_CLASS;
  layer.setAttribute("aria-hidden", "true");
  const svg = container.querySelector(":scope > svg");
  if (svg) svg.after(layer);
  else container.append(layer);

  let peers: PresencePeer[] = [];
  let frame = 0;

  function peerDrawing(peer: PresencePeer, view: { x: number; y: number; scale: number }) {
    const element = peerElement(peer);
    let first: { left: number; top: number } | undefined;
    const selection = Array.isArray(peer.canvas?.selection) ? peer.canvas.selection : [];
    for (const id of selection.slice(0, PRESENCE_MAX_SELECTION)) {
      const box = typeof id === "string" ? elements.bounds?.(id) : undefined;
      if (!box) continue;
      const left = (box.x - view.x) * view.scale - OUTLINE_GAP;
      const top = (box.y - view.y) * view.scale - OUTLINE_GAP;
      const outline = placed(`${PRESENCE_LAYER_CLASS}__outline`, left, top);
      outline.style.width = `${box.width * view.scale + 2 * OUTLINE_GAP}px`;
      outline.style.height = `${box.height * view.scale + 2 * OUTLINE_GAP}px`;
      element.append(outline);
      first ??= { left, top };
    }
    const cursor = peer.canvas?.cursor;
    if (isFinitePoint(cursor)) {
      const left = (cursor.x - view.x) * view.scale;
      const top = (cursor.y - view.y) * view.scale;
      element.append(pointerOf(peer, left, top));
    } else if (first) element.append(nameAbove(peer, first.left, first.top));
    else return undefined;
    return element;
  }

  function render(): void {
    frame = 0;
    const drawn: HTMLElement[] = [];
    try {
      const view = canvas.viewbox();
      for (const peer of peers) {
        if (!peer?.user || !peer.canvas) continue;
        const element = peerDrawing(peer, view);
        if (element) drawn.push(element);
      }
    } catch (error) {
      console.error("@miragon/modeler-shell: the peers could not be drawn", error);
      drawn.length = 0;
    }
    layer.replaceChildren(...drawn);
  }
  const schedule = (): void => {
    if (frame === 0) frame = requestAnimationFrame(render);
  };

  eventBus.on(REDRAW_EVENTS, schedule);
  const stopPeers = presence.onRemote((next) => {
    peers = Array.isArray(next) ? next : [];
    schedule();
  });
  return () => {
    stopPeers();
    eventBus.off(REDRAW_EVENTS, schedule);
    if (frame !== 0) cancelAnimationFrame(frame);
    layer.remove();
  };
}

/** The pointer in diagram coordinates, to a tenth as designIQ's web rounds it. */
function diagramPoint(
  canvas: CanvasLike,
  client: { clientX: number; clientY: number },
): Point | null {
  const view = canvas.viewbox();
  const scale = view.scale || 1;
  const frame = canvas.getContainer().getBoundingClientRect();
  const x = Math.round((view.x + (client.clientX - frame.left) / scale) * 10) / 10;
  const y = Math.round((view.y + (client.clientY - frame.top) / scale) * 10) / 10;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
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
  if (!elements || !presence) return noPresence;
  const eventBus = diagram.get<EventBusLike>("eventBus");
  const canvas = diagram.get<CanvasLike>("canvas");
  const container = canvas.getContainer();
  let quiet = 0;
  let destroyed = false;
  let published: string | undefined;
  let cursor: Point | null = null;
  let client: { clientX: number; clientY: number } | null = null;
  let lastPublish = Number.NEGATIVE_INFINITY;
  let trailing: ReturnType<typeof setTimeout> | undefined;

  const publish = (): void => {
    clearTimeout(trailing);
    trailing = undefined;
    if (quiet > 0 || destroyed) return;
    let selection: string[];
    try {
      selection = elements.selection().slice(0, PRESENCE_MAX_SELECTION);
    } catch {
      return;
    }
    const canvasState: PresenceCanvas = cursor ? { selection, cursor } : { selection };
    // A rename gives the selected element another id without a new selection.
    const key = JSON.stringify(canvasState);
    if (key === published) return;
    published = key;
    lastPublish = Date.now();
    presence.setLocal(canvasState);
  };
  const publishPointer = (): void => {
    const due = lastPublish + PRESENCE_POINTER_MS - Date.now();
    if (due <= 0) publish();
    else trailing ??= setTimeout(publish, due);
  };

  const pointAt = (): void => {
    try {
      cursor = client ? diagramPoint(canvas, client) : null;
    } catch {
      cursor = null;
    }
    publishPointer();
  };
  const onPointerMove = (event: PointerEvent): void => {
    client = { clientX: event.clientX, clientY: event.clientY };
    pointAt();
  };
  // a wheel, a key or the fit moves the diagram under a pointer that stands still
  const onViewMoved = (): void => {
    if (cursor !== null) pointAt();
  };
  const onPointerLeave = (): void => {
    client = null;
    if (cursor === null) return;
    cursor = null;
    publish();
  };

  const stopSelection = elements.onSelection(publish);
  eventBus.on("commandStack.changed", publish);
  eventBus.on("canvas.viewbox.changed", onViewMoved);
  container.addEventListener("pointermove", onPointerMove, { passive: true });
  container.addEventListener("pointerleave", onPointerLeave);
  const stopDrawing = drawPeers(diagram, elements, presence);
  publish();

  return {
    async quiet(task) {
      quiet += 1;
      try {
        return await task();
      } finally {
        quiet -= 1;
        publish();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(trailing);
      stopSelection();
      eventBus.off("commandStack.changed", publish);
      eventBus.off("canvas.viewbox.changed", onViewMoved);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      stopDrawing();
      presence.setLocal(null);
    },
  };
}
