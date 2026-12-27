import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup } from "../../test/support/dom.js";
import {
  FakeDiagram,
  installWebAppFakes,
  PLAIN_LINK_CODEC,
  StartedWebApps,
  toastTexts,
} from "../../test/support/web-app.js";
import type {
  WebCanvas,
  WebDocumentLoad,
  WebFinding,
  WebModelerApp,
  WebModelerOptions,
  WebNotation,
} from "./types.js";
import type { Bounds, ToastRequest } from "../core/index.js";
import {
  CommandModule,
  Diagram,
  type DiagramLike,
  PaletteModule,
} from "../../test/support/diagram-js-modules.js";
import { shellModule } from "../diagram-js/index.js";

/** The fake notation's text: a title and the ids of its elements, with what an import finds. */
interface FakeDocument {
  readonly title: string;
  readonly elements: readonly string[];
  readonly findings?: readonly WebFinding[];
}

function documentText(document: FakeDocument): string {
  return JSON.stringify(document);
}

const NOTATION: WebNotation = {
  id: "fake",
  name: "Fake diagram",
  fileSuffixes: [".fake"],
  themes: ["light"],
  exampleText: documentText({ title: "Example", elements: ["a", "b"] }),
  newModelText: (title) => documentText({ title, elements: [] }),
  findings: () => [],
};

/** A canvas that holds its document as data and draws nothing, on the fakes of diagram-js. */
class FakeTextCanvas implements WebCanvas {
  readonly container = document.createElement("div");
  readonly diagram = new FakeDiagram(
    () => this.#document.elements.map((id) => ({ id })),
    () => this.#undoable > 0,
  );
  #document: FakeDocument = { title: "", elements: [] };
  #undoable = 0;

  contentBounds() {
    return this.#document.elements.length > 0 ? { x: 0, y: 0, width: 100, height: 100 } : undefined;
  }

  isBlank(): boolean {
    return this.#document.elements.length === 0;
  }

  title(): string {
    return this.#document.title;
  }

  async importText(text: string): Promise<readonly WebFinding[]> {
    const document = JSON.parse(text) as FakeDocument;
    this.#document = { title: document.title, elements: document.elements };
    this.#undoable = 0;
    this.diagram.eventBus.fire("import.done");
    return document.findings ?? [];
  }

  exportText(): string {
    return documentText(this.#document);
  }

  async exportSvg(): Promise<string> {
    return "<svg/>";
  }

  /** An edit on the canvas, one undo step. */
  edit(change: Partial<FakeDocument>): void {
    this.#document = { ...this.#document, ...change };
    this.#undoable += 1;
    this.diagram.eventBus.fire("commandStack.changed", { trigger: "execute" });
  }

  destroy(): void {}
}

const apps = new StartedWebApps<FakeTextCanvas>({
  notation: NOTATION,
  canvas: () => new FakeTextCanvas(),
  startScreen: { title: "Fake Modeler", text: "Start.", komet: "komet.svg" },
  documentNoun: "diagram",
  newTitle: "Untitled",
  fileTypes: [".fake"],
  fileBase: "fake-diagram",
  pictureBackground: "#ffffff",
  legal: { links: [] },
});

/** Starts the app with the plain codec beside any other link option. */
function startApp(
  options: Partial<WebModelerOptions<FakeTextCanvas>> = {},
): Promise<WebModelerApp<FakeTextCanvas>> {
  return apps.start({ ...options, link: { codec: PLAIN_LINK_CODEC, ...options.link } });
}

function fakeFile(name: string, document: FakeDocument): File {
  return new File([documentText(document)], name);
}

/** A diagram as the web app drives it: its text is the document, an import fires `import.done`. */
class TextCanvas implements WebCanvas {
  readonly diagram = new FakeDiagram();
  readonly #importFindings: (text: string) => readonly WebFinding[];
  #text = "";

  constructor(importFindings: (text: string) => readonly WebFinding[] = () => []) {
    this.#importFindings = importFindings;
  }

  get container(): HTMLElement {
    return this.diagram.canvas.container;
  }

  contentBounds(): Bounds | undefined {
    return this.isBlank() ? undefined : { x: 0, y: 0, width: 400, height: 300 };
  }

  isBlank(): boolean {
    return !this.#text.includes("box");
  }

