import {
  LEGAL_LINE_HEIGHT,
  SHELL,
  decideTopRow,
  fitInsets,
  legalLineHeight,
  toastStackBottom,
  zoomRowRaised,
  type BottomObstacle,
  type FitLayout,
  type Insets,
  type PaletteRow,
  type ShellHost,
  type Size,
} from "../core/index.js";
import { ElementBox } from "./element-box.js";
import type { ShellToaster } from "./feedback/toaster.js";
import type { ShellEmptyHint } from "./hint.js";
import type { ShellInspector } from "./inspector.js";
import type { Ledger } from "./ledger.js";
import type { ShellLegend } from "./legend.js";
import type { ShellProblemsPill } from "./problems-pill.js";
import type { WebLegalLine } from "./web/legal.js";
import type { WebPrimaryAction } from "./web/primary.js";
import type { ShellZoomPanel } from "./zoom-panel.js";

/** The parts of a mounted shell whose place and size the layout reads or decides. */
export interface ShellLayoutContext {
  readonly root: HTMLElement;
  readonly host: ShellHost;
  readonly ledger: Ledger;
  readonly menuTrigger: HTMLElement;
  readonly zoomPanel: ShellZoomPanel;
  readonly primary: WebPrimaryAction | undefined;
  readonly pill: ShellProblemsPill | undefined;
  readonly legend: ShellLegend | undefined;
  readonly inspector: ShellInspector | undefined;
  readonly hint: ShellEmptyHint | undefined;
  readonly legal: WebLegalLine | undefined;
  readonly toaster: ShellToaster | undefined;
  /** The registered palette's element, while one is registered. */
  paletteElement(): HTMLElement | undefined;
  /** Writes a `data-*` state on the root while the shell is mounted. */
  setState(name: string, value: string | null): void;
}

/** The legal line's height on the root, which the stack above it (pill, legend, zoom row) adds. */
const LEGAL_HEIGHT_PROPERTY = "--modeler-shell-legal-height";

/**
 * The rows of a mounted shell (guide §5.9): where the palette and the zoom panel stand, whether
 * the primary action shows its label, where the toast stack sits and the insets a fit keeps free.
 */
export class ShellLayout {
  #paletteRow: PaletteRow = "top";
  /** Web: the zoom panel stands above the legal line (`data-zoom-row="raised"`). */
  #zoomRaised = false;
  /** Web: the legal line's measured height, more than one line where a narrow container wraps it. */
  #legalHeight = LEGAL_LINE_HEIGHT;

  constructor(private readonly context: ShellLayoutContext) {
    const { legal, ledger, root } = context;
    if (legal) ledger.defer(() => root.style.removeProperty(LEGAL_HEIGHT_PROPERTY));
  }

  /** The element's box relative to the root while it is rendered and visible, else `undefined`. */
  #visibleBoxOf(element: HTMLElement | undefined) {
    if (!element || element.hidden || !element.isConnected) return undefined;
    if (
      typeof element.checkVisibility === "function" &&
      !element.checkVisibility({ visibilityProperty: true })
    )
      return undefined;
    const box = new ElementBox(element).relativeTo(this.context.root);
    return box.width > 0 && box.height > 0 ? box : undefined;
  }

  #containerSize(): Size {
    const { root } = this.context;
    return { width: root.clientWidth, height: root.clientHeight };
  }

  #menuRight(): number {
    const box = new ElementBox(this.context.menuTrigger).relativeTo(this.context.root);
    return box.width > 0 ? box.x + box.width : SHELL.edge + SHELL.row;
  }

  /** The palette's intrinsic border-box width: it does not shrink once the second row clips it. */
  #paletteWidth(): number {
    const element = this.context.paletteElement();
    return element ? element.offsetWidth - element.clientWidth + element.scrollWidth : 0;
  }

  fitInsets(): Insets {
    const { host, pill, legend, inspector, root } = this.context;
    const container = this.#containerSize();
    const layout: FitLayout = {
      container,
      host,
      paletteRow: this.#paletteRow,
      problemsVisible: pill?.isShown() ?? false,
    };
    if (host === "web") {
      layout.zoomRaised = this.#zoomRaised;
      layout.legalHeight = this.#legalHeight;
    }
    if (legend?.isOpen()) layout.legendWidth = legend.element.getBoundingClientRect().width;
    if (inspector?.isOpen()) {
      layout.inspector =
        container.width > SHELL.narrow
          ? {}
          : { sheetTop: new ElementBox(inspector.element).relativeTo(root).y };
    }
    return fitInsets(layout);
  }

  placeHint(): void {
    const { hint } = this.context;
    if (hint?.isShown()) hint.place(this.fitInsets());
  }

  update(): void {
    const { ledger, primary, setState } = this.context;
    if (ledger.isClosed) return;
    const size = this.#containerSize();
    // A hidden tab may report 0 × 0; it neither measures nor decides anything then (guide §5.9).
    if (size.width === 0 || size.height === 0) return;
    const topRow = decideTopRow({
      containerWidth: size.width,
      paletteWidth: this.#paletteWidth(),
      menuRight: this.#menuRight(),
      primary: primary?.widths(),
    });
    this.#paletteRow = topRow.paletteRow;
    setState("data-palette", this.#paletteRow);
    if (primary) {
      const collapsed = topRow.primaryLabel === "collapsed";
      primary.setCollapsed(collapsed);
      setState("data-primary", collapsed ? "collapsed" : null);
    }
    this.updateBottomRow();
    this.placeHint();
  }

  /** Web: the raised zoom row (legal line) and the toast stack's bottom, from what is visible. */
  updateBottomRow(): void {
    if (this.context.ledger.isClosed) return;
    const size = this.#containerSize();
    if (size.width === 0 || size.height === 0) return;
    this.#updateZoomRow(size);
    this.#updateToastBottom(size);
  }

  #updateZoomRow(size: Size): void {
    const { legal, root, zoomPanel, setState } = this.context;
    if (!legal) return;
    const legalBox = this.#visibleBoxOf(legal.element);
    const height = legalLineHeight(legalBox?.height);
    if (height !== this.#legalHeight || !root.style.getPropertyValue(LEGAL_HEIGHT_PROPERTY)) {
      this.#legalHeight = height;
      root.style.setProperty(LEGAL_HEIGHT_PROPERTY, `${height}px`);
    }
    this.#zoomRaised = zoomRowRaised({
      containerWidth: size.width,
      legalRight: legalBox && legalBox.x + legalBox.width,
      zoomWidth: this.#visibleBoxOf(zoomPanel.element)?.width,
    });
    setState("data-zoom-row", this.#zoomRaised ? "raised" : null);
  }

  #updateToastBottom(size: Size): void {
    const { toaster, zoomPanel, legal, pill } = this.context;
    if (!toaster) return;
    const obstacles = [zoomPanel.element, legal?.element, pill?.element].flatMap(
      (element): BottomObstacle[] => {
        const box = this.#visibleBoxOf(element);
        return box ? [{ left: box.x, right: box.x + box.width, top: size.height - box.y }] : [];
      },
    );
    toaster.setBottom(
      toastStackBottom({
        containerWidth: size.width,
        obstacles,
        cardWidth: toaster.widestCard(),
      }),
    );
  }
}
