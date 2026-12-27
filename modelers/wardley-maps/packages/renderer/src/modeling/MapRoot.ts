import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Root } from "diagram-js/lib/model/Types";
import type { MapConfig } from "@miragon/wardley-schema-model";
import type { EvolutionGrid } from "../draw/index.js";
import { ROOT_ID, type RootBusinessObject } from "../io/index.js";

export type WardleyRoot = Root & { businessObject?: RootBusinessObject };

/**
 * Config fields a `wardley.config.update` may change; `undefined` removes the field. The size is
 * excluded on purpose: it needs the re-projection of `wardley.map.resize`.
 */
export type MapConfigUpdate = {
  -readonly [Key in Exclude<keyof MapConfig, "size">]?: MapConfig[Key] | undefined;
};

/** The imported Wardley root of a canvas, whose business object holds the map's config. */
export class MapRoot {
  constructor(private readonly canvas: Pick<Canvas, "getRootElements">) {}

  /**
   * The imported Wardley root, or undefined before the first import. Unlike
   * `canvas.getRootElement()` this never creates diagram-js's implicit root, which the next
   * import's `clear()` would remove and so break `setRootElement`.
   */
  element(): WardleyRoot | undefined {
    return this.canvas.getRootElements().find((root) => root.id === ROOT_ID) as
      WardleyRoot | undefined;
  }

  /**
   * Writes `update` into the root's config (`undefined` removes a field; `size` is left alone, it
   * needs the re-projection of `wardley.map.resize`), redraws the axes and fires
   * `wardley.config.changed`. Returns the previous values of exactly the written fields. Used by
   * the undoable command and the viewers' direct path alike.
   */
  updateConfig(
    update: MapConfigUpdate,
    grid: EvolutionGrid,
    eventBus: EventBus,
    options: { transient?: boolean } = {},
  ): MapConfigUpdate {
    const businessObject = this.element()?.businessObject;
    if (!businessObject) return {};
    const previous: Record<string, unknown> = {};
    const config: Record<string, unknown> = { ...businessObject.config };
    for (const [key, value] of Object.entries(update)) {
      if (key === "size") continue;
      previous[key] = config[key];
      if (value === undefined) delete config[key];
      else config[key] = value;
    }
    this.replace({ ...businessObject, config: config as unknown as MapConfig }, grid);
    this.announceConfig(eventBus, options);
    return previous as MapConfigUpdate;
  }

  /**
   * Puts `businessObject` on the root and redraws the axes for its config; false before the first
   * import. The one place the root's business object changes after the import: a caller that
   * places the shapes anew on the new axes calls `announceConfig` once they stand.
   */
  replace(businessObject: RootBusinessObject, grid: EvolutionGrid): boolean {
    const root = this.element();
    if (!root) return false;
    root.businessObject = businessObject;
    grid.configure(businessObject.config);
    grid.render();
    return true;
  }

  /** Fires `wardley.config.changed` for the root's config; `transient` marks a live preview. */
  announceConfig(eventBus: EventBus, options: { transient?: boolean } = {}): void {
    const config = this.element()?.businessObject?.config;
    if (!config) return;
    eventBus.fire("wardley.config.changed", {
      config,
      ...(options.transient ? { transient: true } : {}),
    });
  }
}
