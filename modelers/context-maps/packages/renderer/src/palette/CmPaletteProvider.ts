import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Create from "diagram-js/lib/features/create/Create";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type LassoTool from "diagram-js/lib/features/lasso-tool/LassoTool";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type {
  PaletteEntries,
  default as PaletteProvider,
} from "diagram-js/lib/features/palette/PaletteProvider";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type ToolManager from "diagram-js/lib/features/tool-manager/ToolManager";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import type { FreeArea } from "@miragon/modeler-api";
import { ALL_SUBDOMAIN_SPECS } from "@miragon/context-maps-schema-model";
import { contextIconSvg } from "../draw/index.js";
import { LucideIcon } from "../draw/index.js";
import type { CmLabelEditing } from "../label-editing/index.js";
import type { CmElementFactory } from "../model/index.js";
import { isCmContext, type CmContext } from "../model/index.js";
import type { CmReadOnly } from "../read-only/index.js";
import { isKeyboardClick } from "@miragon/modeler-diagram-js";
import { CanvasFocus } from "../keyboard/index.js";
import { CmFreeArea } from "./freeArea.js";

/** diagram-js highlights tools only inside the group named exactly `tools`. */
const GROUP_TOOLS = "tools";
const GROUP_CONTEXTS = "cm-1-contexts";

const LASSO_TOOL = "lasso";
const LASSO_SELECTION = "lasso.selection";

/** Guide §5.5: a keyboard-created element lands this far down-right of one already centred there. */
const KEYBOARD_CREATE_OFFSET = 24;

export interface CmPaletteConfig {
  /**
   * The part of the canvas no chrome covers (`@miragon/modeler-api` 1.2), as the host passed it:
   * its insets in px from the container's edges (the modeler shell's `shell.fitInsets()`) or its
   * centre in diagram coordinates (the shell's `viewport.freeRectCenter()`). Without insets, the
   * room the renderer's own palette needs.
   */
  freeArea?: FreeArea | undefined;
}

/**
 * The tool palette: the lasso, then the three subdomain types. Enter or Space on an entry (a click
 * with `detail === 0`) places the context in the free rectangle's centre with its name editor open
 * (guide §5.5); a pointer hands the focus to the canvas (guide §5.8).
 */
export default class CmPaletteProvider implements PaletteProvider {
  static $inject = [
    "palette",
    "create",
    "lassoTool",
    "cmElementFactory",
    "canvas",
    "modeling",
    "selection",
    "elementRegistry",
    "cmLabelEditing",
    "cmReadOnly",
    "config.cmPalette",
    "eventBus",
    "dragging",
    "toolManager",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    palette: Palette,
    private readonly create: Create,
    private readonly lassoTool: LassoTool,
    private readonly factory: CmElementFactory,
    private readonly canvas: Canvas,
    private readonly modeling: Modeling,
    private readonly selection: Selection,
    private readonly elementRegistry: ElementRegistry,
    private readonly labelEditing: CmLabelEditing,
    private readonly readOnly: Pick<CmReadOnly, "isReadOnly">,
    private readonly config: CmPaletteConfig | undefined,
    eventBus: EventBus,
    private readonly dragging: Dragging,
    toolManager: ToolManager,
  ) {
    // diagram-js releases a tool on a cancel only after the pointer moved, so a waiting lasso stayed pressed.
    eventBus.on(`${LASSO_SELECTION}.cleanup`, () => {
      if (toolManager.isActive(LASSO_TOOL)) toolManager.setActive(null);
    });
    palette.registerProvider(this);
  }

  getPaletteEntries(): PaletteEntries {
    const entries: PaletteEntries = {};

    // The tool manager's highlight finds only keys ending in `-tool`.
    entries["lasso-tool"] = {
      group: GROUP_TOOLS,
      title: "Lasso",
      html: CmPaletteProvider.#entryHtml(
        new LucideIcon("square-dashed-mouse-pointer").tool(),
        false,
      ),
      action: {
        click: (event: Event) => {
          // A pointer's press has already ended the waiting drag, so its click arms the lasso again.
          if (isKeyboardClick(event) && this.dragging.context()?.prefix === LASSO_SELECTION) {
            this.dragging.cancel(false);
            return;
          }
          this.lassoTool.activateSelection(event as MouseEvent);
          new CanvasFocus(this.canvas).afterEntry(event);
        },
      },
    };

    for (const spec of ALL_SUBDOMAIN_SPECS) {
      const start = (event: Event) => {
        const shape = this.factory.createNewContext(spec.type, spec.label);
        if (isKeyboardClick(event)) {
          this.placeInFreeRect(shape);
          return;
        }
        this.create.start(event as MouseEvent, shape as unknown as Element);
        new CanvasFocus(this.canvas).afterEntry(event);
      };
      entries[`context.${spec.type}`] = {
        group: GROUP_CONTEXTS,
        title: CmPaletteProvider.#sentenceCase(spec.label),
        html: CmPaletteProvider.#entryHtml(contextIconSvg(spec.type), true),
        action: { dragstart: start, click: start },
      };
    }

    return entries;
  }

  /** A create that follows the pointer never ends without one, so the key places it at once. */
  private placeInFreeRect(shape: CmContext): void {
    if (this.readOnly.isReadOnly()) return;
    const named = this.config?.freeArea?.center?.();
    const centre = named ? { x: named.x, y: named.y } : this.freeAreaCentre();
    const taken = (point: Point): boolean =>
      this.elementRegistry
        .filter((element) => isCmContext(element))
        .some((element) => {
          const box = element as unknown as { x: number; y: number; width: number; height: number };
          return (
            Math.abs(box.x + box.width / 2 - point.x) < 1 &&
            Math.abs(box.y + box.height / 2 - point.y) < 1
          );
        });
    while (taken(centre)) {
      centre.x += KEYBOARD_CREATE_OFFSET;
      centre.y += KEYBOARD_CREATE_OFFSET;
    }
    const created = this.modeling.createShape(
      shape as unknown as Shape,
      centre,
      this.canvas.getRootElement() as Shape,
    );
    this.selection.select(created);
    this.canvas.focus();
    this.labelEditing.activate(created as unknown as CmContext);
  }

  private freeAreaCentre(): Point {
    return new CmFreeArea(this.config?.freeArea).centre(this.canvas);
  }

  static #entryHtml(icon: string, draggable: boolean): string {
    const drag = draggable ? ` draggable="true"` : "";
    return `<div class="entry cm-palette-entry"${drag}>${icon}</div>`;
  }

  /** "Supporting Subdomain" → "Supporting subdomain": tooltips are in sentence case (guide §5.6). */
  static #sentenceCase(label: string): string {
    return label.charAt(0) + label.slice(1).toLowerCase();
  }
}
