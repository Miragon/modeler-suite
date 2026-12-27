import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Topology, type TtDocument } from "@miragon/team-topologies-schema-model";
import { BrowserDiagramStore, LegendPreference } from "./persistence";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const SAMPLE_DOCUMENT = Topology.parse(teamTopologiesNotation.exampleText).document;

const AUTOSAVE_KEY = "tt-modeler:document:v1";
const PREVIOUS_KEY = "tt-modeler:document:v1:previous";
const OWN_DIAGRAM: TtDocument = { ...SAMPLE_DOCUMENT, title: "Own diagram" };
const SHARED_DIAGRAM: TtDocument = { ...SAMPLE_DOCUMENT, title: "Shared diagram" };
const EDIT = { fromLink: false };
const LINK = { fromLink: true };

function textOf(document: TtDocument): string {
  return Topology.of(document).text(false);
}

/** What an earlier visit left in the browser's storage under `key`. */
function storeInBrowser(key: string, document: TtDocument): void {
  window.localStorage.setItem(key, textOf(document));
}

function storedTitle(key: string): string | undefined {
  const raw = window.localStorage.getItem(key);
  return raw ? Topology.parse(raw).document.title : undefined;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function storeWithEvents() {
  const events = { onPreviousKept: vi.fn(), onFull: vi.fn() };
  return { store: new BrowserDiagramStore(events), events };
}

describe("the browser's store", () => {
  it("reads the stored diagram as compact text, nothing for an empty one, and throws for damage", () => {
    const { store } = storeWithEvents();
    expect(store.read()).toBeUndefined();
    storeInBrowser(AUTOSAVE_KEY, OWN_DIAGRAM);
    expect(store.read()).toBe(textOf(OWN_DIAGRAM));
    storeInBrowser(AUTOSAVE_KEY, Topology.empty("Draft").document);
    expect(store.read()).toBeUndefined();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    window.localStorage.setItem(AUTOSAVE_KEY, "{ not json");
    expect(() => store.read()).toThrow();
  });

  it("moves the stored diagram of another document aside before it writes over it", () => {
    storeInBrowser(AUTOSAVE_KEY, OWN_DIAGRAM);
    const { store, events } = storeWithEvents();
    expect(store.previousAvailable).toBe(false);

    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), EDIT);

    expect(storedTitle(AUTOSAVE_KEY)).toBe("Shared diagram");
    expect(storedTitle(PREVIOUS_KEY)).toBe("Own diagram");
    expect(store.previousAvailable).toBe(true);
    expect(events.onPreviousKept).toHaveBeenCalledOnce();
  });

  it("leaves the previous diagram alone while the shown document goes on", () => {
    const { store } = storeWithEvents();
    store.documentShown();
    store.write(textOf(OWN_DIAGRAM), EDIT);
    store.write(textOf({ ...OWN_DIAGRAM, title: "Own, renamed" }), EDIT);

    expect(storedTitle(AUTOSAVE_KEY)).toBe("Own, renamed");
    expect(window.localStorage.getItem(PREVIOUS_KEY)).toBeNull();
  });

  it("keeps no empty or identical stored diagram, and forgets the stored one for a blank diagram", () => {
    storeInBrowser(AUTOSAVE_KEY, Topology.empty("Draft").document);
    const { store } = storeWithEvents();
    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), EDIT);
    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), EDIT);
    expect(window.localStorage.getItem(PREVIOUS_KEY)).toBeNull();

    store.write(undefined, EDIT);
    expect(window.localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
  });

  it("keeps the own diagram while a link shows another, until the linked one is edited", () => {
    storeInBrowser(AUTOSAVE_KEY, OWN_DIAGRAM);
    const { store } = storeWithEvents();

    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), LINK);
    expect(storedTitle(AUTOSAVE_KEY)).toBe("Own diagram");

    store.write(textOf({ ...SHARED_DIAGRAM, title: "Shared, edited" }), EDIT);
    expect(storedTitle(AUTOSAVE_KEY)).toBe("Shared, edited");
    expect(storedTitle(PREVIOUS_KEY)).toBe("Own diagram");
  });

  it("stores a linked diagram where it displaces nothing", () => {
    const { store } = storeWithEvents();
    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), LINK);
    expect(storedTitle(AUTOSAVE_KEY)).toBe("Shared diagram");
  });

  it("writes nothing when the storage has no room for the copy, and tells once", () => {
    storeInBrowser(AUTOSAVE_KEY, OWN_DIAGRAM);
    const { store, events } = storeWithEvents();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    setItem.mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });

    store.documentShown();
    store.write(textOf(SHARED_DIAGRAM), EDIT);
    store.write(textOf(SHARED_DIAGRAM), EDIT);

    setItem.mockRestore();
    expect(storedTitle(AUTOSAVE_KEY)).toBe("Own diagram");
    expect(events.onFull).toHaveBeenCalledOnce();
  });

  it("takes the previous diagram, and no longer offers one that is gone", () => {
    storeInBrowser(PREVIOUS_KEY, OWN_DIAGRAM);
    const { store } = storeWithEvents();
    expect(store.previousAvailable).toBe(true);
    const taken = store.takePrevious();
    expect(taken.status === "ok" && taken.document.title).toBe("Own diagram");

    window.localStorage.removeItem(PREVIOUS_KEY);
    expect(store.takePrevious()).toEqual({ status: "absent" });
    expect(store.previousAvailable).toBe(false);
  });

  it("restores what it saved, under the key earlier versions used", () => {
    const { store } = storeWithEvents();
    store.documentShown();
    store.write(textOf(OWN_DIAGRAM), EDIT);
    expect(window.localStorage.getItem(AUTOSAVE_KEY)).toBe(textOf(OWN_DIAGRAM));
    expect(storeWithEvents().store.read()).toBe(textOf(OWN_DIAGRAM));
  });

  it("reads the copy 0.10 kept for Restore previous diagram", () => {
    storeInBrowser(PREVIOUS_KEY, OWN_DIAGRAM);
    const previous = storeWithEvents().store.takePrevious();
    expect(previous.status === "ok" && previous.document.title).toBe("Own diagram");
  });

  it("reports a damaged previous diagram instead of an absent one", () => {
    window.localStorage.setItem(PREVIOUS_KEY, "{ not json");
    expect(storeWithEvents().store.takePrevious().status).toBe("corrupt");
  });

  it("pauses the autosave on a full storage, not on one that refuses for other reasons", () => {
    const { store, events } = storeWithEvents();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    setItem.mockImplementationOnce(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    store.documentShown();
    store.write(textOf(OWN_DIAGRAM), EDIT);
    expect(events.onFull).not.toHaveBeenCalled();
    setItem.mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    store.write(textOf(OWN_DIAGRAM), EDIT);
    expect(events.onFull).toHaveBeenCalledOnce();
  });
});

describe("the legend's state", () => {
  it("is undefined until the visitor chose, then what they chose", () => {
    expect(new LegendPreference().read()).toBeUndefined();
    new LegendPreference().write(false);
    expect(new LegendPreference().read()).toBe(false);
    new LegendPreference().write(true);
    expect(new LegendPreference().read()).toBe(true);
  });

  it("ignores a value it did not write", () => {
    window.localStorage.setItem("tt-modeler:legend-open", "maybe");
    expect(new LegendPreference().read()).toBeUndefined();
  });
});
