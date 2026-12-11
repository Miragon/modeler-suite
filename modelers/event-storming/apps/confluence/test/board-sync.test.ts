import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VersionConflictError, type BoardStore, type StoredBoard } from "../src/board-store.js";
import { connectBoardSync, type BoardSync, type BoardSyncOptions } from "../src/board-sync.js";
import type { BoardSignal } from "../src/board-signal.js";

/** A board's custom content in memory; `writeFromOutside` is another browser or an agent. */
function memoryBoard(initial?: string) {
  const versions: string[] = initial === undefined ? [] : [initial];
  const store: BoardStore = {
    canEdit: async () => true,
    currentVersion: async () => versions.length,
    read: async (): Promise<StoredBoard> => ({
      text: versions.at(-1) ?? "",
      version: versions.length,
    }),
    write: async (text, baseVersion) => {
      beforeNextWrite?.();
      beforeNextWrite = undefined;
      if (baseVersion !== versions.length) throw new VersionConflictError(baseVersion);
      return versions.push(text);
    },
  };
  let beforeNextWrite: (() => void) | undefined;
  return {
    store,
    versions,
    writeFromOutside: (text: string) => versions.push(text),
    /** A write that lands between the board's version check and its upload. */
    writeFromOutsideDuringNextUpload: (text: string) => {
      beforeNextWrite = () => versions.push(text);
    },
  };
}

/** A line-set merge, enough to tell merged from overwritten; a line "conflict" conflicts. */
function lineMerge(base: string, outside: string, draft: string): string {
  if (`${outside}\n${draft}`.split("\n").includes("conflict")) throw new Error("conflict");
  const baseLines = new Set(base.split("\n"));
  const draftLines = draft.split("\n");
  const removed = new Set([...baseLines].filter((line) => !draftLines.includes(line)));
  const added = draftLines.filter((line) => !baseLines.has(line));
  return [...outside.split("\n").filter((line) => !removed.has(line)), ...added].join("\n");
}

/** Realtime between the open boards: `arrive` is a version another board announced. */
function fakeSignal() {
  let listener: ((version: number) => void) | undefined;
  const announced: number[] = [];
  const signal: BoardSignal = {
    announce: (version) => announced.push(version),
    listen: (onVersion) => {
      listener = onVersion;
      return () => (listener = undefined);
    },
  };
  return { signal, announced, arrive: (version: number) => listener?.(version) };
}

/** The canvas: what it shows, and an edit the way the shell reports one. */
function fakeCanvas() {
  const canvas = { shown: [] as string[], current: "" };
  return {
    canvas,
    importText: async (text: string) => {
      canvas.shown.push(text);
      canvas.current = text;
      return true;
    },
    exportText: () => canvas.current,
  };
}

describe("connectBoardSync", () => {
  let sync: BoardSync | undefined;
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    sync?.disconnect();
    vi.useRealTimers();
  });

  async function connect(
    page: ReturnType<typeof memoryBoard>,
    onConflict: BoardSyncOptions["onConflict"] = vi.fn(),
    more: Partial<BoardSyncOptions> = {},
  ) {
    const view = fakeCanvas();
    sync = await connectBoardSync({
      store: page.store,
      importText: view.importText,
      exportText: view.exportText,
      merge: lineMerge,
      onConflict,
      onSaveFailed: (error) => {
        throw error;
      },
      saveDelayMs: 100,
      pollMs: 1000,
      ...more,
    });
    await sync.ready;
    const edit = (text: string) => {
      view.canvas.current = text;
      sync?.pushEdit();
    };
    const settle = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await sync?.idle();
    };
    return { canvas: view.canvas, edit, settle, onConflict };
  }

  it("shows the board's text first", async () => {
    const { canvas } = await connect(memoryBoard("a"));
    expect(canvas.shown).toEqual(["a"]);
  });

  it("uploads an edit as the next version once the user pauses", async () => {
    const page = memoryBoard("a");
    const { edit, settle } = await connect(page);
    edit("a\nb");
    await settle(50);
    expect(page.versions).toEqual(["a"]);
    await settle(100);
    expect(page.versions).toEqual(["a", "a\nb"]);
  });

  it("saves a board that starts empty as its first version", async () => {
    const page = memoryBoard();
    const { edit, settle } = await connect(page);
    edit("a");
    await settle(150);
    expect(page.versions).toEqual(["a"]);
  });

  it("merges a version written elsewhere into the user's unsaved edit", async () => {
    const page = memoryBoard("a");
    const { canvas, edit, settle } = await connect(page);
    edit("a\nmine");
    page.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(page.versions.at(-1)).toBe("a\ntheirs\nmine");
  });

  it("shows a version written elsewhere while the user has no unsaved edit", async () => {
    const page = memoryBoard("a");
    const { canvas, settle } = await connect(page);
    page.writeFromOutside("a\ntheirs");
    await settle(1000);
    expect(canvas.current).toBe("a\ntheirs");
    expect(page.versions).toHaveLength(2);
  });

  it("merges a version written between its check and its write, which Confluence refuses as stale", async () => {
    const page = memoryBoard("a");
    const { canvas, edit, settle } = await connect(page);
    edit("a\nmine");
    page.writeFromOutsideDuringNextUpload("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(page.versions).toEqual(["a", "a\ntheirs", "a\ntheirs\nmine"]);
  });

  it("shows the saved version and reports a conflict it cannot merge", async () => {
    const page = memoryBoard("a");
    const { canvas, edit, settle, onConflict } = await connect(page);
    edit("conflict");
    page.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(canvas.current).toBe("a\ntheirs");
    expect(page.versions).toEqual(["a", "a\ntheirs"]);
  });

  it("lets the user take their edit back after a conflict, as the next version", async () => {
    const page = memoryBoard("a");
    let restoreMine: (() => void) | undefined;
    const { canvas, edit, settle } = await connect(page, (_error, restore) => {
      restoreMine = restore;
    });
    edit("conflict");
    page.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs");
    restoreMine?.();
    await settle(150);
    expect(canvas.current).toBe("conflict");
    expect(page.versions).toEqual(["a", "a\ntheirs", "conflict"]);
  });

  it("announces each version it saves to the other open boards", async () => {
    const page = memoryBoard("a");
    const realtime = fakeSignal();
    const { edit, settle } = await connect(page, vi.fn(), { signal: realtime.signal });
    edit("a\nb");
    await settle(150);
    expect(realtime.announced).toEqual([2]);
  });

  it("shows a newer version at once when another board announces it, without waiting to poll", async () => {
    const page = memoryBoard("a");
    const realtime = fakeSignal();
    const { canvas, settle } = await connect(page, vi.fn(), { signal: realtime.signal, pollMs: 0 });
    page.writeFromOutside("a\ntheirs");
    realtime.arrive(2);
    await settle(0);
    expect(canvas.current).toBe("a\ntheirs");
  });

  it("ignores an announcement of a version it already has", async () => {
    const page = memoryBoard("a");
    const realtime = fakeSignal();
    const read = vi.spyOn(page.store, "read");
    await connect(page, vi.fn(), { signal: realtime.signal, pollMs: 0 });
    read.mockClear();
    realtime.arrive(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(read).not.toHaveBeenCalled();
  });

  it("tells onSaved about each version it saves", async () => {
    const page = memoryBoard("a");
    const onSaved = vi.fn();
    const { edit, settle } = await connect(page, vi.fn(), { onSaved });
    edit("a\nb");
    await settle(150);
    expect(onSaved).toHaveBeenCalledWith(2);
  });
});
