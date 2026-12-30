import { describe, expect, it, vi } from "vitest";

import type { DesignIq } from "../vscode/extension/index.js";
import { createDesignIqStub } from "./design-iq-stub.js";

const ROOM = "designiq:///maps/a.wmap";

const ADA: DesignIq.Peer = {
  clientId: 1,
  user: { name: "Ada", color: "#0e7490", colorSlot: 1, kind: "human" },
  canvas: { cursor: { x: 1, y: 2 }, selection: ["a"] },
};
const GRACE: DesignIq.Peer = {
  clientId: 2,
  user: { name: "Grace", color: "#29408b", colorSlot: 2, kind: "human" },
};

async function apiOf(
  options: Parameters<typeof createDesignIqStub>[0] = {},
): Promise<{ stub: ReturnType<typeof createDesignIqStub>; api: DesignIq.DesignIqApiV1 }> {
  const stub = createDesignIqStub(options);
  const exported = (await stub.extension.activate()) as DesignIq.DesignIqExports;
  if (!exported.v1) throw new Error("The stub exports no v1.");
  return { stub, api: exported.v1 };
}

async function handleOf(uri = ROOM): Promise<{
  stub: ReturnType<typeof createDesignIqStub>;
  handle: DesignIq.DocumentPresence;
}> {
  const { stub, api } = await apiOf();
  const handle = api.presence(uri);
  if (!handle) throw new Error(`The stub gave no handle for ${uri}.`);
  return { stub, handle };
}

describe("createDesignIqStub: the extension", () => {
  it("is inactive until activated, then exports v1", async () => {
    const stub = createDesignIqStub();
    expect(stub.extension.isActive).toBe(false);
    expect(() => stub.extension.exports).toThrow(/not activated/);
    const exported = await stub.extension.activate();
    expect(stub.extension.isActive).toBe(true);
    expect(stub.extension.exports).toBe(exported);
    expect(typeof (exported as DesignIq.DesignIqExports).v1?.presence).toBe("function");
    expect(stub.activations).toBe(1);
  });

  it("can start active, export nothing or no v1, or refuse to activate", async () => {
    expect(createDesignIqStub({ active: true }).extension.isActive).toBe(true);
    expect(await createDesignIqStub({ exports: "nothing" }).extension.activate()).toBeUndefined();
    expect(await createDesignIqStub({ exports: "no-v1" }).extension.activate()).toEqual({});
    const refusing = createDesignIqStub({ failsToActivate: true });
    await expect(refusing.extension.activate()).rejects.toThrow(/refused/);
    expect(refusing.extension.isActive).toBe(false);
    expect(refusing.activations).toBe(1);
  });
});

describe("createDesignIqStub: presence(uri)", () => {
  it("gives a new handle per call on a designiq: uri, as a string or a uri object", async () => {
    const { stub, api } = await apiOf();
    const first = api.presence(ROOM);
    const second = api.presence({ toString: () => ROOM });
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first).not.toBe(second);
    expect(stub.handles.map((handle) => handle.uri)).toEqual([ROOM, ROOM]);
  });

  it.each([
    ["a file: uri", "file:///repo/a.wmap"],
    ["a git: uri", "git:///repo/a.wmap"],
    ["a designiq: uri with an authority", "designiq://host/a.wmap"],
  ])("answers undefined for %s, and records the question", async (_name, uri) => {
    const { stub, api } = await apiOf();
    expect(api.presence(uri)).toBeUndefined();
    expect(stub.handles).toEqual([]);
    expect(stub.asked).toEqual([uri]);
  });

  it("puts handles of one room into one room, whatever the leading slashes", async () => {
    const { stub, api } = await apiOf();
    const listener = vi.fn();
    api.presence("designiq:/maps/a.wmap")?.onPeers(listener);
    stub.setPeers(ROOM, [GRACE]);
    expect(listener).toHaveBeenLastCalledWith([GRACE]);
  });

  it("records every publish as a copy, and nothing after dispose", async () => {
    const { stub, handle } = await handleOf();
    const canvas = { selection: ["a"], cursor: { x: 1, y: 2 } };
    handle.publish(canvas);
    canvas.selection.push("b");
    handle.publish(null);
    handle.dispose();
    handle.publish({ selection: ["c"] });
    expect(stub.handles[0]?.published).toEqual([
      { selection: ["a"], cursor: { x: 1, y: 2 } },
      null,
    ]);
    expect(stub.handles[0]?.disposed).toBe(true);
  });
});

