import { afterEach, beforeEach } from "vitest";
import type { PageLike } from "../../src/testing/page.js";

/**
 * The source Playwright evaluates for a function: a method's shorthand (a probe is a static method)
 * becomes a function expression, as Playwright's `normalizeEvaluationExpression` does it.
 */
function evaluatedSource(pageFunction: (...args: never[]) => unknown): string {
  const source = pageFunction.toString().trim();
  try {
    new Function(`(${source})`);
    return source;
  } catch {
    return source.startsWith("async ")
      ? `async function ${source.slice("async ".length)}`
      : `function ${source}`;
  }
}

export type SerializingPage = PageLike & { evaluated: number };

/**
 * Evaluates like Playwright does: the function is rebuilt from its source text, so a probe that
 * reaches outside its own body fails here as it would in the browser. The arg is cloned.
 */
function serializingPage(): SerializingPage {
  const page = {
    evaluated: 0,
    async evaluate<R, Arg>(pageFunction: (arg: Arg) => R | Promise<R>, arg: Arg): Promise<R> {
      page.evaluated += 1;
      const rebuilt = new Function(`return (${evaluatedSource(pageFunction)});`)() as (
        arg: Arg,
      ) => R | Promise<R>;
      return structuredClone(await rebuilt(structuredClone(arg)));
    },
    async setViewportSize() {},
    keyboard: { async press() {} },
    mouse: {
      async click() {},
      async dblclick() {},
      async move() {},
      async down() {},
      async up() {},
    },
    async waitForTimeout() {},
  };
  return page;
}

export function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    x: left,
    y: top,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

export function place(
  element: Element,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  element.getBoundingClientRect = () => rect(left, top, width, height);
}

/** A shell root at (40, 40) with a 1px border, as the demo's embedded host is. */
export function buildShell(): HTMLElement {
  document.documentElement.lang = "en";
  document.body.innerHTML = `
    <div class="cd-shell" data-palette="second-row" data-legend="open" data-problems="shown" style="border: 1px solid">
      <button data-chrome="menu" aria-label="Menu" aria-haspopup="menu" aria-expanded="false" aria-controls="m1"></button>
      <div class="cd-shell-canvas"><div class="djs-container">
        <div class="djs-palette" data-chrome="palette">
          <div class="djs-palette-entries" role="toolbar" aria-label="Tools">
            <div class="group" data-group="tools">
              <div class="entry" data-action="lasso-tool" role="button" aria-label="Lasso" tabindex="0" aria-pressed="false"></div>
              <div class="entry" data-action="hand-tool" role="button" aria-label="Hand" tabindex="-1" aria-pressed="false"></div>
            </div>
          </div>
        </div>
        <svg tabindex="0"></svg>
      </div></div>
      <div data-chrome="status" role="alert" data-severity="danger" hidden>Invalid</div>
      <button data-chrome="problems" aria-label="2 problems, 1 error">2 problems</button>
      <section data-chrome="legend" aria-labelledby="t1"><h2 id="t1">Legend</h2><button aria-label="Close legend"></button></section>
      <div data-chrome="zoom" role="group" aria-label="Zoom">
        <button data-zoom="out" aria-label="Zoom out"></button>
        <button data-zoom="actual" aria-label="Zoom to 100% (now 86%)">86%</button>
        <button data-zoom="in" aria-label="Zoom in"></button>
        <button data-zoom="fit" aria-label="Fit to view"></button>
      </div>
      <div data-chrome="unknown"></div>
      <div class="cd-shell-layer">
        <div id="m1" role="menu" aria-label="Menu">
          <div role="group" aria-label="Level"><div role="menuitemradio" aria-checked="true">Big picture</div></div>
          <div role="menuitem">Export as PNG</div>
        </div>
      </div>
    </div>`;
  const root = document.querySelector<HTMLElement>(".cd-shell")!;
  place(root, 40, 40, 722, 702);
  const at = (selector: string, left: number, top: number, width: number, height: number) =>
    place(root.querySelector(selector)!, 41 + left, 41 + top, width, height);
  at('[data-chrome="menu"]', 12, 12, 40, 40);
  at('[data-chrome="palette"]', 280, 64, 160, 40);
  at('[data-action="lasso-tool"]', 284, 68, 32, 32);
  at('[data-action="hand-tool"]', 318, 68, 32, 32);
  at('[data-chrome="status"]', 160, 116, 400, 48);
  at('[data-chrome="problems"]', 12, 648, 120, 40);
  at('[data-chrome="legend"]', 12, 500, 200, 140);
  at('[data-chrome="zoom"]', 535, 648, 173, 40);
  at('[data-zoom="in"]', 630, 652, 32, 32);
  at('[data-chrome="unknown"]', 0, 0, 10, 10);
  at('[role="menu"]', 12, 60, 248, 200);
  for (const selector of [
    '[role="menuitemradio"]',
    '[role="menuitem"]',
    '[data-zoom="out"]',
    '[data-zoom="actual"]',
    '[data-zoom="fit"]',
    ".djs-container",
    "svg",
  ]) {
    at(selector, 0, 0, 10, 10);
  }
  return root;
}

