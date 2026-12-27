import type { C4DialogModeler } from "../navigation/index.js";

/** What the inspector's content and actions read of the inspector that shows them. */
export interface InspectorContext {
  readonly modeler: C4DialogModeler;
  /** The panel the inspector draws in. */
  readonly panel: HTMLElement;
  /** VS Code: "Defined on line N" reveals the text. Without it, the line is not offered. */
  readonly onRevealSource: ((line: number) => void) | undefined;
  /** While the host can't save, every control that changes a value is disabled. */
  isReadOnly(): boolean;
}
