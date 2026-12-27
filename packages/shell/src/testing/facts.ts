import type { ElementFacts, ToolWindow } from "./page-tools.js";

/*
 * Snapshots the cases judge in Node (`checks.ts`). Each probe runs in the page and must stay
 * self-contained (see page-tools.ts).
 */

export type ZoomButton = "out" | "actual" | "in" | "fit";

/**
 * The chrome parts in the DOM (and tab) order of guide §5.14; the web app adds the primary action
 * after the menu trigger, the start screen card after the hint, the legal line before the zoom
 * panel and the toast stack last (API.md, Web host).
 */
export const DOM_ORDER = [
  "menu",
  "primary",
  "palette",
  "canvas",
  "status",
  "hint",
  "empty-state",
  "inspector",
  "problems",
  "legend",
  "legal",
  "zoom",
  "toasts",
] as const;

type OrderedPart = (typeof DOM_ORDER)[number];

interface PaletteEntryFacts extends ElementFacts {
  group: string | null;
}

/** A link of the web app's legal line. */
interface LinkFacts {
  text: string;
  href: string;
  lang: string | null;
  target: string | null;
  rel: string | null;
}

export interface AriaFacts {
  platform: "mac" | "other";
  documentLang: string;
  rootLang: string | null;
  trigger: ElementFacts | null;
  /** The element the trigger's `aria-controls` names. */
  controlled: ElementFacts | null;
  palette: ElementFacts | null;
  toolbar: ElementFacts | null;
  /** The focusable canvas `<svg>` (`.djs-container > svg`). */
  canvas: ElementFacts | null;
  entries: PaletteEntryFacts[];
  zoom: ElementFacts | null;
  zoomButtons: Partial<Record<ZoomButton, ElementFacts>>;
  /** The parts that exist, in DOM order. */
  order: OrderedPart[];
  /** Elements inside the root with a positive `tabindex`. */
  positiveTabindex: string[];
  /** Chrome controls with a native `title` tooltip. */
  titled: string[];
  problems: ElementFacts | null;
  status: ElementFacts | null;
  legend: ElementFacts | null;
  /** Text of the legend's `aria-labelledby` targets. */
  legendTitle: string | null;
  legendClose: ElementFacts | null;
  inspector: ElementFacts | null;
  /** The web app's primary action (`[data-chrome="primary"]`). */
  primary: ElementFacts | null;
  /** The root's `data-primary="collapsed"`. */
  primaryCollapsed: boolean;
  /** The web app's legal line and its links, in order. */
  legal: ElementFacts | null;
  legalLinks: LinkFacts[];
  /** The element the pill's `aria-controls` names (the web app's problems list). */
  problemsControlled: ElementFacts | null;
}

