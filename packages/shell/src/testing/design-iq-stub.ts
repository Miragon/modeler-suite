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
   * What `activate()` resolves to: `"v1"` (default), `"nothing"` (designIQ 6.0.0 and older),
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

/** The live documents of the stub: the peers of each room and the subscriptions on it. */
class StubRooms {
  readonly #peers = new Map<string, DesignIq.Peer[]>();
  readonly #subscriptions = new Set<StubSubscription>();

  /** The room of a `designiq:` uri with an empty authority; `undefined` for any other uri. */
  static of(uri: string): string | undefined {
    if (!uri.startsWith("designiq:")) return undefined;
    const rest = uri.slice("designiq:".length);
    if (rest.startsWith("//") && !rest.startsWith("///")) return undefined;
    return rest.replace(/^\/+/, "");
  }

  peersIn(room: string): readonly DesignIq.Peer[] {
    return this.#peers.get(room) ?? [];
  }

  setPeers(room: string, peers: readonly DesignIq.Peer[]): void {
    this.#peers.set(room, structuredClone([...peers]));
    for (const subscription of [...this.#subscriptions]) {
      if (subscription.room === room) subscription.deliver();
    }
  }

  add(subscription: StubSubscription): void {
    this.#subscriptions.add(subscription);
  }

  remove(subscription: StubSubscription): void {
    this.#subscriptions.delete(subscription);
  }
}

/** One `onPeers`, by the rules S1 to S4. */
class StubSubscription {
  readonly #rooms: StubRooms;
  readonly #listener: (peers: DesignIq.Peer[]) => void;
  readonly #cursors: boolean;
  #delivering = false;
  #pending = false;
  #ended = false;
  /** The JSON of the last delivery: S1 calls again only on a change. */
  #delivered: string | undefined;

  constructor(
    rooms: StubRooms,
    readonly room: string,
    listener: (peers: DesignIq.Peer[]) => void,
    options: DesignIq.PeerOptions | undefined,
  ) {
    this.#rooms = rooms;
    this.#listener = listener;
    this.#cursors = options?.cursors === true;
    rooms.add(this);
  }

  deliver(): void {
    if (this.#ended) return;
    if (this.#delivering) {
      this.#pending = true;
      return;
    }
    this.#delivering = true;
    try {
      do {
        this.#pending = false;
        this.#deliverChange();
      } while (this.#pending && !this.#ended);
    } finally {
      this.#delivering = false;
    }
  }

  end(): void {
    this.#ended = true;
    this.#rooms.remove(this);
  }

  #deliverChange(): void {
    const peers = this.#copyPeers();
    const value = JSON.stringify(peers);
    if (value === this.#delivered) return;
    this.#delivered = value;
    try {
      this.#listener(peers);
    } catch (error) {
      console.error("designIQ stub: a peer listener threw", error);
    }
  }

  #copyPeers(): DesignIq.Peer[] {
    return this.#rooms.peersIn(this.room).map((peer) => {
      const copy = structuredClone(peer);
      if (copy.canvas && !this.#cursors) copy.canvas.cursor = null;
      return copy;
    });
  }
}

/** What `presence(uri)` gives out, and the record of it a test reads. */
class StubHandle implements DesignIq.DocumentPresence, DesignIqStubHandle {
  readonly #rooms: StubRooms;
  readonly #room: string;
  readonly #published: Array<DesignIq.PublishedCanvas | null> = [];
  readonly #subscriptions: Array<DesignIq.PeerOptions | undefined> = [];
  readonly #live = new Set<StubSubscription>();
  #disposed = false;

  constructor(
    rooms: StubRooms,
    room: string,
    readonly uri: string,
  ) {
    this.#rooms = rooms;
    this.#room = room;
  }

  get published(): DesignIqStubHandle["published"] {
    return this.#published;
  }

  get subscriptions(): DesignIqStubHandle["subscriptions"] {
    return this.#subscriptions;
  }

  get disposed(): boolean {
    return this.#disposed;
  }

  publish(canvas: DesignIq.PublishedCanvas | null): void {
    if (this.#disposed) return;
    this.#published.push(canvas === null ? null : structuredClone(canvas));
  }

  onPeers(
    listener: (peers: DesignIq.Peer[]) => void,
    options?: DesignIq.PeerOptions,
  ): DesignIq.DisposableLike {
    if (this.#disposed) return { dispose: () => undefined };
    this.#subscriptions.push(options);
    const subscription = new StubSubscription(this.#rooms, this.#room, listener, options);
    this.#live.add(subscription);
    subscription.deliver();
    return { dispose: () => this.#end(subscription) };
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const subscription of [...this.#live]) this.#end(subscription);
  }

  #end(subscription: StubSubscription): void {
    subscription.end();
    this.#live.delete(subscription);
  }
}

/** A fake designIQ extension: its activation, its rooms and every handle it gave out. */
class StubDesignIq implements DesignIqStub {
  readonly extension: DesignIqStub["extension"];
  readonly #rooms = new StubRooms();
  readonly #handles: StubHandle[] = [];
  readonly #asked: string[] = [];
  readonly #failsToActivate: boolean;
  #active: boolean;
  #activations = 0;

  constructor(options: DesignIqStubOptions) {
    this.#active = options.active ?? false;
    this.#failsToActivate = options.failsToActivate ?? false;
    this.extension = this.#extensionExporting(this.#exportsOf(options.exports ?? "v1"));
  }

  get activations(): number {
    return this.#activations;
  }

  get asked(): readonly string[] {
    return this.#asked;
  }

  get handles(): readonly DesignIqStubHandle[] {
    return this.#handles;
  }

  setPeers(uri: string, peers: DesignIq.Peer[]): void {
    const room = StubRooms.of(uri);
    if (room !== undefined) this.#rooms.setPeers(room, peers);
  }

  #presence(uri: DesignIq.UriLike | string): DesignIq.DocumentPresence | undefined {
    const text = String(uri);
    this.#asked.push(text);
    const room = StubRooms.of(text);
    if (room === undefined) return undefined;
    const handle = new StubHandle(this.#rooms, room, text);
    this.#handles.push(handle);
    return handle;
  }

  #exportsOf(
    exported: NonNullable<DesignIqStubOptions["exports"]>,
  ): DesignIq.DesignIqExports | undefined {
    if (exported === "nothing") return undefined;
    return exported === "no-v1" ? {} : { v1: { presence: (uri) => this.#presence(uri) } };
  }

  #extensionExporting(exported: DesignIq.DesignIqExports | undefined): DesignIqStub["extension"] {
    const isActive = (): boolean => this.#active;
    return {
      get isActive() {
        return isActive();
      },
      get exports() {
        // as VS Code 1.151 does: an extension that is not active has no exports to read
        if (!isActive()) throw new Error("designIQ stub: not activated, so it has no exports");
        return exported;
      },
      activate: () => {
        this.#activations += 1;
        if (this.#failsToActivate) return Promise.reject(new Error("designIQ stub: refused"));
        this.#active = true;
        return Promise.resolve(exported);
      },
    };
  }
}

/** A fake designIQ extension for `createVsCodeHostStub`, in Node or in a test page. */
export function createDesignIqStub(options: DesignIqStubOptions = {}): DesignIqStub {
  return new StubDesignIq(options);
}
