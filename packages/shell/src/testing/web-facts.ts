import type { Size } from "../core/index.js";
import type { ModeChange, RelativeBox, ToolWindow } from "./page-tools.js";

/*
 * In-page probes of the web column (0.2): mode and meta tags, top row, start screen and problems
 * list; the toasts are in toast-facts.ts, the drop zone in drop-facts.ts. Like facts.ts, every
 * probe runs in the page and stays self-contained; the judgements are in the *-checks.ts files.
 */

type Point = { x: number; y: number };

/** `<html>`'s mode, its meta tags and the stored choice of the web app (guide §13.3). */
export interface WebModeFacts {
  theme: string | null;
  kontrast: string | null;
  /** `content` of `<meta name="color-scheme">`; `null` without one. */
  colorScheme: string | null;
  themeColors: Array<{ content: string; media: string | null }>;
  /** `localStorage[key]`; `null` without an entry. */
  stored: string | null;
  storageBlocked: boolean;
  noTransition: boolean;
}

/**
 * What the web app's cases read in the page; each probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class WebProbes {
  static webModeProbe({ key }: { key: string }): WebModeFacts {
    const html = document.documentElement;
    let stored: string | null = null;
    let storageBlocked = false;
    try {
      stored = localStorage.getItem(key);
    } catch {
      storageBlocked = true;
    }
    return {
      theme: html.getAttribute("data-cd-theme"),
      kontrast: html.getAttribute("data-cd-kontrast"),
      colorScheme:
        document.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? null,
      themeColors: [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) => ({
        content: meta.getAttribute("content") ?? "",
        media: meta.getAttribute("media"),
      })),
      stored,
      storageBlocked,
      noTransition: html.classList.contains("cd-shell-no-transition"),
    };
  }

  /**
   * Records every change of `<html data-cd-theme>`, `data-cd-kontrast`, `cd-shell-no-transition` and
   * the `color-scheme` and `theme-color` metas, with the animation frame each landed in, until
   * `modeChangesProbe` reads them.
   */
  static watchModeProbe(_: null): void {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    tools.modeWatch?.stop();
    const html = document.documentElement;
    const changes: ModeChange[] = [];
    let frame = 0;
    let running = true;
    const tick = () => {
      if (!running) return;
      frame += 1;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target as Element;
        if (target === html) {
          if (record.attributeName === "class") {
            const had = (record.oldValue ?? "").split(/\s+/).includes("cd-shell-no-transition");
            const has = html.classList.contains("cd-shell-no-transition");
            if (had !== has)
              changes.push({ part: "no-transition", value: has ? "on" : "off", frame });
          } else if (record.attributeName === "data-cd-theme") {
            changes.push({ part: "theme", value: html.getAttribute("data-cd-theme"), frame });
          } else if (record.attributeName === "data-cd-kontrast") {
            changes.push({ part: "kontrast", value: html.getAttribute("data-cd-kontrast"), frame });
          }
        } else if (target.localName === "meta") {
          const name = target.getAttribute("name");
          const media = target.getAttribute("media");
          changes.push({
            part: name === "color-scheme" ? "color-scheme" : "theme-color",
            value: `${target.getAttribute("content") ?? ""}${media ? ` ${media}` : ""}`,
            frame,
          });
        }
      }
    });
    observer.observe(html, {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["data-cd-theme", "data-cd-kontrast", "class"],
    });
    for (const meta of document.querySelectorAll(
      'meta[name="color-scheme"], meta[name="theme-color"]',
    )) {
      observer.observe(meta, { attributes: true, attributeFilter: ["content"] });
    }
    tools.modeWatch = {
      changes,
      stop() {
        running = false;
        observer.disconnect();
      },
    };
  }

  /** The changes `watchModeProbe` recorded since it started; stops the recording. */
  static modeChangesProbe(_: null): ModeChange[] {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const watch = tools.modeWatch;
    if (!watch) return [];
    watch.stop();
    tools.modeWatch = undefined;
    return [...watch.changes];
  }

  /** The page's viewport, which a harness may frame around the shell root (an embedded host). */
  static viewportProbe(_: null): { width: number; height: number } {
    return {
      width: window.innerWidth,
      height: window.innerHeight,
    };
  }

  static legalLineProbe({ root }: { root: string }): LegalLineFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const legal = rootElement.querySelector('[data-chrome="legal"]');
    const rootTop = rootElement.getBoundingClientRect().top + rootElement.clientTop;
    const text = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
    const links = [...(legal?.querySelectorAll("a") ?? [])];
    const linesOf = (link: Element): number[] => {
      const range = document.createRange();
      range.selectNodeContents(link);
      const centres = [...range.getClientRects()]
        .filter((rect) => rect.width > 0 && rect.height > 0)
        .map((rect) => Math.round(rect.top + rect.height / 2 - rootTop));
      return [...new Set(centres)].filter(
        (centre, index, all) => all.findIndex((other) => Math.abs(other - centre) < 4) === index,
      );
    };
    const separators = [...(legal?.querySelectorAll('[aria-hidden="true"]') ?? [])].filter(
      (element) => tools.visible(element) && text(element) !== "" && !element.querySelector("a"),
    );
    return {
      container: tools.container(rootElement),
      legal: legal && tools.visible(legal) ? tools.box(legal, rootElement) : null,
      links: links.map((link) => ({
        text: text(link),
        box: tools.box(link, rootElement),
        lines: linesOf(link),
      })),
      separators: separators.map((separator) => {
        const next = links.findIndex(
          (link) =>
            (separator.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        );
        const rect = separator.getBoundingClientRect();
        return { centerY: rect.top + rect.height / 2 - rootTop, next: next === -1 ? null : next };
      }),
    };
  }

  static topRowProbe({ root }: { root: string }): TopRowFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const palette = rootElement.querySelector<HTMLElement>('[data-chrome="palette"]');
    const menu = rootElement.querySelector('[data-chrome="menu"]');
    const primary = rootElement.querySelector('[data-chrome="primary"]');
    const menuBox = menu && tools.visible(menu) ? tools.box(menu, rootElement) : null;
    let primaryFacts: TopRowFacts["primary"] = null;
    if (primary && tools.visible(primary)) {
      const rect = primary.getBoundingClientRect();
      const labels = [...primary.querySelectorAll("span")].filter(
        (span) => tools.visible(span) && (span.textContent ?? "").trim() !== "",
      );
      primaryFacts = {
        box: tools.box(primary, rootElement),
        client: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        collapsed: rootElement.getAttribute("data-primary") === "collapsed",
        ariaLabel: primary.getAttribute("aria-label"),
        describedBy: primary.getAttribute("aria-describedby"),
        label:
          labels.length > 0
            ? labels.map((span) => (span.textContent ?? "").trim()).join(" ")
            : null,
      };
    }
    return {
      container: tools.container(rootElement),
      paletteRow: rootElement.getAttribute("data-palette") === "second-row" ? "second-row" : "top",
      paletteWidth: palette
        ? palette.offsetWidth - palette.clientWidth + palette.scrollWidth
        : null,
      menuRight: menuBox ? menuBox.left + menuBox.width : null,
      primary: primaryFacts,
    };
  }

  /** Counts the `click` events that reach the first match of `selector` (removed with the stand-ins). */
  static countClicksProbe({ root, selector }: { root: string; selector: string }): boolean {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const element = document.querySelector(root)?.querySelector(selector);
    if (!element) return false;
    tools.clicks = 0;
    const listener = () => {
      tools.clicks += 1;
    };
    element.addEventListener("click", listener, true);
    tools.cleanups.push(() => element.removeEventListener("click", listener, true));
    return true;
  }

  static clicksProbe(_: null): number {
    return (window as ToolWindow).__modelerShellConformance!.clicks;
  }

  static emptyStateProbe({
    root,
    work,
  }: {
    root: string;
    work: readonly string[];
  }): EmptyStateFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const card = rootElement.querySelector('[data-chrome="empty-state"]');
    const squeezed = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
    const nameOf = (element: Element) =>
      squeezed(element.getAttribute("aria-label") ?? element.textContent);
    const labelledByText = (ids: string | null | undefined) =>
      ids
        ? ids
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
            .join(" ")
            .trim()
        : null;
    const cardFacts = (element: Element) => ({
      visible: tools.visible(element),
      box: tools.box(element, rootElement),
      tag: element.tagName.toLowerCase(),
      labelledBy: labelledByText(element.getAttribute("aria-labelledby")),
    });
    const kometFacts = (image: Element) => ({
      tag: image.tagName.toLowerCase(),
      alt: image.getAttribute("alt"),
      width: image.getBoundingClientRect().width,
      height: image.getBoundingClientRect().height,
    });
    const headingFacts = (heading: Element) => ({
      tag: heading.tagName.toLowerCase(),
      text: squeezed(heading.textContent),
    });
    const buttonFacts = (button: Element) => {
      const rect = button.getBoundingClientRect();
      return {
        variant: button.getAttribute("data-variant"),
        name: nameOf(button),
        height: rect.height,
        client: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      };
    };
    const paragraphs = [...(card?.querySelectorAll("p") ?? [])];
    const hintParagraph = paragraphs
      .filter((paragraph) => (paragraph.textContent ?? "").trim() !== "")
      .at(-1);
    const link = [...(hintParagraph?.querySelectorAll("a[href], button") ?? [])]
      .filter((element) => tools.visible(element))
      .at(-1);
    const openLinkFacts = (element: Element) => ({
      name: nameOf(element),
      keyShortcuts: element.getAttribute("aria-keyshortcuts"),
      chip:
        [...(hintParagraph?.querySelectorAll("kbd") ?? [])]
          .find(
            (kbd) =>
              tools.visible(kbd) &&
              (element.compareDocumentPosition(kbd) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
          )
          ?.textContent?.trim() || null,
      underlined: getComputedStyle(element).textDecorationLine.split(/\s+/).includes("underline"),
    });
    const image = card?.querySelector("img");
    const heading = card?.querySelector("h1, h2, h3, h4, h5, h6");
    const parts: Array<[string, Element | null]> = work.map((name) => [
      name,
      rootElement.querySelector(`[data-chrome="${name}"]`),
    ]);
    parts.push(["hint", rootElement.querySelector(".cd-shell-hint")]);
    const legal = rootElement.querySelector('[data-chrome="legal"]');
    return {
      shown: rootElement.getAttribute("data-empty-state") === "shown",
      card: card ? cardFacts(card) : null,
      komet: image ? kometFacts(image) : null,
      heading: heading ? headingFacts(heading) : null,
      // The card's actions; a text link inside the hint paragraph is no action (guide §8).
      buttons: [...(card?.querySelectorAll("button") ?? [])]
        .filter((button) => tools.visible(button) && !button.closest("p"))
        .map(buttonFacts),
      hint:
        paragraphs
          .map((paragraph) => (paragraph.textContent ?? "").trim())
          .filter(Boolean)
          .at(-1) ?? null,
      openLink: link ? openLinkFacts(link) : null,
      work: parts
        .filter((part): part is [string, Element] => part[1] !== null)
        .map(([name, element]) => ({
          name,
          visibility: getComputedStyle(element).visibility,
          visible: tools.visible(element),
        })),
      canvasInert: rootElement.querySelector(".cd-shell-canvas")?.hasAttribute("inert") ?? false,
      legalVisible: legal ? tools.visible(legal) : false,
    };
  }

  /** Where the focus is: the island (`data-chrome`) around it, the canvas, `<body>` or outside the root. */
  static focusOwnerProbe({ root }: { root: string }): { owner: string; description: string } {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const active = document.activeElement;
    const rootElement = document.querySelector(root);
    if (!active || active === document.body || active === document.documentElement) {
      return { owner: "body", description: "<body>" };
    }
    const description = tools.describe(active);
    if (!rootElement?.contains(active)) return { owner: "outside", description };
    if (active.closest(".djs-container")) return { owner: "canvas", description };
    const island = active.closest("[data-chrome]")?.getAttribute("data-chrome");
    return { owner: island ?? "other", description };
  }

  /** Removes the focus, so the next Tab starts at the beginning of the document. */
  static blurProbe(_: null): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  static popoverProbe({ root }: { root: string }): PopoverFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return null;
    const pill = rootElement.querySelector('[data-chrome="problems"]');
    const controls = pill?.getAttribute("aria-controls");
    const popover =
      (controls ? document.getElementById(controls) : null) ??
      rootElement.querySelector('[data-chrome="problems-popover"]');
    const attributes = (element: Element) => {
      const all: Record<string, string> = {};
      for (const name of element.getAttributeNames()) all[name] = element.getAttribute(name) ?? "";
      return all;
    };
    const labelledBy = popover?.getAttribute("aria-labelledby");
    const active = document.activeElement;
    const rows = popover
      ? [...popover.querySelectorAll(".cd-shell-problem")].filter((row) => tools.visible(row))
      : [];
    const pillRect = pill?.getBoundingClientRect();
    return {
      pill:
        pill && pillRect
          ? {
              attributes: attributes(pill),
              box: tools.box(pill, rootElement),
              client: {
                x: pillRect.left + pillRect.width / 2,
                y: pillRect.top + pillRect.height / 2,
              },
              visible: tools.visible(pill),
            }
          : null,
      popover: popover
        ? {
            attributes: attributes(popover),
            box: tools.box(popover, rootElement),
            visible: tools.visible(popover),
            title: labelledBy
              ? labelledBy
                  .split(/\s+/)
                  .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
                  .join(" ")
                  .trim()
              : null,
          }
        : null,
      rows: rows.map((row) => {
        const target = row.matches("button") ? row : row.querySelector("button");
        const rect = (target ?? row).getBoundingClientRect();
        return {
          button: target !== null,
          height: row.getBoundingClientRect().height,
          icon: row.querySelector("svg") !== null,
          text: (row.textContent ?? "").replace(/\s+/g, " ").trim(),
          client: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        };
      }),
      focus:
        !active || active === document.body
          ? "body"
          : pill && active === pill
            ? "pill"
            : popover?.contains(active)
              ? "popover"
              : active.closest(".djs-container")
                ? "canvas"
                : "other",
      focused: !active || active === document.body ? "<body>" : tools.describe(active),
      focusedRow: (() => {
        const index = active ? rows.findIndex((row) => row === active || row.contains(active)) : -1;
        const row = rows[index];
        if (!row) return null;
        let scroller: Element | null = row.parentElement;
        while (scroller && scroller !== popover && scroller.scrollHeight <= scroller.clientHeight) {
          scroller = scroller.parentElement;
        }
        const view = (scroller ?? popover ?? row).getBoundingClientRect();
        const box = row.getBoundingClientRect();
        return { index, inView: box.top >= view.top - 1 && box.bottom <= view.bottom + 1 };
      })(),
    };
  }
}

