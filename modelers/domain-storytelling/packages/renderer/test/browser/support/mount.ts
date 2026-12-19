import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeDomainStoryModeler,
  type DomainStoryModelerOptions,
} from "../../../src/index.js";

/**
 * What egon-core reports through the page's `reportError` while it watches: a listener that threw
 * after a commit, or an extension module that stopped an event the core relies on (egon-core 0.6,
 * ADR ARC-10), which the core ignores and reports instead. Each report still reaches the page's
 * own `reportError`, so Vitest sees it as before.
 */
class ReportedErrors {
  readonly #errors: unknown[] = [];
  #stopWatching: (() => void) | undefined;

  watch(): void {
    if (this.#stopWatching) return;
    const pageReportError = globalThis.reportError;
    globalThis.reportError = (error: unknown) => {
      this.#errors.push(error);
      pageReportError.call(globalThis, error);
    };
    this.#stopWatching = () => {
      globalThis.reportError = pageReportError;
    };
  }

  /** What was reported since `watch`, which ends. */
  take(): string[] {
    this.#stopWatching?.();
    this.#stopWatching = undefined;
    return this.#errors.splice(0).map(String);
  }
}

/** The modelers a test mounted in hosts of its own, until `afterEach` takes them down. */
class StoryMounts {
  readonly #mounted: CollaborativeDomainStoryModeler[] = [];
  readonly #hosts: HTMLElement[] = [];
  readonly #reported = new ReportedErrors();
  #reportedUntilUnmount: string[] = [];

  /** A modeler in a host of 1024×768 px in the page, as a host would place it. */
  modeler(
    options: DomainStoryModelerOptions = {},
    factory = createCollaborativeModeler,
  ): CollaborativeDomainStoryModeler {
    this.#reported.watch();
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; left: 0; top: 0; width: 1024px; height: 768px;";
    document.body.append(host);
    this.#hosts.push(host);
    const modeler = factory(options);
    this.#mounted.push(modeler);
    modeler.attachTo(host);
    return modeler;
  }

  viewer(options: DomainStoryModelerOptions = {}): CollaborativeDomainStoryModeler {
    return this.modeler(options, createCollaborativeViewer);
  }

  /** For `afterEach`: destroys every modeler and removes every host. */
  unmountAll(): void {
    for (const modeler of this.#mounted.splice(0)) modeler.destroy();
    for (const host of this.#hosts.splice(0)) host.remove();
    this.#reportedUntilUnmount = this.#reported.take();
  }

  /**
   * What egon-core reported through `reportError` from the test's first mount to `unmountAll`,
   * the destruction of its modelers included.
   */
  reportedErrors(): readonly string[] {
    return this.#reportedUntilUnmount;
  }
}

/** The mounts of the running test file. */
export const mounts = new StoryMounts();

/** The canvas `<svg>` that takes the keys. */
export function canvasSvg(modeler: CollaborativeDomainStoryModeler): SVGSVGElement {
  const svg = modeler.diagram.container.querySelector<SVGSVGElement>(".djs-container > svg");
  if (!svg) throw new Error("the modeler draws no canvas");
  return svg;
}

/** The drawn element of `id`, its hit area. */
export function hitOf(modeler: CollaborativeDomainStoryModeler, id: string): Element {
  const hit = modeler.diagram.container.querySelector(`[data-element-id="${id}"] .djs-hit`);
  if (!hit) throw new Error(`${id} is not drawn`);
  return hit;
}
