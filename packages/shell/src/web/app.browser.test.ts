import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CommandModule, Diagram, type DiagramLike } from "../../test/support/diagram-js-modules.js";
import { cleanup, installFakes } from "../../test/support/dom.js";
import { StartedWebApps, toastTexts } from "../../test/support/web-app.js";
import type { Bounds, Insets } from "../core/index.js";
import { shellModule } from "../diagram-js/index.js";
import { DeflateLinkCodec } from "./share-link.js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentChange,
  WebDocumentStore,
  WebFinding,
  WebModelerApp,
  WebModelerOptions,
} from "./types.js";

const DEFAULT_VIEW = "landscape";
/** A text the canvas refuses before it touches anything, as C4's does for one that is no workspace. */
const REFUSED = "refused";
/** A text the canvas opens with one finding. */
const WITH_PROBLEM = "a workspace with a problem";

/** A canvas of plain text documents with views: what the app hands it, and what it shows. */
class TextCanvas implements WebCanvas {
  readonly container = document.createElement("div");
  readonly diagram: DiagramLike;
  readonly #chrome: WebCanvasChrome;
  #text = "";
  #view = DEFAULT_VIEW;

  constructor(chrome: WebCanvasChrome) {
    this.#chrome = chrome;
    this.diagram = new Diagram({
      canvas: { container: this.container },
      modules: [shellModule, CommandModule],
    });
  }

  contentBounds(): Bounds | undefined {
    return this.#text === "" ? undefined : { x: 0, y: 0, width: 100, height: 100 };
  }

  isBlank(): boolean {
    return this.#text === "";
  }

  title(): string | undefined {
    return undefined;
  }

  async importText(text: string, view?: string): Promise<readonly WebFinding[]> {
    if (text === REFUSED) throw new Error("This is no document.");
    this.#text = text;
    this.#view = view ?? DEFAULT_VIEW;
    this.diagram
      .get<{ fire(name: string, event: object): void }>("eventBus")
      .fire("import.done", {});
    return text === WITH_PROBLEM
      ? [
          { message: "Something is off.", severity: "error", elementId: "elsewhere" },
          { message: "Something else is off." },
        ]
      : [];
  }

  exportText(): string {
    return this.#text;
  }

  exportSvg(): Promise<string> {
    return Promise.resolve("<svg/>");
  }

  shownView(): string {
    return this.#view;
  }

  readonly revealed: string[] = [];

  revealElement(elementId: string): void {
    this.revealed.push(elementId);
  }

  /** An element of another view, which `revealElement` would show there. */
  canRevealElement(elementId: string): boolean {
    return elementId === "elsewhere";
  }

  showView(view: string): boolean {
    if (view === this.#view) return true;
    this.#view = view;
    this.#chrome.viewShown();
    return true;
  }

  /** Changes the document past the command stack, as an icon set does. */
  changeWithoutCommand(text: string): void {
    this.#text = text;
    this.#chrome.contentChanged();
  }

  destroy(): void {
    this.diagram.destroy();
  }
}

/** A store in memory, with the view kept beside the text. */
class MemoryStore implements WebDocumentStore {
  text: string | undefined;
  view: string | undefined;

  read(): string | undefined {
    return this.text;
  }

  readView(): string | undefined {
    return this.view;
  }

  write(text: string | undefined, change: WebDocumentChange): void {
    this.text = text;
    this.view = text === undefined ? undefined : change.view;
  }
}

const codec = new DeflateLinkCodec();
const apps = new StartedWebApps<TextCanvas>({
  notation: {
    id: "text",
    name: "text document",
    fileSuffixes: [".txt"],
    themes: ["light"],
    exampleText: "the example",
    newModelText: () => "",
    findings: () => [],
  },
  canvas: (chrome) => new TextCanvas(chrome),
  startScreen: { title: "Text Modeler", text: "Write text.", komet: "/komet.svg" },
  documentNoun: "document",
  newTitle: "New document",
  fileTypes: [".txt"],
  fileBase: "document",
  pictureBackground: "#ffffff",
  legal: { links: [] },
});

function start(
  options: Partial<WebModelerOptions<TextCanvas>> = {},
): Promise<WebModelerApp<TextCanvas>> {
  return apps.start(options);
}

async function linkTo(text: string, view?: string): Promise<string> {
  const hash = await codec.hashOf(text);
  return view === undefined ? hash : `${hash}&v=${encodeURIComponent(view)}`;
}

function undoButton(): HTMLButtonElement {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".cd-shell-toast button")].find(
    (candidate) => candidate.textContent === "Undo",
  );
  if (!button) throw new Error("no toast offers Undo");
  return button;
}

