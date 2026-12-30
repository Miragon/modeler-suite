import { afterEach, describe, expect, it, vi } from "vitest";
import { ContentChanges } from "../src/collaborative/content-changes.js";

/** egon-core's content listeners: a set, told one after the other. */
class FakeClient {
  readonly #listeners = new Set<() => void>();

  onContentChanged(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  change(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}

function changesOf(client: FakeClient) {
  const changes = new ContentChanges(client);
  const heard = vi.fn();
  return { changes, heard, unsubscribe: changes.subscribe(heard) };
}

describe("ContentChanges", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("passes each change on, until the listener goes", () => {
    const client = new FakeClient();
    const { heard, unsubscribe } = changesOf(client);
    client.change();
    client.change();
    expect(heard).toHaveBeenCalledTimes(2);
    unsubscribe();
    client.change();
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("tells several changes of one edit once, after the edit, and none of an edit without one", () => {
    const client = new FakeClient();
    const { changes, heard } = changesOf(client);
    changes.asOne(() => {
      client.change();
      client.change();
      expect(heard).not.toHaveBeenCalled();
    });
    expect(heard).toHaveBeenCalledTimes(1);
    changes.asOne(() => undefined);
    expect(heard).toHaveBeenCalledTimes(1);
    client.change();
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("calls a listener that was added twice once, as egon-core does", () => {
    const client = new FakeClient();
    const { changes, heard } = changesOf(client);
    changes.subscribe(heard);
    client.change();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("tells the others when one listener throws, and reports it", () => {
    const reported = vi.fn();
    vi.stubGlobal("reportError", reported);
    const client = new FakeClient();
    const changes = new ContentChanges(client);
    const heard = vi.fn();
    const broken = new Error("broken");
    changes.subscribe(() => {
      throw broken;
    });
    changes.subscribe(heard);
    changes.asOne(() => client.change());
    expect(heard).toHaveBeenCalledTimes(1);
    expect(reported).toHaveBeenCalledWith(broken);
  });

  it("tells no one any more once a listener ended the client or took another one away", () => {
    const client = new FakeClient();
    const changes = new ContentChanges(client);
    const heard = vi.fn();
    changes.subscribe(() => changes.stop());
    const unsubscribe = changes.subscribe(heard);
    changes.asOne(() => client.change());
    expect(heard).not.toHaveBeenCalled();

    const other = new ContentChanges(client);
    other.subscribe(() => unsubscribe());
    changes.asOne(() => other.asOne(() => client.change()));
    expect(heard).not.toHaveBeenCalled();
  });
});
