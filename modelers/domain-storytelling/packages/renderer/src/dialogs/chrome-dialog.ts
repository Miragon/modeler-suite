/** What a dialog of guide §8 takes to open: the shell's `ShellDialogOptions`, structurally. */
export interface ChromeDialogOptions {
  readonly container: HTMLElement;
  readonly title: string;
  readonly className: string;
  render(body: HTMLElement): void;
  focusFallback(): void;
}

/** An open dialog: the shell's `ShellDialog`, structurally. */
export interface ChromeDialog {
  isOpen(): boolean;
  close(): void;
}

/** Where a host shows the story's dialogs: the shell's root and its `openShellDialog`. */
export interface DialogChrome {
  readonly container: HTMLElement;
  openDialog(options: ChromeDialogOptions): ChromeDialog;
}