beforeEach(() => {
  installFakes();
  history.replaceState(null, "", "/");
});

afterEach(() => {
  apps.destroyAll();
  cleanup();
});

describe("startWebModeler with a canvas of several views", () => {
  it("opens a link on the view it names, and the address follows the view shown", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace", "containers")}`);

    const app = await start();

    expect(app.canvas.exportText()).toBe("a workspace");
    expect(app.canvas.shownView()).toBe("containers");
    app.canvas.showView("components");
    await expect.poll(() => location.hash).toBe(await linkTo("a workspace", "components"));
  });

  it("keeps the view with the document in the store, and opens a kept document on it", async () => {
    const store = new MemoryStore();
    store.text = "a workspace";
    store.view = "containers";

    const app = await start({ store });

    expect(app.canvas.shownView()).toBe("containers");
    app.canvas.showView("components");
    expect(store).toMatchObject({ text: "a workspace", view: "components" });
  });

  it("brings a replaced document back on the view it showed", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace", "containers")}`);
    const app = await start();

    await app.showExample();
    expect(app.canvas.shownView()).toBe(DEFAULT_VIEW);
    undoButton().click();

    await expect.poll(() => app.canvas.exportText()).toBe("a workspace");
    expect(app.canvas.shownView()).toBe("containers");
  });

  it("shows the view a pasted link to the same document names, without replacing it", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace")}`);
    const app = await start();

    history.replaceState(null, "", `/${await linkTo("a workspace", "containers")}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));

    await expect.poll(() => app.canvas.shownView()).toBe("containers");
    expect(toastTexts()).toEqual([]);
  });

  it("shares the address of the view shown", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace", "containers")}`);
    const app = await start();
    let copied: Promise<string> | undefined;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          copied = Promise.resolve(text);
          return copied;
        },
      },
    });

    app.share();

    await expect.poll(() => copied).toBeDefined();
    expect(await copied).toBe(`${location.origin}/${await linkTo("a workspace", "containers")}`);
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("names no view in the link of a canvas without views", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace", "containers")}`);
    const app = await start();
    Object.defineProperty(app.canvas, "shownView", { value: undefined });

    await app.showExample();

    await expect.poll(() => location.hash).toBe(await linkTo("the example"));
  });
});

describe("startWebModeler with a canvas that changes its document without a command", () => {
  it("keeps the change and withdraws the offer to bring the replaced document back", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace")}`);
    const store = new MemoryStore();
    const app = await start({ store });
    await app.showExample();
    expect(toastTexts()).toHaveLength(1);

    app.canvas.changeWithoutCommand("the example with other icons");

    expect(document.querySelector(".cd-shell-toast:not([data-leaving])")).toBeNull();
    app.shell.root.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", code: "KeyZ", ctrlKey: true, bubbles: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(app.canvas.exportText()).toBe("the example with other icons");
    expect(store.text).toBe("the example with other icons");
    await expect
      .poll(() => location.hash)
      .toBe(await linkTo("the example with other icons", "landscape"));
  });

  it("lets a refused kept document go, as an edit does", async () => {
    const store = new MemoryStore();
    store.text = REFUSED;
    const app = await start({ store });

    app.canvas.changeWithoutCommand("a first change");

    expect(app.shell.isEmptyStateShown()).toBe(false);
    expect(store.text).toBe("a first change");
  });
});

