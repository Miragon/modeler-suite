import type { Size } from "../core/index.js";
import type { BorderSideFacts } from "./media-facts.js";
import type { ToolWindow } from "./page-tools.js";

/*
 * Snapshots of the `shortcutsDialog` case, judged in Node (`dialog-checks.ts`). Like every probe
 * they run in the browser through `page.evaluate` and reference nothing outside their own body.
 */

/** The chrome tooltip a zoom control shows: its label and its chip. */
export interface TooltipPartsFacts {
  label: string;
  shortcut: string;
}

/** Where `shellDialogProbe` looks: in the root, or in the whole document. */
interface ShellDialogProbeOptions {
  root: string;
  wholeDocument: boolean;
}

/**
 * What the shortcuts dialog's case reads in the page.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class DialogProbes {
  /** The visible chrome tooltip in the root, split into label and chip; `null` while none shows. */
  static tooltipPartsProbe({ root }: { root: string }): TooltipPartsFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const tooltip = [
      ...(document.querySelector(root)?.querySelectorAll('[role="tooltip"]') ?? []),
    ].find((element) => tools.visible(element));
    if (!tooltip) return null;
    const text = (element: Element | null | undefined) =>
      (element?.textContent ?? "").replace(/\s+/g, " ").trim();
    const chip = tooltip.querySelector("kbd");
    const label = chip
      ? [...tooltip.childNodes]
          .filter((node) => node !== chip)
          .map((node) => node.textContent ?? "")
          .join("")
          .replace(/\s+/g, " ")
          .trim()
      : text(tooltip);
    return { label, shortcut: text(chip) };
  }

  static shellDialogProbe({ root, wholeDocument }: ShellDialogProbeOptions): ShellDialogFacts {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    const scope: ParentNode | null = wholeDocument ? document : rootElement;
    const dialogs = [
      ...(scope?.querySelectorAll<HTMLDialogElement>("dialog.cd-shell-dialog[open]") ?? []),
    ];
    const active = document.activeElement;
    const trigger = rootElement?.querySelector('[data-chrome="menu"]') ?? null;
    const first = dialogs[0];
    const focus = {
      description: active && active !== document.body ? tools.describe(active) : "<body>",
      inDialog: first !== undefined && active !== first && first.contains(active),
      onMenuTrigger: trigger !== null && active === trigger,
    };
    if (!first) return { open: 0, dialog: null, focus };

    const text = (element: Element | null | undefined) =>
      (element?.textContent ?? "").replace(/\s+/g, " ").trim();
    const side = (style: CSSStyleDeclaration, name: string): BorderSideFacts => ({
      width: parseFloat(style.getPropertyValue(`border-${name}-width`)) || 0,
      style: style.getPropertyValue(`border-${name}-style`),
      color: style.getPropertyValue(`border-${name}-color`),
    });
    const resolve = (property: string, role: string) => {
      const probe = document.createElement("span");
      probe.setAttribute("data-modeler-shell-conformance", "role-probe");
      probe.style.cssText = `position:absolute;visibility:hidden;${property}:var(${role});`;
      first.append(probe);
      const resolved = getComputedStyle(probe).getPropertyValue(property);
      probe.remove();
      return resolved;
    };
    const roles: DialogRoleFacts = {
      flaecheHoch: resolve("background-color", "--cd-ui-flaeche-hoch"),
      linie: resolve("color", "--cd-ui-linie"),
      kontur: resolve("color", "--cd-ui-kontur"),
      fokus: resolve("color", "--cd-ui-fokus"),
      backdrop: resolve("background-color", "--cd-ui-backdrop"),
      textLeise: resolve("color", "--cd-ui-text-leise"),
      grund: resolve("background-color", "--cd-ui-grund"),
      radiusMd: resolve("border-top-left-radius", "--cd-radius-md"),
      radiusSm: resolve("border-top-left-radius", "--cd-radius-sm"),
      shadow3: resolve("box-shadow", "--cd-shadow-3"),
    };
    const containerOf = (element: HTMLElement | null) => {
      if (!element) return { width: window.innerWidth, height: window.innerHeight };
      const padding = getComputedStyle(element);
      return {
        width:
          element.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight),
        height:
          element.clientHeight - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom),
      };
    };
    // In quirks mode `<body>` reports the window and `<html>` its own box.
    const viewportElement =
      document.compatMode === "BackCompat" ? document.body : document.documentElement;
    const viewport = {
      width: viewportElement?.clientWidth || window.innerWidth,
      height: viewportElement?.clientHeight || window.innerHeight,
    };
    type Area = { left: number; top: number; right: number; bottom: number };
    const isRoot = (element: Element) =>
      element === document.body || element === document.documentElement;
    const isSet = (value: string) => value !== "" && value !== "none";
    const containsPositioned = (around: CSSStyleDeclaration, position: string) =>
      (position === "absolute" && around.position !== "static") ||
      [
        "transform",
        "translate",
        "rotate",
        "scale",
        "perspective",
        "filter",
        "backdrop-filter",
      ].some((property) => isSet(around.getPropertyValue(property))) ||
      /\b(layout|paint|strict|content)\b/.test(around.contain) ||
      /\b(transform|perspective|filter)\b/.test(around.willChange);
    const containingBlock = (element: Element): Element | null => {
      const { position } = getComputedStyle(element);
      let around = element.parentElement;
      if (position !== "absolute" && position !== "fixed") return around;
      while (around && !isRoot(around) && !containsPositioned(getComputedStyle(around), position))
        around = around.parentElement;
      return around;
    };
    const clipped = (area: Area, around: Element): Area => {
      const aroundStyle = getComputedStyle(around);
      const clipX = aroundStyle.overflowX !== "visible";
      const clipY = aroundStyle.overflowY !== "visible";
      if (!clipX && !clipY) return area;
      const rect = around.getBoundingClientRect();
      const left = rect.left + around.clientLeft;
      const top = rect.top + around.clientTop;
      return {
        left: clipX ? Math.max(area.left, left) : area.left,
        top: clipY ? Math.max(area.top, top) : area.top,
        right: clipX ? Math.min(area.right, left + around.clientWidth) : area.right,
        bottom: clipY ? Math.min(area.bottom, top + around.clientHeight) : area.bottom,
      };
    };
    const shownArea = (home: Element): Area | null => {
      const own = home.getBoundingClientRect();
      let shown: Area = {
        left: Math.max(own.left, 0),
        top: Math.max(own.top, 0),
        right: Math.min(own.right, viewport.width),
        bottom: Math.min(own.bottom, viewport.height),
      };
      for (let around = containingBlock(home); around && !isRoot(around);) {
        shown = clipped(shown, around);
        around = containingBlock(around);
      }
      return shown.right <= shown.left || shown.bottom <= shown.top ? null : shown;
    };
    const groupFacts = (group: Element): DialogGroupFacts => {
      const heading = group.querySelector("h1, h2, h3, h4, h5, h6");
      const table = group.querySelector("table");
      return {
        heading: text(heading),
        labelled:
          heading !== null &&
          heading.id !== "" &&
          table?.getAttribute("aria-labelledby") === heading.id,
        rows: [...(table?.querySelectorAll("tr") ?? [])].map((row) => {
          const header = row.querySelector("th");
          return {
            chromeKey: row.getAttribute("data-chrome-key"),
            action: text(header ?? row.querySelector("td")),
            rowHeader: header?.getAttribute("scope") === "row",
            keys: [...row.querySelectorAll("kbd")].map((key) => text(key)),
          };
        }),
      };
    };
    const chipFacts = (chip: Element): DialogChipFacts => {
      const chipStyle = getComputedStyle(chip);
      return {
        text: text(chip),
        fontFamily: chipStyle.fontFamily,
        fontSize: chipStyle.fontSize,
        fontWeight: chipStyle.fontWeight,
        color: chipStyle.color,
        background: chipStyle.backgroundColor,
        border: side(chipStyle, "top"),
        radius: chipStyle.borderTopLeftRadius,
        padding: `${chipStyle.paddingTop} ${chipStyle.paddingRight}`,
        boxShadow: chipStyle.boxShadow,
      };
    };
    const closeFacts = (closeButton: HTMLElement) => {
      const closeBox = closeButton.getBoundingClientRect();
      const icon = closeButton.querySelector("svg")?.getBoundingClientRect();
      return {
        name: (closeButton.getAttribute("aria-label") ?? text(closeButton)).trim(),
        width: closeBox.width,
        height: closeBox.height,
        background: getComputedStyle(closeButton).backgroundColor,
        icon: icon ? { width: icon.width, height: icon.height } : null,
        client: { x: closeBox.left + closeBox.width / 2, y: closeBox.top + closeBox.height / 2 },
      };
    };
    const nameFacts = (labelledBy: string | null) => {
      const nameElement = labelledBy ? document.getElementById(labelledBy) : null;
      return nameElement ? { text: text(nameElement), tag: nameElement.localName } : null;
    };
    const titleFacts = (title: Element | null) =>
      title
        ? {
            fontSize: getComputedStyle(title).fontSize,
            fontWeight: getComputedStyle(title).fontWeight,
          }
        : null;
    const paddingOf = (element: Element | null) =>
      element ? getComputedStyle(element).padding : null;
    const isModal = (dialog: HTMLDialogElement) => {
      try {
        return dialog.matches(":modal");
      } catch {
        return false;
      }
    };
    const focusable = [
      ...first.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable]:not([contenteditable="false"])',
      ),
    ].filter(
      (element) => element.tabIndex >= 0 && !element.matches(":disabled") && tools.visible(element),
    );
    const style = getComputedStyle(first);
    const backdrop = getComputedStyle(first, "::backdrop");
    const box = first.getBoundingClientRect();
    const home = first.parentElement;
    const closeButton = first.querySelector<HTMLElement>(".cd-shell-dialog-close");
    return {
      open: dialogs.length,
      dialog: {
        description: tools.describe(first),
        modal: isModal(first),
        viewport,
        container: containerOf(rootElement),
        box: { left: box.left, top: box.top, width: box.width, height: box.height },
        shown: home ? shownArea(home) : null,
        name: nameFacts(first.getAttribute("aria-labelledby")),
        title: titleFacts(first.querySelector(".cd-shell-dialog-title")),
        background: style.backgroundColor,
        border: {
          top: side(style, "top"),
          right: side(style, "right"),
          bottom: side(style, "bottom"),
          left: side(style, "left"),
        },
        radius: style.borderTopLeftRadius,
        boxShadow: style.boxShadow,
        backdrop: {
          background: backdrop.backgroundColor,
          filter:
            backdrop.backdropFilter ||
            backdrop.getPropertyValue("-webkit-backdrop-filter") ||
            "none",
        },
        headerPadding: paddingOf(first.querySelector(".cd-shell-dialog-header")),
        bodyPadding: paddingOf(first.querySelector(".cd-shell-dialog-body")),
        close: closeButton ? closeFacts(closeButton) : null,
        groups: [...first.querySelectorAll(".cd-shell-shortcuts-group")].map(groupFacts),
        chips: [...first.querySelectorAll("kbd")].map(chipFacts),
        tabStops: focusable.length,
        roles,
      },
      focus,
    };
  }

  static dialogFocusProbe({
    root,
    wholeDocument,
  }: {
    root: string;
    wholeDocument: boolean;
  }): DialogFocusFacts {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    const scope: ParentNode | null = wholeDocument ? document : rootElement;
    const dialog = scope?.querySelector("dialog.cd-shell-dialog[open]") ?? null;
    const active = document.activeElement;
    const style = active ? getComputedStyle(active) : null;
    return {
      open: dialog !== null,
      description: active && active !== document.body ? tools.describe(active) : "<body>",
      inDialog: dialog !== null && active !== dialog && dialog.contains(active),
      onMenuTrigger:
        active !== null && active === rootElement?.querySelector('[data-chrome="menu"]'),
      outline: {
        width: parseFloat(style?.outlineWidth ?? "") || 0,
        style: style?.outlineStyle ?? "none",
        color: style?.outlineColor ?? "",
      },
    };
  }
}

