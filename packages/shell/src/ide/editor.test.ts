import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeCanvas, FakeEventBus, FrameQueue } from "../../test/support/diagram-js.js";
import { cleanup, installFakes, setContainerSize } from "../../test/support/dom.js";
import type { PresenceCanvas, PresencePeer, PresenceSurface } from "../core/index.js";
import { orcaEditorHost } from "../orca/webview/index.js";
import { installOrcaEditorStub, type OrcaStubWindow } from "../testing/orca-stub.js";
import { vsCodeEditorHost, type VsCodeEditorApi } from "../vscode/webview/index.js";
import {
  mountIdeEditor,
  type IdeEditorContext,
  type IdeEditorDefinition,
  type IdeEditorHost,
  type IdeElementsSurface,
  type IdeModelerOptions,
} from "./index.js";

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface FakeModeler {
  readonly diagram: { readonly container: HTMLElement; get<T>(name: string): T };
  readonly options: IdeModelerOptions;
  readonly locks: Array<[boolean, number | undefined]>;
  text: string;
  importText(text: string): Promise<void>;
  exportText(): string;
  onContentChanged(listener: () => void): void;
  contentBounds(): { x: number; y: number; width: number; height: number };
  userEdit(text: string): void;
  readonly bus: FakeEventBus;
  elements?: IdeElementsSurface | undefined;
}

/** What a test adds to the fake modeler: diagram-js services, and a step of every import. */
interface FakeModelerExtras {
  services?: Record<string, unknown>;
  elements?: IdeElementsSurface | undefined;
  onImport?(text: string): void;
}

function fakeModeler(options: IdeModelerOptions, extras: FakeModelerExtras = {}): FakeModeler {
  const bus = new FakeEventBus();
  const canvas = new FakeCanvas(bus);
  const listeners: Array<() => void> = [];
  const services: Record<string, unknown> = {
    canvas,
    eventBus: bus,
    elementRegistry: { get: () => undefined },
    modelerShell: { attachShell: () => () => undefined },
    ...extras.services,
  };
  const modeler: FakeModeler = {
    diagram: { container: canvas.container, get: <T>(name: string) => services[name] as T },
    options,
    locks: [],
    text: "",
    bus,
    elements: extras.elements,
    async importText(text) {
      if (text.includes("broken")) throw new Error("not importable");
      extras.onImport?.(text);
      modeler.text = text;
    },
    exportText: () => modeler.text,
    onContentChanged: (listener) => void listeners.push(listener),
    contentBounds: () => ({ x: 0, y: 0, width: 400, height: 300 }),
    userEdit(text) {
      modeler.text = text;
      for (const listener of listeners) listener();
    },
  };
  return modeler;
}

type TestDefinition = IdeEditorDefinition<FakeModeler> & {
  readonly created: FakeModeler[];
  lastContext?: IdeEditorContext<FakeModeler>;
};

function definition(extras?: FakeModelerExtras): TestDefinition {
  const created: FakeModeler[] = [];
  const board: TestDefinition = {
    created,
    name: "Test board",
    themes: ["light"],
    createModeler(options) {
      const modeler = fakeModeler(options, extras);
      created.push(modeler);
      return modeler;
    },
    setCanvasReadOnly: (modeler, readOnly, options) =>
      void modeler.locks.push([readOnly, options?.delayMs]),
    isEmpty: (modeler) => modeler.text.trim() === "",
    menu: (context) => {
      board.lastContext = context;
      return {
        export: [{ kind: "action", id: "png", label: "PNG", ...context.exportAction("png") }],
      };
    },
    sameText: (text, exported) => text.trim() === exported.trim(),
    exports: {
      png: {
        suggestedName: "board.png",
        mimeType: "image/png",
        failure: "Couldn't export the board as PNG.",
        produce: () => ({ data: new Blob([new Uint8Array([1, 2, 3])]) }),
      },
      "png-transparent": {
        suggestedName: "board.png",
        mimeType: "image/png",
        failure: "Couldn't export the board as PNG.",
        produce: () => {
          throw new Error("no canvas");
        },
      },
    },
    withExampleInserted: (text) => `${text}example\n`,
  };
  return board;
}

function appRoot(): HTMLElement {
  const root = document.createElement("div");
  root.id = "app";
  document.body.append(root);
  setContainerSize(root, 1280, 900);
  return root;
}

beforeEach(() => {
  installFakes();
  const frames = new FrameQueue();
  vi.stubGlobal("requestAnimationFrame", frames.request);
  vi.stubGlobal("cancelAnimationFrame", frames.cancel);
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window as OrcaStubWindow, "orca");
});

