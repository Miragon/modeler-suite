import type { PresenceCanvas, PresencePeer, PresenceSurface } from "../../core/index.js";
import {
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  isTypedMessage,
  type DocumentWebviewMessage,
} from "../protocol.js";

/** `acquireVsCodeApi()` as far as the presence posts through it. */
export interface PresenceApi {
  postMessage(message: unknown): void;
}

export interface VsCodePresence extends PresenceSurface {
  /** Starts listening to the extension's peers; `setLocal` and `onRemote` start it too. */
  listen(): void;
  /** Stops listening to the extension; the listeners get no further delivery. */
  disconnect(): void;
}

function copyOf(canvas: PresenceCanvas, withPointer: boolean): PresenceCanvas {
  return canvas.cursor && withPointer
    ? { selection: [...canvas.selection], cursor: { x: canvas.cursor.x, y: canvas.cursor.y } }
    : { selection: [...canvas.selection] };
}

/**
 * The page's half of `registerModelerEditor`'s `presence`: the room's peers as the extension
 * posts them, and this editor's canvas for the extension. Nothing is posted before the extension
 * has spoken: without designIQ's handle it never does, so an editor without a room sends no
 * message per pointer move. The pointer goes along only while the extension's peers say
 * `cursors: true`, and a canvas equal to the one posted last is not posted again, so an editor
 * that shares no pointer sends nothing when only the pointer moves. Its first delivery brings the
 * canvas set last; after that the extension keeps the last canvas itself and sends it again
 * whenever the panel shows.
 */
export function connectVsCodePresence(api: PresenceApi): VsCodePresence {
  let peers: PresencePeer[] = [];
  let local: PresenceCanvas | null = null;
  let connected = false;
  let pointers = false;
  let posted: string | undefined;
  const listeners = new Set<(peers: PresencePeer[]) => void>();

  const post = (): void => {
    const canvas = local ? copyOf(local, pointers) : null;
    const key = JSON.stringify(canvas);
    if (key === posted) return;
    posted = key;
    api.postMessage({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas,
    } satisfies DocumentWebviewMessage);
  };

  const call = (listener: (peers: PresencePeer[]) => void): void => {
    try {
      listener(peers);
    } catch (error) {
      console.error("@miragon/modeler-shell: a presence listener threw", error);
    }
  };
  const deliver = (): void => {
    for (const listener of [...listeners]) if (listeners.has(listener)) call(listener);
  };

  const receive = (event: MessageEvent<unknown>): void => {
    const message = event.data;
    if (!isTypedMessage(message) || message.type !== PRESENCE_PEERS_MESSAGE_TYPE) return;
    if (!Array.isArray(message.peers)) return;
    peers = message.peers as PresencePeer[];
    pointers = message.cursors === true;
    if (!connected) {
      connected = true;
      if (local) post();
    }
    deliver();
  };
  let listening = false;
  // from the first use on, so a host made where no page runs (a unit test in Node) touches no window
  const listen = (): void => {
    if (listening) return;
    listening = true;
    window.addEventListener("message", receive);
  };

  return {
    listen,
    setLocal(canvas) {
      listen();
      local = canvas ? copyOf(canvas, true) : null;
      if (connected) post();
    },
    onRemote(listener) {
      listen();
      listeners.add(listener);
      call(listener);
      return () => void listeners.delete(listener);
    },
    disconnect() {
      // a host that tears its document down before its canvas leaves the room all the same
      if (connected && local) {
        local = null;
        post();
      }
      connected = false;
      if (listening) window.removeEventListener("message", receive);
      listeners.clear();
    },
  };
}
