/** A button on a flag, as Atlassian's flags offer it. */
export interface FlagAction {
  readonly text: string;
  onClick(): void;
}

/** Atlassian's flags in the frame's corner: Forge's `showFlag`, or the harness page's list. */
export interface ConfluenceFlags {
  show(severity: "info" | "error", message: string, action?: FlagAction): void;
}