/** A web shell at the page's origin: primary action, legal line, pill with its list, card, toasts. */
export function buildWebShell(): HTMLElement {
  document.documentElement.lang = "en";
  document.body.innerHTML = `
    <div class="cd-shell" data-cd-shell-host="web" data-palette="top" data-primary="collapsed" data-zoom-row="raised" data-empty-state="shown" data-problems="shown">
      <button data-chrome="menu" aria-label="Menu" aria-haspopup="menu" aria-expanded="false" aria-controls="m1"></button>
      <button data-chrome="primary" aria-label="Share" type="button"><svg></svg><span class="cd-shell-primary-label" hidden>Share</span></button>
      <div class="cd-shell-canvas" inert><div class="djs-container">
        <div class="djs-palette" data-chrome="palette"><div class="djs-palette-entries" role="toolbar" aria-label="Tools"></div></div>
        <svg tabindex="0"></svg>
      </div></div>
      <div class="cd-shell-hint" style="visibility: hidden"></div>
      <section data-chrome="empty-state" aria-labelledby="es1">
        <img src="komet.svg" alt="" />
        <h1 id="es1">Demo Modeler</h1>
        <p>Start a new diagram.</p>
        <div><button data-variant="primary">New diagram</button><button data-variant="ghost">Show example</button></div>
        <p class="cd-shell-empty-state-hint">Or drop a file here <span aria-hidden="true">·</span> <span><button class="cd-shell-empty-state-open" aria-keyshortcuts="Meta+O" style="text-decoration-line: underline">Open a file…</button> <kbd aria-hidden="true">⌘O</kbd></span></p>
      </section>
      <button data-chrome="problems" aria-label="2 problems, 1 error" aria-haspopup="dialog" aria-expanded="false" aria-controls="p1">2 problems</button>
      <nav data-chrome="legal" aria-label="Legal">
        <a href="https://www.miragon.io/" target="_blank" rel="noopener noreferrer">© 2026 Miragon GmbH</a>
        <span aria-hidden="true">·</span>
        <a href="https://www.miragon.io/impressum/" lang="de" target="_blank" rel="noopener noreferrer">Impressum</a>
      </nav>
      <div data-chrome="zoom" role="group" aria-label="Zoom" style="visibility: hidden"><button data-zoom="actual">100%</button></div>
      <div class="cd-shell-layer">
        <div data-chrome="problems-popover" role="dialog" id="p1" aria-labelledby="pt1">
          <div id="pt1">Problems</div>
          <ul><li><button class="cd-shell-problem"><svg></svg>The box has no name. Box 1</button></li>
          <li class="cd-shell-problem"><svg></svg>Two boxes overlap.</li></ul>
        </div>
        <div data-chrome="drop-zone" aria-hidden="true"><span class="cd-shell-drop-zone-chip">Drop file here</span></div>
      </div>
      <div class="cd-shell-live"><div role="status" aria-live="polite">Link copied</div><div role="alert" aria-live="assertive"></div></div>
      <div data-chrome="toasts" popover="manual">
        <div class="cd-shell-toast" data-status="success"><span class="cd-shell-toast-text">Link copied</span><button>Undo</button><button aria-label="Close"><svg></svg></button></div>
        <div class="cd-shell-toast" role="alert" data-status="danger"><span class="cd-shell-toast-text">Couldn't open it.</span><button aria-label="Close"><svg></svg></button></div>
      </div>
    </div>
    <div class="cd-shell-toast">A stray toast</div>`;
  const root = document.querySelector<HTMLElement>(".cd-shell")!;
  place(root, 0, 0, 1280, 900);
  const at = (selector: string, left: number, top: number, width: number, height: number) =>
    place(root.querySelector(selector)!, left, top, width, height);
  at('[data-chrome="menu"]', 12, 12, 40, 40);
  at('[data-chrome="primary"]', 1228, 12, 40, 40);
  at('[data-chrome="palette"]', 316, 12, 648, 40);
  at('[data-chrome="empty-state"]', 440, 300, 400, 300);
  at('[data-chrome="empty-state"] img', 608, 332, 64, 64);
  at('[data-variant="primary"]', 500, 500, 120, 36);
  at('[data-variant="ghost"]', 628, 500, 120, 36);
  at(".cd-shell-empty-state-open", 600, 560, 80, 20);
  at('[data-chrome="empty-state"] kbd', 684, 560, 24, 20);
  at('[data-chrome="problems"]', 12, 820, 120, 40);
  at('[data-chrome="legal"]', 12, 868, 380, 20);
  at('[data-chrome="zoom"]', 1095, 848, 173, 40);
  at('[data-chrome="problems-popover"]', 12, 692, 320, 120);
  at("button.cd-shell-problem", 13, 700, 318, 56);
  at("li.cd-shell-problem", 13, 760, 318, 36);
  at('[data-chrome="drop-zone"]', 12, 12, 1256, 876);
  at('[data-chrome="toasts"]', 400, 790, 480, 98);
  const toasts = root.querySelectorAll('[data-chrome="toasts"] [data-status]');
  place(toasts[0]!, 400, 790, 480, 42);
  place(toasts[1]!, 400, 840, 480, 42);
  for (const button of root.querySelectorAll('[data-chrome="toasts"] button'))
    place(button, 840, 795, 32, 32);
  place(document.querySelector("body > .cd-shell-toast")!, 0, 0, 100, 20);
  for (const selector of [
    ".djs-container",
    "svg",
    '[data-zoom="actual"]',
    "a",
    ".cd-shell-drop-zone-chip",
  ]) {
    for (const element of root.querySelectorAll(selector)) place(element, 0, 0, 10, 10);
  }
  return root;
}

