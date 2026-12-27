import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Create from "diagram-js/lib/features/create/Create";
import type HandTool from "diagram-js/lib/features/hand-tool/HandTool";
import type LassoTool from "diagram-js/lib/features/lasso-tool/LassoTool";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type BasePaletteProvider from "diagram-js/lib/features/palette/PaletteProvider";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import type { FreeArea } from "@miragon/modeler-api";
import { CanvasFreeArea, isKeyboardClick } from "@miragon/modeler-diagram-js";
import type { Injector } from "didi";
import { ICONS } from "../draw/index.js";
import type { StickyShape } from "../model/index.js";
import type { StickyFactory } from "../model/index.js";
import type { LabelEditing } from "../label-editing/index.js";

export interface PaletteConfig {
  /** Enter or Space on a creating entry places the element in its centre (guide §5.5). */
  freeArea?: FreeArea | undefined;
}

interface PaletteEntry {
  group: string;
  html: string;
  title: string;
  shortcut?: string;
  action: Record<string, (event: Event) => void>;
}

/** After diagram-js's Create ran the create command on `create.end`. */
const AFTER_CREATE = 250;

interface EditLock {
  isReadOnly(): boolean;
}

/**
 * Tools first (Lasso, Hand: the two a read-only canvas keeps), then the creating entries. Tool
 * keys end in `-tool` in the group `tools`, so the shell marks the armed tool; titles and
 * shortcuts are separate fields, so the chrome tooltip shows the key as a chip.
 */
export default class PaletteProvider {
  static $inject = [
    "palette",
    "create",
    "stickyFactory",
    "handTool",
    "lassoTool",
    "canvas",
    "modeling",
    "selection",
    "injector",
    "config.palette",
  ];

  readonly #freeArea: CanvasFreeArea;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    palette: Palette,
    private readonly create: Create,
    private readonly factory: StickyFactory,
    private readonly handTool: HandTool,
    private readonly lassoTool: LassoTool,
    private readonly canvas: Canvas,
    private readonly modeling: Modeling,
    private readonly selection: Selection,
    private readonly injector: Injector,
    config: PaletteConfig | undefined,
  ) {
    this.#freeArea = new CanvasFreeArea(config?.freeArea);
    palette.registerProvider(this as unknown as BasePaletteProvider);
  }

  getPaletteEntries(): Record<string, PaletteEntry> {
    const createSticky = (event: Event) => {
      if (this.injector.get<EditLock>("readOnly", false)?.isReadOnly()) return;
      const shape = this.factory.createNew();
      if (isKeyboardClick(event)) this.placeInFreeArea(shape);
      else this.createWithPointer(event as MouseEvent, shape);
    };
    return {
      "lasso-tool": {
        group: "tools",
        title: "Lasso",
        shortcut: "L",
        html: PaletteProvider.#entryHtml(ICONS.lassoTool),
        action: { click: (event) => this.lassoTool.activateSelection(event as MouseEvent, false) },
      },
      "hand-tool": {
        group: "tools",
        title: "Hand",
        shortcut: "H",
        html: PaletteProvider.#entryHtml(ICONS.handTool),
        action: { click: (event) => this.handTool.activateHand(event as MouseEvent, false, false) },
      },
      "create.sticky": {
        group: "elements",
        title: "Sticky",
        html: PaletteProvider.#entryHtml(ICONS.createSticky, true),
        action: { click: createSticky, dragstart: createSticky },
      },
    };
  }

  /** The pointer places the sticky; once it is down, its label editor opens, as after "+". */
  private createWithPointer(event: MouseEvent, shape: StickyShape): void {
    const eventBus = this.injector.get<EventBus>("eventBus");
    const onCreated = (created: unknown) => {
      const { canExecute } = (created as { context: { canExecute?: unknown } }).context;
      if (!canExecute) return;
      this.selection.select(shape as Shape);
      this.injector.get<LabelEditing>("labelEditing", false)?.activate(shape);
    };
    eventBus.once("create.end", AFTER_CREATE, onCreated);
    eventBus.once("create.cleanup", () => eventBus.off("create.end", onCreated));
    this.create.start(event, shape as Shape);
  }

  /** diagram-js's create tool never ends without a pointer, so a key places the sticky itself. */
  private placeInFreeArea(shape: StickyShape): void {
    const position = this.#freeArea.centre(this.canvas);
    const created = this.modeling.createShape(
      shape as Shape,
      position,
      this.canvas.getRootElement() as Shape,
    ) as StickyShape;
    this.selection.select(created);
    this.canvas.focus();
    this.injector.get<LabelEditing>("labelEditing", false)?.activate(created);
  }

  /** No native `title`: the chrome's tooltip names the entry from `title` and `shortcut`. */
  static #entryHtml(iconSvg: string, draggable = false): string {
    return `<div class="entry"${draggable ? ' draggable="true"' : ""}>${iconSvg}</div>`;
  }
}