/**
 * What the shell's cases read in the page; each probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class ShellProbes {
  static ariaProbe({ root }: { root: string }): AriaFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const find = (selector: string) => rootElement.querySelector(selector);
    const factsOf = (element: Element | null | undefined) =>
      element ? tools.facts(element) : null;
    const navigatorLike = navigator as Navigator & { userAgentData?: { platform?: string } };
    const platformName = navigatorLike.userAgentData?.platform ?? navigatorLike.platform ?? "";
    const trigger = find('[data-chrome="menu"]');
    const controlsId = trigger?.getAttribute("aria-controls");
    const palette = find('[data-chrome="palette"]');
    const toolbar =
      palette?.querySelector('[role="toolbar"]') ?? palette?.querySelector(".djs-palette-entries");
    const zoom = find('[data-chrome="zoom"]');
    const zoomButtons: Partial<Record<ZoomButton, ElementFacts>> = {};
    for (const name of ["out", "actual", "in", "fit"] as const) {
      const button = zoom?.querySelector(`[data-zoom="${name}"]`);
      if (button) zoomButtons[name] = tools.facts(button);
    }
    const legend = find('[data-chrome="legend"]');
    const labelledBy = legend?.getAttribute("aria-labelledby");
    const legal = find('[data-chrome="legal"]');
    const pillControls = find('[data-chrome="problems"]')?.getAttribute("aria-controls");
    const parts: Array<[string, Element | null]> = [
      ["menu", trigger],
      ["primary", find('[data-chrome="primary"]')],
      ["palette", palette],
      ["canvas", find(".djs-container > svg")],
      ["status", find('[data-chrome="status"]')],
      ["hint", find(".cd-shell-hint")],
      ["inspector", find('[data-chrome="inspector"]')],
      ["problems", find('[data-chrome="problems"]')],
      ["empty-state", find('[data-chrome="empty-state"]')],
      ["legend", legend],
      ["legal", find('[data-chrome="legal"]')],
      ["zoom", zoom],
      ["toasts", find('[data-chrome="toasts"]')],
    ];
    const present = parts.filter((part): part is [string, Element] => part[1] !== null);
    present.sort(([, a], [, b]) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    const titledSelector = [
      '[data-chrome="menu"][title]',
      '[data-chrome="primary"][title]',
      '[data-chrome="palette"] [data-action][title]',
      '[data-chrome="zoom"] [title]',
      '[data-chrome="problems"][title]',
    ].join(", ");
    return {
      platform: /mac/i.test(platformName) ? "mac" : "other",
      documentLang: document.documentElement.lang,
      rootLang: rootElement.getAttribute("lang"),
      trigger: factsOf(trigger),
      controlled: factsOf(controlsId ? document.getElementById(controlsId) : null),
      palette: factsOf(palette),
      toolbar: factsOf(toolbar),
      canvas: factsOf(find(".djs-container > svg")),
      entries: [...(palette?.querySelectorAll("[data-action]") ?? [])].map((entry) => ({
        ...tools.facts(entry),
        group: entry.closest("[data-group]")?.getAttribute("data-group") ?? null,
      })),
      zoom: factsOf(zoom),
      zoomButtons,
      order: present.map(([name]) => name) as OrderedPart[],
      positiveTabindex: [...rootElement.querySelectorAll("[tabindex]")]
        .filter((element) => Number(element.getAttribute("tabindex")) > 0)
        .map(
          (element) =>
            `${tools.describe(element)} (tabindex="${element.getAttribute("tabindex")}")`,
        ),
      titled: [...rootElement.querySelectorAll(titledSelector)].map((element) =>
        tools.describe(element),
      ),
      problems: factsOf(find('[data-chrome="problems"]')),
      status: factsOf(find('[data-chrome="status"]')),
      legend: factsOf(legend),
      legendTitle: labelledBy
        ? labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
            .join(" ")
            .trim()
        : null,
      legendClose: factsOf(legend?.querySelector("button")),
      inspector: factsOf(find('[data-chrome="inspector"]')),
      primary: factsOf(find('[data-chrome="primary"]')),
      primaryCollapsed: rootElement.getAttribute("data-primary") === "collapsed",
      legal: factsOf(legal),
      legalLinks: [...(legal?.querySelectorAll("a") ?? [])].map((link) => ({
        text: (link.textContent ?? "").replace(/\s+/g, " ").trim(),
        href: link.getAttribute("href") ?? "",
        lang: link.getAttribute("lang"),
        target: link.getAttribute("target"),
        rel: link.getAttribute("rel"),
      })),
      problemsControlled: factsOf(pillControls ? document.getElementById(pillControls) : null),
    };
  }

  static menuProbe({ root }: { root: string }): MenuFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const trigger = rootElement.querySelector('[data-chrome="menu"]');
    const menu =
      [...rootElement.querySelectorAll('[role="menu"]')].find((element) =>
        tools.visible(element),
      ) ?? null;
    const items = menu
      ? [
          ...menu.querySelectorAll(
            '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
          ),
        ].filter((item) => tools.visible(item))
      : [];
    return {
      expanded: trigger?.getAttribute("aria-expanded") ?? null,
      controls: trigger?.getAttribute("aria-controls") ?? null,
      menu: menu ? tools.facts(menu) : null,
      items: items.map((item) => {
        const group = item.closest('[role="group"]');
        const chip = item.querySelector(".cd-shell-menu-shortcut");
        return {
          role: item.getAttribute("role") ?? "",
          name: tools.accessibleName(item),
          checked: item.getAttribute("aria-checked"),
          disabled: item.getAttribute("aria-disabled"),
          haspopup: item.getAttribute("aria-haspopup"),
          group: group && menu?.contains(group) ? (group.getAttribute("aria-label") ?? "") : null,
          shortcut:
            chip && tools.visible(chip) ? (chip.textContent ?? "").replace(/\s+/g, " ").trim() : "",
          keyShortcuts: item.getAttribute("aria-keyshortcuts"),
          description: tools.accessibleDescription(item),
        };
      }),
      active: items.findIndex((item) => item === document.activeElement),
      activeIsTrigger: Boolean(trigger) && document.activeElement === trigger,
    };
  }

  static zoomButtonsProbe({ root }: { root: string }): Partial<Record<ZoomButton, ElementFacts>> {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const zoom = document.querySelector(root)?.querySelector('[data-chrome="zoom"]');
    const buttons: Partial<Record<ZoomButton, ElementFacts>> = {};
    for (const name of ["out", "actual", "in", "fit"] as const) {
      const button = zoom?.querySelector(`[data-zoom="${name}"]`);
      if (button) buttons[name] = tools.facts(button);
    }
    return buttons;
  }

  static appearanceProbe({
    root,
    roles,
  }: {
    root: string;
    roles: readonly string[];
  }): AppearanceFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const mode = (name: string, element: Element) => {
      const style = getComputedStyle(element);
      const resolved: Record<string, string> = {};
      for (const role of roles) resolved[role] = style.getPropertyValue(role).trim();
      return {
        name,
        description: tools.describe(element),
        colorScheme: style.colorScheme,
        roles: resolved,
      };
    };
    const parts = [mode("root", rootElement)];
    const canvas = rootElement.querySelector(".djs-container");
    if (canvas) parts.push(mode("canvas", canvas));
    for (const island of rootElement.querySelectorAll("[data-chrome]")) {
      if (tools.visible(island))
        parts.push(mode(island.getAttribute("data-chrome") ?? "island", island));
    }
    const hint = rootElement.querySelector(".cd-shell-hint");
    if (hint && tools.visible(hint)) parts.push(mode("hint", hint));
    for (const [name, role] of [
      ["dropdown", "menu"],
      ["tooltip", "tooltip"],
    ] as const) {
      const popup = [...rootElement.querySelectorAll(`[role="${role}"]`)].find((element) =>
        tools.visible(element),
      );
      if (popup) parts.push(mode(name, popup));
    }
    return {
      documentClasses: [...document.documentElement.classList],
      themed: [...document.querySelectorAll("[data-cd-theme], [data-cd-kontrast]")].map(
        (element) => ({
          description: tools.describe(element),
          isDocument: element === document.documentElement,
          relation:
            element === rootElement
              ? "self"
              : element.contains(rootElement)
                ? "ancestor"
                : rootElement.contains(element)
                  ? "descendant"
                  : "elsewhere",
          theme: element.getAttribute("data-cd-theme"),
          kontrast: element.getAttribute("data-cd-kontrast"),
        }),
      ),
      parts,
    };
  }

  /** The element with the focus, classified for the tab-sequence check. */
  static activeStopProbe({ root }: { root: string }): { description: string; kind: string } {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const active = document.activeElement;
    const rootElement = document.querySelector(root);
    if (!active || active === document.body || !rootElement)
      return { description: "<body>", kind: "other" };
    const description = tools.describe(active);
    if (!rootElement.contains(active))
      return { description: `${description} outside the shell root`, kind: "other" };
    if (active.matches('[data-chrome="palette"] [data-action]'))
      return { description, kind: "palette" };
    if (active.matches(".djs-container > svg")) return { description, kind: "canvas" };
    if (active.closest('[data-chrome="primary"]')) return { description, kind: "primary" };
    const tabindex = active.getAttribute("tabindex");
    return {
      description: tabindex === null ? description : `${description}[tabindex="${tabindex}"]`,
      kind: "other",
    };
  }

  static focusPlaceProbe({ root, selector }: { root: string; selector: string }): FocusPlaceFacts {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    const active = document.activeElement;
    const svg = rootElement?.querySelector(".djs-container > svg");
    const control = rootElement
      ? [...rootElement.querySelectorAll(selector)].find((candidate) => tools.visible(candidate))
      : undefined;
    return {
      focused: !active || active === document.body ? "<body>" : tools.describe(active),
      canvas: Boolean(svg && active && svg.contains(active)),
      control: Boolean(control && active === control),
    };
  }

  static surroundProbe({ root }: { root: string }): SurroundFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const transparent = (color: string): boolean => {
      if (color === "" || color === "transparent") return true;
      const legacy = /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(color);
      if (legacy) return Number(legacy[1]) === 0;
      const modern = /\/\s*([\d.]+)%?\s*\)$/.exec(color);
      return modern ? Number(modern[1]) === 0 : false;
    };
    const start = rootElement.querySelector(".djs-container");
    let painted: SurroundFacts["painted"] = null;
    for (let node: Element | null = start; node && !painted; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor;
      if (!transparent(color)) painted = { description: tools.describe(node), color };
      if (node === rootElement) break;
    }
    const probe = document.createElement("span");
    probe.setAttribute("data-modeler-shell-conformance", "role-probe");
    probe.style.cssText =
      "position:absolute;visibility:hidden;background-color:var(--cd-ui-grund);";
    rootElement.append(probe);
    const grund = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { container: start !== null, painted, grund };
  }

  static readOnlyStateProbe({ root }: { root: string }): ReadOnlyStateFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    if (!rootElement) return null;
    const status = rootElement.querySelector('[data-chrome="status"]');
    return {
      readOnly: rootElement.hasAttribute("data-readonly"),
      status: status ? tools.facts(status) : null,
    };
  }

  static menuEntriesProbe({ root }: { root: string }): MenuEntryFacts[] | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    const menu = rootElement
      ? [...rootElement.querySelectorAll('[role="menu"]')].find((element) => tools.visible(element))
      : undefined;
    if (!menu) return null;
    const entries: MenuEntryFacts[] = [];
    const selector = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';
    for (const element of menu.querySelectorAll(selector)) {
      const role = element.getAttribute("role") ?? "";
      if (!tools.visible(element)) continue;
      entries.push({
        name: tools.accessibleName(element),
        role,
        menuId: element.closest("[data-menu-id]")?.getAttribute("data-menu-id") ?? null,
        disabled: element.getAttribute("aria-disabled") === "true",
        group: element.closest("[data-menu-group]")?.getAttribute("data-menu-group") ?? null,
        value: element.getAttribute("data-menu-value"),
        checked: element.getAttribute("aria-checked"),
        icon: element.querySelector(".cd-shell-menu-item-icon svg") !== null,
        popup: element.getAttribute("aria-haspopup"),
        keyShortcuts: element.getAttribute("aria-keyshortcuts"),
        shortcut: element.querySelector(".cd-shell-menu-shortcut")?.textContent?.trim() || null,
        danger: element.hasAttribute("data-danger"),
      });
    }
    return entries;
  }
}

