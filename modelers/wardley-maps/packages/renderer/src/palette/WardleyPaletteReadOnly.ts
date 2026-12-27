import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { WardleyReadOnly } from "../read-only/index.js";

/** The entries a locked map leaves active (guide §13.5): the lasso changes only the selection. */
const ACTIVE_WHILE_LOCKED: ReadonlySet<string> = new Set(["lasso-tool"]);

/** Ahead of the palette's own handling of the entry, as the shell's veto is. */
const VETO_PRIORITY = 2000;

interface PaletteTriggerEvent {
  entry?: { group?: string };
  event?: Event & { delegateTarget?: EventTarget };
}

/**
 * Refuses the entries of the renderer's own palette that would change the map while the document
 * lock holds, for a host without the Miragon modeler shell, whose palette skin does the same: their
 * click, drag or Enter does nothing from the lock on, the draw tool's too. The lasso stays active
 * (guide §13.5). `WardleyPaletteToolbar` marks the refused entries `aria-disabled` while the lock
 * shows, and `wardley.css` mutes them. A palette any chrome skins (`data-chrome="palette"`) is left
 * to that chrome. Only the document lock counts: explore mode locks the canvas too, but its own
 * toolbar replaces the entries and must stay active.
 */
export default class WardleyPaletteReadOnly {
  static $inject = ["eventBus", "injector"];

  private container: HTMLElement | undefined;

  constructor(
    eventBus: EventBus,
    private readonly injector: Injector,
  ) {
    if (injector.get("modelerShell", false)) return;
    eventBus.on("palette.create", (event: { container: HTMLElement }) => {
      this.container = event.container;
    });
    eventBus.on("palette.trigger", VETO_PRIORITY, (event: PaletteTriggerEvent) =>
      this.vetoes(event) ? this.refuse(event) : undefined,
    );
  }

  /** Whether `entry` does nothing while the document lock holds, read from its element. */
  isDisabled(entry: Element): boolean {
    return (
      this.ownsPalette() &&
      WardleyReadOnly.isLockedIn(this.injector, "document") &&
      WardleyPaletteReadOnly.#refusedWhileLocked(entry)
    );
  }

  private ownsPalette(): boolean {
    const container = this.container;
    return !!container && container.getAttribute("data-chrome") !== "palette";
  }

  // A trigger without an entry element in this palette (a host's `triggerEntry`) passes only for
  // the tools, whose draw tool refuses the lock by itself.
  private vetoes({ entry, event }: PaletteTriggerEvent): boolean {
    if (!this.ownsPalette() || !WardleyReadOnly.isLockedIn(this.injector, "document")) return false;
    const target = event?.delegateTarget ?? event?.target;
    const element =
      target instanceof Element ? target.closest<HTMLElement>(".entry[data-action]") : null;
    if (element && this.container!.contains(element)) return this.isDisabled(element);
    return entry?.group !== "tools";
  }

  private refuse({ event }: PaletteTriggerEvent): false {
    // A refused dragstart would otherwise still start the browser's own drag of the entry.
    event?.preventDefault();
    return false;
  }

  static #refusedWhileLocked(entry: Element): boolean {
    return !ACTIVE_WHILE_LOCKED.has(entry.getAttribute("data-action") ?? "");
  }
}
