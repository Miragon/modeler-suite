import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeCanvas, FakeEventBus, FrameQueue } from "../../test/support/diagram-js.js";
import type { PresenceCanvas, PresencePeer, PresenceSurface } from "../core/index.js";
import { attachIdePresence, type IdeElementsSurface } from "./index.js";
import { PRESENCE_POINTER_MS } from "./presence.js";

type Box = { x: number; y: number; width: number; height: number };

let frames: FrameQueue;

beforeEach(() => {
  frames = new FrameQueue();
  vi.stubGlobal("requestAnimationFrame", frames.request);
  vi.stubGlobal("cancelAnimationFrame", frames.cancel);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function fakeDiagram() {
  const eventBus = new FakeEventBus();
  const canvas = new FakeCanvas(eventBus);
  canvas.container.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  canvas.container.append(document.createElement("div"));
  document.body.append(canvas.container);
  const services: Record<string, unknown> = { canvas, eventBus };
  return { eventBus, canvas, diagram: { get: <T>(name: string) => services[name] as T } };
}

function fakeElements(boxes: Record<string, Box> = {}) {
  let selected: string[] = [];
  const listeners = new Set<(ids: string[]) => void>();
  const surface: IdeElementsSurface & {
    boxes: Record<string, Box>;
    select(ids: string[]): void;
    rename(from: string, to: string): void;
  } = {
    boxes,
    selection: () => [...selected],
    onSelection(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    bounds: (id) => surface.boxes[id],
    select(ids) {
      selected = ids;
      for (const listener of listeners) listener([...ids]);
    },
    rename(from, to) {
      selected = selected.map((id) => (id === from ? to : id));
    },
  };
  return { surface, listeners };
}

function fakePresence() {
  const published: Array<PresenceCanvas | null> = [];
  const listeners = new Set<(peers: PresencePeer[]) => void>();
  const surface: PresenceSurface = {
    setLocal: (canvas) => void published.push(canvas),
    onRemote(listener) {
      listeners.add(listener);
      listener([]);
      return () => void listeners.delete(listener);
    },
  };
  return {
    surface,
    published,
    listeners,
    emit(peers: unknown) {
      for (const listener of listeners) listener(peers as PresencePeer[]);
    },
  };
}

function peer(
  clientId: number,
  selection: unknown[],
  user: Partial<PresencePeer["user"]> = {},
  cursor: unknown = null,
) {
  return {
    clientId,
    user: { name: `Peer ${clientId}`, color: "#1a73e8", ...user },
    canvas: { cursor, selection },
  } as PresencePeer;
}

function point(container: HTMLElement, type: string, clientX = 0, clientY = 0): void {
  container.dispatchEvent(new PointerEvent(type, { clientX, clientY }));
}

function attach(boxes: Record<string, Box> = {}) {
  const diagram = fakeDiagram();
  const elements = fakeElements(boxes);
  const presence = fakePresence();
  const handle = attachIdePresence(diagram.diagram, elements.surface, presence.surface);
  const layer = () => diagram.canvas.container.querySelector<HTMLElement>(".cd-shell-presence");
  return { ...diagram, elements, presence, handle, layer };
}

describe("attachIdePresence: what the editor shares", () => {
  it("publishes the empty selection at once, then the surface's ids on every selection", () => {
    const { elements, presence } = attach();
    expect(presence.published).toEqual([{ selection: [] }]);
    elements.surface.select(["a", "b"]);
    expect(presence.published.at(-1)).toEqual({ selection: ["a", "b"] });
  });

  it("publishes an identical selection once", () => {
    const { elements, presence } = attach();
    elements.surface.select(["a"]);
    elements.surface.select(["a"]);
    elements.surface.select([]);
    elements.surface.select([]);
    expect(presence.published).toEqual([
      { selection: [] },
      { selection: ["a"] },
      { selection: [] },
    ]);
  });

  it("publishes at most PRESENCE_MAX_SELECTION ids", () => {
    const { elements, presence } = attach();
    elements.surface.select(Array.from({ length: 60 }, (_, index) => `e${index}`));
    expect((presence.published.at(-1) as PresenceCanvas).selection).toHaveLength(50);
  });

  it("publishes again after a command when the selected element's id changed (a rename)", () => {
    const { elements, presence, eventBus } = attach();
    elements.surface.select(["a"]);
    eventBus.fire("commandStack.changed");
    expect(presence.published).toHaveLength(2);
    elements.surface.rename("a", "renamed");
    eventBus.fire("commandStack.changed");
    expect(presence.published.at(-1)).toEqual({ selection: ["renamed"] });
    expect(presence.published).toHaveLength(3);
  });

  it("publishes nothing when the surface's selection throws", () => {
    const { elements, presence, eventBus } = attach();
    elements.surface.selection = () => {
      throw new Error("not imported");
    };
    expect(() => eventBus.fire("commandStack.changed")).not.toThrow();
    expect(presence.published).toEqual([{ selection: [] }]);
  });

  it("publishes nothing during a quiet task and the selection it left, once, after it", async () => {
    const { elements, presence, eventBus, handle } = attach();
    elements.surface.select(["a"]);
    const before = presence.published.length;
    const result = await handle.quiet(async () => {
      elements.surface.select([]);
      eventBus.fire("commandStack.changed");
      await Promise.resolve();
      elements.surface.select(["b"]);
      return 42;
    });
    expect(result).toBe(42);
    expect(presence.published.slice(before)).toEqual([{ selection: ["b"] }]);
  });

  it("publishes nothing after a quiet task that ends with the selection it started with", async () => {
    const { elements, presence, handle } = attach();
    elements.surface.select(["a"]);
    const before = presence.published.length;
    await handle.quiet(async () => {
      elements.surface.select([]);
      elements.surface.select(["a"]);
    });
    expect(presence.published).toHaveLength(before);
  });

  it("stays quiet through nested tasks, and ends quiet after a failing one", async () => {
    const { elements, presence, handle } = attach();
    const before = presence.published.length;
    await handle.quiet(async () => {
      await handle.quiet(async () => elements.surface.select(["a"]));
      expect(presence.published).toHaveLength(before);
      elements.surface.select(["b"]);
    });
    expect(presence.published.slice(before)).toEqual([{ selection: ["b"] }]);

    await expect(
      handle.quiet(async () => {
        elements.surface.select(["c"]);
        throw new Error("import failed");
      }),
    ).rejects.toThrow("import failed");
    expect(presence.published.at(-1)).toEqual({ selection: ["c"] });
    elements.surface.select(["d"]);
    expect(presence.published.at(-1)).toEqual({ selection: ["d"] });
  });

  it("leaves the room and stops listening on destroy", () => {
    const { elements, presence, eventBus, handle, layer } = attach({
      a: { x: 0, y: 0, width: 10, height: 10 },
    });
    presence.emit([peer(1, ["a"])]);
    expect(frames.pending).toBe(1);
    handle.destroy();

    expect(presence.published.at(-1)).toBeNull();
    expect(layer()).toBeNull();
    expect(frames.pending).toBe(0);
    expect(elements.listeners.size).toBe(0);
    expect(presence.listeners.size).toBe(0);
    expect(eventBus.count()).toBe(0);
    const count = presence.published.length;
    elements.surface.select(["a"]);
    eventBus.fire("commandStack.changed");
    expect(presence.published).toHaveLength(count);
  });

  it("publishes nothing after destroy, also when a quiet task settles after it", async () => {
    const { elements, presence, handle } = attach();
    elements.surface.select(["a"]);
    let finish!: () => void;
    const task = handle.quiet(() => new Promise<void>((resolve) => (finish = resolve)));
    handle.destroy();
    elements.surface.select([]);
    finish();
    await task;
    expect(presence.published.at(-1)).toBeNull();
  });

  it("does nothing without an element surface or without a host's presence", async () => {
    const diagram = fakeDiagram();
    const presence = fakePresence();
    const elements = fakeElements();
    for (const handle of [
      attachIdePresence(diagram.diagram, undefined, presence.surface),
      attachIdePresence(diagram.diagram, elements.surface, undefined),
    ]) {
      expect(await handle.quiet(async () => "done")).toBe("done");
      handle.destroy();
    }
    expect(presence.published).toEqual([]);
    expect(presence.listeners.size).toBe(0);
    expect(elements.listeners.size).toBe(0);
    expect(diagram.eventBus.count()).toBe(0);
    expect(diagram.canvas.container.querySelector(".cd-shell-presence")).toBeNull();
  });
});

describe("attachIdePresence: the peers", () => {
  const boxes = (): Record<string, Box> => ({
    a: { x: 110, y: 60, width: 20, height: 10 },
    b: { x: 200, y: 100, width: 40, height: 40 },
  });

  function outlines(layer: HTMLElement | null) {
    return [...(layer?.querySelectorAll<HTMLElement>(".cd-shell-presence__outline") ?? [])].map(
      (outline) => [
        outline.style.left,
        outline.style.top,
        outline.style.width,
        outline.style.height,
      ],
    );
  }

  it("lays an inert layer beside the canvas's SVG, never inside it", () => {
    const { canvas, layer } = attach();
    const svg = canvas.container.querySelector("svg");
    expect(layer()?.previousElementSibling).toBe(svg);
    expect(layer()?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.querySelector(".cd-shell-presence")).toBeNull();
  });

  it("outlines each selected element on screen, 3 px off its box, and names the peer at the first", () => {
    const { canvas, presence, layer } = attach(boxes());
    canvas.viewbox({ x: 100, y: 50, width: 500, height: 400 });
    presence.emit([peer(1, ["a", "b"], { name: "Ada" })]);
    frames.run(0);

    expect(outlines(layer())).toEqual([
      ["17px", "17px", "46px", "26px"],
      ["197px", "97px", "86px", "86px"],
    ]);
    const drawn = layer()?.querySelector<HTMLElement>(".cd-shell-presence__peer");
    expect(drawn?.dataset.peer).toBe("1");
    expect(drawn?.dataset.agent).toBeUndefined();
    expect(drawn?.style.getPropertyValue("--modeler-shell-presence-color")).toBe("#1a73e8");
    const name = drawn?.querySelector<HTMLElement>(".cd-shell-presence__name");
    expect(name?.textContent).toBe("Ada");
    expect([name?.style.left, name?.style.top]).toEqual(["17px", "17px"]);
  });

  it("shows a peer's name as text, cleaned and cut, never as markup", () => {
    const { presence, layer } = attach(boxes());
    presence.emit([
      peer(1, ["a"], { name: '<img src=x>\u0007"\\ Ada' }),
      peer(2, ["b"], { name: "x".repeat(40) }),
      peer(3, ["a"], { name: "\u0000 " }),
    ]);
    frames.run(0);
    const names = [...(layer()?.querySelectorAll(".cd-shell-presence__name") ?? [])];
    expect(names.map((name) => name.textContent)).toEqual(["<img src=x> Ada", "x".repeat(24), "?"]);
    expect(layer()?.querySelector("img")).toBeNull();
  });

  it("marks an agent and leaves a colour that is no hex colour to the neutral", () => {
    const { presence, layer } = attach(boxes());
    presence.emit([
      peer(1, ["a"], { kind: "agent" }),
      peer(2, ["b"], { color: "red; background: url(https://example.com/x)" }),
    ]);
    frames.run(0);
    const [agent, uncoloured] = [
      ...(layer()?.querySelectorAll<HTMLElement>(".cd-shell-presence__peer") ?? []),
    ];
    expect(agent?.dataset.agent).toBe("true");
    expect(uncoloured?.getAttribute("style")).toBeNull();
  });

  it("drops ids without a box, and draws a peer with none of them not at all", () => {
    const { presence, layer } = attach(boxes());
    presence.emit([peer(1, ["ghost", 7, "a", null]), peer(2, ["ghost"]), peer(3, [])]);
    frames.run(0);
    expect(outlines(layer())).toHaveLength(1);
    expect(layer()?.querySelectorAll(".cd-shell-presence__peer")).toHaveLength(1);
    expect(layer()?.querySelector(".cd-shell-presence__name")?.textContent).toBe("Peer 1");
  });

  it("skips peers without a user or a canvas, and treats peers that are no array as none", () => {
    const { presence, layer } = attach(boxes());
    presence.emit([
      { clientId: 1, user: { name: "No canvas", color: "#1a73e8" } },
      { clientId: 2, canvas: { cursor: null, selection: ["a"] } },
      null,
      peer(3, ["a"]),
    ]);
    frames.run(0);
    expect(layer()?.querySelectorAll(".cd-shell-presence__peer")).toHaveLength(1);

    presence.emit("no peers");
    frames.run(0);
    expect(layer()?.children).toHaveLength(0);
  });

  it("draws at most PRESENCE_MAX_SELECTION outlines per peer", () => {
    const many: Record<string, Box> = {};
    const ids = Array.from({ length: 60 }, (_, index) => `e${index}`);
    for (const id of ids) many[id] = { x: 0, y: 0, width: 10, height: 10 };
    const { presence, layer } = attach(many);
    presence.emit([peer(1, ids)]);
    frames.run(0);
    expect(outlines(layer())).toHaveLength(50);
  });

  it("draws once per frame on an import, a changed element or a moved view", () => {
    const { presence, layer, eventBus, elements } = attach(boxes());
    presence.emit([peer(1, ["a"])]);
    frames.run(0);
    expect(outlines(layer())[0]?.[0]).toBe("107px");

    elements.surface.boxes.a = { x: 150, y: 60, width: 20, height: 10 };
    eventBus.fire("import.done");
    eventBus.fire("elements.changed");
    eventBus.fire("canvas.viewbox.changed");
    expect(frames.pending).toBe(1);
    frames.run(1);
    expect(outlines(layer())[0]?.[0]).toBe("147px");
  });

  it("logs a drawing that throws and keeps the layer empty", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { presence, layer, elements } = attach(boxes());
    const drawable = elements.surface.bounds;
    elements.surface.bounds = (id) => {
      if (id === "b") throw new Error("no canvas");
      return drawable?.(id);
    };
    presence.emit([peer(1, ["a"]), peer(2, ["b"])]);
    frames.run(0);
    expect(error).toHaveBeenCalledTimes(1);
    expect(layer()?.children).toHaveLength(0);
  });
});

describe("attachIdePresence: the pointer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function attachAtView() {
    const attached = attach();
    // 1000 x 800 px for 500 x 400 diagram units: a scale of 2
    attached.canvas.viewbox({ x: 100, y: 50, width: 500, height: 400 });
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    return attached;
  }

  it("publishes the pointer over the canvas in diagram coordinates, with the selection", () => {
    const { canvas, presence, elements } = attachAtView();
    elements.surface.select(["a"]);
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    point(canvas.container, "pointermove", 41, 30.3);
    expect(presence.published.at(-1)).toEqual({ selection: ["a"], cursor: { x: 120.5, y: 65.2 } });
    elements.surface.select(["b"]);
    expect(presence.published.at(-1)).toEqual({ selection: ["b"], cursor: { x: 120.5, y: 65.2 } });
  });

  it("publishes pointer moves at most once per PRESENCE_POINTER_MS, the latest one last", () => {
    const { canvas, presence } = attachAtView();
    const before = presence.published.length;
    point(canvas.container, "pointermove", 10, 10);
    point(canvas.container, "pointermove", 20, 20);
    point(canvas.container, "pointermove", 30, 30);
    expect(presence.published.slice(before)).toEqual([
      { selection: [], cursor: { x: 105, y: 55 } },
    ]);
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    expect(presence.published.slice(before)).toEqual([
      { selection: [], cursor: { x: 105, y: 55 } },
      { selection: [], cursor: { x: 115, y: 65 } },
    ]);
  });

  it("takes the pointer back at once when it leaves the canvas, and only then", () => {
    const { canvas, presence } = attachAtView();
    point(canvas.container, "pointerleave");
    const before = presence.published.length;
    point(canvas.container, "pointermove", 10, 10);
    point(canvas.container, "pointermove", 20, 20);
    point(canvas.container, "pointerleave");
    expect(presence.published.slice(before)).toEqual([
      { selection: [], cursor: { x: 105, y: 55 } },
      { selection: [] },
    ]);
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    expect(presence.published).toHaveLength(before + 2);
  });

  it("publishes no pointer during a quiet task, and the one it left after it", async () => {
    const { canvas, presence, handle } = attachAtView();
    const before = presence.published.length;
    await handle.quiet(async () => {
      point(canvas.container, "pointermove", 10, 10);
      vi.advanceTimersByTime(PRESENCE_POINTER_MS);
      expect(presence.published).toHaveLength(before);
    });
    expect(presence.published.slice(before)).toEqual([
      { selection: [], cursor: { x: 105, y: 55 } },
    ]);
  });

  it("listens to the pointer no more after destroy, and drops a move that waits", () => {
    const { canvas, presence, handle } = attachAtView();
    const removed = vi.spyOn(canvas.container, "removeEventListener");
    point(canvas.container, "pointermove", 10, 10);
    point(canvas.container, "pointermove", 20, 20);
    expect(vi.getTimerCount()).toBe(1);
    handle.destroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(removed.mock.calls.map(([type]) => type).sort()).toEqual([
      "pointerleave",
      "pointermove",
    ]);
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    point(canvas.container, "pointermove", 30, 30);
    point(canvas.container, "pointerleave");
    expect(presence.published.at(-1)).toBeNull();
  });

  it("moves the shared pointer with the view under a pointer that stands still", () => {
    const { canvas, presence } = attachAtView();
    point(canvas.container, "pointermove", 10, 10);
    expect(presence.published.at(-1)).toEqual({ selection: [], cursor: { x: 105, y: 55 } });
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    canvas.viewbox({ x: 200, y: 100, width: 500, height: 400 });
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    expect(presence.published.at(-1)).toEqual({ selection: [], cursor: { x: 205, y: 105 } });

    point(canvas.container, "pointerleave");
    const before = presence.published.length;
    canvas.viewbox({ x: 0, y: 0, width: 500, height: 400 });
    vi.advanceTimersByTime(PRESENCE_POINTER_MS);
    expect(presence.published).toHaveLength(before);
  });

  it("draws a peer's pointer on its spot with the name beside it, not at the outline", () => {
    const { canvas, presence, layer } = attach({ a: { x: 110, y: 60, width: 20, height: 10 } });
    canvas.viewbox({ x: 100, y: 50, width: 500, height: 400 });
    presence.emit([
      peer(1, ["a"], { name: "Ada" }, { x: 150, y: 75 }),
      peer(2, [], {}, { x: 0, y: 0 }),
    ]);
    frames.run(0);

    const [ada, other] = [
      ...(layer()?.querySelectorAll<HTMLElement>(".cd-shell-presence__peer") ?? []),
    ];
    const pointer = ada?.querySelector<HTMLElement>(".cd-shell-presence__cursor");
    expect([pointer?.style.left, pointer?.style.top]).toEqual(["100px", "50px"]);
    expect(pointer?.querySelector("svg path")?.getAttribute("d")).toMatch(/^M0,0 /);
    const name = pointer?.querySelector<HTMLElement>(".cd-shell-presence__name");
    expect(name?.textContent).toBe("Ada");
    // beside the arrow by the stylesheet, so no inline place may override it
    expect(name?.getAttribute("style")).toBeNull();
    expect(ada?.querySelectorAll(".cd-shell-presence__name")).toHaveLength(1);
    expect(ada?.querySelectorAll(".cd-shell-presence__outline")).toHaveLength(1);
    // a pointer alone is drawn too, also where it lies off the view
    expect(other?.querySelector<HTMLElement>(".cd-shell-presence__cursor")?.style.left).toBe(
      "-200px",
    );
  });

  it("names a peer whose pointer is no finite point at its first outline", () => {
    const { presence, layer } = attach({ a: { x: 0, y: 0, width: 10, height: 10 } });
    presence.emit([
      peer(1, ["a"], {}, { x: Number.NaN, y: 1 }),
      peer(2, ["a"], {}, { x: "1", y: 1 }),
      peer(3, [], {}, { x: Number.POSITIVE_INFINITY, y: 1 }),
    ]);
    frames.run(0);
    expect(layer()?.querySelectorAll(".cd-shell-presence__cursor")).toHaveLength(0);
    expect(layer()?.querySelectorAll(".cd-shell-presence__peer")).toHaveLength(2);
    expect(layer()?.querySelectorAll(".cd-shell-presence__name")).toHaveLength(2);
  });
});