  title(): string | undefined {
    return /^title (.*)$/m.exec(this.#text)?.[1];
  }

  async importText(text: string): Promise<readonly WebFinding[]> {
    this.#text = text;
    this.diagram.eventBus.fire("import.done");
    return this.#importFindings(text);
  }

  exportText(): string {
    return this.#text;
  }

  async exportSvg(): Promise<string> {
    return "<svg/>";
  }

  /** A user's edit on the canvas. */
  edit(text: string): void {
    this.#text = text;
    this.diagram.eventBus.fire("commandStack.changed", { trigger: "execute" });
  }

  async readFile(file: File): Promise<WebDocumentLoad> {
    const text = await file.text();
    if (file.name.endsWith(".other")) return () => this.importText(`title ${text}\nbox`);
    return () => this.importText(text);
  }

  destroy(): void {}
}

const OPTIONS_NOTATION: WebNotation = {
  id: "test",
  name: "Test board",
  fileSuffixes: [".test"],
  themes: ["light"],
  exampleText: "title Example\nbox",
  newModelText: (title) => `title ${title}`,
  findings: () => [],
};

const optionsApps = new StartedWebApps<TextCanvas>({
  notation: OPTIONS_NOTATION,
  canvas: () => new TextCanvas(),
  startScreen: { title: "Test Modeler", text: "Start.", komet: "data:," },
  documentNoun: "board",
  newTitle: "New board",
  fileTypes: [".test", "application/json"],
  fileBase: "test-board",
  pictureBackground: "#ffffff",
  legal: {},
});

/** Starts the app on `canvas`, in the root `#app`. */
function started(
  canvas: TextCanvas,
  more: Partial<WebModelerOptions<TextCanvas>> = {},
): Promise<WebModelerApp<TextCanvas>> {
  return optionsApps.start({ canvas: () => canvas, ...more }, "app");
}

function fileInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('body > input[type="file"]');
  if (!input) throw new Error("no file input");
  return input;
}

function fileMenuIds(app: WebModelerApp): string[] {
  app.shell.menu.open();
  const ids = [...app.shell.menu.dropdown.querySelectorAll('[data-menu-group="file"]')].map(
    (entry) => entry.getAttribute("data-menu-id") ?? "",
  );
  app.shell.menu.close();
  return ids;
}

function chooseMenuEntry(app: WebModelerApp, id: string): void {
  app.shell.menu.open();
  app.shell.menu.dropdown.querySelector<HTMLElement>(`[data-menu-id="${id}"]`)?.click();
}

/** A file dropped on the page, as the browser delivers it (the drop zone listens on window). */
function drop(file: File): void {
  const transfer = {
    types: ["Files"],
    items: [{ kind: "file", type: file.type }],
    files: [file],
    dropEffect: "none",
  };
  for (const type of ["dragenter", "dragover", "drop"]) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: transfer });
    window.dispatchEvent(event);
  }
}

interface EventBus {
  fire(type: string, data?: object): unknown;
}

interface CommandStack {
  registerHandler(command: string, handler: new () => object): void;
  execute(command: string, context: object): void;
}

const NOTE_NOTATION: WebNotation = {
  id: "notes",
  name: "Note",
  fileSuffixes: [".note"],
  themes: ["light"],
  exampleText: "title Example\nline one",
  newModelText: (title) => `title ${title}`,
  findings: () => [],
};

/** A note: its text is the document, a line under the title makes it worth keeping. */
class NoteCanvas implements WebCanvas {
  readonly container = document.createElement("div");
  readonly diagram: DiagramLike;
  keepsUndoKeyNow = false;
  readonly #note = { text: "" };

  constructor() {
    this.diagram = new Diagram({
      canvas: { container: this.container },
      modules: [CommandModule, PaletteModule, shellModule],
    });
    // happy-dom has no SVG transform list, which the viewbox getter reads.
    const diagramCanvas = this.diagram.get<{
      viewbox(box?: Bounds): unknown;
      zoom(): number;
      getSize(): { width: number; height: number };
    }>("canvas");
    const box = { x: 0, y: 0, width: 800, height: 600 };
    vi.spyOn(diagramCanvas, "getSize").mockReturnValue({ width: 800, height: 600 });
    vi.spyOn(diagramCanvas, "zoom").mockReturnValue(1);
    vi.spyOn(diagramCanvas, "viewbox").mockReturnValue({
      ...box,
      scale: 1,
      inner: box,
      outer: { width: 800, height: 600 },
    });
    const note = this.#note;
    this.diagram.get<CommandStack>("commandStack").registerHandler(
      "note.write",
      class {
        #previous = "";
        execute(context: { text: string }): void {
          this.#previous = note.text;
          note.text = context.text;
        }
        revert(): void {
          note.text = this.#previous;
        }
      },
    );
  }

