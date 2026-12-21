import type { RelativeBox, ToolWindow } from "./page-tools.js";

/*
 * In-page probes of the web app's toast stack (guide §8). Like facts.ts, every probe runs in the
 * page and stays self-contained; the judgements are in toast-checks.ts.
 */

type Point = { x: number; y: number };

/**
 * What the web app's cases read in its toast stack; each probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class ToastProbes {
  static toastsProbe({ root }: { root: string }): ToastsFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const stack = rootElement.querySelector<HTMLElement>('[data-chrome="toasts"]');
    const open = (element: HTMLElement): boolean => {
      try {
        return element.matches(":popover-open");
      } catch {
        return false;
      }
    };
    const toasts = stack
      ? [...stack.querySelectorAll<HTMLElement>(":scope > [data-status]")].filter((toast) =>
          tools.visible(toast),
        )
      : [];
    const name = (element: Element) =>
      (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
    const centre = (element: Element): Point => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };
    // Measured and restored in one task, so no frame ever paints the probe's width.
    const contentWidth = (card: HTMLElement): number => {
      const saved = ["width", "min-width", "max-width"].map(
        (property) =>
          [
            property,
            card.style.getPropertyValue(property),
            card.style.getPropertyPriority(property),
          ] as const,
      );
      card.style.setProperty("width", "max-content", "important");
      card.style.setProperty("min-width", "0", "important");
      card.style.setProperty("max-width", "none", "important");
      const width = card.getBoundingClientRect().width;
      for (const [property, value, priority] of saved) {
        if (value) card.style.setProperty(property, value, priority);
        else card.style.removeProperty(property);
      }
      return width;
    };
    return {
      stack: stack
        ? {
            visible: tools.visible(stack),
            box: tools.box(stack, rootElement),
            popover: stack.getAttribute("popover"),
            popoverOpen: open(stack),
          }
        : null,
      toasts: toasts.map((toast) => {
        const point = centre(toast);
        const hit = document.elementFromPoint(point.x, point.y);
        return {
          text: (toast.textContent ?? "").replace(/\s+/g, " ").trim(),
          role: toast.getAttribute("role"),
          status: toast.getAttribute("data-status"),
          box: tools.box(toast, rootElement),
          client: point,
          buttons: [...toast.querySelectorAll("button")]
            .filter((button) => tools.visible(button))
            .map((button) => ({
              name: name(button),
              text: (button.textContent ?? "").replace(/\s+/g, " ").trim(),
              client: centre(button),
            })),
          topmost: hit !== null && toast.contains(hit),
          focused: toast.contains(document.activeElement),
          contentWidth: contentWidth(toast),
        };
      }),
      strays: [...document.querySelectorAll(".cd-shell-toast")]
        .filter((element) => !stack?.contains(element) && tools.visible(element))
        .map((element) => tools.describe(element)),
      live: [
        ...rootElement.querySelectorAll(".cd-shell-live [role], .cd-shell-live [aria-live]"),
      ].map((region) => ({
        role: region.getAttribute("role"),
        live: region.getAttribute("aria-live"),
        text: (region.textContent ?? "").replace(/\s+/g, " ").trim(),
      })),
    };
  }

  /** Focuses the button named `name` in the toast whose text contains `text`. */
  static focusToastButtonProbe({
    root,
    text,
    name,
  }: {
    root: string;
    text: string;
    name: string;
  }): boolean {
    const stack = document.querySelector(root)?.querySelector('[data-chrome="toasts"]');
    const toast = [...(stack?.querySelectorAll<HTMLElement>(":scope > [data-status]") ?? [])].find(
      (candidate) => (candidate.textContent ?? "").includes(text),
    );
    const button = [...(toast?.querySelectorAll("button") ?? [])].find(
      (candidate) =>
        (candidate.getAttribute("aria-label") ?? candidate.textContent ?? "").trim() === name,
    );
    if (!button) return false;
    button.focus();
    return document.activeElement === button;
  }

  /**
   * Records the toast stack's popover toggles from now on (`beforetoggle`), so the kit sees whether a
   * toast shown over a modal dialog raised the stack in the top layer again.
   */
  static watchToastStackProbe({ root }: { root: string }): boolean {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const stack = document.querySelector(root)?.querySelector('[data-chrome="toasts"]');
    if (!stack) return false;
    const seen: string[] = [];
    const listener = (event: Event) => seen.push((event as ToggleEvent).newState);
    stack.addEventListener("beforetoggle", listener);
    tools.cleanups.push(() => stack.removeEventListener("beforetoggle", listener));
    tools.toastToggles = seen;
    return true;
  }

  /** The toggles `watchToastStackProbe` recorded, and whether the stack is shown in the top layer now. */
  static toastStackTogglesProbe({ root }: { root: string }): { toggles: string[]; open: boolean } {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const stack = document.querySelector(root)?.querySelector('[data-chrome="toasts"]');
    let open: boolean;
    try {
      open = stack?.matches(":popover-open") ?? false;
    } catch {
      open = false;
    }
    return { toggles: [...(tools.toastToggles ?? [])], open };
  }

  /** A `<dialog>` opened with `showModal()` in the top layer, as a modeler's dialog (removed with the stand-ins). */
  static showModalProbe(_: null): boolean {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const dialog = document.createElement("dialog");
    dialog.setAttribute("data-modeler-shell-conformance", "show-modal");
    dialog.setAttribute("aria-label", "Conformance stand-in");
    dialog.style.cssText = "width:60vw;height:60vh;max-width:none;max-height:none;";
    document.body.append(dialog);
    tools.injected.push(dialog);
    dialog.showModal();
    try {
      return dialog.matches(":modal");
    } catch {
      return dialog.open;
    }
  }
}

/** One toast of the stack (guide §8). */
export interface ToastFacts {
  text: string;
  role: string | null;
  /** `data-status` of the card. */
  status: string | null;
  box: RelativeBox;
  client: Point;
  /** Its buttons: the action (with text) and Close (an icon with `aria-label`). */
  buttons: Array<{ name: string; text: string; client: Point }>;
  /** Whether the card is what a pointer at its centre reaches (nothing in the top layer above it). */
  topmost: boolean;
  focused: boolean;
  /** The card's width at `width: max-content` without width limits: what its content needs. */
  contentWidth: number;
}

/** One of the toasts' live regions (`.cd-shell-live [role]`), rendered whether a toast shows or not. */
export interface LiveRegionFacts {
  role: string | null;
  live: string | null;
  text: string;
}

export interface ToastsFacts {
  /** `[data-chrome="toasts"]`; `null` where there is none (the IDE and embedded hosts). */
  stack: {
    visible: boolean;
    box: RelativeBox;
    popover: string | null;
    popoverOpen: boolean;
  } | null;
  /** The visible toasts (`[data-status]` cards of the stack), in DOM order (the newest last). */
  toasts: ToastFacts[];
  /** Toast cards (`.cd-shell-toast`) visible anywhere in the document outside the stack. */
  strays: string[];
  /** The live regions in the root that announce the toasts. */
  live: LiveRegionFacts[];
}
