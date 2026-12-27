import { afterEach, describe, expect, it, vi } from "vitest";

import type { PresencePeer } from "../../core/index.js";
import {
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  connectVsCodePresence,
  type VsCodePresence,
} from "./index.js";

function fromExtension(data: unknown): void {
  window.dispatchEvent(new MessageEvent("message", { data }));
}

function peer(clientId: number, selection: string[] = []): PresencePeer {
  return {
    clientId,
    user: { name: `Peer ${clientId}`, color: "#1a73e8" },
    canvas: { cursor: null, selection },
  };
}

const connected: VsCodePresence[] = [];

afterEach(() => {
  for (const presence of connected.splice(0)) presence.disconnect();
  vi.restoreAllMocks();
});

function connect() {
  const posted: unknown[] = [];
  const presence = connectVsCodePresence({ postMessage: (message) => posted.push(message) });
  presence.listen();
  connected.push(presence);
  return { presence, posted };
}

const published = (canvas: unknown) => ({ type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas });

describe("connectVsCodePresence: what the page shares", () => {
  it("touches no window before its first use", () => {
    const added = vi.spyOn(window, "addEventListener");
    const presence = connectVsCodePresence({ postMessage: () => undefined });
    connected.push(presence);
    expect(added).not.toHaveBeenCalled();
    presence.onRemote(() => undefined);
    expect(added).toHaveBeenCalledTimes(1);
  });

  it("withdraws a canvas it shared when it disconnects", () => {
    const { presence, posted } = connect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    presence.setLocal({ selection: ["a"] });
    presence.disconnect();
    expect(posted.at(-1)).toEqual(published(null));
  });

  it("posts nothing after disconnect()", () => {
    const { presence, posted } = connect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    presence.disconnect();
    presence.setLocal({ selection: ["a"] });
    expect(posted).toEqual([]);
  });

  it("logs a listener that throws on its first call, as on every later one", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { presence } = connect();
    expect(() =>
      presence.onRemote(() => {
        throw new Error("listener failed");
      }),
    ).not.toThrow();
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("posts nothing before the extension's first peers, then the canvas set last, once", () => {
    const { presence, posted } = connect();
    presence.setLocal({ selection: ["a"] });
    presence.setLocal({ selection: ["b"] });
    expect(posted).toEqual([]);

    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    expect(posted).toEqual([published({ selection: ["b"] })]);

    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [peer(1)] });
    expect(posted).toHaveLength(1);
  });

  it("posts every canvas once the extension has spoken, `null` included", () => {
    const { presence, posted } = connect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [], cursors: true });
    expect(posted).toEqual([]);

    presence.setLocal({ selection: ["a"], cursor: { x: 1, y: 2 } });
    presence.setLocal({ selection: ["a"] });
    presence.setLocal(null);
    expect(posted).toEqual([
      published({ selection: ["a"], cursor: { x: 1, y: 2 } }),
      published({ selection: ["a"] }),
      published(null),
    ]);
  });

  it("posts no canvas on the first peers when the editor left the room before", () => {
    const { presence, posted } = connect();
    presence.setLocal({ selection: ["a"] });
    presence.setLocal(null);
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    expect(posted).toEqual([]);
  });

  it("posts a copy, so a later change of the caller's arrays does not reach the extension", () => {
    const { presence, posted } = connect();
    const selection = ["a"];
    const cursor = { x: 1, y: 2 };
    presence.setLocal({ selection, cursor });
    selection.push("b");
    cursor.x = 9;
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [], cursors: true });
    expect(posted).toEqual([published({ selection: ["a"], cursor: { x: 1, y: 2 } })]);
  });

  it("posts no pointer, and nothing for a pointer alone, while the extension shares none", () => {
    const { presence, posted } = connect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    presence.setLocal({ selection: ["a"], cursor: { x: 1, y: 2 } });
    presence.setLocal({ selection: ["a"], cursor: { x: 3, y: 4 } });
    presence.setLocal({ selection: ["a"] });
    presence.setLocal({ selection: ["b"], cursor: { x: 5, y: 6 } });
    expect(posted).toEqual([published({ selection: ["a"] }), published({ selection: ["b"] })]);
  });

  it("posts a canvas equal to the one posted last only once", () => {
    const { presence, posted } = connect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [], cursors: true });
    presence.setLocal({ selection: ["a"], cursor: { x: 1, y: 2 } });
    presence.setLocal({ selection: ["a"], cursor: { x: 1, y: 2 } });
    presence.setLocal(null);
    presence.setLocal(null);
    expect(posted).toEqual([
      published({ selection: ["a"], cursor: { x: 1, y: 2 } }),
      published(null),
    ]);
  });
});

describe("connectVsCodePresence: the room's peers", () => {
  it("calls a new listener back at once with the current peers, then on every delivery", () => {
    const { presence } = connect();
    const before = vi.fn();
    presence.onRemote(before);
    expect(before.mock.calls).toEqual([[[]]]);

    const peers = [peer(1, ["a"]), peer(2)];
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers });
    expect(before).toHaveBeenLastCalledWith(peers);

    const after = vi.fn();
    presence.onRemote(after);
    expect(after.mock.calls).toEqual([[peers]]);
  });

  it("delivers to every listener when one throws", () => {
    const { presence } = connect();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const throwing = vi.fn((peers: PresencePeer[]) => {
      if (peers.length > 0) throw new Error("listener broke");
    });
    const second = vi.fn();
    presence.onRemote(throwing);
    presence.onRemote(second);

    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [peer(1)] });
    expect(throwing).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenLastCalledWith([peer(1)]);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("stops a listener it unsubscribed, and one another listener unsubscribes in its delivery", () => {
    const { presence } = connect();
    const second = vi.fn();
    let stopSecond: () => void = () => undefined;
    const stopFirst = presence.onRemote((peers) => {
      if (peers.length > 0) stopSecond();
    });
    stopSecond = presence.onRemote(second);
    second.mockClear();

    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [peer(1)] });
    expect(second).not.toHaveBeenCalled();

    const third = vi.fn();
    stopFirst();
    presence.onRemote(third);
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [peer(2)] });
    expect(third).toHaveBeenLastCalledWith([peer(2)]);
  });

  it("ignores peers that are no array, other messages and non-messages", () => {
    const { presence, posted } = connect();
    const listener = vi.fn();
    presence.onRemote(listener);
    presence.setLocal({ selection: ["a"] });
    listener.mockClear();

    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: { 0: peer(1) } });
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE });
    fromExtension({ type: "update", text: "x", peers: [peer(1)] });
    fromExtension({ peers: [peer(1)] });
    fromExtension(PRESENCE_PEERS_MESSAGE_TYPE);
    expect(listener).not.toHaveBeenCalled();
    expect(posted).toEqual([]);
  });

  it("delivers nothing after disconnect", () => {
    const { presence } = connect();
    const listener = vi.fn();
    presence.onRemote(listener);
    listener.mockClear();
    presence.disconnect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [peer(1)] });
    expect(listener).not.toHaveBeenCalled();
  });
});