/** Empties the page that buildShell filled. */
export function clearShellPage(): void {
  document.body.innerHTML = "";
}

/** Empties the page that buildWebShell filled, with its mode, metas and stored choice. */
export function clearWebPage(): void {
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  for (const name of ["data-cd-theme", "data-cd-kontrast", "class"]) {
    document.documentElement.removeAttribute(name);
  }
  localStorage.clear();
}

/**
 * The page the cases of a describe evaluate their probes in: before each case the kit's page state
 * is gone and `checkVisibility` is off (happy-dom has no layout, so its checkVisibility ignores
 * `hidden`; the probes fall back to the DOM walk); after it `cleanUp` runs and `checkVisibility` is back.
 */
export function useSerializingPage(cleanUp: () => void): SerializingPage {
  const page = serializingPage();
  const checkVisibility = Element.prototype.checkVisibility;
  beforeEach(() => {
    delete (window as { __modelerShellConformance?: unknown }).__modelerShellConformance;
    Object.defineProperty(Element.prototype, "checkVisibility", {
      value: undefined,
      configurable: true,
    });
    page.evaluated = 0;
  });
  afterEach(() => {
    cleanUp();
    Object.defineProperty(Element.prototype, "checkVisibility", {
      value: checkVisibility,
      configurable: true,
    });
  });
  return page;
}
