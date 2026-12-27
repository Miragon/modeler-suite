import type { Box, ElementId } from "@miragon/c4-schema-model";
import type { ClusterKey, ClusterTree } from "./clusters.js";
import { Rect } from "./geometry.js";

/** Structurizr's 60 px padding × 8/15 (SPEC 4.3). */
export const FRAME_PADDING = 32;
export const CAPTION_BAND = 40;
export const EMPTY_BOUNDARY_SIZE = { width: 320, height: 200 } as const;

export interface Frame {
  /** What the frame is drawn around, before the padding; undefined for a leaf boundary. */
  readonly content: Box | undefined;
  readonly frame: Box;
}

export class Frames {
  constructor(private readonly tree: ClusterTree) {}

  /**
   * Derived on every render, never stored: the members' union plus the padding and the caption band,
   * nested frames around inner ones. A leaf boundary is the box placed for its key.
   */
  derive(boxes: ReadonlyMap<string, Box>): Map<ClusterKey, Frame> {
    const frames = new Map<ClusterKey, Frame>();
    for (const key of this.tree.bottomUp) {
      const cluster = this.tree.clusters.get(key);
      if (!cluster?.present) continue;
      if (cluster.leaf) {
        const box = boxes.get(key);
        if (box) frames.set(key, { content: undefined, frame: box });
        continue;
      }
      const content = Rect.unionOf([
        ...cluster.members.map((id) => boxes.get(id)),
        ...cluster.elements.map((id) => boxes.get(id)),
        ...cluster.children.map((child) => frames.get(child)?.frame),
      ]);
      if (content)
        frames.set(key, { content, frame: new Rect(content).outset(FRAME_PADDING, CAPTION_BAND) });
    }
    return frames;
  }

  /** The elements a frame holds at any depth. */
  framedElements(key: ClusterKey): Set<ElementId> {
    const framed = new Set<ElementId>();
    const pending = [key];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const cluster = this.tree.clusters.get(next);
      if (!cluster) continue;
      for (const id of cluster.elements) framed.add(id);
      pending.push(...cluster.children);
    }
    return framed;
  }
}
