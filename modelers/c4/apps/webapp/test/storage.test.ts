import { afterEach, describe, expect, it, vi } from "vitest";
import { BrowserWorkspaceStore, LegendStorage } from "../src/storage.js";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, String(value)),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("the autosave", () => {
  it("keeps the workspace and its view under the app's keys", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const store = new BrowserWorkspaceStore();
    expect(store.read()).toBeUndefined();
    store.write("workspace {\n}\n", { fromLink: false, view: "Containers-shop" });
    expect(storage.getItem("c4-modeler.document")).toBe("workspace {\n}\n");
    expect(storage.getItem("c4-modeler.view")).toBe("Containers-shop");
    store.write("workspace {\n}\n", { fromLink: false, view: "SystemLandscape" });
    expect([store.read(), store.readView()]).toEqual(["workspace {\n}\n", "SystemLandscape"]);
    store.write(undefined, { fromLink: false });
    expect([store.read(), store.readView()]).toEqual([undefined, undefined]);
    expect(storage.length).toBe(0);
  });

  it("remembers whether the legend was open, and nothing before the first toggle", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    const legend = new LegendStorage();
    expect(legend.readOpen()).toBeUndefined();
    legend.writeOpen(true);
    expect(legend.readOpen()).toBe(true);
    legend.writeOpen(false);
    expect(legend.readOpen()).toBe(false);
  });

  it("keeps nothing and throws nothing where the browser refuses the storage", () => {
    const refusing = memoryStorage();
    const refuse = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    Object.assign(refusing, { getItem: refuse, setItem: refuse, removeItem: refuse });
    vi.stubGlobal("localStorage", refusing);
    const store = new BrowserWorkspaceStore();
    expect(() =>
      store.write("workspace {\n}\n", { fromLink: false, view: "SystemLandscape" }),
    ).not.toThrow();
    expect(store.read()).toBeUndefined();
    expect(() => store.write(undefined, { fromLink: false })).not.toThrow();
    const legend = new LegendStorage();
    expect(() => legend.writeOpen(true)).not.toThrow();
    expect(legend.readOpen()).toBeUndefined();
  });
});
