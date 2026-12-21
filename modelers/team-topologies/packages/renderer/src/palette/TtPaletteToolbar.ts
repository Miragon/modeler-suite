import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { Injector } from "didi";
import { PaletteToolbar } from "@miragon/modeler-diagram-js";
import { CanvasFocus } from "../keyboard/index.js";
import type { TtReadOnly } from "../read-only/index.js";

/**
 * The entries that stay active on a read-only canvas (guide §13.5: Lasso and Hand), as in the
 * modeler shell. Every other entry changes the diagram.
 */
const ACTIVE_WHILE_LOCKED: readonly string[] = ["lasso-tool", "hand-tool"];
const TOOLS_GROUP = "tools";
/** Ahead of every default-priority `palette.trigger` listener, so the lock's veto comes first. */
const TRIGGER_PRIORITY = 2000;

interface PaletteTriggerEvent {
  entry?: { group?: string };
  event?: Event & { delegateTarget?: EventTarget };
}

/**
 * The palette as a toolbar for a host without the shell (guide §5.5). Under the read-only lock only
 * Lasso and Hand act: the provider refuses a create only once it would change the diagram, so a drag
 * from a disabled entry would still start one.
 */
export default class TtPaletteToolbar extends PaletteToolbar {
  static $inject = ["eventBus", "palette", "canvas", "injector"];

  constructor(eventBus: EventBus, palette: Palette, canvas: Canvas, injector: Injector) {
    super(eventBus, palette, canvas, injector, {
      lock: "ttReadOnly",
      activeWhileLocked: ACTIVE_WHILE_LOCKED,
    });
    const lock = injector.get<TtReadOnly | null>("ttReadOnly", false);
    if (!lock || injector.get("modelerShell", false)) return;
    eventBus.on("palette.trigger", TRIGGER_PRIORITY, (event: PaletteTriggerEvent) =>
      TtPaletteToolbar.vetoWhileLocked(lock, canvas, event),
    );
  }

  private static vetoWhileLocked(
    lock: TtReadOnly,
    canvas: Canvas,
    { entry, event: trigger }: PaletteTriggerEvent,
  ): false | undefined {
    const palette = canvas.getContainer().querySelector(":scope > .djs-palette");
    if (!lock.isReadOnly() || !palette || !entry) return undefined;
    if (palette.getAttribute("data-chrome") === "palette") return undefined;
    const target = trigger?.delegateTarget ?? trigger?.target ?? null;
    const element = target instanceof Element ? target.closest(".entry") : null;
    const action =
      element && palette.contains(element) ? element.getAttribute("data-action") : null;
    const vetoed = element
      ? !ACTIVE_WHILE_LOCKED.includes(action ?? "")
      : entry.group !== TOOLS_GROUP;
    if (!vetoed) return undefined;
    if (trigger) {
      // A vetoed dragstart would otherwise still start the browser's native drag of the entry.
      trigger.preventDefault();
      // The entry's action, which hands a pointer's focus to the canvas (guide §5.8), never runs.
      new CanvasFocus(canvas).handBack(trigger);
    }
    return false;
  }
}