export interface MenuItemFacts {
  role: string;
  /** The accessible name, so without an `aria-hidden` shortcut chip (`PageTools.accessibleName`). */
  name: string;
  checked: string | null;
  disabled: string | null;
  haspopup: string | null;
  /** `aria-label` of the enclosing `role="group"`; `null` outside a group. */
  group: string | null;
  /** Text of the visible shortcut chip (`.cd-shell-menu-shortcut`); empty without one. */
  shortcut: string;
  keyShortcuts: string | null;
  /** The accessible description (`aria-describedby`, `PageTools.accessibleDescription`). */
  description: string;
}

export interface MenuFacts {
  /** The trigger's `aria-expanded` and `aria-controls`. */
  expanded: string | null;
  controls: string | null;
  /** The visible `role="menu"` inside the root. */
  menu: ElementFacts | null;
  items: MenuItemFacts[];
  /** Index of the focused item; -1 when the focus is elsewhere. */
  active: number;
  activeIsTrigger: boolean;
}

/** The design-system roles whose resolved values must agree on every part (no half-dark). */
export const MODE_ROLES = [
  "--cd-ui-grund",
  "--cd-ui-text",
  "--cd-ui-flaeche-hoch",
  "--cd-ui-linie",
] as const;

export interface ModeFacts {
  name: string;
  description: string;
  colorScheme: string;
  roles: Record<string, string>;
}

