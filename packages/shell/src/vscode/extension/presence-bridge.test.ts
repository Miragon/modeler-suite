import { afterEach, describe, expect, it, vi } from "vitest";

import { createDesignIqStub, type DesignIqStub } from "../../testing/design-iq-stub.js";
import { createVsCodeHostStub, type StubWebviewPanel } from "../../testing/vscode-host-stub.js";
import {
  DESIGN_IQ_EXTENSION_ID,
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  connectPresenceBridge,
  isTypedMessage,
  lookUpDesignIqPresence,
  type DesignIq,
  type ExtensionLike,
  type ModelerEditorPresenceOptions,
  type UriLike,
} from "./index.js";

function uriOf(scheme: string, path: string, authority = ""): UriLike {
  return { scheme, path, toString: () => `${scheme}://${authority}${path}` };
}

const LIVE = uriOf("designiq", "/maps/a.wmap");
const LOCAL = uriOf("file", "/repo/a.wmap");

const ADA: DesignIq.Peer = {
  clientId: 7,
  user: { name: "Ada", color: "#0e7490", colorSlot: 1, kind: "human" },
  canvas: { cursor: { x: 10, y: 20 }, selection: ["a"] },
};
const AGENT: DesignIq.Peer = {
  clientId: 8,
  user: { name: "AI · Ada", color: "#0e7490", colorSlot: 1, kind: "agent" },
  canvas: { cursor: null, selection: ["b", "c"] },
};

/** Lets every queued promise of the lookup run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function namespaceWith(extension: unknown): { extensions: { getExtension(id: string): never } } {
  return {
    extensions: {
      getExtension: (id: string) =>
        (id === DESIGN_IQ_EXTENSION_ID ? extension : undefined) as never,
    },
  };
}

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

/** A handle that records like the stub's, for fakes that hand one out themselves. */
function recordingHandle(): DesignIq.DocumentPresence & {
  published: Array<DesignIq.PublishedCanvas | null>;
  disposed: number;
} {
  return {
    published: [],
    disposed: 0,
    publish(canvas) {
      this.published.push(canvas);
    },
    onPeers(listener) {
      listener([]);
      return { dispose: () => undefined };
    },
    dispose() {
      this.disposed += 1;
    },
  };
}

/** The bridge, handed the page's messages as `registerModelerEditor` hands them. */
function connect(
  ...args: Parameters<typeof connectPresenceBridge>
): ReturnType<typeof connectPresenceBridge> {
  const connection = connectPresenceBridge(...args);
  args[2].webview.onDidReceiveMessage((message) => {
    if (isTypedMessage(message)) connection.receive(message);
  });
  return connection;
}

async function panelOf(): Promise<StubWebviewPanel> {
  const host = createVsCodeHostStub({ designIq: false });
  host.vscode.window.registerCustomEditorProvider("bridge.test", {
    resolveCustomTextEditor: () => undefined,
  });
  return host.openCustomEditor("bridge.test", host.openTextDocument("/a.wmap", ""));
}

function peersPosted(panel: StubWebviewPanel): unknown[] {
  return panel.posted
    .filter((message) => (message as { type?: unknown }).type === PRESENCE_PEERS_MESSAGE_TYPE)
    .map((message) => (message as { peers: unknown }).peers);
}

interface Bridge {
  stub: DesignIqStub;
  panel: StubWebviewPanel;
  handle(): DesignIqStubHandleView;
  dispose(): void;
}

type DesignIqStubHandleView = DesignIqStub["handles"][number];

