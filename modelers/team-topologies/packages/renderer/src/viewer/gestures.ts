/** What diagram-js's dragging service holds while a drag runs (`dragging.context()`). */
export type DragContext = { prefix: string; active?: boolean } | null | undefined;

/** A tool that waits for its next press holds no element, so an import leaves it armed. */
const ARMED_TOOL_PREFIXES: ReadonlySet<string> = new Set(["lasso.selection"]);

/** What diagram-js's dragging service holds, read as a gesture of the contract. */
export class Gesture {
  constructor(private readonly context: DragContext) {}

  isArmedTool(): boolean {
    return !!this.context && ARMED_TOOL_PREFIXES.has(this.context.prefix);
  }

  /**
   * A gesture of contract 1.5: a drag past its threshold (a move, resize, connect or lasso) or a
   * placement whose preview follows the pointer (a palette create, also while the pointer is still
   * on the palette). A press below the threshold and an armed tool are none.
   */
  isUnderway(): boolean {
    return !!this.context && this.context.active === true && !this.isArmedTool();
  }
}