describe("createDesignIqStub: the subscription rules", () => {
  it("S1: calls once synchronously with the current value, then only on a change", async () => {
    const { stub, handle } = await handleOf();
    stub.setPeers(ROOM, [GRACE]);
    const listener = vi.fn();
    handle.onPeers(listener);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith([GRACE]);

    stub.setPeers(ROOM, [GRACE]);
    expect(listener).toHaveBeenCalledTimes(1);
    stub.setPeers(ROOM, [GRACE, ADA]);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith([
      GRACE,
      { ...ADA, canvas: { ...ADA.canvas, cursor: null } },
    ]);
  });

  it("S1: a cursor move is a change only for a subscription with cursors", async () => {
    const { stub, handle } = await handleOf();
    stub.setPeers(ROOM, [ADA]);
    const plain = vi.fn();
    const withCursors = vi.fn();
    handle.onPeers(plain);
    handle.onPeers(withCursors, { cursors: true });
    stub.setPeers(ROOM, [{ ...ADA, canvas: { cursor: { x: 5, y: 6 }, selection: ["a"] } }]);
    expect(plain).toHaveBeenCalledTimes(1);
    expect(plain).toHaveBeenLastCalledWith([
      { ...ADA, canvas: { cursor: null, selection: ["a"] } },
    ]);
    expect(withCursors).toHaveBeenCalledTimes(2);
    expect(withCursors).toHaveBeenLastCalledWith([
      { ...ADA, canvas: { cursor: { x: 5, y: 6 }, selection: ["a"] } },
    ]);
    expect(stub.handles[0]?.subscriptions).toEqual([undefined, { cursors: true }]);
  });

  it("S1: gives each listener its own mutable deep copy", async () => {
    const { stub, handle } = await handleOf();
    const peers = [GRACE];
    stub.setPeers(ROOM, peers);
    peers.push(ADA);
    const seen: DesignIq.Peer[][] = [];
    handle.onPeers((delivered) => {
      seen.push(delivered);
      delivered[0]!.user.name = "changed";
    });
    handle.onPeers((delivered) => seen.push(delivered));
    expect(seen[0]).not.toBe(seen[1]);
    expect(seen[1]).toEqual([GRACE]);
    expect(GRACE.user.name).toBe("Grace");
  });

  it("S2: a change inside a listener leads to exactly one more call afterwards, with the value current then", async () => {
    const { stub, handle } = await handleOf();
    const calls: string[][] = [];
    let depth = 0;
    let maxDepth = 0;
    handle.onPeers((peers) => {
      depth += 1;
      maxDepth = Math.max(maxDepth, depth);
      calls.push(peers.map((peer) => peer.user.name));
      if (peers.length === 1) {
        stub.setPeers(ROOM, [GRACE, ADA]);
        stub.setPeers(ROOM, [ADA]);
        stub.setPeers(ROOM, [ADA, GRACE]);
      }
      depth -= 1;
    });
    stub.setPeers(ROOM, [GRACE]);
    expect(maxDepth).toBe(1);
    expect(calls).toEqual([[], ["Grace"], ["Ada", "Grace"]]);
  });

  it("S2: publish and dispose inside a listener are fine", async () => {
    const { stub, handle } = await handleOf();
    const listener = vi.fn((peers: DesignIq.Peer[]) => {
      if (peers.length === 0) return;
      handle.publish({ selection: ["x"] });
      handle.dispose();
    });
    handle.onPeers(listener);
    stub.setPeers(ROOM, [GRACE]);
    stub.setPeers(ROOM, [ADA]);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(stub.handles[0]?.published).toEqual([{ selection: ["x"] }]);
    expect(stub.handles[0]?.disposed).toBe(true);
  });

  it("S3: a listener that throws is logged, stays subscribed, and the others still run", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { stub, handle } = await handleOf();
    const throwing = vi.fn(() => {
      throw new Error("listener failed");
    });
    const other = vi.fn();
    expect(() => handle.onPeers(throwing)).not.toThrow();
    handle.onPeers(other);
    expect(() => stub.setPeers(ROOM, [GRACE])).not.toThrow();
    stub.setPeers(ROOM, [ADA]);
    expect(throwing).toHaveBeenCalledTimes(3);
    expect(other).toHaveBeenCalledTimes(3);
    expect(logged).toHaveBeenCalledTimes(3);
    logged.mockRestore();
  });

  it("S4: disposing a subscription or the handle ends it silently, twice does nothing", async () => {
    const { stub, handle } = await handleOf();
    const first = vi.fn();
    const second = vi.fn();
    const subscription = handle.onPeers(first);
    handle.onPeers(second);
    subscription.dispose();
    subscription.dispose();
    stub.setPeers(ROOM, [GRACE]);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);

    handle.dispose();
    handle.dispose();
    stub.setPeers(ROOM, [ADA]);
    expect(second).toHaveBeenCalledTimes(2);
    const late = vi.fn();
    const inert = handle.onPeers(late);
    expect(late).not.toHaveBeenCalled();
    expect(() => inert.dispose()).not.toThrow();
    expect(stub.handles[0]?.subscriptions).toEqual([undefined, undefined]);
  });

  it("S4: disposing one handle leaves another handle on the same room subscribed", async () => {
    const { stub, api } = await apiOf();
    const gone = vi.fn();
    const kept = vi.fn();
    const first = api.presence(ROOM)!;
    first.onPeers(gone);
    api.presence(ROOM)!.onPeers(kept);
    first.dispose();
    stub.setPeers(ROOM, [GRACE]);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(kept).toHaveBeenLastCalledWith([GRACE]);
  });

  it("hears nothing of another room, and setPeers on a uri without a room does nothing", async () => {
    const { stub, handle } = await handleOf();
    const listener = vi.fn();
    handle.onPeers(listener);
    stub.setPeers("designiq:///maps/b.wmap", [GRACE]);
    stub.setPeers("file:///maps/a.wmap", [GRACE]);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
