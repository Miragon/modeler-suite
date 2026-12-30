/*
 * The entries of the chrome menu, as `@miragon/modeler-shell` takes them, mirrored structurally:
 * the renderer never imports the shell.
 */

/** The icons the guide gives these entries (guide §5.14, the shell's common set). */
export type DiagramMenuIcon = "file-image" | "file-code-corner" | "keyboard";

interface DiagramMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: DiagramMenuIcon;
  /** Read whenever the menu opens or refreshes; a disabled entry stays focusable. */
  readonly disabled?: () => boolean;
  /** An entry of the Model group that changes no document. */
  readonly keepEnabledWhenReadOnly?: boolean;
}

export interface DiagramMenuAction extends DiagramMenuItem {
  readonly kind: "action";
  readonly shortcut?: string;
  onSelect(): void;
}

/** A toggle whose check mark carries the state. */
export interface DiagramMenuCheckbox extends DiagramMenuItem {
  readonly kind: "checkbox";
  checked(): boolean;
  onToggle(checked: boolean): void;
}

export interface DiagramMenuDialog extends DiagramMenuItem {
  readonly kind: "dialog";
  onSelect(): void;
}