async function bridge(
  uri: UriLike = LIVE,
  options: ModelerEditorPresenceOptions = {},
  stub: DesignIqStub = createDesignIqStub(),
): Promise<Bridge> {
  const panel = await panelOf();
  const connection = connect(namespaceWith(stub.extension), uri, panel, options);
  await settle();
  return {
    stub,
    panel,
    handle() {
      const [only, ...more] = stub.handles;
      expect(more).toEqual([]);
      if (!only) throw new Error("The bridge took no handle.");
      return only;
    },
    dispose: () => connection.dispose(),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lookUpDesignIqPresence: the recipe of design-iq-api.d.ts", () => {
  it("hands out a handle on a designiq: document, activating designIQ once", async () => {
    const stub = createDesignIqStub();
    const handle = await lookUpDesignIqPresence(namespaceWith(stub.extension), LIVE);
    expect(handle).toBeDefined();
    expect(stub.activations).toBe(1);
    expect(stub.asked).toEqual(["designiq:///maps/a.wmap"]);
  });

  it("asks an active designIQ without activating it again", async () => {
    const stub = createDesignIqStub({ active: true });
    expect(await lookUpDesignIqPresence(namespaceWith(stub.extension), LIVE)).toBeDefined();
    expect(stub.activations).toBe(0);
  });

  it("never activates designIQ for a file: document", async () => {
    const stub = createDesignIqStub();
    expect(await lookUpDesignIqPresence(namespaceWith(stub.extension), LOCAL)).toBeUndefined();
    expect(stub.activations).toBe(0);
    expect(stub.asked).toEqual([]);
  });

  it("asks an active designIQ about a file: document, without filtering it out first", async () => {
    const stub = createDesignIqStub({ active: true });
    expect(await lookUpDesignIqPresence(namespaceWith(stub.extension), LOCAL)).toBeUndefined();
    expect(stub.asked).toEqual(["file:///repo/a.wmap"]);
  });

  it("takes a handle for a file: document from a designIQ that gives one (v1.1)", async () => {
    const handle = recordingHandle();
    const presence = vi.fn(() => handle);
    const extension = { isActive: true, exports: { v1: { presence } }, activate: vi.fn() };
    expect(await lookUpDesignIqPresence(namespaceWith(extension), LOCAL)).toBe(handle);
    expect(presence).toHaveBeenCalledWith(LOCAL);
    expect(extension.activate).not.toHaveBeenCalled();
  });

  it.each<[string, Parameters<typeof createDesignIqStub>[0]]>([
    ["designIQ 5.22.0 and older, which exports nothing", { exports: "nothing" }],
    ["exports without v1", { exports: "no-v1" }],
    ["an activation that rejects", { failsToActivate: true }],
  ])("finds nothing and throws nothing for %s", async (_name, options) => {
    const stub = createDesignIqStub(options);
    await expect(
      lookUpDesignIqPresence(namespaceWith(stub.extension), LIVE),
    ).resolves.toBeUndefined();
    expect(stub.activations).toBe(1);
  });

  it("finds nothing on a designiq: uri with an authority, which v1.0 has no room for", async () => {
    const stub = createDesignIqStub({ active: true });
    const withAuthority = uriOf("designiq", "/a.wmap", "host");
    expect(
      await lookUpDesignIqPresence(namespaceWith(stub.extension), withAuthority),
    ).toBeUndefined();
    expect(stub.handles).toEqual([]);
  });

  it("finds nothing without extensions, or without designIQ installed", async () => {
    expect(await lookUpDesignIqPresence({}, LIVE)).toBeUndefined();
    expect(await lookUpDesignIqPresence({ extensions: undefined }, LIVE)).toBeUndefined();
    expect(await lookUpDesignIqPresence(namespaceWith(undefined), LIVE)).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ["v1 without a presence function", { v1: {} }],
    ["v1 whose presence is no function", { v1: { presence: "yes" } }],
    ["v1 that is no object", { v1: true }],
    ["exports that are no object", "designIQ"],
    ["a presence that answers undefined", { v1: { presence: () => undefined } }],
    ["a handle without dispose", { v1: { presence: () => ({ publish() {}, onPeers() {} }) } }],
    ["a handle without onPeers", { v1: { presence: () => ({ publish() {}, dispose() {} }) } }],
    ["a handle without publish", { v1: { presence: () => ({ onPeers() {}, dispose() {} }) } }],
    [
      "a presence that throws",
      {
        v1: {
          presence: () => {
            throw new Error("deactivated");
          },
        },
      },
    ],
  ])("finds nothing for %s", async (_name, exports) => {
    const extension = { isActive: true, exports, activate: () => Promise.resolve(exports) };
    await expect(lookUpDesignIqPresence(namespaceWith(extension), LIVE)).resolves.toBeUndefined();
  });

  it("finds nothing behind a fake getExtension that answers { id } only, as C4's tests do", async () => {
    const vscode = {
      extensions: { getExtension: (id: string) => ({ id }) as unknown as ExtensionLike },
    };
    await expect(lookUpDesignIqPresence(vscode, LIVE)).resolves.toBeUndefined();
    await expect(lookUpDesignIqPresence(vscode, LOCAL)).resolves.toBeUndefined();
  });

  it("finds nothing when getExtension, exports or activate throw", async () => {
    const throwing = {
      extensions: {
        getExtension: () => {
          throw new Error("no extensions here");
        },
      },
    };
    await expect(lookUpDesignIqPresence(throwing, LIVE)).resolves.toBeUndefined();
    const badExports = {
      isActive: true,
      get exports(): unknown {
        throw new Error("exports failed");
      },
      activate: () => Promise.resolve(undefined),
    };
    await expect(lookUpDesignIqPresence(namespaceWith(badExports), LIVE)).resolves.toBeUndefined();
    const badActivate = {
      isActive: false,
      exports: undefined,
      activate: () => {
        throw new Error("activate failed at once");
      },
    };
    await expect(lookUpDesignIqPresence(namespaceWith(badActivate), LIVE)).resolves.toBeUndefined();
  });
});

