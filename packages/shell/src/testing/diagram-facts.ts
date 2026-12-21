import type { RelativeBox, ToolWindow } from "./page-tools.js";

/*
 * Snapshots of the diagram-js canvas the cases judge in Node. Each probe runs in the page and must
 * stay self-contained (see page-tools.ts).
 */

/**
 * What the shell's cases read on the diagram-js canvas; each probe runs in the browser.
 */
// oxlint-disable-next-line encapsulation/no-static-only-class -- in-page probes: Playwright serialises each into the page on its own, so they share no state and reach no other code
export class DiagramProbes {
  static shapesProbe({ root }: { root: string }): ShapeFacts[] {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector<HTMLElement>(root);
    if (!rootElement) return [];
    return [
      ...rootElement.querySelectorAll<SVGGraphicsElement>(
        ".djs-container .djs-shape[data-element-id]",
      ),
    ]
      .filter((shape) => tools.visible(shape))
      .map((shape) => {
        const visual = shape.querySelector<SVGGraphicsElement>(".djs-visual") ?? shape;
        const rect = visual.getBoundingClientRect();
        const client = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        const local = typeof visual.getBBox === "function" ? visual.getBBox() : rect;
        const hitElement = document.elementFromPoint(client.x, client.y);
        return {
          id: shape.getAttribute("data-element-id") ?? "",
          selected: shape.classList.contains("selected"),
          transform: shape.getAttribute("transform") ?? "",
          size: { width: local.width, height: local.height },
          box: tools.box(visual, rootElement),
          client,
          hit: hitElement !== null && shape.contains(hitElement),
        };
      });
  }

  static canvasStateProbe({ root }: { root: string }): CanvasStateFacts {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const container = document.querySelector(root)?.querySelector(".djs-container");
    const active = document.activeElement;
    const ours = (element: Element) => element.closest("[data-modeler-shell-conformance]") !== null;
    const visibleIn = (selector: string) =>
      container
        ? [...container.querySelectorAll(selector)].filter(
            (element) => !ours(element) && tools.visible(element),
          )
        : [];
    return {
      focusInCanvas: Boolean(container && active && container.contains(active)),
      focused: !active || active === document.body ? "<body>" : tools.describe(active),
      contextPadEntries: visibleIn(".djs-context-pad .entry").map(
        (entry) => entry.getAttribute("data-action") ?? tools.describe(entry),
      ),
      textFields: visibleIn(
        'input, textarea, [contenteditable]:not([contenteditable="false"])',
      ).map((field) => tools.describe(field)),
    };
  }

