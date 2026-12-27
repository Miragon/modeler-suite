import { TOOLTIP_DELAY_MS, placeTooltip } from "../core/index.js";
import { ElementFactory } from "./element.js";
import { ElementBox } from "./element-box.js";
import type { TooltipContent, TooltipHandle } from "./types.js";

type ContentSource = TooltipContent | (() => TooltipContent | null);

interface Shown {
  control: HTMLElement;
  describedBy: string | null;
}

export interface TooltipController extends TooltipHandle {
  readonly element: HTMLElement;
  /** One tooltip for every `selector` match inside `container` (palette entries are rebuilt often). */
  delegate(
    container: HTMLElement,
    selector: string,
    content: (control: HTMLElement) => TooltipContent | null,
  ): () => void;
  destroy(): void;
}

export interface TooltipContext {
  root: HTMLElement;
  layer: HTMLElement;
  id: string;
}

/**
 * The one tooltip of the chrome.
 */
export class ShellTooltip implements TooltipController {
  readonly element: HTMLElement;
  readonly #root: HTMLElement;
  readonly #id: string;
  readonly #label: HTMLElement;
  readonly #shortcut: HTMLElement;
  readonly #detachers = new Set<() => void>();
  readonly #resizeObserver: ResizeObserver | undefined;
  #shown: Shown | undefined;
  #pending: { control: HTMLElement; timer: ReturnType<typeof setTimeout> } | undefined;
  // After a pointer leaves a control the next one shows at once, so moving along a row of
  // buttons does not wait 300ms for every neighbour (guide §5.6).
  #warmUntil = 0;
  // A clicked control keeps its tooltip hidden until the pointer leaves it.
  #pressed: HTMLElement | undefined;

