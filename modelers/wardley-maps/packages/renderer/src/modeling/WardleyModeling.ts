import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Canvas from "diagram-js/lib/core/Canvas";
import type {
  DrawingStrokeStyle,
  EvolveOptions,
  LabelOffset,
  MapConfig,
  MapElement,
  MapSize,
  Method,
  Movement,
} from "@miragon/wardley-schema-model";
import { PropertyCommands } from "@miragon/modeler-diagram-js";
import type { WardleyConnection, WardleyShape } from "../model/index.js";
import { NoteBox } from "../draw/index.js";
import { MapRoot, type MapConfigUpdate } from "./MapRoot.js";
import ResizeMapHandler from "./cmd/ResizeMapHandler.js";
import UpdateConfigHandler from "./cmd/UpdateConfigHandler.js";

export const RESIZE_MAP = "wardley.map.resize";
export const UPDATE_CONFIG = "wardley.config.update";

/** Where a drawing's polyline lies: its box, its points inside it and its anchor on the axes. */
export interface DrawingGeometry {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly drawingPoints: readonly { readonly x: number; readonly y: number }[];
  readonly evolution: number;
  readonly visibility: number;
}

/**
 * High-level mutations on Wardley shapes that run through the commandStack (undo/redo, P4). The
 * one writer of an element's properties: the property command stays private, and each intent is a
 * method of its own.
 */
export default class WardleyModeling {
  static $inject = ["commandStack", "canvas"];

  readonly #properties: PropertyCommands;

  constructor(
    private readonly commandStack: CommandStack,
    private readonly canvas: Canvas,
  ) {
    this.#properties = new PropertyCommands(commandStack);
    commandStack.registerHandler(RESIZE_MAP, ResizeMapHandler);
    commandStack.registerHandler(UPDATE_CONFIG, UpdateConfigHandler);
  }

  /**
   * Sets the plot size (`undefined` removes the `size` line) as one undoable step that re-projects
   * the shapes in place. Pass an already normalized size (see `normalizeMapSize`). Does nothing
   * when the config would not change.
   */
  resizeMap(size: MapSize | undefined): void {
    const config = this.currentConfig();
    if (!config || WardleyModeling.#sameSize(config.size, size)) return;
    this.commandStack.execute(RESIZE_MAP, { size });
  }

  /** Changes config fields (title, labels, …) as one undoable step; `undefined` removes a field. */
  updateConfig(properties: MapConfigUpdate): void {
    const config = this.currentConfig();
    if (!config) return;
    const current = config as unknown as Record<string, unknown>;
    const changed = Object.fromEntries(
      Object.entries(properties).filter(
        ([key, value]) => key !== "size" && JSON.stringify(current[key]) !== JSON.stringify(value),
      ),
    ) as MapConfigUpdate;
    if (Object.keys(changed).length === 0) return;
    this.commandStack.execute(UPDATE_CONFIG, { properties: changed });
  }

  private currentConfig(): MapConfig | undefined {
    return new MapRoot(this.canvas).element()?.businessObject?.config;
  }

  #set(element: WardleyShape | WardleyConnection, properties: Record<string, unknown>): void {
    this.#properties.set(element, properties);
  }

