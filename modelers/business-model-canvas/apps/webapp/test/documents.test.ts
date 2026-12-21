import { describe, expect, it } from "vitest";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";
import { DeflateLinkCodec } from "@miragon/modeler-shell/web";
import { BrowserCanvasStore, CanonicalText, CanvasLinkCodec } from "../src/documents.js";

const EXAMPLE = businessModelCanvasNotation.exampleText;
const NEW_CANVAS = businessModelCanvasNotation.newModelText(NEW_CANVAS_TITLE);

/** A Storage with nothing but the calls the store makes, or one that refuses each of them. */
function storage(entries: Map<string, string>, refuses = false): () => Storage {
  const refuse = (): never => {
    throw new DOMException("The storage is blocked.", "SecurityError");
  };
  return () =>
    ({
      getItem: (key: string) => (refuses ? refuse() : (entries.get(key) ?? null)),
      setItem: (key: string, value: string) => (refuses ? refuse() : void entries.set(key, value)),
      removeItem: (key: string) => (refuses ? refuse() : void entries.delete(key)),
    }) as Storage;
}

describe("CanonicalText.value", () => {
  it("writes a canvas as the canvas does, and a blank text as a new canvas", () => {
    expect(new CanonicalText(EXAMPLE).value()).toBe(EXAMPLE);
    expect(new CanonicalText(" \n").value()).toBe(NEW_CANVAS);
    expect(() => new CanonicalText("channels: [a").value()).toThrow(/no YAML/);
  });
});

describe("CanvasLinkCodec", () => {
  it("reads the shell's #mz= link as a canvas, a link to a text that is none as broken", async () => {
    const codec = new CanvasLinkCodec();
    expect(await codec.read(await codec.hashOf(EXAMPLE))).toBe(EXAMPLE);
    const broken = await new DeflateLinkCodec().hashOf("channels: [a");
    expect(codec.holdsDocument(broken)).toBe(true);
    expect(await codec.read(broken)).toBeNull();
  });
});

describe("BrowserCanvasStore", () => {
  it("keeps the canvas under its key and forgets a blank one", () => {
    const entries = new Map<string, string>();
    const store = new BrowserCanvasStore(storage(entries), "canvas.document");
    store.write(EXAMPLE);
    expect(entries.get("canvas.document")).toBe(EXAMPLE);
    expect(store.read()).toBe(EXAMPLE);
    store.write(undefined);
    expect(store.read()).toBeUndefined();
  });

  it("finds nothing in a blocked storage, and hands a kept text that is no canvas on as it is", () => {
    const blocked = new BrowserCanvasStore(storage(new Map(), true), "key");
    expect(blocked.read()).toBeUndefined();
    expect(() => blocked.write("x")).not.toThrow();
    const kept = new BrowserCanvasStore(storage(new Map([["key", "channels: [a"]])), "key");
    expect(kept.read()).toBe("channels: [a");
  });
});