  static labelEditorProbe({ root }: { root: string }): LabelEditorFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const rootElement = document.querySelector(root);
    if (!rootElement) return null;
    const active = document.activeElement;
    const editing =
      active instanceof HTMLElement &&
      (active.isContentEditable || active.matches("input, textarea"));
    const text =
      active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
        ? active.value
        : editing
          ? (active.textContent ?? "")
          : "";
    const viewport = rootElement.querySelector<SVGGraphicsElement>(
      ".djs-container > svg > .viewport",
    );
    const matrix = viewport?.transform?.baseVal?.consolidate?.()?.matrix;
    const view = matrix
      ? [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]
          .map((value) => Math.round(value * 1000) / 1000)
          .join(" ")
      : (viewport?.getAttribute("transform") ?? null);
    return {
      editing,
      focused: !active || active === document.body ? "<body>" : tools.describe(active),
      text,
      view,
    };
  }

  /**
   * A point in the viewport where a pointer reaches the canvas itself: the `<svg>` or a drawing of
   * its root, no element, overlay, field or island above it; `null` when the canvas shows none.
   */
  static emptyCanvasSpotProbe({ root }: { root: string }): { x: number; y: number } | null {
    const svg = document.querySelector(root)?.querySelector(".djs-container > svg");
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const step = 24;
    for (let y = rect.top + step; y < rect.bottom - step; y += step) {
      for (let x = rect.left + step; x < rect.right - step; x += step) {
        const hit = document.elementFromPoint(x, y);
        if (hit && svg.contains(hit) && !hit.closest(".djs-element")) return { x, y };
      }
    }
    return null;
  }

  /**
   * The layers inside `.djs-container` (an isolated stacking context, guide §5.13) above `limit`:
   * each outermost stacking context below the container whose `z-index` exceeds it and that shows
   * something. A descendant's own `z-index` is local to that context and does not count; the
   * content of the canvas `<svg>` paints inside the `<svg>`. `null` without a canvas container.
   */
  static canvasLayersProbe({
    root,
    limit,
  }: {
    root: string;
    limit: number;
  }): CanvasLayersFacts | null {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const container = document.querySelector(root)?.querySelector(".djs-container");
    if (!container) return null;
    const zIndexOf = (style: CSSStyleDeclaration): number | null =>
      !style.zIndex || style.zIndex === "auto" ? null : Number(style.zIndex);
    const stacks = (style: CSSStyleDeclaration, parent: CSSStyleDeclaration): boolean => {
      const position = style.position || "static";
      if (position === "fixed" || position === "sticky") return true;
      if (zIndexOf(style) !== null && (position !== "static" || /flex|grid/.test(parent.display)))
        return true;
      if (Number(style.opacity || "1") < 1 || style.isolation === "isolate") return true;
      if ((style.mixBlendMode || "normal") !== "normal") return true;
      const backdrop =
        style.backdropFilter ||
        (style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter;
      if (
        [
          style.transform,
          style.filter,
          backdrop,
          style.perspective,
          style.clipPath,
          style.maskImage,
        ]
          .map((value) => value || "none")
          .some((value) => value !== "none")
      )
        return true;
      if (
        /transform|opacity|filter|perspective|isolation|mask|clip-path/.test(style.willChange || "")
      )
        return true;
      if (/layout|paint|strict|content/.test(style.contain || "")) return true;
      return ["size", "inline-size"].includes(style.containerType || "");
    };
    const shows = (element: Element): boolean =>
      tools.visible(element) ||
      [...element.querySelectorAll("*")].some((child) => tools.visible(child));
    const layers: CanvasLayerFacts[] = [];
    const visit = (element: Element, parent: CSSStyleDeclaration): void => {
      if (element.hasAttribute("data-modeler-shell-conformance")) return;
      const style = getComputedStyle(element);
      if (style.display === "none") return;
      if (stacks(style, parent)) {
        const zIndex = zIndexOf(style) ?? 0;
        if (zIndex > limit && !element.matches(".djs-palette") && shows(element))
          layers.push({ description: tools.describe(element), zIndex });
        return;
      }
      if (element instanceof SVGElement) return;
      for (const child of element.children) visit(child, style);
    };
    const containerStyle = getComputedStyle(container);
    for (const child of container.children) visit(child, containerStyle);
    const palette = container.querySelector(".djs-palette");
    return { palette: palette ? zIndexOf(getComputedStyle(palette)) : null, layers };
  }

  /**
   * The visible shapes and connections a pointer reaches, in document order. A connection is tried
   * at the middle of its hit line, then at a quarter and three quarters, since a label or a crossing
   * line may cover the middle.
   */
  static selectablesProbe({ root }: { root: string }): SelectableFacts[] {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const container = document.querySelector(root)?.querySelector(".djs-container");
    if (!container) return [];
    const reaches = (element: Element, point: { x: number; y: number }): boolean => {
      const hit = document.elementFromPoint(point.x, point.y);
      return hit !== null && element.contains(hit);
    };
    const shapePoint = (element: Element): { x: number; y: number } | null => {
      const rect = (element.querySelector(".djs-visual") ?? element).getBoundingClientRect();
      const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      return reaches(element, point) ? point : null;
    };
    const connectionPoint = (element: Element): { x: number; y: number } | null => {
      const line =
        element.querySelector<SVGGeometryElement>(".djs-hit") ??
        element.querySelector<SVGGeometryElement>(".djs-visual path, .djs-visual polyline");
      const matrix = line?.getScreenCTM();
      if (!line || !matrix || typeof line.getTotalLength !== "function") return null;
      const length = line.getTotalLength();
      for (const fraction of [0.5, 0.25, 0.75]) {
        const { x, y } = line.getPointAtLength(length * fraction);
        const point = {
          x: matrix.a * x + matrix.c * y + matrix.e,
          y: matrix.b * x + matrix.d * y + matrix.f,
        };
        if (reaches(element, point)) return point;
      }
      return null;
    };
    const found: SelectableFacts[] = [];
    for (const element of container.querySelectorAll(
      ".djs-shape[data-element-id], .djs-connection[data-element-id]",
    )) {
      if (!tools.visible(element)) continue;
      const kind = element.classList.contains("djs-connection") ? "connection" : "shape";
      const client = kind === "shape" ? shapePoint(element) : connectionPoint(element);
      if (!client) continue;
      found.push({
        id: element.getAttribute("data-element-id") ?? "",
        kind,
        selected: element.classList.contains("selected"),
        client,
      });
    }
    return found;
  }

  /**
   * The ids of the selected shapes and connections, also of one a pointer no longer reaches: the
   * bendpoints of a selected connection may cover every point `selectablesProbe` tries on its line.
   */
  static selectedIdsProbe({ root }: { root: string }): string[] {
    const container = document.querySelector(root)?.querySelector(".djs-container");
    if (!container) return [];
    return [
      ...container.querySelectorAll(
        ".djs-shape.selected[data-element-id], .djs-connection.selected[data-element-id]",
      ),
    ].map((element) => element.getAttribute("data-element-id") ?? "");
  }

  static contextPadEntriesProbe({ root }: { root: string }): ContextPadEntryFacts[] {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const container = document.querySelector(root)?.querySelector(".djs-container");
    if (!container) return [];
    return [...container.querySelectorAll(".djs-context-pad .entry[data-action]")]
      .filter((entry) => tools.visible(entry))
      .map((entry) => {
        const rect = entry.getBoundingClientRect();
        return {
          action: entry.getAttribute("data-action") ?? "",
          client: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        };
      });
  }

  /**
   * While the kit clicks context-pad entries, `window.open` opens nothing: an entry that opens a
   * link would leave the page for a foreign one. Restored by `removeInjectedProbe`.
   */
  static holdWindowOpenProbe(_: null): void {
    const tools = (window as ToolWindow).__modelerShellConformance!;
    const open = window.open;
    window.open = () => null;
    tools.cleanups.push(() => {
      window.open = open;
    });
  }
}