  updateLabel(element: WardleyShape, label: string): void {
    // Notes: resize the box (and thus the move/click hitbox) to the new text, keeping the center.
    if (element.wardleyType === "note") {
      const { width, height } = new NoteBox(label);
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      this.#set(element, {
        wardleyLabel: label,
        width,
        height,
        x: cx - width / 2,
        y: cy - height / 2,
      });
      return;
    }
    this.#set(element, { wardleyLabel: label });
  }

  evolveComponent(element: WardleyShape, targetEvolution: number, opts: EvolveOptions = {}): void {
    const target = WardleyModeling.#clamp01(targetEvolution);
    // Evolution only moves forward (canon) — silently ignore targets left of the current position.
    if (target <= element.evolution) return;
    // Retargeting keeps what the user already gave the evolve line (new name, method, label offset).
    this.#set(element, {
      movement: WardleyModeling.#compact({
        ...element.movement,
        targetEvolution: target,
        ...WardleyModeling.#compact({ newLabel: opts.newLabel, method: opts.method }),
      }),
    });
  }

  clearMovement(element: WardleyShape): void {
    this.#set(element, { movement: undefined });
  }

  toggleInertia(element: WardleyShape): void {
    const dec: Record<string, unknown> = { ...element.decorators };
    if (dec["inertia"]) delete dec["inertia"];
    else dec["inertia"] = true;
    this.#set(element, { decorators: Object.keys(dec).length ? dec : undefined });
  }

  setMethod(element: WardleyShape, method: Method | undefined): void {
    const dec: Record<string, unknown> = { ...element.decorators };
    if (method) dec["method"] = method;
    else delete dec["method"];
    this.#set(element, { decorators: Object.keys(dec).length ? dec : undefined });
  }

  /** Sets market/ecosystem (mutually exclusive) or removes both (`undefined`). */
  setMarketEcosystem(element: WardleyShape, kind: "market" | "ecosystem" | undefined): void {
    const dec: Record<string, unknown> = { ...element.decorators };
    delete dec["market"];
    delete dec["ecosystem"];
    if (kind) dec[kind] = true;
    this.#set(element, { decorators: Object.keys(dec).length ? dec : undefined });
  }

  /** Sets the element color (CSS color/hex) or removes it (`undefined` = default color). */
  setColor(element: WardleyShape, color: string | undefined): void {
    this.#set(element, { color });
  }

  /** Sets or removes (`undefined`) the evolve of a component as it is, label offset included. */
  setMovement(element: WardleyShape, movement: Movement | undefined): void {
    this.#set(element, { movement });
  }

  /** Puts a component into a pipeline, on the pipeline's visibility. */
  joinPipeline(component: WardleyShape, pipelineId: string, visibility: number): void {
    this.#set(component, { pipelineId, visibility });
  }

  /** Takes a component out of its pipeline, at the visibility where it stands. */
  leavePipeline(component: WardleyShape, visibility: number): void {
    this.#set(component, { pipelineId: undefined, visibility });
  }

  /**
   * Moves a name label to `offset` from its slot, or back into its slot (`undefined`). The exporter
   * falls back to the imported element's offset, so a reset clears it there too, or it would come
   * back on the next export.
   */
  setNameLabelOffset(shape: WardleyShape, offset: LabelOffset | undefined): void {
    const properties: Record<string, unknown> = { labelOffset: offset };
    const imported = shape.businessObject as
      (MapElement & { labelOffset?: LabelOffset }) | undefined;
    if (!offset && imported?.labelOffset) {
      const { labelOffset: _clearedOffset, ...rest } = imported;
      properties["businessObject"] = rest;
    }
    this.#set(shape, properties);
  }

  /** Moves the evolve target's name to `offset` from its slot, or back (`undefined`). */
  setMovementLabelOffset(shape: WardleyShape, offset: LabelOffset | undefined): void {
    const movement = shape.movement;
    if (!movement) return;
    const { labelOffset: _previousOffset, ...rest } = movement;
    this.#set(shape, { movement: offset ? { ...rest, labelOffset: offset } : rest });
  }

  /** Lays a drawing's polyline out anew, as one undoable step. */
  reshapeDrawing(shape: WardleyShape, geometry: DrawingGeometry): void {
    this.#set(shape, { ...geometry, drawingPoints: [...geometry.drawingPoints] });
  }

  /** Sets a drawing's line style, or back to solid (`undefined`). */
  setStrokeStyle(shape: WardleyShape, strokeStyle: DrawingStrokeStyle | undefined): void {
    this.#set(shape, { strokeStyle });
  }

  /**
   * Sets (or with `undefined` removes) the link address on the element's businessObject, where
   * the exporter reads it: `urlRef` on a submap, `url` on a component. A palette-created shape has
   * no businessObject yet, so a minimal one is built from the shape.
   */
  setLink(shape: WardleyShape, url: string | undefined): void {
    const key = shape.wardleyType === "submap" ? "urlRef" : "url";
    if (!shape.businessObject) {
      // diagram-js defines `businessObject` as non-deletable, so undo could not restore "absent".
      // A link-less base carries nothing the exporter reads, so attaching it outside the command
      // stack changes no output and lets undo fall back to it instead.
      shape.businessObject = {
        id: shape.id,
        elementType: shape.wardleyType,
        label: shape.wardleyLabel,
        position: { visibility: shape.visibility, evolution: shape.evolution },
      } as MapElement;
    }
    const next: Record<string, unknown> = { ...shape.businessObject };
    if (url) next[key] = url;
    else delete next[key];
    this.#set(shape, { businessObject: next });
  }

  /**
   * Sets (or with an empty text removes) a flow's value or a dependency's annotation, and keeps
   * the businessObject in sync: the exporter prefers it for imported edges.
   */
  setConnectionText(connection: WardleyConnection, text: string): void {
    const isFlow = connection.wardleyType === "flow";
    const textKey = isFlow ? "flowValue" : "label";
    const businessObject = connection.businessObject as Record<string, unknown> | undefined;
    const nextBusinessObject = businessObject ? { ...businessObject } : undefined;
    if (nextBusinessObject) {
      if (text) nextBusinessObject[textKey] = text;
      else delete nextBusinessObject[textKey];
    }
    this.#set(connection, {
      [isFlow ? "flowValue" : "linkLabel"]: text || undefined,
      ...(nextBusinessObject ? { businessObject: nextBusinessObject } : {}),
    });
  }

  static #compact<T extends Record<string, unknown>>(obj: T): T {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
    return out as T;
  }

  static #sameSize(a: MapSize | undefined, b: MapSize | undefined): boolean {
    if (!a || !b) return a === b;
    return a.width === b.width && a.height === b.height;
  }

  static #clamp01(n: number): number {
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }
}
