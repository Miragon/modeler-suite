import {
  PRESENCE_MAX_SELECTION,
  presenceColor,
  presenceLabel,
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

/**
 * Draws the peers' selections over the canvas: an outline per element in the peer's colour,
 * dashed for an agent, and the peer's name above the first one, since a peer that shares its
 * selection only has no pointer to carry it. The layer is HTML beside the canvas's SVG, so no
 * export of the diagram can take it along. Ids the surface has no box for are left out.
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

  function peerOutlines(peer: PresencePeer, view: { x: number; y: number; scale: number }) {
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
    if (!first) return undefined;
    const name = placed(`${PRESENCE_LAYER_CLASS}__name`, first.left, first.top);
    name.textContent = presenceLabel(peer.user.name);
    element.append(name);
    return element;
  }

  function render(): void {
    frame = 0;
    const drawn: HTMLElement[] = [];
    try {
      const view = canvas.viewbox();
      for (const peer of peers) {
        if (!peer?.user || !peer.canvas) continue;
        const element = peerOutlines(peer, view);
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

/**
 * Live presence for an IDE editor on diagram-js: publishes the element surface's selection (no
 * pointer) and draws the peers. Nothing without a host's `presence` or a modeler's `elements`.
 */
export function attachIdePresence(
  diagram: InjectorLike,
  elements: IdeElementsSurface | undefined,
  presence: PresenceSurface | undefined,
): IdePresence {
  if (!elements || !presence) return noPresence;
  const eventBus = diagram.get<EventBusLike>("eventBus");
  let quiet = 0;
  let destroyed = false;
  let published: string | undefined;

  const publish = (): void => {
    if (quiet > 0 || destroyed) return;
    let selection: string[];
    try {
      selection = elements.selection().slice(0, PRESENCE_MAX_SELECTION);
    } catch {
      return;
    }
    // A rename gives the selected element another id without a new selection.
    const key = JSON.stringify(selection);
    if (key === published) return;
    published = key;
    presence.setLocal({ selection });
  };

  const stopSelection = elements.onSelection(publish);
  eventBus.on("commandStack.changed", publish);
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
      stopSelection();
      eventBus.off("commandStack.changed", publish);
      stopDrawing();
      presence.setLocal(null);
    },
  };
}
