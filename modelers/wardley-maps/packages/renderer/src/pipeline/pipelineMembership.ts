import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Rect } from "diagram-js/lib/util/Types";
import { isComponent, isPipeline, type WardleyShape } from "../model/index.js";

interface Point {
  x: number;
  y: number;
}

/** The pipelines of a map and the components that belong to them, read from the element registry. */
export class PipelineMembership {
  constructor(private readonly registry: ElementRegistry) {}

  pipelines(): WardleyShape[] {
    return this.registry.filter((el) => isPipeline(el)) as WardleyShape[];
  }

  membersOf(pipeline: WardleyShape): WardleyShape[] {
    return this.registry.filter(
      (el) => isComponent(el) && el.pipelineId === pipeline.id,
    ) as WardleyShape[];
  }

  /** The OWM anchor: the standalone component written under the pipeline's name. */
  anchorComponentOf(pipeline: WardleyShape): WardleyShape | undefined {
    return this.registry.find(
      (el) =>
        isComponent(el) &&
        el.wardleyLabel === pipeline.wardleyLabel &&
        el.pipelineId !== pipeline.id,
    ) as WardleyShape | undefined;
  }

  /** The pipeline a component anchors (same name, not one of its members). */
  pipelineAnchoredBy(component: WardleyShape): WardleyShape | undefined {
    if (!isComponent(component)) return undefined;
    return this.pipelines().find(
      (pipeline) =>
        pipeline.wardleyLabel === component.wardleyLabel && component.pipelineId !== pipeline.id,
    );
  }

  /** Everything that moves together with a pipeline box: its members and its anchor component. */
  followersOf(pipeline: WardleyShape): WardleyShape[] {
    const anchor = this.anchorComponentOf(pipeline);
    return [...this.membersOf(pipeline), ...(anchor ? [anchor] : [])];
  }

  /**
   * The pipeline a component would join when its centre sits at `point`. The pipeline it anchors is
   * never a candidate, and its current pipeline wins over overlapping boxes.
   */
  pipelineAt(
    component: WardleyShape,
    point: Point,
    excluded: ReadonlySet<unknown> = new Set(),
  ): WardleyShape | undefined {
    const candidates = this.pipelines().filter(
      (pipeline) =>
        !excluded.has(pipeline) &&
        pipeline.wardleyLabel !== component.wardleyLabel &&
        PipelineMembership.#contains(pipeline, point),
    );
    return candidates.find((pipeline) => pipeline.id === component.pipelineId) ?? candidates[0];
  }

  /** The centre of a shape, or of any box. */
  static centerOf(box: Rect): Point {
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  static #contains(pipeline: WardleyShape, point: Point): boolean {
    return (
      point.x >= pipeline.x &&
      point.x <= pipeline.x + pipeline.width &&
      point.y >= pipeline.y &&
      point.y <= pipeline.y + pipeline.height
    );
  }
}
