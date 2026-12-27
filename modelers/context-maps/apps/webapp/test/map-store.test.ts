import { beforeEach, describe, expect, it } from "vitest";
import {
  emptyDocument,
  serializeDocument,
  serializeDocumentText,
  parseDocumentText,
} from "@miragon/context-maps-schema-model";
import { BrowserMapStore } from "../src/map-store";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

const KEY = "cm-modeler:document:v1";
const store = () => new BrowserMapStore(() => localStorage);

beforeEach(() => localStorage.clear());

describe("the browser's copy of the map", () => {
  it("keeps the map in its compact canonical JSON under the key of every version so far", () => {
    store().write(serializeDocumentText(SAMPLE_DOCUMENT));

    expect(localStorage.getItem(KEY)).toBe(serializeDocument(SAMPLE_DOCUMENT, false));
    expect(store().read()).toBe(serializeDocumentText(SAMPLE_DOCUMENT));
  });

  it("reads a copy an earlier version wrote, and starts afresh from none or an empty map", () => {
    localStorage.setItem(KEY, serializeDocument(SAMPLE_DOCUMENT, false));
    expect(store().read()).toBe(serializeDocumentText(SAMPLE_DOCUMENT));

    localStorage.setItem(KEY, serializeDocument(emptyDocument("Kept"), false));
    expect(store().read()).toBeUndefined();
    localStorage.removeItem(KEY);
    expect(store().read()).toBeUndefined();
  });

  it("forgets the map when it is blank", () => {
    const browserStore = store();
    browserStore.write(serializeDocumentText(SAMPLE_DOCUMENT));
    browserStore.write(undefined);

    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("keeps a copy it cannot open until the next map replaces it", () => {
    const newer = JSON.stringify({ version: 2, title: "Newer", contexts: [], relationships: [] });
    localStorage.setItem(KEY, newer);
    const browserStore = store();

    expect(browserStore.read()).toBeUndefined();
    expect(browserStore.lostDocument).toBe(true);
    browserStore.write(undefined);
    expect(localStorage.getItem(KEY)).toBe(newer);

    browserStore.write(serializeDocumentText(SAMPLE_DOCUMENT));
    expect(browserStore.lostDocument).toBe(false);
    expect(localStorage.getItem(KEY)).toBe(serializeDocument(SAMPLE_DOCUMENT, false));
  });

  it("refuses a write only when the storage is full; a blocked storage keeps quiet", () => {
    const full = new BrowserMapStore(
      () =>
        ({
          setItem() {
            throw new DOMException("full", "QuotaExceededError");
          },
        }) as unknown as Storage,
    );
    const blocked = new BrowserMapStore(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const text = serializeDocumentText(SAMPLE_DOCUMENT);

    expect(() => full.write(text)).toThrow("full");
    expect(() => blocked.write(text)).not.toThrow();
    expect(blocked.read()).toBeUndefined();
  });
});
