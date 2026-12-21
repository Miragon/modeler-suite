import { describe, expect, it, vi } from "vitest";
import type { ToastRequest } from "../core/index.js";
import { ReplaceUndo } from "./replace-undo.js";

function replaceUndo() {
  const toasts: Array<{ request: ToastRequest; dismiss: ReturnType<typeof vi.fn> }> = [];
  const undo = new ReplaceUndo(
    (request) => {
      const toast = { request, dismiss: vi.fn() };
      toasts.push(toast);
      return toast;
    },
    { replaced: "Board replaced", undo: "Undo" },
  );
  return { undo, toasts };
}

describe("ReplaceUndo", () => {
  it("offers the previous document in an info toast with Undo", () => {
    const { undo, toasts } = replaceUndo();
    const restore = vi.fn();

    undo.offer(restore);

    expect(undo.isOffered()).toBe(true);
    expect(toasts[0]?.request).toMatchObject({
      status: "info",
      text: "Board replaced",
      action: { label: "Undo" },
    });
    toasts[0]?.request.action?.onSelect();
    expect(restore).toHaveBeenCalledOnce();
    expect(undo.isOffered()).toBe(false);
  });

  it("takes it back by key: the toast goes, the document comes back", () => {
    const { undo, toasts } = replaceUndo();
    const restore = vi.fn();
    undo.offer(restore);

    undo.takeBack();

    expect(toasts[0]?.dismiss).toHaveBeenCalledOnce();
    expect(restore).toHaveBeenCalledOnce();
    expect(undo.isOffered()).toBe(false);
    undo.takeBack();
    expect(restore).toHaveBeenCalledOnce();
  });

  it("keeps one offer: a new one and an edit withdraw the last", () => {
    const { undo, toasts } = replaceUndo();
    const first = vi.fn();
    undo.offer(first);
    undo.offer(vi.fn());

    expect(toasts[0]?.dismiss).toHaveBeenCalledOnce();
    toasts[0]?.request.action?.onSelect();
    expect(first).toHaveBeenCalledOnce();
    expect(undo.isOffered()).toBe(true);

    undo.withdraw();
    expect(toasts[1]?.dismiss).toHaveBeenCalledOnce();
    expect(undo.isOffered()).toBe(false);
  });
});
