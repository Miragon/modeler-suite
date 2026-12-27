import type { ToolWindow } from "./page-tools.js";

/*
 * Snapshots of the palette the cases judge in Node. Each probe runs in the page and must stay
 * self-contained (see page-tools.ts).
 */

/**
 * What the shell's cases read in the palette; each probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class PaletteProbes {
  static paletteFocusProbe({ root }: { root: string }): PaletteFocusFacts | null {
    const palette = document.querySelector(root)?.querySelector('[data-chrome="palette"]');
    if (!palette) return null;
    const entries = [...palette.querySelectorAll("[data-action]")];
    const active = document.activeElement;
    return {
      entries: entries.map((entry) => entry.getAttribute("data-action") ?? ""),
      tabStops: entries
        .filter((entry) => entry.getAttribute("tabindex") === "0")
        .map((entry) => entry.getAttribute("data-action") ?? ""),
      active: active && entries.includes(active) ? active.getAttribute("data-action") : null,
    };
  }

  /** The focused palette entry, its `aria-keyshortcuts` and the chip of the visible tooltip. */
  static paletteShortcutProbe({
    root,
  }: {
    root: string;
  }): { action: string; chip: string; keyShortcuts: string | null } | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    const active = document.activeElement;
    if (!rootElement || !active?.matches('[data-chrome="palette"] [data-action]')) return null;
    const tooltip = [...rootElement.querySelectorAll('[role="tooltip"]')].find((element) =>
      tools.visible(element),
    );
    const chip = tooltip
      ? [...tooltip.querySelectorAll("kbd")].find((element) => tools.visible(element))
      : undefined;
    return {
      action: active.getAttribute("data-action") ?? "",
      chip: (chip?.textContent ?? "").trim(),
      keyShortcuts: active.getAttribute("aria-keyshortcuts"),
    };
  }

  static paletteEntriesProbe({ root }: { root: string }): PaletteEntryState[] {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const palette = document.querySelector(root)?.querySelector('[data-chrome="palette"]');
    if (!palette) return [];
    return [...palette.querySelectorAll("[data-action]")]
      .filter((entry) => tools.visible(entry))
      .map((entry) => {
        const rect = entry.getBoundingClientRect();
        return {
          action: entry.getAttribute("data-action") ?? "",
          group: entry.closest("[data-group]")?.getAttribute("data-group") ?? null,
          pressed: entry.getAttribute("aria-pressed") === "true",
          disabled: entry.getAttribute("aria-disabled") === "true",
          client: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        };
      });
  }

  static paletteColorProbe({ root }: { root: string }): PaletteColorFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const palette = document.querySelector(root)?.querySelector('[data-chrome="palette"]');
    if (!palette) return null;
    const resolve = (role: string): string => {
      const probe = document.createElement("span");
      probe.setAttribute("data-modeler-shell-conformance", "role-probe");
      probe.style.cssText = `position:absolute;visibility:hidden;color:var(${role});`;
      palette.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    const iconOf = (entry: Element): PaletteColorEntry["icon"] => {
      const svg = entry.querySelector("svg");
      if (svg) return { kind: "svg", color: getComputedStyle(svg).color };
      const before = getComputedStyle(entry, "::before");
      if (before.content && before.content !== "none" && before.content !== "normal") {
        return { kind: "::before", color: before.color };
      }
      return null;
    };
    return {
      roles: {
        text: resolve("--cd-ui-text"),
        interaktion: resolve("--cd-ui-interaktion"),
        textLeise: resolve("--cd-ui-text-leise"),
      },
      entries: [...palette.querySelectorAll("[data-action]")]
        .filter((entry) => tools.visible(entry))
        .map((entry) => ({
          action: entry.getAttribute("data-action") ?? "",
          group: entry.closest("[data-group]")?.getAttribute("data-group") ?? null,
          pressed: entry.getAttribute("aria-pressed") === "true",
          disabled: entry.getAttribute("aria-disabled") === "true",
          hovered: entry.matches(":hover"),
          color: getComputedStyle(entry).color,
          icon: iconOf(entry),
        })),
    };
  }
}

export interface PaletteFocusFacts {
  /** `data-action` of every entry, in order. */
  entries: string[];
  /** Entries with `tabindex="0"`. */
  tabStops: string[];
  /** `data-action` of the focused entry; `null` when the focus is elsewhere. */
  active: string | null;
}

/** One visible palette entry, as the keyboard walk and the read-only lock read it. */
export interface PaletteEntryState {
  action: string;
  /** `data-group` of the enclosing `.group`; `null` outside one. */
  group: string | null;
  pressed: boolean;
  disabled: boolean;
  /** Viewport coordinates of the centre, for `page.mouse`. */
  client: { x: number; y: number };
}

/** The computed colours of one visible palette entry and of its icon. */
export interface PaletteColorEntry extends Omit<PaletteEntryState, "client"> {
  hovered: boolean;
  color: string;
  /** The entry's `<svg>`, else its `::before` when that has content; `null` for an image or a text entry. */
  icon: { kind: "svg" | "::before"; color: string } | null;
}

export interface PaletteColorFacts {
  /** The roles of guide §5.5 and §13.5, resolved to computed colours inside the palette. */
  roles: { text: string; interaktion: string; textLeise: string };
  entries: PaletteColorEntry[];
}