/** What the top row decision of guide §5.15 reads, as the shell measures it. */
export interface TopRowFacts {
  container: Size;
  paletteRow: "top" | "second-row";
  /** The palette's intrinsic border-box width (`offsetWidth − clientWidth + scrollWidth`). */
  paletteWidth: number | null;
  /** Right edge of the menu trigger, relative to the root. */
  menuRight: number | null;
  primary: {
    box: RelativeBox;
    client: Point;
    /** The root's `data-primary="collapsed"`. */
    collapsed: boolean;
    ariaLabel: string | null;
    describedBy: string | null;
    /** Text of the visible label; `null` while no label shows. */
    label: string | null;
  } | null;
}

/** The legal line and each of its links, relative to the root (guide §5.10). */
export interface LegalLineFacts {
  container: { width: number; height: number };
  legal: RelativeBox | null;
  links: Array<{
    text: string;
    box: RelativeBox;
    /** Vertical centre of each line the link's text renders on, relative to the root. */
    lines: number[];
  }>;
  /** The visible `aria-hidden` separators, each with the index of the link after it in document order. */
  separators: Array<{ centerY: number; next: number | null }>;
}

/** The web app's start screen and what it hides (guide §8). */
export interface EmptyStateFacts {
  /** The root's `data-empty-state="shown"`. */
  shown: boolean;
  card: { visible: boolean; box: RelativeBox; tag: string; labelledBy: string | null } | null;
  komet: { tag: string; alt: string | null; width: number; height: number } | null;
  heading: { tag: string; text: string } | null;
  buttons: Array<{ variant: string | null; name: string; height: number; client: Point }>;
  hint: string | null;
  /**
   * The last link or button of the hint (the card's last paragraph), with its `aria-keyshortcuts`,
   * the text of the `kbd` chip after it and whether its own `text-decoration-line` underlines it.
   */
  openLink: {
    name: string;
    keyShortcuts: string | null;
    chip: string | null;
    underlined: boolean;
  } | null;
  /** Each island of the work chrome in the DOM, with its computed visibility. */
  work: Array<{ name: string; visibility: string; visible: boolean }>;
  /** The canvas slot (`.cd-shell-canvas`) is `inert`. */
  canvasInert: boolean;
  legalVisible: boolean;
}

/** The pill, the web app's problems list it opens, its rows and where the focus is (guide §5.10). */
export interface PopoverFacts {
  pill: {
    attributes: Record<string, string>;
    box: RelativeBox;
    client: Point;
    visible: boolean;
  } | null;
  popover: {
    attributes: Record<string, string>;
    box: RelativeBox;
    visible: boolean;
    /** Text of its `aria-labelledby` targets. */
    title: string | null;
  } | null;
  rows: Array<{ button: boolean; height: number; icon: boolean; text: string; client: Point }>;
  focus: "pill" | "popover" | "canvas" | "body" | "other";
  focused: string;
  /**
   * The row holding the focus: its index among `rows`, and whether it lies inside the visible part
   * of the scrolling list; `null` while no row holds it.
   */
  focusedRow: { index: number; inView: boolean } | null;
}