describe("mountIdeEditor in VS Code", () => {
  function vsCode() {
    const posted: Array<Record<string, unknown>> = [];
    let state: unknown = { modelerShell: { legendOpen: true } };
    const api: VsCodeEditorApi = {
      postMessage: (message) => void posted.push(message as Record<string, unknown>),
      getState: () => state,
      setState: (next) => void (state = next),
    };
    return { api, posted, state: () => state };
  }

  it("leaves the history to VS Code, imports the init text and posts each canvas edit", async () => {
    const { api, posted } = vsCode();
    const board = definition();
    appRoot();
    const editor = mountIdeEditor(vsCodeEditorHost({}, api), board);
    const [modeler] = board.created as [FakeModeler];
    expect(modeler.options.undoRedoKeys).toBe(false);
    expect(posted).toEqual([{ type: "ready" }]);

    window.postMessage({ type: "init", text: "title A\n" }, "*");
    await editor.ready;
    expect(modeler.text).toBe("title A\n");
    modeler.userEdit("title A\nevent X\n");
    expect(posted.at(-1)).toEqual({ type: "edit", text: "title A\nevent X\n" });
  });

  it("names the export commands after their formats and posts a picture in Base64", async () => {
    const { api, posted } = vsCode();
    appRoot();
    mountIdeEditor(vsCodeEditorHost({}, api), definition());
    window.postMessage({ type: "command", name: "exportPng" }, "*");
    await later();
    await vi.waitFor(() =>
      expect(posted.at(-1)).toEqual({ type: "export", format: "png", data: "AQID" }),
    );
    window.postMessage({ type: "command", name: "exportPngTransparent" }, "*");
    await vi.waitFor(() =>
      expect(posted.at(-1)).toEqual({
        type: "error",
        message: "Couldn't export the board as PNG.",
      }),
    );
  });

  it("runs no export command on a host that cannot save files", async () => {
    const { api, posted } = vsCode();
    appRoot();
    mountIdeEditor({ ...vsCodeEditorHost({}, api), savesFiles: false }, definition());
    window.postMessage({ type: "command", name: "exportPng" }, "*");
    await later();
    await later();
    expect(posted.filter((message) => message.type === "export")).toEqual([]);
  });

  it("locks the canvas at once and shows the invalid file after the delay", async () => {
    const { api } = vsCode();
    const board = definition();
    appRoot();
    const editor = mountIdeEditor(vsCodeEditorHost({}, api), board);
    window.postMessage({ type: "init", text: "broken\n" }, "*");
    await editor.ready;
    expect(board.created[0]?.locks.at(-1)).toEqual([true, 800]);
    expect(editor.shell.isReadOnly()).toBe(true);
  });

  it("asks the extension to insert the example", async () => {
    const { api, posted } = vsCode();
    appRoot();
    const editor = mountIdeEditor(vsCodeEditorHost({}, api), definition());
    window.postMessage({ type: "init", text: "" }, "*");
    await editor.ready;
    (await editor.document).insertExample();
    expect(posted.at(-1)).toEqual({ type: "insertExample" });
  });
});

