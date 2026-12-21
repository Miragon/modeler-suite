import type { Box, ElementId, ViewMembers } from "@miragon/c4-schema-model";
import { Clusters } from "./clusters.js";
import { Frames } from "./frames.js";
import { Rect } from "./geometry.js";

export interface ViewFrame {
  readonly box: Box;
  /** The view's elements outside the frame whose boxes the frame overlaps, in view order. */
  readonly intruders: readonly ElementId[];
}

export interface ViewFrames {
  readonly boundaries: ReadonlyMap<ElementId, ViewFrame>;
  /** By `groupKey(scopeId, path)`, as in `ViewGeometry.groups`. */
  readonly groups: ReadonlyMap<string, ViewFrame>;
}

/**
 * The frames `layoutView` would derive around `boxes`, without laying anything out (SPEC 4.3): the
 * live picture of a drag, cheap enough for every pointer move. A boundary that frames nothing drawn
 * keeps its box from `leafBoundaries`.
 */
export function viewFrames(
  members: ViewMembers,
  boxes: ReadonlyMap<ElementId, Box>,
  leafBoundaries: ReadonlyMap<ElementId, Box> = new Map(),
): ViewFrames {
  const tree = new Clusters(members).tree();
  const input = new Map<string, Box>(boxes);
  for (const cluster of tree.clusters.values()) {
    const leafBox = cluster.leaf ? leafBoundaries.get(cluster.frameKey) : undefined;
    if (leafBox) input.set(cluster.key, leafBox);
  }
  const treeFrames = new Frames(tree);
  const frames = treeFrames.derive(input);
  const elements = [...new Set(members.elements)];
  const boundaries = new Map<ElementId, ViewFrame>();
  const groups = new Map<string, ViewFrame>();
  for (const cluster of tree.clusters.values()) {
    const box = frames.get(cluster.key)?.frame;
    if (!box) continue;
    const framed = treeFrames.framedElements(cluster.key);
    const intruders = elements.filter((id) => {
      const element = boxes.get(id);
      return element !== undefined && !framed.has(id) && new Rect(box).overlaps(element);
    });
    (cluster.kind === "boundary" ? boundaries : groups).set(cluster.frameKey, { box, intruders });
  }
  return { boundaries, groups };
}
