import type { DropFixture } from "./harness.js";
import type { RelativeBox, ToolWindow } from "./page-tools.js";

/*
 * The in-page probe of the web app's drop zone (guide §9). Like facts.ts, it runs in the page and
 * stays self-contained; the judgements are in drop-checks.ts.
 */

/**
 * What the web app's cases read in its drop zone; the probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class DropProbes {
  static async dragProbe(spec: DragSpec): Promise<DropZoneFacts | null> {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(spec.root);
    if (!rootElement) return null;
    const transfer = new DataTransfer();
    for (const file of spec.files) {
      transfer.items.add(new File([file.text], file.name, { type: file.type }));
    }
    for (const text of spec.strings ?? []) transfer.items.add(text, "text/plain");
    const rect = rootElement.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    const target = document.elementFromPoint(clientX, clientY) ?? rootElement;
    const events: DropZoneFacts["events"] = [];
    for (const type of spec.steps) {
      const event = new DragEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        dataTransfer: transfer,
        clientX,
        clientY,
      });
      // Chromium ignores dropEffect on a constructed DataTransfer; the kit records what the page sets.
      const effects: Record<string, string> = { dropEffect: "none", effectAllowed: "all" };
      const recorded = new Proxy(transfer, {
        get(target, key) {
          if (key === "dropEffect" || key === "effectAllowed") return effects[key];
          const value = Reflect.get(target, key, target) as unknown;
          return typeof value === "function"
            ? (value as (...args: unknown[]) => unknown).bind(target)
            : value;
        },
        set(target, key, value) {
          if (key === "dropEffect" || key === "effectAllowed") {
            effects[key] = String(value);
            return true;
          }
          return Reflect.set(target, key, value, target);
        },
      });
      Object.defineProperty(event, "dataTransfer", { configurable: true, value: recorded });
      target.dispatchEvent(event);
      events.push({
        type,
        defaultPrevented: event.defaultPrevented,
        dropEffect: effects.dropEffect ?? "none",
      });
    }
    await tools.settle();
    const resolve = (role: string, property: "background-color" | "color"): string => {
      const probe = document.createElement("span");
      probe.setAttribute("data-modeler-shell-conformance", "role-probe");
      probe.style.cssText = `position:absolute;visibility:hidden;${property}:var(${role});`;
      rootElement.append(probe);
      const color = getComputedStyle(probe).getPropertyValue(property);
      probe.remove();
      return color;
    };
    const zone = rootElement.querySelector('[data-chrome="drop-zone"]');
    const chip = zone?.querySelector(".cd-shell-drop-zone-chip") ?? null;
    const zoneStyle = zone ? getComputedStyle(zone) : null;
    return {
      state: rootElement.getAttribute("data-drop"),
      events,
      zone:
        zone && zoneStyle
          ? {
              visible: tools.visible(zone),
              box: tools.box(zone, rootElement),
              ariaHidden: zone.getAttribute("aria-hidden"),
              background: zoneStyle.backgroundColor,
              borderStyle: zoneStyle.borderTopStyle,
              borderWidth: zoneStyle.borderTopWidth,
              borderColor: zoneStyle.borderTopColor,
              radius: zoneStyle.borderTopLeftRadius,
              cursor: zoneStyle.cursor,
            }
          : null,
      chip: chip
        ? {
            text: (chip.textContent ?? "").replace(/\s+/g, " ").trim(),
            background: getComputedStyle(chip).backgroundColor,
          }
        : null,
      roles: {
        hover: resolve("--cd-ui-hover", "background-color"),
        interaktion: resolve("--cd-ui-interaktion", "color"),
        dangerFlaeche: resolve("--cd-ui-danger-flaeche", "background-color"),
        danger: resolve("--cd-ui-danger", "color"),
        flaecheHoch: resolve("--cd-ui-flaeche-hoch", "background-color"),
      },
    };
  }
}

/** A synthetic drag the kit dispatches: files built in the page, or plain strings (a text drag). */
export interface DragSpec {
  root: string;
  files: readonly DropFixture[];
  strings?: readonly string[];
  steps: ReadonlyArray<"dragenter" | "dragover" | "dragleave" | "drop">;
}

/** The drop zone and the root's state after a drag step (guide §9). */
export interface DropZoneFacts {
  /** The root's `data-drop`. */
  state: string | null;
  /** Per dispatched step: `defaultPrevented` and the `dropEffect` the page set. */
  events: Array<{ type: string; defaultPrevented: boolean; dropEffect: string }>;
  zone: {
    visible: boolean;
    box: RelativeBox;
    ariaHidden: string | null;
    background: string;
    borderStyle: string;
    borderWidth: string;
    borderColor: string;
    radius: string;
    cursor: string;
  } | null;
  chip: { text: string; background: string } | null;
  /** The roles of guide §9 resolved to computed colours inside the root. */
  roles: {
    hover: string;
    interaktion: string;
    dangerFlaeche: string;
    danger: string;
    flaecheHoch: string;
  };
}
