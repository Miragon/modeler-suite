/** A connector runs straight between the centres, ignoring anchor hints, so it never drifts. */

import BaseLayouter, { type LayoutConnectionHints } from "diagram-js/lib/layout/BaseLayouter";
import { getMid } from "diagram-js/lib/layout/LayoutUtil";
import type { Connection } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";

export default class TtLayouter extends BaseLayouter {
  override layoutConnection(connection: Connection, hints: LayoutConnectionHints = {}): Point[] {
    const source = hints.source ?? connection.source;
    const target = hints.target ?? connection.target;
    if (!source || !target) return super.layoutConnection(connection, hints);
    return [getMid(source), getMid(target)];
  }
}