describe("connectPresenceBridge: one handle per editor", () => {
  it("takes one handle and subscribes without cursors by default", async () => {
    const { handle, stub } = await bridge();
    expect(handle().uri).toBe("designiq:///maps/a.wmap");
    expect(handle().subscriptions).toEqual([{}]);
    expect(stub.activations).toBe(1);
  });

  it("asks for the peers' cursors when the option says so", async () => {
    const { handle } = await bridge(LIVE, { cursors: true });
    expect(handle().subscriptions).toEqual([{ cursors: true }]);
  });

  it("takes no handle for a file: document and activates nothing", async () => {
    const { stub, panel } = await bridge(LOCAL);
    expect(stub.handles).toEqual([]);
    expect(stub.activations).toBe(0);
    expect(peersPosted(panel)).toEqual([]);
  });

  it("disposes the handle when the editor closes, once", async () => {
    const { handle, dispose, panel } = await bridge();
    dispose();
    dispose();
    expect(handle().disposed).toBe(true);
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"] } });
    expect(handle().published).toEqual([null]);
  });

  it("ends its subscription to the peers when the editor closes", async () => {
    const ended = vi.fn();
    const handle = { ...recordingHandle(), onPeers: () => ({ dispose: ended }) };
    const extension = {
      isActive: true,
      exports: { v1: { presence: () => handle } },
      activate: vi.fn(),
    };
    const panel = await panelOf();
    const connection = connect(namespaceWith(extension), LIVE, panel, {});
    await settle();
    connection.dispose();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("disposes a handle that arrives after the editor closed", async () => {
    const activation = deferred<unknown>();
    const handle = recordingHandle();
    const extension = {
      isActive: false,
      exports: undefined,
      activate: () => activation.promise,
    };
    const panel = await panelOf();
    const connection = connect(namespaceWith(extension), LIVE, panel, {});
    connection.dispose();
    activation.resolve({ v1: { presence: () => handle } });
    await settle();
    expect(handle.disposed).toBe(1);
    expect(handle.published).toEqual([]);
    expect(peersPosted(panel)).toEqual([]);
  });

  it("takes a single handle when the panel shows again while the first lookup runs", async () => {
    const activation = deferred<unknown>();
    const presence = vi.fn(() => recordingHandle());
    const extension = { isActive: false, exports: undefined, activate: () => activation.promise };
    const panel = await panelOf();
    connect(namespaceWith(extension), LIVE, panel, {});
    panel.setVisible(false);
    panel.setVisible(true);
    activation.resolve({ v1: { presence } });
    await settle();
    expect(presence).toHaveBeenCalledTimes(1);
  });
});

describe("connectPresenceBridge: peers", () => {
  it("posts the peers while the panel is visible, starting with the current value", async () => {
    const { stub, panel } = await bridge();
    stub.setPeers("designiq:///maps/a.wmap", [ADA, AGENT]);
    expect(peersPosted(panel)).toEqual([
      [],
      [
        { ...ADA, canvas: { cursor: null, selection: ["a"] } },
        { ...AGENT, canvas: { cursor: null, selection: ["b", "c"] } },
      ],
    ]);
  });

  it("delivers the peers' cursors only to an editor that asked for them", async () => {
    const { stub, panel } = await bridge(LIVE, { cursors: true });
    stub.setPeers("designiq:///maps/a.wmap", [ADA]);
    expect(peersPosted(panel).at(-1)).toEqual([ADA]);
  });

  it("tells the page whether pointers are shared, with every delivery of the peers", async () => {
    const pointers = await bridge(LIVE, { cursors: true });
    const selections = await bridge(LIVE, {}, createDesignIqStub());
    const flags = (panel: StubWebviewPanel) =>
      panel.posted
        .filter((message) => (message as { type?: unknown }).type === PRESENCE_PEERS_MESSAGE_TYPE)
        .map((message) => (message as { cursors?: unknown }).cursors);
    expect(flags(pointers.panel)).toEqual([true]);
    expect(flags(selections.panel)).toEqual([false]);
  });

  it("posts nothing while hidden and the latest peers when the panel shows again", async () => {
    const { stub, panel } = await bridge();
    panel.setActive(false);
    panel.setVisible(false);
    stub.setPeers("designiq:///maps/a.wmap", [ADA]);
    stub.setPeers("designiq:///maps/a.wmap", [AGENT]);
    expect(peersPosted(panel)).toHaveLength(1);
    panel.setVisible(true);
    expect(peersPosted(panel)).toEqual([[], [{ ...AGENT }]]);
  });

  it("posts the peers again after every ready, as a reloaded webview has forgotten them", async () => {
    const { stub, panel } = await bridge();
    stub.setPeers("designiq:///maps/a.wmap", [AGENT]);
    await panel.receive({ type: "ready" });
    await panel.receive({ type: "ready" });
    expect(peersPosted(panel)).toEqual([[], [AGENT], [AGENT], [AGENT]]);
  });

  it("withdraws the old page's canvas on ready: a reloaded page has selected nothing yet", async () => {
    const { handle, panel } = await bridge();
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"] } });
    await panel.receive({ type: "ready" });
    expect(handle().published.at(-1)).toBeNull();
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: [] } });
    expect(handle().published.at(-1)).toEqual({ selection: [] });
  });

  it("posts nothing on ready while hidden, or without a handle", async () => {
    const live = await bridge();
    live.panel.setVisible(false);
    await live.panel.receive({ type: "ready" });
    expect(peersPosted(live.panel)).toHaveLength(1);

    const local = await bridge(LOCAL);
    await local.panel.receive({ type: "ready" });
    expect(peersPosted(local.panel)).toEqual([]);
  });

  it("posts nothing after the editor closed", async () => {
    const { stub, panel, dispose } = await bridge();
    dispose();
    stub.setPeers("designiq:///maps/a.wmap", [ADA]);
    await panel.receive({ type: "ready" });
    expect(peersPosted(panel)).toHaveLength(1);
  });
});

