import type { DesignIq, ExtensionLike } from "../vscode/extension/index.js";

/*
 * A stand-in for designIQ's VS Code extension as `design-iq-api.d.ts` describes it: `activate()`,
 * `exports.v1.presence(uri)` and its handles, with the subscription rules S1 to S4. It keeps no
 * room of its own: a test hands each room its peers and reads what every handle published.
 */

export interface DesignIqStubOptions {
  /** Whether designIQ is active before anyone activates it; default `false`. */
  active?: boolean | undefined;
  /**
   * What `activate()` resolves to: `"v1"` (default), `"nothing"` (designIQ 5.22.0 and older),
   * `"no-v1"` (exports without `v1`).
   */
  exports?: "v1" | "nothing" | "no-v1" | undefined;
  /** `activate()` rejects. */
  failsToActivate?: boolean | undefined;
}

export interface DesignIqStubHandle {
  /** `String(uri)` of the handle's document. */
  readonly uri: string;
  /** Every `publish`, in order, as copies. */
  readonly published: ReadonlyArray<DesignIq.PublishedCanvas | null>;
  /** The options of every `onPeers`, in order. */
  readonly subscriptions: ReadonlyArray<DesignIq.PeerOptions | undefined>;
  readonly disposed: boolean;
}

export interface DesignIqStub {
  /**
   * What `vscode.extensions.getExtension("miragon-gmbh.design-iq")` returns, typed by the vendored
   * `.d.ts`: the stub's exports are checked against `DesignIq.DesignIqExports` where it is built.
   */
  readonly extension: ExtensionLike & {
    readonly exports: DesignIq.DesignIqExports | undefined;
    activate(): Promise<DesignIq.DesignIqExports | undefined>;
  };
  /** How often `activate()` was called. */
  readonly activations: number;
  /** `String(uri)` of every `presence(uri)` call, in order, those answered `undefined` included. */
  readonly asked: readonly string[];
  /** Every handle `presence(uri)` gave out, the disposed ones included. */
  readonly handles: readonly DesignIqStubHandle[];
  /** The room of `uri` now has these peers: every live subscription on it hears of them. */
  setPeers(uri: string, peers: DesignIq.Peer[]): void;
}

function roomOf(uri: string): string | undefined {
  if (!uri.startsWith("designiq:")) return undefined;
  const rest = uri.slice("designiq:".length);
  if (rest.startsWith("//") && !rest.startsWith("///")) return undefined;
  return rest.replace(/^\/+/, "");
}

function copyPeers(peers: readonly DesignIq.Peer[], cursors: boolean): DesignIq.Peer[] {
  return peers.map((peer) => {
    const copy = structuredClone(peer);
    if (copy.canvas && !cursors) copy.canvas.cursor = null;
    return copy;
  });
}

interface Subscription {
  readonly room: string;
  readonly cursors: boolean;
  readonly listener: (peers: DesignIq.Peer[]) => void;
  delivering: boolean;
  pending: boolean;
  ended: boolean;
  /** The JSON of the last delivery: S1 calls again only on a change. */
  delivered: string | undefined;
}

/** A fake designIQ extension for `createVsCodeHostStub`, in Node or in a test page. */
export function createDesignIqStub(options: DesignIqStubOptions = {}): DesignIqStub {
  const handles: DesignIqStubHandle[] = [];
  const asked: string[] = [];
  const subscriptions = new Set<Subscription>();
  const peersByRoom = new Map<string, DesignIq.Peer[]>();
  let active = options.active ?? false;
  let activations = 0;

  function deliver(subscription: Subscription): void {
    if (subscription.ended) return;
    if (subscription.delivering) {
      subscription.pending = true;
      return;
    }
    subscription.delivering = true;
    try {
      do {
        subscription.pending = false;
        const peers = copyPeers(peersByRoom.get(subscription.room) ?? [], subscription.cursors);
        const value = JSON.stringify(peers);
        if (value === subscription.delivered) continue;
        subscription.delivered = value;
        try {
          subscription.listener(peers);
        } catch (error) {
          console.error("designIQ stub: a peer listener threw", error);
        }
      } while (subscription.pending && !subscription.ended);
    } finally {
      subscription.delivering = false;
    }
  }

  function presence(uri: DesignIq.UriLike | string): DesignIq.DocumentPresence | undefined {
    const text = String(uri);
    asked.push(text);
    const room = roomOf(text);
    if (room === undefined) return undefined;
    const record = {
      uri: text,
      published: [] as Array<DesignIq.PublishedCanvas | null>,
      subscriptions: [] as Array<DesignIq.PeerOptions | undefined>,
      disposed: false,
    };
    handles.push(record);
    const own = new Set<Subscription>();
    const end = (subscription: Subscription): void => {
      subscription.ended = true;
      subscriptions.delete(subscription);
      own.delete(subscription);
    };
    return {
      publish(canvas) {
        if (record.disposed) return;
        record.published.push(canvas === null ? null : structuredClone(canvas));
      },
      onPeers(listener, peerOptions) {
        if (record.disposed) return { dispose: () => undefined };
        record.subscriptions.push(peerOptions);
        const subscription: Subscription = {
          room,
          cursors: peerOptions?.cursors === true,
          listener,
          delivering: false,
          pending: false,
          ended: false,
          delivered: undefined,
        };
        subscriptions.add(subscription);
        own.add(subscription);
        deliver(subscription);
        return { dispose: () => end(subscription) };
      },
      dispose() {
        if (record.disposed) return;
        record.disposed = true;
        for (const subscription of [...own]) end(subscription);
      },
    };
  }

  const exported = (
    options.exports === "nothing"
      ? undefined
      : options.exports === "no-v1"
        ? {}
        : { v1: { presence } }
  ) satisfies DesignIq.DesignIqExports | undefined;

  return {
    extension: {
      get isActive() {
        return active;
      },
      get exports() {
        // as VS Code 1.151 does: an extension that is not active has no exports to read
        if (!active) throw new Error("designIQ stub: not activated, so it has no exports");
        return exported;
      },
      activate() {
        activations += 1;
        if (options.failsToActivate) return Promise.reject(new Error("designIQ stub: refused"));
        active = true;
        return Promise.resolve(exported);
      },
    },
    get activations() {
      return activations;
    },
    handles,
    asked,
    setPeers(uri, peers) {
      const room = roomOf(uri);
      if (room === undefined) return;
      peersByRoom.set(room, structuredClone(peers));
      for (const subscription of [...subscriptions]) {
        if (subscription.room === room) deliver(subscription);
      }
    },
  };
}
