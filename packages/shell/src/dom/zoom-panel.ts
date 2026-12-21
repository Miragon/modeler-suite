import {
  ariaKeyShortcuts,
  canZoomIn,
  canZoomOut,
  formatPercent,
  shortcutLabel,
  zoomReadout,
  type ChromeKey,
  type Platform,
  type ShellMessages,
  type ZoomTarget,
} from "../core/index.js";
import { ElementFactory } from "./element.js";
import { Activation } from "./activation.js";
import { iconElement, type ShellIconName } from "./icons.js";
import type { TooltipController } from "./tooltip.js";
import type { FullScreenOptions } from "./types.js";

export interface ZoomPanelContext {
  ownerDocument: Document;
  messages: ShellMessages;
  lang: string;
  platform: Platform;
  tooltip: TooltipController;
  /** After a pointer click on a button: hands the focus to the canvas (guide §5.8). */
  focusCanvas(): void;
  /** The host's full screen, as one more button after Fit; omitted = no button. */
  fullScreen?: FullScreenOptions | undefined;
}

/**
 * The zoom panel of the chrome.
 */
export class ShellZoomPanel {
  readonly element: HTMLElement;
  readonly #elements: ElementFactory;
  readonly #zoomOut: HTMLButtonElement;
  readonly #readout: HTMLButtonElement;
  readonly #zoomIn: HTMLButtonElement;
  readonly #fit: HTMLButtonElement;
  readonly #detachers: (() => void)[] = [];
  #target: ZoomTarget | null = null;
  #unsubscribe: (() => void) | undefined;
  #frame: number | undefined;

  constructor(private readonly context: ZoomPanelContext) {
    const { messages, lang } = context;
    this.#elements = new ElementFactory(context.ownerDocument);
    this.#zoomOut = this.#button("out", "zoomOut", messages.zoomOut, {
      label: messages.zoomOut,
      icon: "minus",
    });
    this.#readout = this.#button(
      "actual",
      "zoomToActual",
      messages.zoomToActual(formatPercent(1, lang)),
      { className: "cd-shell-target cd-shell-zoom-readout" },
    );
    this.#zoomIn = this.#button("in", "zoomIn", messages.zoomIn, {
      label: messages.zoomIn,
      icon: "plus",
    });
    this.#fit = this.#button("fit", "fit", messages.fit, { label: messages.fit, icon: "maximize" });
    const separator = this.#elements.create("span", {
      class: "cd-shell-zoom-separator",
      "aria-hidden": "true",
    });
    this.element = this.#elements.create(
      "div",
      {
        class: "cd-shell-zoom cd-shell-island",
        "data-chrome": "zoom",
        role: "group",
        "aria-label": messages.zoom,
      },
      this.#zoomOut,
      this.#readout,
      this.#zoomIn,
      separator,
      this.#fit,
    );
    if (context.fullScreen) this.element.append(this.#fullScreenButton(context.fullScreen));
    this.#render();
  }

  setTarget(next: ZoomTarget | null): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#cancelFrame();
    this.#target = next;
    if (next) this.#unsubscribe = next.onChange(() => this.#schedule());
    this.#render();
  }

  /** Runs a chrome key on the bound target; zoom out never zooms in (guide §5.8). */
  run(key: ChromeKey): void {
    const target = this.#target;
    if (!target) return;
    const zoom = target.zoom();
    switch (key) {
      case "zoomIn":
        if (canZoomIn(zoom)) target.stepZoom(1);
        break;
      case "zoomOut":
        if (canZoomOut(zoom)) target.stepZoom(-1);
        break;
      case "zoomToActual":
        if (zoom !== 1) target.zoomToActual();
        break;
      case "fit":
        if (target.canFit()) target.fit();
        break;
    }
  }

  destroy(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#cancelFrame();
    this.#target = null;
    for (const detach of this.#detachers) detach();
    this.element.remove();
  }

  #button(
    zoom: "out" | "actual" | "in" | "fit",
    key: ChromeKey,
    tooltipLabel: string,
    options: { label?: string; icon?: ShellIconName; className?: string },
  ): HTMLButtonElement {
    const { platform, tooltip, messages } = this.context;
    const element = this.#elements.create("button", {
      type: "button",
      class: options.className ?? "cd-shell-target",
      "data-zoom": zoom,
      "aria-label": options.label,
      "aria-keyshortcuts": ariaKeyShortcuts(key, platform),
    });
    if (options.icon) element.append(iconElement(options.icon));
    element.addEventListener("click", (event) => {
      this.run(key);
      // Enter and Space leave a keyboard user on the button, so the next press zooms again.
      if (new Activation(event).byPointer()) this.context.focusCanvas();
    });
    this.#detachers.push(
      tooltip.attach(element, {
        label: tooltipLabel,
        shortcut: shortcutLabel(key, platform, messages.keyNames),
      }),
    );
    return element;
  }

  #fullScreenButton(fullScreen: FullScreenOptions): HTMLButtonElement {
    const { messages, tooltip } = this.context;
    const label = fullScreen.active ? messages.exitFullScreen : messages.enterFullScreen;
    const fullScreenElement = this.#elements.create("button", {
      type: "button",
      class: "cd-shell-target",
      "data-full-screen": fullScreen.active ? "exit" : "enter",
      "aria-label": label,
    });
    fullScreenElement.append(iconElement(fullScreen.active ? "shrink" : "expand"));
    fullScreenElement.addEventListener("click", () => fullScreen.toggle());
    this.#detachers.push(tooltip.attach(fullScreenElement, { label }));
    return fullScreenElement;
  }

  #render(): void {
    this.#frame = undefined;
    const target = this.#target;
    const zoom = target?.zoom() ?? 1;
    const state = zoomReadout(zoom, this.context.lang, this.context.messages);
    const readout = this.#readout;
    if (readout.textContent !== state.text) readout.textContent = state.text;
    readout.setAttribute("aria-label", state.ariaLabel);
    // aria-disabled, not disabled: a button pressed up to the limit keeps the focus (guide §5.8).
    ElementFactory.toggleAttribute(
      this.#zoomOut,
      "aria-disabled",
      (!target || !state.canZoomOut) && "true",
    );
    ElementFactory.toggleAttribute(
      this.#zoomIn,
      "aria-disabled",
      (!target || !state.canZoomIn) && "true",
    );
    ElementFactory.toggleAttribute(
      this.#fit,
      "aria-disabled",
      (!target || !target.canFit()) && "true",
    );
    // The readout is never disabled (guide §5.8); without a target its click does nothing.
  }

  #schedule(): void {
    if (this.#frame === undefined) this.#frame = requestAnimationFrame(() => this.#render());
  }

  #cancelFrame(): void {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    this.#frame = undefined;
  }
}
