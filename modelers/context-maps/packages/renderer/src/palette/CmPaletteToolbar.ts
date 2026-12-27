import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { Injector } from "didi";
import { PaletteToolbar } from "@miragon/modeler-diagram-js";
import type { CmReadOnly } from "../read-only/index.js";

/** The entries that stay active under the read-only lock (guide §13.5: Lasso and Hand). */
const ACTIVE_WHILE_LOCKED: readonly string[] = ["lasso-tool", "hand-tool"];
const TOOLS_GROUP = "tools";
/** Ahead of every default-priority `palette.trigger` listener, so the lock's veto comes first. */
const TRIGGER_PRIORITY = 2000;

interface PaletteTriggerEvent {
  entry?: { group?: string };
  event?: Event & { delegateTarget?: EventTarget };
}

/**
 * The palette as a toolbar for a host without the shell (guide §5.5). A disabled entry does nothing
 * under the lock: the provider refuses only once the map would change, after a preview started.
 */
export default class CmPaletteToolbar extends PaletteToolbar {
  static $inject = ["eventBus", "palette", "canvas", "injector"];

  constructor(eventBus: EventBus, palette: Palette, canvas: Canvas, injector: Injector) {
    super(eventBus, palette, canvas, injector, {
      lock: "cmReadOnly",
      activeWhileLocked: ACTIVE_WHILE_LOCKED,
    });
    // The shell's palette skin brings its own veto.
    if (injector.get("modelerShell", false)) return;
    const lock = injector.get<CmReadOnly | null>("cmReadOnly", false);
    if (!lock) return;
    eventBus.on("palette.trigger", TRIGGER_PRIORITY, (event: PaletteTriggerEvent) =>
      lock.isReadOnly() ? CmPaletteToolbar.#vetoUnlessActive(event) : undefined,
    );
  }

  static #vetoUnlessActive(event: PaletteTriggerEvent): false | undefined {
    if (!event.entry) return undefined;
    const target = event.event?.delegateTarget ?? event.event?.target ?? null;
    const element = target instanceof Element ? target.closest(".entry") : null;
    if (element?.closest(".djs-palette")?.getAttribute("data-chrome") === "palette") {
      return undefined;
    }
    const action = element?.getAttribute("data-action") ?? undefined;
    const vetoed = element
      ? action === undefined || !ACTIVE_WHILE_LOCKED.includes(action)
      : event.entry.group !== TOOLS_GROUP;
    if (!vetoed) return undefined;
    // A vetoed dragstart would otherwise still start the browser's native drag of the entry.
    event.event?.preventDefault();
    return false;
  }
}
