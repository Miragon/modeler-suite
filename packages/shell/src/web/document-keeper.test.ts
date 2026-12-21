import { describe, expect, it, vi } from "vitest";
import { DocumentKeeper } from "./document-keeper.js";

const EDIT = { fromLink: false };

describe("DocumentKeeper", () => {
  it("reads nothing and keeps nothing without a store", () => {
    const keeper = new DocumentKeeper(undefined, vi.fn());
    const text = vi.fn(() => "title A");

    expect(keeper.read()).toEqual({ kind: "none" });
    keeper.keep(text, EDIT);
    expect(text).not.toHaveBeenCalled();
  });

  it("reads the kept document, none, or one it cannot read", () => {
    const read = vi.fn<() => string | undefined>();
    const keeper = new DocumentKeeper({ read, write: vi.fn() }, vi.fn());

    read.mockReturnValueOnce("title A");
    expect(keeper.read()).toEqual({ kind: "kept", text: "title A" });
    read.mockReturnValueOnce(undefined);
    expect(keeper.read()).toEqual({ kind: "none" });
    read.mockImplementationOnce(() => {
      throw new SyntaxError("not JSON");
    });
    expect(keeper.read()).toEqual({ kind: "unreadable" });
  });

  it("keeps every change and tells about a refused write once, until one succeeds", () => {
    const write = vi.fn<(text: string | undefined, change: { fromLink: boolean }) => void>();
    const refused = vi.fn();
    const keeper = new DocumentKeeper({ read: () => undefined, write }, refused);
    const full = () => {
      throw new DOMException("full", "QuotaExceededError");
    };

    keeper.keep(() => "title A", EDIT);
    expect(write).toHaveBeenLastCalledWith("title A", EDIT);
    write.mockImplementation(full);
    keeper.keep(() => "title B", EDIT);
    keeper.keep(() => "title C", EDIT);
    expect(refused).toHaveBeenCalledOnce();
    write.mockReset();
    keeper.keep(() => undefined, EDIT);
    expect(write).toHaveBeenLastCalledWith(undefined, EDIT);
    write.mockImplementation(full);
    keeper.keep(() => "title D", EDIT);
    expect(refused).toHaveBeenCalledTimes(2);
  });

  it("tells the store whether the change opened a link", () => {
    const write = vi.fn<(text: string | undefined, change: { fromLink: boolean }) => void>();
    const keeper = new DocumentKeeper({ read: () => undefined, write }, vi.fn());

    keeper.keep(() => "title Shared", { fromLink: true });

    expect(write).toHaveBeenLastCalledWith("title Shared", { fromLink: true });
  });

  it("keeps the view beside the text where the store holds one", () => {
    const store = { read: () => "title A", readView: () => "landscape", write: vi.fn() };
    const keeper = new DocumentKeeper(store, vi.fn());

    expect(keeper.read()).toEqual({ kind: "kept", text: "title A", view: "landscape" });
    keeper.keep(
      () => "title B",
      { fromLink: false },
      () => "containers",
    );
    expect(store.write).toHaveBeenCalledWith("title B", { fromLink: false, view: "containers" });
  });
});
