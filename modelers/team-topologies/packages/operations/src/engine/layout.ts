/**
 * What the layout modes of a Team Topology keep (docs/local-designiq-phase-2.md,
 * 3.5), which `layout_model` runs: `repair` (repair.ts), `tidy` (tidy.ts) and
 * `redraw` (redraw.ts).
 *
 * - No mode resizes a team but a platform redraw widens and, in lanes, the lanes it
 *   widens to one width and the teams beside them it fits to the lanes they work with
 *   (lane-drawing.ts). Of the flows of change tidy keeps one that reached over the teams
 *   reaching over them (flow-spans.ts), redraw draws every one exactly from the leftmost
 *   to the rightmost edge of the teams.
 * - After each one every interaction connects the teams it connected, in the
 *   same order, or the mode refuses `pair-broken` naming the first it would part
 *   (parted.ts). In lanes redraw also refuses where a platform would serve other lanes
 *   through the stack over it, and tidy where it would no longer serve one
 *   (served-lanes.ts); in columns both may end such a service, and a note says so.
 * - An annotation goes with what it is on (follow.ts). In lanes a redraw also moves one on
 *   nothing with the lane it stood level with (level-lanes.ts).
 * - `tidy` and `redraw` refuse a topology in which a team is drawn around others
 *   (`grouping`, grouping.ts): both would take the inner teams out.
 * - No mode puts an element outside the engine's bounds (bounds.ts): it refuses
 *   `no-room` instead.
 */

/** the lines of a mode for its report */
export interface LayoutResult {
  readonly format: readonly string[];
  readonly notes: readonly string[];
}
