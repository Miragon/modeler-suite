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
const PRESENCE_LAYER_CLASS = "cd-shell-presence";
const REDRAW_EVENTS = ["import.done", "elements.changed", "canvas.viewbox.changed"];
/** The outline's distance from the element's box, on screen, as designIQ's web draws it. */
const OUTLINE_GAP = 3;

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

/**
 * The peers' selections over the canvas: an outline per element in the peer's colour, dashed for an
 * agent, and the peer's name above the first one, since a peer that shares its selection only has
 * no pointer to carry it. The layer is HTML beside the canvas's SVG, so no export of the diagram
 * can take it along. Ids the surface has no box for are left out.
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
    const [first] = outlines;
    if (!first) return undefined;
    const name = PeersLayer.#placed("name", first);
    name.textContent = presenceLabel(peer.user.name);
    element.append(...outlines.map((box) => PeersLayer.#outline(box)), name);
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

  static #outline(box: ScreenBox): HTMLElement {
    const outline = PeersLayer.#placed("outline", box);
    outline.style.width = `${box.width}px`;
    outline.style.height = `${box.height}px`;
    return outline;
  }

  static #placed(part: string, { left, top }: Pick<ScreenBox, "left" | "top">): HTMLElement {
    const element = document.createElement("div");
    element.className = `${PRESENCE_LAYER_CLASS}__${part}`;
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    return element;
  }
}

/** One editor in the room of its document: what it shares, and the layer of the peers. */
class EditorPresence implements IdePresence {
  readonly #elements: IdeElementsSurface;
  readonly #presence: PresenceSurface;
  readonly #eventBus: EventBusLike;
  readonly #peers: PeersLayer;
  readonly #stopSelection: () => void;
  #quiet = 0;
  #destroyed = false;
  #published: string | undefined;

  constructor(diagram: InjectorLike, elements: IdeElementsSurface, presence: PresenceSurface) {
    this.#elements = elements;
    this.#presence = presence;
    this.#eventBus = diagram.get<EventBusLike>("eventBus");
    this.#stopSelection = elements.onSelection(this.#publish);
    // A rename gives the selected element another id without a new selection.
    this.#eventBus.on("commandStack.changed", this.#publish);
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
    this.#stopSelection();
    this.#eventBus.off("commandStack.changed", this.#publish);
    this.#peers.destroy();
    this.#presence.setLocal(null);
  }

  readonly #publish = (): void => {
    if (this.#quiet > 0 || this.#destroyed) return;
    let selection: string[];
    try {
      selection = this.#elements.selection().slice(0, PRESENCE_MAX_SELECTION);
    } catch {
      return;
    }
    const key = JSON.stringify(selection);
    if (key === this.#published) return;
    this.#published = key;
    this.#presence.setLocal({ selection });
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
  if (!elements || !presence) return { quiet: (task) => task(), destroy: () => undefined };
  return new EditorPresence(diagram, elements, presence);
}