describe("mountIdeEditor in Orca", () => {
  const merge = (_base: string, external: string, draft: string): string =>
    external === draft ? draft : `${external}${draft}`;

  it("owns the history, syncs through the session and saves exports through Orca's dialog", async () => {
    const orca = installOrcaEditorStub({ text: "title A\n" });
    const board = definition();
    appRoot();
    const editor = mountIdeEditor(orcaEditorHost({ merge, debounceMs: 0 }), board);
    await editor.ready;
    const [modeler] = board.created as [FakeModeler];
    expect(modeler.options.undoRedoKeys).toBe(true);
    expect(modeler.text).toBe("title A\n");

    modeler.userEdit("title A\nevent X\n");
    await orca.save();
    expect(orca.disk).toBe("title A\nevent X\n");

    board.lastContext?.exportAction("png").onSelect();
    await vi.waitFor(() => expect(orca.saved).toHaveLength(1));
    expect(orca.saved[0]).toMatchObject({ suggestedName: "board.png", mimeType: "image/png" });
    expect(orca.saved[0]?.data).toBeInstanceOf(ArrayBuffer);
  });

  it("offers the exports only on a host that saves files, also after an import", async () => {
    installOrcaEditorStub({ text: "title A\n" });
    const exportGroupEntries = async (host: IdeEditorHost): Promise<number[]> => {
      document.body.replaceChildren();
      appRoot();
      const editor = mountIdeEditor(host, definition());
      const count = (): number => {
        editor.shell.menu.open();
        return editor.shell.menu.dropdown.querySelectorAll('[data-menu-group="export"]').length;
      };
      const onMount = count();
      await editor.ready;
      return [onMount, count()];
    };
    const [savingOnMount, savingAfterImport] = await exportGroupEntries(orcaEditorHost({ merge }));
    expect(savingOnMount).toBeGreaterThan(0);
    expect(savingAfterImport).toBeGreaterThan(0);
    expect(await exportGroupEntries({ ...orcaEditorHost({ merge }), savesFiles: false })).toEqual([
      0, 0,
    ]);
  });

  it("locks the canvas of a read-only file", async () => {
    installOrcaEditorStub({ text: "title A\n", readOnly: true });
    const board = definition();
    appRoot();
    const editor = mountIdeEditor(orcaEditorHost({ merge }), board);
    await editor.ready;
    expect(board.created[0]?.locks.at(-1)).toEqual([true, undefined]);
    expect(editor.shell.isReadOnly()).toBe(true);
  });

  it("offers no example on an empty read-only file", async () => {
    installOrcaEditorStub({ text: "", readOnly: true });
    const board = definition();
    const root = appRoot();
    const editor = mountIdeEditor(orcaEditorHost({ merge }), board);
    await editor.ready;
    expect(root.querySelector<HTMLElement>(".cd-shell-hint")?.hidden).toBe(true);
  });

  it("inserts the example itself and writes it", async () => {
    const orca = installOrcaEditorStub({ text: "" });
    const board = definition();
    appRoot();
    const editor = mountIdeEditor(orcaEditorHost({ merge, debounceMs: 0 }), board);
    await editor.ready;
    (await editor.document).insertExample();
    await (await editor.document).imported();
    await orca.save();
    expect(board.created[0]?.text).toBe("example\n");
    expect(orca.disk).toBe("example\n");
  });

  it("follows Orca's mode, resolved against the modeler's themes", async () => {
    const orca = installOrcaEditorStub({ text: "", colorScheme: "dark" });
    appRoot();
    const editor = mountIdeEditor(orcaEditorHost({ merge }), {
      ...definition(),
      themes: ["light", "dark"],
    });
    await editor.ready;
    expect(document.documentElement.getAttribute("data-cd-theme")).toBe("dark");
    orca.setColorScheme("light");
    expect(document.documentElement.getAttribute("data-cd-theme")).toBe("light");
  });
});