  constructor({ root, layer, id }: TooltipContext) {
    this.#root = root;
    this.#id = id;
    const elements = new ElementFactory(root.ownerDocument);
    this.#label = elements.create("span", {
      class: "cd-shell-tooltip-label",
    });
    this.#shortcut = elements.create("kbd", { class: "cd-shell-kbd" });
    this.element = elements.create("div", {
      class: "cd-shell-tooltip",
      role: "tooltip",
      id,
    });
    this.element.hidden = true;
    this.element.append(this.#label, this.#shortcut);
    layer.append(this.element);
    // The tooltip grows when a web font arrives after it was placed; place it again so it keeps
    // its edge distance instead of running past the container.
    this.#resizeObserver =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (this.#shown) this.#place(this.#shown.control);
          })
        : undefined;
    this.#resizeObserver?.observe(this.element);
  }

  attach(control: HTMLElement, source: ContentSource): () => void {
    const enter = (event: PointerEvent) => this.#onEnter(control, source, event);
    const leave = () => this.#onLeave(control);
    const focus = () => this.#onFocus(control, source);
    const blur = () => this.#onBlur(control);
    const press = (event: Event) => this.#onPress(control, event);
    control.addEventListener("pointerenter", enter);
    control.addEventListener("pointerleave", leave);
    control.addEventListener("focus", focus);
    control.addEventListener("blur", blur);
    control.addEventListener("pointerdown", press);
    control.addEventListener("click", press);
    const detach = () => {
      if (!this.#detachers.delete(detach)) return;
      control.removeEventListener("pointerenter", enter);
      control.removeEventListener("pointerleave", leave);
      control.removeEventListener("focus", focus);
      control.removeEventListener("blur", blur);
      control.removeEventListener("pointerdown", press);
      control.removeEventListener("click", press);
      if (this.#shown?.control === control || this.#pending?.control === control) this.hide();
      if (this.#pressed === control) this.#pressed = undefined;
    };
    this.#detachers.add(detach);
    return detach;
  }

  delegate(
    container: HTMLElement,
    selector: string,
    content: (control: HTMLElement) => TooltipContent | null,
  ): () => void {
    let hovered: HTMLElement | undefined;
    const controlOf = (target: EventTarget | null): HTMLElement | undefined => {
      if (!target || typeof (target as Element).closest !== "function") return undefined;
      const match = (target as Element).closest<HTMLElement>(selector);
      return match && container.contains(match) ? match : undefined;
    };
    const sourceOf = (control: HTMLElement) => () => content(control);
    const over = (event: PointerEvent) => {
      const control = controlOf(event.target);
      if (control === hovered) return;
      if (hovered) this.#onLeave(hovered);
      hovered = control;
      if (control) this.#onEnter(control, sourceOf(control), event);
    };
    const out = (event: PointerEvent) => {
      if (!hovered) return;
      if (controlOf(event.relatedTarget) === hovered) return;
      this.#onLeave(hovered);
      hovered = undefined;
    };
    const focusIn = (event: FocusEvent) => {
      const control = controlOf(event.target);
      if (control) this.#onFocus(control, sourceOf(control));
    };
    const focusOut = (event: FocusEvent) => {
      const control = controlOf(event.target);
      if (control) this.#onBlur(control);
    };
    const press = (event: Event) => {
      const control = controlOf(event.target);
      if (control) this.#onPress(control, event);
    };
    container.addEventListener("pointerover", over);
    container.addEventListener("pointerout", out);
    container.addEventListener("focusin", focusIn);
    container.addEventListener("focusout", focusOut);
    container.addEventListener("pointerdown", press);
    container.addEventListener("click", press);
    const detach = () => {
      if (!this.#detachers.delete(detach)) return;
      container.removeEventListener("pointerover", over);
      container.removeEventListener("pointerout", out);
      container.removeEventListener("focusin", focusIn);
      container.removeEventListener("focusout", focusOut);
      container.removeEventListener("pointerdown", press);
      container.removeEventListener("click", press);
      if (
        (this.#shown && container.contains(this.#shown.control)) ||
        (this.#pending && container.contains(this.#pending.control))
      ) {
        this.hide();
      }
      hovered = undefined;
    };
    this.#detachers.add(detach);
    return detach;
  }

  hide(): void {
    this.#cancelPending();
    if (!this.#shown) return;
    const { control, describedBy } = this.#shown;
    this.#shown = undefined;
    this.element.hidden = true;
    if (describedBy === null) control.removeAttribute("aria-describedby");
    else control.setAttribute("aria-describedby", describedBy);
  }

  destroy(): void {
    this.hide();
    for (const detach of [...this.#detachers]) detach();
    this.#resizeObserver?.disconnect();
    this.element.remove();
  }

  #cancelPending(): void {
    if (this.#pending) clearTimeout(this.#pending.timer);
    this.#pending = undefined;
  }

  #place(control: HTMLElement): void {
    const root = this.#root;
    const island = control.closest<HTMLElement>("[data-chrome]") ?? control;
    const point = placeTooltip({
      anchor: new ElementBox(control).relativeTo(root),
      island: new ElementBox(island).relativeTo(root),
      tooltip: { width: this.element.offsetWidth, height: this.element.offsetHeight },
      container: { width: root.clientWidth, height: root.clientHeight },
    });
    this.element.style.left = `${point.x}px`;
    this.element.style.top = `${point.y}px`;
  }

  #show(control: HTMLElement, source: ContentSource): void {
    this.#cancelPending();
    const content = ShellTooltip.#resolve(source);
    if (!content || !control.isConnected) {
      if (this.#shown?.control === control) this.hide();
      return;
    }
    if (this.#shown && this.#shown.control !== control) this.hide();
    this.#label.textContent = content.label;
    this.#shortcut.textContent = content.shortcut ?? "";
    this.#shortcut.hidden = !content.shortcut;
    this.element.hidden = false;
    if (!this.#shown) {
      const describedBy = control.getAttribute("aria-describedby");
      this.#shown = { control, describedBy };
      // Only a tooltip that says more than the control's name describes it (guide §5.6); a shortcut
      // chip does, unless the control names its keys in aria-keyshortcuts.
      const saysMore =
        !ShellTooltip.#accessibleName(control).includes(content.label) ||
        (Boolean(content.shortcut) && !control.hasAttribute("aria-keyshortcuts"));
      if (saysMore) {
        control.setAttribute("aria-describedby", [describedBy, this.#id].filter(Boolean).join(" "));
      }
    }
    this.#place(control);
  }

  #onEnter(control: HTMLElement, source: ContentSource, event: PointerEvent): void {
    if (event.pointerType === "touch" || this.#pressed === control) return;
    if (this.#shown || Date.now() < this.#warmUntil) {
      this.#show(control, source);
      return;
    }
    this.#cancelPending();
    this.#pending = {
      control,
      timer: setTimeout(() => this.#show(control, source), TOOLTIP_DELAY_MS),
    };
  }

  #onLeave(control: HTMLElement): void {
    if (this.#pressed === control) this.#pressed = undefined;
    if (this.#pending?.control === control) this.#cancelPending();
    if (this.#shown?.control === control) {
      this.hide();
      this.#warmUntil = Date.now() + TOOLTIP_DELAY_MS;
    }
  }

  #onFocus(control: HTMLElement, source: ContentSource): void {
    if (ShellTooltip.#hasVisibleFocus(control)) this.#show(control, source);
  }

  #onBlur(control: HTMLElement): void {
    if (this.#pending?.control === control) this.#cancelPending();
    if (this.#shown?.control === control) this.hide();
  }

  #onPress(control: HTMLElement, event: Event): void {
    if (event.type === "pointerdown") this.#pressed = control;
    if (this.#pending?.control === control) this.#cancelPending();
    if (this.#shown?.control === control) this.hide();
  }

  /** The accessible name a control shows without its tooltip: `aria-label`, else its text. */
  static #accessibleName(control: Element): string {
    return (control.getAttribute("aria-label") ?? control.textContent ?? "").trim();
  }

  /** True for keyboard focus (`:focus-visible`); engines without the selector count every focus. */
  static #hasVisibleFocus(element: Element): boolean {
    try {
      return element.matches(":focus-visible");
    } catch {
      return true;
    }
  }

  static #resolve(source: ContentSource): TooltipContent | null {
    return typeof source === "function" ? source() : source;
  }
}
