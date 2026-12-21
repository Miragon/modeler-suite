import { getMid } from "diagram-js/lib/layout/LayoutUtil";
import type CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import type { ConnectionLike, ShapeLike } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";

interface LayoutHints {
  /**
   * diagram-js may pass a Point (drag anchor) or `false` (end did not move,
   * e.g. MoveHelper's `connectionStart: sourceMoved && anchor`) here.
   */
  connectionStart?: Point | false;
  connectionEnd?: Point | false;
  source?: ShapeLike;
  target?: ShapeLike;
}

/** Crops a relationship's line to the box borders; diagram-js's runs centre to centre. */
export default class CmLayouter {
  static $inject = ["connectionDocking"];

  constructor(private readonly docking: CroppingConnectionDocking) {}

  layoutConnection(connection: ConnectionLike, hints: LayoutHints = {}): Point[] {
    const source = hints.source ?? connection.source;
    const target = hints.target ?? connection.target;
    // diagram-js's move helpers pass stale anchors, so a hint counts only for an end without a shape.
    const start = source ? getMid(source) : hints.connectionStart || undefined;
    const end = target ? getMid(target) : hints.connectionEnd || undefined;

    const provisional: Point[] = [start, end].filter(Boolean) as Point[];
    connection.waypoints = provisional;
    if (source && target && provisional.length === 2) {
      return this.docking.getCroppedWaypoints(connection, source, target);
    }
    return provisional;
  }
}
