import BaseLayouter from "diagram-js/lib/layout/BaseLayouter";
import type CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import { getMid } from "diagram-js/lib/layout/LayoutUtil";
import {
  connectPoints,
  connectRectangles,
  withoutRedundantPoints,
} from "diagram-js/lib/layout/ManhattanLayout";
import type { Connection, Shape } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import { notchDepth } from "../draw/index.js";

/** Horizontal distance of the column trunk from the leftmost sub-step. */
const TRUNK_MARGIN = 25;

/** Minimum gap between the center exit and the leftmost sub-step for a kink-free column. */
export const TRUNK_CLEARANCE = 10;

/** Minimum stub length below the parent before the bus/trunk elbow. */
const BUS_MIN_STUB = 10;

/** Keeps the drop-span boundary away from the parent's corners/point. */
const EXIT_MARGIN = 10;

export interface VcLayoutHints {
  source?: Shape;
  target?: Shape;
  connectionStart?: Point;
  connectionEnd?: Point;
  waypoints?: Point[];
}

/**
 * Connection routing: a sequence is a straight line that keeps the user's bendpoints, a hierarchy
 * is always re-routed orthogonally (the ARIS cascade). Both are cropped at the shape's contour.
 */
export default class VcLayouter extends BaseLayouter {
  static $inject = ["connectionDocking"];

  constructor(private readonly connectionDocking: CroppingConnectionDocking) {
    super();
  }

  override layoutConnection(connection: Connection, hints: VcLayoutHints = {}): Point[] {
    const source = hints.source ?? (connection.source as Shape | undefined);
    const target = hints.target ?? (connection.target as Shape | undefined);
    if (!source || !target) {
      return connection.waypoints?.map((point) => ({ x: point.x, y: point.y })) ?? [];
    }

    const waypoints = VcLayouter.isHierarchy(connection)
      ? this.hierarchyWaypoints(source, target, hints)
      : this.sequenceWaypoints(connection, source, target, hints);

    const stub = { ...connection, source, target, waypoints } as Connection;
    let result = waypoints;
    try {
      result = this.connectionDocking.getCroppedWaypoints(stub, source, target);
    } catch {
      // The uncropped waypoints stay.
    }

    // A NaN waypoint (from zero-size old bounds in diagram-js's AttachUtil) makes every handle
    // render throw, so it never reaches the model.
    if (!VcLayouter.allFinite(result)) {
      const fallback = [getMid(source), getMid(target)];
      return VcLayouter.allFinite(fallback) ? fallback : [];
    }
    return result;
  }

  /**
   * Straight line between the shape mids, cropped to the contours. The anchor hints of a move are
   * ignored: one can land in the chevron's notch, where cropping finds no intersection.
   */
  private sequenceWaypoints(
    connection: Connection,
    source: Shape,
    target: Shape,
    hints: VcLayoutHints,
  ): Point[] {
    const interior = (hints.waypoints ?? connection.waypoints ?? [])
      .slice(1, -1)
      .map((point) => ({ x: point.x, y: point.y }));
    return [getMid(source), ...interior, getMid(target)];
  }

  /**
   * Every hierarchy edge exits the parent at its bottom centre. A row of sub-steps gets a bus and a
   * drop into each top; a column (the ARIS rake, the default) a trunk left of the children and an
   * arm into each left notch.
   */
  private hierarchyWaypoints(source: Shape, target: Shape, _hints: VcLayoutHints): Point[] {
    const sourceMid = getMid(source);
    const targetMid = getMid(target);

    if (target.y >= source.y + source.height) {
      const children = VcLayouter.hierarchyChildren(source);
      const group = children.length ? children : [target];

      if (VcLayouter.isRowArrangement(group, source)) {
        return withoutRedundantPoints(connectPoints(sourceMid, targetMid, "v:v"));
      }

      const bottom = source.y + source.height;
      const topmost = Math.min(...group.map((child) => child.y));
      const busY = Math.max(bottom + BUS_MIN_STUB, (bottom + topmost) / 2);
      const minChildX = Math.min(...group.map((child) => child.x));
      const trunkX =
        sourceMid.x <= minChildX - TRUNK_CLEARANCE ? sourceMid.x : minChildX - TRUNK_MARGIN;
      return withoutRedundantPoints([
        sourceMid,
        { x: sourceMid.x, y: busY },
        { x: trunkX, y: busY },
        { x: trunkX, y: targetMid.y },
        targetMid,
      ]);
    }

    return withoutRedundantPoints(
      connectRectangles(source, target, sourceMid, targetMid, { preferredLayouts: ["v:v"] }),
    );
  }

  /** The x range of the parent's bottom edge where a hierarchy edge drops straight down. */
  private static hierarchyDropSpan(source: Shape): { min: number; max: number } {
    return {
      min: source.x + EXIT_MARGIN,
      max: source.x + source.width - notchDepth(source.width, source.height) - EXIT_MARGIN,
    };
  }

  /** All sub-steps connected to the given step via hierarchy edges. */
  static hierarchyChildren(source: Shape): Shape[] {
    return (source.outgoing ?? [])
      .filter((connection) => VcLayouter.isHierarchy(connection))
      .map((connection) => connection.target as Shape)
      .filter((target): target is Shape => !!target);
  }

  /**
   * A row: children with aligned tops, or one child inside the parent's drop span. Routing and
   * auto-placement share it, so they agree.
   */
  static isRowArrangement(children: Shape[], source: Shape): boolean {
    if (!children.length) {
      return false;
    }
    if (children.length >= 2) {
      const tops = children.map((child) => child.y);
      return Math.max(...tops) - Math.min(...tops) <= ROW_TOLERANCE_Y;
    }
    const child = children[0]!;
    const centerX = child.x + child.width / 2;
    const span = VcLayouter.hierarchyDropSpan(source);
    return centerX >= span.min && centerX <= span.max;
  }

  private static isHierarchy(connection: Connection): boolean {
    return (connection as { vcType?: string }).vcType === "hierarchy";
  }

  private static allFinite(points: Point[]): boolean {
    return points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  }
}

/** Row detection tolerance for "aligned tops". */
const ROW_TOLERANCE_Y = 10;
