import { startWebModeler, type ShareLinkCodec } from "../../src/web/index.js";
import type { WebCanvas, WebModelerApp, WebModelerOptions } from "../../src/web/index.js";
import { vi } from "vitest";
import { FakeCanvas, FakeEventBus, FrameQueue } from "./diagram-js.js";
import { installFakes, setContainerSize } from "./dom.js";

/*
 * What the web app's tests share: a link codec that keeps the text readable, the toasts by their
 * text, a diagram on the fakes of diagram-js and the apps a test starts, destroyed after it.
 */

/** The DOM fakes of the shell's tests, and animation frames under test control. */
export function installWebAppFakes(): void {
  installFakes();
  const frames = new FrameQueue();
  vi.stubGlobal("requestAnimationFrame", frames.request);
  vi.stubGlobal("cancelAnimationFrame", frames.cancel);
}

/** The text in the hash as it is, at once: the address shows the writes in their order. */
export const PLAIN_LINK_CODEC: Readonly<ShareLinkCodec> = {
  holdsDocument: (hash) => hash.startsWith("#t="),
  read: async (hash) => {
    try {
      return hash.startsWith("#t=") ? decodeURIComponent(hash.slice(3)) : null;
    } catch {
      return null;
    }
  },
  hashOf: async (text) => `#t=${encodeURIComponent(text)}`,
};

/** The text of every toast the shell shows. */
export function toastTexts(): string[] {
  return [...document.querySelectorAll('[data-chrome="toasts"] .cd-shell-toast')].map(
    (toast) => toast.textContent ?? "",
  );
}

/** The services of a diagram as the web app reads them, on the fakes of diagram-js. */
export class FakeDiagram {
  readonly eventBus = new FakeEventBus();
  readonly canvas = new FakeCanvas(this.eventBus);
  readonly #services: Readonly<Record<string, unknown>>;

  constructor(
    elements: () => ReadonlyArray<{ id: string }> = () => [],
    canUndo: () => boolean = () => false,
  ) {
    this.#services = {
      canvas: this.canvas,
      eventBus: this.eventBus,
      modelerShell: { attachShell: () => () => undefined },
      elementRegistry: {
        getAll: elements,
        get: (id: string) => elements().find((element) => element.id === id),
      },
      selection: { get: () => [], select: () => undefined },
      commandStack: { canUndo },
    };
  }

  get<T>(name: string): T {
    return this.#services[name] as T;
  }
}

/** The web apps a test starts, each in a root of the page; `destroyAll` after every test. */
export class StartedWebApps<C extends WebCanvas> {
  readonly #apps: Array<WebModelerApp<C>> = [];

  constructor(private readonly defaults: WebModelerOptions<C>) {}

  /** Starts an app with the defaults and `options` in a root of 1280 × 900 with `rootId`. */
  async start(
    options: Partial<WebModelerOptions<C>> = {},
    rootId?: string,
  ): Promise<WebModelerApp<C>> {
    const root = document.createElement("div");
    if (rootId) root.id = rootId;
    document.body.append(root);
    setContainerSize(root, 1280, 900);
    const app = await startWebModeler(root, { ...this.defaults, ...options });
    this.#apps.push(app);
    return app;
  }

  destroyAll(): void {
    for (const app of this.#apps.splice(0)) app.destroy();
  }
}
