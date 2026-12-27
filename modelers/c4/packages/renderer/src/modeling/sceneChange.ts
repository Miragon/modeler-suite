import type { IdChange } from "@miragon/c4-dsl";
import type { Box, ElementId } from "@miragon/c4-schema-model";
import type { Scene, SceneElement, SceneRelationship } from "../model/index.js";
import { relationshipCanvasId } from "../model/index.js";
import { Rectangle } from "../geometry/index.js";

/** One change of a view's scene: the scene before it and the scene after it. */
export class SceneChange {
  constructor(
    private readonly before: Scene,
    private readonly after: Scene,
  ) {}

  /**
   * What the change shows differently: the elements and relationships it added, moved, resized,
   * restyled or wrote into, as canvas ids of the scene after it. Side effects drawn on items the
   * change did not touch stay out: a drill badge's count, a label box that moved because its
   * line's end moved.
   */
  changedItems(idChanges: readonly IdChange[]): string[] {
    const { before, after } = this;
    const formerId = new Map(
      idChanges.filter(({ kind }) => kind === "element").map(({ from, to }) => [to, from]),
    );
    const formerKey = new Map(
      idChanges.filter(({ kind }) => kind === "relationship").map(({ from, to }) => [to, from]),
    );
    const elementsBefore = new Map(before.elements.map((element) => [element.id, element]));
    const relationshipsBefore = new Map(
      before.relationships.map((relationship) => [relationship.canvasKey, relationship]),
    );
    const changed: string[] = [];
    for (const element of after.elements) {
      const earlier = elementsBefore.get(formerId.get(element.id) ?? element.id);
      if (!earlier || SceneChange.#elementLook(earlier) !== SceneChange.#elementLook(element))
        changed.push(element.id);
    }
    for (const relationship of after.relationships) {
      const key = relationship.canvasKey;
      const earlier = relationshipsBefore.get(formerKey.get(key) ?? key);
      if (
        !earlier ||
        SceneChange.#relationshipLook(earlier) !== SceneChange.#relationshipLook(relationship)
      ) {
        changed.push(relationshipCanvasId(key));
      }
    }
    return changed;
  }

  /**
   * Whether no boundary or group frame of the scene after reaches an element or a frame that it
   * did not reach before: the layout lets a placed box grow its frames only so far. `appended`
   * holds the new element's identifier in either scene, which its own frames hold in both.
   */
  reachesNothingNew(appended: readonly ElementId[]): boolean {
    const { before, after } = this;
    const framesBefore = SceneChange.#framesOf(before);
    const framesAfter = SceneChange.#framesOf(after);
    for (const [key, frame] of framesAfter) {
      const earlier = framesBefore.get(key);
      if (!earlier) return false;
      const reachedBefore = SceneChange.#reachOf(
        { key, frame: earlier },
        before,
        framesBefore,
        appended,
      );
      for (const reached of SceneChange.#reachOf({ key, frame }, after, framesAfter, appended)) {
        if (!reachedBefore.has(reached)) return false;
      }
    }
    return true;
  }

  static #elementLook(element: SceneElement): string {
    return JSON.stringify([
      element.box,
      element.kind,
      element.shape,
      element.name,
      element.typeLine,
      element.description,
      element.technology,
      element.style,
    ]);
  }

  static #relationshipLook(relationship: SceneRelationship): string {
    return JSON.stringify([
      relationship.sourceId,
      relationship.destinationId,
      relationship.description,
      relationship.technology,
      relationship.implied,
      relationship.style,
      relationship.vertices,
    ]);
  }

  static #framesOf(scene: Scene): Map<string, Box> {
    const frames = new Map<string, Box>();
    for (const boundary of scene.boundaries) frames.set(`boundary ${boundary.id}`, boundary.box);
    for (const group of scene.groups) frames.set(`group ${group.key}`, group.box);
    return frames;
  }

  /** What the frame of `key` reaches in `scene`, of the elements and of its other `frames`. */
  static #reachOf(
    { key, frame }: { readonly key: string; readonly frame: Box },
    scene: Scene,
    frames: ReadonlyMap<string, Box>,
    appended: readonly ElementId[],
  ): Set<string> {
    const reached = new Set<string>();
    for (const [id, box] of scene.boxes) {
      if (!appended.includes(id) && Rectangle.of(frame).overlaps(box)) reached.add(`element ${id}`);
    }
    for (const [other, box] of frames) {
      if (other !== key && Rectangle.of(frame).overlaps(box)) reached.add(other);
    }
    return reached;
  }
}
