import { afterEach, describe, expect, it, vi } from "vitest";

import type { ShellHandle } from "../../dom/index.js";
import type { IdeDocument } from "../../ide/index.js";
import { PRESENCE_PEERS_MESSAGE_TYPE, vsCodeEditorHost, type VsCodeEditorApi } from "./index.js";

function fromExtension(data: unknown): void {
  window.dispatchEvent(new MessageEvent("message", { data }));
}

const documents: IdeDocument[] = [];

afterEach(() => {
  for (const document of documents.splice(0)) document.disconnect();
});

function host() {
  const posted: unknown[] = [];
  let state: unknown;
  const api: VsCodeEditorApi = {
    postMessage: (message) => void posted.push(message),
    getState: () => state,
    setState: (next) => void (state = next),
  };
  const shell = { setProblems: () => undefined } as unknown as ShellHandle;
  const editorHost = vsCodeEditorHost({}, api);
  async function connect(): Promise<IdeDocument> {
    const connected = await editorHost.connectDocument(shell, {
      importText: () => Promise.resolve(true),
      exportText: () => "",
      canWrite: () => true,
      commands: {},
    });
    documents.push(connected);
    return connected;
  }
  return { editorHost, posted, connect };
}

describe("vsCodeEditorHost: presence", () => {
  it("offers the room as `presence`, posting nothing until the extension speaks", async () => {
    const { editorHost, posted, connect } = host();
    await connect();
    editorHost.presence?.setLocal({ selection: ["a"] });
    expect(posted).toEqual([{ type: "ready" }]);

    const listener = vi.fn();
    editorHost.presence?.onRemote(listener);
    const peers = [{ clientId: 7, user: { name: "Ada", color: "#1a73e8" } }];
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers });
    expect(listener).toHaveBeenLastCalledWith(peers);
    expect(posted.at(-1)).toEqual({ type: "presence.publish", canvas: { selection: ["a"] } });
  });

  it("stops the presence with the document", async () => {
    const { editorHost, connect } = host();
    const connected = await connect();
    const listener = vi.fn();
    editorHost.presence?.onRemote(listener);
    listener.mockClear();
    connected.disconnect();
    fromExtension({ type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] });
    expect(listener).not.toHaveBeenCalled();
  });
});
