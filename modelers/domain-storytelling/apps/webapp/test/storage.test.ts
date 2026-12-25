import { describe, expect, it } from "vitest";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { BrowserDocumentStore } from "../src/storage.js";

/** A `localStorage` of one page visit. */
function storageHolding(entries: Record<string, string>): Storage {
  const items = new Map(Object.entries(entries));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

const EXAMPLE = domainStorytellingNotation.exampleText;

describe("the web app's document sources", () => {
  it("hands out the kept text as it is, also one that no longer opens, for the canvas to refuse", () => {
    const kept = new BrowserDocumentStore(storageHolding({ [BrowserDocumentStore.KEY]: EXAMPLE }));
    expect(kept.read()).toBe(EXAMPLE);

    const lost = new BrowserDocumentStore(
      storageHolding({ [BrowserDocumentStore.KEY]: '{ "domainStory": ' }),
    );
    expect(lost.read()).toBe('{ "domainStory": ');
  });

  it("forgets the document when the app writes none", () => {
    const storage = storageHolding({ [BrowserDocumentStore.KEY]: EXAMPLE });
    new BrowserDocumentStore(storage).write(undefined);
    expect(storage.getItem(BrowserDocumentStore.KEY)).toBeNull();
  });
});