describe("startWebModeler with a canvas that refuses a text", () => {
  it("toasts a refused link and keeps the document this browser kept", async () => {
    const store = new MemoryStore();
    store.text = "a workspace";
    history.replaceState(null, "", `/${await linkTo(REFUSED)}`);

    const app = await start({ store, texts: { linkNotOpened: () => "No document in this link." } });

    expect(app.canvas.exportText()).toBe("a workspace");
    expect(app.shell.isEmptyStateShown()).toBe(false);
    expect(toastTexts()).toEqual(["No document in this link."]);
  });

  it("shows the start screen for a refused kept document, which the store keeps until an edit", async () => {
    const store = new MemoryStore();
    store.text = REFUSED;

    const app = await start({ store, texts: { storedUnreadable: "Couldn't restore it." } });

    expect(app.shell.isEmptyStateShown()).toBe(true);
    expect(toastTexts()).toEqual(["Couldn't restore it."]);
    expect(store.text).toBe(REFUSED);
    await app.showExample();
    expect(store.text).toBe("the example");
  });

  it("restores the kept document of a reload without the problems toast", async () => {
    const store = new MemoryStore();
    store.text = WITH_PROBLEM;
    history.replaceState(null, "", `/${await linkTo(WITH_PROBLEM)}`);

    await start({ store });

    expect(document.querySelector('[data-chrome="problems"]')).not.toBeNull();
    expect(toastTexts()).toEqual([]);
  });

  it("toasts a refused pasted link and leaves the document as it was", async () => {
    history.replaceState(null, "", `/${await linkTo("a workspace")}`);
    const app = await start({ texts: { linkNotOpened: () => "No document in this link." } });

    history.replaceState(null, "", `/${await linkTo(REFUSED)}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));

    await expect.poll(() => toastTexts()).toEqual(["No document in this link."]);
    expect(app.canvas.exportText()).toBe("a workspace");
  });

  it("toasts a broken link also when it opens the kept document", async () => {
    const store = new MemoryStore();
    store.text = "a workspace";
    history.replaceState(null, "", "/#mz=cut-off");

    const app = await start({ store, texts: { brokenLink: "A broken link." } });

    expect(app.canvas.exportText()).toBe("a workspace");
    expect(toastTexts()).toEqual(["A broken link."]);
  });
});

describe("startWebModeler's problems", () => {
  it("tells the import toast how many problems are errors and how many warnings", async () => {
    history.replaceState(null, "", `/${await linkTo(WITH_PROBLEM)}`);

    await start({
      texts: {
        importedWithProblems: (count, pill, severities) =>
          `${count}: ${severities?.errors} error, ${severities?.warnings} warning (${pill})`,
      },
    });

    expect(toastTexts()).toEqual(["2: 1 error, 1 warning (2 problems)"]);
  });

  it("lets a row reveal an element the canvas can reveal, though it does not show it", async () => {
    history.replaceState(null, "", `/${await linkTo(WITH_PROBLEM)}`);
    const app = await start();
    const rowButton = () =>
      document.querySelector<HTMLButtonElement>(".cd-shell-problems-list button");

    document.querySelector<HTMLElement>('[data-chrome="problems"]')?.click();
    await expect.poll(rowButton).not.toBeNull();
    rowButton()?.click();

    expect(app.canvas.revealed).toEqual(["elsewhere"]);
  });
});

describe("startWebModeler's fit", () => {
  it("fits within the insets the canvas widens from the chrome's", async () => {
    const asked: Insets[] = [];
    history.replaceState(null, "", `/${await linkTo("a workspace")}`);
    const app = await start({
      canvas: (chrome) =>
        Object.assign(new TextCanvas(chrome), {
          fitInsets: (insets: Insets): Insets => {
            asked.push(insets);
            return { ...insets, top: insets.top + 200 };
          },
        }),
    });
    asked.length = 0;

    app.connection.viewport.fit({ animate: false });

    expect(asked.length).toBeGreaterThan(0);
    expect(asked[0]).toEqual(app.shell.fitInsets());
  });
});