  contentBounds(): Bounds | undefined {
    return this.isBlank() ? undefined : { x: 0, y: 0, width: 100, height: 100 };
  }

  isBlank(): boolean {
    return !this.#note.text.includes("\n");
  }

  title(): string | undefined {
    return /^title (.*)$/m.exec(this.#note.text)?.[1];
  }

  async importText(text: string): Promise<readonly WebFinding[]> {
    this.#note.text = text;
    this.diagram.get<EventBus>("eventBus").fire("import.done", {});
    return [];
  }

  exportText(): string {
    return this.#note.text;
  }

  async exportSvg(): Promise<string> {
    return "<svg/>";
  }

  keepsUndoKey(): boolean {
    return this.keepsUndoKeyNow;
  }

  /** An edit on the canvas, through its command stack. */
  write(text: string): void {
    this.diagram.get<CommandStack>("commandStack").execute("note.write", { text });
  }

  destroy(): void {
    this.diagram.destroy();
  }
}

const noteApps = new StartedWebApps<NoteCanvas>({
  notation: NOTE_NOTATION,
  canvas: () => new NoteCanvas(),
  startScreen: { title: "Notes", text: "Write notes.", komet: "/komet.svg" },
  documentNoun: "note",
  newTitle: "New note",
  fileTypes: [".note"],
  fileBase: "note",
  pictureBackground: "#ffffff",
  legal: { links: [] },
});

function startNoteApp(
  options: Partial<WebModelerOptions<NoteCanvas>> = {},
): Promise<WebModelerApp<NoteCanvas>> {
  return noteApps.start(options);
}

/** The toasts the app asked for since the call, by their requests. */
function recordToasts(app: WebModelerApp<NoteCanvas>): ToastRequest[] {
  const requests: ToastRequest[] = [];
  const toast = app.shell.toast.bind(app.shell);
  vi.spyOn(app.shell, "toast").mockImplementation((request) => {
    requests.push(request);
    return toast(request);
  });
  return requests;
}

function pressUndo(): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "z",
    code: "KeyZ",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

function clipboardOf(clipboard: Partial<Clipboard> | undefined): void {
  Object.defineProperty(window.navigator, "clipboard", { value: clipboard, configurable: true });
}

describe("with a fake text canvas", () => {
  beforeEach(() => {
    installWebAppFakes();
    window.location.hash = "";
    document.title = "";
  });

  afterEach(() => {
    apps.destroyAll();
    cleanup();
  });

  describe("startWebModeler: the tab's title", () => {
    it("names the document after the start screen's title, and a placeholder not at all", async () => {
      const app = await startApp();
      expect(document.title).toBe("Fake Modeler");

      await app.showExample();
      expect(document.title).toBe("Example · Fake Modeler");
      app.canvas.edit({ title: "Untitled" });
      expect(document.title).toBe("Fake Modeler");
    });

    it("takes the modeler's own title for the document's title, undefined on the start screen", async () => {
      const tabTitle = vi.fn((title: string | undefined) => `${title ?? "-"} | Own app`);
      const app = await startApp({ tabTitle });
      expect(document.title).toBe("- | Own app");
      expect(tabTitle).toHaveBeenLastCalledWith(undefined);

      await app.newDiagram();
      expect(document.title).toBe("Untitled | Own app");
      app.canvas.edit({ title: "Platform" });
      expect(document.title).toBe("Platform | Own app");
    });
  });

  describe("startWebModeler: the toast after an opened file", () => {
    const opened = (fileName: string) => `Opened “${fileName}”`;

    it("names the file when nothing else told about it", async () => {
      const app = await startApp({ texts: { opened } });
      await app.newDiagram();

      await app.openFile(fakeFile("shop.fake", { title: "Shop", elements: ["a"] }));

      expect(app.canvas.title()).toBe("Shop");
      expect(toastTexts()).toContain("Opened “shop.fake”");
    });

    it("leaves it to the undo offer or the problems toast, and is off by default", async () => {
      const app = await startApp({ texts: { opened } });
      await app.showExample();
      await app.openFile(fakeFile("shop.fake", { title: "Shop", elements: ["a"] }));
      expect(toastTexts().some((text) => text.startsWith("Diagram replaced"))).toBe(true);

      await app.newDiagram();
      app.canvas.edit({ title: "Blank" });
      const findings = [{ message: "Something is off." }];
      await app.openFile(fakeFile("flawed.fake", { title: "Flawed", elements: [], findings }));
      expect(toastTexts().some((text) => text.startsWith("Imported with 1 warning"))).toBe(true);
      expect(toastTexts().filter((text) => text.startsWith("Opened"))).toEqual([]);

      const plain = await startApp();
      await plain.openFile(fakeFile("shop.fake", { title: "Shop", elements: ["a"] }));
      expect(toastTexts().filter((text) => text.startsWith("Opened"))).toEqual([]);
    });
  });

  describe("startWebModeler: Share with a link too long for the address", () => {
    beforeEach(() => {
      const clipboard = {
        write: vi.fn(async () => undefined),
        writeText: vi.fn(async () => undefined),
      };
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
    });

    afterEach(() => {
      Reflect.deleteProperty(navigator, "clipboard");
    });

    const longTitle = "A title that makes the link long ".repeat(20);

    it("copies it, keeps it out of the address and warns", async () => {
      const app = await startApp({
        link: { longestHash: 200 },
        texts: { linkCopiedTooLong: "Link copied. It's very long." },
      });
      await app.showExample();
      app.share();
      await vi.waitFor(() => expect(toastTexts()).toContain("Link copied"));
      expect(window.location.hash.startsWith("#t=")).toBe(true);

      app.canvas.edit({ title: longTitle });
      app.share();
      await vi.waitFor(() => expect(toastTexts()).toContain("Link copied. It's very long."));
      expect(window.location.hash).toBe("");
    });

    it("confirms it as any link without the warning's text", async () => {
      const app = await startApp({ link: { longestHash: 200 } });
      await app.showExample();
      app.canvas.edit({ title: longTitle });

      app.share();

      await vi.waitFor(() => expect(toastTexts()).toContain("Link copied"));
      expect(window.location.hash).toBe("");
    });
  });

  describe("startWebModeler: what the store learns of a change", () => {
    it("marks the changes that opened a link, at the start and pasted into the tab", async () => {
      const shared = documentText({ title: "Shared", elements: ["s"] });
      window.location.hash = await PLAIN_LINK_CODEC.hashOf(shared);
      const writes: Array<[string | undefined, boolean]> = [];
      const store = {
        read: () => undefined,
        write: (text: string | undefined, change: { fromLink: boolean }) => {
          writes.push([
            text === undefined ? text : (JSON.parse(text) as FakeDocument).title,
            change.fromLink,
          ]);
        },
      };

      const app = await startApp({ store });
      expect(writes).toEqual([["Shared", true]]);

      app.canvas.edit({ title: "Edited" });
      expect(writes.at(-1)).toEqual(["Edited", false]);
      // The address follows the edit before the visitor pastes another link.
      await vi.waitFor(async () =>
        expect(await PLAIN_LINK_CODEC.read(window.location.hash)).toContain("Edited"),
      );

      const pasted = documentText({ title: "Pasted", elements: ["p"] });
      window.location.hash = await PLAIN_LINK_CODEC.hashOf(pasted);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      await vi.waitFor(() => expect(app.canvas.title()).toBe("Pasted"));
      expect(writes.at(-1)).toEqual(["Pasted", true]);
    });
  });

  describe("startWebModeler: a text the modeler opens itself", () => {
    it("replaces the document with an undo offer and points at its problems", async () => {
      const app = await startApp({ texts: { opened: (fileName) => `Opened ${fileName}` } });
      await app.showExample();
      const findings = [{ message: "Something is off." }];

      await app.openText(documentText({ title: "Kept", elements: ["k"], findings }));

      expect(app.canvas.title()).toBe("Kept");
      expect(toastTexts().some((text) => text.startsWith("Diagram replaced"))).toBe(true);
      expect(toastTexts().some((text) => text.startsWith("Imported with 1 warning"))).toBe(true);
      expect(toastTexts().filter((text) => text.startsWith("Opened"))).toEqual([]);
    });

    it("rejects a text the canvas refuses and keeps the document", async () => {
      const app = await startApp();
      await app.showExample();

      await expect(app.openText("not a document")).rejects.toThrow();

      expect(app.canvas.title()).toBe("Example");
    });
  });

  describe("startWebModeler: the problems of an import until their element goes", () => {
    const findings = [{ message: "About a.", elementId: "a" }, { message: "About the whole." }];

    function pill(): string | undefined {
      const element = document.querySelector<HTMLElement>('[data-chrome="problems"]');
      return element && !element.hidden ? (element.textContent ?? "") : undefined;
    }

    it("takes a finding away with its element and back with the undo", async () => {
      const app = await startApp({ problems: "import-until-removed" });
      await app.openText(documentText({ title: "Flawed", elements: ["a", "b"], findings }));
      expect(pill()).toBe("2 problems");

      app.canvas.edit({ elements: ["b"] });
      expect(pill()).toBe("1 problem");
      app.canvas.edit({ elements: ["a", "b"] });
      expect(pill()).toBe("2 problems");
    });

    it("keeps every finding of the import by default", async () => {
      const app = await startApp();
      await app.openText(documentText({ title: "Flawed", elements: ["a", "b"], findings }));

      app.canvas.edit({ elements: ["b"] });

      expect(pill()).toBe("2 problems");
    });
  });

  describe("startWebModeler: a link that cannot be read", () => {
    it("stays in the address under the start screen until a document opens", async () => {
      window.location.hash = "#t=%E0%A4%A";
      const app = await startApp({ link: { keepsBrokenLink: true } });
      expect(app.shell.isEmptyStateShown()).toBe(true);
      expect(toastTexts().some((text) => text.startsWith("Couldn't read the diagram"))).toBe(true);
      await vi.waitFor(() => expect(window.location.hash).toBe("#t=%E0%A4%A"));

      await app.showExample();
      await vi.waitFor(() => expect(window.location.hash.startsWith("#t=%7B")).toBe(true));
    });

    it("is reported when the kept document opens in its place", async () => {
      window.location.hash = "#t=%E0%A4%A";
      const kept = documentText({ title: "Kept", elements: ["k"] });

      const app = await startApp({ store: { read: () => kept, write: () => undefined } });

      expect(app.canvas.title()).toBe("Kept");
      expect(toastTexts().some((text) => text.startsWith("Couldn't read the diagram"))).toBe(true);
    });

    it("leaves the address by default", async () => {
      window.location.hash = "#t=%E0%A4%A";
      await startApp();

      await vi.waitFor(() => expect(window.location.hash).toBe(""));
    });
  });
});

describe("with a text canvas and its import", () => {
  beforeEach(() => {
    installWebAppFakes();
    history.replaceState(null, "", "/");
  });

  afterEach(() => {
    optionsApps.destroyAll();
    cleanup();
  });

  describe("startWebModeler: importFileTypes", () => {
    it("adds no Import… without them", async () => {
      const app = await started(new TextCanvas());

      expect(fileMenuIds(app)).toEqual(["new-diagram", "open", "show-example"]);
    });

    it("puts Import… last in the File group, a picker for those types on the one file input", async () => {
      const app = await started(new TextCanvas(), { importFileTypes: [".other"] });
      const accepted: string[] = [];
      vi.spyOn(fileInput(), "click").mockImplementation(
        () => void accepted.push(fileInput().accept),
      );

      expect(fileMenuIds(app)).toEqual(["new-diagram", "open", "show-example", "import"]);
      chooseMenuEntry(app, "import");
      app.pickFile();

      expect(accepted).toEqual([".other", ".test,application/json"]);
      expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
    });

    it("opens a file of either kind dropped on the page", async () => {
      const canvas = new TextCanvas();
      await started(canvas, { importFileTypes: [".other"] });

      drop(new File(["Imported"], "board.other", { type: "" }));

      await vi.waitFor(() => expect(canvas.title()).toBe("Imported"));
    });
  });

  describe('startWebModeler: problems "import-and-live"', () => {
    /** The import skips every line that says "skip"; the notation finds every "bad" line. */
    const skippedLines = (text: string): WebFinding[] =>
      text
        .split("\n")
        .filter((line) => line.startsWith("skip"))
        .map((line) => ({ message: `Skipped “${line}”.`, location: "shop.other" }));
    const notation: WebNotation = {
      ...OPTIONS_NOTATION,
      findings: (text) =>
        text
          .split("\n")
          .filter((line) => line.startsWith("bad"))
          .map((line) => ({
            severity: "error",
            message: `${line} is bad.`,
            location: "“A” → “B”",
          })),
    };

    /** The pill's text, empty while it is hidden. */
    function pill(app: WebModelerApp): string {
      const element = app.shell.root.querySelector<HTMLElement>('[data-chrome="problems"]');
      return !element || element.hidden ? "" : (element.textContent ?? "");
    }

    function toasts(): string[] {
      return [...document.querySelectorAll(".cd-shell-toast")].map(
        (toast) => toast.querySelector(".cd-shell-toast-text")?.textContent ?? toast.textContent,
      );
    }

    async function openFile(app: WebModelerApp, text: string): Promise<void> {
      await app.openFile(new File([text], "shop.test", { type: "" }));
    }

    it("lists what the import found before the notation's findings; the toast counts the import's", async () => {
      const canvas = new TextCanvas(skippedLines);
      const app = await started(canvas, { notation, problems: "import-and-live" });

      await openFile(app, "title Shop\nbox\nskip aggregate\nbad box\nbad line");

      expect(pill(app)).toBe("3 problems");
      expect(toasts()).toContainEqual(
        expect.stringContaining("Imported with 1 warning. Details under “3 problems” bottom left."),
      );
    });

    it("keeps what the import found through an edit, and follows the notation's findings", async () => {
      const canvas = new TextCanvas(skippedLines);
      const app = await started(canvas, { notation, problems: "import-and-live" });
      await openFile(app, "title Shop\nbox\nskip aggregate\nbad box");

      canvas.edit("title Shop\nbox\nskip aggregate");

      expect(pill(app)).toBe("1 problem");
      canvas.edit("title Shop\nbox\nbad one\nbad two");
      expect(pill(app)).toBe("3 problems");
    });

    it("drops what the last import found with the next import, and brings it back with Undo", async () => {
      const canvas = new TextCanvas(skippedLines);
      const app = await started(canvas, { notation, problems: "import-and-live" });
      await openFile(app, "title Shop\nbox\nskip aggregate\nskip entity");
      expect(pill(app)).toBe("2 problems");

      await app.showExample();
      expect(pill(app)).toBe("");
      document
        .querySelectorAll<HTMLButtonElement>(".cd-shell-toast button")
        .forEach((button) => button.textContent === "Undo" && button.click());

      await vi.waitFor(() => expect(pill(app)).toBe("2 problems"));
      expect(canvas.title()).toBe("Shop");
    });
  });
});

describe("with a note canvas", () => {
  afterEach(() => {
    noteApps.destroyAll();
    document.body.replaceChildren();
    history.replaceState(null, "", "/");
  });

  describe("startWebModeler: openText", () => {
    it("replaces the document with the text and offers the previous one back", async () => {
      const app = await startNoteApp();
      await app.openText("title Kept\nline");
      const toasts = recordToasts(app);

      await app.openText("title Other\nline");

      expect(app.canvas.exportText()).toBe("title Other\nline");
      expect(toasts).toContainEqual(expect.objectContaining({ text: "Note replaced" }));
      pressUndo();
      expect(app.canvas.exportText()).toBe("title Kept\nline");
    });

    it("rejects when the text can't be opened and keeps the document", async () => {
      const app = await startNoteApp();
      await app.openText("title Kept\nline");
      app.canvas.importText = () => Promise.reject(new Error("unreadable"));

      await expect(app.openText("broken")).rejects.toThrow("unreadable");
      expect(app.canvas.exportText()).toBe("title Kept\nline");
    });
  });

  describe("startWebModeler: the canvas keeps the undo key", () => {
    it("takes no replaced document back while the canvas keeps Cmd/Ctrl+Z", async () => {
      const app = await startNoteApp();
      await app.openText("title Kept\nline");
      await app.openText("title Other\nline");

      app.canvas.keepsUndoKeyNow = true;
      expect(pressUndo().defaultPrevented).toBe(false);
      expect(app.canvas.exportText()).toBe("title Other\nline");

      app.canvas.keepsUndoKeyNow = false;
      expect(pressUndo().defaultPrevented).toBe(true);
      expect(app.canvas.exportText()).toBe("title Kept\nline");
    });
  });

  describe("startWebModeler: share", () => {
    afterEach(() => {
      Reflect.deleteProperty(window.navigator, "clipboard");
    });

    it("confirms a copied link", async () => {
      const written: string[] = [];
      clipboardOf({ writeText: async (text: string) => void written.push(text) });
      const app = await startNoteApp({ link: { codec: PLAIN_LINK_CODEC } });
      await app.openText("title Shared\nline");
      const toasts = recordToasts(app);

      app.share();

      await vi.waitFor(() => expect(toasts).toHaveLength(1));
      expect(toasts[0]).toEqual({ status: "success", text: "Link copied" });
      expect(written).toEqual([
        `${location.origin}/#t=${encodeURIComponent("title Shared\nline")}`,
      ]);
    });

    it("offers the link with copyRefusedAction when the clipboard refuses it", async () => {
      clipboardOf(undefined);
      const shown: string[] = [];
      const app = await startNoteApp({
        link: {
          codec: PLAIN_LINK_CODEC,
          copyRefusedAction: { label: "Show link", onSelect: (link) => shown.push(link) },
        },
        texts: { linkNotCopied: "Couldn't copy the link." },
      });
      await app.openText("title Shared\nline");
      const toasts = recordToasts(app);

      app.share();

      await vi.waitFor(() => expect(toasts).toHaveLength(1));
      expect(toasts[0]).toMatchObject({
        status: "danger",
        text: "Couldn't copy the link.",
        action: { label: "Show link" },
      });
      toasts[0]?.action?.onSelect();
      expect(shown).toEqual([`${location.origin}/#t=${encodeURIComponent("title Shared\nline")}`]);
    });

    it("points at the address bar without an action by default", async () => {
      clipboardOf(undefined);
      const app = await startNoteApp({ link: { codec: PLAIN_LINK_CODEC } });
      const toasts = recordToasts(app);

      app.share();

      await vi.waitFor(() => expect(toasts).toHaveLength(1));
      expect(toasts[0]).toEqual({
        status: "danger",
        text: "Couldn't copy the link. Copy it from the address bar instead.",
      });
    });

    it("says so in linkNotCreated when the link can't be made", async () => {
      clipboardOf({ writeText: async () => undefined });
      const app = await startNoteApp({
        link: {
          codec: { ...PLAIN_LINK_CODEC, hashOf: () => Promise.reject(new Error("no deflate")) },
        },
        texts: { linkNotCreated: "Couldn't create the share link. Try again." },
      });
      const toasts = recordToasts(app);

      app.share();

      await vi.waitFor(() => expect(toasts).toHaveLength(1));
      expect(toasts[0]).toEqual({
        status: "danger",
        text: "Couldn't create the share link. Try again.",
      });
    });
  });

  describe("startWebModeler: an unreadable link", () => {
    /** Cut off in the middle of an escape: it can't be read. */
    const CUT_OFF = "#t=title%20Cut%2";

    it("is dropped from the address with the blank document by default", async () => {
      history.replaceState(null, "", `/${CUT_OFF}`);

      await startNoteApp({ link: { codec: PLAIN_LINK_CODEC } });

      expect(location.hash).toBe("");
    });

    it("stays in the address with keepsBrokenLink until the first edit", async () => {
      history.replaceState(null, "", `/${CUT_OFF}`);

      const app = await startNoteApp({
        link: { codec: PLAIN_LINK_CODEC, keepsBrokenLink: true },
        texts: { brokenLink: "This link is damaged." },
      });

      expect(location.hash).toBe(CUT_OFF);
      expect(app.shell.isEmptyStateShown()).toBe(true);
      app.canvas.write("title Edited");
      expect(location.hash).not.toBe(CUT_OFF);
    });

    it("gives way with keepsBrokenLink to a document worth a link", async () => {
      history.replaceState(null, "", `/${CUT_OFF}`);
      const app = await startNoteApp({ link: { codec: PLAIN_LINK_CODEC, keepsBrokenLink: true } });

      await app.openText("title Opened\nline");

      expect(location.hash).toBe(await PLAIN_LINK_CODEC.hashOf("title Opened\nline"));
    });
  });
});