/** One diagram-js shape on the canvas (`.djs-shape[data-element-id]`). */
export interface ShapeFacts {
  id: string;
  /** diagram-js's selection marker on the shape's `<g>`. */
  selected: boolean;
  /** The `<g>`'s `transform` (its position in the diagram, unaffected by panning). */
  transform: string;
  /** Size of its `.djs-visual` in diagram units. */
  size: { width: number; height: number };
  /** Its `.djs-visual` relative to the root's padding box. */
  box: RelativeBox;
  /** Viewport coordinates of the centre, for `page.mouse`. */
  client: { x: number; y: number };
  /** Whether a pointer at the centre reaches the shape and not chrome above it. */
  hit: boolean;
}

/** What the canvas offers at the moment: focus, context pad, open text fields. */
export interface CanvasStateFacts {
  /** The focus is inside `.djs-container` (the `<svg>` or a label editor). */
  focusInCanvas: boolean;
  focused: string;
  /** Visible entries of a diagram-js context pad. */
  contextPadEntries: string[];
  /** Visible text fields inside `.djs-container` (a label editor), the kit's stand-ins aside. */
  textFields: string[];
}

/** Where the typing goes and what the canvas shows, read around each step of the `labelEditor` case. */
export interface LabelEditorFacts {
  /** The focus is in a text field: an input, a textarea or editable text. */
  editing: boolean;
  /** The focused element, `<body>` when nothing has the focus. */
  focused: string;
  /** What the focused text field holds (`value`, or the text of editable text); empty outside one. */
  text: string;
  /** The canvas's view, the matrix of the diagram-js viewport layer; `null` without a canvas. */
  view: string | null;
}

/** A stacking context directly in the canvas container's own, above the guide's limit. */
export interface CanvasLayerFacts {
  /** The element that carries the layer (its outermost stacking context below `.djs-container`). */
  description: string;
  /** Its `z-index` in `.djs-container`'s stacking context; `auto` counts as 0. */
  zIndex: number;
}

export interface CanvasLayersFacts {
  /** The palette's `z-index`; `null` without a palette. */
  palette: number | null;
  /** Every visible layer above `limit` other than the palette. */
  layers: CanvasLayerFacts[];
}

/** A diagram-js element a pointer can select: a shape at its centre, a connection on its line. */
export interface SelectableFacts {
  id: string;
  kind: "shape" | "connection";
  selected: boolean;
  /** Viewport coordinates where a click reaches the element, for `page.mouse`. */
  client: { x: number; y: number };
}

/** A visible entry of the open context pad. */
export interface ContextPadEntryFacts {
  /** `data-action` of the entry. */
  action: string;
  /** Viewport coordinates of the centre, for `page.mouse`. */
  client: { x: number; y: number };
}