interface ThemedElementFacts {
  description: string;
  isDocument: boolean;
  /** Where it sits relative to the shell root. */
  relation: "self" | "ancestor" | "descendant" | "elsewhere";
  theme: string | null;
  kontrast: string | null;
}

export interface AppearanceFacts {
  documentClasses: string[];
  /** Every element with `data-cd-theme` or `data-cd-kontrast`. */
  themed: ThemedElementFacts[];
  /** Root, canvas, every visible island, the visible empty-file hint, the open dropdown and the visible tooltip. */
  parts: ModeFacts[];
}

/** Where the focus is after the kit activated a chrome control (guide §5.8). */
export interface FocusPlaceFacts {
  /** The focused element, `<body>` when nothing has the focus. */
  focused: string;
  /** On the canvas `<svg>` (`.djs-container > svg`) or inside it. */
  canvas: boolean;
  /** On the first visible match of `selector`, the control the kit activated. */
  control: boolean;
}

/** The canvas surround (guide §10.1) and the role it must show. */
export interface SurroundFacts {
  /** Whether the root holds a `.djs-container`. */
  container: boolean;
  /** The first element from `.djs-container` out to the root that paints a background colour. */
  painted: { description: string; color: string } | null;
  /** `--cd-ui-grund` resolved to a computed colour inside the root. */
  grund: string;
}

