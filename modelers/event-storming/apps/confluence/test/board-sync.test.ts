import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VersionConflictError, type BoardStore, type StoredBoard } from "../src/board-store.js";
import { connectBoardSync, type BoardSync } from "../src/board-sync.js";

/** The page's attachment in memory; `writeFromOutside` is another browser or an agent. */
function memoryAttachment(initial?: string, options: { conditionalWrites?: boolean } = {}) {
  const versions: string[] = initial === undefined ? [] : [initial];
  const attachment: BoardStore = {
    currentVersion: async () => versions.length,
    read: async (): Promise<StoredBoard> => ({
      text: versions.at(-1) ?? "",
      version: versions.length,
    }),
    write: async (text, baseVersion) => {
      beforeNextWrite?.();
      beforeNextWrite = undefined;
      if (options.conditionalWrites && baseVersion !== versions.length) {
        throw new VersionConflictError(baseVersion);
      }
      const version = versions.push(text);
      if (version === baseVersion + 1) return { version };
      return { version, overwritten: { text: versions[version - 2] ?? "", version: version - 1 } };
    },
  };
  let beforeNextWrite: (() => void) | undefined;
  return {
    attachment,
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

  async function connect(page: ReturnType<typeof memoryAttachment>, onConflict = vi.fn()) {
    const view = fakeCanvas();
    sync = await connectBoardSync({
      store: page.attachment,
      importText: view.importText,
      exportText: view.exportText,
      merge: lineMerge,
      onConflict,
      onSaveFailed: (error) => {
        throw error;
      },
      saveDelayMs: 100,
      pollMs: 1000,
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

  it("shows the attachment's text first", async () => {
    const { canvas } = await connect(memoryAttachment("a"));
    expect(canvas.shown).toEqual(["a"]);
  });

  it("uploads an edit as the next version once the user pauses", async () => {
    const page = memoryAttachment("a");
    const { edit, settle } = await connect(page);
    edit("a\nb");
    await settle(50);
    expect(page.versions).toEqual(["a"]);
    await settle(100);
    expect(page.versions).toEqual(["a", "a\nb"]);
  });

  it("creates the attachment on the first save of a page without one", async () => {
    const page = memoryAttachment();
    const { edit, settle } = await connect(page);
    edit("a");
    await settle(150);
    expect(page.versions).toEqual(["a"]);
  });

  it("merges a version written elsewhere into the user's unsaved edit", async () => {
    const page = memoryAttachment("a");
    const { canvas, edit, settle } = await connect(page);
    edit("a\nmine");
    page.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(page.versions.at(-1)).toBe("a\ntheirs\nmine");
  });

  it("shows a version written elsewhere while the user has no unsaved edit", async () => {
    const page = memoryAttachment("a");
    const { canvas, settle } = await connect(page);
    page.writeFromOutside("a\ntheirs");
    await settle(1000);
    expect(canvas.current).toBe("a\ntheirs");
    expect(page.versions).toHaveLength(2);
  });

  it("merges back a version written between its check and its upload", async () => {
    const page = memoryAttachment("a");
    const { canvas, edit, settle } = await connect(page);
    edit("a\nmine");
    page.writeFromOutsideDuringNextUpload("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(page.versions).toEqual(["a", "a\ntheirs", "a\nmine", "a\ntheirs\nmine"]);
  });

  it("merges a version written in between when the store refuses the stale write", async () => {
    const page = memoryAttachment("a", { conditionalWrites: true });
    const { canvas, edit, settle } = await connect(page);
    edit("a\nmine");
    page.writeFromOutsideDuringNextUpload("a\ntheirs");
    await settle(150);
    expect(canvas.current).toBe("a\ntheirs\nmine");
    await settle(150);
    expect(page.versions).toEqual(["a", "a\ntheirs", "a\ntheirs\nmine"]);
  });

  it("shows the saved version and reports a conflict it cannot merge", async () => {
    const page = memoryAttachment("a");
    const { canvas, edit, settle, onConflict } = await connect(page);
    edit("conflict");
    page.writeFromOutside("a\ntheirs");
    await settle(150);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(canvas.current).toBe("a\ntheirs");
    expect(page.versions).toEqual(["a", "a\ntheirs"]);
  });
});