/** The roles and tokens the dialog must show, resolved where it lives. */
interface DialogRoleFacts {
  flaecheHoch: string;
  linie: string;
  kontur: string;
  fokus: string;
  backdrop: string;
  textLeise: string;
  grund: string;
  radiusMd: string;
  radiusSm: string;
  shadow3: string;
}

interface DialogBorderFacts {
  top: BorderSideFacts;
  right: BorderSideFacts;
  bottom: BorderSideFacts;
  left: BorderSideFacts;
}

/** One chip of the shortcut tables, as computed. */
export interface DialogChipFacts {
  text: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  color: string;
  background: string;
  border: BorderSideFacts;
  radius: string;
  padding: string;
  boxShadow: string;
}

interface DialogRowFacts {
  /** `data-chrome-key` of a row of the chrome's own keys; `null` for a modeler's row. */
  chromeKey: string | null;
  action: string;
  /** The action is a `<th scope="row">`. */
  rowHeader: boolean;
  keys: string[];
}

export interface DialogGroupFacts {
  heading: string;
  /** The table's `aria-labelledby` names the group's heading. */
  labelled: boolean;
  rows: DialogRowFacts[];
}

/** The shell's open dialogs in scope, and the first one as computed. */
export interface ShellDialogFacts {
  /** Open `dialog.cd-shell-dialog` elements in the scope. */
  open: number;
  dialog: {
    description: string;
    /** Opened with `showModal()`: in the top layer, the page behind it inert. */
    modal: boolean;
    /**
     * The window a fixed element lies in: the root's client size (in quirks mode the body's),
     * without scrollbars.
     */
    viewport: Size;
    /**
     * The content box of the modeler's container, the shell root, which the dialog's sizes refer
     * to (guide §5.1); the window without a root.
     */
    container: Size;
    /** The dialog's box in viewport coordinates. */
    box: { left: number; top: number; width: number; height: number };
    /**
     * The part of the element the dialog lives in (the shell root of a mounted shell) that shows,
     * in viewport coordinates: its box inside the window and inside every element that clips its
     * overflow and has it in its containing-block chain; `null` when nothing of it shows.
     */
    shown: { left: number; top: number; right: number; bottom: number } | null;
    /** The text of what `aria-labelledby` names, and that element's tag. */
    name: { text: string; tag: string } | null;
    title: { fontSize: string; fontWeight: string } | null;
    background: string;
    border: DialogBorderFacts;
    radius: string;
    boxShadow: string;
    backdrop: { background: string; filter: string };
    headerPadding: string | null;
    bodyPadding: string | null;
    close: {
      name: string;
      width: number;
      height: number;
      background: string;
      icon: { width: number; height: number } | null;
      client: { x: number; y: number };
    } | null;
    groups: DialogGroupFacts[];
    chips: DialogChipFacts[];
    /** The dialog's Tab stops: focusable, enabled, shown, `tabIndex` ≥ 0. */
    tabStops: number;
    roles: DialogRoleFacts;
  } | null;
  /** Where the focus is. */
  focus: { description: string; inDialog: boolean; onMenuTrigger: boolean };
}

/** Where the focus is relative to the shell's open dialog, after a Tab or a close. */
export interface DialogFocusFacts {
  /** An open `dialog.cd-shell-dialog` in scope. */
  open: boolean;
  description: string;
  inDialog: boolean;
  onMenuTrigger: boolean;
  /** The focused element's outline (the focus ring of guide §8). */
  outline: BorderSideFacts;
}