describe("connectPresenceBridge: publishing by visibility, not focus", () => {
  it("passes the page's canvas on while visible, as plain capped data", async () => {
    const { handle, panel } = await bridge(LIVE, { cursors: true });
    const selection = [...Array.from({ length: 60 }, (_, index) => `e${index}`), "e0", "", 3];
    await panel.receive({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas: { selection, cursor: { x: 1, y: Number.NaN }, extra: true },
    });
    await panel.receive({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas: { selection: ["a"], cursor: { x: 1, y: 2 } },
    });
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: null });
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: "everything" });
    expect(handle().published).toEqual([
      null,
      { selection: Array.from({ length: 50 }, (_, index) => `e${index}`) },
      { selection: ["a"], cursor: { x: 1, y: 2 } },
      null,
      null,
    ]);
  });

  it("passes no pointer on for an editor registered without cursors", async () => {
    const { handle, panel } = await bridge();
    await panel.receive({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas: { selection: ["a"], cursor: { x: 1, y: 2 } },
    });
    expect(handle().published).toEqual([null, { selection: ["a"] }]);
  });

  it("withdraws when hidden, keeps what the page sends meanwhile, and shows it again without the pointer", async () => {
    const { handle, panel } = await bridge(LIVE, { cursors: true });
    await panel.receive({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas: { selection: ["a"], cursor: { x: 1, y: 2 } },
    });
    panel.setActive(false);
    panel.setVisible(false);
    await panel.receive({
      type: PRESENCE_PUBLISH_MESSAGE_TYPE,
      canvas: { selection: ["b"], cursor: { x: 3, y: 4 } },
    });
    panel.setVisible(true);
    expect(handle().published).toEqual([
      null,
      { selection: ["a"], cursor: { x: 1, y: 2 } },
      null,
      { selection: ["b"] },
    ]);
  });

  it("withdraws nothing when the focus leaves a visible panel", async () => {
    const { handle, panel } = await bridge();
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"] } });
    panel.setActive(false);
    panel.setActive(true);
    panel.setActive(false);
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["b"] } });
    expect(handle().published).toEqual([null, { selection: ["a"] }, { selection: ["b"] }]);
  });

  it("publishes the canvas the page sent before the handle arrived", async () => {
    const activation = deferred<unknown>();
    const handle = recordingHandle();
    const extension = { isActive: false, exports: undefined, activate: () => activation.promise };
    const panel = await panelOf();
    connect(namespaceWith(extension), LIVE, panel, {});
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"] } });
    activation.resolve({ v1: { presence: () => handle } });
    await settle();
    expect(handle.published).toEqual([{ selection: ["a"] }]);
  });

  it("publishes null for a handle that arrives while the panel is hidden", async () => {
    const activation = deferred<unknown>();
    const handle = recordingHandle();
    const extension = { isActive: false, exports: undefined, activate: () => activation.promise };
    const panel = await panelOf();
    connect(namespaceWith(extension), LIVE, panel, {});
    await panel.receive({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"] } });
    panel.setVisible(false);
    activation.resolve({ v1: { presence: () => handle } });
    await settle();
    expect(handle.published).toEqual([null]);
    panel.setVisible(true);
    expect(handle.published).toEqual([null, { selection: ["a"] }]);
  });

  it("ignores messages that are no presence of the page", async () => {
    const { handle, panel } = await bridge();
    await panel.receive({ type: "edit", text: "x" });
    await panel.receive({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    await panel.receive("presence.publish");
    expect(handle().published).toEqual([null]);
  });
});

describe("connectPresenceBridge: looking again on visibility", () => {
  it("asks again about a file: document once designIQ became active while it was hidden", async () => {
    const { stub, panel } = await bridge(LOCAL);
    expect(stub.asked).toEqual([]);
    await stub.extension.activate();
    panel.setActive(false);
    expect(stub.asked).toEqual([]);
    panel.setVisible(false);
    panel.setVisible(true);
    await settle();
    expect(stub.asked).toEqual(["file:///repo/a.wmap"]);
    expect(stub.activations).toBe(1);
  });

  it("takes the handle a later designIQ gives a file: document when the panel shows again", async () => {
    const handle = recordingHandle();
    const extension = { isActive: false, exports: undefined as unknown, activate: vi.fn() };
    const panel = await panelOf();
    connect(namespaceWith(extension), LOCAL, panel, {});
    await settle();
    Object.assign(extension, { isActive: true, exports: { v1: { presence: () => handle } } });
    panel.setVisible(false);
    panel.setVisible(true);
    await settle();
    expect(extension.activate).not.toHaveBeenCalled();
    expect(handle.published).toEqual([null]);
    expect(peersPosted(panel)).toEqual([[]]);
  });

  it("retries a designiq: document whose activation failed", async () => {
    let calls = 0;
    const handle = recordingHandle();
    const extension = {
      isActive: false,
      exports: undefined,
      activate: () =>
        ++calls === 1
          ? Promise.reject(new Error("not yet"))
          : Promise.resolve({ v1: { presence: () => handle } }),
    };
    const panel = await panelOf();
    connect(namespaceWith(extension), LIVE, panel, {});
    await settle();
    panel.setVisible(false);
    panel.setVisible(true);
    await settle();
    expect(calls).toBe(2);
    expect(handle.published).toEqual([null]);
  });

  it("looks again when the panel showed while a lookup that found nothing still ran", async () => {
    const first = deferred<unknown>();
    const handle = recordingHandle();
    let calls = 0;
    const extension = {
      isActive: false,
      exports: undefined,
      activate: () =>
        ++calls === 1 ? first.promise : Promise.resolve({ v1: { presence: () => handle } }),
    };
    const panel = await panelOf();
    connect(namespaceWith(extension), LIVE, panel, {});
    panel.setVisible(false);
    panel.setVisible(true);
    first.resolve(undefined);
    await settle();
    expect(calls).toBe(2);
    expect(handle.published).toEqual([null]);
  });

  it("reads nothing of a panel that closed while a lookup ran", async () => {
    const first = deferred<unknown>();
    const extension = { isActive: false, exports: undefined, activate: () => first.promise };
    const panel = await panelOf();
    const connection = connect(namespaceWith(extension), LIVE, panel, {});
    panel.setVisible(false);
    panel.setVisible(true);
    connection.dispose();
    Object.defineProperty(panel, "visible", {
      get: () => {
        throw new Error("Webview is disposed");
      },
    });
    first.resolve(undefined);
    await expect(settle()).resolves.toBeUndefined();
  });

  it("asks no more once it holds a handle", async () => {
    const { stub, panel } = await bridge();
    panel.setVisible(false);
    panel.setVisible(true);
    await settle();
    expect(stub.asked).toHaveLength(1);
    expect(stub.handles).toHaveLength(1);
  });

  it("stops looking once the editor closed", async () => {
    const { stub, panel, dispose } = await bridge(LOCAL);
    await stub.extension.activate();
    dispose();
    panel.setVisible(false);
    panel.setVisible(true);
    await settle();
    expect(stub.asked).toEqual([]);
  });
});