describe("mountIdeEditor: presence", () => {
  interface Shape {
    id: string;
  }

  /**
   * A diagram whose elements carry a canvas id and a document id: an element created on the canvas
   * keeps its canvas id until the next import, which registers it under the document's id. The
   * element surface reports no arrow, as in Event Storming, Value Chain and Wardley Maps.
   */
  function presenceDiagram() {
    const registered = new Map<string, Shape>();
    const documentIdOf = new Map<string, string>();
    let selected: Shape[] = [];
    const listeners = new Set<(ids: string[]) => void>();
    const surfaceIds = (): string[] =>
      selected
        .filter(({ id }) => !id.startsWith("arrow"))
        .map(({ id }) => documentIdOf.get(id) ?? id);
    const selection = {
      get: () => [...selected],
      select(shapes: Shape[] | null) {
        selected = shapes ?? [];
        for (const listener of listeners) listener(surfaceIds());
      },
    };
    const elements: IdeElementsSurface = {
      selection: surfaceIds,
      onSelection(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    };
    const register = (canvasId: string, documentId = canvasId): Shape => {
      const shape = { id: canvasId };
      registered.set(canvasId, shape);
      if (documentId !== canvasId) documentIdOf.set(canvasId, documentId);
      return shape;
    };
    const extras: FakeModelerExtras = {
      services: { selection, elementRegistry: { get: (id: string) => registered.get(id) } },
      elements,
      onImport(text) {
        selection.select(null);
        registered.clear();
        documentIdOf.clear();
        for (const id of text.split(/\s+/).filter(Boolean)) register(id);
      },
    };
    return { extras, selection, register, registered };
  }

  function presenceHost() {
    const published: Array<PresenceCanvas | null> = [];
    const presence: PresenceSurface = {
      setLocal: (canvas) => void published.push(canvas),
      onRemote(listener: (peers: PresencePeer[]) => void) {
        listener([]);
        return () => undefined;
      },
    };
    const posted: Array<Record<string, unknown>> = [];
    const api: VsCodeEditorApi = {
      postMessage: (message) => void posted.push(message as Record<string, unknown>),
      getState: () => undefined,
      setState: () => undefined,
    };
    return { host: { ...vsCodeEditorHost({}, api), presence }, published, posted };
  }

  async function mounted(picture?: () => { data: string }) {
    const diagram = presenceDiagram();
    const { host, published, posted } = presenceHost();
    const board = definition(diagram.extras);
    const exports = picture
      ? { ...board.exports, png: { ...board.exports.png!, picture: true, produce: picture } }
      : board.exports;
    appRoot();
    const editor = mountIdeEditor(host, { ...board, exports });
    window.postMessage({ type: "init", text: "a b\n" }, "*");
    await editor.ready;
    const [modeler] = board.created as [FakeModeler];
    return { ...diagram, board, editor, modeler, published, posted };
  }

  it("publishes no empty selection while an import clears and reselects", async () => {
    const { selection, registered, editor, published } = await mounted();
    selection.select([registered.get("a")!]);
    const before = published.length;
    expect(published.at(-1)).toEqual({ selection: ["a"] });

    window.postMessage({ type: "update", text: "a b c\n" }, "*");
    await vi.waitFor(async () => {
      await (await editor.document).imported();
      expect(registered.has("c")).toBe(true);
    });
    expect(selection.get().map(({ id }) => id)).toEqual(["a"]);
    expect(published).toHaveLength(before);
  });

  it("reselects by the document's ids an element that had a canvas id before the import", async () => {
    const { selection, register, registered, editor, published } = await mounted();
    selection.select([register("shape_7", "c")]);
    expect(published.at(-1)).toEqual({ selection: ["c"] });
    const before = published.length;

    window.postMessage({ type: "update", text: "a b c\n" }, "*");
    await vi.waitFor(async () => {
      await (await editor.document).imported();
      expect(registered.has("c")).toBe(true);
    });
    expect(selection.get().map(({ id }) => id)).toEqual(["c"]);
    expect(published).toHaveLength(before);
  });

  it("reselects after an import what the surface does not report, such as an arrow", async () => {
    const { selection, register, registered, editor, published } = await mounted();
    const arrow = register("arrow_1");
    selection.select([registered.get("a")!, arrow]);
    const before = published.length;
    expect(published.at(-1)).toEqual({ selection: ["a"] });

    window.postMessage({ type: "update", text: "a b arrow_1\n" }, "*");
    await vi.waitFor(async () => {
      await (await editor.document).imported();
      expect(registered.get("arrow_1")).not.toBe(arrow);
    });
    expect(selection.get().map(({ id }) => id)).toEqual(["a", "arrow_1"]);
    expect(published).toHaveLength(before);
  });

  it("publishes the selection an import leaves when it differs", async () => {
    const { selection, registered, editor, published } = await mounted();
    selection.select([registered.get("a")!, registered.get("b")!]);
    const before = published.length;

    window.postMessage({ type: "update", text: "b c\n" }, "*");
    await vi.waitFor(async () => {
      await (await editor.document).imported();
      expect(registered.has("c")).toBe(true);
    });
    expect(published.slice(before)).toEqual([{ selection: ["b"] }]);
  });

  it("publishes nothing for a picture export, which hides the selection while it runs", async () => {
    const hidden: string[][] = [];
    const { selection, registered, published, posted } = await mounted(() => {
      hidden.push(selection.get().map(({ id }) => id));
      return { data: "picture" };
    });
    selection.select([registered.get("b")!]);
    const before = published.length;

    window.postMessage({ type: "command", name: "exportPng" }, "*");
    await vi.waitFor(() => expect(posted.at(-1)).toMatchObject({ type: "export" }));
    expect(hidden).toEqual([[]]);
    expect(selection.get().map(({ id }) => id)).toEqual(["b"]);
    expect(published).toHaveLength(before);
  });

  it("reselects a picture export's selection by canvas ids, which a renamed element's document id may name another", async () => {
    const { selection, register, registered, posted } = await mounted(() => ({ data: "picture" }));
    const renamed = register("b_old", "b");
    selection.select([renamed]);

    window.postMessage({ type: "command", name: "exportPng" }, "*");
    await vi.waitFor(() => expect(posted.at(-1)).toMatchObject({ type: "export" }));
    expect(registered.get("b")).toBeDefined();
    expect(selection.get().map(({ id }) => id)).toEqual(["b_old"]);
  });

  it("leaves the room and removes the peers' layer with the diagram", async () => {
    const { modeler, published } = await mounted();
    expect(modeler.diagram.container.querySelector(".cd-shell-presence")).not.toBeNull();
    modeler.bus.fire("diagram.destroy");
    expect(published.at(-1)).toBeNull();
    expect(document.querySelector(".cd-shell-presence")).toBeNull();
  });
});
