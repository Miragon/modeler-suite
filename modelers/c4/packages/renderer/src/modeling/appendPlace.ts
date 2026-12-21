import type { Injector } from "didi";
import type { C4Edit, EditContext } from "@miragon/c4-dsl";
import type { Box, ElementId, Point } from "@miragon/c4-schema-model";
import type { DocumentStore } from "../document/index.js";
import type { C4Engine } from "../engine/index.js";
import { Rectangle } from "../geometry/index.js";
import type { Scene } from "../model/index.js";
import type { SceneService } from "../scene/index.js";
import { SceneChange } from "./sceneChange.js";

type CreateElementEdit = Extract<C4Edit, { type: "createElement" }>;

/** Half the layout's 8-unit grid: the most a slot beside a neighbour lies off its axis. */
const OFF_AXIS = 4;

/** Where an appended element ends up. */
class AppendPlace {
  readonly #placed: Box;

  constructor(placed: Box) {
    this.#placed = placed;
  }

  /**
   * The centre of the placed box moved onto the axis of `source` beside which the layout put it: its grid
   * leaves a box up to 4 units off (a person's half height of 108 is not on it), and the line
   * between the two would run slanted. Undefined when it is on the axis already or not beside it.
   */
  centreOnSourceAxis(source: Box): Point | undefined {
    const placed = this.#placed;
    const centre = Rectangle.of(placed).centre();
    const axis = Rectangle.of(source).centre();
    const sharesRow = placed.y < source.y + source.height && source.y < placed.y + placed.height;
    const sharesColumn = placed.x < source.x + source.width && source.x < placed.x + placed.width;
    const offY = axis.y - centre.y;
    const offX = axis.x - centre.x;
    if (sharesRow && offY !== 0 && Math.abs(offY) <= OFF_AXIS) return { x: centre.x, y: axis.y };
    if (sharesColumn && offX !== 0 && Math.abs(offX) <= OFF_AXIS) return { x: axis.x, y: centre.y };
    return undefined;
  }
}

/**
 * Where the view draws what an edit brings into it, from a dry run of the same edit: the modeling
 * pins arrivals there, since a place `placeUnplaced` picks depends on the graph.
 */
export class DryRunPlaces {
  readonly #injector: Injector;
  readonly #editContext: () => EditContext;

  constructor(injector: Injector, editContext: () => EditContext) {
    this.#injector = injector;
    this.#editContext = editContext;
  }

  /**
   * The middle of the box the view draws an unplaced append at, on the source's axis unless that
   * would grow a frame over something it does not hold; undefined when refused.
   */
  centreOnceAppended(edit: CreateElementEdit): Point | undefined {
    const placed = this.#appendDryRun(edit);
    if (!placed) return undefined;
    const centre = Rectangle.of(placed.box).centre();
    const source =
      edit.connectFrom === undefined ? undefined : placed.scene.boxes.get(edit.connectFrom);
    const onAxis = source && new AppendPlace(placed.box).centreOnSourceAxis(source);
    if (!onAxis) return centre;
    const lined = this.#appendDryRun({ ...edit, center: onAxis });
    const keepsFrames =
      lined !== undefined &&
      new SceneChange(placed.scene, lined.scene).reachesNothingNew([placed.id, lined.id]);
    return keepsFrames ? onAxis : centre;
  }

  /** Where the view draws what an edit brings into it; undefined when the edit is refused. */
  boxesOfArrivals(edit: C4Edit): Map<ElementId, Box> | undefined {
    const dryRun = this.#dryRun(edit);
    if (!dryRun) return undefined;
    const shown = this.#scenes().current().boxes;
    const boxes = new Map<ElementId, Box>();
    for (const [id, box] of this.#scenes().ofParse(dryRun.document, dryRun.view).boxes) {
      if (!shown.has(id)) boxes.set(id, box);
    }
    return boxes;
  }

  /** Where the view draws `ids` once they are in it; undefined when the edit is refused. */
  boxesOnceIncluded(ids: readonly ElementId[]): Map<ElementId, Box> | undefined {
    const dryRun = this.#dryRun({ type: "includeInView", ids });
    if (!dryRun) return undefined;
    const drawn = this.#scenes().ofParse(dryRun.document, dryRun.view).boxes;
    const boxes = new Map<ElementId, Box>();
    for (const id of ids) {
      const box = drawn.get(id);
      if (box) boxes.set(id, box);
    }
    return boxes;
  }

  #appendDryRun(
    edit: CreateElementEdit,
  ): { readonly id: ElementId; readonly box: Box; readonly scene: Scene } | undefined {
    const dryRun = this.#dryRun(edit);
    if (!dryRun) return undefined;
    const id = dryRun.created.elements[0];
    if (id === undefined) return undefined;
    const scene = this.#scenes().ofParse(dryRun.document, dryRun.view);
    const box = scene.boxes.get(id);
    return box && { id, box, scene };
  }

  /** The edit's outcome on the current text, unless it is refused or the diagram is read-only. */
  #dryRun(edit: C4Edit) {
    const lock = this.#injector.get<{ isReadOnly(): boolean }>("readOnly", false);
    if (lock?.isReadOnly()) return undefined;
    const state = this.#injector.get<DocumentStore>("c4Document").current();
    const dryRun = this.#injector
      .get<C4Engine>("c4Engine")
      .applyEdit(state.parse, edit, this.#editContext());
    return dryRun.ok ? dryRun : undefined;
  }

  #scenes(): SceneService {
    return this.#injector.get<SceneService>("c4Scene");
  }
}
