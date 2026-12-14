import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ModelSync,
  ModelVersion,
  type ModelSyncOptions,
  type SyncNotices,
} from "../src/core/index.js";
import { fakeCanvas, fakeChannel, lineMerge, memoryModel } from "./support.js";

describe("ModelSync", () => {
  let sync: ModelSync | undefined;
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    sync?.disconnect();
    vi.useRealTimers();
  });

  async function connect(
    model: ReturnType<typeof memoryModel>,
    onConflict: SyncNotices["conflict"] = vi.fn(),
    more: Partial<ModelSyncOptions> & { readable?: (text: string) => boolean } = {},
  ) {
    const { readable, ...options } = more;
    const view = fakeCanvas(readable);
    sync = new ModelSync({
      repository: model.repository,
      canvas: view.canvas,
      merge: lineMerge,
      notices: {
        conflict: onConflict,
        saveFailed: (error) => {
          throw error;
        },
      },
      saveDelayMs: 100,
      pollMs: 1000,
      ...options,
    });
    await sync.ready;
    const edit = (text: string) => {
      view.state.current = text;
      sync?.pushEdit();
    };
    const settle = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await sync?.idle();
    };
    return { canvas: view.state, edit, settle, onConflict };
  }

  it("shows the board's text first", async () => {
    const { canvas } = await connect(memoryModel("a"));
    expect(canvas.shown).toEqual(["a"]);
  });

  it("uploads an edit as the next version once the user pauses", async () => {
    const model = memoryModel("a");
    const { edit, settle } = await connect(model);
    edit("a\nb");
    await settle(50);
    expect(model.versions).toEqual(["a"]);
    await settle(100);
    expect(model.versions).toEqual(["a", "a\nb"]);
  });

  it("saves a board that starts empty as its first version", async () => {
    const model = memoryModel();
    const { edit, settle } = await connect(model);
    edit("a");
    await settle(150);
    expect(model.versions).toEqual(["a"]);
  });

  it("merges a version written elsewhere into the user's unsaved edit", async () => {
    const model = memoryModel("a");
    const { canvas, edit, settle } = await connect(model);
    edit("a\nmine");
    model.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(model.versions.at(-1)).toBe("a\ntheirs\nmine");
  });

  it("shows a version written elsewhere while the user has no unsaved edit", async () => {
    const model = memoryModel("a");
    const { canvas, settle } = await connect(model);
    model.writeFromOutside("a\ntheirs");
    await settle(1000);
    expect(canvas.current).toBe("a\ntheirs");
    expect(model.versions).toHaveLength(2);
  });

  it("merges a version written between its check and its write, which Confluence refuses as stale", async () => {
    const model = memoryModel("a");
    const { canvas, edit, settle } = await connect(model);
    edit("a\nmine");
    model.writeFromOutsideDuringNextWrite("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(model.versions).toEqual(["a", "a\ntheirs", "a\ntheirs\nmine"]);
  });

  it("shows the saved version and reports a conflict it cannot merge", async () => {
    const model = memoryModel("a");
    const { canvas, edit, settle, onConflict } = await connect(model);
    edit("conflict");
    model.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(canvas.current).toBe("a\ntheirs");
    expect(model.versions).toEqual(["a", "a\ntheirs"]);
  });

  it("lets the user take their edit back after a conflict, as the next version", async () => {
    const model = memoryModel("a");
    let restoreMine: (() => void) | undefined;
    const { canvas, edit, settle } = await connect(model, (_error, restore) => {
      restoreMine = restore;
    });
    edit("conflict");
    model.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs");
    restoreMine?.();
    await settle(150);
    expect(canvas.current).toBe("conflict");
    expect(model.versions).toEqual(["a", "a\ntheirs", "conflict"]);
  });

  it("announces each version it saves to the other open boards", async () => {
    const model = memoryModel("a");
    const realtime = fakeChannel();
    const { edit, settle } = await connect(model, vi.fn(), { channel: realtime.channel });
    edit("a\nb");
    await settle(150);
    expect(realtime.announced).toEqual([2]);
  });

  it("shows a newer version at once when another board announces it, without waiting to poll", async () => {
    const model = memoryModel("a");
    const realtime = fakeChannel();
    const { canvas, settle } = await connect(model, vi.fn(), {
      channel: realtime.channel,
      pollMs: 0,
    });
    model.writeFromOutside("a\ntheirs");
    realtime.arrive(2);
    await settle(0);
    expect(canvas.current).toBe("a\ntheirs");
  });

  it("ignores an announcement of a version it already has", async () => {
    const model = memoryModel("a");
    const realtime = fakeChannel();
    const read = vi.spyOn(model.repository, "read");
    await connect(model, vi.fn(), { channel: realtime.channel, pollMs: 0 });
    read.mockClear();
    realtime.arrive(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(read).not.toHaveBeenCalled();
  });

  it("tells onSaved about each version it saves", async () => {
    const model = memoryModel("a");
    const onSaved = vi.fn();
    const { edit, settle } = await connect(model, vi.fn(), { onSaved });
    edit("a\nb");
    await settle(150);
    expect(onSaved).toHaveBeenCalledWith(ModelVersion.of(2));
  });

  it("never saves over a version the canvas could not read, not even when the page closes", async () => {
    const model = memoryModel("broken");
    const { canvas } = await connect(model, vi.fn(), { readable: (text) => text !== "broken" });
    await sync?.flush();
    expect(canvas.shown).toEqual([]);
    expect(model.versions).toEqual(["broken"]);
  });

  it("keeps a version written elsewhere that the canvas cannot read, and shows the next readable one", async () => {
    const model = memoryModel("a");
    const { canvas, settle } = await connect(model, vi.fn(), {
      readable: (text) => text !== "broken",
    });
    model.writeFromOutside("broken");
    await settle(1000);
    await settle(1000);
    expect(model.versions).toEqual(["a", "broken"]);
    model.writeFromOutside("fixed");
    await settle(1000);
    expect(canvas.current).toBe("fixed");
    expect(model.versions).toEqual(["a", "broken", "fixed"]);
  });

  it("tries a failed save again on its own and tells the user once", async () => {
    const model = memoryModel("a");
    const saveFailed = vi.fn();
    const { edit, settle } = await connect(model, vi.fn(), {
      notices: { conflict: vi.fn(), saveFailed },
    });
    model.failNextWrites(2);
    edit("a\nb");
    await settle(100);
    expect(model.versions).toEqual(["a"]);
    await settle(200);
    await settle(400);
    expect(model.versions).toEqual(["a", "a\nb"]);
    expect(saveFailed).toHaveBeenCalledTimes(1);
  });
});