/** The read-only marks of the root and the status box (guide §5.12, §13.5). */
export interface ReadOnlyStateFacts {
  readOnly: boolean;
  status: ElementFacts | null;
}

/** One item of the open menu with the group it stands in, counted by the separators. */
export interface MenuEntryFacts {
  /** The accessible name, so without an `aria-hidden` shortcut chip (`PageTools.accessibleName`). */
  name: string;
  role: string;
  /** `data-menu-id` of the item or its radio group. */
  menuId: string | null;
  disabled: boolean;
  /**
   * `data-menu-group` of the item or its radio group: the shell's `model`, `export` and `help`,
   * in the web app also `file` and `appearance`.
   */
  group: string | null;
  /** `data-menu-value` of a radio option. */
  value: string | null;
  /** `aria-checked` of a checkbox or radio entry. */
  checked: string | null;
  /** Whether the entry's icon column holds an icon (guide §5.4, only the common set of §5.14). */
  icon: boolean;
  /** `aria-haspopup`: `"dialog"` for an entry that opens a dialog in the modeler. */
  popup: string | null;
  /** `aria-keyshortcuts` of the entry. */
  keyShortcuts: string | null;
  /** Text of the entry's shortcut chip (`.cd-shell-menu-shortcut`). */
  shortcut: string | null;
  /** `data-danger` of a destructive action. */
  danger: boolean;
}
