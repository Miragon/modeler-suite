import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoardRow } from "../blocks/board/src/board-row.js";
import { connectRowDocumentSync, type TextMerge } from "../blocks/board/src/row-document-sync.js";

const DEBOUNCE_MS = 400;

class FakeRow implements BoardRow {
  readonly written: string[] = [];
  private listener: ((text: string) => void) | undefined;

  subscribe(onText: (text: string) => void): () => void {
    this.listener = onText;
    return () => (this.listener = undefined);
  }

  write(text: string): Promise<void> {
    this.written.push(text);
    return Promise.resolve();
  }

  /** A snapshot from Notion: another person's edit, or the echo of the block's own write. */
  deliver(text: string): void {
    this.listener?.(text);
  }
}

function connect(merge: TextMerge = (_base, external) => external) {
  const row = new FakeRow();
  const imported: string[] = [];
  let canvas = "";
  const sync = connectRowDocumentSync({
    row,
    importText: async (text) => {
      imported.push(text);
      canvas = text;
      return true;
    },
    exportText: () => canvas,
    canWrite: () => true,
    merge,
    debounceMs: DEBOUNCE_MS,
    onError: (message) => {
      throw new Error(message);
    },
  });
  const editOnCanvas = (text: string): void => {
    canvas = text;
    sync.pushEdit();
  };
  return { row, imported, sync, editOnCanvas };
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(DEBOUNCE_MS + 1);
}

describe("connectRowDocumentSync", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("imports the row's first text and writes a canvas edit once Notion is quiet", async () => {
    const { row, imported, sync, editOnCanvas } = connect();
    row.deliver("a");
    await sync.ready;
    editOnCanvas("ab");
    editOnCanvas("abc");
    await settle();
    expect(imported).toEqual(["a"]);
    expect(row.written).toEqual(["abc"]);
  });

  it("ignores the echo of its own write", async () => {
    const { row, imported, sync, editOnCanvas } = connect();
    row.deliver("a");
    await sync.ready;
    editOnCanvas("ab");
    await settle();
    row.deliver("ab");
    await sync.imported();
    expect(imported).toEqual(["a"]);
  });

  it("ignores a late echo of an older write while a newer edit waits", async () => {
    const merge = vi.fn<TextMerge>((_base, external) => external);
    const { row, imported, sync, editOnCanvas } = connect(merge);
    row.deliver("a");
    await sync.ready;
    editOnCanvas("ab");
    await settle();
    editOnCanvas("abc");
    row.deliver("ab");
    await settle();
    expect(merge).not.toHaveBeenCalled();
    expect(imported).toEqual(["a"]);
    expect(row.written).toEqual(["ab", "abc"]);
  });

  it("imports another person's edit when the canvas has nothing unwritten", async () => {
    const { row, imported, sync } = connect();
    row.deliver("a");
    await sync.ready;
    row.deliver("b");
    await sync.imported();
    expect(imported).toEqual(["a", "b"]);
  });

  it("merges another person's edit with an unwritten canvas edit, shows and writes the result", async () => {
    const merge = vi.fn<TextMerge>(() => "merged");
    const { row, imported, sync, editOnCanvas } = connect(merge);
    row.deliver("base");
    await sync.ready;
    editOnCanvas("draft");
    row.deliver("external");
    await sync.imported();
    await settle();
    expect(merge).toHaveBeenCalledWith("base", "external", "draft");
    expect(imported).toEqual(["base", "merged"]);
    expect(row.written).toEqual(["merged"]);
  });

  it("shows Notion's text when the merge finds a conflict", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { row, imported, sync, editOnCanvas } = connect(() => {
      throw new Error("conflict");
    });
    row.deliver("base");
    await sync.ready;
    editOnCanvas("draft");
    row.deliver("external");
    await sync.imported();
    await settle();
    expect(imported).toEqual(["base", "external"]);
    expect(row.written).toEqual([]);
    warn.mockRestore();
  });
});
